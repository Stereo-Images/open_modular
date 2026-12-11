const {test}=require('node:test'),assert=require('node:assert/strict'),core=require('../modular-core'),fs=require('node:fs'),vm=require('node:vm');
function make(Planner,seed=42,length='long',count=4,tone=121,drummer=true){
 const e=new Planner({seed,tone,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
 if(drummer)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;
}
function run(e){for(let i=0;i<4600;i++)e.plan(i/5);return core.validateScore(e.snapshot(920));}
test('beat-aligned studies retain warm instruments, chord memory, low bells and bounded duration',()=>{
 for(const seed of [0,11,42])for(const length of ['short','long'])for(const count of [1,4,8])for(const tone of [110,121,200]){
  const e=make(core.ForegroundStudyEnsemble,seed,length,count,tone),s=run(e);assert.equal(s.version,45);
  assert.deepEqual(e.chordSequence,make(core.WarmStudyEnsemble,seed,length,count,tone).chordSequence);
  const end=Math.max(...s.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
  assert.ok(end+2>=(length==='short'?120:600));assert.ok(end+core.TAIL<=(length==='short'?180:900));
  let previous=null,repeats=0;
  for(const event of s.events){const n=event.notes[0];
   if(n.kind==='bell'){
    assert.ok(n.freq>=220&&n.freq<=415.3);assert.equal(n.envelope.attack,.005);assert.equal(n.production.strikeColor,undefined);
    repeats=n.freq===previous?.notes[0].freq?repeats+1:1;assert.ok(repeats<=4);
    if(previous)assert.ok(previous.time+previous.notes[0].duration<=event.time+1e-6);previous=event;
   }
   if(n.kind==='organ'){assert.equal(n.envelope.decay,.45);assert.ok(n.envelope.attack>=.18&&n.envelope.attack<=.4);}
  }
  assert.deepEqual(e.formLog.map(x=>x.index),length==='short'?[0,1,2,6]:[0,1,2,3,4,5,6]);
  for(let i=4;i<e.sequenceLog.length;i++)assert.equal(e.sequenceLog[i].harmony,e.sequenceLog[i%4].harmony);
  if(length==='long')assert.ok(e.recalled.size>=3);
 }
});

test('every note attack shares the drum grid, including delayed bass and tempo changes',()=>{
 for(const seed of [0,7,11,42])for(const length of ['short','long']){
  const e=make(core.ForegroundStudyEnsemble,seed,length);run(e);
  for(const event of e.events){const kind=event.notes[0].kind;if(kind.startsWith('kit-'))continue;
   const g=e.beatGrids.findLast(g=>g.at<=event.at+1e-6),divisions=['bell','organ','bass'].includes(kind)?2:4;
   const steps=(event.at-g.at)*g.bpm/60*divisions;
   assert.ok(Math.abs(steps-Math.round(steps))<1e-6,`${kind} at ${event.at} is off the ${g.bpm} BPM grid`);
  }
  for(const w of e.drumWindows)for(const event of e.events.filter(e=>e.at>=w.start&&e.at<Math.min(w.end,w.nominalEnd))){
   if(!['bell','organ','bass'].includes(event.notes[0].kind))continue;
   const halfBeats=(event.at-w.start)*w.bpm/30;assert.ok(Math.abs(halfBeats-Math.round(halfBeats))<1e-6);
  }
 }
});

test('active windows have a quarter-note kick floor and bounded syncopated hat phrases',()=>{
 let offbeats=0,flurries=0,openHats=0;
 for(const seed of [0,7,11,42]){
  const e=make(core.ForegroundStudyEnsemble,seed);run(e);
  for(const w of e.drumWindows){
   const beat=60/w.bpm,kicks=e.events.filter(e=>e.notes[0].kind==='kick'&&e.at>=w.start&&e.at<Math.min(w.end,w.kickEnd));
   const expected=[];for(let at=w.start;at<Math.min(w.end,w.kickEnd)-1e-8;at+=beat)expected.push(at);
   assert.equal(kicks.length,expected.length);kicks.forEach((hit,i)=>assert.ok(Math.abs(hit.at-expected[i])<1e-7));
   for(const bar of w.barPlans){
    const hats=e.events.filter(e=>e.notes[0].kind==='hat'&&e.at>=bar.at&&e.at<Math.min(w.end,bar.at+4*beat));
    assert.ok(hats.length<=6);assert.equal(bar.triplet,false);
    for(let i=0;i<hats.length;i++){
     const step=(hats[i].at-bar.at)/beat; if(Math.abs(step-Math.round(step))>.1)offbeats++;
     if(i&&hats[i].at-hats[i-1].at<beat*.35)flurries++;
     if(hats[i].notes[0].open)openHats++;
    }
   }
  }
 }
 assert.ok(offbeats>100);assert.ok(flurries>30);assert.ok(openHats>10);
});

test('ordinary foreground worker export equals live planning and the drummer remains optional',()=>{
 for(const length of ['short','long'])for(const drummer of [false,true]){
  const e=make(core.ForegroundStudyEnsemble,42,length,4,121,drummer);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
  if(!drummer){assert.equal(e.drumWindows.length,0);assert.ok(e.events.every(x=>x.spectralMotion.target===0));}
 }
});

test('only format 45 admits the expanded kit density and still rejects malformed motion and unbounded scores',()=>{
 const note={kind:'hat',duration:.05,velocity:.3,open:false,choke:.012,pan:.2,cutoff:11000,bpm:120};
 const score={format:'open-modular',version:45,seed:42,tone:121,events:Array.from({length:480},(_,i)=>({time:i*.1,seed:i,performer:'d',notes:[note],spectralMotion:{seed:42,clock:i*.1,level:0,target:1}}))};
 assert.equal(core.validateScore(score).events.length,480);
 assert.throws(()=>core.validateScore({...score,version:44}));
 assert.throws(()=>core.validateScore({...score,events:[...score.events,{...score.events[0],time:48}]}));
 for(const motion of [undefined,{seed:41,clock:0,level:0,target:1},{seed:42,clock:0,level:1.1,target:1},{seed:42,clock:0,level:0,target:2}])
  assert.throws(()=>core.validateScore({...score,events:[{...score.events[0],spectralMotion:motion}]}));
});

test('ride phrases alternate with foreground hats and saved formats cannot acquire a ride',()=>{
 for(const length of ['short','long']){
  const e=make(core.ForegroundStudyEnsemble,42,length),s=run(e),rides=s.events.filter(e=>e.notes[0].kind==='ride');
  assert.ok(rides.length>20);assert.ok(e.events.filter(x=>x.notes[0].kind==='hat').length>rides.length/2);
  for(const w of e.drumWindows)for(const bar of w.barPlans){
   const hits=e.events.filter(e=>e.at<w.end&&Math.floor((e.at-w.start)*w.bpm/240+1e-8)===bar.bar);
   const rides=hits.filter(e=>e.notes[0].kind==='ride');if(!rides.length)continue;
   assert.ok(bar.ride);assert.ok(rides.length<=6);assert.ok(hits.filter(e=>e.notes[0].kind==='hat').length<=2);
  }
  const rideOnly={...s,events:[{...rides[0],time:0}]};assert.throws(()=>core.validateScore({...rideOnly,version:44}));
  assert.throws(()=>core.validateScore({...rideOnly,events:[{...rideOnly.events[0],notes:[{...rides[0].notes[0],duration:8}]}]}));
 }
});

test('shared beat scheduling is independent of normal polling and resumes without an attack burst',()=>{
 const a=make(core.ForegroundStudyEnsemble),b=make(core.ForegroundStudyEnsemble);
 for(let i=0;i<9200;i++)a.plan(i/10);
 for(let i=0;i<4600;i++)b.plan(i/5);
 assert.deepEqual(core.validateScore(a.snapshot(920)),core.validateScore(b.snapshot(920)));
 const stalled=make(core.ForegroundStudyEnsemble);stalled.plan(1.2);
 const resumed=stalled.plan(100);assert.ok(resumed.events.every(e=>e.at>100));
 assert.ok(resumed.events.filter(e=>e.notes[0].kind==='bell').length<=1);
});
