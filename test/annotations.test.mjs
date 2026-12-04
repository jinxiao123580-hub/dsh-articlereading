import {ANNOTATION_COLORS} from '../src/annotation-colors.js';
import {annotationAt} from '../src/client/annotation-geometry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument,PDFName,PDFHexString,degrees} from 'pdf-lib';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {modifyPdf,inspectPdf,createAnnotationStore,registerAnnotations} from '../src/annotations.js';
import {selectionQuads} from '../src/client/annotation-geometry.js';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
const N=PDFName.of;
async function fixture(){const d=await PDFDocument.create();d.setTitle('Preserve metadata');const p=d.addPage([600,800]);p.drawText('Control and robot navigation',{x:60,y:680,size:16});p.node.addAnnot(d.context.register(d.context.obj({Type:'Annot',Subtype:'Link',Rect:[60,600,220,620],A:{S:'URI',URI:PDFHexString.fromText('https://example.org')}})));const p2=d.addPage([600,800]);p2.setCropBox(30,40,500,650);p2.setRotation(degrees(90));return d.save();}
const input={action:'add',kind:'highlight',page:1,quadPoints:[60,700,270,700,60,678,270,678],text:'笔记：比较控制稳定性。',quote:'Control and robot navigation'};
async function pdfjs(data){const task=getDocument({data:Uint8Array.from(data),isEvalSupported:false});const doc=await task.promise;doc.destroy=()=>task.destroy();return doc;}
test('standard highlights and Chinese notes survive PDF.js reopen, preserve text/link/metadata and support editing',async()=>{
 const src=await fixture(),added=await modifyPdf(src,input);const info=await inspectPdf(added.bytes);assert.equal(info.pageCount,2);assert.equal(info.annotations.length,1);assert.equal(info.annotations[0].text,input.text);
 const doc=await pdfjs(added.bytes);try{const page=await doc.getPage(1),ann=await page.getAnnotations();const hl=ann.find(a=>a.subtype==='Highlight');assert.equal(hl.contentsObj.str,input.text);assert.deepEqual(Array.from(hl.quadPoints),input.quadPoints);assert.ok(ann.some(a=>a.subtype==='Link'));assert.match((await page.getTextContent()).items.map(x=>x.str).join(' '),/Control and robot/);}finally{await doc.destroy();}
 const loaded=await PDFDocument.load(added.bytes);assert.equal(loaded.getTitle(),'Preserve metadata');
 const id=info.annotations[0].id,edited=await modifyPdf(added.bytes,{action:'update',id,text:'中文修订笔记'});assert.equal((await inspectPdf(edited.bytes)).annotations[0].text,'中文修订笔记');
 const removed=await modifyPdf(edited.bytes,{action:'delete',id,text:''});assert.equal((await inspectPdf(removed.bytes)).annotations.length,0);const last=await pdfjs(removed.bytes);try{assert.equal((await(await last.getPage(1)).getAnnotations()).filter(a=>a.subtype==='Link').length,1);}finally{await last.destroy();}
});
test('rotated cropped-page selection converts to PDF native coordinates and sticky notes retain Unicode contents',async()=>{
 const bytes=await fixture(),pdf=await pdfjs(bytes);let q;try{const page=await pdf.getPage(2),v=page.getViewport({scale:1});q=selectionQuads(v,[{x:.2,y:.3,w:.25,h:.04}]);for(let i=0;i<q.length;i+=2){const [x,y]=v.convertToViewportPoint(q[i],q[i+1]);assert.ok(x>=0&&x<=v.width);assert.ok(y>=0&&y<=v.height);}const [x,y]=v.convertToViewportPoint(q[0],q[1]);assert.ok(Math.abs(x/v.width-.2)<1e-6);assert.ok(Math.abs(y/v.height-.3)<1e-6);}finally{await pdf.destroy();}
 const saved=await modifyPdf(bytes,{...input,page:2,quadPoints:q});const note=await modifyPdf(saved.bytes,{action:'add',kind:'note',page:1,quadPoints:[500,750,518,750,500,732,518,732],text:'页级笔记：这是中文。'});const p=await pdfjs(note.bytes);try{const a=(await(await p.getPage(1)).getAnnotations()).find(a=>a.subtype==='Text');assert.equal(a.contentsObj.str,'页级笔记：这是中文。');assert.equal(a.hasAppearance,true);}finally{await p.destroy();}
});
test('annotation store backs up, detects stale writes and never follows arbitrary metadata paths',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'pdf-notes-')),id='a'.repeat(64),folder=join(dir,'papers',id),file=join(folder,'paper.pdf');mkdirSync(folder,{recursive:true});const src=await fixture();writeFileSync(file,src);writeFileSync(join(folder,'paper.json'),JSON.stringify({docId:id,path:file}));
 try{const store=createAnnotationStore(dir),before=await store.list(id),result=await store.save(id,{...input,revision:before.revision});assert.ok(result.saved);assert.deepEqual(readFileSync(join(folder,'backups','original.pdf')),Buffer.from(src));await assert.rejects(store.save(id,{...input,revision:before.revision}),/其他窗口/);assert.deepEqual(readFileSync(file),store.read(id));assert.equal((await createAnnotationStore(dir).list(id)).annotations[0].text,input.text);
 writeFileSync(join(folder,'paper.json'),JSON.stringify({docId:id,path:join(dir,'outside.pdf')}));writeFileSync(join(dir,'outside.pdf'),src);assert.throws(()=>store.read(id),/当前导入/);assert.throws(()=>store.read('../outside'),/先在/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('invalid geometry, foreign annotation edits and signed PDFs are rejected before writing',async()=>{
 const src=await fixture();for(const change of [{page:8},{quadPoints:[NaN,1,2,3,4,5,6,7]},{quadPoints:[0,0,6000,0,0,1,6000,1]},{text:'x'.repeat(12001)}])await assert.rejects(modifyPdf(src,{...input,...change}));await assert.rejects(modifyPdf(src,{action:'delete',id:'foreign',text:''}),/只能/);
 const d=await PDFDocument.load(src);d.context.register(d.context.obj({Type:'Sig',ByteRange:[0,1,2,3]}));await assert.rejects(modifyPdf(await d.save(),input),/签名/);
});
test('annotation routes reject missing action marker and malformed payloads without writing',async()=>{
 const routes=[];registerAnnotations({connection:{fetch:{register:r=>routes.push(r)}}},{root:tmpdir(),base:'/api/test',marker:'x-test'});assert.equal(routes.length,3);for(const r of routes){assert.equal((await r.fetch(new Request('http://local'+r.path,{method:'POST',body:'{}'}))).status,403);assert.equal((await r.fetch(new Request('http://local'+r.path,{method:'POST',headers:{'x-test':'1'},body:JSON.stringify({docId:'../x'})}))).status,400);}
});

test('all five colors survive standard PDF annotation parsing and a color edit replaces the appearance',async()=>{
 let bytes=await fixture();for(const c of ANNOTATION_COLORS){const result=await modifyPdf(bytes,{...input,color:c.id});bytes=result.bytes;assert.equal(result.change.after.color,c.id);}
 const doc=await pdfjs(bytes);try{const ann=(await(await doc.getPage(1)).getAnnotations()).filter(a=>a.subtype==='Highlight');assert.equal(ann.length,5);for(let i=0;i<ann.length;i++)assert.deepEqual(Array.from(ann[i].color),[1,3,5].map(x=>parseInt(ANNOTATION_COLORS[i].hex.slice(x,x+2),16)));}finally{await doc.destroy();}
 const before=(await inspectPdf(bytes)).annotations[0],updated=await modifyPdf(bytes,{action:'update',id:before.id,color:'purple',text:'改成紫色的中文批注'});assert.equal(updated.change.before.color,'yellow');assert.equal(updated.change.after.color,'purple');assert.equal(updated.change.after.text,'改成紫色的中文批注');await assert.rejects(modifyPdf(bytes,{...input,color:'arbitrary'}),/颜色无效/);
});
test('undo and redo survive store restart and restore color, text, identity and deletion without altering original links',async()=>{
 const root=mkdtempSync(join(tmpdir(),'pdf-undo-')),id='c'.repeat(64),folder=join(root,'papers',id),file=join(folder,'paper.pdf');mkdirSync(folder,{recursive:true});writeFileSync(file,await fixture());writeFileSync(join(folder,'paper.json'),JSON.stringify({docId:id,path:file}));let store=createAnnotationStore(root);
 const save=async input=>store.save(id,{...input,revision:(await store.list(id)).revision});
 try{let result=await save({...input,color:'green'});const mark=result.annotations[0].id;assert.ok(result.canUndo);await save({action:'update',id:mark,color:'blue',text:'更新后的笔记'});await save({action:'delete',id:mark,text:''});assert.equal((await store.list(id)).annotations.length,0);
 store=createAnnotationStore(root);result=await save({action:'undo',text:''});assert.equal(result.annotations[0].id,mark);assert.equal(result.annotations[0].color,'blue');assert.equal(result.annotations[0].text,'更新后的笔记');result=await save({action:'undo',text:''});assert.equal(result.annotations[0].color,'green');assert.equal(result.annotations[0].text,input.text);result=await save({action:'redo',text:''});assert.equal(result.annotations[0].color,'blue');
 const d=await pdfjs(store.read(id));try{assert.equal((await(await d.getPage(1)).getAnnotations()).filter(a=>a.subtype==='Link').length,1);}finally{await d.destroy();}
 result=await save({action:'update',id:mark,color:'pink',text:'新分支'});assert.equal(result.canRedo,false);
 const external=Buffer.concat([store.read(id),Buffer.from('\n% external change')]);writeFileSync(file,external);assert.equal((await store.list(id)).canUndo,false);await assert.rejects(save({action:'undo',text:''}),/没有可撤销/);assert.deepEqual(store.read(id),external);
 }finally{rmSync(root,{recursive:true,force:true});}
});
test('undo history is bounded to twenty edits',async()=>{
 const root=mkdtempSync(join(tmpdir(),'pdf-undo-limit-')),id='d'.repeat(64),folder=join(root,'papers',id),file=join(folder,'paper.pdf');mkdirSync(folder,{recursive:true});writeFileSync(file,await fixture());writeFileSync(join(folder,'paper.json'),JSON.stringify({docId:id,path:file}));const store=createAnnotationStore(root);
 try{let r=await store.save(id,{...input,revision:(await store.list(id)).revision});const mark=r.annotations[0].id;for(let i=0;i<22;i++)r=await store.save(id,{action:'update',id:mark,text:'note '+i,color:'blue',revision:r.revision});assert.equal(JSON.parse(readFileSync(join(folder,'annotation-history.json'),'utf8')).undo.length,20);for(let i=0;i<20;i++)r=await store.save(id,{action:'undo',text:'',revision:r.revision});assert.equal(r.canUndo,false);assert.equal(r.annotations[0].text,'note 1');}finally{rmSync(root,{recursive:true,force:true});}
});
test('annotation hit testing uses actual quadrilaterals and ignores multiline gaps',()=>{
 const a={id:'one',page:1,kind:'highlight',rect:[10,10,110,60],quadPoints:[10,60,110,60,10,50,110,50,10,20,80,20,10,10,80,10]};assert.equal(annotationAt([a],1,30,55).id,'one');assert.equal(annotationAt([a],1,30,15).id,'one');assert.equal(annotationAt([a],1,30,35),null);assert.equal(annotationAt([a],2,30,55),null);const note={id:'note',page:1,kind:'note',rect:[120,10,140,30]};assert.equal(annotationAt([note],1,130,20).id,'note');
});
