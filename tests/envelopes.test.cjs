const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { Ensemble, bellEnvelope, validateScore } = require('../modular-core.js');

test('envelopes are reproducible, independently sampled, balanced, and inside protected harmonic windows', () => {
  const counts = { original: 0, 'swell-short': 0, 'swell-long': 0 };
  const short = [];
  for (let seed = 0; seed < 12000; seed++) {
    const duration = 9 + (seed % 1900) / 100;
    const e = bellEnvelope(seed, duration);
    assert.deepEqual(e, bellEnvelope(seed, duration));
    counts[e.shape]++;
    assert.ok(e.attack < duration / 4, 'peak precedes even the earliest own-step exception');
    if (e.shape === 'original') assert.equal(e.attack, 0.01);
    else assert.ok(e.attack >= 0.25 && e.attack <= 1);
    if (e.shape === 'swell-short') {
      assert.ok(e.decay >= 0.05 && e.decay <= 1);
      assert.ok(e.attack + e.decay < duration / 2, 'quick fade ends before the planner treats the old note as quiet');
      short.push([(e.attack - 0.25) / 0.75, (e.decay - 0.05) / 0.95]);
    } else assert.ok(Math.abs(e.attack + e.decay - duration) < 1e-12);
  }
  for (const count of Object.values(counts)) assert.ok(count > 3750 && count < 4250);
  const mean = index => short.reduce((sum, pair) => sum + pair[index], 0) / short.length;
  const x = mean(0), y = mean(1);
  assert.ok(Math.abs(x - 0.5) < 0.02 && Math.abs(y - 0.5) < 0.02);
  const covariance = short.reduce((sum, pair) => sum + (pair[0] - x) * (pair[1] - y), 0) / short.length;
  assert.ok(Math.abs(covariance) < 0.004, 'attack and short decay must not share a draw');
});

// Frozen from Stereo-Images/open b6e6acafdf3dfd01612954d8f92e1f6c99583326.
// Covers every event field (including bass, FM seeds and alignment decisions),
// with changing membership and natural endings. Only new envelope data is omitted.
const baselines = [
  [110, 0, 'f31a9379dc7df2caea146088b67318a1a68cac9a8b5a370f15fad71abda63ad6'],
  [110, 42, 'c6c6740adf8e2b03ba7b20f6fcf3338b35f468c264b3ff66ac30ede30ae85d52'],
  [110, 2882400001, '4239c2e85114b1c691d379dc4184f4e50464519116a9f9a7964b07a06e0bcfe1'],
  [110, 4294967295, '223ab7e01cc9a82b559553e65f4543dcf09f46fd93c1a99e6c590f989646c5ad'],
  [121, 0, '6bb76c945f71af208c6831aa5e61061880e7d19d0c29cd7b3eccb9c5629bdd91'],
  [121, 42, '95271114d53b074c0f23ca78aba7ffa6481b37c0d5adb663126fdfd2f19cba23'],
  [121, 2882400001, '38aae9bb431896745e2e7e40af624b082ee0ed91e11f36902c975277d1db098a'],
  [121, 4294967295, '040bbb4681fe54443e74d8ea919af301d3cb5c5da8f473925f8fac9f51838c4f'],
  [200, 0, 'a371350050ce39a1981c1b0c28bdb18941d8c9bcaa6f03cb5d980334125877d9'],
  [200, 42, 'a5e7c81c8cdace6a40a9d74a4b0618db7ed73a7685cc84aee2b58d2b13704796'],
  [200, 2882400001, 'ee00edcd57b4d341574aa2fc94850562fc030f4250ac8eb3ffeff6b852075079'],
  [200, 4294967295, 'bed8cc111bb40bdc394d99cd34b8212f588c2dfd690dd546567e2ffacaa891bf']
];
test('envelope variation preserves original harmony, notes, pulse times, endings and production', () => {
  for (const [tone, seed, hash] of baselines) {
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
    const normalized = JSON.stringify(events, (key, value) => key === 'envelope' ? undefined :
      typeof value === 'number' ? +value.toFixed(8) : value);
    assert.equal(createHash('sha256').update(normalized).digest('hex'), hash, `${tone}/${seed}`);
  }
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
    { shape: 'swell-short', attack: 1.01, decay: 1 }, { shape: 'swell-short', attack: 1, decay: 1.01 },
    { shape: 'swell-long', attack: 1, decay: NaN }, { shape: 'swell-long', attack: 1, decay: 1 },
    { shape: 'original', attack: 0.02, decay: 8.98 }]) {
    const bad = structuredClone(score);
    bad.events[0].notes[0].envelope = envelope;
    assert.throws(() => validateScore(bad), /supported/);
  }
});
