const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ensemble, validateScore, bassFloor, TAIL, prominent } = require('../modular-core.js');
const pc = n => ((n % 12) + 12) % 12;
const semi = (freq, tone) => Math.round(12 * Math.log2(freq / tone));
function make(tone = 121, seed = 42, count = 4) {
  const e = new Ensemble({ seed, tone, now: 0 });
  for (let i = 0; i < count; i++) e.join('w' + i, { seed: (seed ^ (81 + i * 136)) >>> 0, length: 'infinite', now: 0 });
  return e;
}
function run(e, end = 900) { for (let i = 0; i <= end * 5; i++) e.plan(i / 5); return e; }

test('E1-range bass is reachable at every tuning and lower octaves receive a gentle preference', () => {
  assert.equal(bassFloor(13), 41.2);
  assert.equal(bassFloor(12), 20.6);
  assert.equal(bassFloor(11), 41.2);
  assert.equal(bassFloor(9), 41.2);
  assert.equal(bassFloor(8), 65.41);
  assert.equal(bassFloor(5), 87.31);
  for (const tone of [110, 121, 150, 180, 200]) {
    const e = make(tone), options = [[0, 4, 7], [2, 5, 9], [4, 7, 11], [0, 5, 9]]
      .flatMap(upper => e.bassOptions(upper.map(semi => ({ semi })), 0));
    assert.ok(options.some(o => tone * 2 ** (o.value.semi / 12) < 50), `${tone} Hz tuning reaches below 50 Hz`);
    assert.ok(options.every(o => tone * 2 ** (o.value.semi / 12) >= 41.2));
    const low = options.find(o => options.some(other => other.value.semi === o.value.semi + 12));
    const high = options.find(o => o.value.semi === low.value.semi + 12 && o.value.family === low.value.family);
    assert.ok(low.weight > high.weight && low.weight < high.weight * 2, 'octave weighting is a preference, not an exclusive register');
  }
  const low = Math.min(...Array.from({ length: 8 }, (_, seed) => run(make(110, seed)).events)
    .flat().filter(e => e.notes[0].kind === 'bass').map(e => e.notes[0].freq));
  assert.ok(Math.abs(low - 41.20344) < 0.001, 'an ordinary performance reaches E1');
});

test('recurring organ chords define the selected harmony quietly and leave complete tails between entries', () => {
  let chords = 0, basses = 0, lowChords = 0;
  const families = new Set();
  const guides = { maj9: [0, 4, 11, 2], m9: [0, 3, 10, 2], '6/9': [0, 4, 9, 2],
    '9sus4': [0, 5, 10, 2], m11: [0, 3, 10, 5], '13sus4': [0, 5, 10, 9],
    '13': [0, 4, 10, 9], 'maj9#11': [0, 4, 11, 6, 2] };
  for (const tone of [110, 121, 150, 180, 200]) for (const seed of [0, 1, 19, 42, 0x237dd253]) {
    const e = run(make(tone, seed)), events = e.events.filter(e => e.notes[0].kind === 'bass');
    const pads = events.filter(e => e.notes.length > 1);
    basses += events.length; chords += pads.length;
    assert.ok(pads.length >= 1, 'each sampled quartet retains an organ anchor despite intentional withdrawals');
    assert.ok(pads[0].at < 60, 'the first harmonic anchor arrives early');
    let priorEnd = -Infinity;
    for (const event of pads) {
      families.add(event.bass.family);
      const notes = event.notes.slice(1), root = semi(event.notes[0].freq, tone);
      if (notes.every(n => n.freq <= 261.625)) lowChords++;
      assert.ok(event.at >= priorEnd + TAIL + 20);
      priorEnd = event.at + notes[0].duration;
      const intervals = notes.map(n => pc(semi(n.freq, tone) - root));
      assert.deepEqual(intervals.slice(0, 3), guides[event.bass.family].slice(0, 3));
      assert.equal(new Set(intervals).size, intervals.length);
      assert.ok(intervals.every(n => n === 0 || event.bass.chord.includes(pc(n + root))));
      const total = notes.reduce((v, n) => v + n.volume, 0);
      assert.ok(total >= 0.04 - 1e-12 && total <= 0.05);
      const upper = event.bass.upper.map(n => n.semi);
      for (const n of notes) {
        assert.equal(n.kind, 'organ');
        assert.ok(n.freq >= 41.2 && n.freq <= 523.25);
        assert.ok(n.duration >= 55 && n.duration <= 75);
        assert.ok(n.envelope.attack >= 8 && n.envelope.attack <= 12);
        assert.ok(n.envelope.hold >= 16 && n.envelope.hold <= 24);
        assert.ok(Math.abs(n.envelope.attack + n.envelope.hold + n.envelope.decay - n.duration) < 1e-9);
        for (const peer of [root, ...upper, ...notes.map(n => semi(n.freq, tone))]) {
          const distance = Math.abs(semi(n.freq, tone) - peer);
          if ([1, 11].includes(pc(distance))) assert.ok(distance >= 11, 'no cramped semitone in the organ voicing');
        }
      }
    }
    const score = e.snapshot(900);
    assert.deepEqual(validateScore(score).events.map(e => e.notes), score.events.map(e => e.notes));
    assert.deepEqual(run(make(tone, seed)).snapshot(900), score, 'new composition remains reproducible');
  }
  assert.ok(chords > basses * 0.25 && chords < basses * 0.8, 'organ recurs without accompanying every bass entry');
  assert.ok(lowChords >= chords * 0.75 && lowChords < chords * 0.95, 'most chords occupy the lower register, with occasional higher color');
  assert.ok(families.size >= 4, 'the anchor can describe several chord qualities');
});

test('new scores restore sounding pitches and whole-Hz roots without reinterpreting version 12', () => {
  for (const tone of [110, 111, 121, 199, 200]) assert.equal(make(tone).tone, tone);
  for (const tone of [109, 201, 121.5, NaN, Infinity, '121']) assert.throws(() => make(tone), /root/);
  const score = run(make(), 90).snapshot(90);
  assert.equal(score.version, 17);
  assert.equal(score.tone, 121);
  const ranges = { bell: [110, 415.30], bass: [41.2, 174.62], organ: [41.2, 523.25] };
  for (const [kind, [min, max]] of Object.entries(ranges)) {
    for (const freq of [min, max, min - 0.001, max + 0.001]) {
      const candidate = structuredClone(score);
      candidate.events.flatMap(e => e.notes).find(n => n.kind === kind).freq = freq;
      if (freq >= min && freq <= max) assert.doesNotThrow(() => validateScore(candidate));
      else assert.throws(() => validateScore(candidate), /supported/);
    }
  }
  assert.throws(() => validateScore({ ...score, version: 12 }), /supported/);
  const legacy = require('./fixtures/modular-v12.json');
  assert.deepEqual(validateScore(legacy).events.map(e => e.notes), legacy.events.map(e => e.notes));
});

test('saved lower-organ performances preserve chord identity, event timing, envelopes, and their musical sequence', () => {
  const before = require('./fixtures/modular-v9.json'), after = require('./fixtures/modular-v13-composition.json');
  // Node versions can round exponentiation a fraction of a nanohertz apart.
  // Keep every other event field exact when comparing the frozen composition.
  const withoutOrgan = (score, scale = 1) => score.events.map(e => ({ ...e, notes: e.notes.filter(n => n.kind !== 'organ')
    .map(n => ({ ...n, freq: Number((n.freq * scale).toFixed(9)) })) }));
  assert.deepEqual(withoutOrgan(after), withoutOrgan(before));
  const oldPads = before.events.filter(e => e.notes.length > 1), newPads = after.events.filter(e => e.notes.length > 1);
  assert.equal(newPads.length, oldPads.length);
  for (let i = 0; i < newPads.length; i++) {
    const a = newPads[i].notes.slice(1), b = oldPads[i].notes.slice(1);
    const shifts = a.map((n, j) => 12 * Math.log2(n.freq / b[j].freq));
    assert.ok(shifts.every(shift => Math.abs(shift / 12 - Math.round(shift / 12)) < 1e-9), 'only octaves change');
    assert.ok(shifts.reduce((sum, shift) => sum + shift, 0) / shifts.length <= -12 + 1e-9,
      'this ordinary chord moves down an octave on average, with safe individual spacing');
    assert.deepEqual(a.map((n, j) => ({ ...n, freq: b[j].freq, volume: n.volume * 2 })), b);
  }
  assert.deepEqual(validateScore(before).events.map(e => e.notes), before.events.map(e => e.notes));
  assert.throws(() => validateScore({ ...after, version: 9 }), /supported/, 'the lower register requires a new score version');
});

test('organ ownership protects its full fade and room, and cancellation removes a future chord lock', () => {
  const e = make();
  let event, now;
  for (let i = 0; i < 600; i++) {
    now = i / 5;
    event = e.plan(now).events.find(e => e.notes.length > 1);
    if (event) break;
  }
  assert.ok(event && event.at > now);
  const pad = event.notes[1], until = event.at + pad.duration + TAIL;
  assert.ok(e.bassLockUntil >= event.at + event.notes[0].envelope.attack + 10);
  assert.ok(e.bassLockUntil <= event.at + event.notes[0].envelope.attack + 15);
  assert.ok(e.sounding.filter(n => n.kind === 'organ').every(n => n.until === until));
  assert.ok(prominent({ kind: 'organ', at: event.at, duration: pad.duration, until }, until - 0.01));
  assert.ok(!prominent({ kind: 'organ', at: event.at, duration: pad.duration, until }, until));
  const owner = e.members.get(event.performer);
  owner.deadline = event.at + 1;
  for (let t = event.at; t < event.at + 80; t += 0.2) e.plan(t);
  assert.ok(owner.ending && owner.endAt >= until, 'a Short ending cannot truncate the owned organ');

  const cancelled = make();
  for (let i = 0; i < 600; i++) {
    now = i / 5;
    event = cancelled.plan(now).events.find(e => e.notes.length > 1);
    if (event) break;
  }
  cancelled.leave(event.performer, now);
  assert.ok(!cancelled.sounding.some(n => n.kind === 'organ' || n.kind === 'bass'));
  assert.equal(cancelled.organEntries, 0);
  assert.equal(cancelled.bassLockUntil, now);
  assert.equal(cancelled.nextOrganAt, now);
});

test('organ scores reject malformed staging, excessive gain, and invalid older-version reinterpretations', () => {
  const score = run(make(), 120).snapshot(120);
  const event = score.events.find(e => e.notes.length > 1);
  assert.ok(event);
  for (const change of [n => n.freq = 20, n => n.volume = 0.013, n => n.duration = 76,
    n => n.envelope.attack = 0, n => n.envelope.hold = 25, n => n.envelope.decay = 0]) {
    const bad = structuredClone(score);
    change(bad.events.find(e => e.notes.length > 1).notes[1]);
    assert.throws(() => validateScore(bad), /supported/);
  }
  assert.throws(() => validateScore({ ...score, version: 8 }), /supported/);
  const bass = structuredClone(event);
  bass.notes = [bass.notes[0]]; bass.notes[0].freq = 41.2;
  const low = { ...score, events: [bass] };
  assert.equal(validateScore(low).events[0].notes[0].freq, 41.2);
  assert.throws(() => validateScore({ ...low, version: 8 }), /supported/);
});
