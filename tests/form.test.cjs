const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Ensemble,TAIL,estimatedLevel}=require('../modular-core');
function make(seed=42,count=4,length='infinite'){
 const e=new Ensemble({seed,tone:121,now:0});
 for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});return e;
}
function run(e,end,step=0.2,horizon=2.5){for(let i=0;i<=Math.round(end/step);i++)e.plan(i*step,i*step+horizon);return e;}
test('opening gestures return in order with new envelopes and bass-led arrivals leave room for the swell',()=>{
 let recalls=0,complete=0,led=0,withdrawals=0;
 for(let seed=0;seed<20;seed++){
  const e=make(seed);let until=0;
  for(let tick=0;tick<4500;tick++){
   const before=new Map([...e.members.values()].map(m=>[m.id,{index:m.motifIndex,next:m.nextMotifAt}]));
   const notes=e.plan(tick/5).events;
   for(const event of notes.filter(x=>x.motion==='recall')){
    recalls++;const m=e.members.get(event.performer);
    const semi=Math.round(12*Math.log2(event.notes[0].freq/121));
    assert.equal(semi,m.motif[before.get(m.id).index ?? 0], 'the return follows the opening gesture in order');
   }
   for(const m of e.members.values())if(m.nextMotifAt>before.get(m.id)?.next&&m.motifIndex===null&&m.lastStrikeAt>=tick/5-3)complete++;
   if(e.organRestUntil>until){withdrawals++;until=e.organRestUntil;}
  }
  for(const bass of e.events.filter(x=>x.bass?.arrival==='bass-led')){
   led++;assert.equal(bass.notes.length,1);
   assert.ok(!e.events.some(x=>x.notes[0].kind==='bell'&&x.at> bass.at&&x.at<bass.at+bass.notes[0].envelope.attack+2));
  }
  assert.equal(e.closing,null);
 }
 assert.ok(recalls>50&&complete>5&&led>=3&&withdrawals>5, JSON.stringify({recalls,complete,led,withdrawals}));
});
test('organ withdrawal skips the next eligible chord, preserves old tails, then permits return',()=>{
 const e=make(),bass={semi:-12,tones:[4,7,11,2],family:'maj9'};
 e.organRestPending=true;e.nextOrganAt=100;e.organRestUntil=0;
 const sounding={kind:'organ',at:0,until:90};e.sounding=[sounding];
 assert.deepEqual(e.organNotes(bass,[],100),[]);
 assert.ok(e.organRestUntil>=145&&e.organRestUntil<=170);
 assert.equal(e.sounding[0],sounding);assert.equal(e.organRestPending,false);
 assert.deepEqual(e.organNotes(bass,[],e.organRestUntil-0.01),[]);
 assert.ok(e.organNotes(bass,[],e.organRestUntil).length>=4);
});
test('finite endings stop harmonic exploration, stagger final entries, and leave complete tails',()=>{
 for(const count of [1,2,4,8])for(const seed of [1,42,66]){
  const e=make(seed,count,'short');run(e,500);
  assert.equal(e.members.size,0);assert.ok(e.closing);
  const coda=e.events.filter(x=>x.at>=e.closing.startedAt);
  assert.ok(coda.every(x=>x.notes[0].kind==='bell'&&!['slide','suspend'].includes(x.motion)));
  const last=e.events.at(-1);
  assert.equal(last.performer,e.closing.finalPerformer);assert.equal(last.ending,true);
  assert.equal(last.notes[0].duration,45);
  for (const event of e.events.slice(0,-1)) for (const note of event.notes) {
   const duration=note.envelope.shape==='swell-short'?note.envelope.attack+note.envelope.decay:note.duration;
   assert.ok(last.at+45>=event.at+duration+6-1e-8,'the closing bell outlasts earlier dry notes and their shared room');
  }
  const finals=e.events.filter(x=>x.ending);
  assert.ok(finals.length>=1&&finals.length<=count); // Resting voices may already have finished.
  if(count>1)assert.ok(finals.slice(0,-1).every(x=>last.at-x.at>=6-1e-9));
 }
 const a=run(make(42,4,'short'),250,0.1,1.5),b=run(make(42,4,'short'),250,0.2,4);
 assert.deepEqual(a.events,b.events);
});
test('joining an ongoing ensemble cancels its coda without ending an Infinite player',()=>{
 const e=make(42,2,'short');let tick=0;
 for(;tick<2000&&!e.closing;tick++)e.plan(tick/5);
 assert.ok(e.closing);const now=tick/5;
 e.join('new',{seed:777,length:'infinite',now});assert.equal(e.closing,null);
 for(;tick<(now+200)*5;tick++)e.plan(tick/5);assert.ok(e.members.has('new'));assert.equal(e.closing,null);
});

test('capped exports close active voices without waiting for resting players to strike again',()=>{
 for(const seed of [4,21,28,32,33]){
  const e=new Ensemble({seed,tone:121,now:0,durationLimit:1740});
  for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'infinite',now:0});
  run(e,1800);
  assert.ok(e.closing.startedAt<1740);
  const last=e.events.filter(x=>x.at<=1800).at(-1);
  assert.equal(last.performer,e.closing.finalPerformer);assert.equal(last.ending,true);
  assert.ok([...e.members.values()].every(m=>m.ending));
 }
});
