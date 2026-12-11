const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),core=require('../modular-core');
const seeds=[0,1,3],pc=n=>(n%12+12)%12;
function make(seed=42,length='long',count=4,tone=121,drummer=true,Planner=core.ReferenceVoicingStudyEnsemble,playerSeed=81){
 const e=new Planner({seed,tone,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:playerSeed+i*136,length,now:0});
 if(drummer)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;
}
function run(e,step=.2){for(let i=0;i<Math.round(920/step);i++)e.plan(i*step);return core.validateScore(e.snapshot(920));}
const pitch=(e,n)=>pc(Math.round(12*Math.log2(n.freq/e.tone)));

test('seed 42 restores the reference opening pitches, organ articulation, registration and placement',()=>{
 const current=make(42,'long',4,121,false),reference=make(42,'long',4,121,false,core.FasterKitEnsemble);
 for(const e of [current,reference])for(let i=0;i<45;i++)e.plan(i/5);
 for(const block of [0,1]){
  const a=current.events.filter(e=>e.block===block),b=reference.events.filter(e=>e.block===block);
  assert.deepEqual(a.map(e=>[e.performer,e.seed,e.notes[0].kind,e.notes[0].freq]),b.map(e=>[e.performer,e.seed,e.notes[0].kind,e.notes[0].freq]));
  for(let i=0;i<a.length;i++)if(a[i].notes[0].kind==='organ'){
   const x=a[i].notes[0],y=b[i].notes[0];assert.equal(x.volume,y.volume);
   assert.equal(x.envelope.attack,y.envelope.attack);assert.equal(x.envelope.decay,y.envelope.decay);
   assert.deepEqual(x.production,y.production);
   assert.ok(Math.abs(x.envelope.hold-y.envelope.hold)<.05,'only the retained beat grid changes the hold');
  }
 }
 assert.equal(current.events.filter(e=>e.block===0&&e.notes[0].kind==='organ').length,3);
});

test('all climates use complete rootless organ voicings and the reference texture, including the opening',()=>{
 const routes=new Set();
 for(const seed of seeds){
  const e=make(seed),score=run(e);routes.add(e.route.name);assert.equal(score.version,49);
  assert.equal(e.events.filter(x=>x.block===0&&x.notes[0].kind==='organ').length,3);
  const groups=new Map(),chromatic=new Set();
  for(const event of e.events){
   const n=event.notes[0];if(!['bell','organ','bass'].includes(n.kind))continue;
   const step=e.sequenceLog.findLast(s=>s.at<=event.at+1e-7),chord=e.chordSequence[step.step];
   assert.equal(event.harmony,chord.name);
   const p=pitch(e,n);if(![0,2,4,5,7,9,11].includes(p))chromatic.add(p);
   if(n.kind==='organ'){
    assert.ok(chord.tones.slice(1).includes(p));assert.notEqual(p,chord.tones[0]);
    assert.ok(n.envelope.attack>=.18&&n.envelope.attack<=.4);assert.equal(n.envelope.decay,.45);
    assert.equal(n.production.roomSend,.3);assert.ok(n.volume<=.012);
   }
   if(n.kind==='bass'||chord.sparse||chord.borrowed)assert.ok(chord.tones.includes(p));
   if(e.route.name==='Cool Dorian')assert.ok(e.route.scale.includes(p));
   const g=groups.get(event.block)||[];g.push(event);groups.set(event.block,g);
  }
  for(const group of groups.values()){
   const upper=group.filter(e=>e.notes[0].kind!=='bass'),organs=group.filter(e=>e.notes[0].kind==='organ');
   const bell=group.find(e=>e.notes[0].kind==='bell'),chord=e.chordSequence[e.sequenceLog.findLast(s=>s.at<=bell.at+1e-7).step];
   assert.ok(upper.length<=4);assert.equal(new Set(upper.map(x=>pitch(e,x.notes[0]))).size,upper.length);
   assert.ok(organs.length>=1);if(chord.sparse)assert.equal(organs.length,1);
   for(const organ of organs){assert.ok(organ.notes[0].freq<bell.notes[0].freq);assert.ok(organ.notes[0].volume<bell.notes[0].volume);}
  }
  if(e.route.name==='Luminous')assert.equal(chromatic.size,0);
  if(e.route.name==='Cool Dorian'){assert.ok(chromatic.has(3));assert.ok(chromatic.has(10));}
  if(e.route.name==='Borrowed light')assert.deepEqual([...chromatic],[10]);
 }
 assert.equal(routes.size,3);
});

test('all roots, study lengths and rosters retain bounds, beat alignment, four-repeat limits and harmonic memory',()=>{
 function check(e,length){
  const s=run(e),end=Math.max(...s.events.flatMap(x=>x.notes.map(n=>x.time+n.duration)));
  assert.ok(end+2>=(length==='short'?120:600)&&end+core.TAIL<=(length==='short'?180:900));
  let last,repeats=0;
  for(const event of e.events){
   const n=event.notes[0];if(n.kind.startsWith('kit-'))continue;
   const g=e.beatGrids.findLast(g=>g.at<=event.at+1e-6),divisions=['bell','organ','bass'].includes(n.kind)?2:4;
   const steps=(event.at-g.at)*g.bpm/60*divisions;assert.ok(Math.abs(steps-Math.round(steps))<1e-6);
   if(n.kind==='bell'){
    assert.ok(n.freq>=220&&n.freq<=415.3);assert.equal(n.envelope.attack,.005);
    repeats=n.freq===last?.notes[0].freq?repeats+1:1;assert.ok(repeats<=4);
    if(last)assert.ok(last.at+last.notes[0].duration<=event.at+1e-7);last=event;
   }
  }
  for(let i=0;i<e.sequenceLog.length;i++)assert.equal(e.sequenceLog[i].harmony,e.chordSequence[i%4].name);
  assert.equal(e.recalled.size,length==='short'?1:2);
  const bells=e.events.filter(x=>x.notes[0].kind==='bell'),colors=new Map();
  for(const event of bells){
   const pass=e.sequenceLog.findLast(s=>s.at<=event.at+1e-7).iteration,color=event.notes[0].fmEnvelope.map(p=>p.level);
   if(event.formSection===6)assert.deepEqual(color,colors.get(0));
   else if(colors.has(pass))assert.deepEqual(color,colors.get(pass));else colors.set(pass,color);
  }
  assert.notDeepEqual(colors.get(0),colors.get(1));
  if(length==='long'&&e.drumWindows.length){
   assert.deepEqual(e.formLog.map(x=>x.index),[0,1,2,3,4,6]);assert.deepEqual(e.drumWindows.map(x=>x.section),[1,3]);
   const w=e.drumWindows[1];assert.ok(w.barPlans.some(p=>p.arcFade>.85&&p.kickSteps.length===0));
  }
 }
 for(const seed of seeds)for(let tone=110;tone<=200;tone++)check(make(seed,'short',4,tone,false),'short');
 for(const seed of seeds)for(const count of [1,2,4,8])for(const tone of [110,140,200])check(make(seed,'long',count,tone),'long');
});

test('reference voicing recipes match live playback, deterministic polling and membership changes',()=>{
 for(const seed of seeds)for(const length of ['short','long'])for(const drummer of [false,true]){
  const e=make(seed,length,4,121,drummer);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);
  assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
 }
 assert.deepEqual(run(make(3),.1),run(make(3),.2));
 const e=make(0);for(let i=0;i<300;i++)e.plan(i/5);e.leave('w1',60);e.join('new',{seed:999,length:'long',now:60});
 for(let i=300;i<4600;i++)e.plan(i/5);core.validateScore(e.snapshot(920));assert.equal(e.members.size,0);
 assert.ok(e.events.some(x=>x.performer==='new'));
});

test('later bell variations keep the warm opening identity and never gain FM depth or sparse-voice loudness',()=>{
 const identities=new Set();
 for(const seed of [0,1,3,42,81,217,353,489]){
  const e=make(seed,'long',4,121,true,core.ReferenceVoicingStudyEnsemble,81+seed*7919);run(e);
  const bells=e.events.filter(x=>x.notes[0].kind==='bell'),first=bells[0].notes[0];
  identities.add(first.production.bellProfile);
  const peak=Math.max(...first.fmEnvelope.map(p=>p.level));let lastHalf=0;
  for(const event of bells){
   const n=event.notes[0];assert.equal(n.production.bellProfile,first.production.bellProfile);
   assert.ok(n.production.brightness<=first.production.brightness);
   assert.ok(Math.max(...n.fmEnvelope.map(p=>p.level))<=peak+1e-12);
   assert.ok(n.volume<.072,'a sparse chord must not boost the lead above the full-shell range');
   if(event.at>e.origin+e.form.duration/2)lastHalf++;
  }
  assert.ok(lastHalf>25);
 }
 assert.ok(identities.size>=3,'seed-to-seed identities remain varied');
});

test('format-48 scores retain their exact pitches, organ crossfades, sound controls and form',()=>{
 const scope={module:{exports:{}}};vm.runInNewContext(execFileSync('git',['show','8308f267d43eafdc974ebb00ad72b7d29908f306:modular-core.js'],{encoding:'utf8'}),scope);
 for(const seed of seeds)for(const length of ['short','long']){
  const old=make(seed,length,4,121,true,scope.module.exports.WarmArcStudyEnsemble),current=make(seed,length,4,121,true,core.WarmArcStudyEnsemble);
  assert.equal(JSON.stringify(run(current)),JSON.stringify(run(old)));
 }
});
