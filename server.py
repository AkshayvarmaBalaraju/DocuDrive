import hashlib, secrets, sqlite3, os, json, time, re
from pathlib import Path
from datetime import datetime
from contextlib import closing
from fastapi import FastAPI, Request, Response, HTTPException, UploadFile, Form
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
import pymupdf
from extraction import scan_pdf
from threading import Lock
pdf_lock=Lock()

app=FastAPI(docs_url=None,redoc_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['localhost','127.0.0.1','testserver'])
root=Path(os.getenv('DOCUDRIVE_DATA',Path(__file__).parent/'data'))
root.mkdir(exist_ok=True)
def connect():
    c=sqlite3.connect(root/'drive.db',timeout=15)
    c.row_factory=sqlite3.Row
    return c

with closing(connect()) as db:
    db.executescript("""
    create table if not exists users(id integer primary key,email text unique,password text,name text,roll text,branch text,semester text);
    create table if not exists sessions(token text primary key,uid int,expires real);
    create table if not exists rooms(id integer primary key,name text,admin int,code text unique);
    create table if not exists members(room int,uid int,joined date default current_date,unique(room,uid));
    create table if not exists docs(id integer primary key autoincrement,name text,owner int,room int,size int,file text,digest text,pending text,category text,created integer default(unixepoch()));
    create table if not exists tasks(id integer primary key autoincrement,owner integer not null,day text not null,title text not null,done integer default 0,source integer,unique(owner,source,day));
    create index if not exists tasks_owner_day on tasks(owner,day);
    create table if not exists events(id integer primary key autoincrement,title text,stamp text,kind text,owner int,room int,doc int);
    """)

def check(ok,msg='Access denied',code=400):
    if not ok: raise HTTPException(code,msg)

def one(db,sql,*args):
    return db.execute(sql,args).fetchone()

def rows(db,sql,*args):
    return list(map(dict,db.execute(sql,args)))

def user(db,r):
    row=one(db,'select uid from sessions where token=? and expires>?',r.cookies.get('session'),time.time())
    check(row,'Please sign in',401)
    return row[0]

def writable(r):
    check(r.headers.get('x-drive')=='1' and r.headers.get('sec-fetch-site','same-origin')=='same-origin')

def password(value,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+':'+hashlib.pbkdf2_hmac('sha256',value.encode(),salt.encode(),600000).hex()

def access(db,u,room,admin=False):
    if room:
        check(one(db,'select 1 from rooms join members on room=id where id=? and uid=? and (?=0 or admin=?)',room,u,int(admin),u),'Workspace access denied',403)

def field(p,key):
    val=str(p.get(key,'')).strip()
    check(0<len(val)<=160,'Check '+key)
    return val

def event(p):
    stamp=field(p,'stamp')
    try: datetime.strptime(stamp,'%Y-%m-%d' if len(stamp)==10 else '%Y-%m-%dT%H:%M')
    except ValueError: raise HTTPException(400,'Invalid date or time')
    return field(p,'title'),stamp,field(p,'kind')

@app.get('/api/state')
def state(request:Request):
    with closing(connect()) as db:
        u=user(db,request)
        me=dict(one(db,'select id,name,email,roll,branch,semester from users where id=?',u))
        rooms=rows(db,'select id,name,admin,case when admin=? then code end code from rooms join members on room=id where uid=?',u,u)
        for room in rooms:
            room['members']=rows(db,'select id,name,joined from users join members on uid=id where room=?',room['id'])
        visible=' where (room=0 and owner=?) or room in (select room from members where uid=?)'
        docs=rows(db,'select id,name,owner,room,size,category,created,(select name from users where id=owner) author,pending from docs'+visible+' order by id desc',u,u)
        admins={0}|{x['id'] for x in rooms if x['admin']==u}
        for d in docs: d['pending']=json.loads(d['pending']) if d['room'] in admins else []
        tasks=rows(db,'select id,day,title,done,source from tasks where owner=? order by day,id',u)
        return dict(tasks=tasks,me=me,rooms=rooms,docs=docs,events=rows(db,'select * from events'+visible+' order by stamp',u,u),used=one(db,'select coalesce(sum(size),0) from docs where owner=?',u)[0])
@app.post('/api/{action}')
def change(action:str,p:dict,request:Request,response:Response):
    writable(request)
    with closing(connect()) as db,db:
        db.execute('begin immediate')
        run=db.execute
        if action in ('register','login','profile'):
            email=field(p,'email').lower()
            check(re.fullmatch(r'[^@ ]+@[^@ ]+\.[^@ ]+',email),'Invalid email')
            if action!='login':
                profile=[field(p,k) for k in ('name','roll','branch','semester')]
                uid=user(db,request) if action=='profile' else 0
                check(not one(db,'select 1 from users where email=? and id!=?',email,uid),'Email already registered')
                if uid:
                    run('update users set email=?,name=?,roll=?,branch=?,semester=? where id=?',[email,*profile,uid])
                    return
                check(len(p['password'])>=8,'Minimum 8 characters')
                run('insert into users values(null,?,?,?,?,?,?)',[email,password(p['password']),*profile])
            record=one(db,'select * from users where email=?',email)
            check(record and secrets.compare_digest(record['password'],password(p['password'],record['password'].split(':')[0])),'Invalid email or password')
            token=secrets.token_urlsafe(32)
            ttl=2592000 if p.get('remember') else 43200
            run('insert into sessions values(?,?,?)',(token,record['id'],time.time()+ttl))
            response.set_cookie('session',token,httponly=True,samesite='strict',max_age=ttl if p.get('remember') else None)
            return
        u=user(db,request)
        i=int(p.get('id',0))
        room=int(p.get('room',0))
        if action=='task':
            op=p.get('op')
            check(op in ('add','toggle','rename','delete','carry'),'Unknown task action')
            if op=='add':
                day=field(p,'day')
                try: check(datetime.strptime(day,'%Y-%m-%d').date().isoformat()==day,'Invalid day')
                except ValueError: raise HTTPException(400,'Invalid day')
                run('insert into tasks(owner,day,title) values(?,?,?)',(u,day,field(p,'title')))
            else:
                task=one(db,'select * from tasks where id=? and owner=?',i,u)
                check(task,'Task unavailable',404)
                if op=='delete': run('delete from tasks where id=? and owner=?',(i,u))
                elif op=='rename': run('update tasks set title=? where id=? and owner=?',(field(p,'title'),i,u))
                elif op=='toggle':
                    check(type(p.get('done')) is bool,'Invalid status')
                    run('update tasks set done=? where id=? and owner=?',(p['done'],i,u))
                else:
                    today=one(db,"select date('now','+330 minutes')")[0]
                    check(task['day']<today and not task['done'],'Only unfinished past tasks can be copied')
                    run('insert or ignore into tasks(owner,day,title,source) values(?,?,?,?)',(u,today,task['title'],i))
        elif action=='logout':
            run('delete from sessions where token=?',(request.cookies.get('session'),))
            response.delete_cookie('session')
        elif action=='password':
            old=one(db,'select password from users where id=?',u)[0]
            check(password(p['current'],old.split(':')[0])==old and len(p['password'])>=8,'Check existing and new passwords')
            run('update users set password=? where id=?',(password(p['password']),u))
            run('delete from sessions where uid=? and token!=?',(u,request.cookies['session']))
        elif action in ('create','join'):
            if action=='create':
                room=run('insert into rooms(name,admin,code) values(?,?,?)',(field(p,'name'),u,secrets.token_hex(5).upper())).lastrowid
            else:
                found=one(db,'select id from rooms where code=?',field(p,'code').upper())
                check(found,'Invalid joining code')
                room=found[0]
            run('insert or ignore into members(room,uid) values(?,?)',(room,u))
            return room
        elif action=='remove':
            check(room and i!=u)
            access(db,u,room,True)
            run('delete from members where uid=? and room=?',(i,room))
        elif action in ('review','delete'):
            d=one(db,'select * from docs where id=?',i)
            check(d)
            room=d['room']
            if not room: check(d['owner']==u)
            access(db,u,room,action=='review' or d['owner']!=u)
            if action=='review':
                check(json.loads(d['pending']),'Already reviewed')
                for e in p['events']:
                    run('insert into events values(null,?,?,?,?,?,?)',(*event(e),u,room,i))
                run("update docs set pending='[]' where id=?",(i,))
            else:
                run('delete from events where doc=?',(i,))
                run('delete from docs where id=?',(i,))
                (root/d['file']).unlink(missing_ok=True)
        elif action in ('save','cancel'):
            if i:
                e=one(db,'select * from events where id=?',i)
                check(e and (e['room'] or e['owner']==u))
                access(db,u,e['room'],True)
                if action=='cancel': run('delete from events where id=?',(i,))
                else: run('update events set title=?,stamp=?,kind=? where id=?',(*event(p),i))
            else:
                run('insert into events values(null,?,?,?,?,0,null)',(*event(p),u))
        else: raise HTTPException(404)

@app.get('/pdf/{i}')
def pdf(i:int,request:Request,download:bool=False):
    with closing(connect()) as db:
        u=user(db,request)
        d=one(db,'select * from docs where id=?',i)
        check(d and (d['room'] or d['owner']==u))
        access(db,u,d['room'])
        return FileResponse(root/d['file'],media_type='application/pdf',filename=d['name'],content_disposition_type='attachment' if download else 'inline',headers={'Cache-Control':'private, no-store'})

@app.post('/upload')
def upload(request:Request,file:UploadFile,name:str=Form(),room:int=Form(0),scan:bool=Form(False),category:str=Form('Other')):
    writable(request)
    with closing(connect()) as db,db:
        u=user(db,request)
        access(db,u,room)
        data=file.file.read(100000001)
        check(len(data)<=100000000 and data.startswith(b'%PDF-'),'Select a PDF up to 100 MB')
        name=field({'name':name},'name')
        if not name.lower().endswith('.pdf'): name+='.pdf'
        digest=hashlib.sha256(data).hexdigest()
        try:
            with pdf_lock, pymupdf.open(stream=data,filetype='pdf') as pdf:
                check(not pdf.needs_pass and pdf.page_count,'Unlock the PDF first')
                dates=scan_pdf(pdf) if scan else []
        except HTTPException: raise
        except Exception: raise HTTPException(400,'Unreadable PDF')

        db.execute('begin immediate')
        access(db,u,room)
        check(not one(db,'select 1 from docs where room=? and (room!=0 or owner=?) and digest=?',room,u,digest),'This PDF already exists here')
        check(one(db,'select coalesce(sum(size),0) from docs where owner=?',u)[0]+len(data)<=10**9,'1 GB quota exceeded')
        path=secrets.token_hex(16)+'.pdf'
        i=db.execute('insert into docs(name,owner,room,size,file,digest,pending,category) values(?,?,?,?,?,?,?,?)',(name,u,room,len(data),path,digest,json.dumps(dates),category)).lastrowid
        (root/path).write_bytes(data)
        return dict(id=i,count=len(dates))

@app.post('/api/documents/rescan')
def rescan(request:Request,p:dict):
    writable(request)
    with closing(connect()) as db,db:
        u=user(db,request)
        i=int(p['id'])
        d=one(db,'select * from docs where id=?',i)
        check(d and (d['room'] or d['owner']==u))
        access(db,u,d['room'],True)
        try:
            with pdf_lock, pymupdf.open(root/d['file']) as pdf:
                dates=scan_pdf(pdf)
        except Exception:
            raise HTTPException(400,'Could not scan this PDF')
        db.execute('begin immediate')
        access(db,u,d['room'],True)
        added={x['stamp'] for x in rows(db,'select stamp from events where doc=?',i)}
        fresh=[x for x in dates if x['stamp'] not in added]
        db.execute('update docs set pending=? where id=?',(json.dumps(fresh),i))
        return dict(id=i,count=len(fresh))

app.mount('/',StaticFiles(directory=Path(__file__).parent/'public',html=True))


