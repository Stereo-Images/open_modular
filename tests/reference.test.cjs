const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(Type=core.ReferenceEnsemble,seed=42,length='short',tone=121,limit=600){const e=new Type({seed,tone,now:0,durationLimit:limit});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});if(Type!==core.FasterKitEnsemble)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;}
function run(e,end=660){for(let i=0;i<end*5;i++)e.plan(i/5);return core.validateScore(e.snapshot(end));}
test('reference restores exact format-35 pitched notes and timbres',()=>{
 for(const length of ['short','long']){const old=run(make(core.FasterKitEnsemble,42,length)),now=run(make(core.ReferenceEnsemble,42,length));
 const pitched=s=>{const events=s.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind)),origin=events[0].time;return events.map(e=>({time:Math.round((e.time-origin)*1e8)/1e8,seed:e.seed,performer:e.performer,notes:e.notes}));};
 assert.deepEqual(pitched(now),pitched(old));assert.equal(now.version,41);
 }
});
test('reference retains low bell ceiling, four-repeat rule, organ support and 110–130 BPM windows',()=>{
 for(const tone of [110,121,200])for(let seed=0;seed<8;seed++){
  const e=make(core.ReferenceEnsemble,seed,'long',tone),s=run(e);let last,count=0;
  for(const event of s.events.filter(e=>e.notes[0].kind==='bell')){const n=event.notes[0];assert.ok(n.freq>=220&&n.freq<=415.3);count=n.freq===last?count+1:1;assert.ok(count<=4);last=n.freq;}
  assert.ok(s.events.some(e=>e.notes[0].kind==='organ'));assert.ok(e.drumWindows.every(w=>w.bpm>=110&&w.bpm<=130));
 }
});
test('reference room follows actual drum windows and mute without altering notes',()=>{
 const e=make();for(let i=0;i<150;i++)e.plan(i/5);assert.ok(e.drumWindows.length);
 const w=e.drumWindows[0];assert.equal(e.motionAt(w.start).target,1);
 e.setDrummerLevel('d',0,30);assert.equal(e.motionAt(30.3).target,0);assert.ok(e.motionAt(48.3).level<e.motionAt(30.3).level);
 e.leave('d',31);run(e);const s=e.snapshot(660);core.validateScore(s);
 const bad=structuredClone(s);delete bad.events[0].spectralMotion;assert.throws(()=>core.validateScore(bad));
});
test('reference worker export matches live planner',()=>{
 for(const length of ['short','long']){const e=make(core.ReferenceEnsemble,42,length,121,1770);const recipe=e.exportRecipe();let result;
 const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});
 assert.ok(result.score,result.error);assert.equal(JSON.stringify(run(e,1800)),JSON.stringify(result.score));}
});
