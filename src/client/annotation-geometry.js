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
