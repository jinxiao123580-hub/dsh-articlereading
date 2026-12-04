// Standard PDF annotations. Bundled for the host; no Python or runtime npm dependencies.
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFHexString,PDFString,PDFNumber} from 'pdf-lib';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,statSync,renameSync,unlinkSync} from 'node:fs';
import {join,dirname,relative,isAbsolute} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const N=PDFName.of, text=v=>v instanceof PDFHexString||v instanceof PDFString?v.decodeText():'';
const digest=data=>createHash('sha256').update(data).digest('hex');
const PREFIX='dsh-article-';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const failure=message=>{throw Error(message);};
function annotations(page){return page.node.lookupMaybe(N('Annots'),PDFArray);}
function list(doc){
 const result=[];
 for(const [index,page] of doc.getPages().entries()){
  const items=annotations(page);if(!items)continue;
  for(let i=0;i<items.size();i++){
   const a=doc.context.lookup(items.get(i));if(!(a instanceof PDFDict))continue;
   const subtype=a.get(N('Subtype'))?.toString();if(!['/Highlight','/Text'].includes(subtype))continue;
   const id=text(a.get(N('NM'))),owned=id.startsWith(PREFIX);
   const rect=a.lookupMaybe(N('Rect'),PDFArray)?.asArray().map(v=>v instanceof PDFNumber?v.asNumber():0);
   result.push({id:owned?id:`external-${index+1}-${i}`,page:index+1,kind:subtype==='/Highlight'?'highlight':'note',text:text(a.get(N('Contents'))).slice(0,12000),quote:text(a.get(N('DSHQuote'))).slice(0,12000),readOnly:!owned,rect});
   if(result.length>=2000)return result;
  }
 }
 return result;
}
export async function inspectPdf(data){const doc=await PDFDocument.load(data,{updateMetadata:false});return {annotations:list(doc),pageCount:doc.getPageCount()};}
function assertEditable(doc){
 if(doc.isEncrypted)failure('加密 PDF 暂不支持写入批注，请使用未加密副本。');
 for(const [,obj] of doc.context.enumerateIndirectObjects())if(obj instanceof PDFDict&&(obj.has(N('ByteRange'))||obj.get(N('FT'))?.toString()==='/Sig'||obj.get(N('Type'))?.toString()==='/Sig'))failure('此 PDF 含签名，写入会破坏签名，请先另存未签名副本。');
}
function validateQuad(doc,input){
 if(!Number.isInteger(input.page)||input.page<1||input.page>doc.getPageCount())failure('批注页码无效。');
 const q=input.quadPoints;if(!Array.isArray(q)||q.length<8||q.length>8*300||q.length%8||q.some(v=>typeof v!=='number'||!Number.isFinite(v)))failure('选文坐标无效，请重新选择。');
 const page=doc.getPage(input.page-1),box=page.getCropBox(),media=page.getMediaBox();
 const minX=Math.min(box.x,media.x)-3,minY=Math.min(box.y,media.y)-3,maxX=Math.max(box.x+box.width,media.x+media.width)+3,maxY=Math.max(box.y+box.height,media.y+media.height)+3;
 for(let i=0;i<q.length;i+=2)if(q[i]<minX||q[i]>maxX||q[i+1]<minY||q[i+1]>maxY)failure('批注超出页面范围。');
 return {page,q};
}
function bounds(q){const xs=q.filter((_,i)=>i%2===0),ys=q.filter((_,i)=>i%2===1);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];}
const date=()=>PDFString.of('D:'+new Date().toISOString().replace(/[-:T]/g,'').slice(0,14)+'Z');
function appearance(doc,rect,q,kind){
 const [x,y,X,Y]=rect,w=X-x,h=Y-y;
 let content;
 if(kind==='highlight'){
  content='q /GS gs 1 0.83 0 rg\n';
  for(let i=0;i<q.length;i+=8){const v=q.slice(i,i+8);content+=`${v[0]-x} ${v[1]-y} m ${v[2]-x} ${v[3]-y} l ${v[6]-x} ${v[7]-y} l ${v[4]-x} ${v[5]-y} l h f\n`;}
  content+='Q';
 }else content=`q 1 0.88 0.25 rg 0.3 G 0.8 w 0.5 0.5 ${Math.max(1,w-1)} ${Math.max(1,h-1)} re B 3 ${h-5} m ${w-3} ${h-5} l 3 ${h-8} m ${w-3} ${h-8} l S Q`;
 const stream=doc.context.flateStream(content,{Type:'XObject',Subtype:'Form',FormType:1,BBox:[0,0,w,h],Resources:{ExtGState:{GS:{Type:'ExtGState',ca:0.35,CA:0.35,BM:'Multiply'}}}});
 return doc.context.register(stream);
}
export async function modifyPdf(data,input){
 const doc=await PDFDocument.load(data,{updateMetadata:false});assertEditable(doc);
 if(!input||!['add','update','delete'].includes(input.action))failure('批注操作无效。');
 if(typeof input.text!=='string'||input.text.length>12000)failure('笔记请控制在 12,000 字以内。');
 if(input.action!=='add'){
  if(typeof input.id!=='string'||!input.id.startsWith(PREFIX))failure('只能修改本插件创建的批注。');
  let found=false;
  for(const page of doc.getPages()){
   const items=annotations(page);if(!items)continue;
   for(let i=0;i<items.size();i++){
    const a=doc.context.lookup(items.get(i));if(!(a instanceof PDFDict)||text(a.get(N('NM')))!==input.id)continue;
    if(input.action==='delete')items.remove(i);else{a.set(N('Contents'),PDFHexString.fromText(input.text));a.set(N('M'),date());}found=true;break;
   }
   if(found)break;
  }
  if(!found)failure('批注已变化，请刷新笔记列表。');
 }else{
  if(!['highlight','note'].includes(input.kind))failure('批注类型无效。');
  if(input.kind==='note'&&!input.text.trim())failure('请先填写笔记。');
  const {page,q}=validateQuad(doc,input),rect=bounds(q);if(rect[2]-rect[0]<0.2||rect[3]-rect[1]<0.2)failure('选区太小，请重新选择。');
  const dict=doc.context.obj({Type:'Annot',Subtype:input.kind==='highlight'?'Highlight':'Text',Rect:rect,P:page.ref,F:4,C:[1,0.83,0],CA:1,T:PDFHexString.fromText('DSH Article Reading'),Contents:PDFHexString.fromText(input.text),NM:PDFHexString.fromText(PREFIX+randomUUID()),CreationDate:date(),M:date(),Subj:PDFHexString.fromText(input.kind==='highlight'?'高亮与笔记':'笔记'),DSHQuote:PDFHexString.fromText(String(input.quote||'').slice(0,12000)),AP:{N:appearance(doc,rect,q,input.kind)}});
  if(input.kind==='highlight')dict.set(N('QuadPoints'),doc.context.obj(q));else{dict.set(N('Name'),N('Comment'));dict.set(N('Open'),doc.context.obj(false));}
  page.node.addAnnot(doc.context.register(dict));
 }
 return {bytes:await doc.save({useObjectStreams:false,updateFieldAppearances:false}),annotations:list(doc)};
}
export function createAnnotationStore(root){
 const locks=new Set();
 function fileFor(id){
  if(!/^[a-f0-9]{64}$/.test(id||''))failure('请先在论文阅读模式导入 PDF。');
  const folder=realpathSync(join(root,'papers',id)),base=realpathSync(join(root,'papers')),part=relative(base,folder);
  if(!part||part.startsWith('..')||isAbsolute(part))failure('论文位置无效。');
  const meta=JSON.parse(readFileSync(join(folder,'paper.json'),'utf8'));if(meta.docId!==id)failure('论文编号不匹配。');
  const file=realpathSync(meta.path),inside=relative(folder,file);
  if(!inside||inside.startsWith('..')||isAbsolute(inside)||!file.toLowerCase().endsWith('.pdf'))failure('只能保存当前导入的 PDF。');
  if(statSync(file).size>40000000)failure('本次仅支持 40 MB 以内的 PDF。');
  return file;
 }
 const read=id=>readFileSync(fileFor(id));
 return {
  read,
  async list(id){const bytes=read(id);return {...await inspectPdf(bytes),revision:digest(bytes)};},
  async save(id,input){
   if(locks.has(id))failure('正在保存这篇论文，请稍候。');locks.add(id);
   let tmp;
   try{
    const file=fileFor(id),before=readFileSync(file),revision=digest(before);if(input.revision!==revision)failure('PDF 已被其他窗口修改，请刷新笔记后重试。');
    const result=await modifyPdf(before,input);if(result.bytes.length>40000000)failure('保存后文件超过 40 MB，本次未修改 PDF。');
    if(digest(readFileSync(file))!==revision)failure('PDF 已被其他程序修改，本次未覆盖。');
    const backups=join(dirname(file),'backups');mkdirSync(backups,{recursive:true});
    try{writeFileSync(join(backups,'original.pdf'),before,{flag:'wx',flush:true});}catch(e){if(e.code!=='EEXIST')throw e;}
    const previous=join(backups,'previous.pdf.tmp');writeFileSync(previous,before,{flush:true});renameSync(previous,join(backups,'previous.pdf'));
    tmp=file+'.'+randomUUID()+'.tmp';writeFileSync(tmp,result.bytes,{flag:'wx',flush:true});
    // Recheck immediately before replacing; a locked/open external reader may reject rename.
    if(digest(readFileSync(file))!==revision)failure('PDF 已被其他程序修改，本次未覆盖。');
    renameSync(tmp,file);tmp=null;
    return {revision:digest(result.bytes),annotations:result.annotations,saved:true,backup:true};
   }finally{if(tmp)try{unlinkSync(tmp);}catch{}locks.delete(id);}
  }
 };
}
export function registerAnnotations(ctx,{root,base,marker}){
 const store=createAnnotationStore(root);
 for(const action of ['list','save','file'])ctx.connection.fetch.register({path:base+'/paper/annotations/'+action,methods:['POST'],requestBody:'buffered',fetch:async request=>{
  if(request.headers.get(marker)!=='1')return json({error:'请使用论文阅读批注界面。'},403);
  try{
   const raw=await request.text();if(raw.length>180000)return json({error:'批注数据过长。'},413);const body=JSON.parse(raw);
   if(action==='file')return new Response(store.read(body.docId),{headers:{'content-type':'application/pdf','cache-control':'no-store'}});
   return json(action==='list'?await store.list(body.docId):await store.save(body.docId,body));
  }catch(e){const message=/^(请|笔记|批注|只能|选|论文|此 PDF|加密 PDF|PDF 已|本次|保存后|正在)/.test(e.message)?e.message:'PDF 批注处理失败；请确认文件未被占用，且不是加密或损坏文件。';return json({error:message},400);}
 }});
 return store;
}
