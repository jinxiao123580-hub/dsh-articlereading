import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
export const hash=value=>createHash('sha256').update(value).digest('hex');
export const normalize=value=>String(value??'').normalize('NFKC').replace(/\u00ad/g,'').replace(/(\w)-\s*\n\s*(\w)/g,'$1$2').replace(/\s+/g,' ').trim();
export function sentences(text){
 const clean=normalize(text);if(!clean)return [];
 const parts=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(clean)].map(x=>x.segment.trim()):clean.split(/(?<=[.!?。！？])\s+/);
 return parts.flatMap(part=>{const out=[];for(let at=0;at<part.length;at+=1600)out.push(part.slice(at,at+1600));return out;}).filter(Boolean);
}
const atomic=(path,value)=>{writeFileSync(path+'.tmp',JSON.stringify(value,null,2));renameSync(path+'.tmp',path);};
const read=path=>{try{return JSON.parse(readFileSync(path,'utf8'));}catch{return null;}};
export function createPaperCache(directory,{selection,translate,batch,concurrency=2}={}){
 mkdirSync(directory,{recursive:true});const running=new Map(),jobs=new Map(),queue=[];let workers=0,closed=false;const exactPending=new Map();
 const modelKey=()=>hash(JSON.stringify({provider:selection()?.provider,model:selection()?.model,language:'zh-CN',revision:2}));
 const file=(prefix,key)=>join(directory,prefix+'-'+key+'.json');
 const get=(key,source)=>{const value=read(file('text',key));return value?.source===source&&typeof value.text==='string'?value.text:null;};
 const put=(key,source,text)=>atomic(file('text',key),{source,text,created:Date.now()});
 const idValid=id=>/^[a-f0-9]{64}$/.test(id||'');
 function status(job){const done=job.units.filter(u=>u.translation).length;return {docId:job.docId,jobId:job.id,phase:job.phase,done,total:job.units.length,error:job.error||null,pages:job.pageCount,model:job.model?.model};}
 const persist=job=>atomic(file('job',job.id),{...job,controller:undefined});
 function pump(){while(!closed&&workers<concurrency&&queue.length){const task=queue.shift();workers++;run(task).finally(()=>{workers--;pump();});}}
 async function run({job,units}){
  try{
   if(job.controller.signal.aborted)return;
   const needed=units.filter(u=>!u.translation);if(!needed.length)return;
   let output;for(let attempt=0;attempt<2;attempt++){
    try{output=await batch(needed.map(u=>({id:u.id,text:u.source})),job.model,AbortSignal.any([job.controller.signal,AbortSignal.timeout(120000)]));break;}catch(error){if(attempt===1||job.controller.signal.aborted)throw error;}
   }
   if(job.controller.signal.aborted)return;
   for(const unit of needed){const translated=output?.[unit.id];if(typeof translated!=='string'||!translated.trim())throw Error('模型返回的句子译文不完整，请点击继续预翻译。');unit.translation=translated.trim();put(hash(job.modelKey+'|'+unit.source),unit.source,unit.translation);}
  }catch(error){if(!job.controller.signal.aborted)job.error=error.name==='TimeoutError'?'预翻译超时，可继续完成未翻译部分。':'预翻译暂未完成，请检查模型状态后继续。';}
  finally{job.pending--;if(job.pending===0){job.phase=job.controller.signal.aborted?'paused':job.units.every(u=>u.translation)?'done':'partial';running.delete(job.id);}persist(job);}
 }
 function start({docId,pages}){
  if(!idValid(docId)||!Array.isArray(pages)||pages.length<1||pages.length>300)throw Error('论文信息无效。');
  let total=0;const normalized=pages.map((page,i)=>{const text=normalize(page.text);total+=text.length;return {page:i+1,text};});if(total>1200000)throw Error('正文超过本次预翻译上限。');
  const model=selection();if(!model?.provider||!model?.model)throw Error('请先配置默认模型。');const mk=modelKey(),id=hash(docId+'|'+mk);
  if(running.has(id))return status(running.get(id));
  let job=jobs.get(id)||read(file('job',id));
  const contentHash=hash(JSON.stringify(normalized));
  if(!job||job.contentHash!==contentHash)job={id,docId,model,modelKey:mk,contentHash,pageCount:pages.length,units:normalized.flatMap(p=>sentences(p.text).map((source,i)=>({id:p.page+'-'+i,page:p.page,source,translation:get(hash(mk+'|'+source),source)})))};
  job.model=model;job.error=null;job.controller=new AbortController();job.pending=0;job.phase='running';jobs.set(id,job);
  const missing=job.units.filter(u=>!u.translation);let chunk=[],length=0;const tasks=[];
  for(const unit of missing){if(chunk.length&&(length+unit.source.length>4200||chunk.length>=24)){tasks.push(chunk);chunk=[];length=0;}chunk.push(unit);length+=unit.source.length;}if(chunk.length)tasks.push(chunk);
  job.pending=tasks.length;if(!tasks.length)job.phase='done';else{running.set(id,job);queue.push(...tasks.map(units=>({job,units})));}persist(job);pump();return status(job);
 }
 function find(docId){const id=hash(docId+'|'+modelKey());let job=jobs.get(id);if(!job){job=read(file('job',id));if(job){if(job.phase==='running')job.phase='paused';jobs.set(id,job);}}return job;}
 return {
  start,status(docId){if(!idValid(docId))throw Error('论文编号无效。');const job=find(docId);return job?status(job):{docId,phase:'missing',done:0,total:0};},
  pause(docId){const job=find(docId);job?.controller?.abort();if(job){job.phase='paused';persist(job);}return job?status(job):null;},
  async lookup(text,{docId,page,exact=false,signal}={}){
   const source=normalize(text),mk=modelKey(),key=hash(mk+'|'+source);const cached=get(key,source);if(cached)return {text:cached,cached:true,coverage:'exact'};
   if(!exact&&idValid(docId)){
    const job=find(docId),units=job?.units.filter(u=>!page||u.page===page)||[];const joined=units.map(u=>u.source).join(' ');const offset=joined.toLowerCase().indexOf(source.toLowerCase());
    if(offset>=0){let at=0;const matched=[];for(const unit of units){const end=at+unit.source.length;if(end>offset&&at<offset+source.length)matched.push(unit);at=end+1;}
     if(matched.length&&matched.every(u=>u.translation))return {text:matched.map(u=>u.translation).join('\n'),cached:true,coverage:'sentence'};
    }
   }
   if(!exact&&idValid(docId))return {pending:true,cached:false,text:'所选句子还未完成预翻译，可以稍候或点击“精译选文”。'};
   if(exactPending.has(key))return exactPending.get(key);
   const task=(async()=>{const result=await translate(source,signal);put(key,source,result);return {text:result,cached:false,coverage:'exact'};})();exactPending.set(key,task);try{return await task;}finally{exactPending.delete(key);}
  },
  close(){closed=true;for(const job of running.values())job.controller.abort();}
 };
}
