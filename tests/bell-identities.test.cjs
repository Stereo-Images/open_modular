const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Ensemble,validateScore,BELL_PROFILES}=require('../modular-core');
test('each window retains a distinct seeded bell profile through pitches, rests, and score replay',()=>{
 const make=()=>{const e=new Ensemble({seed:42,tone:121,now:0});for(let i=0;i<8;i++)e.join('w'+i,{seed:81+i*136,length:'infinite',now:0});return e;};
 const e=make(),profiles=new Map([...e.members.values()].map(m=>[m.id,m.bellProfile]));
 assert.equal(new Set(profiles.values()).size,8);
 assert.deepEqual([...make().members.values()].map(m=>m.bellProfile),[...profiles.values()]);
 for(let tick=0;tick<4500;tick++)e.plan(tick/5);
 for(const event of e.events.filter(x=>x.notes[0].kind==='bell'))assert.equal(event.notes[0].production.bellProfile,profiles.get(event.performer));
 assert.equal(new Set(e.events.filter(x=>x.notes[0].kind==='bell').map(e=>e.performer)).size,8);
 const score=e.snapshot(900),saved=validateScore(JSON.parse(JSON.stringify(score)));
 assert.deepEqual(saved.events.map(e=>e.notes),score.events.map(e=>e.notes));
 for(const bad of [-1,8,0.5,'1',null]){
  const x=structuredClone(score);x.events.find(x=>x.notes[0].kind==='bell').notes[0].production.bellProfile=bad;
  assert.throws(()=>validateScore(x));
 }
 assert.equal(new Set(BELL_PROFILES.map(p=>p.ratio)).size,8);
});
test('Short groups complete the exposed passage and return before closing',()=>{
 for(const count of [2,4]){
  const e=new Ensemble({seed:42,tone:121,now:0});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});
  let passage;
  for(let tick=0;tick<2000;tick++){e.plan(tick/5);if(e.barePassage&&!passage)passage={...e.barePassage};}
  assert.ok(passage);assert.ok(e.closing.startedAt>passage.until+15);
  assert.ok(e.events.some(x=>x.bass&&x.at>=passage.until&&x.at<e.closing.startedAt));
 }
});
