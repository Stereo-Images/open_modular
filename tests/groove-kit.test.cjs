const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process');
const core=require('../modular-core');
function make(C=core.GrooveKitEnsemble,seed=42,length='long',limit=600){
  const e=new C({seed,tone:121,now:0,durationLimit:limit});
  for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
  return e;
}
function run(e,step=.2,end=640){for(let i=0;i*step<=end;i++)e.plan(i*step);return core.validateScore(e.snapshot(end));}
const musical=s=>s.events.filter(e=>e.notes[0].kind!=='hat').map(({id,...event})=>{
  if(event.notes[0].kind==='kick')return {...event,notes:event.notes.map(({cutoff,...note})=>note)};
  return event;
});

test('groove preserves kick timing, pitched music, tempo and windows while hats acquire restrained swing',()=>{
  let swung=0;
  for(const seed of[0,1,2,3,42,100]){
    const e=make(undefined,seed),s=run(e),previous=run(make(core.ResponsiveKitEnsemble,seed));
    assert.deepEqual(musical(s),musical(previous));
    assert.ok(e.hatSwing>=.56&&e.hatSwing<=.59);
    const before=new Map(previous.events.filter(e=>e.notes[0].kind==='hat').map(e=>[e.seed,e]));
    const hats=s.events.filter(e=>e.notes[0].kind==='hat');
    assert.ok(hats.length<=before.size);
    for(const hit of hats){
      const old=before.get(hit.seed);assert.ok(old);assert.deepEqual(hit.notes,old.notes);
      const offset=hit.time-old.time;assert.ok(offset>=-.00400001&&offset<.04);
      if(offset>.015)swung++;
    }
    for(let i=1;i<hats.length;i++)assert.ok(hats[i].time-hats[i-1].time>1e-8);
    for(const w of e.drumWindows){
      const kicks=e.events.filter(e=>e.notes[0].kind==='kick'&&e.at>=w.start&&e.at<w.end);
      assert.equal(kicks[0].at,w.start);
      assert.ok(kicks.every(e=>e.notes[0].cutoff===360));
      for(let i=1;i<kicks.length;i++)assert.ok(Math.abs(kicks[i].at-kicks[i-1].at-60/w.bpm)<1e-7);
    }
    assert.deepEqual(s,run(make(undefined,seed)));
  }
  assert.ok(swung>10);
});

test('groove recipes reproduce all lengths and are independent of polling rate',()=>{
  for(const length of['short','long','infinite']){
    const e=make(undefined,42,length,1770),recipe=e.exportRecipe(),score=run(e,.2,1800);
    assert.equal(score.version,32);assert.equal(recipe.planner,'groove-808-kit');
    assert.deepEqual(score,run(make(undefined,42,length,1770),.1,1800));
    let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
    vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
    scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);
    assert.equal(JSON.stringify(score),JSON.stringify(result.score));
  }
});

test('format-31 saved recipes retain their earlier timing exactly',()=>{
  const scope={module:{exports:{}},structuredClone};
  vm.runInNewContext(cp.execFileSync('git',['show','05cab511081cb500689eaa42e7ff02d0a8eccafb:modular-core.js'],{encoding:'utf8'}),scope);
  assert.equal(JSON.stringify(run(make(core.ResponsiveKitEnsemble))),JSON.stringify(run(make(scope.module.exports.ResponsiveKitEnsemble))));
});
