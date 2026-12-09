const {test}=require('node:test');const assert=require('node:assert/strict');
const {Ensemble,chordDissonanceAllowed}=require('../modular-core');
test('wide chord color is allowed while cramped tritones remain excluded',()=>{
 assert.equal(chordDissonanceAllowed(0,11,[0,4,7,11]),true);
 assert.equal(chordDissonanceAllowed(0,1,[0,1,4,7]),false);
 assert.equal(chordDissonanceAllowed(0,6,[0,4,6,11]),false);
 assert.equal(chordDissonanceAllowed(0,18,[0,4,6,11]),true);
});
test('carried tones resolve by step after bass freezes and harmonic memory stays bounded',()=>{
 let resolved=0;
 for(let seed=0;seed<20;seed++){
  const e=new Ensemble({seed,tone:121,now:0});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+136*i,length:'infinite',now:0});
  for(let tick=0;tick<4500;tick++)e.plan(tick/5);
  const previous=new Map();
  for(const event of e.events.filter(x=>x.notes[0].kind==='bell')){
   const semi=Math.round(12*Math.log2(event.notes[0].freq/121));
   if(event.motion==='carry-resolve'){
    assert.ok([1,2].includes(Math.abs(semi-previous.get(event.performer))));
    assert.ok(event.at>=event.conductor.upperFreezeUntil);resolved++;
   }previous.set(event.performer,semi);
  }
  assert.ok(e.harmonicMemory.length<=8);
 }
 assert.ok(resolved>0);
});
