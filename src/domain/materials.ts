import JSON5 from 'json5';
import {localDate} from './time';
import {unzipSync,strFromU8} from 'fflate';
import {Temporal} from '@js-temporal/polyfill';
import {checksum,parseStudySource,sourceSchema,type SourceRoadmap} from './study-import';

// Only read literal data. Never mount source HTML or evaluate expressions.
function literal(text:string,name:string):unknown {
  const match=new RegExp(`\\b${name}\\s*=\\s*(?=[{\\[])`).exec(text);
  if(!match)throw Error(`Missing ${name} data.`);
  const start=match.index+match[0].length;
  let quote='',depth=0;
  for(let i=start;i<text.length;i++){
    const c=text[i]!;
    if(quote){if(c==='\\')i++;else if(c===quote)quote='';continue;}
    if(c==='"'||c==="'"){quote=c;continue;}
    if(text.startsWith('//',i)){const end=text.indexOf('\n',i);if(end<0)break;i=end;continue;}
    if(c==='['||c==='{')depth++;
    if((c===']'||c==='}')&&!--depth)return JSON5.parse(text.slice(start,i+1));
  }
  throw Error(`Incomplete ${name} data.`);
}
function object(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Expected a data record.');
  return Object.fromEntries(Object.entries(value));
}
function list(value:unknown):unknown[]{if(!Array.isArray(value))throw Error('Expected a list.');return value;}
function describe(value:unknown):string{
  if(Array.isArray(value))return value.map(describe).join(' · ');
  if(value&&typeof value==='object')return Object.entries(value).map(([k,v])=>`${k} — ${describe(v)}`).join('\n');
  return String(value??'');
}
function word(bytes:Uint8Array){
  const xml=unzipSync(bytes,{filter:f=>f.name==='word/document.xml'&&f.originalSize<12*1024*1024})['word/document.xml'];
  if(!xml)throw Error('Missing or oversized Word document.');
  const text=strFromU8(xml);
  if(/<!DOCTYPE/i.test(text))throw Error('External declarations are unsupported.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  return Array.from(doc.getElementsByTagName('w:p'),p=>({style:p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val'),
    line:Array.from(p.getElementsByTagName('w:t'),t=>t.textContent).join('').trim()})).filter(p=>p.line);
}
export async function materials(files:File[]){
  const roadmaps:SourceRoadmap[]=[],seen=new Set<string>(),companies=new Set<string>();
  const skipped:string[]=[],references:File[]=[];
  if(files.reduce((n,f)=>n+f.size,0)>60*1024*1024)throw Error('Choose up to 60 MiB at once.');
  const bank=files.some(f=>/^project_menu/i.test(f.name));
  for(const file of files){
    const name=file.name;
    if(/\.png$|^student_lookup/i.test(name)){references.push(file);continue;}
    if(file.size>20*1024*1024)throw Error(`${name} exceeds 20 MiB.`);
    const doc=/\.docx$/i.test(name)?word(new Uint8Array(await file.arrayBuffer())):null;
    const raw=doc?JSON.stringify(doc):await file.text();
    const hash=await checksum(raw);
    if(seen.has(hash)){skipped.push(name);continue;}
    seen.add(hash);
    const modules:SourceRoadmap['modules']=[];
    let title=name.replace(/\.[^.]+$/,''),section='Overview';
    function add(label:string,notes='',date?:string){
      if(!label.trim())return;
      const heading=section.slice(0,200);
      let group=modules.find(m=>m.title===heading);
      if(group?.title!==heading){group={title:heading,topics:[]};modules.push(group);}
      group.topics.push({title:label.trim().slice(0,200),description:[label.length>200?label:'',notes].filter(Boolean).join('\n'),...(date?{start_date:localDate.parse(date)}:{})});
    }
    try{
      if(doc){
        title=doc[0]?.line??title;
        let chapter='',question='',answer:string[]=[];
        const flush=()=>{if(question)add(question,answer.join('\n'));question='';answer=[];};
        for(const {style,line} of doc.slice(1)){
          if(style==='Heading1'){flush();chapter=section=line;}
          else if(style==='Heading2')section=[chapter,line].filter(Boolean).join(' · ');
          else if(/^Q\d+[.)]/.test(line)){flush();question=line;}
          else if(question)answer.push(line);
          else if(style==='ListParagraph'){if(!bank||!/^P\d+-\d+/.test(line))add(line);}
          else if(!chapter&&modules.length===0&&style!=='Heading3'&&line.length>15)add(line);
          else if(chapter&&line.length>15)add(line);
        }
        flush();
        if(!modules.length)for(const p of doc)add(p.line);
      }else if(/\.(md|txt)$/i.test(name)){
        for(const line of raw.split(/\r?\n/))if(/^#+ /.test(line))section=line.replace(/^#+ /,'').trim()||'Overview';else if(!/^\s*[-|: ]+$/.test(line))add(line);
      }else if(/const DATA\s*=/.test(raw)){
        const data=object(literal(raw,'DATA'));
        if(data.projects){title='Project ideas';for(const item of list(data.projects)){
          const p=object(item);section=`${p.phase} · ${p.level}`;add(`${p.id} · ${p.title}`,describe(p));
        }}else {title='Timetables';for(const [group,days] of Object.entries(object(data.timetable))){
          section=group;for(const [day,entries] of Object.entries(object(days)))for(const entry of list(entries)){
            const r=object(entry);add(`${day} ${r.start}–${r.end} · ${r.course_name}`,describe(r));
          }
        }}
      }else if(/const domains\s*=/.test(raw)){
        title='AI/ML mapping';for(const item of list(literal(raw,'domains'))){const d=object(item);section=`${d.ph} · ${d.t}`;
          for(const part of list(d.s)){const sub=object(part);add(String(sub.n),`${d.b}\n${describe(sub)}`);}}
        section='Specializations';for(const entry of list(literal(raw,'specs')))add(describe(entry));
      }else if(/const trackOrder/.test(raw)){
        title='Companies by role';for(const item of list(literal(raw,'data'))){const r=object(item);section=String(r.track);add(`${r.name} · ${r.role}`,describe(r));}
      }else if(/function addSector/.test(raw)){
        title='Company directory';for(const match of raw.matchAll(/addSector\("([^"]+)"[^[]*\[([\s\S]*?)\]\s*\)/g)){
          section=match[1]!;for(const row of match[2]!.matchAll(/"([^"\n]+\|[^"\n]+)"/g)){
            const line=row[1]!;if(companies.has(line))continue;companies.add(line);add(line.split('|')[0]!,line.replaceAll('|','\n'));
          }
        }
        if(!modules.length&&companies.size){skipped.push(name);continue;}
      }else if(/var SUB\s*=/.test(raw)){
        title='GATE DA roadmap';const subjects=object(literal(raw,'SUB')),topics=object(literal(raw,'T')),days=object(literal(raw,'NDAY'));
        const date=raw.match(/START\s*=\s*new Date\((\d+),(\d+),(\d+)\)/);
        if(!date)throw Error('Missing roadmap start.');
        const start=Temporal.PlainDate.from({year:Number(date[1]),month:Number(date[2])+1,day:Number(date[3])});
        let workday=0;
        for(const key of list(literal(raw,'order')).map(String)){
          section=String(subjects[key]);const parts=String(topics[key]).split(';'),count=Number(days[key]);
          if(!Number.isInteger(count)||count<1||count>365)throw Error('Invalid workday count.');
          let i=0;for(let j=0;j<count;j++,workday++){
            const day=start.add({days:2+workday+2*Math.floor(workday/5)}).toString();
            for(let n=0;n<Math.floor(parts.length/count)+Number(j<parts.length%count);n++)add(parts[i++]!,'Concept + PYQs',day);
          }
        }
        section='Weekend review';list(literal(raw,'MK')).forEach((mock,i)=>{add(String(mock),'Timed mock',start.add({days:i*7}).toString());add('Analyse mistakes and revise','',start.add({days:i*7+1}).toString());});
      }else if(/const TIMETABLE\s*=/.test(raw)){
        title='Weekly routine';const expanded=raw.replace(/\.\.\.(TT_\w+|SLEEP)\b/g,(_,key:string)=>JSON.stringify(list(literal(raw,key))).slice(1,-1));
        for(const [day,items] of Object.entries(object(literal(expanded,'TIMETABLE')))){
          section=day;for(const item of list(items)){const r=object(item);add(`${r.t} · ${r.a}`,describe(r));}
        }
        for(const key of ['WEEKDAY_ITEMS','WEEKEND_ITEMS']){section=key;for(const item of list(literal(raw,key)))add(String(object(item).text));}
        section='Meals';for(const row of raw.matchAll(/<tr>\s*<td class="mess-day">([\s\S]*?)<\/tr>/gi))add(row[1]!.replace(/<[^>]+>/g,' ').replace(/\s+/g,' '));
      }else if(/gateprep/i.test(name)){
        title='GATE preparation';for(const match of raw.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').matchAll(/<(h2|li|tr|p)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
          const line=match[2]!.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().replaceAll('&amp;','&');if(match[1]==='h2')section=line||'Overview';else add(line);
        }
      }else {const source=parseStudySource(name,raw);if(!source.roadmaps)throw Error('Select schedules separately.');roadmaps.push(...source.roadmaps);continue;}
      if(!modules.length)throw Error('No readable entries.');
      modules.forEach((group,i)=>{
        group.source_key=`file/${hash}/${i}`;
        group.topics.forEach((topic,j)=>{topic.source_key=`file/${hash}/${i}/${j}`;});
      });
      roadmaps.push({title,source_key:`file/${hash}`,modules});
    }catch(e){throw Error(`${name} — ${e instanceof Error?e.message:'Cannot read data'}`);}
  }
  return {source:roadmaps.length?sourceSchema.parse({version:1,kind:'study',roadmaps}):null,skipped,references};
}

export async function lookup(file:File,query:string){
  return list(literal(await file.text(),'STUDENTS')).map(describe).filter(row=>row.toLowerCase().includes(query.toLowerCase())).slice(0,10);
}
