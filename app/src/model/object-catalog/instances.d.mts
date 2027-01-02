import type {ServiceSystem} from '../services.ts';
export interface Position{levelId:string;x:number;y:number;z:number}
export interface PlacementLink{systemId:string;deviceId:string}
export interface TechnicalDatum{value:string|number;origin:'provided'|'estimated'|'document';documentId?:string}
export interface ObjectDocument{id:string;title:string;version:string;manufacturer:string;model:string;variant:string;kind:'datasheet'|'installation'|'dimensions'|'declaration';url:string;family:string;scope:Record<string,string|number|[number,number]>;sha256?:string}
export interface ObjectPlacement{type:string;rotation:number;position?:Position;link?:PlacementLink;parameters?:Record<string,string|number>;technical?:Record<string,TechnicalDatum>;documents?:ObjectDocument[]}
export interface ObjectInstance extends ObjectPlacement{id:string;parameters:Record<string,string|number>;technical:Record<string,TechnicalDatum>}
export type ObjectCommand={type:'addObject'|'replaceObject';id:string;object:ObjectPlacement}|{type:'removeObject';id:string};
export function applyObject(items:ObjectInstance[],command:ObjectCommand,context:{levels:{id:string;elevation:number}[];services?:ServiceSystem[]}):ObjectInstance[];
export function objectEditor(items:ObjectInstance[],context:Parameters<typeof applyObject>[2]):{
  apply(command:ObjectCommand):ObjectInstance|undefined;
  values():ObjectInstance[];
  readonly size:number;
};
