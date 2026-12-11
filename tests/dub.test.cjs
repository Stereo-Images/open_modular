const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(seed=42,length='long',count=4,tone=121,limit=600,Planner=core.DubEnsemble){
 const e=new Planner({seed,tone,now:0,durationLimit:limit});
 for(let i=0;i<count;i++)e.join('p'+i,{seed:[218,220,225,281,283,285,287,289][i],length,now:0});
 e.join('d',{seed:91,length,role:'drummer',level:.6,now:0});return e;
}
function run(e,end=660){for(let tick=0;tick<end*5;tick++)e.plan(tick/5);return core.validateScore(e.snapshot(end));}
test('four-voice harmony is safe across audible dry and wet tails, every register and roster',()=>{
 for(const tone of [110,121,150,200])for(const count of [1,2,4,8])for(const length of ['short','long']){
  const e=make(73,length,count,tone),score=run(e);assert.equal(score.version,39);
  assert.ok(score.events.some(e=>e.notes[0].kind==='bell'));
  assert.ok(!score.events.some(e=>e.notes[0].kind==='organ'));
  let last,repeats=0;for(const b of score.events.filter(e=>e.notes[0].kind==='bell')){
    repeats=b.notes[0].freq===last?repeats+1:1;last=b.notes[0].freq;assert.ok(repeats<=4);
  }
 }
 for(let seed=0;seed<32;seed++)run(make(seed,seed%2?'short':'long'));
});
test('returning chord pairs and opening recollections carry the form, with varied bell gestures',()=>{
 for(const length of ['short','long']){
  const e=make(42,length);run(e);
  assert.deepEqual(e.form.phases,length==='short'?[0,1,2,6]:[0,1,2,3,4,5,6]);
  assert.ok(e.dubLog.some(h=>h.refrain));
  assert.ok(e.dubLog.every(h=>h.until-h.at>=12&&h.until-h.at<=24));
  for(const h of e.dubLog.filter(h=>h.refrain))assert.ok(e.dubLog.some(old=>old.at<h.at&&old.harmony===h.harmony&&JSON.stringify(old.upper)===JSON.stringify(h.upper)));
  const recall=e.events.filter(e=>e.recollection!==undefined&&e.notes[0].kind==='bell');assert.ok(recall.length);
  for(const b of recall){const remembered=e.dubOpening[b.recollection%e.dubOpening.length];assert.equal(b.harmony,remembered.chord.name);}
  assert.ok(new Set(e.events.filter(e=>e.notes[0].dub).map(e=>e.notes[0].dub.cutoff)).size>30);
 }
});
test('one seed tempo and phase persist across intermittent 45–90 second drum windows',()=>{
 const bpms=new Set();let cuts=0,tapers=0,trips=0,rests=0,half=0;
 for(let seed=0;seed<24;seed++){
  const e=make(seed),score=run(e),beat=60/e.masterBpm;bpms.add(e.masterBpm);
  for(const w of e.drumWindows){
   assert.equal(w.bpm,e.masterBpm);assert.ok(w.end-w.start>=45-1e-6&&w.end-w.start<=90+1e-6);
   assert.ok(Math.abs((w.start-e.origin)/beat-Math.round((w.start-e.origin)/beat))<1e-7);
   if(w.exit==='bell'){cuts++;const cue=e.events.find(e=>e.id===w.exitCueId);assert.equal(w.end,cue.at);assert.equal(cue.notes[0].dub.attack,.006);}
   else tapers++;
   for(const bar of w.barPlans){trips+=bar.triplet;rests+=Boolean(bar.rest);half+=bar.half;}
  }
  for(let i=1;i<e.drumWindows.length;i++)assert.ok(e.drumWindows[i].start-e.drumWindows[i-1].end>=60);
  for(const e of score.events)for(const n of e.notes)if(['kick','hat'].includes(n.kind))assert.equal(n.bpm,score.masterBpm);
 }
 assert.ok(bpms.size>=9&&cuts>0&&tapers>0&&trips>0&&rests>0&&half>0);
});
test('complete export recipe reproduces the identical four-voice score and drum clock',()=>{
 for(const length of ['short','long']){
  const e=make(42,length,4,121,1770),recipe=e.exportRecipe(),expected=run(e,1800);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});
  assert.ok(result.score,result.error);assert.equal(JSON.stringify(expected),JSON.stringify(result.score));
 }
});
test('normal lookahead polling frequency does not change the score',()=>{
 const a=make(57,'short'),b=make(57,'short');
 for(let i=0;i<3300;i++)a.plan(i/5);
 for(let i=0;i<8250;i++)b.plan(i*.08);
 assert.deepEqual(core.validateScore(a.snapshot(660)),core.validateScore(b.snapshot(660)));
});
test('late join, stop, and a sleeping coordinator cannot introduce conflicting tails',()=>{
 const e=make(42,'long',1,200);for(let i=0;i<500;i++)e.plan(i/5);
 for(let i=1;i<4;i++)e.join('late'+i,{seed:55+i,length:'long',now:100});
 for(let i=500;i<1500;i++)e.plan(i/5);e.leave('late2',300);
 for(let i=1500;i<3300;i++)e.plan(i/5);core.validateScore(e.snapshot(660));
 const sleeper=make();for(let i=0;i<100;i++)sleeper.plan(i/5);
 for(let i=400;i<3300;i++)sleeper.plan(i/5);core.validateScore(sleeper.snapshot(660));
});
test('the prior four-window version retains its exact seeded scores',()=>{
 // Freeze the original engine, then compare exactly within the same JS runtime.
 // Node 22/24 differ in last-bit transcendental results, so cross-runtime hashes
 // are not a reliable test of whether these historical planners changed.
 const original=require('./fixtures/core-before-filter-motion.cjs');
 for(const length of ['short','long'])for(const name of ['HarmonicEnsemble','DubEnsemble']){
  const score=run(make(42,length,4,121,600,core[name]));
  const expected=run(make(42,length,4,121,600,original[name]));
  assert.deepEqual(score,expected);
 }
});
test('format 39 rejects unsafe timbres, extra bass voices, altered clocks and ungroomed clashes',()=>{
 const good=run(make(42,'short'));
 for(const mutate of [
  s=>delete s.masterBpm,
  s=>s.events.find(e=>e.notes[0].kind==='kick').notes[0].bpm++,
  s=>s.events.find(e=>e.notes[0].kind==='bell').notes[0].dub.ratio=1.414,
  s=>s.events.find(e=>e.notes[0].kind==='bell').notes[0].dub.transientDecay=.181,
  s=>s.events.find(e=>e.notes[0].kind==='bass').notes[0].dub.cutoff=451,
  s=>{s.events=s.events.filter(e=>e.notes[0].kind!=='voice-damp');},
 ]){const s=structuredClone(good);mutate(s);assert.throws(()=>core.validateScore(s));}
});
