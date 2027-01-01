import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEventParser} from '../src/model/event-stream.ts';
test('stream parser handles split frames, multiple frames and heartbeats',()=>{
  const results=[],parse=createEventParser(x=>results.push(x));
  parse(': heartbeat\n\ndata: {"project":');
  assert.equal(results.length,0);
  parse('{"revision":1,"name":"Élő szoba"}}\n');
  parse('\ndata: {"project":{"revision":2}}\n\n');
  assert.deepEqual(results,[{project:{revision:1,name:'Élő szoba'}},{project:{revision:2}}]);
});
