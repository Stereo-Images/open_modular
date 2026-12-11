const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(Planner,seed,length){const e=new Planner({seed,tone:121,now:0});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;}
function run(e){for(let i=0;i<4600;i++)e.plan(i/5);return core.validateScore(e.snapshot(920));}
test('muted kick preserves every format-45 event, harmonic return and grid position',()=>{
 for(const seed of [0,11,42])for(const length of ['short','long']){
  const a=make(core.ForegroundStudyEnsemble,seed,length),b=make(core.MutedKickStudyEnsemble,seed,length);
  const old=run(a),current=run(b);assert.equal(old.version,45);assert.equal(current.version,46);
  assert.deepEqual({...current,version:45},old);assert.deepEqual(b.formLog,a.formLog);assert.deepEqual(b.sequenceLog,a.sequenceLog);assert.deepEqual(b.beatGrids,a.beatGrids);
 }
});
test('muted-kick full-performance recipes reproduce live scores',()=>{
 for(const length of ['short','long']){
  const e=make(core.MutedKickStudyEnsemble,42,length);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
 }
});
