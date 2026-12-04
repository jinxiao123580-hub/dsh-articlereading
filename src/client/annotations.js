import React from 'react';
import {paperRequest,paperIdForAddress} from './paper-mode.js';
const h=React.createElement;
import {selectionQuads,annotationAt} from './annotation-geometry.js';
import {ANNOTATION_COLORS,annotationColor} from '../annotation-colors.js';
export const NOTES_CSS=`.dpa-notes{position:fixed;right:18px;bottom:20px;z-index:1200;width:min(390px,calc(100vw - 32px));max-height:72vh;overflow:auto;padding:16px;border:1px solid #9aa6b9;border-radius:12px;background:var(--dsw-alias-bg-module-platform,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 10px 50px #0003;font:13px/1.7 system-ui}.dpa-notes button{font:inherit;padding:3px 8px;border:1px solid #9aa6b9;border-radius:6px;background:transparent;color:inherit;cursor:pointer}.dpa-notes button:disabled{opacity:.5;cursor:default}.dpa-notes textarea{box-sizing:border-box;width:100%;min-height:110px;margin:8px 0;padding:9px;border:1px solid #9aa6b9;border-radius:8px;background:transparent;color:inherit;font:inherit;resize:vertical}.dpa-notes ul{list-style:none;padding:0;margin:12px 0}.dpa-notes li{padding:10px 0;border-top:1px solid #8884}.dpa-notes p{white-space:pre-wrap;overflow-wrap:anywhere;margin:7px 0}.dpa-notes small{opacity:.7}.dpa-note-primary{background:#2563eb!important;color:white!important}.dpa-notes-error{color:#d03030}.dpa-pop{max-width:calc(100vw - 16px);flex-wrap:wrap}.dpa-note-colors{display:flex;gap:8px;margin:8px 0}.dpa-notes .dpa-note-swatch{width:29px;height:29px;padding:0;border:2px solid transparent;color:#172033;line-height:25px;text-align:center;border-radius:50%}.dpa-notes .dpa-note-swatch[aria-pressed=true]{border-color:#334155;box-shadow:0 0 0 2px Canvas}.dpa-note-dot{display:inline-block;flex:none;width:12px;height:12px;border-radius:50%;border:1px solid #6664}.dpa-pop .dpa-pop-swatch{width:23px;height:23px;border-radius:50%;padding:0;margin:2px;color:#172033;border:1px solid #fff9}.dpa-notes-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}`;
export function usePdfNotes({address,viewRef,ready,onReload,say}){
 const docId=paperIdForAddress(address),[opened,setOpened]=React.useState(false),[state,setState]=React.useState({annotations:[]}),[draft,setDraft]=React.useState(null),[busy,setBusy]=React.useState(false),[error,setError]=React.useState('');
 const [color,setColorState]=React.useState(()=>{try{return annotationColor(localStorage.getItem('dsh-article-mark-color')||'yellow').id;}catch{return 'yellow';}});
 const setColor=value=>{setColorState(value);try{localStorage.setItem('dsh-article-mark-color',value);}catch{}};
 const stateRef=React.useRef(state);stateRef.current=state;
 const epoch=React.useRef(0),locked=React.useRef(false),revision=React.useRef(null);
 React.useEffect(()=>{epoch.current++;revision.current=null;setOpened(false);setDraft(null);setState({annotations:[]});setError('');locked.current=false;setBusy(false);},[address]);
 const supported=()=>{if(docId)return true;say('请先在论文阅读模式导入这份 PDF，再保存标注与笔记。',true);return false;};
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
 React.useEffect(()=>{if(ready&&docId)load().catch(()=>{});},[ready,docId]);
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
   document.getSelection()?.removeAllRanges();say(result.historyWarning||(input.action==='undo'?'已撤销上一步标注修改。':input.action==='redo'?'已重做标注修改。':'已保存到当前 PDF，可撤销。'));
  }catch(e){if(token===epoch.current){const message=written?'批注已保存；预览刷新失败，请重新打开 PDF。':e.message;setError(message);setOpened(true);say(message,true);}}
  finally{if(token===epoch.current){locked.current=false;setBusy(false);}}
 };
 const highlight=async(selection,chosen=color)=>{if(!supported()||locked.current)return;try{const g=await geometry(selection);setColor(chosen);await save({action:'add',...g,color:chosen,text:''});}catch(e){say(e.message,true);}};
 const note=async selection=>{if(!supported())return;try{const g=await geometry(selection);await open();setDraft({action:'add',...g,color,text:''});}catch(e){say(e.message,true);}};
 const editAnnotation=async item=>{
  if(!supported()||locked.current)return;setOpened(true);setError('');
  try{const result=await load(),fresh=result?.annotations.find(a=>a.id===item.id);if(!fresh)throw Error('批注已变化，请刷新后重试。');if(fresh.readOnly){setDraft(null);setError('这条批注来自其他阅读器，当前仅显示内容。');viewRef.current?.scrollToPage(fresh.page);}else setDraft({...fresh,action:'update'});}catch(e){setError(e.message);}
 };
 const remove=item=>save({action:'delete',id:item.id,text:''});
 React.useEffect(()=>{
  const view=viewRef.current;if(!ready||!docId||!view?.container)return;
  const container=view.container;let down=null,moved=false,timer;
  const onDown=e=>{clearTimeout(timer);if(e.button!==0||container.closest('.dpa-image-mode')){down=null;return;}down={x:e.clientX,y:e.clientY};moved=false;};
  const onUp=e=>{moved=!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>4;};
  const onClick=e=>{
   clearTimeout(timer);if(moved||e.detail!==1||locked.current||container.closest('.dpa-image-mode'))return;
   const el=e.target.closest('.dpa-page');if(!el)return;const n=Number(el.dataset.page),rect=el.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
   timer=setTimeout(async()=>{try{if(view.disposed)return;const p=await view.doc.getPage(n),v=p.getViewport({scale:1}),[a,b]=v.convertToPdfPoint(x*v.width,y*v.height),hit=annotationAt(stateRef.current.annotations,n,a,b);if(hit&&!view.disposed){document.getSelection()?.removeAllRanges();editAnnotation(hit);}}catch{}},230);
  };
  container.addEventListener('pointerdown',onDown);container.addEventListener('pointerup',onUp);container.addEventListener('click',onClick);
  return()=>{clearTimeout(timer);container.removeEventListener('pointerdown',onDown);container.removeEventListener('pointerup',onUp);container.removeEventListener('click',onClick);};
 },[ready,docId,address]);
 const palette=(selected,choose)=>h('div',{className:'dpa-note-colors',role:'group','aria-label':'标注颜色'},ANNOTATION_COLORS.map(c=>h('button',{key:c.id,type:'button',className:'dpa-note-swatch',style:{background:c.hex},disabled:busy,title:c.name,'aria-label':c.name,'aria-pressed':selected===c.id,onClick:()=>choose(c.id)},selected===c.id?'✓':null)));
 const undo=()=>save({action:'undo',text:''}),redo=()=>save({action:'redo',text:''});
 const exportPdf=async()=>{if(!supported()||locked.current)return;setBusy(true);try{const bytes=await fileBytes(),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=decodeURIComponent(address.split('/').pop()).replace(/\.pdf$/i,'')+'-批注.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);say('已导出含批注的 PDF。');}catch(e){setError(e.message);}finally{setBusy(false);}};
 const refresh=async()=>{if(locked.current)return;setBusy(true);setError('');try{await load(true);}catch(e){setError(e.message);}finally{setBusy(false);}};
 const panel=opened?h('section',{className:'dpa-notes',role:'dialog','aria-label':'PDF 标注与笔记'},
  h('div',{className:'dpa-feature-head'},h('strong',null,'标注与笔记'),h('button',{type:'button',disabled:busy,onClick:()=>setOpened(false)},'关闭')),
  h('p',null,h('small',null,'保存到当前已导入 PDF，可在其他阅读器查看。每次保存前备份原文件。')),
  h('div',{className:'dpa-notes-actions'},h('button',{type:'button',disabled:busy,onClick:()=>note(null)},'当前页记笔记'),h('button',{type:'button',disabled:busy,onClick:exportPdf},'导出 PDF'),h('button',{type:'button',disabled:busy,onClick:refresh},'刷新'),h('button',{type:'button',disabled:busy||!state.canUndo,onClick:undo},'撤销'),h('button',{type:'button',disabled:busy||!state.canRedo,onClick:redo},'重做')),
  error?h('p',{role:'alert',className:'dpa-notes-error'},error):null,
  draft?h('div',null,h('p',null,(draft.action==='update'?'编辑笔记':'新增笔记')+' · 第 '+draft.page+' 页'),draft.quote?h('p',null,h('small',null,draft.quote.slice(0,300))):null,palette(draft.color,c=>setDraft({...draft,color:c})),h('textarea',{'aria-label':'笔记内容',placeholder:'写下你的理解、疑问或实验想法…',value:draft.text,maxLength:12000,disabled:busy,onChange:e=>setDraft({...draft,text:e.target.value})}),h('div',{className:'dpa-notes-actions'},h('button',{type:'button',className:'dpa-note-primary',disabled:busy||(draft.kind==='note'&&!draft.text.trim()),onClick:()=>save(draft)},busy?'正在保存…':'保存到 PDF'),h('button',{type:'button',disabled:busy,onClick:()=>setDraft(null)},'取消'),draft.action==='update'?h('button',{type:'button',disabled:busy,onClick:()=>remove(draft)},'删除标注'):null)):null,
  h('ul',null,state.annotations.map(a=>h('li',{key:a.id},h('div',{className:'dpa-notes-actions'},h('span',{className:'dpa-note-dot',style:{background:annotationColor(a.color||'yellow').hex}}),h('button',{type:'button',onClick:()=>viewRef.current?.scrollToPage(a.page)},'第 '+a.page+' 页 · '+(a.kind==='highlight'?'标注':'笔记')),a.readOnly?h('small',null,'其他阅读器批注'):null),a.quote?h('p',null,h('small',null,a.quote.slice(0,240))):null,a.text?h('p',null,a.text):h('small',null,'未添加笔记'),!a.readOnly?h('div',{className:'dpa-notes-actions'},h('button',{type:'button',disabled:busy,onClick:()=>editAnnotation(a)},'编辑笔记'),h('button',{type:'button',disabled:busy,onClick:()=>remove(a)},'删除')):null))),
  state.annotations.length===0&&!draft?h('p',null,'还没有批注。选中文字后点“标注”或“笔记”，也可为当前页记笔记。'):null
 ):null;
 return {open,highlight,note,panel,busy,color,setColor,colors:ANNOTATION_COLORS,undo,redo,canUndo:state.canUndo,canRedo:state.canRedo};
}
