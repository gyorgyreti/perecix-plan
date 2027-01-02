// Host-agnostic local geometry in mm. Spacing and material rules belong to the system.
type Point={x:number;y:number};
export type Rect={x:number;y:number;w:number;h:number};
export type Plane={width:number;height:number;holes:Rect[];point:(u:number,v:number,depth:number)=>Point&{z:number};curve:boolean};
export const valid=(r:Rect)=>r.w>.00001&&r.h>.00001;
export const endX=(r:Rect)=>r.x+r.w,endY=(r:Rect)=>r.y+r.h;
export const area=(r:Rect)=>r.w*r.h;
export function intersection(a:Rect,b:Rect){
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
  return {x,y,w:Math.min(endX(a),endX(b))-x,h:Math.min(endY(a),endY(b))-y};
}
export function subtract(r:Rect,holes:Rect[]){
  return holes.reduce((list,h)=>list.flatMap(a=>{
    const cut=intersection(a,h);
    if(!valid(cut))return [a];
    return [{...a,h:cut.y-a.y},{...a,y:endY(cut),h:endY(a)-endY(cut)},
      {x:a.x,y:cut.y,w:cut.x-a.x,h:cut.h},{x:endX(cut),y:cut.y,w:endX(a)-endX(cut),h:cut.h}].filter(valid);
  }),[r]);
}
export const unique=(values:number[])=>[...new Set(values)].sort((a,b)=>a-b);
export function stations(length:number,pitch:number,margin:number){
  const start=Math.min(length/2,margin),run=length-2*start,count=Math.ceil(run/pitch);
  return Array.from({length:count+1},(_,i)=>start+run*i/(count||1));
}
export function ranges(lines:number[]){
  return lines.slice(1).map((end,i)=>[lines[i],end-lines[i]]);
}

// A frame member cannot be carved down to a narrow strip at an opening.
// Clip along the centreline using the whole cross section as clearance.
export function memberRuns(plane:Plane,axis:'u'|'v',s:number,start:number,end:number,face:number){
  const horizontal=axis==='u',limit=horizontal?plane.height:plane.width;
  face=Math.min(face,limit);
  const at=Math.max(0,Math.min(limit-face,s-face/2));
  const rect=horizontal?{x:start,y:at,w:end-start,h:face}:{x:at,y:start,w:face,h:end-start};
  const slots=plane.holes.filter(h=>valid(intersection(rect,h)))
    .map(h=>horizontal?{...h,y:at,h:face}:{...h,x:at,w:face});
  return subtract(rect,slots);
}

// Multiple rectangles can belong to one notched blank. Only a common
// edge of positive length connects them, never a corner or a gap.
export function components(cuts:Rect[]){
  const left=new Set(cuts),groups:Rect[][]=[];
  for(const first of left){
    const group=[first];left.delete(first);
    for(const a of group)for(const b of left){
      const cross=intersection(a,b);
      if(Math.min(cross.w,cross.h)>=-.00001&&Math.max(cross.w,cross.h)>.00001){
        group.push(b);left.delete(b);
      }
    }
    groups.push(group);
  }
  return groups;
}
export function bounds(rects:Rect[]){
  const x=Math.min(...rects.map(r=>r.x)),y=Math.min(...rects.map(r=>r.y));
  return {x,y,w:Math.max(...rects.map(endX))-x,h:Math.max(...rects.map(endY))-y};
}
