const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const core=require('../modular-core');
function make(seed=42,count=4,length='short',Class=core.StaggeredEnsemble){const e=new Class({seed,tone:121,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});return e;}
function run(e,end=300,step=.2){for(let i=0;i*step<end;i++)e.plan(i*step);return e;}
test('staggering preserves boundaries, clear attacks, identity and pan with a roughly 70 percent eligible balance',()=>{
 let eligible=0,staggered=0;const modes=new Set();
 for(let seed=0;seed<40;seed++){
  const e=run(make(seed,4,'infinite')),baseline=run(make(seed,4,'infinite',core.PhraseEnsemble));core.validateScore(e.snapshot(300));
  const original=new Map(baseline.events.map(x=>[x.id,x]));
  for(const b of baseline.events.filter(x=>x.notes[0].kind==='bell')){
   if(baseline.events.find(x=>x.block===b.block) !== b)continue;
   const bells=baseline.events.filter(x=>x.block===b.block&&x.notes[0].kind==='bell');
   if(b.block&&b.motion==='chord'&&bells.length>=2&&b.blockDuration>=3&&!['prepare','borrowed','resolution'].includes(b.role))eligible++;
  }
  const blocks=new Map();
  for(const event of e.events){const old=original.get(event.id);assert.ok(old);assert.equal(event.harmony,old.harmony);assert.equal(event.role,old.role);if(!blocks.has(event.block))blocks.set(event.block,[]);blocks.get(event.block).push(event);
   for(let i=0;i<event.notes.length;i++){const n=event.notes[i],o=old.notes[i];assert.equal(n.freq,o.freq);assert.equal(n.production.panStart,o.production.panStart);assert.equal(n.production.bellProfile,o.production.bellProfile);assert.ok(Math.abs(event.at+n.duration-old.at-o.duration)<1e-9);
    if(n.kind==='bell'){const points=core.bellGainPoints(n,n.volume);for(let j=1;j<points.length;j++)assert.ok(points[j].time>points[j-1].time);assert.equal(points.at(-1).value,0);if(n.envelope.shape==='chord-strike'){assert.equal(n.envelope.attack,.0015);assert.equal(n.fmEnvelope[1].time,.028);}}
   }
  }
  for(const block of blocks.values()){const b=block[0],spread=block.at(-1).at-b.at;if(b.entrance){staggered++;modes.add(b.entrance);assert.ok(spread>=.5-1e-9&&spread<=2+1e-9);}else assert.equal(spread,0);if(b.blockDuration<=2)assert.equal(spread,0);}
 }
 assert.ok(staggered/eligible>.62&&staggered/eligible<.78,`${staggered}/${eligible}`);assert.equal(modes.size,3);
});
test('replay and full export use identical staggered events independent of polling',()=>{
 const a=make(),recipe=a.exportRecipe();run(a);const b=run(make(),300,.1);assert.deepEqual(a.events,b.events);
 let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(x){result=x}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);
 const score=core.validateScore(a.snapshot(300));assert.equal(score.version,20);assert.equal(JSON.stringify(score),JSON.stringify(result.score));assert.deepEqual(core.validateScore(JSON.parse(JSON.stringify(score))),score);
});
test('historical phrase performances remain identical',()=>{
 const scope={module:{exports:{}}};vm.runInNewContext(execFileSync('git',['show','12626475ba62d26297d5127c097c16ee44c6acba:modular-core.js'],{encoding:'utf8'}),scope);
 const old=run(make(42,4,'short',scope.module.exports.PhraseEnsemble)),current=run(make(42,4,'short',core.PhraseEnsemble));assert.equal(JSON.stringify(old.snapshot(300)),JSON.stringify(current.snapshot(300)));
});
