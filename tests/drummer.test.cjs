const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(drummer=true){const e=new core.DrummerEnsemble({seed:42,tone:121,now:0,durationLimit:1770});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});if(drummer)e.join('d',{role:'drummer',level:.6,seed:91,length:'short',now:0});return e;}
function run(e,end=120){for(let i=0;i<end*5;i++)e.plan(i/5);return core.validateScore(e.snapshot(end));}
test('optional drummer adds no pitched slot, preserves harmony, and owns the only kit',()=>{
 const a=make(false),b=make();const sa=run(a),sb=run(b);
 assert.equal(b.members.size,0); // melodic parts have completed
 const pitched=e=>e.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind));
 assert.deepEqual(pitched(a),pitched(b));assert.ok(!sa.events.some(e=>['kick','hat'].includes(e.notes[0].kind)));
 const drums=sb.events.filter(e=>['kick','hat'].includes(e.notes[0].kind));assert.ok(drums.length);assert.ok(drums.every(e=>e.performer==='d'));assert.equal(sb.version,36);
 assert.throws(()=>make().join('d2',{role:'drummer',seed:1,length:'short',now:0}),/already has a drummer/);
});
test('level changes and removal are retained in validated scores; rejoining restores level',()=>{
 const e=make();for(let i=0;i<150;i++)e.plan(i/5);
 e.setDrummerLevel('d',.25,30);e.plan(30);e.leave('d',31);e.plan(31);
 assert.equal(e.drummer,null);assert.equal(e.kitPending.length,0);
 e.join('new-d',{role:'drummer',level:.8,seed:91,length:'short',now:35});e.plan(35);
 const s=core.validateScore(e.snapshot(36));assert.deepEqual(s.events.filter(e=>e.notes[0].kind==='kit-level').map(e=>e.notes[0].level),[.6,.25,0,.8]);
});
test('full performance export includes drummer and selected level, or omits kit without drummer',()=>{
 for(const withDrums of [false,true]){const e=make(withDrums),recipe=e.exportRecipe(),expected=run(e,1800);let result;
 const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);assert.equal(JSON.stringify(result.score),JSON.stringify(expected));}
});
test('worker keeps the stopped group exportable, with one drummer and its selected level',()=>{
 let now=0,tick,seed=10;const scope={self:{},performance:{timeOrigin:0,now:()=>now*1000},crypto:{getRandomValues(a){a[0]=seed++;return a;}},Uint32Array,setInterval(fn){tick=fn},structuredClone};scope.globalThis=scope;
 const context=vm.createContext(scope);scope.importScripts=()=>vm.runInContext(fs.readFileSync(require.resolve('../modular-core'),'utf8'),context);
 vm.runInContext(fs.readFileSync(require.resolve('../modular-worker'),'utf8'),context);
 function client(role){const messages=[],port={postMessage(data){messages.push(structuredClone(data))},start(){},close(){}};scope.self.onconnect({ports:[port]});const send=data=>port.onmessage({data});send({type:'configure',length:'short',role,level:.4,join:true});return {send,messages};}
 const a=client('melodic'),d=client('drummer');a.send({type:'play',tone:121,seed:42});
 d.send({type:'drummerLevel',level:.3});now=.2;tick();
 const duplicate=client('drummer');assert.ok(duplicate.messages.some(m=>m.type==='drummerUnavailable'));
 a.send({type:'stop'});a.send({type:'performance',request:1});const recipe=a.messages.findLast(m=>m.type==='recipe').recipe;
 assert.equal(recipe.players.length,1);assert.equal(recipe.drummer.level,.3);
 a.send({type:'play',tone:121,seed:42});d.send({type:'disconnect'});a.send({type:'performance',request:2});assert.equal(a.messages.findLast(m=>m.type==='recipe').recipe.drummer,null);
});
test('rolling saved scores carry the drum level from before their first remaining event',()=>{
 const e=make();e.events=[{id:2,at:1900,seed:1,performer:'d',notes:[{kind:'kit-stop',duration:.005}]}];
 const score=core.validateScore(e.snapshot(1901));assert.equal(score.events[0].notes[0].kind,'kit-level');assert.equal(score.events[0].notes[0].level,.6);
});
