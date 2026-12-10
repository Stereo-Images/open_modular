const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process');
const core=require('../modular-core');
function make(C,seed=42,length='long',limit=600){
  const e=new C({seed,tone:121,now:0,durationLimit:limit});
  for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
  return e;
}
function run(e,step=.2,end=640){for(let i=0;i*step<=end;i++)e.plan(i*step);return core.validateScore(e.snapshot(end));}

test('808 kit retains the approved music, rhythm, seed tempo and only three drum voices',()=>{
  for(const seed of[1,2,3,42,100]){
    const ensemble=make(core.TR808KitEnsemble,seed),score=run(ensemble),old=run(make(core.SeedTempoKitEnsemble,seed));
    assert.equal(score.version,30);
    const pitched=s=>s.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind));
    assert.deepEqual(pitched(score),pitched(old));
    const rhythm=s=>s.events.filter(e=>!['bell','organ','bass'].includes(e.notes[0].kind)).map(e=>({time:e.time,seed:e.seed,performer:e.performer,...Object.fromEntries(['kind','velocity','open','bpm','accentGain','choke'].map(k=>[k,e.notes[0][k]]))}));
    assert.deepEqual(rhythm(score),rhythm(old));
    const voices=new Set();
    for(const {notes:[n]} of score.events){
      if(n.kind==='kick'){voices.add('kick');assert.equal(n.duration,.42);assert.equal(n.cutoff,180);}
      else if(n.kind==='hat'){voices.add(n.open?'open hat':'closed hat');assert.ok(n.cutoff>=10000);}
      else assert.ok(['bell','organ','bass','kit-stop'].includes(n.kind));
    }
    assert.deepEqual([...voices].sort(),['closed hat','kick','open hat']);
    assert.equal(ensemble.state().tempo,make(core.SeedTempoKitEnsemble,seed).state().tempo);
    assert.deepEqual(score,run(make(core.TR808KitEnsemble,seed)));
  }
});

test('808 Short, Long and Infinite recipes match live scores at different polling rates',()=>{
  for(const length of['short','long','infinite']){
    const e=make(core.TR808KitEnsemble,42,length,1770),recipe=e.exportRecipe(),score=run(e,.2,1800);
    assert.equal(recipe.planner,'808-kit');
    assert.deepEqual(score,run(make(core.TR808KitEnsemble,42,length,1770),.1,1800));
    let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
    vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
    scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);
    assert.equal(JSON.stringify(score),JSON.stringify(result.score));
  }
});

test('format-29 recipes remain identical to their published version',()=>{
  const scope={module:{exports:{}},structuredClone};
  vm.runInNewContext(cp.execFileSync('git',['show','7d930a998b91a9ecacdf52d7f3f5bdcd5a04ceb2:modular-core.js'],{encoding:'utf8'}),scope);
  assert.equal(JSON.stringify(run(make(core.SeedTempoKitEnsemble))),JSON.stringify(run(make(scope.module.exports.SeedTempoKitEnsemble))));
});
