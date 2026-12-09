const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Ensemble,exportFrameLength,estimatedLevel,validateScore}=require('../modular-core');
test('final trimming retains late stereo tails, interior silence, and the dry-note floor',()=>{
 const left=new Float32Array(1000),right=new Float32Array(1000);left[10]=0.5;right[700]=0.0002;
 assert.equal(exportFrameLength([left,right],100),901);
 assert.equal(exportFrameLength([left,right],100,950),950);
 assert.equal(exportFrameLength([new Float32Array(1000)],100),1000);
 right[999]=0.001;assert.equal(exportFrameLength([left,right],100),1000);
});
test('clear upper strikes remain sparse and saved; proactive pivots retain two audible bells',()=>{
 let accents=0,pivots=0;
 for(let seed=0;seed<6;seed++){
  const e=new Ensemble({seed,tone:121,now:0});
  for(let i=0;i<4;i++)e.join('w'+i,{seed:81+136*i,length:'infinite',now:0});
  const reserve=e.reserveBassPivot.bind(e);
  e.reserveBassPivot=at=>{
   const before=e.pendingBass;reserve(at);
   if(!before&&e.pendingBass){
    pivots++;assert.equal(e.bassDue,at+0.25);
    assert.ok(e.heldUpper().filter(n=>e.sounding.some(old=>old.performer===n.performer&&old.energy&&estimatedLevel(old.energy,at+4-old.at)>=0.18)).length>=2);
   }
  };
  for(let tick=0;tick<4500;tick++)e.plan(tick/5);
  let last=-Infinity;
  for(const event of e.events.filter(x=>x.notes[0].production.clearBell)){
   const note=event.notes[0];accents++;
   assert.ok(note.freq>=260&&note.freq<=415.30);
   assert.equal(note.envelope.shape,'original');assert.ok(event.at-last>=25);last=event.at;
   assert.ok(event.at>=event.conductor.upperFreezeUntil);
  }
  const score=e.snapshot(900);assert.deepEqual(validateScore(score).events.map(e=>e.notes),score.events.map(e=>e.notes));
 }
 assert.ok(accents>10&&pivots>10);
});
