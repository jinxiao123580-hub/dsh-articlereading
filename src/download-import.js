import {open,realpath} from 'node:fs/promises';
import {isAbsolute,basename} from 'node:path';
const text=(v,n=600)=>typeof v==='string'?v.trim().slice(0,n):'';
export function downloadCandidates(input){
 if(typeof input==='string'){
  const s=input.trim();if(s.length>200000)throw Error('下载结果过长。');
  if(s.startsWith('{')||s.startsWith('['))input=JSON.parse(s);
  else input={path:s.replace(/^"|"$/g,'')};
 }
 const result=[];
 const visit=(v,depth=0)=>{
  if(depth>5||!v||typeof v!=='object')return;
  if(Array.isArray(v)){if(v.length>100)throw Error('单批最多导入 100 篇。');for(const x of v)visit(x,depth+1);return;}
  const children=['result','data','results','items','downloads'].filter(key=>v[key]&&typeof v[key]==='object');
  if(children.length){for(const key of children)visit(v[key],depth+1);return;}
  if(v.ok===false||v.success===false||v.status&& !['ok','success','downloaded','completed'].includes(v.status))return;
  if(/^region_/.test(v.mode||''))throw Error('局部 OCR 不能作为完整论文导入；请导入原 PDF 或整篇可搜索 PDF。');
  const path=(v.was_scanned_pdf?v.searchable_pdf_path:null)||v.original_pdf_path||v.searchable_pdf_path||v.path;
  if(typeof path==='string'&&/\.pdf$/i.test(path)){
   if(!isAbsolute(path)||/^\\\\/.test(path))throw Error('请提供本机 PDF 的绝对路径。');
   const capture=!!v.mode;
   result.push({path,source:{provider:capture?'dsh-pdf-capture-ocr':v.doi||v.status?'papersearch':'local',title:text(v.title),doi:text(v.doi,200),url:text(v.source||v.url,1800).replace(/([?#]).*$/,''),version:text(v.version,60),kind:capture&&!v.original_pdf_path?'capture':v.was_scanned_pdf?'ocr-fulltext':'original',originalPath:text(v.original_pdf_path,2000),ocrProvider:text(v.ocr_provider,80)}});return;
  }
  for(const key of ['result','data','results','items','downloads'])if(v[key])visit(v[key],depth+1);
 };
 visit(input);if(result.length>100)throw Error('单批最多导入 100 篇。');if(!result.length)throw Error('没有成功下载的 PDF 路径；请粘贴下载结果 JSON 或本机 PDF 绝对路径。');
 return [...new Map(result.map(x=>[x.path,x])).values()];
}
export async function readDownloadedPdf(path){
 const actual=await realpath(path);if(!isAbsolute(actual)||!actual.toLowerCase().endsWith('.pdf'))throw Error('请选择 PDF 文件。');
 const file=await open(actual,'r');try{
  const stat=await file.stat();if(!stat.isFile()||stat.size>40000000||stat.size<8)throw Error('请选择 40 MB 以内的 PDF 文件。');
  const bytes=Buffer.alloc(stat.size);let pos=0;
  while(pos<bytes.length){const r=await file.read(bytes,pos,bytes.length-pos,pos);if(!r.bytesRead)throw Error('下载文件尚未完成，请稍后重试。');pos+=r.bytesRead;}
  if((await file.stat()).size!==stat.size)throw Error('文件仍在下载，请稍后重试。');
  if(!bytes.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('下载结果不是 PDF，可能是登录页。');
  return {bytes,name:basename(actual),path:actual};
 }finally{await file.close();}
}
export function importTool(importDownload){return {
 name:'article_library_import',description:'Import explicitly selected successful PaperSearch / pdf_smart_capture output or a local absolute PDF path into the paper library. Preserves provenance and deduplicates originals; never downloads, OCRs or translates again. After import cite returned path to open reading. Do not import partial page OCR as a full paper.',
 parameters:{type:'object',properties:{input:{type:'string',description:'Local absolute PDF path, or JSON serialized successful download result/batch.'}},required:['input'],additionalProperties:false},
 output:{schema:{type:'object',additionalProperties:true},render:(_args,result)=>[{type:'text',text:JSON.stringify(result)}]},
 async execute(args){return importDownload(args.input);}
};}
