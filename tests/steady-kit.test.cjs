const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),c=require('../modular-core');
function run(C,step=.2,length='long',limit=600){const e=new C({seed:42,tone:121,now:0,durationLimit:limit});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length,now:0});const sent=[];for(let i=0;i*step<=Math.min(limit+40,1800);i++)sent.push(...e.plan(i*step).events);return{e,sent,score:c.validateScore(e.snapshot(Math.min(limit+40,1800)))};}
test('original four-window upper voices stay unchanged and kick keeps its steady grid',()=>{
 const old=run(c.ScaleLeadOrganEnsemble),current=run(c.SteadyKitEnsemble);const music=current.score.events.filter(e=>['bell','organ'].includes(e.notes[0].kind)).map((e,i)=>({...e,id:i+1}));assert.deepEqual(music,old.score.events.filter(e=>['bell','organ'].includes(e.notes[0].kind)).map((e,i)=>({...e,id:i+1})));
 const kicks=current.score.events.filter(e=>e.notes[0].kind==='kick');assert.ok(kicks.length<312&&kicks.length>250);
 for(const[start,bars]of[[106,24],[250,30],[418,24]]){const hits=kicks.filter(e=>e.time>=start-1e-7&&e.time<start+bars*8/3-1e-7);if(start!==250)assert.equal(hits.length,bars*4);for(let i=1;i<hits.length;i++)assert.ok(Math.abs(hits[i].time-hits[i-1].time-2/3)<1e-7);}
 assert.equal(current.e.members.size,0);assert.equal(current.sent.length,current.score.events.length);
});
test('steady kit is poll-independent and finite export recipes preserve all instruments',()=>{
 assert.deepEqual(run(c.SteadyKitEnsemble).score,run(c.SteadyKitEnsemble,.1).score);
 for(const length of['short','long','infinite']){const{e,score}=run(c.SteadyKitEnsemble,.2,length,1770);let result;const scope={OpenModular:c,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:e.exportRecipe()});assert.ok(result.score,result.error);assert.equal(JSON.stringify(result.score),JSON.stringify(score));for(const kind of['bell','organ','bass','kick','hat'])assert.ok(score.events.some(e=>e.notes[0].kind===kind));}
});

test('accent split, open hats and bell-aligned kit stop coexist with clean delayed bass pivots',()=>{
 const {e,score}=run(c.SteadyKitEnsemble);const stop=score.events.find(e=>e.notes[0].kind==='kit-stop');assert.ok(stop);assert.ok(score.events.some(e=>e.time===stop.time&&e.notes[0].kind==='bell'));
 assert.ok(!score.events.some(e=>['hat','kick'].includes(e.notes[0].kind)&&e.time>=stop.time&&e.time<418));
 const hats=score.events.filter(e=>e.notes[0].kind==='hat');assert.ok(hats.some(e=>e.notes[0].open&&e.notes[0].duration===.2));assert.ok(hats.some(e=>e.notes[0].accentGain===2.5&&e.notes[0].cutoff===11000));assert.ok(hats.filter(e=>e.notes[0].accentGain===1).every(e=>e.notes[0].velocity<=.28));
 const pivots=e.events.filter(e=>e.motion==='common-tone-pivot');assert.ok(pivots.length);for(const bass of pivots){const upper=e.events.filter(e=>['bell','organ'].includes(e.notes[0].kind)&&e.at<bass.at&&e.at+e.notes[0].duration>bass.at);assert.ok(upper.length);for(const u of upper){const interval=((Math.round(12*Math.log2(u.notes[0].freq/bass.notes[0].freq))%12)+12)%12;assert.ok(![1,6].includes(interval));}}
});
