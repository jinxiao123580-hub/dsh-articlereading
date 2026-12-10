import {registerCompactCitations,CITATION_CSS} from './citation-chips.js';
import {mountFocus} from './focus-layout.js';
// dsh-articlereading — browser half.
//
// Takes over .pdf in dsh's Files tab (a "plugin" priority preview ranks above
// the built-in one) with a pdf.js view whose text can be selected. Selecting
// text shows Quote / Ask / Explain / Check this; each puts the passage, tagged
// "file · p.N", into the composer of the chat you are in. Replies that cite
// [p.N] get those citations turned into links that jump the PDF.

import React from 'react';
import {registerLibraryPage,LIBRARY_CSS} from './library.js';
import {usePdfNotes,NOTES_CSS} from './annotations.js';
import {registerPaperMode,paperRequest,paperIdForAddress,isPaperMode,activeSession} from './paper-mode.js';
import { PdfView, selectionInPdf } from './viewer.js';
import { selectionEnds, dragSelectionEnd, adjustByKey } from './selection.js';
import { ACTIONS, formatQuote, insertIntoChat, insertImageIntoChat } from './chat.js';
import { ViewerRegistry, installPageLinks, HIGHLIGHT } from './pagelinks.js';
import {between} from './figures.js';
import TEXT_LAYER_CSS from '../textlayer.css';
import { CiteLinksHeaderButton, CHIP_CSS, lastSessionId } from './chip.js';

const h = React.createElement;
const { useEffect, useRef, useState, useCallback } = React;

export const PREVIEW_ID = 'dsh-articlereading/pdf';
// Every service apply() or the body touches must be declared, or the loader
// refuses the read ("cannot get property … without inject").
export const inject = ['slots', 'documentPreviews', 'sessions', 'conversation', 'sidebarRight','layout','uiWorkspace','workspaces'];

/** The plugin's root context, for the body (a preview body gets no ctx of its own). */
let rootCtx = null;
export const registry = new ViewerRegistry();

/* ---- look ------------------------------------------------------------------ */

const STYLE_ID = 'dsh-articlereading-style';
const CSS = [
  '.dpa-image-mode .dpa-page{cursor:crosshair;touch-action:none}.dpa-image-mode .textLayer{pointer-events:none;user-select:none}.dpa-image-box{position:absolute;pointer-events:none;z-index:4;border:2px solid #2563eb;background:#2563eb18;box-sizing:border-box}.dpa-feature img{display:block;max-width:100%;max-height:200px;object-fit:contain;margin:10px auto;background:#fff}.dpa-image-actions{display:flex;flex-wrap:wrap;gap:8px}.dpa-btn[aria-pressed=true]{background:#2563eb;color:#fff}',
  '.dpa-paper-dock{margin:8px 16px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:12px;font:13px/1.6 system-ui;color:var(--dsw-alias-label-primary,CanvasText);background:var(--dsw-alias-bg-module-platform,Canvas)}.dpa-paper-dock button,.dpa-pretranslate button{font:inherit;color:inherit;background:transparent;border:1px solid #9aa6b9;border-radius:6px;padding:3px 8px;cursor:pointer}.dpa-paper-dock p{margin:6px 0 0;opacity:.75}.dpa-pretranslate{padding:7px 12px;font:12px/1.6 system-ui;border-bottom:1px solid var(--dsw-alias-border-l2,#ddd);color:var(--dsw-alias-label-primary,CanvasText);display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dpa-pretranslate progress{width:100px}.dpa-cache-badge{font-size:12px;opacity:.7}',
  '.dpa-feature{position:fixed;right:18px;bottom:20px;z-index:1100;width:min(390px,calc(100vw - 32px));max-height:65vh;overflow:auto;padding:16px;background:var(--dsw-alias-bg-module-platform,Canvas);color:var(--dsw-alias-label-primary,CanvasText);border:1px solid #9aa6b9;border-radius:12px;box-shadow:0 10px 50px #0003;font:13px/1.8 system-ui}.dpa-feature-head{display:flex;justify-content:space-between;gap:12px}.dpa-feature button{font:inherit;padding:3px 8px;border:1px solid #9aa6b9;border-radius:6px;background:transparent;color:inherit;cursor:pointer}.dpa-feature-text{white-space:pre-wrap;margin:12px 0;overflow-wrap:anywhere}',
  '.dpa-root{display:flex;flex-direction:column;min-height:100%;background:var(--dsw-alias-bg-module-platform,Canvas)}',
  '.dpa-root.dpa-own-scroll{height:100%;overflow:auto}',
  '.dpa-bar{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:6px;padding:6px 10px;font-size:12px;'
    + 'background:var(--dsw-alias-bg-module-platform,Canvas);border-bottom:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));color:var(--dsw-alias-label-primary,CanvasText)}',
  '.dpa-bar input{width:44px;text-align:right;background:transparent;color:inherit;border:1px solid rgba(128,128,128,.4);border-radius:5px;padding:2px 4px;font:inherit}',
  '.dpa-bar .dpa-btn,.dpa-bar input,.dpa-bar>span:not(.dpa-note):not(.dpa-spacer){flex-shrink:0;white-space:nowrap}',
  '.dpa-btn{border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;border-radius:6px;padding:2px 8px;cursor:pointer;font:inherit}',
  '.dpa-btn:hover{background:rgba(128,128,128,.18)}',
  '.dpa-spacer{flex:1}',
  '.dpa-note{min-width:0;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.dpa-note.dpa-err{color:#ff7b72;opacity:1}',
  '.dpa-pages{display:flex;flex-direction:column;align-items:center;gap:14px;padding:16px 16px 40px}',
  '.dpa-page{position:relative;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.35);flex:none;cursor:text;contain:layout paint}',
  // A page still loading: a soft grey shimmer instead of a blank white box.
  // The sweep is a transformed pseudo-element, so the GPU moves it without
  // repainting the page each frame (animating background-position did).
  '.dpa-page.dpa-pending{background:#dedee2;overflow:hidden}',
  '.dpa-page.dpa-pending::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);transform:translateX(-100%);animation:dpa-shimmer 1.3s linear infinite;will-change:transform;pointer-events:none}',
  '@keyframes dpa-shimmer{to{transform:translateX(100%)}}',
  '.dpa-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .12s ease-out}',
  '.dpa-canvas.dpa-shown{opacity:1}',
  '.dpa-page .textLayer, .dpa-page .textLayer .endOfContent{cursor:text}',
  '.dpa-pageno{cursor:default;user-select:none}',
  // Selection handles: a bar at each end with a knob, like a Mac/iPad selection.
  '.dpa-handle{position:fixed;z-index:1001;width:22px;margin-left:-11px;cursor:grab;touch-action:none}',
  '.dpa-handle:active{cursor:grabbing}',
  '.dpa-handle::before{content:"";position:absolute;left:10px;top:0;bottom:0;width:2px;background:#2563eb;border-radius:1px}',
  '.dpa-handle::after{content:"";position:absolute;left:5px;width:12px;height:12px;border-radius:50%;background:#2563eb;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.4)}',
  '.dpa-handle.dpa-start::after{top:-11px}',
  '.dpa-handle.dpa-end::after{bottom:-11px}',
  '.dpa-pageno{position:absolute;right:-30px;bottom:0;font-size:11px;opacity:.45;color:var(--dsw-alias-label-primary,#ccc)}',
  '.dpa-page.dpa-flash{animation:dpa-flash 1.5s ease-out}',
  '@keyframes dpa-flash{0%{box-shadow:0 0 0 4px rgba(59,130,246,.9)}100%{box-shadow:0 1px 6px rgba(0,0,0,.35)}}',
  // The passage a link points at: a yellow highlight that fades in, holds, and fades out.
  '.dpa-mark{position:absolute;background:rgba(250,204,21,.55);mix-blend-mode:multiply;pointer-events:none;border-radius:2px;z-index:2;opacity:0;animation:dpa-fade 3.3s ease-in-out forwards}',
  '@keyframes dpa-fade{0%{opacity:0}8%{opacity:1}55%{opacity:1}100%{opacity:0}}',
  '.dpa-toast{position:fixed;z-index:1002;padding:7px 11px;border-radius:8px;background:#1f2937;color:#f3f4f6;font:12px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);transition:opacity .35s;pointer-events:none}',
  '.dpa-toast.dpa-toast-out{opacity:0}',
  '.dpa-pop{position:fixed;z-index:1000;display:flex;gap:2px;padding:3px;border-radius:9px;background:#1f2937;box-shadow:0 6px 24px rgba(0,0,0,.4);font-size:12px}',
  '.dpa-pop button{border:none;background:transparent;color:#f3f4f6;padding:4px 9px;border-radius:6px;cursor:pointer;font:inherit;white-space:nowrap}',
  '.dpa-pop button:hover{background:rgba(255,255,255,.12)}',
  '.dpa-pop button.dpa-primary{background:#2563eb}',
  '.dpa-pop button.dpa-primary:hover{background:#1d4ed8}',
  '.dpa-center{padding:40px;text-align:center;color:var(--dsw-alias-label-secondary,#aaa)}',
  `::highlight(${HIGHLIGHT}){color:#60a5fa;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:2px}`,
  // pdf.js text layer: transparent, selectable text over the canvas.
  // Selection colour on the text only. Line breaks (<br>) must stay
  // transparent, as pdf.js sets them: a selected <br> paints a bar at the
  // start of its line, which showed as blue stripes in the left margin.
  '.dpa-page .textLayer span::selection{background:rgba(37,99,235,.32);color:transparent}',
  '.dpa-page .textLayer br::selection{background:transparent}',
].join('\n')+'\n'+NOTES_CSS+'\n'+LIBRARY_CSS+'\n'+CITATION_CSS;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  const existing=document.getElementById(STYLE_ID);
  const css=`${TEXT_LAYER_CSS}\n${CSS}\n${CHIP_CSS}`;
  if(existing){if(existing.textContent!==css)existing.textContent=css;return;}
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `${TEXT_LAYER_CSS}\n${CSS}\n${CHIP_CSS}`;
  document.head.appendChild(style);
}

/* ---- helpers -------------------------------------------------------------- */

/**
 * The path a Files-tab address names: workspace-relative for a session
 * address, absolute for an absolute one. Used to match cited paths.
 */
export function pathOfAddress(address) {
  const prefix = 'dsh-resource://file/';
  const clean = String(address ?? '').replace(/[?#].*$/, '');
  if (!clean.startsWith(prefix)) return fileNameOf(address);
  const [scope, ...rest] = clean.slice(prefix.length).split('/');
  const decode = (parts) => parts.map((p) => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
  if (scope === 'session') return decode(rest.slice(1)).join('/');
  if (scope === 'absolute') return decode(rest).join('/');
  return fileNameOf(address);
}

/** The Files-tab address for a cited path: absolute as is, otherwise relative to the current chat's workspace. */
export function addressFor(path, sessionId) {
  const clean=String(path??'').replace(/\\/g,'/').replace(/^(?:\.\/)+/,'');
  const encode=value=>value.split('/').map(part=>encodeURIComponent(part).replace(/%3A/gi,':')).join('/');
  // Current DSH document tabs only claim session-scoped file resources, even
  // when the path is absolute or outside the workspace. This matches Files.
  if(sessionId)return `dsh-resource://file/session/${encodeURIComponent(sessionId)}/${encode(clean)}`;
  // Legacy representation is useful to decode old stored addresses, but current
  // openPdf requires a live chat before handing a file to the native sidebar.
  if(/^[A-Za-z]:\//.test(clean))return `dsh-resource://file/absolute/${encode(clean)}`;
  if(clean.startsWith('//'))return `dsh-resource://file/absolute/${encode(clean)}`;
  if(clean.startsWith('/'))return `dsh-resource://file/absolute/${encode(clean.slice(1))}`;
  return undefined;
}

/**
 * Which chat a relative cited path is relative to.
 *
 * dsh 0.1.x kept the selected session in the sessions list snapshot as
 * `current`. 0.2.x dropped that field — the snapshot is
 * `{ ids, byId, phase, projectionsBySession }` — and names the session on
 * screen through `ctx.sidebarRight.mounted` instead. Reading only `current`
 * made every named citation fail there ("no chat is open"), so try all three
 * sources: the old field, the on-screen session, then the last chat whose top
 * bar rendered (the header is handed its session id).
 *
 * @returns a session id, or undefined when no chat is known at all.
 */
export function currentSessionId(ctx) {
  try {
    const current = ctx?.sessions?.list?.getSnapshot?.()?.current;
    const id = typeof current === 'string' ? current : current?.sessionId ?? current?.id;
    if (id) return String(id);
  } catch { /* the sessions service is not mounted yet */ }
  try {
    const mounted = ctx?.sidebarRight?.mounted?.getSnapshot?.();
    if (mounted) return String(mounted);
  } catch { /* 0.1.x has no mounted snapshot */ }
  return lastSessionId();
}

/** Ask dsh to open (or reveal) a PDF in the Files tab. False when it cannot be addressed. */
export function openPdf(ctx, fileOrAddress) {
  try {
    const sessionId=currentSessionId(ctx);
    if(!sessionId)return false;
    let address=fileOrAddress;
    if(String(address).startsWith('dsh-resource://file/absolute/')){
      const prefix='dsh-resource://file/absolute/';let path=String(address).slice(prefix.length).split('/').map(decodeURIComponent).join('/');
      if(!/^[A-Za-z]:\//.test(path)&&!path.startsWith('//'))path='/'+path;
      address=addressFor(path,sessionId);
    }else if(!String(address).startsWith('dsh-resource://'))address=addressFor(fileOrAddress,sessionId);
    if (!address) return false;
    ctx.sidebarRight.openResource(address);
    return true;
  } catch {
    return false;
  }
}

export function fileNameOf(address) {
  const clean = String(address ?? '').replace(/[?#].*$/, '');
  const last = clean.slice(clean.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

const memory = {
  get(key) {
    try {
      // dsh-pdf-ask (the name before 0.2.0) kept page positions under its own prefix.
      return JSON.parse(sessionStorage.getItem(`dsh-articlereading:${key}`) ?? sessionStorage.getItem(`dsh-pdf-ask:${key}`) ?? 'null');
    } catch {
      return null;
    }
  },
  set(key, value) {
    try { sessionStorage.setItem(`dsh-articlereading:${key}`, JSON.stringify(value)); } catch { /* best effort */ }
  },
};

/* ---- the body ------------------------------------------------------------- */

function PdfAskBody(props) {
  ensureStyle();
  const sourceBytes = props.content && props.content.kind === 'bytes' ? props.content.data : undefined;
  const [editedBytes,setEditedBytes]=useState(null);
  const bytes=editedBytes??sourceBytes;
  const address = String(props.resourceAddress ?? '');
  const file = fileNameOf(address);

  const rootRef = useRef(null);
  const [hoverFocus,setHoverFocus]=useState(()=>{try{return localStorage.getItem('dpa-hover-focus')!=='off';}catch{return true;}});
  const focusBusy=useRef(false);
  useEffect(()=>{if(!hoverFocus)return;return mountFocus(rootCtx,rootRef.current,{blocked:()=>focusBusy.current,onUnavailable:()=>setHoverFocus(false)});},[hoverFocus,address]);
  const pagesRef = useRef(null);
  const viewRef = useRef(null);
  const [status, setStatus] = useState({ phase: 'loading' });
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoomLabel, setZoomLabel] = useState('');
  const [pop, setPop] = useState(null);
  const [note, setNote] = useState(null);
  const [pretranslation,setPretranslation]=useState(null);const paperPages=useRef(null);const [docId,setDocId]=useState(paperIdForAddress(address));
  const [feature,setFeature]=useState(null);const featureAbort=useRef(null);
  const say = useCallback((text, error = false) => {
    setNote({ text, error, at: Date.now() });
  }, []);
  const pdfNotes=usePdfNotes({address,viewRef,ready:status.phase==='ready',onReload:bytes=>{setEditedBytes(bytes);setPop(null);setEnds(null);},say});
  useEffect(()=>setEditedBytes(null),[address]);
  const [imageMode,setImageMode]=useState(false);const imageEpoch=useRef(0);
  useEffect(()=>{if(!feature?.blob)return;const url=URL.createObjectURL(feature.blob);setImageUrl(url);return()=>URL.revokeObjectURL(url);},[feature?.blob]);
  const [imageUrl,setImageUrl]=useState(null);
  useEffect(()=>()=>featureAbort.current?.abort(),[]);
  focusBusy.current=!!feature||!!pop||pdfNotes.busy;
  const closeFeature=()=>{imageEpoch.current++;featureAbort.current?.abort();setFeature(null);};
  const translateSelection=async(exact=false)=>{
    if(!pop)return;featureAbort.current?.abort();const ctrl=new AbortController();featureAbort.current=ctrl;const selected=pop;setFeature({kind:'translation',page:selected.page,source:selected.text,phase:'loading'});
    try{const response=await fetch('/api/dsh-articlereading/translate',{method:'POST',headers:{'content-type':'application/json','x-dsh-articlereading':'1'},body:JSON.stringify({text:selected.text,docId,page:selected.page,exact}),signal:ctrl.signal});const result=await response.json();if(!response.ok)throw Error(result.error||'翻译失败。');if(!ctrl.signal.aborted)setFeature({kind:'translation',page:selected.page,source:selected.text,phase:'done',text:result.text,cached:result.cached,coverage:result.coverage,pending:result.pending});}catch(e){if(!ctrl.signal.aborted)setFeature({kind:'translation',page:selected.page,phase:'error',text:e.message});}
  };
  const recognizePage=async()=>{
    const selected=feature;if(!selected?.page||!viewRef.current)return;featureAbort.current?.abort();const ctrl=new AbortController();featureAbort.current=ctrl;setFeature({...selected,phase:'loading'});
    try{const image=selected.blob||await viewRef.current.pageImage(selected.page);if(ctrl.signal.aborted)return;const response=await fetch('/api/dsh-articlereading/ocr-page',{method:'POST',headers:{'content-type':'image/png','x-dsh-articlereading-upload':'mineru-current-page'},body:image,signal:ctrl.signal});const result=await response.json();if(!response.ok)throw Error(result.error||'OCR 失败。');if(!ctrl.signal.aborted)setFeature({...selected,phase:'done',text:result.text});}catch(e){if(!ctrl.signal.aborted)setFeature({...selected,phase:'error',text:e.message});}
  };
  const askImage=()=>{
    if(!feature?.blob)return;
    const result=insertImageIntoChat(rootCtx,feature.blob,`这张图片截取自 [${pathOfAddress(address)} p.${feature.page}] 的所选区域。请结合图片和该页上下文用中文回答；无法看清的内容请说明，不要猜测。\n\n问题：`,currentSessionId(rootCtx));
    say(result.ok?'图片和出处已加入左侧输入框，请补充问题后发送':result.reason,!result.ok);
  };
  const preparePaper=async()=>{
    const view=viewRef.current;if(!view||view.address!==address||!view.doc)return;setPretranslation({phase:'extracting',done:0,total:0});
    try{
      let id=docId;
      if(!id){const digest=await crypto.subtle.digest('SHA-256',bytes);id=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');setDocId(id);}
      const pages=paperPages.current||await view.textPages();if(view.disposed||viewRef.current!==view)return;paperPages.current=pages;
      if(!pages.some(p=>p.text.trim())){setPretranslation({phase:'empty',error:'未提取到文字；扫描页请先使用本页 OCR。',done:0,total:0});return;}
      const result=await paperRequest('/paper/prepare',{docId:id,pages,sessionId:currentSessionId(rootCtx)});setPretranslation(result);
    }catch(error){setPretranslation({phase:'partial',error:error.message,done:0,total:0});}
  };
  useEffect(()=>{
    paperPages.current=null;setDocId(paperIdForAddress(address));setPretranslation(null);
  },[address]);
  useEffect(()=>{
    if(status.phase==='ready'&&paperIdForAddress(address))preparePaper();
  },[status.phase,address]);
  useEffect(()=>{
    if(!docId||!pretranslation||pretranslation.phase!=='running')return;
    let stopped=false;const timer=setInterval(()=>paperRequest('/paper/status',{docId}).then(result=>{if(!stopped)setPretranslation(result);}).catch(()=>{}),1600);
    return()=>{stopped=true;clearInterval(timer);};
  },[docId,pretranslation?.phase]);

  // The border follows zoom/scroll because its coordinates are relative to the page.
  useEffect(()=>{
    if(!feature?.box)return;
    const el=viewRef.current?.pages[feature.page-1]?.el;if(!el)return;
    const mark=document.createElement('div');mark.className='dpa-image-box';const b=feature.box;
    Object.assign(mark.style,{left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'});el.append(mark);return()=>mark.remove();
  },[feature?.box,feature?.page,address]);
  useEffect(()=>{
    const root=rootRef.current;if(!root||!imageMode)return;
    let down=null,transient=null;
    const point=(e,rect)=>({x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height});
    const start=e=>{
      const el=e.target.closest?.('.dpa-page');if(!el||e.button!==0)return;
      e.preventDefault();e.stopPropagation();document.getSelection()?.removeAllRanges();setPop(null);setEnds(null);
      imageEpoch.current++;down={el,n:Number(el.dataset.page),rect:el.getBoundingClientRect(),px:e.clientX,py:e.clientY,pointerId:e.pointerId};down.point=point(e,down.rect);
      el.setPointerCapture?.(e.pointerId);transient=document.createElement('div');transient.className='dpa-image-box';el.append(transient);
    };
    const move=e=>{if(!down||down.pointerId!==e.pointerId)return;const b=between(down.point,point(e,down.rect));Object.assign(transient.style,{left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'});};
    const finish=async e=>{
      if(!down||down.pointerId!==e.pointerId)return;const d=down;down=null;transient?.remove();transient=null;d.el.releasePointerCapture?.(e.pointerId);
      if(e.type==='pointercancel')return;
      const epoch=++imageEpoch.current,view=viewRef.current;if(!view)return;
      let box;try{
        if(Math.hypot(e.clientX-d.px,e.clientY-d.py)<6)box=await view.imageAt(d.n,d.point.x,d.point.y);
        else box=between(d.point,point(e,d.rect));
        if(epoch!==imageEpoch.current||view.disposed)return;
        if(!box||box.w*d.rect.width<10||box.h*d.rect.height<10){say('未找到可选图片；请在选图模式下拖框选择完整图表。');return;}
        featureAbort.current?.abort();setFeature({kind:'image',page:d.n,box,phase:'loading'});
        const blob=await view.pageImage(d.n,box);if(epoch!==imageEpoch.current||view.disposed)return;
        setFeature({kind:'image',page:d.n,box,blob,phase:'selected'});registry.touch(address);
      }catch(error){if(epoch===imageEpoch.current)setFeature({kind:'image',page:d.n,phase:'error',text:'选图失败：'+error.message});}
    };
    root.addEventListener('pointerdown',start,true);root.addEventListener('pointermove',move,true);root.addEventListener('pointerup',finish,true);root.addEventListener('pointercancel',finish,true);
    return()=>{imageEpoch.current++;transient?.remove();if(down)down.el.releasePointerCapture?.(down.pointerId);root.removeEventListener('pointerdown',start,true);root.removeEventListener('pointermove',move,true);root.removeEventListener('pointerup',finish,true);root.removeEventListener('pointercancel',finish,true);};
  },[imageMode,address,say]);



  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(null), note.error ? 6000 : 2200);
    return () => clearTimeout(timer);
  }, [note]);

  // Open (or re-open after the file changes) the document.
  useEffect(() => {
    if (bytes === undefined || !pagesRef.current) return undefined;
    // Scroll with the Files tab's own scroll area when it has one, so the
    // toolbar stays put and nothing double-scrolls.
    const outer = rootRef.current.parentElement?.closest('[data-textpreview-body]');
    const scrolls = outer && /(auto|scroll)/.test(getComputedStyle(outer).overflowY);
    rootRef.current.classList.toggle('dpa-own-scroll', !scrolls);
    const scroller = scrolls ? outer : rootRef.current;
    const view = new PdfView(pagesRef.current, scroller, {
      onPage: (n) => {
        setPage(n);
        setPageInput(String(n));
        memory.set(address, { page: n });
      },
    });
    view.address=address;
    viewRef.current = view;
    let cancelled = false;
    let unregister = () => {};
    setStatus({ phase: 'loading' });
    view.open(bytes).then(() => {
      if (cancelled) return;
      unregister = registry.add(address, file, view, pathOfAddress(address));
      setStatus({ phase: 'ready', pages: view.numPages });
      setZoomLabel(`${Math.round(view.scale * 100)}%`);
      const remembered = memory.get(address)?.page;
      if (remembered > 1) requestAnimationFrame(() => view.scrollToPage(remembered));
    }, (error) => {
      if (!cancelled) setStatus({ phase: 'error', message: String(error?.message ?? error) });
    });
    return () => {
      cancelled = true;
      unregister();
      view.dispose();
      viewRef.current = null;
    };
  }, [bytes, address, file]);

  // The selection: toolbar, handles, keyboard. Everything is recomputed from
  // the live DOM selection, so native drags, handle drags, Shift+click and
  // Shift+Arrow all end up in the same state.
  const [ends, setEnds] = useState(null);
  const dragRef = useRef(null);
  const nativeDrag = useRef(false);
  const refresh = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const selection = document.getSelection();
    const found = selectionInPdf(selection, root);
    if (!found) {
      setPop(null);
      setEnds(null);
      return;
    }
    registry.touch(address);
    setPop(found);
    setEnds(selectionEnds(selection));
  }, [address]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let frame = 0;
    const later = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        refresh();
      });
    };
    const onDown = (event) => {
      if (event.target.closest?.('.dpa-pop, .dpa-handle')) return;
      if (root.contains(event.target)) {
        nativeDrag.current = true;
        // Shift+click extends the selection: keep the toolbar until it settles.
        if (!event.shiftKey) {
          setPop(null);
          setEnds(null);
        }
      } else {
        setPop(null);
        setEnds(null);
      }
    };
    const onUp = () => {
      if (!nativeDrag.current) return;
      nativeDrag.current = false;
      setTimeout(refresh, 0);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setPop(null);
        setEnds(null);
        return;
      }
      if (adjustByKey(document, event, root)) {
        event.preventDefault();
        later();
      }
    };
    // While a selection is shown, keep the toolbar and handles on it as the
    // page scrolls, instead of dropping them.
    const onScroll = () => {
      if (!nativeDrag.current && !dragRef.current) later();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [refresh]);

  // Dragging a handle moves that end of the selection.
  const startHandle = (which) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    const end = ends?.[which];
    if (!end) return;
    // Aim at the middle of the line the handle sits on, wherever on the knob the drag began.
    const lineMid = (end.top + end.bottom) / 2;
    const dy = lineMid - event.clientY;
    const dx = end.x - event.clientX;
    dragRef.current = which;
    setPop(null);
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const move = (e) => {
      if (dragSelectionEnd(document, which, e.clientX + dx, e.clientY + dy, rootRef.current)) {
        setEnds(selectionEnds(document.getSelection()));
      }
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      dragRef.current = null;
      refresh();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const send = (action) => {
    if (!pop) return;
    if(action==='translate'){translateSelection();return;}
    if(action==='highlight'){pdfNotes.highlight(pop);return;}
    if(action==='note'){pdfNotes.note(pop);return;}
    const block = formatQuote({ file: pathOfAddress(address), page: pop.page, text: pop.text, action })+'\n\n请用中文回答；仅引用实际读取的原文，不要猜测页码或引文。';
    registry.remember(address, pop.page, pop.boxes);
    const result = rootCtx ? insertIntoChat(rootCtx, block, currentSessionId(rootCtx)) : { ok: false, reason: 'the plugin is not mounted' };
    if (result.ok) {
      say(action === 'quote' || action === 'ask' ? `已引用第 ${pop.page} 页，请在左侧继续输入问题` : `已加入左侧输入框（第 ${pop.page} 页），确认后发送`);
      document.getSelection()?.removeAllRanges();
      setPop(null);
      setEnds(null);
    } else {
      say(`Could not add to the chat: ${result.reason}`, true);
    }
  };

  const view = viewRef.current;
  const ready = status.phase === 'ready';
  const zoom = (z) => {
    if (!view) return;
    if (z === 'fit') view.setZoom('fit');
    else view.zoomBy(z);
    setZoomLabel(`${Math.round(view.scale * 100)}%`);
  };

  const popStyle = pop
    ? (() => {
        const width = 510;
        const left = Math.max(8, Math.min(window.innerWidth - width - 8, pop.rect.left + pop.rect.width / 2 - width / 2));
        const above = pop.rect.top - 52;
        return { left: `${left}px`, top: `${above > 8 ? above : pop.rect.bottom + 8}px`,width:'min(510px,calc(100vw - 16px))' };
      })()
    : null;

  return h(
    'div',
    { className: 'dpa-root'+(imageMode?' dpa-image-mode':''), ref: rootRef, 'data-dsh-articlereading': '' },
    h(
      'div',
      { className: 'dpa-bar' },
      h('span', null, '页码'),
      h('input', {
        value: pageInput,
        'aria-label': 'PDF 页码',
        disabled: !ready,
        onChange: (event) => setPageInput(event.target.value.replace(/[^0-9]/g, '')),
        onKeyDown: (event) => {
          if (event.key === 'Enter') view?.scrollToPage(Number(pageInput) || 1);
        },
        onBlur: () => setPageInput(String(page)),
      }),
      h('span', null, ready ? `/ ${status.pages}` : ''),
      h('span', { className: 'dpa-spacer' }),
      note ? h('span', { className: `dpa-note${note.error ? ' dpa-err' : ''}`, title: note.text }, note.text) : h('span', { className: 'dpa-note' }, imageMode?'点击图片或拖框选图':'选中文字后引用或提问'),
      h('span', { className: 'dpa-spacer' }),
      h('button', { type: 'button', className: 'dpa-btn', title: '缩小', disabled: !ready, onClick: () => zoom(-1) }, '−'),
      h('span', { style: { minWidth: '38px', textAlign: 'center' } }, zoomLabel),
      h('button', { type: 'button', className: 'dpa-btn', title: '放大', disabled: !ready, onClick: () => zoom(1) }, '+'),
      h('button', { type: 'button', className: 'dpa-btn', title: '适合页面宽度', disabled: !ready, onClick: () => zoom('fit') }, '适宽'),
      h('button',{type:'button',className:'dpa-btn',disabled:!ready,'aria-pressed':imageMode,title:'点击嵌入图片，或拖框选取完整图表；再次点击恢复选文',onClick:()=>{setImageMode(v=>!v);setPop(null);setEnds(null);}},'选图'),
      h('button',{type:'button',className:'dpa-btn',disabled:!ready,title:'按需识别当前页，不自动上传',onClick:()=>{closeFeature();setFeature({kind:'ocr',page,phase:'confirm'});}},'本页 OCR'),
    ),
    status.phase === 'loading' ? h('div', { className: 'dpa-center' }, '正在打开 PDF…') : null,
    status.phase === 'error' ? h('div', { className: 'dpa-center' }, `PDF 打开失败： ${status.message}`) : null,
    h('div',{className:'dpa-pretranslate'},h('button',{type:'button','aria-pressed':hoverFocus,title:'鼠标停留后调整左右宽度；选文、拖图和弹窗期间暂停。关闭后恢复原宽度。',onClick:()=>setHoverFocus(v=>{try{localStorage.setItem('dpa-hover-focus',v?'off':'on');}catch{}return !v;})},hoverFocus?'悬停放大：开':'悬停放大：关'),h('button',{type:'button',disabled:!ready||pdfNotes.busy,onClick:()=>{closeFeature();pdfNotes.open();}},'标注与笔记'),h('button',{type:'button',disabled:!ready||pdfNotes.busy||!pdfNotes.canUndo,onClick:pdfNotes.undo},'撤销'),h('button',{type:'button',disabled:!ready||pdfNotes.busy||!pdfNotes.canRedo,onClick:pdfNotes.redo},'重做'),h('span',{role:'status'},pretranslation?(pretranslation.phase==='extracting'?'正在提取正文…':pretranslation.phase==='done'?`全文译文已缓存 ${pretranslation.done}/${pretranslation.total} 句`:`预翻译 ${pretranslation.done||0}/${pretranslation.total||0} 句${pretranslation.phase==='paused'?' · 已暂停':''}`):'全文预翻译后，划词优先读取缓存'),pretranslation?.total?h('progress',{max:pretranslation.total,value:pretranslation.done}):null,h('button',{type:'button',disabled:!ready||pretranslation?.phase==='extracting',onClick:()=>pretranslation?.phase==='running'?paperRequest('/paper/pause',{docId}).then(setPretranslation):preparePaper()},pretranslation?.phase==='running'?'暂停':pretranslation?.phase==='done'?'检查缓存':'全文预翻译'),pretranslation?.error?h('span',null,pretranslation.error):null),
    h('div', { className: 'dpa-pages', ref: pagesRef }),
    feature?h('section',{role:'dialog','aria-label':feature.kind==='image'?'图片选择':feature.kind==='ocr'?'当前页 OCR':'选文翻译',className:'dpa-feature'},
      h('div',{className:'dpa-feature-head'},h('strong',null,(feature.kind==='image'?'已选图片':feature.kind==='ocr'?(feature.box?'图片 OCR':'本页 OCR'):'选文翻译')+' · 第 '+feature.page+' 页'),h('button',{type:'button',onClick:closeFeature},'关闭')),
      feature.blob&&imageUrl?h('img',{src:imageUrl,alt:'第 '+feature.page+' 页所选图片预览'}):null,
      feature.kind==='image'&&feature.blob?h('div',{className:'dpa-image-actions'},h('button',{type:'button',onClick:askImage},'询问这张图'),h('button',{type:'button',onClick:()=>setFeature({...feature,kind:'ocr',phase:'confirm'})},'识别图中文字')):null,
      feature.phase==='confirm'?h('div',null,h('p',null,'将第 '+feature.page+' 页的'+(feature.box?'所选图片区域':'当前页截图')+'上传到 MinerU 免登录轻量服务。受免费限频影响；不会上传整份 PDF。'),h('p',null,'轻量接口不保证复杂表格和公式精度；OCR 内容需要核对。'),h('button',{type:'button',onClick:recognizePage},feature.box?'上传所选图片并识别':'上传当前页并识别')):null,
      feature.phase==='loading'?h('p',null,feature.kind==='ocr'?'正在识别，免费服务可能需要排队…':feature.kind==='image'?'正在截取图片…':'正在翻译…'):null,
      feature.kind==='translation'&&feature.cached?h('p',{className:'dpa-cache-badge'},feature.coverage==='sentence'?'本地缓存 · 所在句译文':'本地缓存 · 精确选文'):null,
      feature.kind==='translation'&&feature.phase==='done'&&(feature.coverage==='sentence'||feature.pending)?h('button',{type:'button',onClick:()=>{const selected={text:feature.source,page:feature.page};featureAbort.current?.abort();const ctrl=new AbortController();featureAbort.current=ctrl;setFeature({...feature,phase:'loading'});fetch('/api/dsh-articlereading/translate',{method:'POST',headers:{'content-type':'application/json','x-dsh-articlereading':'1'},body:JSON.stringify({...selected,docId,exact:true}),signal:ctrl.signal}).then(async r=>{const result=await r.json();if(!r.ok)throw Error(result.error);if(!ctrl.signal.aborted)setFeature({...feature,...result,phase:'done'});}).catch(e=>{if(!ctrl.signal.aborted)setFeature({...feature,phase:'error',text:e.message});});}},'精译选文（结果也会缓存）'):null,
      feature.text?h('div',{className:'dpa-feature-text'},feature.text):null,
      feature.phase==='done'?h('button',{type:'button',onClick:()=>{const block=feature.kind==='ocr'?`以下为 PDF 第 ${feature.page} 页的 OCR 文字，可能有识别误差，请核对原图；回答可引用 [${pathOfAddress(address)} p.${feature.page}]。\n\n${feature.text}\n\n问题：`:`第 ${feature.page} 页选文：${feature.source}\n\n译文：${feature.text}\n\n问题：`;const result=insertIntoChat(rootCtx,block,currentSessionId(rootCtx));if(result.ok)say('已加入左侧输入框，确认后发送');else say(result.reason,true);}},'加入左侧提问'):null,
    ):null,

    pdfNotes.panel,
    ends
      ? [
          h('div', {
            key: 'hs',
            className: 'dpa-handle dpa-start',
            title: 'Drag to change where the selection starts',
            style: { left: `${ends.start.x}px`, top: `${ends.start.top}px`, height: `${Math.max(8, ends.start.bottom - ends.start.top)}px` },
            onPointerDown: startHandle('start'),
          }),
          h('div', {
            key: 'he',
            className: 'dpa-handle dpa-end',
            title: 'Drag to change where the selection ends',
            style: { left: `${ends.end.x}px`, top: `${ends.end.top}px`, height: `${Math.max(8, ends.end.bottom - ends.end.top)}px` },
            onPointerDown: startHandle('end'),
          }),
        ]
      : null,
    pop
      ? h(
          'div',
          { className: 'dpa-pop', style: popStyle, role: 'toolbar', 'aria-label': '选文提问' },
          Object.entries({...ACTIONS,highlight:{label:'标注',title:'用当前颜色标注选文并保存到 PDF'},note:{label:'笔记',title:'为选文添加笔记并保存到 PDF'}}).map(([key, action]) =>
            h('button', {
              key,
              type: 'button',
              disabled:pdfNotes.busy,
              className: key === 'quote' ? 'dpa-primary' : '',
              title: action.title,
              onMouseDown: (event) => event.preventDefault(), // keep the selection
              onClick: () => send(key),
            }, action.label)),
          ...pdfNotes.colors.map(c=>h('button',{key:c.id,type:'button',className:'dpa-pop-swatch',style:{background:c.hex},disabled:pdfNotes.busy,title:'用'+c.name+'标注','aria-label':'用'+c.name+'标注',onMouseDown:e=>e.preventDefault(),onClick:()=>pdfNotes.highlight(pop,c.id)},pdfNotes.color===c.id?'✓':null)),
        )
      : null,
  );
}

/* ---- registration --------------------------------------------------------- */

export function apply(ctx) {
  rootCtx = ctx;
  registerCompactCitations(ctx,React);
  registerPaperMode(ctx,addressFor);
  registerLibraryPage(ctx,{addressFor,currentSessionId});
  // The link style must exist before any PDF opens: citations in old chats
  // are painted on load, and without the ::highlight rule they were invisible.
  ensureStyle();
  ctx.effect(() => ctx.documentPreviews.register({
    id: PREVIEW_ID,
    extensions: ['pdf'],
    // A PDF's bytes are never readable text, so the plain-text fallback among
    // this file's viewer choices is dropped. Newer dsh reads this field; the
    // 0.1.x releases that predate it ignore it, which is harmless.
    binaryExtensions: ['pdf'],
    priority: 'extension',
    title: () => 'Article Reading',
    loading: 'bytes-complete',
    wrap: false,
  }), 'dsh-articlereading: preview type');
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document',
    key: PREVIEW_ID,
  }, PdfAskBody)), 'dsh-articlereading: preview body');
  // And in the chat's top bar, just left of the context gauge and the ⋮ menu.
  // Header order: open-in-app is -10; the gauge + ⋮ (session-view-menu, in
  // place of dsh's session-log-download) default to 0 and are one entry, so
  // -1 is the closest spot left of them. The slot hands each entry the open
  // chat's sessionId; it must be passed on.
  ctx.effect(() => ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'dsh-articlereading-cite-links',
    order: -1,
  }, (slotProps) => h(CiteLinksHeaderButton, slotProps || {}))), 'dsh-articlereading: cite-links header button');
  ctx.effect(() => (typeof document === 'undefined'
    ? () => {}
    : installPageLinks(registry, document, { open: (fileOrAddress) => openPdf(ctx, fileOrAddress) })), 'dsh-articlereading: page links');
  ctx.effect(() => () => {
    if (rootCtx === ctx) rootCtx = null;
  }, 'dsh-articlereading: context');
}

export { PdfAskBody };
