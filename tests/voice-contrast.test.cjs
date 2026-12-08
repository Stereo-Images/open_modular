const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ensemble, TAIL, ENVELOPE_CONTRAST_WINDOW, bellEnvelope, validateScore } = require('../modular-core.js');
const pc = (freq, tone) => ((Math.round(12 * Math.log2(freq / tone)) % 12) + 12) % 12;
const span = n => n.envelope.shape === 'swell-short' ? n.envelope.attack + n.envelope.decay : n.duration;

function performance(seed, tone = 121, count = 4, changes = false) {
  const ensemble = new Ensemble({ seed, tone, now: 0 });
  for (let i = 0; i < count; i++) ensemble.join('w' + i, {
    seed: (seed ^ (81 + i * 136)) >>> 0, now: 0, length: changes && i === 0 ? 'short' : 'infinite'
  });
  for (let i = 0; i <= 4500; i++) {
    if (changes && i === 1000) ensemble.leave('w1', i / 5);
    if (changes && i === 1250) ensemble.join('new', { seed: seed ^ 799, now: i / 5, length: 'infinite' });
    ensemble.plan(i / 5);
  }
  return ensemble.events;
}

test('bell pitch classes stay owned through old decays, endings, rotations, and complete room tails', () => {
  let overlaps = 0, changes = 0;
  // Seeds 7, 22, and 25 formerly reused another player's still-ringing pitch.
  for (const tone of [110, 121, 200]) for (let seed = 0; seed < 30; seed++) {
    const bells = performance(seed, tone, seed % 3 === 0 ? 8 : 4, seed % 2 === 0)
      .filter(e => e.notes[0].kind === 'bell');
    let ringing = [];
    for (const event of bells) {
      const note = event.notes[0];
      changes += event.motion === 'alignment';
      ringing = ringing.filter(old => old.until > event.at);
      for (const old of ringing.filter(old => old.performer !== event.performer)) {
        overlaps++;
        assert.notEqual(pc(note.freq, tone), pc(old.freq, tone),
          `seed ${seed}, ${tone} Hz: ${event.performer} doubles ${old.performer} at ${event.at}`);
      }
      ringing.push({ ...note, performer: event.performer, until: event.at + span(note) + TAIL });
    }
  }
  assert.ok(overlaps > 10000, 'exercise real overlap rather than avoiding it through silence');
  assert.ok(changes > 40, 'harmonic changes remain possible while tails retain pitch ownership');
});

test('nearby players use contrasting gestures, with distinct rises when both are long swells', () => {
  let pairs = 0, longPairs = 0;
  for (let seed = 0; seed < 30; seed++) {
    const events = performance(seed), bells = events.filter(e => e.notes[0].kind === 'bell');
    for (let i = 0; i < bells.length; i++) for (let j = i - 1; j >= 0; j--) {
      const a = bells[i], b = bells[j];
      if (a.at - b.at > ENVELOPE_CONTRAST_WINDOW) break;
      if (a.performer === b.performer) continue;
      pairs++;
      const x = a.notes[0].envelope, y = b.notes[0].envelope;
      if (x.shape !== y.shape) continue;
      assert.equal(x.shape, 'swell-long', 'nearby players never both use a struck or quick-fade gesture');
      assert.ok(Math.abs(x.attack - y.attack) >= 1 - 1e-9);
      longPairs++;
    }
    const score = { format: 'open-modular', version: 14, seed, tone: 121,
      events: events.map(({ at, ...e }) => ({ ...e, time: at })) };
    assert.deepEqual(validateScore(score).events.map(e => e.notes), score.events.map(e => e.notes));
    if (seed < 3) assert.deepEqual(performance(seed), events, 'seed and membership replay reproduce every choice');
  }
  assert.ok(pairs > 1000 && longPairs > 100);
});

test('envelope contrast preserves musical random draws and uses the remaining attack range uniformly', () => {
  const make = () => {
    const e = new Ensemble({ seed: 42, tone: 121, now: 0 });
    e.join('a', { seed: 81, length: 'infinite', now: 0 });
    e.join('b', { seed: 217, length: 'infinite', now: 0 });
    e.members.get('a').lastSemi = 0; e.members.get('b').lastSemi = 7;
    return e;
  };
  const a = make(), b = make(), first = a.makeEvent(a.members.get('a'), 3);
  b.sounding.push({ kind: 'bell', performer: 'b', semi: 7, at: 2, until: 60,
    duration: 40, brightness: 0, envelope: { ...first.notes[0].envelope } });
  const second = b.makeEvent(b.members.get('a'), 3);
  assert.equal(second.seed, first.seed);
  assert.equal(second.at, first.at);
  assert.equal(second.notes[0].freq, first.notes[0].freq);
  assert.notDeepEqual(second.notes[0].envelope, first.notes[0].envelope);
  for (const name of ['rng', 'melodyRng', 'spaceRng', 'mixRng'])
    assert.equal(a.members.get('a')[name](), b.members.get('a')[name](), name);
  assert.equal(a.members.get('a').nextStrikeAt, b.members.get('a').nextStrikeAt);
  // Three neighboring gestures force a long swell into [1, 2] or [4, 5].
  const neighbors = [{ shape: 'original' }, { shape: 'swell-short' }, { shape: 'swell-long', attack: 3 }];
  let low = 0, sum = 0;
  for (let seed = 0; seed < 6000; seed++) {
    const env = bellEnvelope(seed, 45, neighbors);
    assert.equal(env.shape, 'swell-long');
    assert.ok(env.attack >= 1 && env.attack <= 5 && Math.abs(env.attack - 3) >= 1);
    const normalized = env.attack <= 2 ? env.attack - 1 : env.attack - 3;
    low += env.attack <= 2; sum += normalized;
  }
  assert.ok(low > 2800 && low < 3200);
  assert.ok(Math.abs(sum / 6000 - 1) < 0.04);
});
