const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const core = require('../modular-core');
const pc = n => ((n % 12) + 12) % 12;
function make(Class = core.ScaleLeadOrganEnsemble, seed = 42, count = 4, tone = 121, length = 'short') {
  const e = new Class({ seed, tone, now: 0 });
  for (let i = 0; i < count; i++) e.join('w' + i, { seed: 81 + i * 136, length, now: 0 });
  return e;
}
function run(e, seconds = 130, step = .2) {
  for (let i = 0; i * step < seconds; i++) e.plan(i * step);
  return e;
}
function generate(recipe) {
  let result;
  const scope = { OpenModular: core, importScripts() {}, self: { postMessage(x) { result = x; } } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'), 'utf8'), scope);
  scope.self.onmessage({ data: recipe }); assert.ok(result.score, result.error); return result.score;
}
test('all root settings produce scale phrases with at most four repeated strikes and supported organ harmony', () => {
  let moves = 0, steps = 0, repeats = 0, skips = 0;
  for (let tone = 110; tone <= 200; tone++) for (const seed of [0, 42, 2048]) {
    const e = run(make(undefined, seed, 4, tone, 'infinite'), 300);
    core.validateScore(e.snapshot(300));
    const blocks = new Map();
    for (const event of e.events) {
      if (!blocks.has(event.block)) blocks.set(event.block, []);
      blocks.get(event.block).push(event);
    }
    let last, repeated = 0;
    for (const block of blocks.values()) {
      const bells = block.filter(e => e.notes[0].kind === 'bell');
      assert.equal(bells.length, 1);
      const bell = bells[0].notes[0], semi = Math.round(12 * Math.log2(bell.freq / tone));
      assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(semi)));
      assert.ok(bell.freq >= 220 && bell.freq <= core.BELL_CEILING);
      repeated = semi === last ? repeated + 1 : 1;
      assert.ok(repeated <= 4, `${tone}/${seed}: ${repeated} repeated notes`);
      if (last !== undefined) {
        if (semi === last) repeats++;
        else { moves++; if (Math.abs(semi - last) <= 2) steps++; else skips++; }
      }
      last = semi;
      const upper = block.filter(e => e.notes[0].kind !== 'bass');
      assert.equal(new Set(upper.map(e => pc(Math.round(12 * Math.log2(e.notes[0].freq / tone))))).size, upper.length);
      for (const event of block.filter(e => e.notes[0].kind === 'organ')) {
        const organSemi = Math.round(12 * Math.log2(event.notes[0].freq / tone));
        assert.ok(event.chordTones.slice(1).includes(pc(organSemi)));
        assert.ok(semi - organSemi >= 3);
        assert.ok(event.notes[0].freq >= core.BELL_FLOOR);
      }
    }
  }
  assert.ok(steps / moves > .7, 'most motion is by scale step');
  assert.ok(repeats > 0 && skips > 0, 'short repetitions and occasional skips remain possible');
});
test('melodic changes preserve timing, chord sequence, FM, envelope variation and organ levels; bell drops exactly 2 dB', () => {
  for (const count of [1, 2, 4, 8]) for (const seed of [0, 42, 500]) {
    const current = run(make(undefined, seed, count));
    const old = run(make(core.LeadOrganEnsemble, seed, count));
    assert.equal(current.events.length, old.events.length);
    const curves = new Set(), envelopes = new Set();
    current.events.forEach((event, i) => {
      const previous = old.events[i];
      assert.equal(event.at, previous.at); assert.equal(event.harmony, previous.harmony);
      assert.equal(event.performer, previous.performer); assert.equal(event.seed, previous.seed);
      const n = structuredClone(event.notes[0]), oldNote = previous.notes[0];
      if (n.kind === 'bell') {
        assert.ok(Math.abs(20 * Math.log10(n.volume / oldNote.volume) + 2) < 1e-12);
        curves.add(JSON.stringify(n.fmEnvelope)); envelopes.add(JSON.stringify(n.envelope));
        n.volume = oldNote.volume;
      }
      n.freq = oldNote.freq;
      assert.deepEqual(n, oldNote);
    });
    assert.ok(curves.size > 5 && envelopes.size > 5);
  }
});
test('Short, Long and Infinite melodic exports repeat exactly; live polling and saved scores agree', () => {
  for (const length of ['short', 'long', 'infinite']) {
    const e = make(undefined, 42, 4, 121, length);
    const recipe = e.exportRecipe(), score = generate(recipe);
    assert.equal(score.version, 23);
    assert.equal(JSON.stringify(generate(recipe)), JSON.stringify(score));
    assert.ok(score.events.at(-1).ending);
    assert.ok(score.events.some(e => e.time > 60));
    if (length === 'infinite') for (let minute = 0; minute < 29; minute++) {
      assert.ok(score.events.some(e => e.time >= minute * 60 && e.time < (minute + 1) * 60));
    }
    assert.equal(JSON.stringify(core.validateScore(JSON.parse(JSON.stringify(score)))), JSON.stringify(core.validateScore(score)));
  }
  const a = run(make()), b = run(make(), 130, .1);
  assert.deepEqual(a.events, b.events);
  assert.equal(JSON.stringify(core.validateScore(a.snapshot(130))), JSON.stringify(generate(a.exportRecipe())));
});
test('repetition limit survives window changes, thin passages and a scheduler stall', () => {
  const e = make(undefined, 42, 4, 121, 'infinite');
  run(e, 30); e.leave('w1', 30);
  e.join('new', { seed: 9123, length: 'short', now: 31 });
  for (let tick = 155; tick < 500; tick++) e.plan(tick / 5);
  e.plan(130);
  for (let tick = 650; tick < 1500; tick++) e.plan(tick / 5);
  let last, repeat = 0;
  for (const event of e.events.filter(e => e.notes[0].kind === 'bell')) {
    const f = event.notes[0].freq;
    repeat = f === last ? repeat + 1 : 1; last = f;
    assert.ok(repeat <= 4);
  }
  core.validateScore(e.snapshot(300));
});
test('saved format 22 and its historical recipe keep the previous performance exactly', () => {
  const scope = { module: { exports: {} } };
  vm.runInNewContext(execFileSync('git', ['show', '0cfa6f0e911f9d4239e1228ed79d5dad752958dd:modular-core.js'], { encoding: 'utf8' }), scope);
  const old = run(make(scope.module.exports.LeadOrganEnsemble));
  const saved = core.validateScore(JSON.parse(JSON.stringify(old.snapshot(130))));
  const current = run(make(core.LeadOrganEnsemble));
  assert.equal(JSON.stringify(core.validateScore(current.snapshot(130))), JSON.stringify(saved));
  assert.equal(JSON.stringify(generate(current.exportRecipe())), JSON.stringify(saved));
});
