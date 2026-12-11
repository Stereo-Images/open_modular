const {test}=require('node:test'),assert=require('node:assert/strict'),core=require('../modular-core');
test('new kit keeps seeded windows and pitched music while excluding triplet flurries',()=>{
 const render=C=>{const e=new C({seed:42,tone:121,now:0,durationLimit:600});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});for(let i=0;i<3300;i++)e.plan(i/5);return {e,s:core.validateScore(e.snapshot(660))};};
 const a=render(core.StraightKitEnsemble),b=render(core.DynamicKitEnsemble);
 assert.equal(a.s.version,34);assert.ok(a.e.drumWindows.every(w=>w.barPlans.every(b=>!b.triplet)));
 const pitched=s=>s.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind)).map(({id,...e})=>e);
 assert.deepEqual(pitched(a.s),pitched(b.s));assert.deepEqual(a.s,render(core.StraightKitEnsemble).s);
 assert.equal(a.e.exportRecipe().planner,'straight-808-kit');
});
