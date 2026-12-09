const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ensemble, bellEnergy, estimatedLevel, bellGainPoints, gainAt, pivotProbability,
  HARMONIC_LEVEL, MIN_RESTRIKE, MAX_FOREGROUND, validateScore, TAIL } = require('../modular-core.js');
const pc = n => ((n % 12) + 12) % 12;
const semi = (event, tone = 121) => Math.round(12 * Math.log2(event.notes[0].freq / tone));

function make(count = 4, seed = 42, tone = 121) {
  const e = new Ensemble({ seed, tone, now: 0 });
  for (let i = 0; i < count; i++) e.join(`w${i}`, { seed: (seed ^ (81 + i * 136)) >>> 0, now: 0, length: 'infinite' });
  return e;
}
function run(e, end = 600, step = 0.2, horizon = 2.5) {
  for (let i = 0; i <= Math.round(end / step); i++) e.plan(i * step, i * step + horizon);
  return e.events.filter(e => e.at <= end);
}

test('pivot pressure grows by chord age and event count, while freezes and resolutions take precedence', () => {
  const s = { startedAt: 10, moveCount: 0, developQuota: 4, upperFreezeUntil: 10, suspension: null };
  assert.equal(pivotProbability(s, 20), 0.04);
  assert.ok(pivotProbability(s, 42) > 0.4);
  assert.equal(pivotProbability(s, 50), 1);
  assert.equal(pivotProbability({ ...s, moveCount: 8 }, 20), 1);
  assert.equal(pivotProbability({ ...s, upperFreezeUntil: 100 }, 50), 0);
  assert.equal(pivotProbability({ ...s, suspension: { performer: 'w0' } }, 50), 0);
});

test('shared gain descriptions protect five-second attacks and estimate the room after the dry envelope', () => {
  const note = { kind: 'bell', volume: 0.2, duration: 60,
    envelope: { shape: 'swell-long', attack: 5, decay: 55, curve: 'continuous' } };
  const points = bellGainPoints(note, 0.1), energy = bellEnergy(note, 81);
  assert.equal(gainAt(points, 5), 0.1);
  assert.ok(Math.abs(gainAt(points, 2.5) - 0.05005) < 1e-12);
  assert.ok(estimatedLevel(energy, 5) > 0.999);
  assert.ok(energy.foreground[0][0] > 1 && energy.foreground[0][0] < 1.2);
  assert.ok(energy.foreground[0][1] > 5);
  const short = { ...note, duration: 9, envelope: { shape: 'swell-short', attack: 5, decay: 0.05, curve: 'continuous' } };
  const tail = bellEnergy(short, 81);
  assert.ok(estimatedLevel(tail, 6) > 0, 'a quick dry fade still has a room tail');
  assert.equal(estimatedLevel(tail, 5.05 + 25), 0);
  for (const value of tail.levels) assert.ok(Number.isFinite(value) && value >= 0);
});

test('one reserved handoff lands within one to three seconds of a one-tail floor and survives repeated reviews', () => {
  const e = make(2), member = e.members.get('w0');
  const first = e.makeEvent(member, 3, e.draftBell(member, 3, 'handoff'));
  assert.ok(first);
  e.reserveHandoff(4);
  const pending = e.pendingHandoff;
  assert.ok(pending && pending.memberId === 'w1');
  const arrival = pending.at + pending.draft.energy.foreground[0][0];
  assert.ok(arrival >= 5 && arrival <= 7);
  assert.notEqual(pending.draft.note.envelope.shape, 'swell-short');
  e.reserveHandoff(4.1); e.reserveHandoff(4.2);
  assert.equal(e.pendingHandoff, pending);
  e.leave(pending.memberId, 4.2);
  assert.equal(e.pendingHandoff, null, 'leaving cancels the reserved event');
});

test('foreground reservations account for future peaks and never admit a fourth bell', () => {
  let entries = 0, responses = 0;
  for (const count of [1, 2, 4, 8]) for (const seed of [0, 1, 8, 42, 0x237dd253]) {
    const e = make(count, seed), events = run(e), bells = events.filter(e => e.notes[0].kind === 'bell');
    const profiles = bells.map(e => ({ at: e.at, energy: bellEnergy(e.notes[0], e.seed) }));
    const edges = profiles.flatMap(n => n.energy.foreground.flatMap(([a, b]) => [[n.at + a, 1], [n.at + b, -1]]))
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let bright = 0;
    for (const [, delta] of edges) { bright += delta; assert.ok(bright <= MAX_FOREGROUND); }
    for (let t = 10; t < 590; t += 0.5) {
      const support = Math.max(0, ...profiles.filter(n => n.at <= t && t - n.at < 85)
        .map(n => estimatedLevel(n.energy, t - n.at)));
      assert.ok(support >= HARMONIC_LEVEL, `no supporting tail: ${count}/${seed} at ${t}`);
    }
    for (const event of bells) {
      entries++;
      if (event.trigger === 'response') {
        responses++;
        assert.equal(event.notes[0].envelope.shape, 'swell-long');
        assert.ok(bells.some(old => old.performer !== event.performer && old.notes[0].envelope.shape === 'original' &&
          event.at - old.at >= 2 - 1e-9 && event.at - old.at <= 4 + 1e-9));
      }
    }
    assert.equal(validateScore(e.snapshot(600)).version, 17);
  }
  assert.ok(entries > 1000 && responses > 10);
});

test('conductor choices do not depend on worker polling or lookahead chunk sizes', () => {
  const expected = run(make(8), 600, 0.1, 2.5);
  assert.deepEqual(run(make(8), 600, 0.2, 2.5), expected);
  assert.deepEqual(run(make(8), 600, 0.1, 1.5), expected);
  assert.deepEqual(run(make(8), 600, 0.2, 4), expected);
});

test('single-voice slides move by a step, register rotations by an octave, and suspensions resolve on the next own entry', () => {
  let slides = 0, rotations = 0, resolutions = 0;
  for (let seed = 0; seed < 30; seed++) {
    const e = make(4, seed), events = run(e, 900), previous = new Map(), suspended = new Map();
    for (const event of events.filter(e => e.notes[0].kind === 'bell')) {
      const pitch = semi(event), old = previous.get(event.performer);
      assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(pitch)), 'upper movement remains diatonic');
      if (event.motion === 'slide') { slides++; assert.ok([1, 2].includes(Math.abs(pitch - old))); }
      if (event.motion === 'register') { rotations++; assert.equal(Math.abs(pitch - old), 12); }
      if (suspended.has(event.performer)) {
        assert.equal(event.motion, 'resolve');
        assert.equal(pitch, suspended.get(event.performer));
        suspended.delete(event.performer); resolutions++;
      }
      if (event.motion === 'suspend') {
        assert.equal(suspended.size, 0, 'only one unresolved suspension at a time');
        suspended.set(event.performer, old);
      }
      previous.set(event.performer, pitch);
    }
  }
  assert.ok(slides > 100 && rotations > 100 && resolutions > 5, JSON.stringify({slides,rotations,resolutions}));
});

test('bass reframings preserve held pitches through the peak and freeze, while compatible later movement remains possible', () => {
  let laterMoves = 0, basses = 0;
  for (const seed of [0, 1, 8, 42]) {
    const e = make(4, seed), events = run(e, 900);
    for (const bass of events.filter(e => e.notes[0].kind === 'bass')) {
      basses++;
      const peak = bass.at + bass.notes[0].envelope.attack, until = bass.bass.freezeUntil;
      assert.ok(until >= peak + 10 && until <= peak + 15);
      const bells = events.filter(e => e.notes[0].kind === 'bell' && e.at > bass.at);
      for (const event of bells.filter(e => e.at < until)) {
        assert.equal(semi(event), bass.bass.upper.find(n => n.performer === event.performer).semi);
      }
      laterMoves += bells.filter(e => e.at >= until && e.at < bass.at + 28 + TAIL &&
        ['register', 'develop', 'slide'].includes(e.motion)).length;
    }
  }
  assert.ok(basses > 20 && laterMoves > 10);
});

test('borrowed roots are confined to the home open fifth and cannot recur within three minutes', () => {
  const e = make(0), fifth = [{ semi: 0 }, { semi: 7 }];
  const roots = e.bassOptions(fifth, 0).filter(o => o.value.borrowed);
  assert.ok(roots.length && roots.every(o => pc(o.value.semi) === 8));
  for (const pitches of [[2, 9], [0, 4, 7], [0, 2]])
    assert.ok(e.bassOptions(pitches.map(semi => ({ semi })), 0).every(o => !o.value.borrowed));
  e.chordState.lastBorrowedAt = 10;
  for (let i = 0; i < 100; i++) assert.ok(!e.chooseBass(fifth, 189.99).borrowed);
  assert.ok(Array.from({ length: 200 }, () => e.chooseBass(fifth, 190)).some(b => b.borrowed));
});

test('unsafe pivots retain the old chord and never bypass a sustaining organ or a reserved resolution', () => {
  const e = make(2), a = e.members.get('w0'), b = e.members.get('w1');
  a.lastSemi = 4; b.lastSemi = 7;
  e.chordState.chordTones = [0, 4, 7];
  e.sounding.push({ kind: 'organ', semi: 4, at: 0, duration: 60, until: 85, bassChord: [0, 4, 7] });
  assert.equal(e.safePitch(a, 5, 10, [0, 5, 7]), false);
  e.chordState.suspension = { performer: 'w0', neighborPc: 2, resolveToSemi: 4 };
  assert.equal(e.safePitch(b, 16, 10), false, 'another player cannot occupy the resolution pitch class');
});

test('Short finishes on its final held or resolved pitch and preserves every owned tail', () => {
  const e = make(2); e.members.get('w0').deadline = 60;
  const events = run(e, 240), own = events.filter(e => e.performer === 'w0' && e.notes[0].kind === 'bell');
  const last = own.at(-1);
  assert.ok(last.ending && last.at >= 60);
  assert.ok(['hold', 'resolve'].includes(last.motion));
  assert.equal(last.notes[0].duration, 45);
  assert.ok(!e.members.has('w0') && e.members.has('w1'));
  for (let i = 1; i < own.length; i++) assert.ok(own[i].at - own[i - 1].at >= MIN_RESTRIKE - 1e-9);
});
