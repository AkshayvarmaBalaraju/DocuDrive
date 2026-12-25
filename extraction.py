"""Local PDF text and OCR to editable suggestions. Never writes calendar events."""
from pathlib import Path
from datetime import datetime
import re
import dateparser

MONTH = r'(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
DAY = r'\d{1,2}(?:st|nd|rd|th)?'
DATE = re.compile(rf'\b(?:\d{{4}}-\d\d?-\d\d?|\d\d?[./-]\d\d?[./-](?:\d{{4}}|\d\d)|{DAY}[ -]+{MONTH}\.?[ ,-]+\d{{4}}|{MONTH}\.? +{DAY}[ ,]+\d{{4}})\b', re.I)
CLOCK = re.compile(r'\b(?:[01]?\d|2[0-3])(?::[0-5]\d(?:\s*[ap]m)?|\s*[ap]m)\b',re.I)
TYPES = {'Exam':'exam|midterm|test|practical|viva|quiz','Project':'project|abstract|presentation','Assignment':'assignment|problem set|homework','Deadline':'deadline|submit|submission|last date|registration|due|apply|seminar|workshop','Holiday':'holiday|closed|vacation|christmas|boxing day','Academic':'semester|classes|reopen|resum|commenc|reschedul|postpon|reassign|revis'}
JOINT = re.compile(rf'\b({DAY})\s*(?:and|&|,|to|-)\s*({DAY})\s+({MONTH}\.?[ ,]+\d{{4}})\b',re.I)

def clock(text):
    m=CLOCK.search(text)
    if not m: return ''
    val=m[0].upper().replace(' ','')
    for fmt in ('%I:%M%p','%H:%M','%I%p'):
        try: return datetime.strptime(val,fmt).strftime('T%H:%M')
        except ValueError: pass
    return ''

def extract(text):
    found=[]
    timetable=bool(re.search(r'exam',text,re.I) and re.search(r'time\s*table|date\s*&\s*day|exam schedule',text,re.I))
    common=re.search(r'exam\s*time\b\s*:?\s*([^\n]+)',text,re.I)
    start=clock(common[1]) if timetable and common else ''
    previous=''
    for raw in re.split(r'\n|(?<=[;])\s+|(?<=[a-z0-9])\.\s+(?=[A-Z])',text):
        line=' '.join(raw.split())
        if not line: continue
        line=JOINT.sub(r'\1 \3 and \2 \3',line)
        matches=list(DATE.finditer(line))
        if not matches:
            previous=line[-180:]
            continue
        if re.match(r'^(?:date|dated|issued|issue date|date of issue|printed|published)\b',line,re.I) and len(matches)==1:
            previous=''
            continue
        context=(previous+' '+line if matches[0].start()<4 else line).strip()
        previous=''
        kind=next((k for k,v in TYPES.items() if re.search(v,context,re.I)),None)
        if timetable: kind='Exam'
        if not kind and DATE.fullmatch(line): continue
        if re.search(r'cancelled',line,re.I): continue
        for i,m in enumerate(matches):
            if re.search(r'(?:issued|published|printed|date of issue|^date)\s*(?:on)?\s*:?\s*$',line[:m.start()],re.I): continue
            token=m[0]
            date=dateparser.parse(token,languages=['en'],settings={'DATE_ORDER':'YMD' if re.match(r'^\d{4}-',token) else 'DMY','PREFER_LOCALE_DATE_ORDER':False,'STRICT_PARSING':True})
            if not date: continue
            fragment=line[m.end():matches[i+1].start() if i+1<len(matches) else None]
            when=date.strftime('%Y-%m-%d')+(clock(fragment) or (clock(DATE.sub('',line)) if len(matches)==1 else '') or start)
            title=CLOCK.sub('',DATE.sub('',context)).strip(' .,:-')
            title=re.sub(r'(\s+(at|on|by|before|or)|[\s:.,-])+$','',title,flags=re.I)
            if timetable: title='Supplementary exam' if re.search('supplementary',text,re.I) else 'Examination'
            elif kind=='Holiday':
                reason=re.split('on account of|for the occasion of',context,flags=re.I)[-1].strip(' .')
                names=re.split(r'\s+and\s+',reason,flags=re.I)
                if reason!=context.strip(' .'): title=names[i] if len(names)==len(matches) else reason
            elif re.search(r'resume|reopen',line,re.I): title='Academic activities resume'
            item=dict(title=title[:120] or kind or 'Review date',stamp=when,kind=kind or 'Review')
            if item not in found: found.append(item)
            if len(found)>=100: return found
    return found

def scan_pdf(pdf):
    results=[]
    budget=10
    for index in range(min(len(pdf),100)):
        page=pdf[index]
        text=page.get_text()[:20000]
        if len(text.strip())<20 and budget and page.get_images() and max(page.rect.width,page.rect.height)<1600:
            budget-=1
            layer=page.get_textpage_ocr(full=True,dpi=200,tessdata=str(Path(__file__).resolve().parent))
            text=page.get_text(textpage=layer)[:20000]
        for event in extract(text):
            if event not in results: results.append(event)
            if len(results)>=100: return results
    return results


