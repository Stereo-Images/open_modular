const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),core=require('../modular-core');
const seeds=[0,1,3],pc=n=>(n%12+12)%12;
function make(seed=0,length='long',count=4,tone=121,drummer=true,Planner=core.ClimateStudyEnsemble){
 const e=new Planner({seed,tone,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
 if(drummer)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;
}
function run(e,step=.2){for(let i=0;i<Math.round(920/step);i++)e.plan(i/Math.round(1/step));return core.validateScore(e.snapshot(920));}
const pitch=(e,n)=>pc(Math.round(12*Math.log2(n.freq/e.tone)));

test('three distinct stationary routes use real modal/borrowed pitches and sparse voicings',()=>{
 const routes=new Set();
 for(const seed of seeds){
  const e=make(seed);run(e);routes.add(e.route.name);
  const chromatic=new Set(),groups=new Map();
  for(const event of e.events){
   const n=event.notes[0];if(!['bell','organ','bass'].includes(n.kind))continue;
   const step=e.sequenceLog.findLast(s=>s.at<=event.at+1e-7),chord=e.chordSequence[step.step];
   assert.equal(event.harmony,chord.name,'recollections and bass inversions must retain the current chord');
   if(![0,2,4,5,7,9,11].includes(pitch(e,n)))chromatic.add(pitch(e,n));
   if(n.kind==='bass'||chord.sparse||chord.borrowed)assert.ok(chord.tones.includes(pitch(e,n)));
   if(e.route.name==='Cool Dorian')assert.ok(e.route.scale.includes(pitch(e,n)));
   const group=groups.get(event.block)||[];group.push(event);groups.set(event.block,group);
  }
  let sparse=0,full=0;
  for(const group of groups.values()){
   const upper=group.filter(x=>['bell','organ'].includes(x.notes[0].kind));
   const step=e.sequenceLog.findLast(s=>s.at<=group[0].at+1e-7),chord=e.chordSequence[step.step];
   const pitches=upper.map(x=>pitch(e,x.notes[0]));assert.equal(new Set(pitches).size,pitches.length);
   if(chord.sparse){assert.ok(upper.length<=2);sparse++;}
   else if([1,3,5].includes(group[0].formSection)&&upper.length>=3){
    assert.ok(pitches.includes(chord.color),'the defining chord color must actually sound');
    if(chord.name.includes('9'))assert.ok(pitches.includes(chord.tones.at(-1)),'full ninth voicings must contain the ninth');full++;
   }
  }
  assert.ok(sparse>5&&full>5);
  if(e.route.name==='Luminous')assert.equal(chromatic.size,0);
  if(e.route.name==='Cool Dorian'){assert.ok(chromatic.has(3));assert.ok(chromatic.has(10));}
  if(e.route.name==='Borrowed light')assert.deepEqual([...chromatic],[10]);
 }
 assert.equal(routes.size,3);
});

test('Long keeps its chord order while dwell, density, inversions and bell colors evolve',()=>{
 for(const seed of seeds){
  const e=make(seed);run(e);assert.ok(e.sequenceLog.length>=24);assert.equal(e.recalled.size,3);
  const densities=new Set(),inversions=new Set(),colors=new Map();
  for(let i=0;i<e.sequenceLog.length;i++){
   const s=e.sequenceLog[i];assert.equal(s.harmony,e.chordSequence[i%4].name);
   assert.ok(s.blocks>=3&&s.blocks<=6);densities.add(s.upperLimit);
   if(i%4===3)assert.equal(new Set(e.sequenceLog.slice(i-3,i+1).map(s=>s.blocks)).size,4);
  }
  for(const event of e.events){
   const step=e.sequenceLog.findLast(s=>s.at<=event.at+1e-7),n=event.notes[0];
   if(n.kind==='bass')inversions.add(pc(pitch(e,n)-e.chordSequence[step.step].tones[0]));
   if(n.kind==='bell'&&event.formSection<4){
    const color=n.fmEnvelope.map(p=>p.level);
    if(colors.has(step.iteration))assert.deepEqual(color,colors.get(step.iteration));else colors.set(step.iteration,color);
   }
  }
  assert.deepEqual([...densities].sort(),[2,3,4]);assert.ok(inversions.has(0)&&inversions.has(7));
  assert.notDeepEqual(colors.get(0),colors.get(1));
  for(const event of e.events.filter(e=>e.notes[0].kind==='bell'&&e.formSection===6))
   assert.deepEqual(event.notes[0].fmEnvelope.map(p=>p.level),colors.get(0));
 }
});

test('all root settings support sparse chords, bounded studies, low bells and the four-repeat limit',()=>{
 for(const seed of seeds)for(let tone=110;tone<=200;tone++){
  const e=make(seed,'short',4,tone,false),score=run(e);assert.equal(score.version,47);
  let last,repeats=0;
  for(const event of score.events.filter(x=>x.notes[0].kind==='bell')){
   const n=event.notes[0];assert.ok(n.freq>=220&&n.freq<=415.3);assert.equal(n.envelope.attack,.005);
   assert.equal(n.production.strikeColor,undefined);repeats=n.freq===last?.notes[0].freq?repeats+1:1;assert.ok(repeats<=4);
   if(last)assert.ok(last.time+last.notes[0].duration<=event.time+1e-7);last=event;
  }
  const end=Math.max(...score.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
  assert.ok(end+2>=120&&end+core.TAIL<=180);
 }
 for(const seed of seeds)for(const count of [1,2,8])for(const tone of [110,140,200]){
  const e=make(seed,'long',count,tone),score=run(e);
  const end=Math.max(...score.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
  assert.ok(end+2>=600&&end+core.TAIL<=900);assert.equal(e.recalled.size,3);
  let last,repeats=0;
  for(const event of e.events){
   const kind=event.notes[0].kind;if(kind.startsWith('kit-'))continue;
   if(kind==='bell'){const freq=event.notes[0].freq;repeats=freq===last?repeats+1:1;assert.ok(repeats<=4);last=freq;}
   const g=e.beatGrids.findLast(g=>g.at<=event.at+1e-6),divisions=['bell','organ','bass'].includes(kind)?2:4;
   const steps=(event.at-g.at)*g.bpm/60*divisions;assert.ok(Math.abs(steps-Math.round(steps))<1e-6);
  }
 }
});

test('ordinary climate recipes reproduce live scores with or without the drummer',()=>{
 for(const seed of seeds)for(const length of ['short','long'])for(const drummer of [false,true]){
  const e=make(seed,length,4,121,drummer);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);
  assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
  if(!drummer)assert.ok(e.events.every(x=>x.spectralMotion.target===0));
 }
});

test('density and memory hooks preserve historical warm, foreground and muted-kick performances',()=>{
 const scope={module:{exports:{}}};
 vm.runInNewContext(execFileSync('git',['show','8cb35784c6b98b1e8548d76394a991e81384d89b:modular-core.js'],{encoding:'utf8'}),scope);
 for(const name of ['WarmStudyEnsemble','ForegroundStudyEnsemble','MutedKickStudyEnsemble'])for(const length of ['short','long']){
  const old=make(42,length,4,121,true,scope.module.exports[name]),current=make(42,length,4,121,true,core[name]);
  assert.equal(JSON.stringify(run(current)),JSON.stringify(run(old)));
 }
});

test('climate planning stays deterministic across polling rates and membership changes',()=>{
 const a=make(3),b=make(3);assert.deepEqual(run(a,.1),run(b,.2));
 const e=make(0);for(let i=0;i<300;i++)e.plan(i/5);
 e.leave('w1',60);e.join('new',{seed:999,length:'long',now:60});
 for(let i=300;i<4600;i++)e.plan(i/5);
 core.validateScore(e.snapshot(920));assert.equal(e.members.size,0);
 assert.ok(e.events.some(x=>x.performer==='new'));
});
