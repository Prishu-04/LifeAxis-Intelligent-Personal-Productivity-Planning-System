import { z } from 'zod';
import { localDate } from './time';

const text=z.string().trim().min(1).max(200);
const topic=z.strictObject({source_key:z.string().min(1).max(300).optional(),title:text,description:z.string().max(5000).optional(),
  status:z.enum(['not_started','learning','practising','revision']).optional(),start_date:localDate.optional(),end_date:localDate.optional(),
  next_review:localDate.optional(),duration_min:z.number().int().positive().max(1440).optional(),resources:z.array(z.strictObject({title:text,url:z.url({protocol:/^https?$/})})).max(50).optional(),prerequisites:z.array(z.string().min(1).max(300)).max(100).optional()});
const moduleSchema=z.strictObject({source_key:z.string().min(1).max(300).optional(),title:text,description:z.string().max(5000).optional(),start_date:localDate.optional(),end_date:localDate.optional(),topics:z.array(topic).max(10000)});
const roadmap=z.strictObject({source_key:z.string().min(1).max(300).optional(),title:text,domain_slug:z.string().min(1).max(100).optional(),description:z.string().max(5000).optional(),start_date:localDate.optional(),end_date:localDate.optional(),modules:z.array(moduleSchema).max(1000)});
const course=z.strictObject({source_key:z.string().min(1).max(300).optional(),code:text,title:text,instructor:z.string().max(200).optional(),room:z.string().max(200).optional(),credits:z.number().nonnegative().optional()});
export const sourceSchema=z.strictObject({version:z.literal(1),kind:z.enum(['study','university']),roadmaps:z.array(roadmap).max(200).optional(),semester:z.object({title:text,academic_year:text,term:text,start_date:localDate,end_date:localDate,courses:z.array(course).max(500)}).strict().optional()})
  .refine(s=>s.kind==='study'?!!s.roadmaps?.length:!!s.semester,'Source has no matching records.');
export type Source=z.infer<typeof sourceSchema>;
export type SourceRoadmap=z.infer<typeof roadmap>;

function cleanHTML(html:string) {
  return html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|template|iframe|object|svg|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
    .replace(/<(script|style|template|iframe|object|svg|noscript)\b[^>]*\/?\s*>/gi,' ')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,' ')
    .replace(/javascript\s*:/gi,'');
}
function entities(s:string) {return s.replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/&#(\d+);/g,(_,n:string)=>String.fromCodePoint(Math.min(0x10ffff,Number(n))));}
function plain(s:string) {return entities(s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim());}
function attr(tag:string,name:string) {return tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i'))?.slice(1).find(Boolean);}

export function parseCSV(input:string) {
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
  for(let i=0;i<input.length;i++) {
    const c=input[i]!;
    if(quoted&&c==='"'&&input[i+1]==='"'){cell+='"';i++;continue;}
    if(c==='"'){quoted=!quoted;continue;}
    if(!quoted&&(c===','||c==='\n'||c==='\r')) {
      row.push(cell.trim());cell='';if(c===',')continue;
      if(c==='\r'&&input[i+1]==='\n')i++;
      if(row.some(Boolean))rows.push(row);row=[];continue;
    }
    cell+=c;
  }
  if(quoted) throw Error('CSV contains an unclosed quoted field.');
  row.push(cell.trim());if(row.some(Boolean))rows.push(row);
  if(!rows.length) throw Error('CSV is empty.');
  const headers=rows.shift()!.map(h=>h.toLowerCase().replace(/\s+/g,'_'));
  if(new Set(headers).size!==headers.length||headers.some(h=>!h))throw Error('CSV headers must be unique and nonempty.');
  return rows.map((cells,index)=>Object.fromEntries(headers.map((key,i)=>[key,cells[i]??'']).concat([['__row',String(index+2)]])));
}

export function parseStudySource(filename:string,content:string):Source {
  if(content.length>20*1024*1024)throw Error('Source exceeds 20 MiB.');
  const ext=filename.toLowerCase().split('.').at(-1);
  if(ext==='json') {
    let raw:unknown;try{raw=JSON.parse(content);}catch{throw Error('Invalid JSON source.');}
    return sourceSchema.parse(raw);
  }
  if(ext==='csv') {
    const rows=parseCSV(content);
    if(rows.some(row=>row.course_code||row.course_title)) {
      const first=rows[0]!;
      const semester={title:first.semester_title||'Imported semester',academic_year:first.academic_year||'Imported',term:first.term||'Imported term',
        start_date:first.semester_start||first.start_date||'',end_date:first.semester_end||first.end_date||'',
        courses:rows.map(row=>({source_key:row.source_key||`csv/course/${row.course_code}`,code:row.course_code||'',title:row.course_title||row.title||'',
          ...(row.instructor?{instructor:row.instructor}:{}),...(row.room?{room:row.room}:{}),...(row.credits?{credits:Number(row.credits)}:{})}))};
      return sourceSchema.parse({version:1,kind:'university',semester});
    }
    const grouped=new Map<string,Map<string,Array<Record<string,string>>>>();
    for(const row of rows) {
      const domain=row.domain||row.roadmap||'Imported study';const moduleName=row.module||'Imported module';
      if(!row.topic&&!row.title)continue;
      const groups=grouped.get(domain)??new Map();grouped.set(domain,groups);
      const topics=groups.get(moduleName)??[];groups.set(moduleName,topics);
      topics.push({title:row.topic||row.title||'',source_key:row.source_key||`csv/${row.__row}`,status:row.status||'not_started',start_date:row.start_date||row.date||'',end_date:row.end_date||'',next_review:row.next_review||'',duration_min:row.duration_min||'',description:row.description||''});
    }
    const roadmaps=[...grouped].map(([title,groups])=>({
      title,source_key:`csv/roadmap/${title}`,
      modules:[...groups].map(([moduleName,topics])=>({
        title:moduleName,source_key:`csv/module/${title}/${moduleName}`,
        topics:topics.map(t=>({title:t.title,source_key:t.source_key,status:t.status,
          ...(t.start_date?{start_date:t.start_date}:{}),...(t.end_date?{end_date:t.end_date}:{}),
          ...(t.next_review?{next_review:t.next_review}:{}),...(t.duration_min?{duration_min:Number(t.duration_min)}:{}),...(t.description?{description:t.description}:{})})),
      })),
    }));
    return sourceSchema.parse({version:1,kind:'study',roadmaps});
  }
  if(ext!=='html'&&ext!=='htm')throw Error('Choose a JSON, CSV or HTML source.');
  const safe=cleanHTML(content);
  const sections=[...safe.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section\s*>/gi)];
  const roadmaps:unknown[]=[];
  for(const section of sections) {
    const heading=section[2]!.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i);
    if(!heading)continue;
    const moduleMatches=[...section[2]!.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article\s*>/gi)];
    const modules=moduleMatches.map((m,mi)=>{
      const title=plain(m[2]!.match(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/i)?.[1]??'');
      const topics=[...m[2]!.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li\s*>/gi)].map((item,ti)=>({
        source_key:attr(item[1]!, 'data-source-key')||`${attr(section[1]!, 'id')||plain(heading[1]!)}:${attr(m[1]!, 'id')||mi}:${attr(item[1]!, 'id')||ti}`,
        title:plain(item[2]!),...(attr(item[1]!, 'data-date')?{start_date:attr(item[1]!, 'data-date')}:{})}));
      return {title,source_key:attr(m[1]!, 'data-source-key')||`${attr(section[1]!, 'id')||plain(heading[1]!)}:module:${mi}`,topics};
    }).filter(m=>m.title&&m.topics.length);
    if(modules.length)roadmaps.push({title:plain(heading[1]!),source_key:attr(section[1]!, 'data-source-key')||attr(section[1]!, 'id')||`html/roadmap/${roadmaps.length}`,modules});
  }
  if(!roadmaps.length)throw Error('No supported study hierarchy found. Use version 1 JSON or CSV with domain,module,topic columns.');
  return sourceSchema.parse({version:1,kind:'study',roadmaps});
}

export async function checksum(content:string) {
  const bytes=new TextEncoder().encode(content);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return [...hash].map(n=>n.toString(16).padStart(2,'0')).join('');
}
