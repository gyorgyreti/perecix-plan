import type {Opening} from './building.ts';

export const documentKinds=['data-sheet','installation','declaration-of-performance','dimension-drawing'] as const;
export type OpeningDocument={
  productId:string; productVersion:string; variantId:string;
  kind:typeof documentKinds[number]; title:string; officialUrl:string; version:string;
  sha256?:string; range?:{minWidth:number;maxWidth:number;minHeight:number;maxHeight:number};
};
export const textFields=['productId','productVersion','variantId','title','version'];
export const bounds=['minWidth','maxWidth','minHeight','maxHeight'];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function validDocument(value:unknown){
  if(!record(value)||Object.keys(value).some(k=>![...textFields,'kind','officialUrl','sha256','range'].includes(k)))return false;
  for(const key of textFields){
    const v=value[key];
    if(typeof v!=='string'||!v.trim()||v.length>180||/[\u0000-\u001f]/.test(v))return false;
  }
  if(!documentKinds.some(k=>k===value.kind))return false;
  const url=value.officialUrl;
  if(typeof url!=='string'||url.length>1024||!/^https:\/\/[^\s]+$/.test(url))return false;
  try{
    const u=new URL(url);
    if(u.username||u.password||!u.hostname.includes('.'))return false;
  }catch{return false;}
  if('sha256' in value&&(typeof value.sha256!=='string'||!/^([a-fA-F0-9]{64})$/.test(value.sha256)))return false;
  if('range' in value){
    const r=value.range;
    if(!record(r)||Object.keys(r).length!==4||!bounds.every(k=>{
      const v=r[k];return typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
    }))return false;
    return Number(r.minWidth)<=Number(r.maxWidth)&&Number(r.minHeight)<=Number(r.maxHeight);
  }
  return true;
}
export function validDocuments(v:unknown):v is OpeningDocument[]{
  return Array.isArray(v)&&v.length<=8&&v.every(validDocument);
}

// No network access or inference of manufacturer approval from a size match.
export function documentStatus(o:Opening,doc?:OpeningDocument){
  const r=doc?.range;
  return r&&(o.width<r.minWidth||o.width>r.maxWidth||o.height<r.minHeight||o.height>r.maxHeight)
    ?'mismatch':'unverified';
}
export const documentLabels={
  hu:{unverified:'Nincs igazolva',mismatch:'Nem illeszkedik'},
  en:{unverified:'Unverified',mismatch:'Does not match'}
};
