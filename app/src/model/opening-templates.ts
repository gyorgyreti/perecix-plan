const example={frameWidth:50,frameDepth:80,color:'#57695D'} as const;
const moving={...example,sashWidth:45,view:'inside',direction:'inward'} as const;
const single={...moving,type:'side-hung',hingeSide:'left',handleHeight:550} as const;
const pair={type:'asymmetric-double',passiveSide:'right',passiveOpenable:true,passiveHandle:false,view:'outside',direction:'inward'} as const;
export const templates=[
    {kind:'passage'},
    {kind:'door',operation:{...single,handleHeight:1000}},
    {kind:'door',operation:{...pair,passiveWidth:400}},
    {kind:'window',operation:{type:'fixed',...example,columns:1,rows:1}},
    {kind:'window',operation:{type:'fixed',...example,columns:3,rows:2}},
    {kind:'window',operation:single},
    {kind:'window',operation:{type:'tilt',...moving}},
    {kind:'window',operation:{type:'tilt-turn',hingeSide:'left',direction:'inward',view:'inside'}},
    {kind:'window',operation:{type:'double-casement',handles:'both',direction:'inward',view:'inside'}},
    {kind:'door',operation:{...pair,passiveWidth:700,passiveHandle:true}},
    {kind:'door',operation:{...example,type:'garage',slats:14}},
    {kind:'door',operation:{...single,handleHeight:1000,glazed:true}},
    {kind:'door',operation:{...example,type:'sliding',slideSide:'right'}},
    {kind:'door',operation:{type:'wood-slider',material:'wood',color:'#9b623e',frameWidth:40,frameDepth:40,slideSide:'right',mountSide:'positive'}}
  ] as const;
