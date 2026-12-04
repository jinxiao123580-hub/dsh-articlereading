// PDF-native coordinates from the actual viewport preserve CropBox and rotation.
export function selectionQuads(viewport,boxes){
 const seen=new Set(),out=[];
 for(const b of boxes||[]){
  if(![b.x,b.y,b.w,b.h].every(Number.isFinite)||b.w<=0||b.h<=0)continue;
  const x=Math.max(0,b.x)*viewport.width,y=Math.max(0,b.y)*viewport.height;
  const X=Math.min(1,b.x+b.w)*viewport.width,Y=Math.min(1,b.y+b.h)*viewport.height;
  if(X<=x||Y<=y)continue;
  const quad=[[x,y],[X,y],[x,Y],[X,Y]].flatMap(([a,b])=>viewport.convertToPdfPoint(a,b));
  const key=quad.map(n=>n.toFixed(2)).join(',');if(!seen.has(key)){seen.add(key);out.push(...quad);}
 }
 return out;
}

export function annotationAt(items,page,x,y){
 const inPoly=points=>{let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [a,b]=points[i],[c,d]=points[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}return inside;};
 const hits=(items||[]).filter(a=>{
  if(a.page!==page||!a.rect)return false;
  if(a.kind==='highlight'&&a.quadPoints?.length){for(let i=0;i<a.quadPoints.length;i+=8){const q=a.quadPoints.slice(i,i+8);if(inPoly([[q[0],q[1]],[q[2],q[3]],[q[6],q[7]],[q[4],q[5]]]))return true;}return false;}
  const [l,b,r,t]=a.rect;return x>=l&&x<=r&&y>=b&&y<=t;
 });
 return hits.reverse().sort((a,b)=>(a.rect[2]-a.rect[0])*(a.rect[3]-a.rect[1])-(b.rect[2]-b.rect[0])*(b.rect[3]-b.rect[1]))[0]||null;
}
