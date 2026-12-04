import React from 'react';
import {paperRequest,paperIdForAddress} from './paper-mode.js';
const h=React.createElement;
import {selectionQuads} from './annotation-geometry.js';
export const NOTES_CSS=`.dpa-notes{position:fixed;right:18px;bottom:20px;z-index:1200;width:min(390px,calc(100vw - 32px));max-height:72vh;overflow:auto;padding:16px;border:1px solid #9aa6b9;border-radius:12px;background:var(--dsw-alias-bg-module-platform,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 10px 50px #0003;font:13px/1.7 system-ui}.dpa-notes button{font:inherit;padding:3px 8px;border:1px solid #9aa6b9;border-radius:6px;background:transparent;color:inherit;cursor:pointer}.dpa-notes button:disabled{opacity:.5;cursor:default}.dpa-notes textarea{box-sizing:border-box;width:100%;min-height:110px;margin:8px 0;padding:9px;border:1px solid #9aa6b9;border-radius:8px;background:transparent;color:inherit;font:inherit;resize:vertical}.dpa-notes ul{list-style:none;padding:0;margin:12px 0}.dpa-notes li{padding:10px 0;border-top:1px solid #8884}.dpa-notes p{white-space:pre-wrap;overflow-wrap:anywhere;margin:7px 0}.dpa-notes small{opacity:.7}.dpa-note-primary{background:#2563eb!important;color:white!important}.dpa-notes-error{color:#d03030}.dpa-pop{max-width:calc(100vw - 16px);flex-wrap:wrap}.dpa-notes-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}`;
export function usePdfNotes({address,viewRef,onReload,say}){
 const docId=paperIdForAddress(address),[opened,setOpened]=React.useState(false),[state,setState]=React.useState({annotations:[]}),[draft,setDraft]=React.useState(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState('');
 const epoch=React.useRef(0),locked=React.useRef(false),revision=React.useRef(null);
 React.useEffect(()=>{epoch.current++;revision.current=null;setOpened(false);setDraft(null);setState({annotations:[]});setError('');locked.current=false;setBusy(false);},[address]);
 const supported=()=>{if(docId)return true;say('请先在论文阅读模式导入这份 PDF，再保存标黄与笔记。',true);return false;};
 const fileBytes=async()=>{
  const r=await fetch('/api/dsh-articlereading/paper/annotations/file',{method:'POST',headers:{'content-type':'application/json','x-dsh-articlereading':'1'},body:JSON.stringify({docId})});
  if(!r.ok){const d=await r.json();throw Error(d.error||'读取带批注 PDF 失败。');}return new Uint8Array(await r.arrayBuffer());
 };
 const load=async(refresh=false)=>{
  const token=epoch.current,result=await paperRequest('/paper/annotations/list',{docId});
  if(token!==epoch.current)return null;
  if(refresh||revision.current&&revision.current!==result.revision){const bytes=await fileBytes();if(token!==epoch.current)return null;onReload(bytes);}
  revision.current=result.revision;setState(result);return result;
 };
 const open=async()=>{if(!supported())return;setOpened(true);setError('');try{await load();}catch(e){setError(e.message);}};
 const geometry=async selection=>{
  const view=viewRef.current;if(!view?.doc)throw Error('请等待 PDF 打开。');
  if(selection?.endPage&&selection.endPage!==selection.page)throw Error('保存批注时请在同一页内选文；多页可逐页标记。');
  const page=selection?.page||view.currentPage,p=await view.doc.getPage(page),viewport=p.getViewport({scale:1});
  const quadPoints=selectionQuads(viewport,selection?.boxes||[{x:.92,y:.04,w:18/viewport.width,h:18/viewport.height}]);
  if(!quadPoints.length)throw Error('未取得选文位置，请重新选择。');
  return {page,quadPoints,quote:selection?.text||'',kind:selection?'highlight':'note'};
 };
 const save=async input=>{
  if(locked.current||!supported())return;locked.current=true;setBusy(true);setError('');const token=epoch.current;
  let written=false;
  try{
   // Do not silently overwrite a document revision on edits.
   if(!revision.current)await load();
   if(token!==epoch.current)return;
   const result=await paperRequest('/paper/annotations/save',{docId,...input,revision:revision.current});written=true;
   if(token!==epoch.current)return;revision.current=result.revision;setState(result);setDraft(null);
   const bytes=await fileBytes();if(token!==epoch.current)return;onReload(bytes);
   document.getSelection()?.removeAllRanges();say('已保存到当前 PDF，原文件已备份。');
  }catch(e){if(token===epoch.current){const message=written?'批注已保存；预览刷新失败，请重新打开 PDF。':e.message;setError(message);setOpened(true);say(message,true);}}
  finally{if(token===epoch.current){locked.current=false;setBusy(false);}}
 };
 const highlight=async selection=>{if(!supported()||locked.current)return;try{const g=await geometry(selection);await save({action:'add',...g,text:''});}catch(e){say(e.message,true);}};
 const note=async selection=>{if(!supported())return;try{const g=await geometry(selection);await open();setDraft({action:'add',...g,text:''});}catch(e){say(e.message,true);}};
 const exportPdf=async()=>{if(!supported()||locked.current)return;setBusy(true);try{const bytes=await fileBytes(),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=decodeURIComponent(address.split('/').pop()).replace(/\.pdf$/i,'')+'-批注.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);say('已导出含批注的 PDF。');}catch(e){setError(e.message);}finally{setBusy(false);}};
 const refresh=async()=>{if(locked.current)return;setBusy(true);setError('');try{await load(true);}catch(e){setError(e.message);}finally{setBusy(false);}};
 const panel=opened?h('section',{className:'dpa-notes',role:'dialog','aria-label':'PDF 笔记与标黄'},
  h('div',{className:'dpa-feature-head'},h('strong',null,'笔记与标黄'),h('button',{type:'button',disabled:busy,onClick:()=>setOpened(false)},'关闭')),
  h('p',null,h('small',null,'保存到当前已导入 PDF，可在其他阅读器查看。每次保存前备份原文件。')),
  h('div',{className:'dpa-notes-actions'},h('button',{type:'button',disabled:busy,onClick:()=>note(null)},'当前页记笔记'),h('button',{type:'button',disabled:busy,onClick:exportPdf},'导出 PDF'),h('button',{type:'button',disabled:busy,onClick:refresh},'刷新')),
  error?h('p',{role:'alert',className:'dpa-notes-error'},error):null,
  draft?h('div',null,h('p',null,(draft.action==='update'?'编辑笔记':'新增笔记')+' · 第 '+draft.page+' 页'),draft.quote?h('p',null,h('small',null,draft.quote.slice(0,300))):null,h('textarea',{'aria-label':'笔记内容',placeholder:'写下你的理解、疑问或实验想法…',value:draft.text,maxLength:12000,disabled:busy,onChange:e=>setDraft({...draft,text:e.target.value})}),h('div',{className:'dpa-notes-actions'},h('button',{type:'button',className:'dpa-note-primary',disabled:busy||!draft.text.trim(),onClick:()=>save(draft)},busy?'正在保存…':'保存到 PDF'),h('button',{type:'button',disabled:busy,onClick:()=>setDraft(null)},'取消'))):null,
  h('ul',null,state.annotations.map(a=>h('li',{key:a.id},h('div',{className:'dpa-notes-actions'},h('button',{type:'button',onClick:()=>viewRef.current?.scrollToPage(a.page)},'第 '+a.page+' 页 · '+(a.kind==='highlight'?'标黄':'笔记')),a.readOnly?h('small',null,'其他阅读器批注'):null),a.quote?h('p',null,h('small',null,a.quote.slice(0,240))):null,a.text?h('p',null,a.text):h('small',null,'未添加笔记'),!a.readOnly?h('div',{className:'dpa-notes-actions'},h('button',{type:'button',disabled:busy,onClick:()=>{setDraft({...a,action:'update'});setError('');}},'编辑笔记'),h('button',{type:'button',disabled:busy,onClick:()=>{if(window.confirm('删除这条标黄或笔记？更改会保存到当前 PDF，保存前会保留备份。'))save({action:'delete',id:a.id,text:''});}},'删除')):null))),
  state.annotations.length===0&&!draft?h('p',null,'还没有批注。选中文字后点“标黄”或“笔记”，也可为当前页记笔记。'):null
 ):null;
 return {open,highlight,note,panel,busy};
}
