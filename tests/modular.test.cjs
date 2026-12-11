const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { Ensemble, validateScore, melodicTarget, random, voiceLeadingWeight, overlapWeight, CHORDS,
  MIN_BPM, MAX_BPM, MAX_ATTACKS, MAX_BELL_ATTACKS, MAX_EVENTS, TAIL, BASS_FLOOR, prominent, bellEnergy, MIN_RESTRIKE, ALIGNMENT_WINDOW, ALIGNMENT_COOLDOWN } = require('../modular-core.js');

function advance(ensemble, from, to, step = 0.2) {
  const events = [], ended = [];
  for (let now = from; now <= to; now += step) {
    const result = ensemble.plan(now);
    events.push(...result.events);
    ended.push(...result.ended);
  }
  return { events, ended };
}
function make(seed = 42, tone = 121) { return new Ensemble({ seed, tone, now: 0 }); }
function join(e, id, seed, now = 0, length = 'infinite') { e.join(id, { seed, now, length }); }
function onPulse(event, member) {
  if (event.notes[0].kind !== 'bell' || event.trigger !== 'pulse') return; // Delayed bass entries have their own clock.
  const pulse = (event.at - member.phase) / member.period;
  assert.ok(Math.abs(pulse - Math.round(pulse)) < 1e-6, `off pulse: ${event.performer}/${event.at}`);
}

test('different scheduler polling intervals produce the same conductor decisions and recorded notes', () => {
  const run = step => {
    const e = make(); join(e, 'a', 81); join(e, 'b', 217); join(e, 'c', 353);
    return advance(e, 0, 900, step).events.filter(n => n.at <= 900);
  };
  assert.deepEqual(run(0.1), run(0.2));
});

test('independent voices keep steady, distinct pulses and different melodic contours', () => {
  const e = make();
  join(e, 'a', 81); join(e, 'b', 217);
  const events = advance(e, 0, 900).events.filter(n => n.notes[0].kind === 'bell');
  const voices = ['a', 'b'].map(id => events.filter(n => n.performer === id));
  assert.ok(voices.every(v => v.length > 15));
  const gaps = voices.map(v => v.slice(1).map((n, i) => n.at - v[i].at));
  assert.notDeepEqual(gaps[0], gaps[1]);
  assert.notEqual(e.members.get('a').period, e.members.get('b').period);
  for (const event of events) onPulse(event, e.members.get(event.performer));
  for (const [i, id] of ['a', 'b'].entries()) {
    const period = e.members.get(id).period;
    assert.ok(gaps[i].every(g => g >= MIN_RESTRIKE - 1e-6));
  }
  assert.notDeepEqual(voices[0].map(e => e.notes[0].freq), voices[1].map(e => e.notes[0].freq));
  // Different clocks allow either voice to enter again before its partner.
  assert.ok(events.some((e, i) => i && e.performer === events[i - 1].performer));
});

test('prominent overlaps protect other voices while allowing own steps and spaced scale sevenths', () => {
  for (const tone of [110, 121, 200]) for (const seed of [1, 42, 54325756, 0xffffffff]) {
    const e = make(seed, tone);
    join(e, 'a', seed ^ 100); join(e, 'b', seed ^ 200); join(e, 'c', seed ^ 300);
    const { events } = advance(e, 0, 1800);
    assert.ok(events.length > 60, `too much silence: ${tone}/${seed}`);
    const sounding = [];
    const previous = new Map();
    for (const event of events) {
      for (const note of event.notes) {
        assert.ok(note.freq >= (note.kind === 'bell' ? 110 : BASS_FLOOR) && note.freq <= (note.kind === 'organ' ? 523.25 : 415.30));
        const semi = Math.round(12 * Math.log2(note.freq / tone));
        for (const old of sounding.filter(n => n.until > event.at)) {
          const interval = ((semi - old.semi) % 12 + 12) % 12;
          if ([1, 6, 11].includes(interval)) {
            const age = event.at - old.at;
            const quiet = !prominent(old, event.at);
            const ownStep = note.kind === 'bell' && old.kind === 'bell' && old.performer === event.performer &&
              age >= Math.min(4, old.duration / 4) && Math.abs(semi - old.semi) <= 2 &&
              (old.semi === previous.get(event.performer) ||
                (semi === previous.get(event.performer) && old.stepTargets.has(semi)));
            // An approved melodic step continues through its own old decay
            // when that same player repeats the destination pitch.
            if (ownStep) old.stepTargets.add(semi);
            const chord = event.conductor.chordTones;
            const chordColor = chord.length >= 4 && chord.includes((semi % 12 + 12) % 12) &&
              chord.includes((old.semi % 12 + 12) % 12) && (interval === 6 || Math.abs(semi - old.semi) >= 11);
            const scale = [...new Set([...chord, ...[0, 2, 4, 5, 7, 9, 11].map(n => (n + event.key) % 12)])];
            const spacedSeventh = interval !== 6 && Math.abs(semi - old.semi) >= 11 &&
              scale.includes((semi % 12 + 12) % 12) && scale.includes((old.semi % 12 + 12) % 12);
            const borrowedSeventh = (note.kind === 'bass' || old.kind === 'bass') && interval !== 6 && Math.abs(semi - old.semi) >= 11;
            const bassChord = note.kind !== 'bell' ? event.bass.chord : old.bassChord;
            const extendedBass = bassChord?.includes((semi % 12 + 12) % 12) && bassChord.includes((old.semi % 12 + 12) % 12) &&
              (interval === 6 ? Math.abs(semi - old.semi) >= (note.kind === 'bass' || old.kind === 'bass' ? 18 : 6) : Math.abs(semi - old.semi) >= 11);
            assert.ok(quiet || ownStep || chordColor || spacedSeventh || borrowedSeventh || extendedBass, `unprepared prominent clash ${tone}/${seed} at ${event.at}: ${JSON.stringify({semi,oldSemi:old.semi,kind:note.kind,oldKind:old.kind,motion:event.motion,chord,age,previous:previous.get(event.performer)})}`);
          }
        }
        sounding.push({ semi, until: event.at + note.duration + TAIL, at: event.at,
          duration: note.duration, kind: note.kind, performer: event.performer, envelope: note.envelope,
          roomSeconds: 25, energy: bellEnergy(note, event.seed), bassChord: event.bass?.chord, stepTargets: new Set() });
      }
      if (event.notes[0].kind === 'bell') previous.set(event.performer, Math.round(12 * Math.log2(event.notes[0].freq / tone)));
      assert.ok(events.filter(n => n.at > event.at - 60 && n.at <= event.at).length <= MAX_ATTACKS);
    }
  }
});

test('voice leading favors common tones, small moves, and contrary motion over parallel fifths', () => {
  const member = { id: 'a', lastSemi: 12, lastChord: [0, 4, 7], peerPitches: new Map([['b', 5]]) };
  assert.ok(voiceLeadingWeight(member, 12, [], [0, 5, 9], true) > voiceLeadingWeight(member, 17, [], [0, 5, 9], true));
  assert.ok(voiceLeadingWeight(member, 14, [], [2, 7, 11], false) > voiceLeadingWeight(member, 23, [], [2, 7, 11], false));
  const risingPeer = [{ id: 'b', lastSemi: 7 }];
  // F–C -> G–D parallels versus F–C -> G–B-flat contrary motion.
  assert.ok(voiceLeadingWeight(member, 10, risingPeer, [2, 7, 10], false) >
    voiceLeadingWeight(member, 14, risingPeer, [2, 7, 10], false));
});

test('joining and leaving preserves existing pitches and pulses while production adapts', () => {
  const e = make(); join(e, 'a', 81);
  const first = advance(e, 0, 60).events;
  const committed = structuredClone(e.events);
  const a = e.members.get('a');
  const originalPeriod = a.period, originalPhase = a.phase;
  join(e, 'b', 217, 60); join(e, 'c', 876, 60);
  assert.deepEqual(e.events, committed);
  const together = advance(e, 60.2, 240).events;
  assert.equal(a.period, originalPeriod);
  assert.equal(a.phase, originalPhase);
  e.leave('b', 240); e.leave('c', 240);
  const after = advance(e, 240.2, 420).events;
  assert.ok(after.every(n => n.performer === 'a'));
  assert.equal(a.period, originalPeriod);
  assert.equal(a.phase, originalPhase);
  for (const event of [...first, ...together, ...after].filter(n => n.performer === 'a')) onPulse(event, a);
  assert.ok(first.length > 2);
});

test('each tempo and phase depend only on its own seed and start, not peers or length', () => {
  const solo = make(), ensemble = make(99);
  join(solo, 'a', 81, 17, 'short');
  join(ensemble, 'b', 217); join(ensemble, 'c', 876);
  join(ensemble, 'a', 81, 17, 'long');
  for (const key of ['period', 'phase', 'nextAt'])
    assert.equal(solo.members.get('a')[key], ensemble.members.get('a')[key]);
});

test('voices end individually and Infinite continues after Short voices finish', () => {
  const e = make();
  join(e, 'a', 81, 0, 'short');
  join(e, 'b', 217, 17, 'short');
  join(e, 'c', 876, 0, 'infinite');
  const { events, ended } = advance(e, 0, 500);
  const endings = events.filter(e => e.ending);
  assert.ok(endings.length >= 1 && endings.length <= 2); // A resting Short can finish on its existing tail.
  if(endings.length===2)assert.notEqual(endings[0].at, endings[1].at);
  assert.deepEqual(new Set(ended), new Set(['a', 'b']));
  assert.deepEqual([...e.members.keys()], ['c']);
  assert.ok(events.some(n => n.performer === 'c' && n.at > Math.max(...endings.map(n => n.at)) + 60));
  for (const ending of endings) assert.equal(events.filter(n => n.performer === ending.performer && n.at > ending.at).length, 0);
});

test('a long scheduler suspension skips missed notes instead of playing a burst', () => {
  const e = make(); join(e, 'a', 1); join(e, 'b', 2);
  advance(e, 0, 20);
  const later = [...e.plan(900).events, ...advance(e, 900.2, 920).events];
  assert.ok(later.length > 0 && later.length <= 16);
  assert.ok(later.every(n => n.at >= 900.25));
  for (const event of later) onPulse(event, e.members.get(event.performer));
  for (const id of ['a', 'b']) {
    const own = later.filter(e => e.performer === id && e.notes[0].kind === 'bell');
    assert.ok(own.slice(1).every((event, i) => event.at - own[i].at >= MIN_RESTRIKE - 1e-6));
  }
});

test('scores include all voices, omit unheard future events, and retain a bounded timeline', () => {
  const e = make(); join(e, 'a', 1); join(e, 'b', 2);
  advance(e, 0, 3900);
  const snapshot = e.snapshot(3900);
  const score = validateScore(JSON.parse(JSON.stringify(snapshot)));
  assert.equal(score.events[0].time, 0);
  assert.ok(score.events.at(-1).time <= 1800);
  assert.deepEqual(new Set(score.events.map(n => n.performer)), new Set(['a', 'b']));
  assert.ok(e.events.length <= MAX_EVENTS);
  assert.equal(score.events.length, e.events.filter(n => n.at <= 3900).length);
  const future = e.events.find(n => n.at > 3900);
  if (future) {
    e.leave(future.performer, 3900);
    assert.ok(!e.events.some(n => n.id === future.id));
  }
});

test('score loading rejects unsafe resource sizes, versions, and synthesis values', () => {
  const e = make(); join(e, 'a', 1); advance(e, 0, 50);
  const valid = e.snapshot(50);
  for (const mutate of [
    s => s.version = 99,
    s => s.events = Array(MAX_EVENTS + 1).fill(s.events[0]),
    s => s.events[0].time = -1,
    s => s.events[0].notes[0].freq = Infinity,
    s => s.events[0].notes[0].volume = 10,
    s => s.events[0].notes[0].duration = 100000,
    s => s.events[0].performer = '<script>',
    s => delete s.events[0].notes[0].production,
    s => s.events[0].notes[0].production.brightness = 1,
    s => s.events[0].notes[0].production.panStart = NaN,
    s => s.events[0].notes[0].production.panEnd = -5,
    s => s.events[0].notes.push(...Array(10).fill(s.events[0].notes[0]))
  ]) {
    const copy = structuredClone(valid); mutate(copy);
    assert.throws(() => validateScore(copy), /supported/);
  }
  assert.deepEqual(validateScore(valid), validateScore(JSON.parse(JSON.stringify(valid))));
});

test('production spreads strikes, gives bright peers darker answers, and shares level headroom', () => {
  const e = make(); join(e, 'a', 81); join(e, 'b', 217);
  const a = e.members.get('a'), b = e.members.get('b');
  a.mixRng = b.mixRng = () => 0.99;
  const first = e.makeEvent(a, 3).notes[0];
  const committed = structuredClone(first);
  const second = e.makeEvent(b, 4).notes[0];
  assert.ok(first.production.panStart < -0.4 && second.production.panStart > 0.4);
  assert.ok(second.production.brightness <= 0.98 - first.production.brightness + 1e-9);
  assert.ok(first.production.brightness + second.production.brightness <= 0.98 + 1e-9);
  assert.ok(first.volume < 0.4 / Math.sqrt(2) && second.volume < 0.4 / Math.sqrt(2));
  // Removing a bright owner still accounts for its fading intended tail.
  e.leave('a', 4.1);
  const oldPan = b.panCenter;
  const after = e.makeEvent(b, 5).notes[0];
  assert.ok(after.production.brightness + first.production.brightness * Math.exp(-2 / (first.duration * 0.45)) <= 0.98 + 1e-9);
  assert.ok(after.volume < 0.4 / Math.sqrt(2));
  assert.ok(Math.abs(b.panCenter - oldPan) <= 0.18 + 1e-9);
  assert.deepEqual(first, committed, 'already planned strikes do not move');
});

test('version-15 envelopes survive saving and version-1 through version-14 scores retain their rendering contracts', () => {
  const e = make(); join(e, 'a', 81); advance(e, 0, 60);
  const current = e.snapshot(60);
  assert.equal(current.version, 17);
  const v14 = require('./fixtures/modular-v14.json');
  assert.deepEqual(validateScore(v14).events.map(e => e.notes), v14.events.map(e => e.notes));
  assert.deepEqual(validateScore(JSON.parse(JSON.stringify(current))).events.map(e => e.notes), current.events.map(e => e.notes));
  const v13 = require('./fixtures/modular-v13.json');
  assert.deepEqual(validateScore(v13).events.map(e => e.notes), v13.events.map(e => e.notes));
  const v8 = require('./fixtures/modular-v8.json');
  assert.deepEqual(validateScore(v8).events.map(e => e.notes), v8.events.map(e => e.notes));
  const saved = require('./fixtures/modular-v7.json');
  const clean = validateScore(saved);
  assert.deepEqual(clean.events.map(e => e.notes), saved.events.map(e => e.notes));
  assert.deepEqual(validateScore({ ...structuredClone(saved), version: 6 }).events, clean.events);
  const v5 = structuredClone(saved); v5.version = 5;
  v5.events.forEach(e => e.notes.forEach(n => { n.envelope = { shape: 'swell-long', attack: 1, decay: n.duration - 1 }; }));
  assert.deepEqual(validateScore(v5).events.map(e => e.notes), v5.events.map(e => e.notes));
  for (const version of [2, 3, 4]) {
    const legacy = { ...structuredClone(saved), version, events: structuredClone(saved.events.slice(0, 3)) };
    const expected = structuredClone(clean.events.slice(0, 3));
    expected.forEach(e => e.notes.forEach(n => delete n.envelope));
    assert.deepEqual(validateScore(legacy).events, expected);
  }
  const old = structuredClone(saved); old.version = 1; old.events = old.events.slice(0, 3);
  old.events.forEach(e => e.notes.forEach(n => delete n.production));
  const legacy = validateScore(old);
  assert.equal(legacy.version, 1);
  assert.ok(legacy.events.every(e => e.notes.every(n => !('production' in n))));
});

test('eight windows rotate through a sparse quartet and fit score limits; a ninth is rejected', () => {
  const e = make();
  for (let i = 0; i < 8; i++) join(e, `w${i}`, i + 4);
  assert.throws(() => join(e, 'extra', 42), /eight/);
  const events = advance(e, 0, 1800).events;
  assert.equal(new Set(events.map(e => e.performer)).size, 8);
  const densities = events.map(e => events.filter(n => n.notes[0].kind === 'bell' && n.at > e.at - 60 && n.at <= e.at).length);
  assert.ok(Math.max(...densities) <= MAX_BELL_ATTACKS);
  assert.ok(Math.max(...densities) <= MAX_ATTACKS);
  for (const event of events) onPulse(event, e.members.get(event.performer));
  const snapshot = e.snapshot(1800);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot)) < 4 * 1024 * 1024);
  assert.equal(validateScore(snapshot).events.length, snapshot.events.length);
  assert.throws(() => validateScore({ ...snapshot, version: 2 }), /supported/);
});

test('the wider independent tempo range retains slow voices and reaches twenty BPM', () => {
  assert.equal(MAX_BPM, 20);
  const bpms = [];
  for (let seed = 0; seed < 128; seed++) {
    const e = make(); join(e, 'a', seed);
    bpms.push(e.state().members[0].bpm);
  }
  assert.ok(bpms.every(n => n >= MIN_BPM && n <= 20));
  assert.ok(Math.min(...bpms) < 4.5);
  assert.ok(Math.max(...bpms) > 19.5);
  assert.ok(bpms.filter(n => n > 12).length > 40);
});

test('major sevenths and dominant tritones are intentional colors, with no adjacent-semitone shortcut', () => {
  const old = semi => [{ semi, at: 0, duration: 28, kind: 'bell', performer: 'other' }];
  const m = { id: 'a', lastSemi: null };
  assert.ok(overlapWeight(11, old(0), 1, m, null, [0, 4, 7, 11]) > 0);
  assert.equal(overlapWeight(12, old(11), 1, m, null, [0, 4, 7, 11]), 0);
  assert.ok(overlapWeight(24, old(11), 1, m, null, [0, 4, 7, 11]) > 0);
  assert.equal(overlapWeight(11, old(5), 1, m, null, [7, 11, 2, 5]), 0);
  assert.ok(overlapWeight(23, old(5), 1, m, null, [7, 11, 2, 5]) > 0);
  assert.equal(overlapWeight(6, old(0), 1, m, null, [0, 4, 7, 11]), 0);
  assert.equal(overlapWeight(11, old(0), 1, m, null, [0, 4, 7]), 0);
});

test('melodic proposals use their own randomness and turn away from register edges', () => {
  for (const lastSemi of [0, 20]) {
    const a = { step: 2, lastSemi, melodyRng: random(8) };
    const b = { ...a, melodyRng: random(8), rng: () => 0.99, peerPitches: new Map([['peer', 5]]) };
    const notes = Array.from({ length: 100 }, () => melodicTarget(a, 121, 0, 220));
    assert.deepEqual(notes, Array.from({ length: 100 }, () => melodicTarget(b, 121, 0, 220)));
    const inward = notes.filter(n => lastSemi === 0 ? n > lastSemi : n < lastSemi);
    assert.ok(inward.length > 70);
  }
});

test('selective overlap ignores faded tails and permits own steps, without exposing another voice to a close clash', () => {
  const m = { id: 'a', lastSemi: 4 };
  const old = { semi: 4, kind: 'bell', performer: 'b', at: 0, duration: 20 };
  assert.equal(overlapWeight(5, [old], 3, m, null, [0, 4, 7]), 0);
  assert.equal(overlapWeight(5, [old], 10, m, null, [0, 4, 7]), 1);
  assert.ok(overlapWeight(5, [{ ...old, performer: 'a' }], 5, m, null, [0, 4, 7]) > 0);
  const scale = [0, 2, 4, 5, 7, 9, 11];
  assert.ok(overlapWeight(11, [{ ...old, semi: 0 }], 1, m, null, [0, 4, 7], scale) > 0);
  assert.equal(overlapWeight(12, [{ ...old, semi: 11 }], 1, m, null, [0, 4, 7], scale), 0);
});

test('a contrasting bass stays below every held upper pitch and never doubles its class', () => {
  const e = make(); e.lastBassSemi = 4;
  const held = [{ semi: 0 }, { semi: 4 }, { semi: 7 }];
  for (let i = 0; i < 30; i++) {
    const bass = e.chooseBass(held);
    assert.ok(bass !== null && bass.semi < 0);
    assert.ok(!held.some(n => (n.semi - bass.semi) % 12 === 0));
  }
});

test('faster voices retain long decays at lower levels without stretching strike spacing', () => {
  const slow = make(), fast = make(); join(slow, 'a', 81); join(fast, 'a', 81);
  slow.members.get('a').period = 15; fast.members.get('a').period = 3;
  const a = slow.makeEvent(slow.members.get('a'), 3).notes[0];
  const b = fast.makeEvent(fast.members.get('a'), 3).notes[0];
  assert.equal(a.duration, b.duration);
  assert.equal(a.envelope.shape, b.envelope.shape);
  assert.ok(a.envelope.shape === 'swell-short' ? a.duration === 9 : a.duration >= 30 && a.duration <= 60);
  assert.equal(slow.members.get('a').nextStrikeAt, fast.members.get('a').nextStrikeAt);
  assert.ok(slow.members.get('a').nextStrikeAt < 20);
  assert.ok(b.volume < a.volume);
});

test('one Play starts configured windows, one host emits batches, and host loss stops the group', () => {
  let now = 0, tick, seed = 10;
  const sandbox = {
    self: {}, performance: { timeOrigin: 0, now: () => now * 1000 },
    crypto: { getRandomValues(a) { a[0] = seed++; return a; } }, Uint32Array,
    setInterval(fn) { tick = fn; }, console, structuredClone
  };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  sandbox.importScripts = () => vm.runInContext(fs.readFileSync(require.resolve('../modular-core.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(require.resolve('../modular-worker.js'), 'utf8'), context);
  function connect(length = 'long') {
    const messages = [];
    const port = { postMessage(data) { messages.push(structuredClone(data)); }, start() {}, close() {} };
    sandbox.self.onconnect({ ports: [port] });
    const client = { messages, send(data) { port.onmessage({ data }); } };
    client.send({ type: 'configure', length, available: true, join: true });
    return client;
  }
  const a = connect(), b = connect();
  a.send({ type: 'play', tone: 121, seed: 42 });
  assert.equal(b.messages.find(n => n.type === 'groupStarted').members.length, 2);
  for (now = 0.2; now < 8; now += 0.2) { a.send({type:'ping'}); b.send({type:'ping'}); tick(); }
  const batch = b.messages.find(n=>n.type==='events').events;
  const upper=batch.filter(e=>['bell','organ'].includes(e.notes[0].kind));
  assert.equal(new Set(upper.map(e=>e.at)).size,1);
  for(const bass of batch.filter(e=>e.notes[0].kind==='bass'))assert.ok(
    Math.abs(bass.at-upper[0].at)<1e-8||Math.abs(bass.at-upper[0].at-1.2)<1e-8);
  assert.equal(new Set(batch.filter(e=>e.notes[0].kind==='bell').map(e=>e.performer)).size,1);
  assert.equal(new Set(batch.filter(e=>e.notes[0].kind==='organ').map(e=>e.performer)).size,1); // Quiet opening bed.
  for (now = 8; now < 110; now += 0.2) { a.send({type:'ping'}); tick(); }
  assert.ok(a.messages.filter(n=>n.type==='events').flatMap(n=>n.events).some(e=>e.notes[0].kind==='organ'));
  assert.equal(a.messages.filter(n=>n.type==='state').at(-1).members.length,2,
    'a silent background participant survives more than 90 seconds without timer pings');
  b.send({type:'disconnect'});
  for (now = 110; now < 120; now += 0.2) { a.send({type:'ping'}); tick(); }
  assert.ok(a.messages.some(n=>n.type==='state'&&n.members.length===1));
  const c = connect('short');
  assert.ok(c.messages.some(n=>n.type==='groupStarted'));
  a.send({type:'disconnect'});
  assert.ok(c.messages.some(n=>n.type==='groupStopped'&&n.reason.includes('closed')));
  c.send({type:'play',tone:200,seed:7});
  assert.equal(c.messages.filter(n=>n.type==='groupStarted').at(-1).tone,200);
  now=132; tick();
  assert.ok(c.messages.some(n=>n.type==='groupStopped'&&n.reason.includes('paused')));
  c.send({type:'ping'}); now=134; tick();
  assert.equal(c.messages.filter(n=>n.type==='state').at(-1).members.length,0);
  c.send({type:'play',tone:121,seed:42});
  now=135.2; c.send({type:'ping'}); tick(); // first block at 136.5 is queued
  assert.ok(c.messages.filter(n=>n.type==='events').at(-1).events.every(e=>e.at>now));
  c.send({type:'stop'}); now=142; c.send({type:'score',request:1});
  assert.equal(c.messages.filter(n=>n.type==='score').at(-1).score.events.length,0);
});
