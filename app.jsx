import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {Play,Pause,RotateCcw,Timer} from "lucide-react";
import {
  LayoutDashboard,
  FileText,
  CalendarDays,
  FolderOpen,
  Settings,
  Moon,
  Sun,
  Search,
  Bell,
  Upload,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Menu,
  Download,
  Cloud,
  Users, Pencil, Trash2, ListChecks, ArrowRight, Check,
} from "lucide-react";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
const pages = [
    "Overview",
    "Documents",
    "Calendar",
    "Shared Workspace",
    "Settings",
  ],
  icons = [LayoutDashboard, FileText, CalendarDays, FolderOpen, Settings];
const day = (d) => d.toLocaleDateString("sv-SE"),
  fmt = (s) =>
    new Date(s + "T12:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
const size = (n) =>
  n < 1000000 ? Math.ceil(n / 1000) + " KB" : (n / 1e6).toFixed(1) + " MB";
const now = () =>
  new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
const delta = (s) => new Date(s + (s.length === 10 ? "T23:59:59" : "")) - now();
function left(s) {
  let m = Math.ceil(delta(s) / 60000);
  return m < 0
    ? "Past"
    : s.length === 10
      ? (Math.floor(m / 1440) || "Today") + (m >= 1440 ? "d" : "")
      : Math.floor(m / 1440) +
        "d " +
        Math.floor((m % 1440) / 60) +
        "h " +
        (m % 60) +
        "m";
}
const field = (name, label, value = "", type = "text", required = true) => (
  <label>
    {label}
    <input
      name={name}
      defaultValue={value}
      type={type}
      required={required}
      minLength={type === "password" ? 8 : 1}
      maxLength={160}
    />
  </label>
);
const form = (fn) => (e) => {
  e.preventDefault();
  fn(Object.fromEntries(new FormData(e.currentTarget)));
};
function profile(m = {}) {
  return (
    <div className="grid sm:grid-cols-2 gap-x-4">
      {field("name", "Full name", m.name)}
      {field("email", "Email address", m.email, "email")}
      {field("roll", "Roll number", m.roll)}
      {field("branch", "Branch", m.branch)}
      <label className="sm:col-span-2">
        Semester
        <select name="semester" defaultValue={m.semester}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <option key={i}>Semester {i}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
function progress(tasks) {
  const count = tasks.filter(t => t.done).length;
  return {count, percent: tasks.length ? Math.round(count*100/tasks.length) : 0};
}
function TaskList({tasks, selected, today, pick, send, busy}) {
  const [text,setText]=state("");
  const [editing,setEditing]=state(null);
  const list=tasks.filter(t=>t.day===selected);
  const {count,percent}=progress(list);
  const isToday=selected===today;
  const copied=new Set(tasks.filter(t=>t.day===today).map(t=>t.source));
  async function save(e){
    e.preventDefault();
    if(!text.trim()||busy)return;
    if(await send("task",{op:editing?"rename":"add",id:editing||0,title:text.trim(),day:selected})){
      setEditing(null);setText("");
    }
  }
  return <section className="tasks">
    <div className="row"><h2>{isToday?"Today's Tasks":"Tasks · "+fmt(selected)}</h2>
      {!isToday&&<button onClick={()=>pick(today)}>Today</button>}
    </div>
    <div className="row task-count"><span>{count} of {list.length} complete</span><b>{percent}%</b></div>
    <div className="task-track"><div style={{width:percent+"%"}} /></div>
    <form onSubmit={save} className="task-form">
      <input id="task-title" aria-label="Task title" placeholder="What do you need to do?" maxLength={160} value={text} onChange={e=>setText(e.target.value)}/>
      <button className="primary" disabled={busy||!text.trim()}>{editing?<><Check/>Save</>:<><Plus/>Add Task</>}</button>
      {editing&&<button type="button" aria-label="Cancel editing" onClick={()=>{setEditing(null);setText("")}}><X/></button>}
    </form>
    {!list.length&&<p className="py-6">No tasks planned. Add one above to get started.</p>}
    {list.map(t=><div className="task-item" key={t.id}>
      <label><input type="checkbox" checked={!!t.done} disabled={busy} onChange={e=>send("task",{op:"toggle",id:t.id,done:e.target.checked})}/><span>{t.title}</span></label>
      {!t.done&&selected<today&&<button disabled={busy||copied.has(t.id)} onClick={()=>send("task",{op:"carry",id:t.id})}>{copied.has(t.id)?"Copied":<>Today <ArrowRight/></>}</button>}
      <button aria-label={"Edit "+t.title} disabled={busy} onClick={()=>{setText(t.title);setEditing(t.id);document.getElementById("task-title").focus()}}><Pencil/></button>
      <button aria-label={"Delete "+t.title} disabled={busy} onClick={()=>{if(confirm("Delete this task?")){send("task",{op:"delete",id:t.id});if(editing===t.id){setText("");setEditing(null)}}}}><Trash2/></button>
    </div>)}
    {!!list.length&&count===list.length&&<b className="block mt-4">All tasks complete!</b>}
  </section>
}
function FocusTimer({uid,today}) {
  const key="docudrive.focus."+uid;
  const initial={minutes:25,remaining:1500000,end:0,mode:"Focus",total:0,date:today,finished:false};
  function read(){
    try{return {...initial,...JSON.parse(localStorage.getItem(key))}}catch{return initial}
  }
  const [session,setSession]=state(read);
  const [clock,setClock]=state(Date.now);
  const {minutes,remaining,end,mode,finished}=session;
  const total=session.date===today?session.total:0;
  function save(changes){
    const value={...session,...changes};
    localStorage.setItem(key,JSON.stringify(value));
    setSession(value);
    setClock(Date.now());
  }
  useEffect(()=>{
    function sync(e){if(e.key===key){setSession(read());setClock(Date.now())}}
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key]);
  useEffect(()=>{
    if(!end)return;
    function tick(){
      const time=Date.now();
      setClock(time);
      if(time>=end&&read().end===end){
        const date=new Date(end).toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"});
        save({end:0,remaining:0,finished:true,...(mode==="Focus"?{date,total:(date===session.date?session.total:0)+minutes}:{})});
      }
    }
    tick();
    const timer=setInterval(tick,500);
    return ()=>clearInterval(timer);
  },[end]);
  const ms=end?Math.max(0,end-clock):remaining;
  const sec=Math.ceil(ms/1000);
  const ready=!end&&(finished||remaining===minutes*60000);
  const format=n=>String(n).padStart(2,"0");
  const [draft,setDraft]=state(null);
  const invalid=draft!==null&&(!/^\d+$/.test(draft)||+draft<10||+draft>180);
  function choose(m,custom=false){
    setDraft(null);
    save({minutes:m,custom,mode:m===5?"Break":"Focus",remaining:m*60000,end:0,finished:false});
  }
  function toggle(){
    if(ready&&draft!==null){
      if(invalid)return;
      const duration=Number(draft)*60000;
      setDraft(null);
      save({minutes:+draft,custom:true,mode:"Focus",remaining:duration,end:Date.now()+duration,finished:false});
      return;
    }
    if(end){
      if(end>Date.now())save({remaining:end-Date.now(),end:0});
    }else save({end:Date.now()+(finished?minutes*60000:remaining),finished:false});
  }
  return <section className="card focus-card">
    <div className="row"><h2><Timer/> Focus timer</h2><b>{total} min today</b></div>
    <div className="focus-body">
      <div className="focus-dial" style={{background:"conic-gradient(var(--accent) "+(100*ms/(minutes*60000))+"%,var(--soft) 0)"}}>
        <div><strong role="timer">{ready&&draft!==null&&!invalid?format(+draft)+":00":format(Math.floor(sec/60))+":"+format(sec%60)}</strong>
        <small role="status">{ready&&draft!==null?"Focus":finished?mode+" complete":end?mode:ready?mode:"Paused"}</small></div>
      </div>
      <div className="focus-options">
        <div>{[15,25,45].map(m=><button key={m} disabled={!ready} aria-pressed={draft===null&&!session.custom&&minutes===m} onClick={()=>choose(m)}>{m}m</button>)}
        <button disabled={!ready} aria-pressed={draft!==null||!!session.custom} onClick={()=>setDraft(String(minutes===5?25:minutes))}>Custom</button></div>
        {ready&&draft!==null&&<div className="duration">
          <input autoFocus type="number" min="10" max="180" step="1" aria-label="Focus minutes" aria-invalid={invalid} value={draft} onFocus={e=>e.target.select()} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")toggle()}}/>
          <small>10–180 minutes</small>
        </div>}
        <div><button className="primary" disabled={ready&&invalid} onClick={toggle}>{end?<Pause/>:<Play/>}{end?"Pause":!ready?"Resume":mode==="Break"&&draft===null?"Start break":"Start focus"}</button>
        <button disabled={!ready} aria-pressed={draft===null&&minutes===5} onClick={()=>choose(5)}>5m break</button>
        <button aria-label="Reset timer" title="Reset timer" onClick={()=>choose(minutes,!!session.custom)}><RotateCcw/></button></div>
        <small>Completed focus sessions count toward today.</small>
      </div>
    </div>
  </section>
}
function App() {
  const [data, set] = state(null),
    [register, reg] = state(false),
    [page, go] = state(0),
    [modal, open] = state(""),
    [msg, tell] = state(""),
    [busy, wait] = state(false),
    [rid, choose] = state(0),
    [tab, switchTab] = state(0),
    [selected, pick] = state(day(now())),
    [file, select] = state(null),
    [filter, find] = state(""),
    [sort, order] = state("Newest"),
    [category, cat] = state("All"),
    [dark, theme] = state(localStorage.dark === "true"),
    [menu, toggle] = state(false),
    [review, edit] = state([]),
    [agenda, show] = state(false),
    [prefs, change] = state({}),
    [, tick] = state(0);
  const today=day(now());
  const lastDay=React.useRef(today);
  useEffect(()=>{if(lastDay.current===selected)pick(today);lastDay.current=today},[today]);
  function nav(i) {
    go(i);
    toggle(false);
    find("");
    open("");
    switchTab(0);
  }
  async function api(path, p) {
    let r = await fetch(
      path,
      p
        ? {
            method: "POST",
            headers: {
              "X-Drive": "1",
              ...(p instanceof FormData
                ? {}
                : { "Content-Type": "application/json" }),
            },
            body: p instanceof FormData ? p : JSON.stringify(p),
          }
        : {},
    );
    if (r.status === 401) {
      set(null);
      return;
    }
    let out = await r.json();
    if (!r.ok)
      throw Error(
        typeof out.detail === "string" ? out.detail : "Check the form fields",
      );
    return out;
  }
  async function load(initial = false) {
    let d = await api("/api/state");
    set(d);
    if (d && initial) {
      let v = JSON.parse(localStorage["settings" + d.me.id] || "{}");
      change(v);
      nav(+v.home || 0);
    }
    return d;
  }
  useEffect(() => {
    load(true).catch((e) => tell(e.message));
    let timer = setInterval(() => {
      tick(Date.now());
      load().catch(() => {});
    }, 30000);
    function key(e) {
      if (e.key === "Escape") open("");
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        document.querySelector("#search")?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("night", dark);
    localStorage.dark = dark;
  }, [dark]);
  useEffect(() => {
    let timer = setTimeout(() => tell(""), 4800);
    return () => clearTimeout(timer);
  }, [msg]);
  function verify(d) {
    edit(d.pending.map((e) => ({ ...e, on: e.kind !== "Review" })));
    open({ type: "Event Verification", d });
  }
  async function send(action, p = {}) {
    if (busy) return;
    if (p.repeat !== undefined && p.repeat !== p.password)
      return tell("Passwords do not match");
    wait(true);
    try {
      let result = await api(
        action === "upload" ? "/upload" : "/api/" + action,
        p,
      );
      if(action==="task"){await load(); return true}
      open("");
      tell("");
      if (action === "logout") {
        set(null);
        reg(false);
        choose(0);
        return;
      }
      let d = await load(["login", "register"].includes(action));
      if (["join", "create"].includes(action)) {
        choose(result);
        switchTab(0);
      }
      if (action === "upload" || action === "documents/rescan") {
        let doc = d.docs.find((x) => x.id === result.id);
        if (doc.pending.length) verify(doc);
        else
          tell(
            result.count
              ? "PDF uploaded · Pending admin verification"
              : action === "upload" ? "PDF uploaded" : "No new dates found",
          );
      } else if (!["login", "register"].includes(action)) tell("Changes saved");
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  const toast =
    msg || busy ? (
      <div className="toast" role="status">
        {busy ? "Working…" : msg}
      </div>
    ) : null;
  const moon = (
    <button aria-label="Toggle theme" onClick={() => theme(!dark)}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
  const logo = <img width="110" src="/logo.png" alt="DocuDrive" />;
  if (!data)
    return (
      <main className="grid min-h-screen place-items-center">
        <div className="row absolute top-5 inset-x-6">
          {logo}
          {moon}
        </div>
        <form
          className="card auth"
          onSubmit={form((p) => send(register ? "register" : "login", p))}
        >
          <h1>
            {register ? "Create student account" : "Sign in to DocuDrive"}
          </h1>
          <p>Access academic documents, deadlines and shared workspaces.</p>
          {register ? profile() : field("email", "Email address", "", "email")}
          {field("password", "Password", "", "password")}
          {register ? (
            field("repeat", "Confirm password", "", "password")
          ) : (
            <label>
              <input name="remember" type="checkbox" /> Keep me signed in on
              this device
            </label>
          )}
          <button disabled={busy} className="primary w-full">
            {register ? "Create Account" : "Sign In"}
          </button>
          <button
            type="button"
            className="link w-full mt-4"
            onClick={() => reg(!register)}
          >
            {register
              ? "Already have an account? Sign in"
              : "Create an account"}
          </button>
        </form>
        {toast}
      </main>
    );
  const { me, docs, rooms, events, used } = data,
    room = rooms.find((r) => r.id === rid) || rooms[0],
    admin = room?.admin === me.id;
  const mine = docs.filter((d) => d.owner === me.id),
    personal = mine.filter((d) => !d.room),
    next = events.filter((e) => delta(e.stamp) >= 0),
    pending = docs.filter((d) => d.pending.length);
  function pref(key, val) {
    let v = { ...prefs, [key]: val };
    change(v);
    localStorage["settings" + me.id] = JSON.stringify(v);
  }
  function upload(f = null) {
    select(f);
    open({ type: "Upload PDF" });
  }
  const modalFor =
    (type, d = {}) =>
    () =>
      open({ type, d });
  const matching = (s) => s.toLowerCase().includes(filter.toLowerCase());
  function table(list, shared = false, simple = false) {
    return (
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Document Name</th>
              {!simple && <th>{shared ? "Uploaded By" : "Category"}</th>}
              {!shared && !simple && <th>Size</th>}
              <th>Uploaded Date</th>
            </tr>
          </thead>
          <tbody>
            {list.map((d) => (
              <tr key={d.id} onClick={modalFor("Document", d)}>
                <td>
                  <FileText /> {d.name}
                </td>
                {!simple && <td>{shared ? d.author : d.category}</td>}
                {!shared && !simple && <td>{size(d.size)}</td>}
                <td>{fmt(day(new Date(d.created * 1000)))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <p className="py-6 text-center">No documents here yet.</p>
        )}
      </div>
    );
  }
  const up = (
    <button className="primary" onClick={() => upload()}>
      <Upload /> Upload PDF
    </button>
  );
  function schedule(list) {
    return list.map((e) => (
      <button
        key={e.id}
        className="event row"
        onClick={modalFor("Event details", e)}
      >
        <span className="flex-1 text-left">
          • {e.title}
          <small>
            {fmt(e.stamp.slice(0, 10))} {e.stamp.slice(11)}
          </small>
        </span>
        <b>{left(e.stamp)}</b>
      </button>
    ));
  }
  const date = new Date(selected + "T12:00"),
    start = new Date(date.getFullYear(), date.getMonth(), 1),
    count = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const onDay = events.filter((e) => e.stamp.startsWith(selected));
  function shift(n) {
    start.setMonth(start.getMonth() + n);
    pick(day(start));
  }
  const tasks=data.tasks||[];
  const daily=tasks.filter(t=>t.day===today);
  const stats=progress(daily);
  const calendar = (
    <section className="card grid md:grid-cols-[56%_1fr] gap-6">
      <div>
        <div className="row">
          <h2>
            {date.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h2>
          <button onClick={() => shift(-1)}>
            <ChevronLeft />
          </button>
          <button onClick={() => shift(1)}>
            <ChevronRight />
          </button>
        </div>
        <div className="days">
          {"Su Mo Tu We Th Fr Sa".split(" ").map((s) => (
            <small key={s}>{s}</small>
          ))}
          {Array.from({ length: count }, (_, i) => {
            let s = selected.slice(0, 8) + String(i + 1).padStart(2, "0");
            return (
              <button
                key={s}
                style={{
                  gridColumnStart: i === 0 ? start.getDay() + 1 : undefined,
                }}
                className={
                  (s === selected ? "primary " : "") +
                  (events.some((e) => e.stamp.startsWith(s)) ? "dot " : "") +
                  (s === day(now()) ? "today" : "")
                }
                onClick={() => pick(s)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="row">
          <strong>Schedule · {fmt(selected)}</strong>
          <b>{onDay.length} events</b>
        </div>
        {schedule(onDay)}
        {!onDay.length && <p className="my-4">No events on this day.</p>}
        {!onDay.length && next.length > 0 && (
          <>
            <strong>Upcoming deadlines</strong>
            {schedule(next.slice(0, 3))}
          </>
        )}
      </div>
    </section>
  );
  const { type, d = {} } = modal;
  const categories = [
    "Notes",
    "Assignment",
    "Question Bank",
    "Circular",
    "Timetable",
    "Other",
  ];
  const editable =
    !d.room || rooms.find((r) => r.id === d.room)?.admin === me.id;
  const alerts = next.filter(
    (e) => prefs.deadlines !== false && delta(e.stamp) <= 86400000,
  );
  const uploads = docs.filter(
    (x) =>
      prefs.uploads !== false &&
      x.room &&
      x.owner !== me.id &&
      Date.now() / 1000 - x.created < 86400,
  );
  const bell = pending.length + alerts.length + uploads.length;
  const controls = (e, i = "") => (
    <div className="grid grid-cols-2 gap-x-3">
      <div className="col-span-2">
        {field("title" + i, "Event title", e.title)}
      </div>
      {field("date" + i, "Date", e.stamp?.slice(0, 10) || selected, "date")}
      {field("time" + i, "Time (IST)", e.stamp?.slice(11), "time", false)}
      <input type="hidden" name={"kind" + i} value={e.kind || "Personal"} />
    </div>
  );
  function parse(p, i = "") {
    return {
      title: p["title" + i],
      stamp: p["date" + i] + (p["time" + i] ? "T" + p["time" + i] : ""),
      kind: p["kind" + i],
    };
  }
  const avatar = (
    <span className="avatar">
      {me.name
        .split(" ")
        .map((x) => x[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
  const reviewButtons = pending.map((x) => (
    <button className="event w-full" key={x.id} onClick={() => verify(x)}>
      Review {x.pending.length} dates · {x.name}
    </button>
  ));
  const drop = (
    <label
      className="drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        upload(e.dataTransfer.files[0]);
      }}
    >
      <Cloud />
      <strong>
        {file && type === "Upload PDF"
          ? file.name
          : "Drop your PDF here or browse"}
      </strong>
      <small>PDF only · Max 100 MB</small>
      <input
        hidden
        type="file"
        accept=".pdf"
        onChange={(e) => {
          if (e.target.files.length) upload(e.target.files[0]);
          e.target.value = "";
        }}
      />
    </label>
  );
  return (
    <>
      <aside className={menu ? "visible" : ""}>
        {logo}
        {pages.map((s, i) => {
          let Icon = icons[i];
          return (
            <button
              key={i}
              className={page === i ? "active" : ""}
              onClick={() => nav(i)}
            >
              <Icon />
              {s}
              {i === 1 && <b className="ml-auto">{personal.length}</b>}
            </button>
          );
        })}
        <button className="mt-auto border-t" onClick={() => nav(4)}>
          {avatar}
          <span>
            {me.name}
            <small>{me.roll}</small>
          </span>
        </button>
      </aside>
      <main className="md:ml-[215px]">
        <header className="row">
          <button className="md:hidden" onClick={() => toggle(!menu)}>
            <Menu />
          </button>
          <h1 className="hidden lg:block">Academic Workspace</h1>
          <input
            id="search"
            className="ml-auto max-w-64"
            placeholder="Search documents or events"
            value={filter}
            onChange={(e) => find(e.target.value)}
          />
          <button
            aria-label="Notifications"
            onClick={modalFor("Notifications")}
          >
            <Bell />
            {bell || ""}
          </button>
          {moon}
        </header>
        <article onClick={() => toggle(false)}>
          {filter ? (
            <section className="card">
              <h2>Search results</h2>
              {table(
                docs.filter((x) => matching(x.name)),
                false,
                true,
              )}
              {schedule(events.filter((x) => matching(x.title)))}
            </section>
          ) : (
            <>
              {page === 0 && (
                <>
                  <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {[
                      [
                        "Total Documents",
                        mine.length,
                        "+" +
                          mine.filter(
                            (x) => Date.now() / 1000 - x.created < 604800,
                          ).length +
                          " this week",
                        FileText,
                        1,
                      ],
                      ["Storage Used", size(used), "of 1 GB", Cloud, 4],
                      [
                        "Upcoming Deadlines",
                        next.length,
                        next[0]?.title || "All clear",
                        CalendarDays,
                        2,
                      ],
                      ["Today's Progress",stats.percent+"%",stats.count+" / "+daily.length+" tasks",ListChecks,5],
                    ].map(([title, n, note, Icon, j]) => (
                      <button
                        className="card stat"
                        key={j}
                        onClick={() => {if(j!==5)return nav(j);pick(today);requestAnimationFrame(()=>document.getElementById("task-title")?.focus())}}
                      >
                        <div className="row">
                          {title}
                          {j===5?<span className="task-ring" style={{background:"conic-gradient(var(--accent) "+stats.percent+"%,var(--line) 0)"}}><Icon/></span>:<Icon />}
                        </div>
                        <div className="row">
                          <h1>{n}</h1>
                          <b className="truncate">{note}</b>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="daily-grid">
                    <FocusTimer key={me.id} uid={me.id} today={today}/>
                    <div className="card"><TaskList key={me.id+selected} {...{tasks,selected,today,pick,send,busy}}/></div>
                  </div>
                  {calendar}
                  <section className="card">
                    <div className="row">
                      <div>
                        <h2>Recent Documents</h2>
                        <p>Recently uploaded personal and shared PDFs</p>
                      </div>
                      {up}
                    </div>
                    {table(docs.slice(0, 5), false, true)}
                  </section>
                </>
              )}
              {page === 1 && (
                <>
                  <div className="row">
                    <h2>Documents</h2>
                    {up}
                  </div>
                  {drop}
                  {pending
                    .filter((x) => !x.room)
                    .map((x) => (
                      <button key={x.id} onClick={() => verify(x)}>
                        Review dates · {x.name}
                      </button>
                    ))}
                  <section className="card">
                    <div className="row">
                      <select
                        value={category}
                        onChange={(e) => cat(e.target.value)}
                      >
                        {["All", ...categories].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                      <select
                        value={sort}
                        onChange={(e) => order(e.target.value)}
                      >
                        <option>Newest</option>
                        <option>Name</option>
                        <option>Largest</option>
                      </select>
                    </div>
                    {table(
                      personal
                        .filter(
                          (x) => category === "All" || x.category === category,
                        )
                        .sort((a, b) =>
                          sort === "Name"
                            ? a.name.localeCompare(b.name)
                            : sort === "Largest"
                              ? b.size - a.size
                              : b.id - a.id,
                        ),
                    )}
                  </section>
                </>
              )}
              {page === 2 && (
                <>
                  <div className="row">
                    <h2>Calendar</h2>
                    <button onClick={() => pick(day(now()))}>Today</button>
                    <button onClick={() => show(!agenda)}>
                      {agenda ? "Month" : "Upcoming"}
                    </button>
                    <button className="primary" onClick={modalFor("Add Event")}>
                      <Plus />
                      Add Event
                    </button>
                  </div>
                  {!agenda && calendar}
                  <section className="card">
                    <h2>Upcoming schedule</h2>
                    {schedule(next)}
                    {!next.length && <p>No upcoming deadlines</p>}
                  </section>
                </>
              )}
              {page === 3 && (
                <>
                  <div className="row flex-wrap">
                    <div>
                      <h2>Shared Workspace</h2>
                      <p>Share PDFs and deadlines with your classmates.</p>
                    </div>
                    {room && up}
                    {admin && (
                      <button onClick={modalFor("Invite Member")}>
                        Invite Member
                      </button>
                    )}
                  </div>
                  <div className="card row flex-wrap">
                    {room && (
                      <select
                        value={room.id}
                        onChange={(e) => choose(+e.target.value)}
                      >
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button onClick={modalFor("Create Workspace")}>
                      + Create Workspace
                    </button>
                    <button onClick={modalFor("Join Workspace")}>
                      <Users />
                      Join Workspace
                    </button>
                  </div>
                  {room && (
                    <>
                      {pending
                        .filter((x) => x.room === room.id)
                        .map((x) => (
                          <button key={x.id} onClick={() => verify(x)}>
                            Review dates · {x.name}
                          </button>
                        ))}
                      <div className="flex flex-wrap">
                        {[
                          "Shared Documents",
                          "My Contributions",
                          "Members",
                        ].map((s, i) => (
                          <button
                            className={tab === i ? "active" : ""}
                            onClick={() => switchTab(i)}
                            key={i}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                      <section className="card">
                        {tab === 2
                          ? room.members.map((x) => (
                              <div key={x.id} className="row py-3">
                                {x.name}
                                <small>
                                  {room.admin === x.id ? "Admin" : "Member"} ·{" "}
                                  {x.joined}
                                </small>
                                {admin && x.id !== me.id && (
                                  <button
                                    onClick={() =>
                                      confirm("Remove member?") &&
                                      send("remove", {
                                        id: x.id,
                                        room: room.id,
                                      })
                                    }
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            ))
                          : table(
                              docs.filter(
                                (x) =>
                                  x.room === room.id &&
                                  (!tab || x.owner === me.id),
                              ),
                              true,
                            )}
                      </section>
                    </>
                  )}
                </>
              )}
              {page === 4 && (
                <>
                  <h2>Settings</h2>
                  <form
                    className="card"
                    onSubmit={form((p) => send("profile", p))}
                  >
                    <h2>{avatar} Account Profile</h2>
                    {profile(me)}
                    <button className="primary">Save Profile</button>
                  </form>
                  <section className="card">
                    <h2>Appearance & Workspace</h2>
                    <div className="row my-4">Color theme {moon}</div>
                    <div className="row">
                      Default landing view
                      <select
                        value={prefs.home || 0}
                        onChange={(e) => pref("home", e.target.value)}
                      >
                        {pages.map((s, i) => (
                          <option key={s} value={i}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </section>
                  <section className="card">
                    <h2>In-App Notifications</h2>
                    {["deadlines", "uploads"].map((k, i) => (
                      <label key={k} className="row">
                        {i
                          ? "Shared workspace uploads in the last day"
                          : "Upcoming deadlines within 24 hours"}
                        <input
                          type="checkbox"
                          checked={prefs[k] !== false}
                          onChange={(e) => pref(k, e.target.checked)}
                        />
                      </label>
                    ))}
                  </section>
                  <section className="card">
                    <div className="row">
                      <h2>Storage</h2>
                      {size(used)} / 1 GB
                    </div>
                    <progress className="w-full" max={1e9} value={used} />
                    {mine.length} uploaded documents · {Math.round(used / 1e7)}%
                    used
                  </section>
                  <section className="card row flex-wrap">
                    <h2>Session & Access</h2>
                    <button onClick={modalFor("Change Password")}>
                      Change Password
                    </button>
                    <button onClick={() => send("logout")}>Sign Out</button>
                  </section>
                </>
              )}
            </>
          )}
        </article>
      </main>
      {type && (
        <div className="overlay">
          <section className="card dialog" role="dialog">
            <div className="row mb-4">
              <h2>{type}</h2>
              <button aria-label="Close" onClick={() => open("")}>
                <X />
              </button>
            </div>
            {type === "Upload PDF" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!file) return tell("Choose a PDF first");
                  if(file.size>100000000) return tell("Choose a PDF up to 100 MB");
                  let p = new FormData(e.currentTarget);
                  p.set("file", file);
                  send("upload", p);
                }}
              >
                {drop}
                <div key={file?.name}>
                  {field("name", "Document Name", file?.name)}
                </div>
                <label>
                  Destination
                  <select name="room" defaultValue={page === 3 ? room.id : 0}>
                    <option value="0">Personal library</option>
                    {rooms.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Category
                  <select name="category">
                    {categories.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <input name="scan" type="checkbox" defaultChecked /> Scan PDF
                  for academic deadlines & exam dates
                </label>
                <div className="row">
                  <button type="button" onClick={() => open("")}>
                    Cancel
                  </button>
                  <button className="primary" disabled={busy}>
                    Upload PDF
                  </button>
                </div>
              </form>
            )}
            {type === "Event Verification" && (
              <form
                onSubmit={form((p) =>
                  send("review", {
                    id: d.id,
                    events: review.flatMap((e, i) =>
                      e.on ? [parse(p, i)] : [],
                    ),
                  }),
                )}
              >
                <a target="_blank" href={"/pdf/" + d.id}>
                  {d.name} ↗
                </a>
                <p>
                  Check the dates against your branch and deselect any that do not apply before adding them to the
                  calendar.
                </p>
                {review.map((e, i) => (
                  <fieldset key={i} className="event">
                    <label>
                      <input
                        type="checkbox"
                        checked={e.on}
                        onChange={() =>
                          edit(
                            review.map((v, j) =>
                              i === j ? { ...v, on: !v.on } : v,
                            ),
                          )
                        }
                      />{" "}
                      {e.kind} · {e.title}
                    </label>
                    {e.on && controls(e, i)}
                  </fieldset>
                ))}
                <div className="row flex-wrap">
                  {review.filter((e) => e.on).length} selected
                  <button
                    type="button"
                    onClick={() => send("review", { id: d.id, events: [] })}
                  >
                    Discard
                  </button>
                  <button
                    className="primary"
                    disabled={busy || !review.some((e) => e.on)}
                  >
                    Confirm & Add
                  </button>
                </div>
              </form>
            )}
            {type === "Document" && (
              <>
                <h2>{d.name}</h2>
                <p>
                  {d.category} · {size(d.size)} · {d.author}
                </p>
                <div className="row flex-wrap my-4">
                  <a target="_blank" href={"/pdf/" + d.id}>
                    View PDF ↗
                  </a>
                  <a href={"/pdf/" + d.id + "?download=true"}>
                    <Download />
                    Download
                  </a>
                  {(editable || d.owner === me.id) && (
                    <button
                      onClick={() =>
                        confirm("Delete PDF and its linked events?") &&
                        send("delete", { id: d.id })
                      }
                    >
                      Delete
                    </button>
                  )}
                </div>
                {editable && !d.pending.length && <button className="primary" disabled={busy} onClick={()=>send("documents/rescan",{id:d.id})}>Scan dates</button>}
                {d.pending.length > 0 && (
                  <button onClick={() => verify(d)}>Review events</button>
                )}
              </>
            )}
            {["Add Event", "Event details"].includes(type) && (
              <form
                onSubmit={form((p) => send("save", { id: d.id, ...parse(p) }))}
              >
                <fieldset disabled={!editable}>
                  {controls(d)}
                  {editable && (
                    <div className="row">
                      <button className="primary">Save Event</button>
                      {d.id && (
                        <button
                          type="button"
                          onClick={() =>
                            confirm("Delete event?") &&
                            send("cancel", { id: d.id })
                          }
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </fieldset>
                {d.doc && (
                  <a target="_blank" href={"/pdf/" + d.doc}>
                    View source PDF ↗
                  </a>
                )}
              </form>
            )}
            {type === "Invite Member" && (
              <>
                <p>Share this joining code with classmates</p>
                <h1>{room.code}</h1>
              </>
            )}
            {type === "Create Workspace" && (
              <form onSubmit={form((p) => send("create", p))}>
                {field("name", "Workspace name")}
                <button className="primary">Create</button>
              </form>
            )}
            {type === "Join Workspace" && (
              <form onSubmit={form((p) => send("join", p))}>
                {field("code", "Joining code")}
                <button className="primary">Join</button>
              </form>
            )}
            {type === "Change Password" && (
              <form onSubmit={form((p) => send("password", p))}>
                {field("current", "Current password", "", "password")}
                {field("password", "New password", "", "password")}
                {field("repeat", "Confirm password", "", "password")}
                <button className="primary">Save</button>
              </form>
            )}
            {type === "Notifications" && (
              <>
                {reviewButtons}
                {schedule(alerts)}
                {uploads.map((x) => (
                  <button
                    key={x.id}
                    className="event"
                    onClick={modalFor("Document", x)}
                  >
                    {x.author} uploaded {x.name}
                  </button>
                ))}
                {!bell && <p>You're all caught up.</p>}
              </>
            )}
          </section>
        </div>
      )}
      {toast}
    </>
  );
}
createRoot(document.querySelector("#app")).render(<App />);
