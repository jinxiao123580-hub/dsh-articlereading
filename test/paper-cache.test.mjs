import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createPaperCache,hash} from '../src/paper-cache.js';import {registerPaperFeatures,paperContext} from '../src/papers.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function finished(cache,id){for(let i=0;i<100;i++){const state=cache.status(id);if(['done','partial','paused'].includes(state.phase))return state;await wait(5);}throw Error('job did not settle');}
test('full-paper translation persists sentence alignment and avoids model calls on reopen and repeated selections',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'paper-cache-')),docId=hash('paper bytes');let calls=0,precise=0;const opts={selection:()=>({provider:'local',model:'test'}),batch:async units=>{calls++;return Object.fromEntries(units.map(u=>[u.id,'译文：'+u.text]));},translate:async text=>{precise++;return '精译：'+text;}};
 try{const c=createPaperCache(dir,opts);c.start({docId,pages:[{text:'Feedback controls motion. A diffusion policy samples actions.'}]});assert.equal((await finished(c,docId)).phase,'done');assert.equal(calls,1);
 const selected=await c.lookup('controls motion',{docId,page:1});assert.equal(selected.cached,true);assert.equal(selected.coverage,'sentence');assert.match(selected.text,/Feedback controls motion/);assert.equal(precise,0);c.close();
 const reopened=createPaperCache(dir,opts);reopened.start({docId,pages:[{text:'Feedback controls motion. A diffusion policy samples actions.'}]});assert.equal(reopened.status(docId).phase,'done');assert.equal(calls,1);await reopened.lookup('controls motion',{docId,page:1,exact:true});await reopened.lookup('controls motion',{docId,page:1,exact:true});assert.equal(precise,1);reopened.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('partial translations resume only missing units, and switching the model invalidates caches',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'paper-resume-')),docId=hash('paper'),pages=[{text:'First sentence. Second sentence.'}];let model='first',first=true,seen=[];
 const cache=createPaperCache(dir,{selection:()=>({provider:'p',model}),batch:async units=>{seen.push(units.length);if(first){first=false;return {[units[0].id]:'第一句'};}return Object.fromEntries(units.map(u=>[u.id,'译文']));},translate:async()=>''});
 try{cache.start({docId,pages});assert.equal((await finished(cache,docId)).phase,'partial');cache.start({docId,pages});assert.equal((await finished(cache,docId)).phase,'done');assert.deepEqual(seen,[2,1]);model='second';assert.equal(cache.status(docId).phase,'missing');cache.start({docId,pages});assert.equal((await finished(cache,docId)).phase,'done');assert.deepEqual(seen,[2,1,2]);}finally{cache.close();rmSync(dir,{recursive:true,force:true});}
});
test('paper routes reject non-PDF uploads and bind only imported content for source-grounded questions',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'paper-import-')),routes=[],config={stateFile:join(dir,'state.json')};const service=registerPaperFeatures({connection:{fetch:{register:r=>routes.push(r)}},agentDefaultModel:{currentSelection:()=>({provider:'p',model:'m'})}},config,{translate:async()=>'',batch:async units=>Object.fromEntries(units.map(u=>[u.id,'中文']))});
 const call=async(path,body,pdf=false)=>{const response=await routes.find(r=>r.path.endsWith(path)).fetch(new Request('http://localhost'+path,{method:'POST',headers:{'x-dsh-articlereading':'1','x-paper-name':encodeURIComponent('../a.pdf')},body:pdf?body:JSON.stringify(body)}));return {status:response.status,body:await response.json()};};
 try{assert.equal((await call('/paper/import','not a PDF',true)).status,400);const imported=await call('/paper/import','%PDF-1.7 synthetic',true);assert.equal(imported.status,200);assert.ok(imported.body.path.startsWith(dir));assert.ok(!imported.body.name.includes('/'));
 await call('/paper/prepare',{docId:imported.body.docId,sessionId:'session',pages:[{text:'Robot navigation uses feedback.'}]});const message=paperContext(config,'session');assert.equal(message.source.kind,'dsh-articlereading-paper');assert.match(message.content[0].text,/PDF 第 1 页/);assert.match(message.content[0].text,/Robot navigation/);assert.equal(paperContext(config,'other-session'),null);
 }finally{service.cache.close();await wait(10);rmSync(dir,{recursive:true,force:true});}
});

test('background translation is bounded to two requests, pauses and resumes unfinished work',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'paper-queue-')),docId=hash('queue-paper');let live=0,max=0,calls=0;
 const cache=createPaperCache(dir,{selection:()=>({provider:'p',model:'m'}),translate:async()=>'',batch:async(units,_model,signal)=>{calls++;live++;max=Math.max(max,live);try{await wait(12);signal.throwIfAborted();return Object.fromEntries(units.map(u=>[u.id,'中文译文']));}finally{live--;}}});
 const pages=[{text:Array.from({length:50},(_,i)=>'Sentence '+i+' '+('word '.repeat(55))+'.').join(' ')}];
 try{cache.start({docId,pages});cache.pause(docId);await wait(45);assert.equal(cache.status(docId).phase,'paused');assert.equal(calls,2);cache.start({docId,pages});assert.equal((await finished(cache,docId)).phase,'done');assert.ok(max<=2);assert.ok(cache.status(docId).done>40);}finally{cache.close();await wait(20);rmSync(dir,{recursive:true,force:true});}
});
