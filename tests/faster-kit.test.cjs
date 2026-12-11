const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(seed,length='long',limit=600){const e=new core.FasterKitEnsemble({seed,tone:121,now:0,durationLimit:limit});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});return e;}
function run(e,end=660){for(let i=0;i<end*5;i++)e.plan(i/5);return core.validateScore(e.snapshot(end));}
test('110–130 BPM stays locked per window, retains full-length windows and excludes triplets',()=>{
 const tempos=new Set();for(let seed=0;seed<48;seed++){
 const e=make(seed),s=run(e);assert.equal(s.version,35);assert.ok(e.drumWindows.length>=2);
 for(const w of e.drumWindows){tempos.add(w.bpm);assert.ok(w.bpm>=110&&w.bpm<=130);assert.ok(w.end-w.start>=45-1e-8);assert.ok(w.barPlans.every(b=>!b.triplet));
 assert.ok(e.events.filter(e=>['kick','hat'].includes(e.notes[0].kind)&&e.at>=w.start&&e.at<w.end).every(e=>e.notes[0].bpm===w.bpm));}
 }assert.ok(tempos.has(110)&&tempos.has(130));
});
test('new recipe exports reproduce Short, Long and Infinite performances',()=>{
 for(const length of ['short','long','infinite']){const e=make(42,length,1770),recipe=e.exportRecipe(),score=run(e,1800);let result;
 const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);assert.equal(JSON.stringify(score),JSON.stringify(result.score));}
});
