import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,renameSync,realpathSync,statSync} from 'node:fs';
import {join,relative,isAbsolute} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
const load=p=>{try{return JSON.parse(readFileSync(p,'utf8'));}catch{return null;}};
const clean=(value,max)=>String(value??'').replace(/\u0000/g,'').trim().slice(0,max);
const validId=id=>/^[a-f0-9]{64}$/.test(id||'');
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export function libraryPaper(root,id){
 if(!validId(id))throw Error('论文编号无效。');
 const base=realpathSync(join(root,'papers')),folder=realpathSync(join(base,id));
 const inside=relative(base,folder);if(!inside||/^\.\.(?:[\\/]|$)/.test(inside)||isAbsolute(inside))throw Error('论文位置无效。');
 const p=load(join(folder,'paper.json'));if(p?.docId!==id||typeof p.path!=='string')throw Error('论文记录不存在。');
 const file=realpathSync(p.path),part=relative(folder,file);if(!part||/^\.\.(?:[\\/]|$)/.test(part)||isAbsolute(part)||!file.toLowerCase().endsWith('.pdf'))throw Error('论文文件位置无效。');
 return {...p,path:file,name:clean(p.name||file.split(/[\\/]/).pop(),200)};
}
export function summarySource(pages,limit=28000){
 const valid=(pages||[]).filter(p=>typeof p.text==='string'&&p.text.trim());
 if(!valid.length)return '';
 const first=valid.slice(0,2).map(p=>`PDF 第 ${p.page} 页：\n${p.text.slice(0,6500)}`),remaining=Math.max(0,limit-first.join('\n').length),tail=valid.slice(2),per=tail.length?Math.floor(remaining/tail.length):0;
 return [...first,...tail.map(p=>`PDF 第 ${p.page} 页（摘录）：\n${p.text.slice(0,per)}`)].join('\n\n').slice(0,limit);
}
export function parseLibraryAi(raw){
 const s=String(raw),a=s.indexOf('{'),b=s.lastIndexOf('}');if(a<0||b<a)throw Error('AI 返回格式不完整，请重试。');
 const d=JSON.parse(s.slice(a,b+1));const originalTitle=clean(d.originalTitle,600),chineseTitle=clean(d.chineseTitle,240),summary=clean(d.summary,1600),categoryName=clean(d.categoryName,40);
 if(!originalTitle||!chineseTitle||summary.length<15)throw Error('AI 未返回完整中文标题和总结，请重试。');
 return {title:originalTitle,chineseTitle,summary,categoryName,keywords:Array.isArray(d.keywords)?d.keywords.filter(x=>typeof x==='string').slice(0,8).map(x=>clean(x,40)):[]};
}
export function createLibrary(root,{summarize,cacheStatus=()=>null}={}){
 const file=join(root,'library.json');let state=load(file);
 if(!state||state.version!==1)state={version:1,categories:[],papers:{}};
 state.categories=Array.isArray(state.categories)?state.categories:[];state.papers=state.papers&&typeof state.papers==='object'?state.papers:{};
 const queued=[],controllers=new Map();let working=false,closed=false;
 for(const entry of Object.values(state.papers))if(['queued','running'].includes(entry.aiStatus))entry.aiStatus='pending';
 function persist(){mkdirSync(root,{recursive:true});const temp=file+'.tmp';writeFileSync(temp,JSON.stringify(state,null,2),{flush:true});renameSync(temp,file);}
 function discover(){
  let folders=[];try{folders=readdirSync(join(root,'papers'),{withFileTypes:true}).filter(e=>e.isDirectory()&&validId(e.name));}catch{}
  let changed=false;
  for(const f of folders)try{const p=libraryPaper(root,f.name);if(!state.papers[p.docId]){state.papers[p.docId]={title:p.name.replace(/\.pdf$/i,''),chineseTitle:'',summary:'',keywords:[],categoryIds:[],aiStatus:'pending',createdAt:new Date(statSync(p.path).birthtimeMs||Date.now()).toISOString(),updatedAt:new Date().toISOString()};changed=true;}}catch{}
  if(changed)persist();
 }
 function paper(id){const p=libraryPaper(root,id);if(!state.papers[id]){state.papers[id]={title:p.name.replace(/\.pdf$/i,''),chineseTitle:'',summary:'',categoryIds:[],keywords:[],aiStatus:'pending',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};persist();}return p;}
 function list(){discover();const papers=[];
  for(const [id,e] of Object.entries(state.papers))try{const p=libraryPaper(root,id),pages=load(join(root,'papers',id,'pages.json'))?.pages||[];papers.push({...e,...p,pageCount:pages.length,hasText:pages.some(p=>p.text?.trim()),translation:cacheStatus(id)});}catch{}
  return {categories:state.categories,papers,queued:queued.length,running:controllers.size};
 }
 function category(name,parentId=null,id=null){
  name=clean(name,50);if(!name)throw Error('请输入分类名称。');
  if(parentId&&!state.categories.some(c=>c.id===parentId))throw Error('上级分类不存在。');
  if(id){const old=state.categories.find(c=>c.id===id);if(!old)throw Error('分类不存在。');let parent=parentId;const seen=new Set([id]);while(parent){if(seen.has(parent))throw Error('分类不能移动到自己的子分类。');seen.add(parent);parent=state.categories.find(c=>c.id===parent)?.parentId;}if(state.categories.some(c=>c.id!==id&&c.parentId===parentId&&c.name.toLowerCase()===name.toLowerCase()))throw Error('同级分类名称重复。');Object.assign(old,{name,parentId});persist();return old;}
  const same=state.categories.find(c=>c.parentId===parentId&&c.name.toLowerCase()===name.toLowerCase());if(same)return same;
  if(state.categories.length>=200)throw Error('分类数量已达本次上限。');const c={id:randomUUID(),name,parentId};state.categories.push(c);persist();return c;
 }
 function removeCategory(id){
  const at=state.categories.findIndex(c=>c.id===id);if(at<0)throw Error('分类不存在。');const removed=state.categories[at];state.categories.splice(at,1);for(const c of state.categories)if(c.parentId===id)c.parentId=removed.parentId;
  for(const p of Object.values(state.papers))p.categoryIds=(p.categoryIds||[]).filter(x=>x!==id);persist();return {removed:true};
 }
 function update(id,patch){paper(id);const entry=state.papers[id];
  for(const [key,max] of [['title',600],['chineseTitle',240],['summary',1600]])if(key in patch){if(typeof patch[key]!=='string')throw Error('论文信息格式无效。');entry[key]=clean(patch[key],max);entry.manuallyEdited=true;}
  if('categoryIds' in patch){if(!Array.isArray(patch.categoryIds)||patch.categoryIds.length>30||patch.categoryIds.some(id=>!state.categories.some(c=>c.id===id)))throw Error('论文分类无效。');entry.categoryIds=[...new Set(patch.categoryIds)];entry.categoriesManual=true;}
  if('starred' in patch){if(typeof patch.starred!=='boolean')throw Error('收藏格式无效。');entry.starred=patch.starred;}
  entry.updatedAt=new Date().toISOString();persist();return {...entry,...paper(id)};
 }
 function bind(id,sessionId){paper(id);if(typeof sessionId!=='string'||!sessionId||sessionId.length>200)throw Error('阅读会话编号无效。');state.papers[id].readingSessionId=sessionId;const bindings=load(join(root,'paper-sessions.json'))||{};bindings[sessionId]=id;writeFileSync(join(root,'paper-sessions.json'),JSON.stringify(bindings),{flush:true});persist();return {bound:true};}
 function run(){if(working||closed)return;working=true;queueMicrotask(async()=>{
  try{while(queued.length&&!closed){const id=queued.shift(),entry=state.papers[id];if(!entry)continue;const controller=new AbortController();controllers.set(id,controller);entry.aiStatus='running';entry.aiError='';persist();
   try{
    const p=paper(id),pages=load(join(root,'papers',id,'pages.json'))?.pages||[],source=summarySource(pages);if(!source.trim())throw Error('尚未提取正文；请先打开阅读，扫描页需 OCR。');
    const fingerprint=digest(source),result=parseLibraryAi(await summarize({name:p.name,source,categories:state.categories.map(c=>c.name)},AbortSignal.any([controller.signal,AbortSignal.timeout(120000)])));
    if(closed||controller.signal.aborted)continue;
    // A user edit made while the model was running wins over the late model response.
    if(!entry.manuallyEdited){entry.title=result.title;entry.chineseTitle=result.chineseTitle;entry.summary=result.summary;entry.keywords=result.keywords;}
    if(!entry.categoriesManual&&!(entry.categoryIds||[]).length&&result.categoryName){entry.categoryIds=[category(result.categoryName).id];entry.aiCategorized=true;}
    Object.assign(entry,{aiStatus:'ready',aiError:'',aiGeneratedAt:new Date().toISOString(),sourceHash:fingerprint,sourceScope:source.length<pages.map(p=>p.text||'').join('').length?'正文摘录':'已提取正文'});persist();
   }catch(e){if(!closed){entry.aiStatus='error';entry.aiError=controller.signal.aborted?'生成已取消，可重试。':String(e.message).startsWith('尚未')?e.message:'生成未完成，请检查 DSH 默认模型后重试。';persist();}}
   finally{controllers.delete(id);}
  }}finally{working=false;}
 });}
 function enqueue(id,{force=false}={}){paper(id);const e=state.papers[id];if(e.aiStatus==='ready'&&!force)return {cached:true};if(queued.includes(id)||controllers.has(id))return {queued:true};if(typeof summarize!=='function')throw Error('DSH 默认模型尚未就绪。');if(force)e.manuallyEdited=false;e.aiStatus='queued';e.aiError='';queued.push(id);persist();run();return {queued:true};}
 function auto(id){try{const p=load(join(root,'papers',id,'pages.json'))?.pages;if(p?.some(x=>x.text?.trim()))enqueue(id);}catch{}}
 return {list,update,category,removeCategory,bind,enqueue,auto,touch:paper,close(){closed=true;for(const c of controllers.values())c.abort();for(const id of queued){if(state.papers[id])state.papers[id].aiStatus='pending';}queued.length=0;for(const id of controllers.keys())if(state.papers[id])state.papers[id].aiStatus='pending';persist();}};
}
export function registerLibrary(ctx,{root,base,marker,summarize,cacheStatus}){
 const library=createLibrary(root,{summarize,cacheStatus});ctx.effect?.(()=>()=>library.close(),'paper library jobs');
 const handlers={list:()=>library.list(),category:b=>b.remove?library.removeCategory(b.id):library.category(b.name,b.parentId||null,b.id||null),update:b=>library.update(b.docId,b.patch||{}),bind:b=>library.bind(b.docId,b.sessionId),enrich:b=>{const ids=b.docIds||[b.docId];if(!Array.isArray(ids)||ids.length>200||ids.some(id=>!validId(id)))throw Error('论文编号无效。');return {results:ids.map(id=>({docId:id,...library.enqueue(id,{force:b.force===true})}))};}};
 for(const [action,handler] of Object.entries(handlers))ctx.connection.fetch.register({path:base+'/library/'+action,methods:['POST'],requestBody:'buffered',fetch:async request=>{
  if(request.headers.get(marker)!=='1')return json({error:'请使用论文库界面。'},403);
  try{const raw=await request.text();if(raw.length>60000)return json({error:'论文库请求过长。'},413);return json(await handler(JSON.parse(raw||'{}')));}catch(e){return json({error:/^(请|论文|分类|上级|同级|阅读|DSH)/.test(e.message)?e.message:'论文库处理失败，请刷新后重试。'},400);}
 }});
 return library;
}
