const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),core=require('../modular-core');
function make(seed=42,length='long',limit=600,count=4,drummer=true,tone=121){const e=new core.StructuredEnsemble({seed,tone,now:0,durationLimit:limit});for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});if(drummer)e.join('d',{role:'drummer',level:.6,seed:91,length,now:0});return e;}
function run(e,end=660){for(let i=0;i<end*5;i++)e.plan(i/5);return core.validateScore(e.snapshot(end));}
test('all seeds get unequal chapters, a remembered groove, musical cuts, and unchanged clock inside each chapter',()=>{
 const forms=new Set();let snares=0,offbeats=0;
 for(let seed=0;seed<32;seed++){
  const e=make(seed),s=run(e);assert.equal(s.version,37);forms.add(JSON.stringify(e.form.edges));
  assert.deepEqual(e.formLog.map(s=>s.index),[0,1,2,3,4,5,6]);assert.equal(e.drumWindows.length,3);
  const [a,b,c]=e.drumWindows;assert.ok(b.end-b.start>a.end-a.start);assert.ok(a.end-a.start>c.end-c.start);
  assert.equal(a.bpm,c.bpm);assert.notEqual(a.bpm,b.bpm);
  assert.equal(a.exit,'bell');const exit=e.events.find(e=>e.id===a.exitCueId);assert.equal(exit.formSection,2);assert.ok(exit.notes[0].production.brightness>=.62);
  for(const w of e.drumWindows){assert.ok(w.bpm>=110&&w.bpm<=130);for(const bar of w.barPlans){assert.equal(bar.triplet,false);assert.deepEqual(bar.anchors,e.grooveMotif[bar.motif].filter(h=>h.accent).map(h=>h.step));}
   const notes=e.events.filter(e=>['kick','hat','snare'].includes(e.notes[0].kind)&&e.at>=w.start&&e.at<w.end);assert.ok(notes.every(e=>e.notes[0].bpm===w.bpm));
   const sn=notes.filter(e=>e.notes[0].kind==='snare');assert.ok(sn.length<=Math.ceil(w.bars/8));
   for(const hit of sn){snares++;const step=(hit.at-w.start)/(60/w.bpm);if(Math.abs(step-Math.round(step))>.01)offbeats++;}
  }
  for(const phase of [4,5,6])assert.deepEqual(e.events.filter(e=>e.formSection===phase&&e.recollection!==undefined).map(e=>e.notes[0].freq),e.openingFigure.map(n=>n.freq));
  let last,repeat=0;for(const bell of e.events.filter(e=>e.notes[0].kind==='bell')){repeat=bell.notes[0].freq===last?repeat+1:1;last=bell.notes[0].freq;assert.ok(repeat<=4);}
 }
 assert.equal(forms.size,32);assert.ok(snares>30);assert.ok(offbeats/snares>.8);assert.ok(offbeats<snares);
});
test('structure scales across roots, player counts and short lengths, and works without a drummer',()=>{
 for(const tone of [110,121,200])for(const count of [1,2,4,8])for(const length of ['short','long']){
  const e=make(42,length,length==='short'?1770:600,count,true,tone);const s=run(e);assert.ok(s.events.length);assert.equal(e.drumWindows.length,length==='short'?1:3);
  for(const event of e.events.filter(e=>e.notes[0].kind==='organ'))assert.ok(event.notes[0].freq>=110);
 }
 const a=make(42,'long',600,4,false);run(a);assert.equal(a.drumWindows.length,0);assert.ok(a.recalled.size>=3);
});
test('new complete exports match every duration and keep the selected drum level',()=>{
 for(const length of ['short','long']){
  const e=make(42,length,1770),recipe=e.exportRecipe(),expected=run(e,1800);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);assert.equal(JSON.stringify(expected),JSON.stringify(result.score));
 }
});
test('joining or removing the drummer does not restart the form or change the pitched arrangement',()=>{
 const e=make(42,'long',600,4,false);for(let i=0;i<1000;i++)e.plan(i/5);const form=e.form;
 e.join('d',{role:'drummer',level:.5,seed:91,length:'long',now:200});for(let i=1000;i<1750;i++)e.plan(i/5);
 e.leave('d',350);for(let i=1750;i<3300;i++)e.plan(i/5);assert.equal(e.form,form);core.validateScore(e.snapshot(660));
 assert.ok(e.events.some(e=>e.notes[0].kind==='kick'));assert.ok(!e.events.some(e=>e.at>351.5&&e.notes[0].kind==='kick'));
 assert.ok(e.events.some(e=>e.at===350.3&&e.notes[0].kind==='kit-level'&&e.notes[0].level===0));
 const bare=make(42,'long',600,4,false);run(bare);const pitched=x=>x.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind));assert.deepEqual(pitched(e),pitched(bare));
});

test('Short has one sustained groove, a drum-free break and a two-note remembered ending for every seed',()=>{
 for(let seed=0;seed<48;seed++)for(const count of [1,4]){
  const e=make(seed,'short',1770,count);run(e,280);
  assert.deepEqual(e.formLog.map(s=>s.index),[0,1,2,6]);assert.equal(e.drumWindows.length,1);
  const w=e.drumWindows[0];assert.ok(w.end-w.start>=80&&w.end-w.start<=130);assert.ok(e.form.duration>=180&&e.form.duration<=240);assert.equal(w.exit,'bell');
  assert.deepEqual(e.events.filter(e=>e.formSection===6&&e.recollection!==undefined).map(e=>e.notes[0].freq),e.openingFigure.map(n=>n.freq));
  assert.ok(!e.events.some(e=>e.at>w.end&&['kick','hat','snare'].includes(e.notes[0].kind)));
 }
});

test('Short duration varies by seed in 180–240 seconds and Infinite is rejected for new performances',()=>{
 const durations=new Set();for(let seed=0;seed<256;seed++){const e=make(seed,'short',1770);e.ensureForm();durations.add(e.form.duration);}
 assert.ok(durations.has(180)&&durations.has(240));assert.ok(durations.size>55);
 assert.throws(()=>make(42,'infinite'),/Choose Short or Long/);
});
