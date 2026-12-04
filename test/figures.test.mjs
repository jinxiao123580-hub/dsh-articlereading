import test from 'node:test';
import assert from 'node:assert/strict';
import {imageBoxes,between,hitImage} from '../src/client/figures.js';
import {insertImageIntoChat} from '../src/client/chat.js';
const OPS={save:1,restore:2,transform:3,paintFormXObjectBegin:4,paintFormXObjectEnd:5,paintImageXObject:6,paintInlineImageXObject:7,paintImageMaskXObject:8};
test('image geometry follows nested graphics state and PDF-to-screen axis flip',()=>{
 const boxes=imageBoxes({fnArray:[1,3,4,3,6,5,2,3,6],argsArray:[null,[2,0,0,2,10,20],[[1,0,0,1,5,5]], [20,0,0,10,0,0],['a'],null,null,[20,0,0,20,70,60],['b']]},{width:100,height:100,transform:[1,0,0,-1,0,100]},OPS);
 assert.equal(boxes.length,2);for(const [i,b] of [{x:.2,y:.5,w:.4,h:.2},{x:.7,y:.2,w:.2,h:.2}].entries())for(const k of ['x','y','w','h'])assert.ok(Math.abs(boxes[i][k]-b[k])<1e-9);assert.equal(hitImage(boxes,.3,.6),boxes[0]);assert.equal(hitImage(boxes,.01,.01),null);
});
test('reverse drags remain clipped to the page and nested images choose smallest hit',()=>{
 assert.deepEqual(between({x:1.2,y:.8},{x:.3,y:-.2}),{x:.3,y:0,w:.7,h:.8});const small={x:.2,y:.2,w:.2,h:.2};assert.equal(hitImage([{x:0,y:0,w:1,h:1},small],.3,.3),small);
});
function host(phase='plain'){
 const output={draft:'existing draft',attachments:[],sent:0,released:0};const input={state:{getSnapshot:()=>({phase,draft:output.draft})},addAttachments:ids=>{output.attachments.push(...ids);return true;},setDraft:text=>output.draft=text};
 const ctx={sessions:{list:{getSnapshot:()=>({})},scope:id=>id==='current'?{id}:null},sidebarRight:{mounted:{getSnapshot:()=> 'current'}},conversation:{input:{for:()=>input},createDrafts:(id,files)=>{assert.equal(id,'current');assert.equal(files[0].type,'image/png');assert.ok(files[0].size);return[{id:'real-image'}]},releaseDraftAttachments:()=>output.released++}};return {ctx,output,input};
}
test('figure attachment preserves draft and adds a real image without sending',()=>{const {ctx,output}=host();assert.deepEqual(insertImageIntoChat(ctx,new Blob(['png']), 'source p.4'),{ok:true});assert.deepEqual(output.attachments,['real-image']);assert.equal(output.draft,'existing draft\n\nsource p.4');assert.equal(output.sent,0);});
test('busy or unsupported hosts reject image insertion and failed attachment is released',()=>{const a=host('sending');assert.equal(insertImageIntoChat(a.ctx,new Blob(['png']),'q').ok,false);assert.equal(a.output.attachments.length,0);const b=host();b.input.addAttachments=()=>false;assert.equal(insertImageIntoChat(b.ctx,new Blob(['png']),'q').ok,false);assert.equal(b.output.released,1);assert.equal(b.output.draft,'existing draft');});
