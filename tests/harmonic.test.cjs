const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),core=require('../modular-core');
function make(seed=42,length='long',count=4,tone=121,drummer=true,Planner=core.HarmonicEnsemble){
 const e=new Planner({seed,tone,now:0,durationLimit:600});
 for(let i=0;i<count;i++)e.join('p'+i,{seed:[218,220,225,281,283,285,287,289][i],length,now:0});
 if(drummer)e.join('d',{seed:91,length,role:'drummer',level:.6,now:0});return e;
}
function run(e,end=660){for(let i=0;i<end*5;i++)e.plan(i/5);return core.validateScore(e.snapshot(end));}
const pc=n=>((n%12)+12)%12;
test('Short and Long have distinct reproducible harmonic journeys, related-key bridges and recognizable returns',()=>{
 for(let seed=0;seed<24;seed++){
  const paths=[];
  for(const length of ['short','long']){
   const e=make(seed,length),s=run(e);assert.equal(s.version,38);
   const centers=new Set(e.harmonicLog.map(h=>h.center));assert.equal(centers.size,length==='short'?2:4);
   assert.ok(new Set(e.harmonicLog.map(h=>h.harmony)).size>=8);
   for(const h of e.harmonicLog.filter(h=>h.bridge)){
    assert.ok(h.tones.every(n=>h.previousScale.includes(n)),'bridge contains only shared scale tones');
    assert.ok(h.tones.every(n=>[0,2,4,5,7,9,11].map(n=>pc(n+h.center)).includes(n)));
   }
   assert.equal(e.keyCenter,0,'ending returns home');
   const bells=e.events.filter(e=>e.notes[0].kind==='bell');let last,repeats=0;
   for(const b of bells){const n=b.notes[0];repeats=n.freq===last?repeats+1:1;last=n.freq;assert.ok(repeats<=4);
    const upper=e.events.filter(e=>e.at===b.at&&['bell','organ'].includes(e.notes[0].kind));
    const pcs=upper.map(event=>pc(Math.round(12*Math.log2(event.notes[0].freq/121))));
    assert.equal(new Set(pcs).size,pcs.length,'no upper pitch-class stacking');
   }
   for(const phase of length==='short'?[6]:[4,5,6])assert.deepEqual(
    bells.filter(b=>b.formSection===phase&&b.recollection!==undefined).map(b=>b.notes[0].freq),e.openingFigure.map(n=>n.freq));
   assert.equal(e.drumWindows.length,length==='short'?1:3);
   for(const w of e.drumWindows){assert.ok(w.bpm>=110&&w.bpm<=130);assert.ok(w.barPlans.every(b=>!b.triplet));}
   const exit=e.events.find(b=>b.id===e.drumWindows[0].exitCueId);
   assert.ok(exit.notes[0].production.strikeColor>.68);assert.ok(exit.notes[0].envelope.attack<=.012);
   paths.push(bells.slice(0,20).map(b=>[b.notes[0].freq,b.harmony]));
  }
  assert.notDeepEqual(...paths,'changing duration changes harmony and melodic development');
 }
});
test('tonal journeys fit every supported register and roster size, including solo and late join/leave',()=>{
 for(const tone of [110,121,150,200])for(const count of [1,2,4,8])for(const length of ['short','long']){
  const e=make(73,length,count,tone,false),s=run(e);assert.ok(s.events.length);
  assert.ok(s.events.every(e=>e.notes.every(n=>n.freq>= (n.kind==='bass'?41.2:110))));
 }
 const e=make(42,'long',1,200,false);for(let i=0;i<500;i++)e.plan(i/5);
 for(let i=1;i<4;i++)e.join('late'+i,{seed:55+i,length:'long',now:100});
 for(let i=500;i<1500;i++)e.plan(i/5);e.leave('late2',300);
 for(let i=1500;i<3300;i++)e.plan(i/5);core.validateScore(e.snapshot(660));
});
test('new complete exports reproduce every note, timbre and drummer level; drummer membership does not alter pitches',()=>{
 for(const length of ['short','long']){
  const e=make(42,length),recipe=e.exportRecipe();
  // Export worker has the normal 29.5 minute cap; these player seeds finish at 623 seconds.
  e.performanceDeadline=e.origin+1770;for(const m of e.members.values())if(length==='long')m.deadline=e.origin+600+Math.floor(core.random(m.seed)()*1201);
  const expected=run(e,1800);let result;
  const scope={OpenModular:core,importScripts(){},self:{postMessage(r){result=r}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});
  assert.ok(result.score,result.error);assert.equal(JSON.stringify(expected),JSON.stringify(result.score));
  const withKit=make(42,length),bare=make(42,length,4,121,false);run(withKit);run(bare);
  assert.deepEqual(withKit.events.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind)),bare.events);
 }
});
test('bell colors vary substantially between section identities, with bounded click-free automation',()=>{
 const ratios=new Set(),counts=new Set(),envelopes=new Set(),curves=new Set(),cutoffs=[],depths=[];
 for(let seed=0;seed<256;seed++){
  const g=core.openBellGesture(seed,7,{style:['warm','rounded','metal','swell'][seed%4]});
  const n={kind:'bell',freq:242,duration:7,volume:.055*g.level,production:{strikeColor:g.color,bellSectionSeed:seed},envelope:g.envelope};
  const t=core.openBellTimbre(seed,n);assert.deepEqual(t,core.openBellTimbre(seed,n));
  ratios.add(t.voices[0].modRatio);counts.add(t.voices.length);envelopes.add(n.envelope.shape);
  curves.add(JSON.stringify(g.fmEnvelope));cutoffs.push(t.filterCutoff);depths.push(...t.voices.map(v=>v.modIndex));
  assert.ok(t.voices.every(v=>Math.abs(v.frequency-242)<1.88));
  assert.ok(g.fmEnvelope.every((p,i)=>p.level>0&&p.time>=0&&(!i||p.time>g.fmEnvelope[i-1].time)));
  for(const v of t.voices){const points=core.bellGainPoints(n,n.volume*v.amp/t.totalAmp);
   assert.equal(points[0].value,0);assert.equal(points.at(-1).value,0);
   assert.ok(points.every((p,i)=>Number.isFinite(p.value)&&(!i||p.time>points[i-1].time)));
  }
 }
 assert.equal(counts.size,2);assert.equal(envelopes.size,2);assert.ok(ratios.size>240&&curves.size>240);
 assert.ok(Math.max(...cutoffs)/Math.min(...cutoffs)>2.5);assert.ok(Math.max(...depths)/Math.min(...depths)>4);
});
test('one bell identity holds through a section; the coda recalls the opening sound with only small per-strike touch changes',()=>{
 for(const length of ['short','long']){
  const e=make(42,length);const score=run(e);const bells=e.events.filter(e=>e.notes[0].kind==='bell');
  const sections=new Map();for(const b of bells){if(!sections.has(b.formSection))sections.set(b.formSection,[]);sections.get(b.formSection).push(b);}
  const identities=[];
  for(const group of sections.values()){
   const ids=new Set(group.map(b=>b.notes[0].production.bellSectionSeed));assert.equal(ids.size,1);
   assert.equal(new Set(group.map(b=>b.notes[0].production.strikeColor)).size,1);
   identities.push([...ids][0]);
   const plans=group.map(b=>core.openBellTimbre(b.seed,{...b.notes[0],freq:242}));
   assert.equal(new Set(plans.map(p=>JSON.stringify(p.voices.map(v=>[v.amp,v.modRatio])))).size,1);
   assert.equal(new Set(plans.map(p=>p.filterCutoff)).size,1);
   for(let v=0;v<plans[0].voices.length;v++){
    const depths=plans.map(p=>p.voices[v].modIndex),frequencies=plans.map(p=>p.voices[v].frequency);
    assert.ok(Math.max(...depths)/Math.min(...depths)<=1.02/.98+1e-9);
    assert.ok(Math.max(...frequencies)-Math.min(...frequencies)<.16);
   }
  }
  assert.equal(identities.at(-1),identities[0]);assert.equal(new Set(identities).size,identities.length-1);
  const bad=structuredClone(score);delete bad.events.find(e=>e.notes[0].kind==='bell').notes[0].production.bellSectionSeed;
  assert.throws(()=>core.validateScore(bad));
 }
});
test('historical melodic and structured scores retain their exact arrangements',()=>{
 const hashes={
  'ScaleLeadOrganEnsemble/short':'c9f2f89251e4a8f50eabc72f4c4849970df8c7409e6b91badb3ff88cd96c2b30',
  'ScaleLeadOrganEnsemble/long':'3372669847b07ba9589eaf49e096f275f466e4e004ef5f29ef59d3352ee90037',
  'StructuredEnsemble/short':'f428fa82983241ceea0c5566d24e7797f121eef2e1f69ea37414bf0097c75788',
  'StructuredEnsemble/long':'cb3ab7d57a70d28025591dabcba7f92823ec02f971b35c70a99f9ff45ebca2e1'};
 for(const [key,expected]of Object.entries(hashes)){const [name,length]=key.split('/');
  const s=run(make(42,length,4,121,name==='StructuredEnsemble',core[name]));
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(s)).digest('hex'),expected);
 }
});
