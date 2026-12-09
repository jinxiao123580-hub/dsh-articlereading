// Width changes use the native root store, never overwrite the app grid/CSS.
// The root entry shape is version-dependent; unsupported hosts stay manual.
export function nativeLayout(ctx){
 if(typeof ctx?.layout?.setRightbar==='function')return ctx.layout;
 for(const entry of ctx?.slots?.entries?.('root')||[]){
  const handle=entry.store||entry.options?.store;
  if(!handle||typeof handle.create!=='function')continue;
  const instance=handle.create();
  if(instance?.actions?.setRightbar&&instance?.getSnapshot?.().layoutInfo)return {getSnapshot:()=>instance.getSnapshot().layoutInfo,setRightbar:px=>instance.actions.setRightbar(px)};
 }
 return null;
}
export function focusWidth({available,viewport,side}){
 if(available<850||viewport<1000)return null;
 return Math.round(Math.max(340,Math.min(available-400,viewport*.7,available*(side==='pdf'?.65:.38))));
}
export function createFocusController({measure,write,blocked=()=>false,schedule=setTimeout,cancel=clearTimeout}){
 let timer=null,side=null,anchor=null,last=null,owned=false,initial=null,disposed=false;
 const clear=()=>{if(timer!==null)cancel(timer);timer=null;};
 return {
  move(point){
   clear();if(disposed||point.pointerType==='touch'||point.buttons||blocked())return;
   const m=measure();if(!m||point.y<m.top||point.y>m.bottom||point.x<m.left||point.x>m.right)return;
   const next=point.x<m.split-24?'ai':point.x>m.split+24?'pdf':null;
   if(!next||next===side||(anchor&&Math.hypot(point.x-anchor.x,point.y-anchor.y)<32))return;
   timer=schedule(()=>{timer=null;if(disposed||blocked())return;const box=measure();if(!box)return;
    const width=focusWidth({...box,side:next});if(width===null)return;
    if(!owned){initial=box.preference;owned=true;}
    // A manual resize takes precedence over hover and is never restored away.
    if(last!==null&&Math.abs(box.preference-last)>2){owned=false;side=null;return;}
    write(width);last=width;side=next;anchor=point;
   },220);
  },
  cancel:clear,
  dispose(){disposed=true;clear();const m=measure();if(owned&&m&&last!==null&&Math.abs(m.preference-last)<2&&initial!==null)write(initial);}
 };
}
export function mountFocus(ctx,root,{blocked,onUnavailable=()=>{}}={}){
 let layout;try{layout=nativeLayout(ctx);}catch{onUnavailable();return()=>{};}
 const right=root?.closest('[data-rightbar-col]'),frame=right?.parentElement,center=right?.previousElementSibling;
 if(!layout||!right||!center||!frame){onUnavailable();return()=>{};}
 const measure=()=>{
  if(!root.isConnected||!right.contains(root)||frame.hasAttribute('data-rightbar-fullscreen')||frame.hasAttribute('data-rightbar-collapsed')||frame.hasAttribute('data-dragging')||root.getClientRects().length===0)return null;
  const c=center.getBoundingClientRect(),r=right.getBoundingClientRect(),f=frame.getBoundingClientRect();
  if(r.width<250||c.width<350||c.height<100)return null;
  const state=layout.getSnapshot?.();
  return {left:c.left,right:r.right,top:Math.max(c.top,r.top),bottom:Math.min(c.bottom,r.bottom),split:r.left,available:r.right-c.left,viewport:f.width,preference:state?.rightbar??r.width};
 };
 const control=createFocusController({measure,write:px=>layout.setRightbar(px),blocked:()=>blocked?.()||!!document.querySelector('[role=dialog]')||!document.getSelection()?.isCollapsed});
 const move=e=>{if(!center.contains(e.target)&&!right.contains(e.target)){control.cancel();return;}control.move({x:e.clientX,y:e.clientY,buttons:e.buttons,pointerType:e.pointerType});};
 const stop=()=>control.cancel();
 document.addEventListener('pointermove',move,{passive:true});document.addEventListener('pointerdown',stop,true);window.addEventListener('blur',stop);
 return()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerdown',stop,true);window.removeEventListener('blur',stop);control.dispose();};
}
