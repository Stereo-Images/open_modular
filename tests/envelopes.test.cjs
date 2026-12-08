const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ensemble, bellEnvelope, prominent, validateScore } = require('../modular-core.js');

test('envelopes are reproducible, independently sampled, mostly long, and inside protected harmonic windows', () => {
  const counts = { original: 0, 'swell-short': 0, 'swell-long': 0 };
  const short = [];
  for (let seed = 0; seed < 12000; seed++) {
    const duration = 9 + (seed % 1900) / 100;
    const e = bellEnvelope(seed, duration);
    assert.deepEqual(e, bellEnvelope(seed, duration));
    counts[e.shape]++;
    assert.ok(e.attack < duration);
    assert.ok(prominent({ at: 0, duration, kind: 'bell', envelope: e }, e.attack), 'a delayed peak is still protected');
    if (e.shape === 'original') assert.equal(e.attack, 0.01);
    else assert.ok(e.attack >= 1 && e.attack <= 5);
    if (e.shape === 'swell-short') {
      assert.ok(e.decay >= 0.05 && e.decay <= 1);
      assert.ok(!prominent({ at: 0, duration, kind: 'bell', envelope: e }, e.attack + e.decay));
      short.push([(e.attack - 1) / 4, (e.decay - 0.05) / 0.95]);
    } else assert.ok(Math.abs(e.attack + e.decay - duration) < 1e-12);
  }
  for (const shape of ['original', 'swell-long']) assert.ok(counts[shape] > 4500 && counts[shape] < 5100);
  assert.ok(counts['swell-short'] > 2150 && counts['swell-short'] < 2650);
  const mean = index => short.reduce((sum, pair) => sum + pair[index], 0) / short.length;
  const x = mean(0), y = mean(1);
  assert.ok(Math.abs(x - 0.5) < 0.02 && Math.abs(y - 0.5) < 0.02);
  const covariance = short.reduce((sum, pair) => sum + (pair[0] - x) * (pair[1] - y), 0) / short.length;
  assert.ok(Math.abs(covariance) < 0.004, 'attack and short decay must not share a draw');
});

test('new composition and independent envelopes reproduce from the same seeds and membership history', () => {
  function run(tone, seed) {
    const e = new Ensemble({ seed, tone, now: 0 });
    e.join('a', { seed: seed ^ 100, now: 0, length: 'short' });
    e.join('b', { seed: seed ^ 200, now: 0, length: 'infinite' });
    e.join('c', { seed: seed ^ 300, now: 0, length: 'long' });
    const events = [];
    for (let i = 0; i <= 4500; i++) {
      const now = i / 5;
      if (i === 750) e.leave('b', now);
      if (i === 1200) e.join('d', { seed: seed ^ 400, now, length: 'infinite' });
      events.push(...e.plan(now).events);
    }
    return events;
  }
  for (const tone of [110, 121, 200]) for (const seed of [0, 42, 2882400001, 4294967295]) {
    const first = run(tone, seed);
    assert.ok(first.length > 30);
    assert.deepEqual(run(tone, seed), first);
    const bells = first.filter(e => e.notes[0].kind === 'bell');
    for (const event of bells) {
      const nearby = bells.some(other => other.performer !== event.performer && other.at <= event.at && event.at - other.at <= 5);
      if (!nearby) assert.deepEqual(event.notes[0].envelope, bellEnvelope(event.seed, event.notes[0].duration));
    }
  }
});

test('long bells bridge sparse strikes and protect the lingering room during pitch changes', () => {
  let overlaps = 0, long = 0;
  for (const seed of [0, 1, 19, 42, 0x237dd253]) {
    const e = new Ensemble({ seed, tone: 121, now: 0 });
    for (let i = 0; i < 4; i++) e.join('w' + i, { seed: (seed ^ (81 + i * 136)) >>> 0, now: 0, length: 'infinite' });
    for (let i = 0; i <= 4500; i++) e.plan(i / 5);
    const bells = e.events.filter(n => n.notes[0].kind === 'bell');
    for (let i = 0; i < bells.length; i++) {
      const event = bells[i], note = event.notes[0];
      if (note.envelope.shape === 'swell-short') continue;
      long++;
      assert.ok(note.duration >= 30 && note.duration < 60);
      assert.ok(note.envelope.decay >= 25);
      const next = bells.slice(i + 1).find(n => n.performer === event.performer);
      if (next && next.at < event.at + note.duration) overlaps++;
    }
  }
  assert.ok(overlaps / long > 0.65, 'long notes commonly carry through the next strike');
  const note = { kind: 'bell', at: 0, duration: 60, roomSeconds: 25,
    envelope: { shape: 'swell-long', attack: 5, decay: 55, curve: 'continuous' } };
  assert.ok(prominent(note, 44.99));
  assert.ok(!prominent(note, 45));
  const quick = { ...note, duration: 9, envelope: { shape: 'swell-short', attack: 5, decay: 1, curve: 'continuous' } };
  assert.ok(prominent(quick, 18.49) && !prominent(quick, 18.5));
});

test('new score envelopes round-trip exactly and malformed durations are rejected before rendering', () => {
  const e = new Ensemble({ seed: 42, tone: 121, now: 0 });
  e.join('a', { seed: 81, now: 0, length: 'infinite' });
  for (let t = 0; t < 90; t += 0.2) e.plan(t);
  const score = e.snapshot(90);
  const clean = validateScore(JSON.parse(JSON.stringify(score)));
  assert.deepEqual(clean.events.map(e => e.notes), score.events.map(e => e.notes));
  for (const envelope of [null, {}, { shape: 'other', attack: 1, decay: 1 },
    { shape: 'swell-short', attack: -1, decay: 1 }, { shape: 'swell-short', attack: 1, decay: 0 },
    { shape: 'swell-short', attack: 5.01, decay: 1, curve: 'continuous' }, { shape: 'swell-short', attack: 1, decay: 1.01 },
    { shape: 'swell-long', attack: 1, decay: NaN }, { shape: 'swell-long', attack: 1, decay: 1 },
    { shape: 'original', attack: 0.02, decay: 8.98 }]) {
    const bad = structuredClone(score);
    bad.events[0].notes[0].envelope = envelope;
    assert.throws(() => validateScore(bad), /supported/);
  }
});
