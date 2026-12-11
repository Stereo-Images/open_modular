const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),core=require('../modular-core');
function make(seed,length,count=4,tone=121,Planner=core.GentleBellStudyEnsemble){
 const e=new Planner({seed,tone,now:0});
 for(let i=0;i<count;i++)e.join('w'+i,{seed:81+seed*7919+i*136,length,now:0});
 e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;
}
function run(e,step=.2){for(let i=0;i<Math.round(920/step);i++)e.plan(i*step);return core.validateScore(e.snapshot(920));}
function arrangement(score){
 const s=JSON.parse(JSON.stringify(score));delete s.version;
 for(const event of s.events)for(const n of event.notes)if(n.kind==='bell'){delete n.fmEnvelope;delete n.production.bellProfile;}
 return s;
}

test('gentle bells preserve the complete arrangement and cannot regain metallic color in later sections',()=>{
 const old={module:{exports:{}}};vm.runInNewContext(execFileSync('git',['show','cfb062be1bcb2de389d58cb2a9f75d0a32347846:modular-core.js'],{encoding:'utf8'}),old);
 for(const seed of [0,1,3,42])for(const length of ['short','long'])for(const count of [1,4,8]){
  const e=make(seed,length,count),score=run(e),previous=run(make(seed,length,count,121,old.module.exports.ReferenceVoicingStudyEnsemble));
  assert.equal(score.version,50);assert.deepEqual(arrangement(score),arrangement(previous));
  let late=0;
  for(const event of score.events)for(const n of event.notes)if(n.kind==='bell'){
   assert.equal(n.production.bellProfile,0);
   assert.ok(n.fmEnvelope[0].level<=1);
   for(let i=1;i<n.fmEnvelope.length;i++)assert.ok(n.fmEnvelope[i].level<n.fmEnvelope[i-1].level,'FM must decay, never bloom');
   assert.ok(n.fmEnvelope[2].time<=.7&&n.fmEnvelope[2].level<=.08,'overtones settle promptly even on long notes');
   if(event.time>e.form.duration/2)late++;
  }
  assert.ok(late>5);
 }
});

test('gentle bell full exports equal live plans across routes, roots and polling rates',()=>{
 for(const seed of [0,1,3,42])for(const length of ['short','long'])for(const tone of [110,200]){
  const e=make(seed,length,4,tone);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);
  assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
 }
 assert.deepEqual(run(make(42,'long'),.1),run(make(42,'long'),.2));
 const e=make(42,'long');for(let i=0;i<1800;i++)e.plan(i/5);
 e.leave('w1',360);e.join('new',{seed:999,length:'long',now:360});
 for(let i=1800;i<4600;i++)e.plan(i/5);
 const score=core.validateScore(e.snapshot(920));assert.ok(score.events.some(x=>x.performer==='new'));
 for(const event of score.events)for(const n of event.notes)if(n.kind==='bell')assert.equal(n.production.bellProfile,0);
});
