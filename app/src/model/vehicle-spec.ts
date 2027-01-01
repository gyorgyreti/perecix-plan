// Original procedural vehicle families, Perecix, MIT. Dimensions in millimetres.
export const vehicleSpecs={
  car:{label:'Személyautó|Passenger car',width:[1650,2050,1840],depth:[3900,5100,4550],height:[1320,1650,1460],color:'#28778c'},
  van:{label:'Furgon|Panel van',width:[1850,2250,2020],depth:[4750,6500,5350],height:[1900,2800,2250],color:'#dce3e5'}
} as const;
export type Vehicle={kind:keyof typeof vehicleSpecs;width:number;depth:number;height:number;color:string;angle:number};
export function validVehicle(o:Vehicle){
  const spec=vehicleSpecs[o.kind];
  return typeof o.color==='string'&&/^#[a-f0-9]{6}$/i.test(o.color)&&
    (['width','depth','height'] as const).every(k=>o[k]>=spec[k][0]&&o[k]<=spec[k][1]);
}
