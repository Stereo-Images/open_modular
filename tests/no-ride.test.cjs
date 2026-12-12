const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process'),core=require('../modular-core');
function make(seed,length,count=4,tone=121,Planner=core.NoRideStudyEnsemble,drummer=true){
 const e=new Planner({seed,tone,now:0});
 for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});
 if(drummer)e.join('d',{role:'drummer',seed:91,length,level:1,now:0});return e;
}
function run(e,step=.2){for(let i=0;i<Math.round(920/step);i++)e.plan(i*step);return core.validateScore(e.snapshot(920));}
function withoutRide(score){return core.validateScore({...score,version:51,events:score.events.filter(e=>e.notes[0].kind!=='ride')});}

test('removing the ride preserves every original bell and other instrument through the entire study',()=>{
 let removed=0;
 for(const seed of [0,1,3,42])for(const length of ['short','long'])for(const [count,tone] of [[1,110],[4,121],[8,200]]){
  const prior=run(make(seed,length,count,tone,core.ReferenceVoicingStudyEnsemble)),score=run(make(seed,length,count,tone));
  removed+=prior.events.filter(e=>e.notes[0].kind==='ride').length;
  assert.equal(score.version,51);assert.ok(!score.events.some(e=>e.notes.some(n=>n.kind==='ride')));
  assert.equal(JSON.stringify(score),JSON.stringify(withoutRide(prior)));
 }
 assert.ok(removed>500);
});

test('no-ride recipes, polling and roster changes preserve all remaining events',()=>{
 for(const seed of [0,1,3,42])for(const length of ['short','long'])for(const drummer of [false,true]){
  const e=make(seed,length,4,121,core.NoRideStudyEnsemble,drummer);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);
  scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);
  assert.equal(JSON.stringify(run(e)),JSON.stringify(result.score));
 }
 assert.deepEqual(run(make(42,'long'),.1),run(make(42,'long'),.2));
 const current=make(42,'long'),prior=make(42,'long',4,121,core.ReferenceVoicingStudyEnsemble);
 for(const e of [current,prior]){
  for(let i=0;i<1800;i++)e.plan(i/5);e.leave('w1',360);e.join('new',{seed:999,length:'long',now:360});
  for(let i=1800;i<4600;i++)e.plan(i/5);
 }
 assert.deepEqual(core.validateScore(current.snapshot(920)),withoutRide(core.validateScore(prior.snapshot(920))));
});

test('new scores reject a ride while historical gentle-bell scores keep their exact sound controls',()=>{
 const prior=run(make(42,'long',4,121,core.ReferenceVoicingStudyEnsemble));
 assert.throws(()=>core.validateScore({...prior,version:51}),/supported Open Modular score/);
 const old={module:{exports:{}}};vm.runInNewContext(execFileSync('git',['show','f77a86cfd01122c6001f02105a13badd09808e88:modular-core.js'],{encoding:'utf8'}),old);
 for(const length of ['short','long'])assert.equal(
  JSON.stringify(run(make(42,length,4,121,core.GentleBellStudyEnsemble))),
  JSON.stringify(run(make(42,length,4,121,old.module.exports.GentleBellStudyEnsemble))));
});

test('ordinary Play can generate the exact delivered Luminous take through the normal shared worker',()=>{
 let now=0,tick;const draws=[81,217,353,489,91],scope={
  self:{},performance:{timeOrigin:0,now:()=>now*1000},Uint32Array,structuredClone,
  crypto:{getRandomValues(a){assert.ok(draws.length);a[0]=draws.shift();return a;}},
  setInterval(fn){tick=fn;}
 };
 scope.globalThis=scope;const context=vm.createContext(scope);
 scope.importScripts=()=>vm.runInContext(fs.readFileSync(require.resolve('../modular-core'),'utf8'),context);
 vm.runInContext(fs.readFileSync(require.resolve('../modular-worker'),'utf8'),context);
 function connect(role){
  const messages=[],port={postMessage(data){messages.push(structuredClone(data));},start(){},close(){}};
  scope.self.onconnect({ports:[port]});const send=data=>port.onmessage({data});
  send({type:'configure',length:'long',role,level:1,available:true});return {messages,send};
 }
 const clients=Array.from({length:4},()=>connect('melodic'));clients.push(connect('drummer'));
 const host=clients[0];host.send({type:'play',tone:121,seed:42});
 host.send({type:'performance',request:1});const recipe=host.messages.find(m=>m.type==='recipe').recipe;
 assert.equal(recipe.planner,'hat-variation-study');assert.equal(draws.length,0);
 for(let i=0;i<4600;i++){now=i/5;host.send({type:'ping'});tick();}
 host.send({type:'score',request:2});const score=host.messages.findLast(m=>m.type==='score').score;
 assert.ok(!host.messages.some(m=>m.type==='error'));
 // Only window names differ between a real room and the saved export recipe.
 const names=new Map([...recipe.players.map((p,i)=>[p.id,'w'+i]),[recipe.drummer.id,'d']]);
 const normalized=core.validateScore({...score,events:score.events.map(e=>({...e,performer:names.get(e.performer)}))});
 const hash=require('node:crypto').createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
 assert.equal(hash,'685c1854118c8ad68cd1452833a963f896e4f84e40817d09bb175b07c726862d');
});
