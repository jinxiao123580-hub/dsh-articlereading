// Page-relative image geometry; PDF graphics state is tracked without decoding pixels.
export function multiply(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
export function clampBox(box){
 const x=Math.max(0,Math.min(1,box.x)),y=Math.max(0,Math.min(1,box.y));
 return {x,y,w:Math.max(0,Math.min(1,box.x+box.w)-x),h:Math.max(0,Math.min(1,box.y+box.h)-y)};
}
export function between(a,b){return clampBox({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)});}
export function imageBoxes(list,viewport,OPS){
 let matrix=[1,0,0,1,0,0];const stack=[],boxes=[];
 for(let i=0;i<list.fnArray.length;i++){
  const op=list.fnArray[i],args=list.argsArray[i];
  if(op===OPS.save){stack.push(matrix.slice());continue;}
  if(op===OPS.restore){matrix=stack.pop()||[1,0,0,1,0,0];continue;}
  if(op===OPS.transform){matrix=multiply(matrix,args);continue;}
  if(op===OPS.paintFormXObjectBegin){stack.push(matrix.slice());if(args?.[0])matrix=multiply(matrix,args[0]);continue;}
  if(op===OPS.paintFormXObjectEnd){matrix=stack.pop()||[1,0,0,1,0,0];continue;}
  if(![OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageMaskXObject].includes(op))continue;
  const m=multiply(viewport.transform,matrix),pts=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]);
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const b=clampBox({x:Math.min(...xs)/viewport.width,y:Math.min(...ys)/viewport.height,w:(Math.max(...xs)-Math.min(...xs))/viewport.width,h:(Math.max(...ys)-Math.min(...ys))/viewport.height});
  if(b.w*viewport.width>=10&&b.h*viewport.height>=10)boxes.push(b);
 }
 return boxes;
}
export function hitImage(boxes,x,y){return boxes.filter(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h).sort((a,b)=>a.w*a.h-b.w*b.h)[0]||null;}
