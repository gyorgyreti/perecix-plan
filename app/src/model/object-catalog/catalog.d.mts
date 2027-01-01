export interface CatalogField{label:string;type:string;value:string|number;min?:number;max?:number;unit?:string;options?:Record<string,string>}
export interface Definition{id:string;label:string;category:string;kind:string;fields:Record<string,CatalogField>;estimated:boolean;services:string[];documents:unknown[]}
export const catalog:Definition[];
export const categories:Record<string,string>;
