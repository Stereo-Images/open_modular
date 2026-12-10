const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const core=require('../modular-core');
function make(seed=1,count=4,length='infinite',tone=121){
  const e=new core.GranularLeadOrganEnsemble({seed,tone,now:0});
  for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
  return e;
}
function run(e,seconds=900,step=.2){for(let i=0;i*step<seconds;i++)e.plan(i*step);return e;}
function generate(recipe){
  let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(x){result=x;}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);return JSON.parse(JSON.stringify(result.score));
}
test('granular returns recall the five actual preceding bells and leave most thin passages sparse',()=>{
  let clouds=0,bare=0,emptyShort=0,filledShort=0;
  for(let seed=0;seed<24;seed++){
    const e=run(make(seed));core.validateScore(e.snapshot(900));
    const previous=[];let lastCloud=null,lastBell,repeat=0;
    for(const event of e.events){
      const n=event.notes[0];
      if(n.kind==='bell'){
        if(event.block%12===8)bare++;
        repeat=n.freq===lastBell?repeat+1:1;lastBell=n.freq;assert.ok(repeat<=4);
        previous.push({seed:event.seed,note:n});
      }
      if(n.kind==='granular'){
        clouds++;assert.deepEqual(n.sources,previous.slice(-5));
        if(lastCloud){assert.ok(event.at-lastCloud.at>=120);assert.ok(event.block-lastCloud.block>=36);}
        assert.ok(!e.events.some(other=>other!==event&&other.at>=event.at&&other.at<event.at+n.duration));
        lastCloud=event;
      }
    }
    const short=run(make(seed,4,'short'),130).events.some(e=>e.notes[0].kind==='granular');
    short?filledShort++:emptyShort++;
  }
  assert.ok(clouds>24&&bare>clouds*2,{clouds,bare});
  assert.ok(emptyShort>0&&filledShort>0,{emptyShort,filledShort});
});
test('the approved cloud uses bounded irregular, reversed, overlapping fragments with reproducible pitch motion',()=>{
  for(let seed=0;seed<128;seed++){
    const grains=core.granularPlan(seed);
    assert.deepEqual(grains,core.granularPlan(seed));
    assert.ok(grains.length>100&&grains.length<=480);
    assert.equal(new Set(grains.map(g=>g.sourceIndex)).size,5);
    assert.ok(grains.some(g=>g.reverse)&&grains.some(g=>!g.reverse));
    assert.ok(grains.some((g,i)=>i&&g.time<grains[i-1].time+grains[i-1].duration));
    assert.ok(new Set(grains.slice(1).map((g,i)=>(g.time-grains[i].time).toFixed(4))).size>30);
    for(const g of grains){
      assert.ok(g.time>=0&&g.time+g.duration<=core.GRANULAR_DURATION);
      assert.ok(g.rate>.48&&g.rate<4.1&&g.glide>=.94&&g.glide<=1.06);
      assert.ok(g.duration>=.028&&g.duration<.2&&g.level>0&&g.level<=.65);
      assert.ok(Math.abs(g.pan)<=.85&&Math.abs(g.panEnd)<=.95);
    }
  }
  const approved=core.granularPlan(42);
  assert.equal(approved.length,271);assert.equal(approved.filter(g=>g.reverse).length,67);
});
test('historical granular exports, captures and polling agree; saved sources survive without earlier score entries',()=>{
  for(const length of ['short','long','infinite']){
    const e=make(1,4,length),recipe=e.exportRecipe(),score=generate(recipe);
    assert.equal(score.version,24);assert.equal(recipe.planner,'granular-lead-organ');
    assert.deepEqual(generate(recipe),score);
    assert.deepEqual(core.validateScore(JSON.parse(JSON.stringify(score))),score);
    assert.ok(score.events.at(-1).ending);
    assert.ok(score.events.some(e=>e.notes[0].kind==='granular'));
    if(length==='infinite')for(let minute=0;minute<29;minute++)assert.ok(score.events.some(e=>e.time>=minute*60&&e.time<(minute+1)*60));
  }
  const a=run(make()),b=run(make(),900,.1);assert.deepEqual(a.events,b.events);
  const cloud=core.validateScore(a.snapshot(900)).events.find(e=>e.notes[0].kind==='granular');
  assert.equal(core.validateScore({format:'open-modular',version:24,seed:1,tone:121,events:[{...cloud,time:0}]}).events[0].notes[0].sources.length,5);
});
test('window changes, endings, and a stalled scheduler cannot overrun a granular passage',()=>{
  for(const count of [1,2,3,4,8])for(const tone of [110,121,200]){
    const e=run(make(1,count,'short',tone),130);core.validateScore(e.snapshot(130));
    assert.equal(e.members.size,0);
    for(const event of e.events.filter(e=>e.notes[0].kind==='granular'))assert.ok(event.at+event.notes[0].duration<92.5);
    if(count===1)assert.ok(!e.events.some(e=>e.notes[0].kind==='granular'));
  }
  const e=run(make(),40);e.leave('w3',40);e.join('new',{seed:71,length:'short',now:41});
  e.plan(100);for(let i=500;i<2200;i++)e.plan(i/5);
  core.validateScore(e.snapshot(440));
  assert.ok(e.events.filter(e=>e.at>=100).every(e=>e.at>=102.5));
});
test('malformed or excessive granular sources are rejected before audio allocation',()=>{
  const full=generate(make().exportRecipe()),cloud=full.events.find(e=>e.notes[0].kind==='granular');
  const base={...full,events:[{...cloud,time:0}]};
  for(const edit of [s=>s.version=23,s=>s.events[0].notes[0].duration=100,
    s=>s.events[0].notes[0].sources.push(s.events[0].notes[0].sources[0]),
    s=>s.events[0].notes[0].sources[0].note.kind='granular',
    s=>s.events[0].notes[0].sources[0].seed=-1,
    s=>s.events[0].notes[0].sources[0].note.volume=.5,
    s=>s.events[0].notes[0].sources[0].note.fmEnvelope[0].level=NaN,
    s=>s.events.push({...s.events[0],time:1}),
    s=>s.events=Array.from({length:31},(_,i)=>({...s.events[0],time:i*30}))]){
    const bad=structuredClone(base);edit(bad);assert.throws(()=>core.validateScore(bad),/supported/);
  }
});
test('format 23 and its historical planner remain exactly reproducible',()=>{
  const scope={module:{exports:{}}};
  vm.runInNewContext(execFileSync('git',['show','47feb6e29d9582b3995e5f0ce6bde38ac41b2430:modular-core.js'],{encoding:'utf8'}),scope);
  const historical=new scope.module.exports.ScaleLeadOrganEnsemble({seed:42,tone:121,now:0});
  const current=new core.ScaleLeadOrganEnsemble({seed:42,tone:121,now:0});
  for(const e of [historical,current])for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});
  run(historical,130);run(current,130);
  assert.equal(JSON.stringify(historical.snapshot(130)),JSON.stringify(current.snapshot(130)));
  assert.equal(JSON.stringify(generate(current.exportRecipe())),JSON.stringify(core.validateScore(historical.snapshot(130))));
});
