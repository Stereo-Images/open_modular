const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const core = require('../modular-core');
const pc = n => ((n % 12) + 12) % 12;
const pitch = (e, tone = 121) => Math.round(12 * Math.log2(e.notes[0].freq / tone));
function make(seed = 42, tone = 121, count = 4, length = 'long', limit = 600, Class = core.RememberingEnsemble) {
  const e = new Class({ seed, tone, now: 0, durationLimit: limit });
  for (let i = 0; i < count; i++) e.join('w' + i, { seed: 81 + i * 136, length, now: 0 });
  return e;
}
function run(e, end = 660, step = .2) {
  for (let i = 0; i * step <= end; i++) e.plan(i * step);
  return e;
}
function generate(recipe) {
  let result;
  const scope = { OpenModular: core, importScripts() {}, self: { postMessage(x) { result = x; } } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'), 'utf8'), scope);
  scope.self.onmessage({ data: recipe });
  assert.ok(result.score, result.error); return result.score;
}
function sections(e) {
  const result = new Map();
  for (const event of e.events) {
    if (!result.has(event.section)) result.set(event.section, []);
    result.get(event.section).push(event);
  }
  return [...result.values()];
}
test('opening figure returns over different harmony and closes with thinner accompaniment', () => {
  for (const seed of [0, 42, 500, 2048]) {
    const e = run(make(seed)), spans = sections(e);
    const opening = spans[0].filter(e => e.notes[0].kind === 'bell').map(e => pitch(e));
    const returns = spans.filter(s => s[0].sectionKind === 'return');
    assert.ok(returns.length >= 3);
    let lastHarmony = spans[0][0].harmony;
    for (const span of returns) {
      assert.deepEqual(span.filter(e => e.notes[0].kind === 'bell').map(e => pitch(e)).slice(-4), opening);
      assert.notEqual(span[0].harmony, lastHarmony); lastHarmony = span[0].harmony;
      const bass = span.find(e => e.notes[0].kind === 'bass');
      assert.ok(bass && bass.at - span[0].at >= 2.2);
      assert.notEqual(pc(pitch(bass)), span[0].chordTones[0]);
    }
    const ending = spans.at(-1);
    assert.equal(ending[0].sectionKind, 'closing');
    assert.deepEqual(ending.filter(e => e.notes[0].kind === 'bell').map(e => pitch(e)).slice(-4), opening);
    assert.ok(new Set(ending.filter(e => e.notes[0].kind === 'organ').map(e => e.performer)).size <= 1);
    assert.ok(ending.every(e => !e.accent));
    assert.ok(spans.some(s => s[0].sectionKind === 'thin' && !s.some(e => e.notes[0].kind === 'bass')));
  }
});
test('harmonies bridge phrases, organ tones persist, and short runs lead into longer breaths', () => {
  const e = run(make()), spans = sections(e);
  const breathing = spans.filter(s => s[0].sectionKind === 'breathing');
  assert.ok(breathing.length >= 2);
  for (const span of breathing) {
    assert.equal(new Set(span.map(e => e.harmony)).size, 1);
    assert.equal(span.filter(e => e.phraseStart).length, 2);
    assert.ok(span.some(e => e.notes[0].kind === 'organ' && e.notes[0].duration > 12));
  }
  const bells = e.events.filter(e => e.notes[0].kind === 'bell');
  let breaths = 0;
  for (let i = 0; i < bells.length - 1; i++) {
    const gap = bells[i + 1].at - bells[i].at;
    assert.ok(bells[i].at + bells[i].notes[0].duration < bells[i + 1].at);
    if (bells[i + 1].phraseStart) { assert.ok(gap > 6); breaths++; }
  }
  assert.ok(breaths > 15);
});
test('all root settings and window counts retain bounded scale motion and distinct upper voices', () => {
  for (let tone = 110; tone <= 200; tone++) for (const count of [1, 2, 4, 8]) {
    const e = run(make(tone * 7, tone, count));
    core.validateScore(e.snapshot(660)); assert.equal(e.members.size, 0);
    let last, repeated = 0;
    const sounding = [];
    for (const event of e.events) {
      const n = event.notes[0], semi = pitch(event, tone);
      if (n.kind === 'bass') { assert.ok(n.freq >= core.BASS_FLOOR && n.freq <= 100); continue; }
      while (sounding.length && sounding[0].until <= event.at + .01) sounding.shift();
      assert.ok(sounding.every(x => pc(x.semi) !== pc(semi)), `${tone}/${count}: upper unison`);
      sounding.push({ semi, until: event.at + n.duration - (n.kind === 'organ' ? .45 : 0) });
      sounding.sort((a, b) => a.until - b.until);
      assert.ok(sounding.length <= 4);
      if (n.kind === 'bell') {
        assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(semi)));
        assert.ok(n.freq >= 220 && n.freq <= core.BELL_CEILING);
        repeated = semi === last ? repeated + 1 : 1; last = semi;
        assert.ok(repeated <= 4);
      }
    }
  }
});
test('metallic accents are occasional and sound parameters still vary with individual strikes', () => {
  const e = run(make()), bells = e.events.filter(e => e.notes[0].kind === 'bell');
  const accents = bells.filter(e => e.accent);
  assert.ok(accents.length >= 4 && accents.length < bells.length / 4);
  for (let i = 1; i < accents.length; i++) assert.ok(accents[i].at - accents[i - 1].at >= 18);
  for (const f of [n => n.envelope.body, n => n.envelope.release, n => n.volume,
    n => n.production.panEnd, n => n.production.brightness, n => n.production.strikeColor,
    n => JSON.stringify(n.fmEnvelope.map(p => p.level))])
    assert.ok(new Set(bells.map(e => f(e.notes[0]))).size > bells.length / 2);
  const levels = bells.map(e => e.notes[0].volume);
  assert.ok(Math.max(...levels) / Math.min(...levels) > 2);
  assert.ok(accents.every(e => e.notes[0].production.strikeColor >= .72));
});
test('short, long and capped infinite recipes exactly reproduce with different polling intervals', () => {
  for (const length of ['short', 'long', 'infinite']) {
    const a = make(42, 121, 4, length, 1770), recipe = a.exportRecipe();
    run(a, 1800); const b = run(make(42, 121, 4, length, 1770), 1800, .1);
    assert.deepEqual(a.events, b.events);
    assert.equal(JSON.stringify(generate(recipe)), JSON.stringify(core.validateScore(a.snapshot(1800))));
  }
});
test('new arrivals enter at a phrase note and departed lead transfers without catching up after a stall', () => {
  const e = make(42, 121, 1, 'infinite', Infinity);
  run(e, 5); e.join('new', { seed: 789, length: 'short', now: 5 });
  for (let t = 5.2; t < 17; t += .2) e.plan(t);
  assert.ok(e.events.some(x => x.performer === 'new' && x.notes[0].kind === 'organ' && x.at < 17));
  e.leave('w0', 17);
  const resumed = e.plan(140); assert.equal(resumed.events.length, 0);
  const future = e.plan(142).events; assert.ok(future.length);
  assert.ok(future.every(x => x.at >= 142.5 && x.performer === 'new'));
  core.validateScore(e.snapshot(145));
  for (let t = 145; t < 400; t += .2) e.plan(t);
  assert.equal(e.members.size, 0);
});
test('format 25 validates held notes and color while rejecting invalid fields and preserving older scores', () => {
  const score = core.validateScore(run(make()).snapshot(660)); assert.equal(score.version, 25);
  const bell = score.events.findIndex(e => e.notes[0].kind === 'bell');
  const organ = score.events.findIndex(e => e.notes[0].kind === 'organ');
  for (const mutate of [s => s.events[bell].notes[0].production.strikeColor = 1.1,
    s => s.events[organ].notes[0].envelope.swell = 2,
    s => s.events[organ].notes[0].duration = 50,
    s => s.version = 23]) { const bad = structuredClone(score); mutate(bad); assert.throws(() => core.validateScore(bad)); }
  const scope = { module: { exports: {} } };
  vm.runInNewContext(execFileSync('git', ['show', '2a47da746193a95433a43546e40ff89819440388:modular-core.js'], { encoding: 'utf8' }), scope);
  for (const name of ['ScaleLeadOrganEnsemble', 'GranularLeadOrganEnsemble']) {
    const before = run(make(42, 121, 4, 'long', 600, scope.module.exports[name]));
    const after = run(make(42, 121, 4, 'long', 600, core[name]));
    assert.equal(JSON.stringify(before.snapshot(660)), JSON.stringify(after.snapshot(660)));
  }
});
