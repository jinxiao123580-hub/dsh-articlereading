import {findPageCitations} from './chat.js';
// DSH Markdown requires absolute destinations; this stays in the local app.
export const CITE_PREFIX='dsh-app://app/#dpa-cite-';
const encode=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export function citationLabel(c){
 const base=String(c.file||'').replaceAll('\\','/').split('/').pop()?.replace(/\.pdf$/i,'')||'';
 const name=!base||base.toLowerCase()==='main'?'出处':base.length>22?base.slice(0,20)+'…':base;
 return name+' · '+(c.page?'第 '+c.page+' 页':'原文');
}
export function decodeCitation(href){
 try{if(!href?.startsWith(CITE_PREFIX)||href.length>14000)return null;const c=JSON.parse(decodeURIComponent(href.slice(CITE_PREFIX.length)));
 if(!c||typeof c!=='object'||Array.isArray(c)||c.file!==undefined&&(typeof c.file!=='string'||c.file.length>2400)||c.quote!==undefined&&(typeof c.quote!=='string'||c.quote.length>1200)||c.page!==undefined&&(!Number.isInteger(c.page)||c.page<1||c.page>100000)||!c.file&&!c.page)return null;
 return {file:c.file,page:c.page,quote:c.quote};}catch{return null;}
}
const escapeTitle=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\n',' ');
export function compactCitations(text){
 if(typeof text!=='string'||!text.includes('['))return text;
 // Leave authored code, existing links and images unchanged; only plain citations convert.
 const excluded=[...text.matchAll(/(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n\1[^\n]*(?:\n|$)|$)|`+[^`\n]*`+|!?\[[^\]\n]*\]\([^\n]*?\)/g)].map(m=>[m.index,m.index+m[0].length]);
 const hits=findPageCitations(text).filter(c=>!excluded.some(([a,b])=>c.index>=a&&c.index<b));
 let out='',at=0;
 for(const c of hits){const data={file:c.file,page:c.page,quote:c.quote};
  const title=[c.file,c.page?'PDF 第 '+c.page+' 页':null,c.quote].filter(Boolean).join(' · ');
  out+=text.slice(at,c.index)+'['+citationLabel(c).replace(/[\[\]]/g,'')+']('+CITE_PREFIX+encode(JSON.stringify(data))+' "'+escapeTitle(title)+'")';at=c.index+c.length;
 }
 return at?out+text.slice(at):text;
}
export function presentCitationNode(node){
 if(node?.kind!=='assistant-step'||!Array.isArray(node.data?.blocks))return node;
 let changed=false;const blocks=node.data.blocks.map(b=>{if(b.kind!=='text')return b;const text=compactCitations(b.text);if(text===b.text)return b;changed=true;return {...b,text};});
 return changed?{...node,data:{...node.data,blocks}}:node;
}
export function registerCompactCitations(ctx,React){
 if(typeof ctx.slots.entries!=='function'||typeof ctx.slots.subscribe!=='function')return;
 ctx.effect(()=>ctx.slots.inject('conversation.chat.node',()=>{
  let dispose=null,installing=false,failed=false;
  const install=()=>{
   if(dispose||installing||failed)return;
   const entry=ctx.slots.entries('conversation.chat.node').find(e=>e.options?.key==='assistant-step'&&!e.component?.dpaCitationWrapper);
   if(!entry?.component||typeof entry.inject!=='function')return;
   const Original=entry.component;
   function CompactAssistant(props){return React.createElement(Original,{...props,node:React.useMemo(()=>presentCitationNode(props.node),[props.node])});}
   CompactAssistant.dpaCitationWrapper=true;installing=true;
   try{dispose=ctx.slots.register({name:'conversation.chat.node',key:'assistant-step',priority:-20,locale:'chat',inject:entry.inject},CompactAssistant);}catch(error){failed=true;console.warn('[article-reading] compact citations unavailable',error);}finally{installing=false;}
  };
  const off=ctx.slots.subscribe('conversation.chat.node',install);install();return()=>{off();dispose?.();};
 }),'compact PDF citation presentation');
}
export const CITATION_CSS=`a[href^="dsh-app://app/#dpa-cite-"]{display:inline-flex;align-items:baseline;max-width:18em;vertical-align:baseline;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:1px 7px;margin:0 2px;border:1px solid #7b96bc35;border-radius:6px;background:#7898c012;color:var(--dsw-alias-label-secondary,#526885)!important;font-size:.8em;font-weight:500;line-height:1.6;text-decoration:none!important;cursor:pointer}a[href^="dsh-app://app/#dpa-cite-"]:hover{background:#5489db20;border-color:#5489db66;color:#346bbc!important}a[href^="dsh-app://app/#dpa-cite-"]:focus-visible{outline:2px solid #5489db;outline-offset:2px}`;
