const {test}=require('node:test'),assert=require('node:assert/strict'),c=require('../modular-core');
function run(tone=121,count=4,step=.2){const e=new c.LuminousEnsemble({seed:42,tone,now:0,durationLimit:600});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});const sent=[];for(let i=0;i*step<660;i++)sent.push(...e.plan(i*step).events);return {e,sent,score:c.validateScore(e.snapshot(660))};}
test('luminous score is poll-independent, dispatches each event once and finishes',()=>{const a=run(),b=run(121,4,.1);assert.deepEqual(a.score,b.score);assert.deepEqual(a.sent,b.sent);assert.equal(a.e.members.size,0);assert.equal(a.sent.length,a.score.events.length);assert.equal(new Set(a.sent.map(e=>e.id)).size,a.sent.length);});
test('all roots preserve unique upper pitch classes and safe native drum parameters',()=>{for(let tone=110;tone<=200;tone++)for(const count of[1,2,4,8]){const {score}=run(tone,count);const bells=score.events.filter(e=>e.notes[0].kind==='bell');for(const time of new Set(bells.map(e=>e.time))){const chord=bells.filter(e=>e.time===time).map(e=>((Math.round(12*Math.log2(e.notes[0].freq/tone))%12)+12)%12);assert.equal(new Set(chord).size,chord.length);assert.ok(chord.length<=4);}for(const e of score.events.filter(e=>e.notes[0].kind==='bass')){const n=e.notes[0];assert.ok(n.freq>=c.BASS_FLOOR);const upper=bells.filter(b=>b.time<=e.time&&b.time+b.notes[0].duration>e.time);for(const b of upper){const interval=((Math.round(12*Math.log2(b.notes[0].freq/n.freq))%12)+12)%12;assert.ok(![1,6].includes(interval));}}}});
test('kit has sparse kicks, open hats, ghosts and accents with bounded choke',()=>{const {score}=run();const hats=score.events.filter(e=>e.notes[0].kind==='hat').map(e=>e.notes[0]);assert.ok(hats.some(n=>n.open));assert.ok(hats.some(n=>n.velocity<=.28));assert.ok(hats.some(n=>n.velocity>=.75));assert.ok(score.events.filter(e=>e.notes[0].kind==='kick').length<hats.length/2);assert.ok(hats.every(n=>n.choke>=.01&&n.choke<=.015));});
test('window clocks stay fixed, kicks remain on their grid, and recipe export matches live planning',()=>{
 const fs=require('node:fs'),vm=require('node:vm');const e=new c.LuminousEnsemble({seed:42,tone:121,now:0,durationLimit:1770});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});
 const recipe=e.exportRecipe(),windows=new Map();
 for(let i=0;i<9000;i++){e.plan(i/5);if(e.kit){const k=e.kit,old=windows.get(k.start);if(old)assert.equal(old.bpm,k.bpm);windows.set(k.start,{...k});}}
 assert.ok(windows.size>=2);assert.ok(new Set([...windows.values()].map(w=>w.bpm)).size>1);
 for(const w of windows.values())assert.ok(w.bpm>=78&&w.bpm<=104);
 for(const hit of e.events.filter(e=>e.notes[0].kind==='kick')){const w=[...windows.values()].find(w=>hit.at>=w.start&&hit.at<w.end);assert.ok(w);const step=((hit.at-w.start)/(60/w.bpm))%4;assert.ok([0,1.5,2.75,4].some(x=>Math.abs(x-step)<1e-7));}
 let result;const scope={OpenModular:c,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);assert.equal(JSON.stringify(result.score),JSON.stringify(c.validateScore(e.snapshot(1800))));
});
test('changing rhythm randomness leaves the harmonic and bell score intact',()=>{
 function notes(kitSeed){const e=new c.LuminousEnsemble({seed:42,tone:121,now:0,durationLimit:600});e.kitRng=c.random(kitSeed);for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});for(let i=0;i<3300;i++)e.plan(i/5);return e.events.filter(e=>!['hat','kick'].includes(e.notes[0].kind)).map(({at,seed,notes})=>({at,seed,notes}));}
 assert.deepEqual(notes(1),notes(999));
});
test('far-future phrase events are not saved as heard and a stalled scheduler drops missed hits',()=>{
 const e=new c.LuminousEnsemble({seed:42,tone:121,now:0});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i,length:'long',now:0});e.plan(1);assert.ok(e.pending.length);assert.ok(e.events.every(e=>e.at<=2.5));const missed=e.pending.filter(e=>e.at<40).map(e=>e.id);e.plan(40);assert.ok(e.events.every(e=>!missed.includes(e.id)));
});
