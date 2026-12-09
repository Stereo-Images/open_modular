const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../modular-core');
const pc = n => ((Math.round(n) % 12) + 12) % 12;
function make(seed = 42, count = 4, tone = 121, length = 'infinite') {
  const e = new core.BlockEnsemble({ seed, tone, now: 0 });
  for (let i = 0; i < count; i++) e.join('w' + i, { seed: (seed ^ (81 + i * 136)) >>> 0, length, now: 0 });
  return e;
}
function run(e, seconds = 300, step = 0.2) {
  for (let i = 0; i * step < seconds; i++) e.plan(i * step);
  return e.events;
}
function generate(recipe) {
  let result;
  const scope = { OpenModular: core, importScripts() {}, self: { postMessage(x) { result = x; } } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'), 'utf8'), scope);
  scope.self.onmessage({ data: recipe }); assert.ok(result.score, result.error); return result.score;
}
test('collective blocks vary from 1 to 7 seconds with clear attacks and no separate click', () => {
  const durations = new Set(); let swells = 0, changes = 0, revoicings = 0;
  for (const tone of [110, 121, 200]) for (const seed of [0, 1, 42, 1023]) {
    const e = make(seed, 4, tone), events = run(e);
    const blocks = new Map();
    for (const event of events) { if (!blocks.has(event.block)) blocks.set(event.block, []); blocks.get(event.block).push(event); }
    let end = null;
    for (const block of blocks.values()) {
      const { at, blockDuration: duration, motion } = block[0];
      assert.ok(duration >= 1 && duration <= 7); durations.add(duration);
      if (end !== null) assert.equal(at, end, 'no independent gap or timing drift');
      end = at + duration;
      const bells = block.filter(e => e.notes[0].kind === 'bell');
      assert.ok(bells.length >= 2 && bells.length <= 4);
      assert.equal(new Set(bells.map(e => pc(12 * Math.log2(e.notes[0].freq / tone)))).size, bells.length);
      const swelling = bells.filter(e => e.notes[0].envelope.shape === 'chord-swell');
      assert.ok(swelling.length <= 1); swells += swelling.length;
      if (swelling.length) assert.ok(duration >= 4);
      for (const event of block) {
        assert.equal(event.at, at);
        for (const note of event.notes) {
          assert.notEqual(note.kind, 'click'); assert.equal(note.duration, duration);
          if (note.envelope.shape === 'chord-strike') assert.equal(note.envelope.attack, 0.005);
          if (note.kind === 'bell') {
            const points = core.bellGainPoints(note, note.volume);
            assert.equal(points[0].value, 0); assert.equal(points.at(-1).value, 0);
            for (let i = 1; i < points.length; i++) assert.ok(points[i].time > points[i - 1].time);
            assert.ok(core.gainAt(points, duration * 0.7) > note.volume * 0.1, 'body persists through the chord');
            assert.equal(note.fmEnvelope.at(-1).time, duration);
            assert.notEqual(note.fmEnvelope[2].level, note.fmEnvelope[3].level, 'FM keeps evolving late in the block');
          }
        }
      }
      if (motion === 'chord') changes++; else revoicings++;
    }
    core.validateScore(e.snapshot(300));
  }
  assert.deepEqual([...durations].sort(), [1,2,3,4,5,6,7]);
  assert.ok(swells > 10 && changes > 50 && revoicings > changes);
});
test('persistent bell timbres and stereo positions survive rotations, changes, and return', () => {
  const e = make(42, 8), members = new Map([...e.members].map(([id,m]) => [id, { profile: m.bellProfile, pan: m.pan }]));
  const events = run(e, 300), heard = new Set();
  assert.equal(new Set([...members.values()].map(m => m.profile)).size, 8);
  assert.equal(new Set([...members.values()].map(m => m.pan)).size, 8);
  for (const event of events.filter(e => e.notes[0].kind === 'bell')) {
    heard.add(event.performer); const { production: p } = event.notes[0];
    assert.equal(p.bellProfile, members.get(event.performer).profile);
    assert.equal(p.panStart, members.get(event.performer).pan);
    assert.ok(Math.abs(p.panEnd - p.panStart) <= 0.02000001);
  }
  assert.equal(heard.size, 8);
});
test('every root setting has complete distinct voicings and a finite bass', () => {
  for (let tone = 110; tone <= 200; tone++) for (const chord of core.BLOCK_CHORDS) {
    assert.ok(core.blockVoicings(tone, chord, 4).length, `${tone} ${chord.name}`);
  }
  for (let tone = 110; tone <= 200; tone += 5) {
    const e = make(tone,4,tone); run(e,100); core.validateScore(e.snapshot(100));
    for (const n of e.events.flatMap(e=>e.notes).filter(n=>n.kind==='bass')) assert.ok(n.freq >= 41.2 && n.freq <= 100);
  }
});
test('seed replay, polling frequency, and score round-trips preserve every chord and texture', () => {
  const first = make(), second = make(), third = make();
  assert.deepEqual(run(first), run(second));
  assert.deepEqual(run(third,300,0.1), first.events);
  const saved = first.snapshot(300), clean = core.validateScore(JSON.parse(JSON.stringify(saved)));
  assert.equal(clean.version,18);
  assert.deepEqual(clean.events.map(e=>e.notes), saved.events.map(e=>e.notes));
  for (const mutate of [n=>n.fmEnvelope[1].time=-1,n=>n.fmEnvelope[2].time=0,n=>n.fmEnvelope[3].level=Infinity,
    n=>n.envelope.attack=0,n=>n.envelope.release=n.duration,n=>n.production.roomSend=10]) {
    const bad=structuredClone(saved); mutate(bad.events[0].notes[0]); assert.throws(()=>core.validateScore(bad));
  }
});
test('changing the FM stream cannot change chord selection, and late joiners wait for a boundary', () => {
  const e=make(), first=run(e,10);
  const oldEnd=e.nextAt; e.join('late',{seed:123,length:'infinite',now:10});
  for(let i=50;i<300;i++)e.plan(i/5);
  const entered=e.events.find(x=>x.performer==='late'); assert.ok(entered.at>=oldEnd);
  const twin=make(); for(const m of twin.members.values())m.rng=core.random(m.seed^99);
  run(twin,10);
  assert.deepEqual(twin.events.map(e=>[e.at,e.harmony,e.notes.map(n=>n.freq)]),first.map(e=>[e.at,e.harmony,e.notes.map(n=>n.freq)]));
});
test('Short and full Infinite exports complete, remain deterministic, and leave no missing middle', () => {
  for(const length of ['short','infinite']){
    const e=make(42,4,121,length),recipe=e.exportRecipe(),score=generate(recipe);
    assert.equal(JSON.stringify(generate(recipe)),JSON.stringify(score)); assert.equal(score.version,18);
    assert.ok(score.events.at(-1).ending); assert.ok(score.events.some(e=>e.time>60));
    if(length==='infinite') for(let minute=0;minute<29;minute++)assert.ok(score.events.some(e=>e.time>=minute*60&&e.time<(minute+1)*60));
    assert.ok(Math.max(...score.events.flatMap(e=>e.notes.map(n=>e.time+n.duration))) <= 1777);
  }
});
test('scheduler stalls never release a backlog, and finite players retain full room tails', () => {
  const e=make(42,4,121,'short');run(e,10);
  assert.equal(e.plan(40).events.length,0);
  const next=e.plan(42).events;assert.ok(next.every(e=>e.at>=42.5));
  for(let t=42.2;t<130;t+=0.2)e.plan(t);assert.equal(e.members.size,0);
  const last=e.events.at(-1);assert.ok(last.ending);
});
