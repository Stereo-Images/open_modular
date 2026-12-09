const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Ensemble, validateScore, TAIL, BASS_FLOOR, MAX_BELL_ATTACKS, prominent, MIN_RESTRIKE } = require('../modular-core.js');
const pc = n => ((n % 12) + 12) % 12;
const semi = (freq, tone) => Math.round(12 * Math.log2(freq / tone));
const soundDuration = n => n.envelope?.shape === 'swell-short' ? n.envelope.attack + n.envelope.decay : n.duration;
function make(count = 3, seed = 42, tone = 121) {
  const e = new Ensemble({ seed, tone, now: 0 });
  for (let i = 0; i < count; i++) e.join('w' + i, { seed: (seed ^ (81 + i * 136)) >>> 0, length: 'infinite', now: 0 });
  return e;
}
function run(e, end = 900, step = 0.2) {
  const events = [];
  for (let i = 0; i <= Math.round(end / step); i++) {
    events.push(...e.plan(i * step).events);
    const held = e.state().members.filter(m => m.frequency !== null && !m.ending);
    assert.ok(held.length <= 4);
    assert.equal(new Set(held.map(m => pc(semi(m.frequency, e.tone)))).size, held.length,
      'active upper players never share a pitch class, even an octave apart');
  }
  return events.filter(n => n.at <= end);
}

test('upper triads admit contrasting diatonic roots and repeated bass entries choose a different root', () => {
  const e = make(0);
  const upper = [0, 4, 7].map(semi => ({ semi }));
  const options = e.bassOptions(upper, 0);
  assert.deepEqual([...new Set(options.map(o => pc(o.value.semi)))].sort((a,b) => a-b), [2, 5, 9]);
  for (let i = 0; i < 225; i++) {
    const bass = e.chooseBass(upper);
    assert.ok(!bass.borrowed);
    assert.notEqual(pc(bass.semi), e.lastBassSemi === null ? null : pc(e.lastBassSemi));
    assert.ok(bass.semi < 0);
    e.lastBassSemi = bass.semi;
  }
});

test('extended upper voicings admit full ninths and several contrasting bass interpretations', () => {
  const e = make(0, 42, 132);
  const majorNinth = e.bassOptions([4, 7, 11, 14].map(semi => ({ semi })), 0);
  assert.ok(majorNinth.some(o => pc(o.value.semi) === 0 && o.value.family === 'maj9'));
  const upper = [0, 4, 7, 11].map(semi => ({ semi }));
  const options = e.bassOptions(upper, 0);
  for (const [root, family] of [[9, 'm9'], [5, 'maj9#11'], [2, '13sus4']])
    assert.ok(options.some(o => pc(o.value.semi) === root && o.value.family === family), `${root}/${family}`);
  const close = make(0).bassOptions([11, 16].map(semi => ({ semi })), 0).filter(o => pc(o.value.semi) === 5);
  assert.ok(close.length && close.every(o => 11 - o.value.semi >= 18), 'a sharp eleventh needs real register separation');
});

test('full quartets alternate with sustained thinner passages after outgoing tails finish', () => {
  const limits = new Set();
  let completeNinths = 0;
  for (const count of [4, 8]) for (const seed of [0, 1, 2, 3, 4, 5]) {
    const e = make(count, seed), passages = [];
    for (let i = 0; i <= 4500; i++) {
      const before = e.textureLimit;
      e.plan(i / 5);
      limits.add(e.textureLimit);
      if (e.textureLimit !== before && e.textureLimit < 4) {
        const settled = e.barePassage.clearAt, until = e.nextTexture;
        assert.ok(Math.abs(until - settled - 10)<1e-8);
        passages.push({ settled, until, limit: e.textureLimit });
      }
    }
    assert.ok(passages.length >= 2);
    const bells = e.events.filter(n => n.notes[0].kind === 'bell');
    for (const passage of passages) for (let at = passage.settled + 1; at < Math.min(passage.until, 900); at += 5) {
      const ringing = bells.filter(n => n.at <= at && n.at + soundDuration(n.notes[0]) + TAIL > at);
      assert.ok(new Set(ringing.map(n => n.performer)).size <= passage.limit, 'thinning lasts after the actual audio tails');
      assert.ok(bells.filter(n=>n.at>=passage.settled&&n.at<passage.until).every(n=>n.notes[0].volume<=0.2),'exposed bells retain ensemble levels');
      assert.ok(!e.events.some(n=>n.notes[0].kind==='bass'&&n.at<=at&&n.notes.some(note=>n.at+note.duration+TAIL>at)), 'the ten-second passage has no bass or organ tail');
    }
    const basses = e.events.filter(n => n.notes[0].kind === 'bass' && n.bass.upper.length === 4);
    assert.ok(basses.length, 'four upper players can sound with bass, without a fifth window');
    for (const b of basses) {
      const root = semi(b.notes[0].freq, e.tone), intervals = b.bass.upper.map(n => pc(n.semi - root));
      if (intervals.includes(2) && intervals.includes(7) &&
          ((intervals.includes(4) && intervals.includes(11)) || (intervals.includes(3) && intervals.includes(10)))) completeNinths++;
    }
  }
  assert.deepEqual([...limits].sort(), [2, 4]);
  assert.ok(completeNinths >= 10, `generated performances actually realize full major/minor ninths: ${completeNinths}`);
});

test('borrowed flat-six roots occur occasionally only under an open fifth with a safely spaced seventh', () => {
  const e = make(0), fifth = [{ semi: 0 }, { semi: 7 }];
  const borrowed = e.bassOptions(fifth, 0).filter(o => o.value.borrowed);
  assert.ok(borrowed.length);
  assert.ok(borrowed.every(o => pc(o.value.semi) === 8 && 7 - o.value.semi >= 11));
  let count = 0;
  for (let i = 0; i < 2000; i++) if (e.chooseBass(fifth)?.borrowed) count++;
  assert.ok(count > 150 && count < 250, `borrowed rate ${count}/2000`);
  for (const upper of [[0, 4], [0, 4, 7], [0, 2], [0, 1]])
    assert.ok(e.bassOptions(upper.map(semi => ({ semi })), 0).every(o => !o.value.borrowed));
});

test('seeded ensembles remain distinct, sparse, and stable through delayed bass blooms and full tails', () => {
  let bassCount = 0, borrowedCount = 0;
  for (const tone of [110, 121, 200]) for (const seed of [1, 2, 5, 19, 30, 42, 66, 70, 0x237dd253]) for (const count of [2, 3, 4, 8]) {
    const e = make(count, seed, tone), events = run(e);
    const bells = events.filter(n => n.notes[0].kind === 'bell');
    const basses = events.filter(n => n.notes[0].kind === 'bass');
    assert.ok(bells.length >= 30 && bells.length <= 240);
    if (count === 8) assert.equal(new Set(bells.map(n => n.performer)).size, 8, 'every waiting player gets a turn');
    const last = new Map();
    for (const event of bells) {
      const before = last.get(event.performer);
      if (before !== undefined) assert.ok(event.at - before >= MIN_RESTRIKE - 1e-8, 'upper pulses leave breathing room');
      last.set(event.performer, event.at);
      const ringing = bells.filter(old => old.at <= event.at && old.at + soundDuration(old.notes[0]) + TAIL > event.at);
      assert.ok(new Set(ringing.map(n => n.performer)).size <= 4, 'rotations wait for outgoing reverb tails');
      assert.ok(bells.filter(n => n.at > event.at - 60 && n.at <= event.at).length <= MAX_BELL_ATTACKS);
    }
    for (const bass of basses) {
      bassCount++;
      borrowedCount += Number(bass.bass.borrowed);
      const note = bass.notes[0], root = pc(semi(note.freq, tone));
      assert.ok(bass.at - bass.bass.settledSince >= 15 - 1e-8);
      assert.ok(note.freq >= BASS_FLOOR && note.freq <= 174.62);
      assert.ok(note.volume >= 0.16 && note.volume <= 0.22);
      assert.ok(note.envelope.attack >= 3 && note.envelope.attack <= 4);
      assert.ok(bass.bass.upper.every(n => pc(n.semi) !== root && n.semi > semi(note.freq, tone)));
      for (const upper of bass.bass.upper) {
        const prior = bells.filter(n => n.performer === upper.performer && n.at <= bass.at).at(-1);
        assert.equal(semi(prior.notes[0].freq, tone), upper.semi);
      }
      const locked = bells.filter(n => n.at >= bass.at && n.at < bass.bass.freezeUntil);
      for (const upper of locked) {
        assert.equal(upper.notes[0].freq, tone * 2 ** (bass.bass.upper.find(n => n.performer === upper.performer).semi / 12),
          'upper pitches remain fixed through the bass swell and its 10–15 second freeze');
        assert.ok(!upper.alignment);
      }
      assert.ok(!basses.some(other => other !== bass && other.at > bass.at && other.at < bass.at + note.duration + TAIL));
    }
    const score = e.snapshot(900);
    assert.equal(score.version, 17);
    assert.deepEqual(validateScore(JSON.parse(JSON.stringify(score))).events.map(e => e.notes), score.events.map(e => e.notes));
  }
  assert.ok(bassCount > 100);
  assert.ok(borrowedCount > 0);
});

test('five-second peaks remain protected after the old halfway boundary', () => {
  const long = { kind: 'bell', at: 0, duration: 9, envelope: { shape: 'swell-long', attack: 5, decay: 4, curve: 'continuous' } };
  const short = { kind: 'bell', at: 0, duration: 9, envelope: { shape: 'swell-short', attack: 5, decay: 1, curve: 'continuous' } };
  assert.ok(prominent(long, 5) && prominent(long, 6.99));
  assert.ok(!prominent(long, 7));
  assert.ok(prominent(short, 5.99) && !prominent(short, 6));
});

test('joint harmonic planning leaves room for every player in a quartet', () => {
  for (const tone of [110, 121, 150, 180, 200]) for (let seed = 0; seed < 200; seed++) {
    const e = make(4, seed, tone);
    for (let i = 0; i < 225; i++) e.plan(i / 5);
    assert.equal(new Set(e.events.filter(n => n.notes[0].kind === 'bell').map(n => n.performer)).size, 4, `${tone}/${seed}`);
  }
});

test('rotations and delayed bass stay deterministic across scheduler polling intervals', () => {
  assert.deepEqual(run(make(8, 0x237dd253), 900, 0.1), run(make(8, 0x237dd253), 900, 0.2));
});

test('late joiners wait during a bass bloom and natural endings never cut off their owned bass tail', () => {
  const e = make(3);
  let firstBass;
  for (let t = 0; t < 180; t += 0.2) {
    firstBass = e.plan(t).events.find(n => n.notes[0].kind === 'bass');
    if (firstBass) break;
  }
  assert.ok(firstBass);
  const at = firstBass.at, owner = e.members.get(firstBass.performer);
  e.join('late', { seed: 19, length: 'short', now: at + 1 });
  assert.equal(e.state().members.find(n => n.id === 'late').role, 'Resting');
  assert.equal(e.members.get('late').deadline, Infinity, 'a queued Short starts its length when its turn begins');
  owner.deadline = at + 1;
  let endAt;
  for (let t = at + 1; t < at + 60; t += 0.2) {
    e.plan(t);
    if (owner.ending) { endAt = owner.endAt; break; }
  }
  assert.ok(endAt >= at + 28 + TAIL);
});

test('version-15 bass-only scores validate strictly and old bass rendering remains intact', () => {
  const e = make(3); run(e, 180);
  const score = e.snapshot(180), bass = score.events.find(n => n.notes[0].kind === 'bass');
  assert.ok(bass);
  for (const version of [6, 7]) {
    const saved = require('./fixtures/modular-v8.json');
    const prior = saved.events.find(e => e.notes[0].kind === 'bass');
    const old = { ...structuredClone(saved), version, events: [structuredClone(prior)] };
    assert.deepEqual(validateScore(old).events[0].notes, prior.notes);
  }
  for (const change of [n => n.envelope.attack = 2, n => n.envelope.attack = 4.01,
    n => n.envelope.decay = 1, n => n.freq = 20, n => n.freq = 175, n => n.production.panEnd = 0.1]) {
    const bad = structuredClone(score); change(bad.events.find(n => n.notes[0].kind === 'bass').notes[0]);
    assert.throws(() => validateScore(bad), /supported/);
  }
  const legacy = { ...score, version: 5 };
  assert.throws(() => validateScore(legacy), /supported/);
  const tooShort = structuredClone(score);
  const bell = tooShort.events.find(n => n.notes[0].kind === 'bell').notes[0];
  bell.duration = 5;
  bell.envelope = { shape: 'swell-short', attack: 5, decay: 1, curve: 'continuous' };
  assert.throws(() => validateScore(tooShort), /supported/, 'export allocation cannot end before a valid envelope');
});

test('closing the owner before a dispatched bass starts cancels its phantom harmony lock', () => {
  const e = make(3);
  let scheduled, now;
  for (let i = 0; i < 900; i++) {
    now = i / 5;
    scheduled = e.plan(now).events.find(n => n.notes[0].kind === 'bass');
    if (scheduled) break;
  }
  assert.ok(scheduled && scheduled.at > now);
  e.leave(scheduled.performer, now);
  assert.ok(!e.events.some(n => n.id === scheduled.id));
  assert.ok(!e.sounding.some(n => n.kind === 'bass'));
  assert.equal(e.bassLockUntil, now);
  assert.ok(e.bassDue >= now + 15 || e.bassDue === Infinity);
});
