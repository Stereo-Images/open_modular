const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');const {execFileSync}=require('node:child_process');const core=require('../modular-core');
function make(Class=core.LeadOrganEnsemble,seed=42,count=4,tone=121,length='short'){const e=new Class({seed,tone,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});return e;}
function run(e,seconds=130,step=.2){for(let i=0;i*step<seconds;i++)e.plan(i*step);return e;}
test('one lead bell replaces the top voice while independent organ notes preserve harmony, timing and pan',()=>{
 for(const tone of [110,121,165,200])for(const count of [1,2,4,8])for(const seed of [0,42,500]){
  const a=run(make(core.LeadOrganEnsemble,seed,count,tone)),b=run(make(core.BlockEnsemble,seed,count,tone));core.validateScore(a.snapshot(130));
  assert.equal(a.events.length,b.events.length);const blocks=new Map();
  a.events.forEach((e,i)=>{const old=b.events[i];assert.equal(e.at,old.at);assert.equal(e.harmony,old.harmony);assert.equal(e.notes.length,1);const n=e.notes[0],o=old.notes[0];assert.equal(n.freq,o.freq);assert.equal(n.production.panStart,o.production.panStart);assert.equal(n.production.panEnd,o.production.panEnd);if(!blocks.has(e.block))blocks.set(e.block,[]);blocks.get(e.block).push(e);
   if(n.kind==='organ'){assert.equal(n.production.organProfile,o.production.bellProfile);assert.equal(n.duration,o.duration+.45);assert.equal(n.envelope.attack+n.envelope.hold,o.duration);assert.ok(n.volume<=.0125);assert.equal(n.fmEnvelope,undefined);}
  });
  for(const block of blocks.values()){const bells=block.filter(e=>e.notes[0].kind==='bell');assert.equal(bells.length,1);assert.equal(bells[0].notes[0].freq,Math.max(...block.map(e=>e.notes[0].freq)));assert.equal(bells[0].notes[0].envelope.shape,'chord-strike');assert.ok(block.filter(e=>e.notes[0].kind==='organ').length<=3);}
 }
});
test('lead and organ live planning, polling and complete exports reproduce exactly',()=>{
 const e=make(),recipe=e.exportRecipe();run(e);assert.deepEqual(e.events,run(make(),130,.1).events);let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(x){result=x}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);assert.equal(JSON.stringify(result.score),JSON.stringify(core.validateScore(e.snapshot(130))));assert.equal(result.score.version,22);
 const bad=structuredClone(result.score);const n=bad.events.find(e=>e.notes[0].kind==='organ').notes[0];n.production.organProfile=99;assert.throws(()=>core.validateScore(bad));
});
test('restored format-18 composition remains byte-for-byte reproducible',()=>{
 const scope={module:{exports:{}}};vm.runInNewContext(execFileSync('git',['show','04583d1192b209b8ac06726226078af4510bdc29:modular-core.js'],{encoding:'utf8'}),scope);const old=run(make(scope.module.exports.BlockEnsemble)),now=run(make(core.BlockEnsemble));assert.equal(JSON.stringify(old.snapshot(130)),JSON.stringify(now.snapshot(130)));
});
