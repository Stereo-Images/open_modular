const {test}=require('node:test'),assert=require('node:assert/strict'),core=require('../modular-core'),fs=require('node:fs'),vm=require('node:vm');
function make(seed=42,length='long',count=4,tone=121,drummer=true){const e=new core.WarmStudyEnsemble({seed,tone,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});if(drummer)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;}
function run(e){for(let i=0;i<4600;i++)e.plan(i/5);return core.validateScore(e.snapshot(920));}
test('warm studies bound full tails, retain low bells and four-repeat limit across roots and membership',()=>{
 for(const seed of [0,1,7,42])for(const length of ['short','long'])for(const count of [1,4,8])for(const tone of [110,121,200]){
 const e=make(seed,length,count,tone),s=run(e),end=Math.max(...s.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
 assert.equal(s.version,44);assert.ok(end+2>=(length==='short'?120:600));assert.ok(end+core.TAIL<=(length==='short'?180:900));
 let last,repeats=0;for(const event of s.events.filter(e=>e.notes[0].kind==='bell')){const n=event.notes[0];assert.ok(n.freq>=220&&n.freq<=415.3);repeats=n.freq===last?repeats+1:1;assert.ok(repeats<=4);last=n.freq;assert.equal(n.envelope.attack,.005);assert.equal(n.production.strikeColor,undefined);}
 assert.deepEqual(e.formLog.map(x=>x.index),length==='short'?[0,1,2,6]:[0,1,2,3,4,5,6]);
 }
});
test('Long repeats its chord sequence and assigns stable, different FM gestures to successive passes',()=>{
 const e=make();run(e);assert.ok(e.sequenceLog.length>=24);
 for(let i=4;i<e.sequenceLog.length;i++)assert.equal(e.sequenceLog[i].harmony,e.sequenceLog[i%4].harmony);
 const shapes=new Map();for(const event of e.events.filter(e=>e.notes[0].kind==='bell'&&e.formSection<4)){
 const step=e.sequenceLog.findLast(x=>x.at<=event.at),n=event.notes[0],shape=n.fmEnvelope.map(p=>[p.time/n.duration,p.level]);
 if(shapes.has(step.iteration))assert.deepEqual(shape.map(p=>p[1]),shapes.get(step.iteration).map(p=>p[1]));else shapes.set(step.iteration,shape);
 }
 assert.notDeepEqual(shapes.get(0),shapes.get(1));assert.ok(e.recalled.size>=3);
});
test('warm study exports match live, include sparse snare and keep drummer-linked room motion',()=>{
 for(const length of ['short','long']){const e=make(42,length),recipe=e.exportRecipe();let result;
 const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
 assert.ok(result.score.events.some(e=>e.notes[0].kind==='snare'));for(const w of e.drumWindows){assert.ok(w.bpm>=110&&w.bpm<=130);assert.equal(e.motionAt(w.start).target,1);assert.equal(e.motionAt(w.end+.01).target,0);assert.ok(w.barPlans.every(b=>!b.triplet));}
 }
 const e=make(42,'long',4,121,false);run(e);assert.equal(e.drumWindows.length,0);assert.ok(e.events.every(x=>x.spectralMotion.target===0));
});
