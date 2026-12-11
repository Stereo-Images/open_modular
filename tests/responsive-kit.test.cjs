const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process');
const core=require('../modular-core');
function make(C=core.ResponsiveKitEnsemble,seed=42,tone=121,length='long',limit=600,players=4){
  const e=new C({seed,tone,now:0,durationLimit:limit});
  for(let i=0;i<players;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
  return e;
}
function run(e,step=.2,end=640){for(let i=0;i*step<=end;i++)e.plan(i*step);return core.validateScore(e.snapshot(end));}

test('responsive kit preserves all approved pitched events and starts on actual bass arrivals',()=>{
  for(const tone of[110,121,200])for(const seed of[1,2,3,42,100]){
    const e=make(undefined,seed,tone),score=run(e),old=run(make(core.TR808KitEnsemble,seed,tone));
    // Validation renumbers event IDs; compare the musical data after kit density changes.
    const pitched=s=>s.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind)).map(({id,...event})=>event);
    assert.deepEqual(pitched(score),pitched(old));
    assert.ok(e.drumWindows.length>=3);
    for(const w of e.drumWindows){
      const cue=e.events.find(e=>e.id===w.cueId);
      assert.equal(cue.notes[0].kind,'bass');assert.equal(cue.at,w.start);
      const hits=e.events.filter(e=>e.notes[0].kind==='kick'&&e.at>=w.start&&e.at<w.end);
      assert.equal(hits[0].at,w.start);
      assert.ok(hits.every(e=>e.notes[0].bpm===w.bpm));
      for(let i=1;i<hits.length;i++)assert.ok(Math.abs(hits[i].at-hits[i-1].at-60/w.bpm)<1e-7);
      assert.ok(w.bpm>=78&&w.bpm<=104);assert.ok(w.end-w.start>=45);
      assert.ok(w.end<=e.origin+580+1e-8);
    }
    for(let i=1;i<e.drumWindows.length;i++)assert.ok(e.drumWindows[i].start-e.drumWindows[i-1].end>=80);
    assert.deepEqual(score,run(make(undefined,seed,tone)));
  }
});

test('a later window changes tempo and accents; the sparse exit meets a bass-free bright bell',()=>{
  const e=make();run(e);
  const [first,spare,lift]=e.drumWindows;
  assert.ok(spare.profile.sparse>first.profile.sparse);
  assert.equal(lift.profile.accentGain/first.profile.accentGain,1.2);
  assert.ok(Math.abs(lift.bpm-first.bpm)>=6&&Math.abs(lift.bpm-first.bpm)<=9);
  assert.equal(spare.exit,'bell');
  const end=e.events.filter(e=>e.at===spare.end);
  assert.equal(end.filter(e=>e.notes[0].kind==='kit-stop').length,1);
  assert.equal(end.filter(e=>e.notes[0].kind==='bell').length,1);
  assert.ok(end.find(e=>e.notes[0].kind==='bell').notes[0].production.brightness>=.5);
  assert.equal(end.filter(e=>e.notes[0].kind==='bass').length,0);
  assert.ok(end.filter(e=>e.notes[0].kind==='organ').length<=1);
  assert.equal(e.events.filter(e=>['kick','hat'].includes(e.notes[0].kind)&&e.at>=spare.end&&e.at<lift.start).length,0);
  const hats=w=>e.events.filter(e=>e.notes[0].kind==='hat'&&e.at>=w.start&&e.at<w.end);
  assert.ok(hats(lift).length/(lift.end-lift.start)>hats(spare).length/(spare.end-spare.start));
  for(const w of e.drumWindows)for(const {notes:[n]} of hats(w)){
    assert.equal(n.bpm,w.bpm);
    if(n.accentGain===1)assert.ok(n.velocity>=.18&&n.velocity<=.28);
  }
});

test('responsive Short, Long and Infinite recipes are poll-independent and match exports',()=>{
  for(const length of['short','long','infinite']){
    const e=make(undefined,42,121,length,1770),recipe=e.exportRecipe(),score=run(e,.2,1800);
    assert.equal(score.version,31);assert.equal(recipe.planner,'responsive-808-kit');
    assert.deepEqual(score,run(make(undefined,42,121,length,1770),.1,1800));
    let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
    vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
    scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);
    assert.equal(JSON.stringify(score),JSON.stringify(result.score));
  }
});

test('solo entries follow bells, and a stalled clock never releases missed drum hits',()=>{
  const solo=make(undefined,42,121,'long',600,1);run(solo);
  assert.ok(solo.drumWindows.length);
  assert.ok(solo.drumWindows.every(w=>w.cueKind==='bell'));
  const e=make();for(let t=0;t<700;t++)e.plan(t/5);
  for(const now of[400,400.2,400.4,401,401.2,401.4,402]){
    const result=e.plan(now);
    assert.ok(result.events.filter(e=>['kick','hat'].includes(e.notes[0].kind)).every(e=>e.at>=now+.01));
  }
});

test('format-30 recipes preserve their former fixed windows exactly',()=>{
  const scope={module:{exports:{}},structuredClone};
  vm.runInNewContext(cp.execFileSync('git',['show','a77215c27771dbe782184de333b7d2ea45085051:modular-core.js'],{encoding:'utf8'}),scope);
  assert.equal(JSON.stringify(run(make(core.TR808KitEnsemble))),JSON.stringify(run(make(scope.module.exports.TR808KitEnsemble))));
});
