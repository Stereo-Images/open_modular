/* Open Modular — independent musical clocks, shared harmonic context.
 * Pure composition and score validation; used by the shared worker and tests.
 * This has its own score version and does not change solo engines 1 or 3. */
(function(root) {
  "use strict";
  const VERSION = 14;
  const MAX_MEMBERS = 8;
  const MAX_UPPER_VOICES = 4;
  const MAX_BELL_ATTACKS = 15;
  const BELL_FLOOR = 110, BELL_CEILING = 415.30;
  const BASS_FLOOR = 41.2, BASS_CEILING = 174.62;
  const bassFloor = version => version === 12 ? 20.6 : version >= 9 ? BASS_FLOOR : version >= 6 ? 65.41 : 87.31;
  const registerScale = version => version === 12 ? 0.5 : 1;
  const validTone = (tone, version = VERSION) => {
    const scale = registerScale(version);
    return typeof tone === "number" && Number.isInteger(tone / scale) && tone >= 110 * scale && tone <= 200 * scale;
  };
  const SCORE_SECONDS = 1800;
  const MIN_BPM = 60 / 15.5;
  const MAX_BPM = 20;
  const MAX_ATTACKS = MAX_MEMBERS * MAX_BPM;
  const MAX_EVENTS = 5120;
  const ALIGNMENT_WINDOW = 0.12;
  const ALIGNMENT_RELEASE = 0.24;
  const ALIGNMENT_COOLDOWN = 20;
  const ENVELOPE_CONTRAST_WINDOW = 5;
  const roomSeconds = version => version >= 8 ? 25 : 10;
  const roomProfile = version => version >= 9 ? "spectral" : "classic";
  const TAIL = roomSeconds(VERSION) + 0.465;
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const CHORDS = [
    { name: "I", tones: [0, 4, 7] }, { name: "IV", tones: [5, 9, 0] },
    { name: "V", tones: [7, 11, 2] }, { name: "vi", tones: [9, 0, 4] },
    { name: "ii", tones: [2, 5, 9] },
    { name: "iii", tones: [4, 7, 11] },
    { name: "Imaj7", tones: [0, 4, 7, 11] },
    { name: "IVmaj7", tones: [5, 9, 0, 4] },
    { name: "ii7", tones: [2, 5, 9, 0] },
    { name: "vi7", tones: [9, 0, 4, 7] },
    { name: "V7", tones: [7, 11, 2, 5] },
    { name: "V7/vi", tones: [4, 8, 11, 2] },
    { name: "Imaj9", tones: [0, 4, 7, 11, 2] },
    { name: "IVmaj9", tones: [5, 9, 0, 4, 7] },
    { name: "ii9", tones: [2, 5, 9, 0, 4] },
    { name: "vi9", tones: [9, 0, 4, 7, 11] },
    { name: "I6/9", tones: [0, 4, 7, 9, 2] },
    { name: "IV6/9", tones: [5, 9, 0, 2, 7] },
    { name: "V9sus4", tones: [7, 0, 2, 5, 9] },
    { name: "V13", tones: [7, 11, 2, 5, 9, 4] },
    { name: "IVmaj9#11", tones: [5, 9, 0, 4, 7, 11] }
  ];
  // Upper intervals above a possible bass root, with optional omissions.
  // These are chord families, not labels claiming every extension is present.
  const BASS_FAMILIES = [
    { name: "maj9", tones: [2, 4, 7, 11], color: [2, 11], weight: 1.4 },
    { name: "m9", tones: [2, 3, 7, 10], color: [2, 10], weight: 1.4 },
    { name: "6/9", tones: [2, 4, 7, 9], color: [2, 9], weight: 1.15 },
    { name: "9sus4", tones: [2, 5, 7, 10], color: [2, 10], weight: 1.1 },
    { name: "m11", tones: [2, 3, 5, 7, 10], color: [2, 5, 10], weight: 1 },
    { name: "13sus4", tones: [2, 5, 7, 9, 10], color: [2, 9, 10], weight: 0.9 },
    { name: "13", tones: [2, 4, 7, 9, 10], color: [2, 9, 10], weight: 0.8 },
    { name: "maj9#11", tones: [2, 4, 6, 7, 11], color: [2, 6, 11], weight: 0.65 }
  ];
  const pc = n => ((n % 12) + 12) % 12;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const clock = () => (performance.timeOrigin + performance.now()) / 1000;
  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Seconds. A per-event stream keeps envelope draws out of composition,
  // FM, timing, and production; replay never depends on other rendered events.
  function bellEnvelope(seed, duration, neighbors = []) {
    const rng = random((seed ^ 0x454E5650) >>> 0);
    const shapeDraw = rng();
    // Nearby players keep different gestures. Two long swells can coexist,
    // but their rises differ by at least one second. Sample uniformly over
    // the remaining attack intervals; never redraw from musical streams.
    let intervals = [[1, 5]];
    for (const env of neighbors.filter(e => e.shape === "swell-long")) {
      const low = env.attack - 1, high = env.attack + 1;
      intervals = intervals.flatMap(([a, b]) => high <= a || low >= b ? [[a, b]] :
        [[a, Math.min(b, low)], [Math.max(a, high), b]].filter(([x, y]) => y > x));
    }
    const shapes = [
      { value: "original", weight: 0.4 }, { value: "swell-short", weight: 0.2 },
      { value: "swell-long", weight: 0.4 }
    ].filter(s => s.value === "swell-long" ? intervals.length : !neighbors.some(e => e.shape === s.value));
    const shape = choose(shapes, () => shapeDraw);
    const attackDraw = rng(), decayDraw = rng();
    let attack = shape === "original" ? 0.01 : 1 + attackDraw * 4;
    if (shape === "swell-long") {
      let offset = attackDraw * intervals.reduce((total, [a, b]) => total + b - a, 0);
      for (const [a, b] of intervals) {
        if (offset <= b - a) { attack = a + offset; break; }
        offset -= b - a;
      }
    }
    const decay = shape === "swell-short" ? 0.05 + decayDraw * 0.95 : duration - attack;
    return { shape, attack, decay, ...(shape !== "original" ? { curve: "continuous" } : {}) };
  }
  function choose(items, rng) {
    let x = rng() * items.reduce((n, item) => n + item.weight, 0);
    for (const item of items) { x -= item.weight; if (x <= 0) return item.value; }
    return items.at(-1).value;
  }
  const scaleSemi = (index, key) => key + SCALE[((index % 7) + 7) % 7] + 12 * Math.floor(index / 7);
  function nearestScaleIndex(semi, key) {
    let best = -14;
    for (let i = -13; i <= 21; i++)
      if (Math.abs(scaleSemi(i, key) - semi) < Math.abs(scaleSemi(best, key) - semi)) best = i;
    return best;
  }
  // At a meeting, choose the next pitch using solo Open's one-degree walk
  // and register gravity. Phrases count pitch decisions, not repeated strikes.
  // This stream never reads another voice's contour or changes a pulse time.
  function melodicTarget(member, tone, key, center) {
    const rng = member.melodyRng, phraseStep = member.step % 16;
    if (phraseStep === 0 || !member.cadence) member.cadence = choose([
      { value: [6, 2], weight: 0.35 }, // evaded
      { value: [1, 4], weight: 0.28 }, // half
      { value: [3, 0], weight: 0.12 }, // plagal
      { value: [6, 5], weight: 0.18 }, // deceptive
      { value: [6, 0], weight: 0.07 }  // authentic, kept occasional
    ], rng);
    const anchor = member.lastSemi ?? 12 * Math.log2(center / tone);
    let index = nearestScaleIndex(anchor, key);
    const freq = tone * Math.pow(2, anchor / 12);
    const upChance = freq >= BELL_CEILING * 0.8 ? 0.15 : freq <= BELL_FLOOR * 1.2 ? 0.85 : 0.5;
    index += rng() < upChance ? 1 : -1;
    if ((phraseStep === 14 && rng() < 0.7) || (phraseStep === 15 && rng() < 0.35)) {
      const degree = ((index % 7) + 7) % 7;
      let delta = member.cadence[phraseStep - 14] - degree;
      if (delta > 3) delta -= 7;
      if (delta < -3) delta += 7;
      index += delta;
    }
    // Fold into the bell range on scale tones, without chromatic floor clamps.
    while (tone * Math.pow(2, scaleSemi(index, key) / 12) > BELL_CEILING) index -= 7;
    while (tone * Math.pow(2, scaleSemi(index, key) / 12) < BELL_FLOOR) index++;
    return scaleSemi(index, key);
  }
  function prominent(note, at) {
    if (note.kind === "bass" || note.kind === "organ") return at < (note.until ?? note.at + note.duration);
    const env = note.envelope;
    const boundary = env?.shape === "swell-short" ? env.attack + env.decay :
      env?.curve === "continuous" ? env.attack + env.decay * 0.5 : note.duration * 0.5;
    // The longer room can carry a previous pitch well beyond its dry peak.
    // Legacy notes without room metadata retain their old prominence rule.
    return at < note.at + boundary + (note.roomSeconds || 0) * 0.5;
  }
  function chordDissonanceAllowed(a, b, chord) {
    if (chord.length < 4 || !chord.includes(pc(a)) || !chord.includes(pc(b))) return false;
    const distance = Math.abs(a - b);
    // A chordal major seventh (or its compound inversion) is intentional color.
    // Keep adjacent semitones out of the low bell register; dominant tritones
    // are valid chord tones rather than blanket forbidden intervals.
    return ([1, 11].includes(pc(distance)) && distance >= 11) || pc(distance) === 6;
  }
  function scaleSeventhAllowed(a, b, scale) {
    return [1, 11].includes(pc(a - b)) && Math.abs(a - b) >= 11 && scale.includes(pc(a)) && scale.includes(pc(b));
  }
  function compatible(semi, sounding, chord = [], scale = []) {
    return sounding.every(n => ![1, 6, 11].includes(pc(semi - n.semi)) ||
      chordDissonanceAllowed(semi, n.semi, chord) || scaleSeventhAllowed(semi, n.semi, scale));
  }

  // These are preferences from tonal voice leading, not strict SATB rules.
  function voiceLeadingWeight(member, semi, peers, chord, harmonyChanged) {
    if (member.lastSemi === null) return 1;
    const movement = semi - member.lastSemi, distance = Math.abs(movement);
    let weight = distance <= 2 ? 1.5 : distance <= 4 ? 1.2 : distance <= 7 ? 0.8 : 0.4;
    if (harmonyChanged && movement === 0 && chord.includes(pc(semi)) && member.lastChord.includes(pc(semi))) weight *= 1.5;
    for (const peer of peers) {
      const before = member.peerPitches.get(peer.id);
      if (peer.id === member.id || before == null || peer.lastSemi == null) continue;
      const otherMovement = peer.lastSemi - before;
      if (movement && otherMovement && Math.sign(movement) !== Math.sign(otherMovement)) weight *= 1.15;
      else if ((!movement && otherMovement) || (movement && !otherMovement)) weight *= 1.05;
      const oldInterval = Math.abs(member.lastSemi - before) % 12;
      const newInterval = Math.abs(semi - peer.lastSemi) % 12;
      if (movement && otherMovement && Math.sign(movement) === Math.sign(otherMovement) &&
          oldInterval === newInterval && [0, 7].includes(newInterval)) weight *= 0.65;
      if ((member.lastSemi - before) * (semi - peer.lastSemi) < 0) weight *= 0.8;
    }
    return weight;
  }

  function overlapWeight(semi, sounding, at, member, resolution, chord = [], scale = []) {
    let weight = 1;
    for (const old of sounding) {
      // Faded tails no longer vote on the next melody note.
      if (!prominent(old, at)) continue;
      const interval = pc(semi - old.semi);
      if (![1, 6, 11].includes(interval)) continue;
      const spacedSeventh = scaleSeventhAllowed(semi, old.semi, scale);
      if (chordDissonanceAllowed(semi, old.semi, chord) || spacedSeventh) { weight *= 0.85; continue; }
      const age = at - old.at;
      // A voice may walk by step through its own decay. Other voices still
      // avoid an exposed adjacent semitone or unprepared tritone.
      const ownStep = (resolution || Math.abs(semi - member.lastSemi) <= 2) &&
        old.kind === "bell" && old.performer === member.id &&
        old.semi === member.lastSemi && age >= Math.max(old.envelope?.attack || 0, Math.min(4, old.duration * 0.25));
      if (!ownStep) return 0;
      weight *= 0.9;
    }
    return weight;
  }

  class Ensemble {
    constructor({ seed, tone, now }) {
      if (!validTone(tone)) throw Error("Choose a root from 110 to 200 Hz in 1 Hz steps.");
      this.seed = seed >>> 0;
      this.tone = tone;
      this.rng = random(this.seed);
      this.bassRng = random((this.seed ^ 0xBA550) >>> 0);
      this.organRng = random((this.seed ^ 0x4F524741) >>> 0);
      this.organRegisterRng = random((this.seed ^ 0x4F524752) >>> 0);
      this.nextOrganAt = now;
      this.organEntries = 0;
      this.rotationRng = random((this.seed ^ 0x524F5441) >>> 0);
      this.textureRng = random((this.seed ^ 0x54455854) >>> 0);
      this.textureLimit = MAX_UPPER_VOICES;
      this.nextTexture = now + 90 + this.textureRng() * 45;
      this.members = new Map();
      this.events = [];
      this.sounding = [];
      this.attacks = [];
      this.sequence = 0;
      const initialHarmony = this.rng() < 0.5 ? "Imaj9" : "vi9";
      this.chord = CHORDS.findIndex(c => c.name === initialHarmony);
      this.key = 0;
      this.harmonySerial = 0;
      this.contacts = new Map();
      this.nextAlignmentChange = now;
      this.lastAlignment = null;
      this.lastBassSemi = null;
      this.inversion = null;
      this.bassDue = Infinity;
      this.bassLockUntil = now;
      this.bassRestUntil = now;
      this.lastUpperChange = now;
      this.nextRotation = now + 60 + this.rotationRng() * 30;
    }
    join(id, { seed, length, now }) {
      if (this.members.has(id)) return;
      if (this.members.size >= MAX_MEMBERS) throw Error("This ensemble already has eight windows.");
      if (!["short", "long", "infinite"].includes(length)) throw Error("Choose Short, Long, or Infinite.");
      const rng = random(seed);
      const duration = length === "short" ? 60 : length === "long" ? 600 + Math.floor(rng() * 1201) : Infinity;
      // Timing depends only on this voice's seed and start, never on its peers,
      // melodic choices, or the ensemble size. Separate clocks naturally drift.
      const timingRng = random((seed ^ 0x54494D45) >>> 0);
      const period = 60 / (MIN_BPM + timingRng() * (MAX_BPM - MIN_BPM));
      const phase = now + 2.5 + timingRng() * 3;
      const active = this.occupiedUpper(now).size < this.textureLimit && now >= this.bassLockUntil;
      this.members.set(id, {
        id, seed: seed >>> 0, length, rng, period, phase, pulse: 0,
        melodyRng: random((seed ^ 0x4D454C) >>> 0), cadence: null,
        mixRng: random((seed ^ 0xC01A0B0) >>> 0), panCenter: null, brightness: null,
        spaceRng: random((seed ^ 0x53504143) >>> 0), nextStrikeAt: now,
        active, activeSince: now, restSince: now, hasEntered: active, targetDuration: duration,
        nextAt: phase, deadline: active ? now + duration : Infinity,
        step: 0, lastSemi: null, lastKey: null, lastChord: [],
        lastHarmony: -1, peerPitches: new Map(), ending: false, endAt: Infinity
      });
    }
    leave(id, now) {
      this.members.delete(id);
      for (const [pair, ids] of this.contacts) if (ids.includes(id)) this.contacts.delete(pair);
      // A stopped/closed window cannot play its already dispatched future note.
      const cancelledBass = this.events.some(e => e.performer === id && e.at > now && e.notes[0].kind === "bass");
      this.events = this.events.filter(e => e.performer !== id || e.at <= now);
      this.sounding = this.sounding.filter(n => n.performer !== id || n.at <= now);
      this.attacks = this.attacks.filter(e => e.performer !== id || e.at <= now);
      if (cancelledBass) {
        this.bassLockUntil = Math.max(now, ...this.sounding.filter(n => n.kind !== "bell").map(n => n.until));
        this.bassRestUntil = this.bassLockUntil;
        const previous = this.events.filter(e => e.notes[0].kind === "bass").at(-1);
        this.lastBassSemi = previous ? Math.round(12 * Math.log2(previous.notes[0].freq / this.tone)) : null;
        this.organEntries = this.events.filter(e => e.notes.some(n => n.kind === "organ")).length;
        this.nextOrganAt = Math.max(now, ...this.sounding.filter(n => n.kind === "organ").map(n => n.until + 20));
      }
      this.voicingChanged(now);
    }
    activeUpper() { return [...this.members.values()].filter(m => m.active && !m.ending); }
    upperTarget() {
      return Math.min(this.textureLimit, [...this.members.values()].filter(m => !m.ending).length);
    }
    occupiedUpper(at) {
      return new Set([...this.activeUpper().map(m => m.id),
        ...this.sounding.filter(n => n.kind === "bell" && n.until > at).map(n => n.performer)]);
    }
    heldUpper() {
      return this.activeUpper().filter(m => m.lastSemi !== null).map(m => ({ semi: m.lastSemi, performer: m.id }));
    }
    voicingChanged(at) {
      this.lastUpperChange = Math.max(at, this.lastUpperChange);
      const target = this.upperTarget();
      this.bassDue = target >= 2 && this.heldUpper().length === target
        ? Math.max(this.lastUpperChange + 15 + this.bassRng() * 10, this.bassRestUntil) : Infinity;
    }
    rotateUpper(at) {
      if (at < this.bassLockUntil) return;
      const waiting = () => [...this.members.values()].filter(m => !m.active && !m.ending)
        .sort((a, b) => a.restSince - b.restSince || a.id.localeCompare(b.id));
      const retire = () => {
        const outgoing = this.activeUpper().sort((a, b) => a.activeSince - b.activeSince || a.id.localeCompare(b.id))[0];
        outgoing.active = false;
        outgoing.lastSemi = null;
        outgoing.restSince = at;
        return Math.max(at, ...this.sounding.filter(n => n.kind === "bell" && n.performer === outgoing.id).map(n => n.until));
      };
      let textureChanged = false;
      if (at >= this.nextTexture) {
        const count = [...this.members.values()].filter(m => !m.ending).length;
        const previousLimit = this.textureLimit;
        this.textureLimit = this.textureLimit < MAX_UPPER_VOICES || count < 3 ? MAX_UPPER_VOICES
          : count === 3 ? 2 : this.textureRng() < 0.5 ? 2 : 3;
        let settled = at;
        while (this.activeUpper().length > this.upperTarget()) settled = Math.max(settled, retire());
        settled = Math.max(settled, ...this.sounding.filter(n => n.kind === "bell" &&
          !this.members.get(n.performer)?.active).map(n => n.until));
        // A thin passage gets its full duration after the outgoing room tails.
        this.nextTexture = settled + (this.textureLimit < MAX_UPPER_VOICES
          ? 40 + this.textureRng() * 30 : 90 + this.textureRng() * 45);
        this.nextRotation = this.textureLimit < MAX_UPPER_VOICES ? this.nextTexture : at + 60 + this.rotationRng() * 30;
        textureChanged = previousLimit !== this.textureLimit;
        if (textureChanged) this.voicingChanged(settled);
      }
      if (!textureChanged && waiting().length && this.activeUpper().length === this.upperTarget() && at >= this.nextRotation) {
        retire();
        this.nextRotation = at + 60 + this.rotationRng() * 30;
        this.voicingChanged(at);
      }
      // An outgoing voice's complete dry sound and room tail retain its slot.
      // A waiting player enters only after that slot is actually quiet.
      while (waiting().length && this.occupiedUpper(at).size < this.upperTarget()) {
        const member = waiting()[0];
        member.active = true;
        member.activeSince = at;
        if (!member.hasEntered) {
          member.deadline = at + member.targetDuration;
          member.hasEntered = true;
        }
        this.voicingChanged(at);
      }
    }
    roles() {
      const playing = this.activeUpper();
      return new Map(playing.map((m, i) => [m.id, {
        center: playing.length === 1 ? 220 : 145 * Math.pow(340 / 145, i / (playing.length - 1)),
        pan: playing.length === 1 ? 0 : -0.5 + i / (playing.length - 1),
        name: playing.length === 1 ? "Solo" : i === 0 ? "Lower voice" : i === playing.length - 1 ? "Upper voice" : "Middle voice"
      }]));
    }
    state() {
      const roles = this.roles();
      return { tone: this.tone, seed: this.seed, harmony: CHORDS[this.chord].name, inversion: this.inversion,
        alignmentCount: this.harmonySerial,
        members: [...this.members.values()].map(m => ({ id: m.id, length: m.length,
          role: m.ending ? "Finishing" : !m.active ? "Resting" : roles.get(m.id).name, bpm: 60 / m.period,
          frequency: m.lastSemi === null ? null : this.tone * Math.pow(2, m.lastSemi / 12), ending: m.ending })) };
    }
    pitchPalette(chord = this.chord, key = this.key) {
      const tones = CHORDS[chord].tones.map(n => pc(n + key));
      return { chord: tones, scale: [...new Set([...SCALE.map(n => pc(n + key)), ...tones])] };
    }
    choosePitch(member, at, chord, key, held) {
      const { scale } = this.pitchPalette(chord, key);
      const tones = CHORDS[chord].tones.map(n => pc(n + key));
      const roles = this.roles(), role = roles.get(member.id);
      const target = melodicTarget(member, this.tone, key, role.center);
      const others = [...held].filter(([id, semi]) => id !== member.id && semi !== null)
        .map(([, semi]) => ({ semi }));
      const bass = this.sounding.find(n => n.kind === "bass" && n.until > at);
      const peers = this.activeUpper().filter(m => m.id !== member.id &&
        this.sounding.some(n => n.performer === m.id && n.kind === "bell" && prominent(n, at)));
      // A pitch remains owned through its complete decay and room tail,
      // including after that player changes pitch, finishes, or leaves.
      const reserved = this.sounding.filter(n => n.kind === "bell" && n.performer !== member.id && n.until > at);
      const options = [];
      for (let semi = -12; semi <= 24; semi++) {
        const freq = this.tone * Math.pow(2, semi / 12);
        if (freq < BELL_FLOOR || freq > BELL_CEILING || (bass && semi < bass.semi) ||
            !scale.includes(pc(semi)) || [...others, ...reserved].some(n => pc(n.semi) === pc(semi)) ||
            !compatible(semi, others, tones, scale)) continue;
        const upper = [...others, { semi }];
        const roots = others.length ? this.bassOptions(upper, at, false, key).filter(o => !o.value.borrowed) : [];
        // Look ahead to a complete quartet while the first notes are chosen.
        // This leaves a usable extension and bass root for the fourth player.
        const expandable = roots.filter(o => this.canCompleteUpper(upper, MAX_UPPER_VOICES, tones, scale, o.value));
        const rootChoices = new Set(roots.map(o => pc(o.value.semi))).size;
        const overlap = overlapWeight(semi, this.sounding, at, member, null, tones, scale);
        if (!overlap) continue;
        const register = Math.abs(12 * Math.log2(freq / role.center));
        let weight = Math.exp(-Math.abs(semi - target) / 1.25) * Math.exp(-register / 18) * overlap;
        weight *= voiceLeadingWeight(member, semi, peers, tones, member.lastHarmony !== this.harmonySerial);
        if (tones.includes(pc(semi))) weight *= member.step % 16 >= 13 ? 1.5 : 1.1;
        if (tones.length >= 5 && tones.slice(3).includes(pc(semi))) weight *= 1.6;
        if (semi === member.lastSemi) weight *= 0.7;
        options.push({ value: semi, weight, rootChoices, expandable: expandable.length });
      }
      if (!options.length) return null;
      const expandable = options.filter(o => o.expandable);
      const rooted = options.filter(o => o.rootChoices);
      const viable = expandable.length ? expandable : rooted.length ? rooted : options;
      const flexible = viable.filter(o => o.rootChoices >= 2);
      const choices = flexible.length ? flexible : viable;
      return choose(choices, member.rng);
    }
    canCompleteUpper(held, target, chord, scale, bass) {
      if (held.length >= target) return true;
      const pool = [];
      for (let semi = -12; semi <= 24; semi++) {
        const freq = this.tone * 2 ** (semi / 12), distance = semi - bass.semi;
        if (freq >= BELL_FLOOR && freq <= BELL_CEILING && distance > 0 && scale.includes(pc(semi)) &&
            bass.tones.includes(pc(distance)) && (pc(distance) !== 11 || distance >= 11) &&
            (pc(distance) !== 6 || distance >= 18)) pool.push({ semi });
      }
      const complete = (notes, start) => {
        if (notes.length >= target) return true;
        for (let i = start; i < pool.length; i++) {
          const n = pool[i];
          if (!notes.some(old => pc(old.semi) === pc(n.semi)) && compatible(n.semi, notes, chord, scale) &&
              complete([...notes, n], i + 1)) return true;
        }
        return false;
      };
      return complete(held, 0);
    }
    releaseContacts(entries) {
      for (const [pair, ids] of this.contacts) {
        const members = ids.map(id => this.members.get(id));
        if (members.some(m => !m || m.ending || !m.active)) { this.contacts.delete(pair); continue; }
        for (const entry of entries) {
          const index = ids.indexOf(entry.member.id);
          if (index < 0) continue;
          const peer = members[1 - index];
          const nearest = peer.phase + Math.round((entry.at - peer.phase) / peer.period) * peer.period;
          if (Math.abs(entry.at - nearest) > ALIGNMENT_RELEASE + 1e-7) this.contacts.delete(pair);
        }
      }
    }
    synchronize(entries) {
      // Only actual, accepted strikes qualify. Clock projections and skipped
      // pulses cannot change harmony. New voices first establish their note.
      const voices = entries.filter(e => e.member.lastSemi !== null);
      if (voices.length !== entries.length || voices.length < 2 ||
          voices.at(-1).at - voices[0].at > ALIGNMENT_WINDOW + 1e-7) return null;
      let fresh = false;
      for (let i = 0; i < voices.length; i++) for (let j = i + 1; j < voices.length; j++) {
        const ids = [voices[i].member.id, voices[j].member.id].sort(), pair = ids.join("|");
        if (!this.contacts.has(pair)) fresh = true;
        this.contacts.set(pair, ids);
      }
      const at = voices[0].at;
      if (!fresh || at < this.nextAlignmentChange || at < this.bassLockUntil) return null;
      this.sounding = this.sounding.filter(n => n.until > at);
      const participants = new Set(voices.map(e => e.member.id));
      const held = new Map(this.activeUpper().map(m => [m.id, m.lastSemi]));
      const current = this.pitchPalette().chord;
      const fixed = [...held].filter(([id, semi]) => !participants.has(id) && semi !== null).map(([, semi]) => semi);
      const recent = this.events.filter(e => at - e.at < 45 && e.notes[0].kind === "bell")
        .map(e => pc(Math.round(12 * Math.log2(e.notes[0].freq / this.tone))));
      const keys = this.harmonySerial >= 2 && this.rng() < 0.12
        ? [this.key, pc(this.key + (this.rng() < 0.5 ? 7 : -7))] : [this.key];
      const options = keys.flatMap(key => CHORDS.map((c, chord) => {
        const palette = this.pitchPalette(chord, key);
        if (fixed.some(semi => !palette.scale.includes(pc(semi)))) return null;
        const shared = current.filter(n => palette.chord.includes(n)).length;
        const fit = recent.length ? recent.filter(n => palette.chord.includes(n)).length / recent.length : 0;
        const color = (c.tones.length >= 5 ? 2.5 : c.tones.length === 4 ? 1 : 0.5) *
          (c.name.startsWith("V") && !c.name.startsWith("IV") ? 0.5 : 1);
        return { value: { chord, key }, weight: color * (1 + shared) * (1 + fit) *
          (chord === this.chord && key === this.key ? 2.5 : 1) };
      }).filter(Boolean));
      const next = choose(options, this.rng), pitches = new Map();
      for (const { member, at: strikeAt } of voices) {
        const semi = this.choosePitch(member, strikeAt, next.chord, next.key, held);
        if (semi === null) return null; // Keep the old voicing; wait for a fresh meeting.
        pitches.set(member.id, semi);
        held.set(member.id, semi);
      }
      const palette = this.pitchPalette(next.chord, next.key);
      const notes = [...held.values()].filter(n => n !== null).map(semi => ({ semi }));
      if (!notes.every(n => compatible(n.semi, notes, palette.chord, palette.scale))) return null;
      if (next.chord === this.chord && next.key === this.key &&
          voices.every(e => pitches.get(e.member.id) === e.member.lastSemi)) return null;
      this.chord = next.chord;
      this.key = next.key;
      this.inversion = null;
      this.nextAlignmentChange = at + ALIGNMENT_COOLDOWN;
      const alignment = { id: ++this.harmonySerial, at, performers: [...participants], pitches };
      this.lastAlignment = { id: alignment.id, at, performers: alignment.performers };
      return alignment;
    }
    bassOptions(held, at, includeRinging = true, key = this.key) {
      const scale = SCALE.map(n => pc(n + key));
      const pcs = [...new Set(held.map(n => pc(n.semi)))];
      if (pcs.length < 2 || pcs.length !== held.length) return [];
      const fifthRoot = pcs.find(n => pcs.length === 2 && pcs.includes(pc(n + 7)));
      const borrowedRoot = fifthRoot === undefined ? null : pc(fifthRoot + 8);
      const ringing = includeRinging ? this.sounding.filter(n => n.kind === "bell" && prominent(n, at)) : [];
      const options = [];
      const lowest = Math.ceil(12 * Math.log2(BASS_FLOOR / this.tone));
      const highest = Math.floor(12 * Math.log2(BASS_CEILING / this.tone));
      for (let semi = lowest; semi <= highest; semi++) {
        const freq = this.tone * Math.pow(2, semi / 12), root = pc(semi);
        const borrowed = !scale.includes(root);
        if (freq < BASS_FLOOR || freq > BASS_CEILING || pcs.includes(root) ||
            held.some(n => n.semi <= semi) || (borrowed && root !== borrowedRoot)) continue;
        const notes = [...held, ...ringing];
        const families = BASS_FAMILIES.filter(f => (!borrowed || f.name === "maj9") && notes.every(n =>
          f.tones.includes(pc(n.semi - semi)) && (pc(n.semi - semi) !== 11 || n.semi - semi >= 11) &&
          (pc(n.semi - semi) !== 6 || n.semi - semi >= 18)));
        if (!families.length) continue;
        const rank = f => f.weight * (1 + f.color.filter(interval => pcs.includes(pc(root + interval))).length * 0.3);
        const family = families.sort((a, b) => rank(b) - rank(a))[0];
        const movement = this.lastBassSemi === null ? 0 : Math.abs(semi - this.lastBassSemi);
        options.push({ value: { semi, borrowed, family: family.name, tones: family.tones },
          weight: Math.exp(-movement / 9) * rank(family) * Math.pow(75 / freq, 0.7) });
      }
      return options;
    }
    chooseBass(held, at = 0) {
      const options = this.bassOptions(held, at);
      const borrowed = options.filter(o => o.value.borrowed), diatonic = options.filter(o => !o.value.borrowed);
      const useBorrowed = borrowed.length && this.bassRng() < 0.15;
      let choices = useBorrowed ? borrowed : diatonic;
      const differentRoots = choices.filter(o => this.lastBassSemi === null || pc(o.value.semi) !== pc(this.lastBassSemi));
      if (differentRoots.length) choices = differentRoots;
      return choices.length ? choose(choices, this.bassRng) : null;
    }
    organVoicing(bass, held, at, low = false) {
      const guides = { maj9: [4, 11, 2], m9: [3, 10, 2], "6/9": [4, 9, 2],
        "9sus4": [5, 10, 2], m11: [3, 10, 5], "13sus4": [5, 10, 9],
        "13": [4, 10, 9], "maj9#11": [4, 11, 6, 2] }[bass.family];
      const chord = [0, ...bass.tones].map(n => pc(n + bass.semi));
      const sounding = [...held, ...this.sounding.filter(n => n.kind === "bell" && prominent(n, at))];
      if (low) sounding.push({ semi: bass.semi });
      const intervals = [0, ...guides];
      const floor = low ? 41.2 : 82.4, ceiling = low ? 261.625 : 523.25;
      const targets = [110, 190, 260, 330, 390].map(freq => low ? freq / 2 : freq);
      const pools = intervals.map((interval, index) => {
        const options = [];
        for (let semi = Math.ceil(12 * Math.log2(floor / this.tone)); semi <= 30; semi++) {
          const freq = this.tone * 2 ** (semi / 12);
          if (freq < floor || freq > ceiling || (!low && semi <= bass.semi) ||
              (pc(semi - bass.semi) === 6 && semi - bass.semi < 18) || pc(semi) !== pc(bass.semi + interval) ||
              !compatible(semi, sounding, chord)) continue;
          options.push({ semi, distance: Math.abs(12 * Math.log2(freq / targets[index])) });
        }
        return options.sort((a, b) => a.distance - b.distance || a.semi - b.semi);
      });
      const fill = notes => {
        if (notes.length === intervals.length) return notes;
        for (const option of pools[notes.length]) {
          if (!compatible(option.semi, notes.map(semi => ({ semi })), chord)) continue;
          // Keep a root below the organ's guide tones and avoid low seconds.
          // The bass may double that root in another octave; it still defines
          // the same chord, even when the organ reaches beneath its register.
          if (low && ((notes.length && option.semi <= notes[0]) || [...notes, bass.semi].some(semi =>
              option.semi !== semi && Math.abs(option.semi - semi) < 3 &&
              this.tone * 2 ** (Math.max(option.semi, semi) / 12) < BELL_FLOOR))) continue;
          const result = fill([...notes, option.semi]);
          if (result) return result;
        }
        return null;
      };
      return fill([]);
    }
    organNotes(bass, held, at) {
      if (at < this.nextOrganAt) return [];
      const enter = this.organRng();
      if (this.organEntries && enter >= 0.65) return [];
      const original = this.organVoicing(bass, held, at);
      if (!original) return [];
      // A separate stream leaves entry times, envelopes, and musical draws alone.
      const low = this.organRegisterRng() < 0.85;
      const pitches = (low && this.organVoicing(bass, held, at, true)) || original;
      const duration = 55 + this.organRng() * 20, attack = 8 + this.organRng() * 4;
      const hold = 16 + this.organRng() * 8, volume = (0.04 + this.organRng() * 0.01) / pitches.length;
      this.nextOrganAt = at + duration + TAIL + 20;
      this.organEntries++;
      return pitches.map((semi, index) => ({ kind: "organ", freq: this.tone * 2 ** (semi / 12),
        duration, volume, tension: 0, instability: 0,
        production: { brightness: 0.2, panStart: -0.35 + index * 0.7 / (pitches.length - 1),
          panEnd: -0.35 + index * 0.7 / (pitches.length - 1) },
        envelope: { shape: "organ-pad", attack, hold, decay: duration - attack - hold } }));
    }
    makeBassEvent(at) {
      this.sounding = this.sounding.filter(n => n.until > at);
      const held = this.heldUpper(), target = this.upperTarget();
      const audible = held.filter(n => this.sounding.some(old => old.kind === "bell" &&
        old.performer === n.performer && old.at <= at && old.until > at));
      const bass = held.length === target && audible.length >= 2 && at >= this.bassLockUntil && this.occupiedUpper(at).size <= target
        ? this.chooseBass(held, at) : null;
      if (!bass) { this.bassDue = at + 5; return null; }
      const owner = this.activeUpper().sort((a, b) => b.deadline - a.deadline || a.id.localeCompare(b.id))[0];
      const duration = 28, attack = 3 + this.bassRng();
      const note = { kind: "bass", freq: this.tone * Math.pow(2, bass.semi / 12), duration,
        volume: 0.16 + this.bassRng() * 0.06, tension: 0, instability: 0,
        production: { panStart: 0, panEnd: 0, brightness: 0.2 },
        envelope: { shape: "bass-swell", attack, decay: duration - attack } };
      const event = { id: ++this.sequence, at, performer: owner.id,
        seed: Math.floor(this.bassRng() * 4294967296), notes: [note, ...this.organNotes(bass, held, at)], ending: false,
        harmony: CHORDS[this.chord].name, key: this.key, inversion: null, motion: "bass",
        bass: { root: pc(bass.semi), borrowed: bass.borrowed, family: bass.family,
          chord: [0, ...bass.tones].map(n => pc(n + bass.semi)), settledSince: this.lastUpperChange,
          upper: held.map(n => ({ ...n })) } };
      this.lastBassSemi = bass.semi;
      this.bassLockUntil = at + Math.max(...event.notes.map(n => n.duration)) + TAIL;
      this.bassRestUntil = this.bassLockUntil + 20 + this.bassRng() * 15;
      this.bassDue = this.bassRestUntil;
      for (const n of event.notes) this.sounding.push({ semi: Math.round(12 * Math.log2(n.freq / this.tone)),
        kind: n.kind, performer: owner.id, at, duration: n.duration,
        until: at + n.duration + TAIL, envelope: n.envelope });
      return event;
    }
    production(member, at, role, count) {
      // A separate random stream keeps production decisions out of melodic timing.
      const random = member.mixRng;
      if (member.panCenter === null) member.panCenter = role.pan;
      else member.panCenter += clamp(role.pan - member.panCenter, -0.18, 0.18);
      const panStart = clamp(member.panCenter + (random() - 0.5) * 0.035, -0.6, 0.6);
      const panEnd = clamp(panStart + (random() - 0.5) * 0.08, -0.6, 0.6);
      // Keep contrast across successive entries, and include the tails of voices
      // that have finished/left. This is a planning estimate, not microphone input.
      const peers = this.activeUpper().filter(m => m.id !== member.id)
        .map(m => m.brightness ?? 0);
      const tails = this.sounding.filter(n => n.performer !== member.id && n.kind === "bell")
        .map(n => (n.brightness || 0) * Math.exp(-Math.max(0, at - n.at) / (n.duration * 0.45)));
      const brightest = Math.max(0, ...peers, ...tails);
      const brightness = Math.min(0.26 + random() * 0.52, clamp(0.98 - brightest, 0.18, 0.78));
      member.brightness = brightness;
      const audible = new Set(this.activeUpper().map(m => m.id));
      for (const note of this.sounding)
        if (note.kind === "bell" && at - note.at < note.duration * 0.5) audible.add(note.performer);
      return { production: { panStart, panEnd, brightness },
        volume: 0.4 / Math.sqrt(Math.max(count, audible.size)) * (1 - 0.12 * brightness) *
          Math.min(1, Math.sqrt(member.period / 7.5)) };
    }
    makeEvent(member, at, alignment = null) {
      this.sounding = this.sounding.filter(n => n.until > at);
      const roles = this.roles(), role = roles.get(member.id);
      const { chord } = this.pitchPalette();
      const previous = member.lastSemi;
      let semi = alignment?.pitches.get(member.id) ?? previous;
      if (semi === null) {
        const held = new Map(this.activeUpper().map(m => [m.id, m.lastSemi]));
        if (alignment) for (const [id, pitch] of alignment.pitches) held.set(id, pitch);
        semi = this.choosePitch(member, at, this.chord, this.key, held);
      }
      if (semi === null) return null;
      const wantsEnd = at >= member.deadline;
      const duration = wantsEnd ? 45 : 30 + member.rng() * 30;
      const notes = [{ kind: "bell", freq: this.tone * Math.pow(2, semi / 12), duration,
        ...this.production(member, at, role, roles.size),
        tension: chord.includes(pc(semi)) ? (pc(semi) === chord[3] ? 0.24 : 0.12) : 0.25, instability: 0.12 }];
      const event = { id: ++this.sequence, at, performer: member.id,
        seed: Math.floor(member.rng() * 4294967296), notes, ending: wantsEnd,
        harmony: CHORDS[this.chord].name, key: this.key, inversion: this.inversion,
        motion: previous === null ? "enter" : semi === previous ? "hold" : "alignment" };
      const neighbors = this.sounding.filter(n => n.kind === "bell" && n.performer !== member.id &&
        n.at <= at && at - n.at <= ENVELOPE_CONTRAST_WINDOW).map(n => n.envelope);
      notes[0].envelope = bellEnvelope(event.seed, duration, neighbors);
      const env = notes[0].envelope;
      // Quick fades keep their compact synthesis window; long sounds carry
      // across several pulses instead of imposing a longer wait for a strike.
      if (env.shape === "swell-short") notes[0].duration = 9;
      const soundDuration = env.shape === "swell-short" ? env.attack + env.decay : duration;
      // Clocks keep their phase; a voice simply rests through some pulses.
      member.nextStrikeAt = at + 9 * Math.max(1, roles.size / 3) + member.spaceRng() * 3;
      if (alignment?.pitches.has(member.id)) event.alignment = {
        id: alignment.id, at: alignment.at, performers: alignment.performers
      };
      for (const note of notes) this.sounding.push({
        semi: Math.round(12 * Math.log2(note.freq / this.tone)), kind: note.kind,
        performer: member.id, at, duration: note.duration, until: at + soundDuration + TAIL,
        brightness: note.production.brightness, envelope: note.envelope, roomSeconds: roomSeconds(VERSION)
      });
      member.lastSemi = semi;
      if (previous === null || alignment?.pitches.has(member.id)) {
        member.lastKey = this.key;
        member.lastChord = chord;
        member.lastHarmony = this.harmonySerial;
        member.peerPitches = new Map([...this.members.values()].map(m => [m.id, m.lastSemi]));
        member.step++;
      }
      // End on the held pitch, even if no further meeting occurs.
      if (wantsEnd) {
        member.ending = true;
        member.endAt = Math.max(at + soundDuration + TAIL,
          ...this.sounding.filter(n => n.performer === member.id).map(n => n.until));
      }
      if (previous !== semi || alignment?.pitches.has(member.id) || wantsEnd) this.voicingChanged(at);
      return event;
    }
    plan(now, horizon = now + 2.5) {
      const ended = [];
      for (const member of this.members.values()) {
        if (!member.active && !member.ending && member.hasEntered && member.deadline <= now) {
          member.ending = true;
          member.endAt = Math.max(now, ...this.sounding.filter(n => n.performer === member.id).map(n => n.until));
        }
        if (member.ending && member.endAt <= now) {
          ended.push(member.id);
          this.members.delete(member.id);
        } else if (!member.ending && member.nextAt < now + 0.25) {
          for (const [pair, ids] of this.contacts) if (ids.includes(member.id)) this.contacts.delete(pair);
          member.pulse = Math.ceil((now + 0.25 - member.phase) / member.period);
          member.nextAt = member.phase + member.pulse * member.period;
        }
      }
      const events = [];
      for (let guard = 0; guard < MAX_MEMBERS * 8; guard++) {
        const upcoming = [...this.members.values()].filter(m => !m.ending)
          .sort((a, b) => a.nextAt - b.nextAt || a.id.localeCompare(b.id));
        if (upcoming.length && this.bassDue <= Math.min(horizon, upcoming[0].nextAt)) {
          // A suspended scheduler skips an overdue bass entry, never catches up.
          if (this.bassDue < now + 0.25) { this.bassDue = now + 15; continue; }
          const event = this.makeBassEvent(this.bassDue);
          if (event) { events.push(event); this.events.push(event); }
          continue;
        }
        if (!upcoming.length || upcoming[0].nextAt > horizon) break;
        const first = upcoming[0].nextAt;
        this.rotateUpper(first);
        // Include the full 120 ms encounter even across the normal lookahead
        // boundary, without moving any timestamp or splitting a meeting in two.
        const group = upcoming.filter(m => m.nextAt - first <= ALIGNMENT_WINDOW + 1e-7 && m.nextAt < this.bassDue)
          .map(member => ({ member, at: member.nextAt }));
        this.releaseContacts(group);
        const accepted = [];
        for (const entry of group) {
          const { member, at } = entry;
          member.nextAt = member.phase + (++member.pulse) * member.period;
          if (!member.active || at < member.nextStrikeAt) continue;
          if (member.lastSemi !== null && at < member.deadline && member.spaceRng() < 0.08) continue;
          this.attacks = this.attacks.filter(e => e.at > at - 60);
          if (this.attacks.length + accepted.length < MAX_BELL_ATTACKS) accepted.push(entry);
        }
        const alignment = this.synchronize(accepted);
        for (const { member, at } of accepted) {
          const event = this.makeEvent(member, at, alignment);
          if (event) {
            events.push(event);
            this.events.push(event);
            this.attacks.push({ at, performer: member.id });
          }
        }
      }
      events.sort((a, b) => a.at - b.at || a.id - b.id);
      this.events.sort((a, b) => a.at - b.at || a.id - b.id);
      this.events = this.events.filter(e => e.at >= now - SCORE_SECONDS);
      return { events, ended };
    }
    snapshot(now) {
      const events = this.events.filter(e => e.at <= now && e.at >= now - SCORE_SECONDS);
      const origin = events[0]?.at || now;
      return { format: "open-modular", version: VERSION, seed: this.seed, tone: this.tone,
        events: events.map(({ at, ...e }) => ({ ...e, time: at - origin })) };
    }
  }

  function validateScore(input) {
    const fail = () => { throw Error("This is not a supported Open Modular score."); };
    const number = (n, min, max) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
    const seed = n => number(n, 0, 4294967295) && Number.isInteger(n);
    if (!input || input.format !== "open-modular" || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, VERSION].includes(input.version) ||
        !seed(input.seed) || !validTone(input.tone, input.version) ||
        !Array.isArray(input.events) || !input.events.length ||
        input.events.length > (input.version >= 4 ? MAX_EVENTS : input.version === 3 ? 2048 : 512)) fail();
    const scale = registerScale(input.version);
    let previous = -1;
    const attacks = [];
    const events = input.events.map((e, i) => {
      if (!e || !number(e.time, 0, SCORE_SECONDS) || e.time < previous || !seed(e.seed) ||
          typeof e.performer !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(e.performer) ||
          !Array.isArray(e.notes) || !e.notes.length || e.notes.length > (input.version >= 9 ? 6 : 2)) fail();
      previous = e.time;
      while (attacks.length && attacks[0] <= e.time - 60) attacks.shift();
      if (attacks.length >= (input.version >= 4 ? MAX_ATTACKS : input.version === 3 ? 64 : 15)) fail();
      attacks.push(e.time);
      const notes = e.notes.map((n, j) => {
        const kindValid = input.version >= 9 ? (j === 0 ? ["bell", "bass"].includes(n?.kind) &&
          (e.notes.length === 1 || n.kind === "bass" && e.notes.length >= 5) : n?.kind === "organ")
          : input.version >= 6 ? e.notes.length === 1 && ["bell", "bass"].includes(n?.kind)
          : n?.kind === (j === 0 ? "bell" : "bass");
        if (!n || !kindValid ||
            !number(n.freq, n.kind === "bell" ? 110 * scale : n.kind === "organ" ? (input.version >= 10 ? 41.2 : 82.4) * scale : bassFloor(input.version),
              (n.kind === "organ" ? 523.25 : input.version >= 6 && n.kind === "bass" ? 174.62 : 415.30) * scale) ||
            !number(n.duration, n.kind === "organ" ? 55 : 5, n.kind === "organ" ? 75 : input.version >= 8 && n.kind === "bell" ? 60 : 40) ||
            !number(n.volume, 0, n.kind === "organ" ? (input.version >= 10 ? 0.0125 : 0.025) : 0.5) ||
            !number(n.tension, 0, 1) || !number(n.instability, 0, 1)) fail();
        const clean = { kind: n.kind, freq: n.freq, duration: n.duration, volume: n.volume,
          tension: n.tension, instability: n.instability };
        if (input.version >= 2) {
          const p = n.production;
          if (!p || !number(p.panStart, -0.6, 0.6) || !number(p.panEnd, -0.6, 0.6) ||
              !number(p.brightness, 0.18, 0.78) ||
              (n.kind === "bass" && (p.panStart !== 0 || p.panEnd !== 0))) fail();
          clean.production = { panStart: p.panStart, panEnd: p.panEnd, brightness: p.brightness };
        }
        if (input.version >= 5 && n.kind === "bell") {
          const p = n.envelope;
          if (!p || !["original", "swell-short", "swell-long"].includes(p.shape) ||
              !number(p.attack, p.shape === "original" ? 0.01 : input.version >= 6 ? 1 : 0.25,
                p.shape === "original" ? 0.01 : input.version >= 6 ? 5 : 1) ||
              !number(p.decay, 0.05, n.duration) ||
              p.attack + p.decay > n.duration + 1e-9 ||
              (input.version >= 6 && p.shape !== "original" && p.curve !== "continuous") ||
              (p.shape === "swell-short" ? p.decay > 1 : Math.abs(p.attack + p.decay - n.duration) > 1e-9)) fail();
          clean.envelope = { shape: p.shape, attack: p.attack, decay: p.decay };
          if (input.version >= 6 && p.shape !== "original") clean.envelope.curve = "continuous";
        }
        if (input.version >= 6 && n.kind === "bass") {
          const p = n.envelope;
          if (!p || p.shape !== "bass-swell" || !number(p.attack, 3, 4) ||
              !number(p.decay, 1, n.duration) || Math.abs(p.attack + p.decay - n.duration) > 1e-9) fail();
          clean.envelope = { shape: p.shape, attack: p.attack, decay: p.decay };
        }
        if (n.kind === "organ") {
          const p = n.envelope;
          if (!p || p.shape !== "organ-pad" || !number(p.attack, 8, 12) || !number(p.hold, 16, 24) ||
              !number(p.decay, 19, 51) || Math.abs(p.attack + p.hold + p.decay - n.duration) > 1e-9) fail();
          clean.envelope = { shape: p.shape, attack: p.attack, hold: p.hold, decay: p.decay };
        }
        return clean;
      });
      return { id: i + 1, time: e.time, seed: e.seed, performer: e.performer,
        ending: e.ending === true, notes };
    });
    return { format: "open-modular", version: input.version, seed: input.seed, tone: input.tone, events };
  }
  const api = { VERSION, MAX_MEMBERS, MAX_UPPER_VOICES, MAX_BELL_ATTACKS, BELL_FLOOR, BELL_CEILING, BASS_FLOOR, BASS_CEILING, bassFloor, validTone, SCORE_SECONDS, MIN_BPM, MAX_BPM, MAX_ATTACKS, MAX_EVENTS, TAIL, roomSeconds, roomProfile, CHORDS, BASS_FAMILIES, ALIGNMENT_WINDOW, ALIGNMENT_RELEASE, ALIGNMENT_COOLDOWN, ENVELOPE_CONTRAST_WINDOW, clock, random, bellEnvelope,
    melodicTarget, prominent, chordDissonanceAllowed, voiceLeadingWeight, overlapWeight, Ensemble, validateScore };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OpenModular = api;
})(globalThis);
