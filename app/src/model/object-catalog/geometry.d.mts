import type {Definition} from './catalog.mjs';
export interface ShapePart{outline?:[number,number][];x:number;y:number;z:number;w:number;d:number;h:number;color:string;oval:boolean;opacity:number;material:string}
export function parts(def:Definition,input?:Record<string,string|number>):ShapePart[];
