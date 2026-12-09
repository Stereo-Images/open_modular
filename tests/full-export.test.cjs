const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../modular-core');
function generate(recipe){let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(x){result=x}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker.js'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);return result.score;}
for(const length of ['short','long','infinite']) test(`full ${length} export continues beyond capture time and repeats exactly`,()=>{
 const e=new core.Ensemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:i});
 for(let i=0;i<150;i++)e.plan(i/5);
 const before=JSON.stringify(e.snapshot(30));const recipe=e.exportRecipe();
 const score=generate(recipe);assert.ok(score.events.some(n=>n.time>60));
 assert.equal(JSON.stringify(generate(recipe)),JSON.stringify(score));
 assert.equal(JSON.stringify(e.snapshot(30)),before);
 assert.ok(score.events.at(-1).time<=1800);
 assert.equal(score.events.at(-1).ending,true);

 if(length==='infinite') {
  for(let minute=0;minute<29;minute++)
   assert.ok(score.events.some(e=>e.time>=minute*60 && e.time<(minute+1)*60), `no entries in minute ${minute+1}`);
  assert.ok(score.events.some(e=>e.time+Math.max(...e.notes.map(n=>n.duration))>=1740), 'final notes sustain through the full performance');
 }
 for(const id of [...e.members.keys()])e.leave(id,30);
 assert.deepEqual(e.exportRecipe(),recipe);
});
