import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, RotateCcw } from 'lucide-react';
import { Button, Dialog, IconButton } from '../../components/ui';
import { defaultLayout, layoutSchema, moveWidget, widgets, type Breakpoint, type Layout } from '../../domain/dashboard';
import type { Local } from './settings';
import { message } from './service';

export function LayoutEditor({local,screen,close}:{local:Local;screen:Breakpoint;close:()=>void}) {
  const {workspace,revisions}=local.state;
  const [revision]=useState(revisions[workspace.id]!);
  const [rows,setRows]=useState(()=>workspace.settings.dashboard_layouts?.[screen]??defaultLayout(screen));
  const [drag,setDrag]=useState<number>();
  const [target,setTarget]=useState<number>();
  const [announcement,announce]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  function move(from:number,to:number) {
    const next=moveWidget(rows,from,to);
    if(next===rows) return;
    setRows(next);
    announce(`${widgets[next[to]!.id]} moved to position ${to+1} of ${rows.length}.`);
  }
  function patch(index:number,fields:Partial<Pick<Layout[number],'size'|'hidden'>>) {
    setRows(rows.map((r,i)=>i===index?{...r,...fields}:r));
  }
  function finish() {setDrag(undefined);setTarget(undefined);}
  async function save() {
    const result=layoutSchema.safeParse(rows);
    if(!result.success) { fail(result.error.issues[0]!.message); return; }
    setBusy(true);fail('');
    try { await local.repo.saveLayout(screen,result.data,revision); close(); }
    catch(e) {fail(message(e));setBusy(false);}
  }
  return <Dialog title="Customize Today" close={()=>{if(!busy) close();}}>
    <p>Editing the {screen} layout. Drag a handle or use the arrows to reorder.{screen==='mobile'?' Mobile uses one column.':''}</p>
    <fieldset disabled={busy} className="layout-controls">
      <ol>{rows.map(({id,hidden,size},index)=>{
        const label=widgets[id];
        return <li key={id} data-row={index} data-target={target===index}>
          <span className="grip" aria-hidden="true" onPointerDown={e=>{
            if(e.button!==0 || busy) return;
            e.currentTarget.setPointerCapture(e.pointerId);setDrag(index);
          }} onPointerMove={e=>{
            if(drag!==index || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const row=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-row]');
            setTarget(row?Number(row.dataset.row):undefined);
          }} onPointerUp={()=>{if(drag===index && target!==undefined) move(index,target);finish();}} onPointerCancel={finish}>
            <GripVertical/>
          </span>
          <span>{label}{hidden && <small>Hidden</small>}</span>
          {screen!=='mobile' && <select value={size} aria-label={`${label} size`} onChange={e=>patch(index,{size:e.target.value==='wide'?'wide':'standard'})}>
            <option value="standard">Standard</option><option value="wide">Wide</option>
          </select>}
          <IconButton label={`Move ${label} up`} disabled={!index} onClick={()=>move(index,index-1)}><ArrowUp/></IconButton>
          <IconButton label={`Move ${label} down`} disabled={index===rows.length-1} onClick={()=>move(index,index+1)}><ArrowDown/></IconButton>
          <IconButton label={`${hidden?'Restore':'Hide'} ${label}`} onClick={()=>patch(index,{hidden:!hidden})}>{hidden?<Eye/>:<EyeOff/>}</IconButton>
        </li>;
      })}</ol>
      <span role="status" className="sr-only">{announcement}</span>
      {error && <p role="alert">{error}</p>}
      <div className="layout-actions"><Button variant="ghost" onClick={()=>{setRows(defaultLayout(screen));fail('');announce('Default layout restored.');}}><RotateCcw/>Reset layout</Button>
        <Button loading={busy} onClick={save}>Save layout</Button></div>
    </fieldset>
  </Dialog>;
}
