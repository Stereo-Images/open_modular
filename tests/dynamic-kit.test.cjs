const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process');
const core=require('../modular-core');
function make(C=core.DynamicKitEnsemble,seed=42,tone=121,length='long',limit=600,players=4){
  const e=new C({seed,tone,now:0,durationLimit:limit});
  for(let i=0;i<players;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
  return e;
}
function run(e,step=.2,end=660){for(let i=0;i*step<end;i++)e.plan(i*step);return core.validateScore(e.snapshot(end));}
const pitched=s=>s.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind)).map(({id,...e})=>e);

test('harmony changes kit activity without moving pitched notes or the window clock',()=>{
  let halves=0,quarters=0,triplets=0;
  for(const tone of[110,121,200])for(const seed of[0,1,2,42]){
    const e=make(undefined,seed,tone),score=run(e);
    assert.deepEqual(pitched(score),pitched(run(make(core.GrooveKitEnsemble,seed,tone))));
    for(const w of e.drumWindows){
      assert.ok(w.bpm>=w.tempoRange[0]&&w.bpm<=w.tempoRange[1]);
      assert.ok(w.end-w.start>=45&&w.end<=e.origin+580+1e-8);
      const hits=e.events.filter(e=>['kick','hat'].includes(e.notes[0].kind)&&e.at>=w.start&&e.at<w.end);
      assert.ok(hits.every(e=>e.notes[0].bpm===w.bpm));
      for(const hit of hits.filter(e=>e.notes[0].kind==='kick')){
        const beat=(hit.at-w.start)*w.bpm/60;
        assert.ok(Math.abs(beat-Math.round(beat))<1e-7);
        assert.ok(hit.notes[0].velocity>=.38&&hit.notes[0].velocity<=.8);
        assert.equal(hit.notes[0].cutoff,360);
      }
      for(const bar of w.barPlans){
        const previous=e.events.filter(e=>['bell','bass'].includes(e.notes[0].kind)&&e.at<=bar.at+1e-8).at(-1);
        assert.equal(bar.harmony,previous.harmony);
        if(bar.halfTime){halves++;assert.equal(bar.color,'settled');}else quarters++;
        triplets+=Number(bar.triplet);
      }
      if(w.index)assert.ok(Math.abs(w.bpm-e.drumWindows[w.index-1].bpm)>=4);
    }
    assert.deepEqual(score,run(make(undefined,seed,tone)));
  }
  assert.ok(halves>20&&quarters>20&&triplets>20);
});

test('entry harmony and register choose a seeded tempo band once per window',()=>{
  const cases=[
    {harmony:'Imaj9',frequency:280,brightness:.5,bassFrequency:60,range:[78,84]},
    {harmony:'IVmaj9',frequency:370,brightness:.65,bassFrequency:60,range:[84,92]},
    {harmony:'V9sus4',frequency:370,brightness:.65,bassFrequency:60,range:[96,104]},
    {harmony:'vi9',frequency:280,brightness:.5,bassFrequency:60,range:[88,98]},
    {harmony:'bVII',frequency:370,brightness:.65,bassFrequency:60,range:[96,104]}
  ];
  for(const state of cases){
    const tempos=new Set();
    for(let seed=0;seed<20;seed++){
      const e=make(undefined,seed);e.harmonicCues=[{at:100,...state}];
      e.startDrumWindow({at:100,seed:81,id:1,notes:[{kind:'bass'}]},600,false);
      const w=e.drumWindow;tempos.add(w.bpm);assert.deepEqual(w.tempoRange,state.range);
      assert.ok(w.bpm>=state.range[0]&&w.bpm<=state.range[1]);
      e.harmonicCues.push({at:102,harmony:'V9sus4',frequency:400,brightness:.65});
      const initial=w.bpm;for(let i=0;i<8;i++)e.planDrumBar(w,'w0');
      assert.equal(w.bpm,initial);assert.ok(e.kitPending.every(h=>h.notes[0].bpm===initial));
    }
    assert.ok(tempos.size>=4);
  }
});

test('settled bars leave space while suspended bars add exact triplets and open-hat chokes',()=>{
  function bars(harmony){
    const e=make(),w={index:0,start:10,bpm:96,bar:0,barPlans:[],profile:{name:'opening',accentGain:2.5,kickGain:1}};
    e.harmonicCues=[{at:0,harmony,frequency:370,brightness:.65}];
    for(let i=0;i<120;i++)e.planDrumBar(w,'w0');
    return {e,w,hats:e.kitPending.filter(e=>e.notes[0].kind==='hat'),kicks:e.kitPending.filter(e=>e.notes[0].kind==='kick')};
  }
  const calm=bars('Imaj9'),active=bars('V9sus4');
  assert.ok(active.hats.length>calm.hats.length*1.4);
  assert.equal(active.kicks.length,480);assert.ok(calm.kicks.length<380);
  assert.ok(active.hats.filter(e=>e.notes[0].open).length>calm.hats.filter(e=>e.notes[0].open).length);
  assert.ok(new Set(active.kicks.map(e=>e.notes[0].velocity.toFixed(4))).size>100);
  for(const bar of active.w.barPlans.filter(b=>b.triplet)){
    const positions=[2.5,2.5+1/3,2.5+2/3].map(step=>bar.at+step*60/active.w.bpm);
    assert.ok(positions.every(at=>active.hats.some(e=>Math.abs(e.at-at)<1e-8)));
  }
  for(const hit of active.hats.filter(e=>e.notes[0].open)){
    assert.ok(active.hats.some(e=>!e.notes[0].open&&Math.abs(e.at-hit.at-.25*60/active.w.bpm)<1e-8));
  }
});

test('the gathering window cuts on an exposed bell and the later accents have more weight',()=>{
  const e=make();run(e);const [first,cut,lift]=e.drumWindows;
  assert.equal(cut.exit,'bell');assert.ok(cut.barPlans.some(b=>b.gather));
  const end=e.events.filter(e=>Math.abs(e.at-cut.end)<1e-8);
  assert.equal(end.filter(e=>e.notes[0].kind==='kit-stop').length,1);
  assert.equal(end.filter(e=>e.notes[0].kind==='bell').length,1);
  assert.ok(end.find(e=>e.notes[0].kind==='bell').notes[0].production.brightness>=.5);
  assert.equal(end.filter(e=>e.notes[0].kind==='bass').length,0);
  assert.ok(end.filter(e=>e.notes[0].kind==='organ').length<=1);
  assert.equal(e.events.filter(e=>['kick','hat'].includes(e.notes[0].kind)&&e.at>=cut.end&&e.at<lift.start).length,0);
  assert.equal(lift.profile.accentGain,3.5);assert.equal(first.profile.accentGain,2.5);
  assert.ok(e.events.some(e=>e.at>=lift.start&&e.at<lift.end&&e.notes[0].accentGain===3.5));
});

test('dynamic recipes, polling and full exports agree for Short, Long and Infinite',()=>{
  for(const length of['short','long','infinite']){
    const e=make(undefined,42,121,length,1770),recipe=e.exportRecipe(),score=run(e,.2,1800);
    assert.equal(score.version,33);assert.equal(recipe.planner,'dynamic-808-kit');
    assert.deepEqual(score,run(make(undefined,42,121,length,1770),.1,1800));
    let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
    vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
    scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);
    assert.equal(JSON.stringify(score),JSON.stringify(result.score));
  }
});

test('solo and stalled players keep future-only drums, and format-32 scores remain unchanged',()=>{
  const solo=make(undefined,42,121,'long',600,1);run(solo);
  assert.ok(solo.drumWindows.length);assert.ok(solo.drumWindows.every(w=>w.cueKind==='bell'));
  const e=make();for(let t=0;t<700;t++)e.plan(t/5);
  for(const now of[400,400.2,400.4,401,401.2,401.4,402])
    assert.ok(e.plan(now).events.filter(e=>['kick','hat'].includes(e.notes[0].kind)).every(e=>e.at>=now+.01));
  const scope={module:{exports:{}},structuredClone};
  vm.runInNewContext(cp.execFileSync('git',['show','dc3550cc76beac8968f7e8cf97efe283225ef63c:modular-core.js'],{encoding:'utf8'}),scope);
  assert.equal(JSON.stringify(run(make(core.GrooveKitEnsemble))),JSON.stringify(run(make(scope.module.exports.GrooveKitEnsemble))));
});
