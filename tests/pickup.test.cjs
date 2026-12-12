const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(Planner,seed,length,drummer=true){const e=new Planner({seed,tone:121,now:0});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});if(drummer)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;}
function run(e,step=.2){for(let i=0;i<Math.round(920/step);i++)e.plan(i*step);return core.validateScore(e.snapshot(920));}
test('one rising snare pickup precedes the second Long groove and preserves the original arrangement',()=>{
 for(const seed of [1,3,42])for(const length of ['short','long']){
  const e=make(core.PickupStudyEnsemble,seed,length),recipe=e.exportRecipe(),s=run(e),prior=run(make(core.BloomStudyEnsemble,seed,length));
  const hits=s.events.filter(e=>e.snarePickup);assert.equal(hits.length,length==='long'?3:0);
  assert.deepEqual(core.validateScore({...s,version:53,events:s.events.filter(e=>!e.snarePickup)}),prior);
  if(hits.length){const w=e.drumWindows.find(w=>w.section===3),origin=e.events[0].at,beat=60/w.bpm;
   hits.forEach((h,i)=>{assert.ok(Math.abs(h.time+origin-(w.start-(1.5-i*.5)*beat))<1e-8);assert.ok(h.time+origin+h.notes[0].duration<w.start);if(i)assert.ok(h.notes[0].velocity>hits[i-1].notes[0].velocity);});}
  let output;const scope={OpenModular:core,importScripts(){},self:{postMessage(r){output=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.equal(JSON.stringify(output.score),JSON.stringify(s));
 }
 assert.ok(!run(make(core.PickupStudyEnsemble,42,'long',false)).events.some(e=>e.snarePickup));
 assert.deepEqual(run(make(core.PickupStudyEnsemble,42,'long'),.1),run(make(core.PickupStudyEnsemble,42,'long'),.2));
});
