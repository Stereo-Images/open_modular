const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const core=require('../modular-core');
const pc=n=>((Math.round(n)%12)+12)%12;
function make(seed=42,count=4,tone=121,length='infinite'){
 const e=new core.PhraseEnsemble({seed,tone,now:0});
 for(let i=0;i<count;i++)e.join('w'+i,{seed:81+i*136,length,now:0});return e;
}
function run(e,end=600,step=.2){for(let i=0;i*step<end;i++)e.plan(i*step);return e.events;}
function blocks(e){return [...new Map(e.events.map(x=>[x.block,e.events.filter(y=>y.block===x.block)])).values()];}
function generate(recipe){let result;const scope={OpenModular:core,importScripts(){},self:{postMessage(x){result=x}}};vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'),'utf8'),scope);scope.self.onmessage({data:recipe});assert.ok(result.score,result.error);return result.score;}
test('phrases keep shared 1–7 second boundaries, distinct voices, bounded envelopes and stable identity',()=>{
 const durations=new Set(),roles=new Set(),heard=new Set();let swells=0;
 for(const tone of [110,121,165,200])for(const seed of [0,1,42,1023])for(const count of [1,4,8]){
  const e=make(seed,count,tone),members=new Map(e.members);run(e,300);core.validateScore(e.snapshot(300));let end=null;
  for(const block of blocks(e)){
   const b=block[0],bells=block.filter(x=>x.notes[0].kind==='bell');roles.add(b.role);durations.add(b.blockDuration);
   if(end!==null)assert.equal(b.at,end);end=b.at+b.blockDuration;
   assert.ok(b.blockDuration>=1&&b.blockDuration<=7);assert.ok(bells.length>=1&&bells.length<=4);
   assert.equal(new Set(bells.map(x=>pc(12*Math.log2(x.notes[0].freq/tone)))).size,bells.length);
   const swelling=bells.filter(x=>x.notes[0].envelope.shape==='chord-swell');assert.ok(swelling.length<=1);swells+=swelling.length;
   const highest=bells.reduce((a,b)=>a.notes[0].freq>b.notes[0].freq?a:b);assert.equal(highest.notes[0].envelope.shape,'chord-strike');
   for(const event of block){assert.equal(event.at,b.at);for(const note of event.notes){assert.equal(note.duration,b.blockDuration);assert.notEqual(note.kind,'click');
    if(note.kind==='bell'){
     heard.add(event.performer);const m=members.get(event.performer);assert.equal(note.production.bellProfile,m.bellProfile);assert.equal(note.production.panStart,count===1?0:m.pan);
     const points=core.bellGainPoints(note,note.volume);assert.equal(points[0].value,0);assert.equal(points.at(-1).value,0);
     for(let i=1;i<points.length;i++)assert.ok(points[i].time>points[i-1].time);
     assert.ok(core.gainAt(points,note.duration*.7)>note.volume*.1);
     if(note.envelope.shape==='chord-strike'){assert.equal(note.envelope.attack,.0015);assert.equal(points[2].time,.0235);assert.ok(note.fmEnvelope[0].level>=8);assert.equal(note.fmEnvelope[1].time,.028);}
    }
    if(note.kind==='bass')assert.ok(note.freq>=41.2&&note.freq<=100);
   }}
  }
 }
 assert.deepEqual([...durations].sort(),[1,2,3,4,5,6,7]);assert.ok(swells>20);assert.equal(heard.size,8);assert.ok(roles.has('arrival')&&roles.has('suspension')&&roles.has('borrowed'));
});
test('a recurring top-line gesture survives reharmonization; pedals, inversions and sparse resolutions occur',()=>{
 const kinds=new Set();let motifs=0,pedals=0,inversions=0,suspensions=0,borrowed=0;
 for(let seed=0;seed<12;seed++){
  const e=make(seed);run(e,900);const bs=blocks(e).map(b=>({event:b[0],bells:b.filter(x=>x.notes[0].kind==='bell'),bass:b.find(x=>x.notes[0].kind==='bass')?.notes[0]}));
  const phrases=new Map();for(const b of bs){const id=b.event.phrase;if(!phrases.has(id))phrases.set(id,[]);phrases.get(id).push(b);kinds.add(b.event.phraseKind);}
  let lastBorrow=-Infinity;
  for(const phrase of phrases.values()){
   const stages=[...new Map(phrase.map(b=>[b.event.phraseStage,b])).values()],kind=phrase[0].event.phraseKind;
   if(['return','pedal','open'].includes(kind)&&stages.length>=4){assert.deepEqual(stages.slice(0,4).map(b=>b.event.melodyClass),e.motif);motifs++;}
   if(kind==='pedal'&&stages.length>=3){assert.equal(stages[0].bass.freq,stages[1].bass.freq);assert.equal(stages[1].bass.freq,stages[2].bass.freq);assert.notEqual(stages[0].event.harmony,stages[1].event.harmony);pedals++;}
   if(kind==='descending'&&stages.length>=4){for(let i=1;i<4;i++)assert.ok(stages[i].bass.freq<stages[i-1].bass.freq);inversions++;}
   if(kind==='suspension'&&stages.length>=4){assert.deepEqual(stages.slice(0,4).map(b=>b.event.harmony),['I5','Isus4','I','Imaj9']);assert.equal(stages[1].event.melodyClass,5);assert.equal(stages[2].event.melodyClass,4);assert.ok(stages[3].bells.length>stages[2].bells.length);suspensions++;}
   const b=stages.find(x=>x.event.role==='borrowed');if(b){assert.ok(b.event.at-lastBorrow>=60);lastBorrow=b.event.at;const next=bs.find(x=>x.event.at>b.event.at);if(next)assert.equal(next.event.harmony,'Imaj9');else assert.equal(e.phrase[e.stageIndex+1].name,'Imaj9');for(const n of b.bells)assert.equal(n.notes[0].production.roomSend,.12);borrowed++;}
  }
 }
 assert.equal(kinds.size,6);assert.ok(motifs>20&&pedals>10&&inversions>10&&suspensions>10&&borrowed>5);
});
test('all tunings have legal sparse and full phrase voicings',()=>{
 for(let tone=110;tone<=200;tone++)for(const chord of core.PHRASE_CHORDS){const bass=chord.tones[0];let count=Math.min(4,chord.tones.length>2?chord.tones.length-1:2);while(count>1&&!core.phraseVoicings(tone,chord,bass,count).length)count--;assert.ok(core.phraseVoicings(tone,chord,bass,count).length,`${tone} ${chord.name}`);}
});
test('seeds, polling, round trips and independent timbre randomness preserve composition',()=>{
 const a=make(),b=make(),c=make();assert.deepEqual(run(a,300),run(b,300,.1));
 for(const m of c.members.values())m.rng=core.random(m.seed^99);run(c,300);
 const structure=e=>e.events.map(x=>[x.at,x.harmony,x.notes.map(n=>n.freq),x.role]);assert.deepEqual(structure(a),structure(c));
 const score=a.snapshot(300),clean=core.validateScore(JSON.parse(JSON.stringify(score)));assert.equal(clean.version,19);assert.deepEqual(clean.events.map(x=>x.notes),score.events.map(x=>x.notes));
 for(const mutate of [n=>n.envelope.transient=1,n=>n.envelope.attack=0,n=>n.fmEnvelope[0].level=11,n=>n.fmEnvelope[1].time=.1,n=>n.production.strikeCutoff=Infinity]){const bad=structuredClone(score);mutate(bad.events[0].notes[0]);assert.throws(()=>core.validateScore(bad));}
});
test('full exports match live planning, finish at home and preserve the complete final room',()=>{
 for(const length of ['short','long','infinite']){
  const e=make(42,4,121,length),recipe=e.exportRecipe(),score=generate(recipe);assert.equal(score.version,19);assert.equal(JSON.stringify(generate(recipe)),JSON.stringify(score));
  if(length==='short'){run(e,130);const live=core.validateScore(e.snapshot(130));assert.deepEqual(JSON.parse(JSON.stringify(live)),JSON.parse(JSON.stringify(score)));assert.equal(e.events.at(-1).role,'arrival');assert.equal(e.events.at(-1).harmony,'I6/9');assert.equal(e.members.size,0);}
  assert.ok(score.events.some(x=>x.time>60));assert.ok(score.events.at(-1).ending);assert.ok(Math.max(...score.events.flatMap(x=>x.notes.map(n=>x.time+n.duration)))<=1777);
  if(length==='infinite')for(let minute=0;minute<29;minute++)assert.ok(score.events.some(x=>x.time>=minute*60&&x.time<(minute+1)*60));
 }
});
test('late joins, mixed endings and a stalled scheduler stay on future shared boundaries',()=>{
 const e=make(42,3,121,'short');run(e,15);const boundary=e.nextAt;e.join('late',{seed:9,length:'long',now:15});for(let i=75;i<650;i++)e.plan(i/5);
 assert.ok(e.events.find(x=>x.performer==='late').at>=boundary);assert.ok(e.members.has('late'));assert.ok(!e.members.has('w0'));const old=e.events.length;assert.equal(e.plan(170).events.length,0);assert.equal(e.events.length,old);assert.ok(e.plan(171.2).events.every(x=>x.at>=172.5));
});
test('format-18 planner and recorded notes remain unchanged',()=>{
 const e=new core.BlockEnsemble({seed:42,tone:121,now:0});for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'infinite',now:0});run(e,300);
 // Compare both planners in this runtime: Math.pow's last bits can differ
 // across Node/browser versions, so a raw JSON digest is not portable.
 const scope={module:{exports:{}}};
 vm.runInNewContext(execFileSync('git',['show','1c27f1bb0f2c98aab690ed3dc4157b9354595c7b:modular-core.js'],{cwd:require('node:path').join(__dirname,'..'),encoding:'utf8'}),scope);
 const previous=new scope.module.exports.BlockEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)previous.join('w'+i,{seed:81+i*136,length:'infinite',now:0});run(previous,300);
 assert.equal(JSON.stringify(e.events),JSON.stringify(previous.events));
 const old=require('./fixtures/modular-v18.json');assert.deepEqual(core.validateScore(old),old);assert.equal(e.snapshot(300).version,18);
});
test('a late longer-running window resumes phrases after a closing passage has begun',()=>{
 const e=make(42,4,121,'short');run(e,85);assert.equal(e.closing,true);
 e.join('late',{seed:9,length:'long',now:85});for(let i=425;i<900;i++)e.plan(i/5);
 assert.equal(e.closing,false);assert.ok(e.events.some(x=>x.at>100&&x.role==='departure'));
 core.validateScore(e.snapshot(180));
});
