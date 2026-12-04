import React from 'react';
import {insertIntoChat} from './chat.js';
const h=React.createElement;
export const PAPER_MODE='dsh-articlereading';
const memory=new Map();
export const storedPaper=id=>{if(memory.has(id))return memory.get(id);try{return JSON.parse(localStorage.getItem('cite-lens-paper:'+id)||'null');}catch{return null;}};
export const savePaper=(id,value)=>{memory.set(id,value);try{localStorage.setItem('cite-lens-paper:'+id,JSON.stringify(value));}catch{}if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('dsh-paper-changed'));};
export function activeSession(ctx){
 const state=ctx.sessions?.list?.getSnapshot?.();
 const id=ctx.sidebarRight?.mounted?.getSnapshot?.()||Object.values(state?.byId||{}).find(s=>(s.retainedBy?.mainView||0)>0)?.id;
 return {id,summary:state?.byId?.[id]};
}
export const isPaperMode=(ctx,id)=>ctx.sessions?.list?.getSnapshot?.()?.byId?.[id||activeSession(ctx).id]?.projectionValues?.agentPreset===PAPER_MODE;
export async function paperRequest(path,body){
 const response=await fetch('/api/dsh-articlereading'+path,{method:'POST',headers:{'content-type':'application/json','x-dsh-articlereading':'1'},body:JSON.stringify(body)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'论文处理失败。');return result;
}
export const paperIdForAddress=address=>String(address).match(/\/papers\/([a-f0-9]{64})\//)?.[1];
export function PaperModeDock({ctx,sessionId,addressFor}){
 const input=React.useRef(null),[revision,setRevision]=React.useState(0),[message,setMessage]=React.useState(''),[busy,setBusy]=React.useState(false);
 const id=sessionId||activeSession(ctx).id,active=isPaperMode(ctx,id),paper=storedPaper(id);
 React.useEffect(()=>{const changed=()=>setRevision(v=>v+1);window.addEventListener('dsh-paper-changed',changed);const stop=ctx.sessions?.list?.subscribe?.(changed),mounted=ctx.sidebarRight?.mounted?.subscribe?.(changed);return()=>{stop?.();mounted?.();window.removeEventListener('dsh-paper-changed',changed);};},[ctx]);
 const open=value=>{const address=addressFor(value.path,id);if(ctx.sidebarRight.openResourceIn)ctx.sidebarRight.openResourceIn(id,address);else if(activeSession(ctx).id===id)ctx.sidebarRight.openResource(address);};
 const importFile=React.useCallback(async file=>{
  if(!file||!id||busy)return;
  if(file.size>40000000){setMessage('请选择 40 MB 以内的 PDF。');return;}
  setBusy(true);setMessage('正在导入论文…');
  try{
   const response=await fetch('/api/dsh-articlereading/paper/import',{method:'POST',headers:{'content-type':'application/pdf','x-dsh-articlereading':'1','x-paper-name':encodeURIComponent(file.name)},body:file});
   const result=await response.json();if(!response.ok)throw Error(result.error||'PDF 导入失败。');
   savePaper(id,result);
   await fetch('/plugin-data/dsh-articlereading/cite-links',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({session:id,on:true})});
   open(result);
   if(activeSession(ctx).id===id)insertIntoChat(ctx,`已导入论文：${result.path.replace(/\\/g,'/')}\n\n问题：`,id);
   setMessage('已导入，右侧正在提取正文并开始预翻译。');setRevision(v=>v+1);
  }catch(error){setMessage(error.message);}finally{setBusy(false);}
 },[ctx,id,busy]);
 React.useEffect(()=>{
  if(!active)return;
  const fileFrom=transfer=>[...(transfer?.files||[])].find(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  const paste=e=>{const file=fileFrom(e.clipboardData);if(file){e.preventDefault();e.stopImmediatePropagation();importFile(file);}};
  const drop=e=>{const file=fileFrom(e.dataTransfer);if(file){e.preventDefault();e.stopImmediatePropagation();importFile(file);}};
  const over=e=>{if([...e.dataTransfer?.types||[]].includes('Files'))e.preventDefault();};
  document.addEventListener('paste',paste,true);document.addEventListener('drop',drop,true);document.addEventListener('dragover',over,true);
  return()=>{document.removeEventListener('paste',paste,true);document.removeEventListener('drop',drop,true);document.removeEventListener('dragover',over,true);};
 },[active,importFile]);
 if(!active)return null;
 return h('section',{className:'dpa-paper-dock','aria-label':'论文阅读模式'},
  h('div',null,h('strong',null,'论文阅读'),h('span',null,paper?' · '+paper.name:' · 拖入或粘贴 PDF，开始阅读')),
  h('div',{className:'dpa-image-actions'},h('button',{type:'button',onClick:()=>ctx.layout.selectPanel('dsh-articlereading/library')},'论文库'),h('button',{type:'button',disabled:busy,onClick:()=>input.current?.click()},paper?'换一篇论文':'导入论文'),paper?h('button',{type:'button',onClick:()=>{try{open(paper);setMessage('已打开论文。');}catch{setMessage('论文已保存，但右侧预览未能打开。请重试或重启 DSH。');}}},'打开论文'):null),
  h('input',{ref:input,type:'file',accept:'.pdf,application/pdf',hidden:true,'aria-label':'选择论文 PDF',onChange:e=>{importFile(e.target.files?.[0]);e.target.value='';}}),
  h('p',{role:'status'},message||'导入后用 DSH 默认模型预翻译，可暂停；划词优先显示本地缓存的所在句译文。'));
}
export function registerPaperMode(ctx,addressFor){
 ctx.effect(()=>ctx.slots.inject('conversation.input.dock',()=>ctx.slots.register({name:'conversation.input.dock',id:'cite-lens-paper-mode',order:-20},props=>h(PaperModeDock,{...props,ctx,addressFor}))),'dsh-articlereading: paper import dock');
}
