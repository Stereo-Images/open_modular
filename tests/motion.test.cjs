const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(seed=42,drummer=true,length='short'){
 const e=new core.MovingDubEnsemble({seed,tone:121,now:0,durationLimit:1770});
 for(let i=0;i<4;i++)e.join('p'+i,{seed:218+i,length,now:0});
 if(drummer)e.join('d',{seed:91,length,role:'drummer',level:.6,now:0});return e;
}
function run(e,step=.2,end=1800){for(let i=0;i<end/step;i++)e.plan(i*step);return core.validateScore(e.snapshot(end));}
test('motion ranges are bounded, slow, seeded and non-resonant by design',()=>{
 for(let seed=0;seed<100;seed++){
  const p=core.motionParameters(seed);assert.ok(p.wetRate>=.015&&p.wetRate<=.035);
  assert.ok(p.macroPeriod>=60&&p.macroPeriod<=180);assert.ok(p.hatDepth>=.08&&p.hatDepth<=.10);
  for(let clock=0;clock<1800;clock+=7)for(const level of [0,.5,1]){
   const m={seed,clock,level,target:level===1?1:0};
   const wet=core.motionWetCutoff(m);assert.ok(wet>=1600&&wet<=4500);
   const hat=core.motionHatCutoff(m);assert.ok(hat>=9000&&hat<=11000);
  }
 }
});
test('room opens during actual windows and dims after cuts; no drummer stays dark',()=>{
 const e=make(),s=run(e);assert.equal(s.version,40);assert.ok(e.drumWindows.length);
 for(const w of e.drumWindows){
  assert.equal(e.motionAt(w.start).target,1);
  assert.ok(e.motionAt(w.start+24).level>e.motionAt(w.start).level+.6);
  assert.equal(e.motionAt(w.end).target,0);
  assert.ok(e.motionAt(w.end+25).level<e.motionAt(w.end).level*.3);
 }
 const bare=run(make(42,false));assert.ok(bare.events.every(e=>e.spectralMotion.level===0&&e.spectralMotion.target===0));
 assert.ok(s.events.filter(e=>e.notes[0].kind==='bell').every(e=>e.notes[0].dub.cutoff>=950&&e.notes[0].dub.cutoff<=4200));
});
test('mute, removal and re-entry change the room smoothly without resetting the slow clock',()=>{
 const e=make();let now=0;
 while(!e.drumWindow&&now<200){e.plan(now);now+=.2;}
 const start=e.drumWindow.start;
 while(now<start+20){e.plan(now);now+=.2;}
 e.setDrummerLevel('d',0,now);const cut=now+.3;
 assert.equal(e.motionAt(cut).target,0);assert.ok(e.motionAt(cut+18).level<e.motionAt(cut).level*.38);
 e.setDrummerLevel('d',.6,now+3);assert.equal(e.motionAt(now+3.3).target,1);
 e.leave('d',now+6);assert.equal(e.motionAt(now+6.3).target,0);
 for(let t=now+6;t<1800;t+=.2)e.plan(t);core.validateScore(e.snapshot(1800));
});
test('motion live score equals worker export and is independent of polling',()=>{
 for(const length of ['short','long']){
  const e=make(42,true,length),recipe=e.exportRecipe(),expected=run(e);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});
  assert.ok(result.score,result.error);assert.equal(JSON.stringify(expected),JSON.stringify(result.score));
 }
 assert.deepEqual(run(make(57),.2),run(make(57),.08));
});
test('format 40 rejects missing or malformed motion while format 39 remains supported',()=>{
 const good=run(make());
 for(const change of [m=>m.level=2,m=>m.clock=NaN,m=>m.target=.5,m=>m.seed++]){
  const s=structuredClone(good);change(s.events[0].spectralMotion);assert.throws(()=>core.validateScore(s));
 }
 const s=structuredClone(good);delete s.events[0].spectralMotion;assert.throws(()=>core.validateScore(s));
 assert.equal(require('./fixtures/dub-score.cjs')().version,39);
});

test('new performances preserve the previous bell and bass parameters exactly',()=>{
 const current=make(),previous=new core.DubEnsemble({seed:42,tone:121,now:0,durationLimit:1770});
 for(let i=0;i<4;i++)previous.join('p'+i,{seed:218+i,length:'short',now:0});
 previous.join('d',{seed:91,length:'short',role:'drummer',level:.6,now:0});
 const notes=e=>run(e).events.filter(e=>['bell','bass'].includes(e.notes[0].kind)).map(e=>e.notes);
 assert.deepEqual(notes(current),notes(previous));
});
