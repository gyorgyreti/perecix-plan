import {wallsOf,applyCommand,type Opening,type Building} from './building.ts';
import {parseCommand} from './commands.ts';
import {templates} from './opening-templates.ts';
import {documentStatus} from './opening-documents.ts';

export type PreviewInput=Omit<Opening,'id'|'offset'|'wallId'>;
export function openingExamples():PreviewInput[]{
  return templates.map(t=>({...structuredClone(t),width:t.kind==='door'&&t.operation.type==='wood-slider'?800:t.kind==='door'&&t.operation.type==='garage'?3000:t.kind==='door'&&t.operation.type==='sliding'?2000:1400,height:t.kind==='window'?1200:2100,sill:t.kind==='window'?900:0}));
}

// Equal panes. Each clear pane must fit the supplied limit after subtracting jambs and mullions.
export function autoColumns(width:number,frameWidth:number,maxPaneWidth:number){
  if(![width,frameWidth,maxPaneWidth].every(Number.isSafeInteger)||frameWidth<15||frameWidth>200||maxPaneWidth<100)
    throw Error('invalid-profile');
  const columns=Math.ceil((width-frameWidth)/(maxPaneWidth+frameWidth));
  if(columns<1||columns>8||width-(columns+1)*frameWidth<100*columns)throw Error('invalid-division');
  return columns;
}

// A fresh in-memory fixture for FloorPlan and ThreePlanView.setModel. Never reads a project.
export function openingPreview(input:PreviewInput,wallThickness=300,maxPaneWidth?:number){
  const opening:Opening={...structuredClone(input),id:'preview',wallId:'fixture:north',offset:500};
  if(maxPaneWidth!==undefined){
    const op=opening.operation;
    if(op?.type!=='fixed')throw Error('invalid-division');
    op.columns=autoColumns(opening.width,op.frameWidth,maxPaneWidth);
  }
  const fixture:Building={schema:1,wallThickness,wallHeight:Math.max(2700,opening.height+opening.sill+200),
    rooms:[{id:'fixture',name:'',x:0,y:0,width:opening.width+1000,depth:3000}],openings:[]};
  if(opening.operation?.type==='wood-slider'){
    const room=fixture.rooms[0];
    room.width=opening.width*2+1000;
    fixture.rooms.push({...room,id:'adjacent',y:-room.depth});
    opening.wallId=wallsOf(fixture).find(w=>w.roomIds.length===2)!.id;
    opening.offset=opening.operation.slideSide==='right'?100:room.width-opening.width-100;
  }
  const building=applyCommand(fixture,parseCommand({type:'addOpening',opening}));
  return {building,opening,status:documentStatus(opening),
    documents:(opening.documents??[]).map(document=>({document,status:documentStatus(opening,document)}))};
}
