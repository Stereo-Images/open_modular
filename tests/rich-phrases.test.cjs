const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const core = require('../modular-core');
const pc = x => ((x % 12) + 12) % 12;
const pitch = (e, tone = 121) => Math.round(12 * Math.log2(e.notes[0].freq / tone));
function make(Class = core.RichPhraseEnsemble, seed = 42, tone = 121, count = 4, length = 'long', limit = 600) {
  const e = new Class({ seed, tone, now: 0, durationLimit: limit });
  for (let i = 0; i < count; i++) e.join('w' + i, { seed: 81 + i * 136, length, now: 0 });
  return e;
}
function run(e, end = 660, step = .2) { for (let i = 0; i * step <= end; i++) e.plan(i * step); return e; }
function upperAt(e, at) {
  return e.events.filter(x => x.notes[0].kind !== 'bass' && x.at <= at + 1e-8 &&
    x.at + x.notes[0].duration - (x.notes[0].kind === 'organ' ? .45 : 0) > at + 1e-7);
}
function coverage(Class) {
  let full = 0, guides = 0, color = 0;
  for (const seed of [0, 42, 500]) {
    const e = run(make(Class, seed));
    for (const event of e.events.filter(e => e.notes[0].kind === 'bell')) {
      const pitches = upperAt(e, event.at).map(e => pc(pitch(e)));
      if (pitches.length !== 4) continue;
      full++;
      if ([event.chordTones[1], event.chordTones[3]].every(n => pitches.includes(n))) guides++;
      if (pitches.includes(event.chordTones[4])) color++;
    }
  }
  return { guide: guides / full, color: color / full };
}
test('richer accompaniment restores defining chord tones without sacrificing extensions', () => {
  const previous = coverage(core.ScaleLeadOrganEnsemble), soft = coverage(core.RememberingEnsemble), rich = coverage(core.RichPhraseEnsemble);
  assert.ok(rich.guide > soft.guide + .1);
  assert.ok(rich.guide >= previous.guide);
  assert.ok(rich.color > .85);
  const e = run(make()), organs = e.events.filter(e => e.notes[0].kind === 'organ' && !['thin', 'closing'].includes(e.sectionKind));
  assert.ok(organs.every(e => e.notes[0].volume >= .010 && e.notes[0].volume <= .012));
  assert.ok(organs.some(e => e.notes[0].duration > 15), 'selected common tones still sustain');
});
test('harmonies and finite endings fit whole 4/4 bars while the melody keeps flexible timing', () => {
  for (const seed of [0, 42, 500]) {
    const e = make(undefined, seed), spans = [];
    let section = -1;
    for (let t = 0; t < 3300; t++) {
      e.plan(t / 5);
      if (e.section && section !== e.section.index) {
        section = e.section.index;
        spans.push(...e.section.harmonicSpans.map(s => ({ ...s, start: e.section.start, kind: e.section.kind })));
      }
    }
    assert.equal(e.state().tempo, 90); assert.equal(e.state().meter, '4/4');
    assert.ok(spans.length >= 28);
    for (const s of spans) {
      for (const time of [s.start - e.origin + s.offset, s.end - s.offset])
        assert.ok(Math.abs(time / core.PHRASE_BAR - Math.round(time / core.PHRASE_BAR)) < 1e-6);
    }
    assert.ok(spans.some(s => s.kind === 'breathing' && s.end - s.offset > 25));
    const bells = e.events.filter(x => x.notes[0].kind === 'bell');
    assert.ok(bells.some(x => Math.abs((x.at - e.origin) / (60 / core.PHRASE_BPM) - Math.round((x.at - e.origin) / (60 / core.PHRASE_BPM))) > .1));
    assert.deepEqual(bells.filter(x => x.sectionKind === 'closing').map(x => pitch(x)).slice(-4), bells.slice(0, 4).map(x => pitch(x)));
    assert.equal(e.members.size, 0);
  }
});
test('every root and ensemble size preserves upper separation, short runs and bounded repetitions', () => {
  for (let tone = 110; tone <= 200; tone++) for (const count of [1, 2, 4, 8]) {
    const e = run(make(undefined, tone * 7, tone, count));
    core.validateScore(e.snapshot(660)); assert.equal(e.members.size, 0);
    let last, repeats = 0, bellEnd = -Infinity;
    for (const event of e.events) {
      const n = event.notes[0];
      if (n.kind === 'bass') { assert.ok(n.freq >= core.BASS_FLOOR && n.freq <= 100); continue; }
      const sounding = upperAt(e, event.at), pcs = sounding.map(x => pc(pitch(x, tone)));
      assert.ok(sounding.length <= 4); assert.equal(new Set(pcs).size, pcs.length, `${tone}/${count}/${event.at}`);
      if (n.kind === 'bell') {
        assert.ok(event.at > bellEnd); bellEnd = event.at + n.duration;
        const p = pitch(event, tone); repeats = last === p ? repeats + 1 : 1; last = p;
        assert.ok(repeats <= 4); assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(p)));
      }
    }
  }
});
test('new recipes reproduce at different polling rates and old format 25 remains frozen', () => {
  for (const length of ['short', 'long', 'infinite']) {
    const a = make(undefined, 42, 121, 4, length, 1770), recipe = a.exportRecipe(); run(a, 1800);
    assert.deepEqual(a.events, run(make(undefined, 42, 121, 4, length, 1770), 1800, .1).events);
    let result;
    const scope = { OpenModular: core, importScripts() {}, self: { postMessage(x) { result = x; } } };
    vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'), 'utf8'), scope);
    scope.self.onmessage({ data: recipe }); assert.ok(result.score, result.error);
    assert.equal(result.score.version, 26);
    assert.equal(JSON.stringify(result.score), JSON.stringify(core.validateScore(a.snapshot(1800))));
  }
  const scope = { module: { exports: {} }, structuredClone };
  vm.runInNewContext(execFileSync('git', ['show', 'fedf8561a615707be76861b45c7f4393060b9049:modular-core.js'], { encoding: 'utf8' }), scope);
  assert.equal(JSON.stringify(run(make(scope.module.exports.RememberingEnsemble)).snapshot(660)),
    JSON.stringify(run(make(core.RememberingEnsemble)).snapshot(660)));
});
test('membership changes and a scheduler stall finish cleanly without a burst of missed notes', () => {
  const e = make(undefined, 42, 121, 1, 'short', 600); run(e, 5);
  e.join('late', { seed: 777, length: 'short', now: 5 });
  for (let t = 26; t < 90; t++) e.plan(t / 5);
  assert.ok(e.events.some(x => x.performer === 'late' && x.at < 18));
  e.leave('w0', 18); assert.deepEqual(e.plan(140).events, []);
  assert.ok(e.plan(142).events.every(e => e.at >= 142.5));
  for (let t = 145; t < 400; t += .2) e.plan(t);
  assert.equal(e.members.size, 0); core.validateScore(e.snapshot(400));
});
