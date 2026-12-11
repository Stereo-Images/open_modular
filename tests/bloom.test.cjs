const {test}=require('node:test'),assert=require('node:assert/strict'),core=require('../modular-core');
test('organ bloom preserves the arrangement and opening, expands in Long, and withdraws before the close',()=>{
 for(const length of ['short','long'])for(const seed of [1,42]){
  const make=Planner=>{const e=new Planner({seed,tone:121,now:0});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;};
  const current=make(core.BloomStudyEnsemble),prior=make(core.QuietHatStudyEnsemble);
  for(let i=0;i<4600;i++){current.plan(i/5);prior.plan(i/5);}
  const score=core.validateScore(current.snapshot(920)),old=core.validateScore(prior.snapshot(920));
  assert.deepEqual({...score,version:52,events:score.events.map(({organBloom,organFoundation,...event})=>event)},old);
  const organs=score.events.filter(e=>e.notes[0].kind==='organ');
  assert.equal(organs[0].organBloom,0);assert.equal(organs.at(-1).organBloom,0);
  assert.ok(organs.every(e=>e.organBloom>=0&&e.organBloom<=1));
  if(length==='short')assert.ok(organs.every(e=>e.organBloom===0));
  else {
   assert.ok(organs.some(e=>e.organBloom>.9));
   for(const e of organs)if(e.organBloom>0)assert.ok([3,4].includes(current.sectionAt(e.time+current.events[0].at).index));
  }
 }
});
