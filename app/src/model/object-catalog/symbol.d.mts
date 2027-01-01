export interface SymbolPath { d:string; fill:string; stroke:string; strokeWidth:number }
export function planSymbol(id:string,input?:Record<string,string|number>):SymbolPath[]|null;
