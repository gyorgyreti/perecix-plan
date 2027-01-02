// The server emits single-line JSON data frames and comment heartbeats.
// Streaming UTF-8 decoding is handled by the caller so multibyte names survive.
export function createEventParser(onData:(value:unknown)=>void) {
  let pending='';
  return (chunk:string)=>{
    pending+=chunk;
    // A corrupted or incomplete connection must not accumulate unbounded data.
    if(pending.length>33_554_432)throw new Error('event-too-large');
    let end:number;
    while((end=pending.indexOf('\n\n'))!==-1){
      const frame=pending.slice(0,end);pending=pending.slice(end+2);
      const data=frame.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
      if(data)onData(JSON.parse(data));
    }
  };
}
