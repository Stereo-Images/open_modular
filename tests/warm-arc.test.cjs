const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),core=require('../modular-core');
function make(seed=0,length='long',count=4,tone=121,Planner=core.WarmArcStudyEnsemble){
 const e=new Planner({seed,tone,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
 e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;
}
function run(e){for(let i=0;i<4600;i++)e.plan(i/5);return core.validateScore(e.snapshot(920));}
function coverage(e){
 const spans=e.events.filter(x=>x.notes[0].kind==='organ').map(x=>[x.at,x.at+x.notes[0].duration]).sort((a,b)=>a[0]-b[0]);
 let sum=0,end=-Infinity;for(const [a,b] of spans){sum+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}return sum;
}
test('a quiet organ bed bridges bell strikes and remains beneath sparse and closing passages',()=>{
 for(const seed of [0,1,3]){
  const e=make(seed,'short'),old=make(seed,'short',4,121,core.ClimateStudyEnsemble);run(e);run(old);
  const bells=e.events.filter(x=>x.notes[0].kind==='bell');
  for(const bell of bells){
   const organs=e.events.filter(x=>x.block===bell.block&&x.notes[0].kind==='organ');assert.ok(organs.length>=1);
   const step=e.sequenceLog.findLast(x=>x.at<=bell.at+1e-6);if(e.chordSequence[step.step].sparse)assert.equal(organs.length,1);
   for(const event of organs){const n=event.notes[0];assert.ok(n.envelope.decay>=1.2&&n.envelope.decay<=1.8);
    assert.ok(n.volume<=.017);assert.ok(n.volume<bell.notes[0].volume);assert.ok(n.duration>bell.notes[0].duration);
   }
  }
  const span=bells.at(-1).at+bells.at(-1).notes[0].duration-bells[0].at;
  assert.ok(coverage(e)>=span*.98);assert.ok(coverage(e)>coverage(old)+5);
  assert.deepEqual(bells.map(x=>[x.at,x.notes[0].freq]),old.events.filter(x=>x.notes[0].kind==='bell').map(x=>[x.at,x.notes[0].freq]));
 }
});

test('Long has one continuous final groove that thins through recollection without a late restart',()=>{
 for(const seed of [0,1,3,42]){
  const e=make(seed);run(e);assert.deepEqual(e.formLog.map(x=>x.index),[0,1,2,3,4,6]);
  assert.deepEqual(e.drumWindows.map(x=>x.section),[1,3]);assert.equal(e.recalled.size,2);
  const w=e.drumWindows[1],recall=e.formLog.find(x=>x.index===4),coda=e.formLog.find(x=>x.index===6);
  assert.ok(w.start<recall.actualStart&&w.end>=coda.actualStart-1e-6);
  assert.ok(e.events.some(x=>x.at>recall.actualStart&&x.at<w.end&&x.notes[0].kind==='hat'));
  const full=w.barPlans.filter(x=>!x.arcFade),fade=w.barPlans.filter(x=>x.arcFade);
  assert.ok(full.length>8&&fade.length>8);assert.ok(full.some(x=>x.kickSteps.length===4));
  assert.ok(fade.some(x=>x.kickSteps.length===2));assert.ok(fade.some(x=>x.kickSteps.length===0));
  const late=e.events.filter(x=>x.at>=w.fadeStart+(w.nominalEnd-w.fadeStart)*.85&&x.at<w.end);
  assert.equal(late.filter(x=>['kick','snare'].includes(x.notes[0].kind)).length,0);
  assert.ok(late.filter(x=>['hat','ride'].includes(x.notes[0].kind)).every(x=>x.notes[0].windowGain<=.15));
 }
});

test('shaded bells vary their strike levels, sit wetter, and taper through the coda',()=>{
 const e=make(0,'short'),old=make(0,'short',4,121,core.ClimateStudyEnsemble);run(e);run(old);
 const before=old.events.filter(x=>x.notes[0].kind==='bell'),after=e.events.filter(x=>x.notes[0].kind==='bell'),ratios=[];
 for(let i=0;i<after.length;i++){
  const a=after[i].notes[0],b=before[i].notes[0];assert.ok(a.production.roomSend>b.production.roomSend);
  assert.equal(a.envelope.attack,b.envelope.attack);assert.deepEqual(a.fmEnvelope,b.fmEnvelope);
  if(after[i].formSection!==6)ratios.push(a.volume/b.volume);
 }
 assert.ok(Math.max(...ratios)-Math.min(...ratios)>.1);
 assert.ok(ratios.every(x=>x>=.80&&x<=.98));
 assert.ok(after.at(-1).notes[0].volume/before.at(-1).notes[0].volume<.55);
});

test('warm arcs retain bounds, beat alignment and harmonic memory across roots and membership',()=>{
 for(const seed of [0,1,3])for(const length of ['short','long'])for(const count of [1,2,4,8])for(const tone of [110,140,200]){
  const e=make(seed,length,count,tone),s=run(e);assert.equal(s.version,48);
  const end=Math.max(...s.events.flatMap(x=>x.notes.map(n=>x.time+n.duration)));
  assert.ok(end+2>=(length==='short'?120:600)&&end+core.TAIL<=(length==='short'?180:900));
  let last,repeats=0;
  for(const event of e.events){const n=event.notes[0];if(n.kind.startsWith('kit-'))continue;
   const g=e.beatGrids.findLast(g=>g.at<=event.at+1e-6),divisions=['bell','organ','bass'].includes(n.kind)?2:4;
   const steps=(event.at-g.at)*g.bpm/60*divisions;assert.ok(Math.abs(steps-Math.round(steps))<1e-6);
   if(n.kind==='bell'){assert.ok(n.freq>=220&&n.freq<=415.3);repeats=n.freq===last?repeats+1:1;assert.ok(repeats<=4);last=n.freq;}
  }
  for(const w of e.drumWindows)for(const event of e.events.filter(x=>x.at>=w.start&&x.at<Math.min(w.end,w.nominalEnd))){
   if(!['bell','organ','bass'].includes(event.notes[0].kind))continue;
   const steps=(event.at-w.start)*w.bpm/30;assert.ok(Math.abs(steps-Math.round(steps))<1e-6,'pitched notes must stay on the fading drum clock');
  }
  for(let i=0;i<e.sequenceLog.length;i++)assert.equal(e.sequenceLog[i].harmony,e.chordSequence[i%4].name);
 }
});

test('warm-arc recipes reproduce live scores and strict historical organ envelopes remain protected',()=>{
 for(const seed of [0,1,3])for(const length of ['short','long']){
  const e=make(seed,length);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
  assert.throws(()=>core.validateScore({...result.score,version:47}));
 }
});

test('format-47 climate previews retain their exact pitches, sound controls and form',()=>{
 const scope={module:{exports:{}}};vm.runInNewContext(execFileSync('git',['show','28675dc1f6457267ab8422d8b5065d2487e01256:modular-core.js'],{encoding:'utf8'}),scope);
 for(const seed of [0,1,3])for(const length of ['short','long']){
  const old=make(seed,length,4,121,scope.module.exports.ClimateStudyEnsemble),current=make(seed,length,4,121,core.ClimateStudyEnsemble);
  assert.equal(JSON.stringify(run(current)),JSON.stringify(run(old)));
 }
});
