/* Open Modular — shared chord blocks and retained historical tail handoffs.
 * Pure composition and score validation; used by the shared worker and tests.
 * This has its own score version and does not change solo engines 1 or 3. */
(function(root) {
  "use strict";
  const VERSION = 55;
  const BELL_PROFILES = Object.freeze([
    { ratio: 2.00, index: 0.85, cutoff: 4.8, spread: 1.2, balance: 0.72 },
    { ratio: 2.73, index: 1.15, cutoff: 4.2, spread: 2.4, balance: 0.62 },
    { ratio: 3.48, index: 0.95, cutoff: 6.0, spread: 1.6, balance: 0.78 },
    { ratio: 1.50, index: 1.45, cutoff: 3.8, spread: 3.0, balance: 0.66 },
    { ratio: 2.24, index: 1.05, cutoff: 5.3, spread: 2.0, balance: 0.70 },
    { ratio: 3.98, index: 0.75, cutoff: 5.8, spread: 1.0, balance: 0.80 },
    { ratio: 2.48, index: 1.35, cutoff: 4.5, spread: 2.8, balance: 0.64 },
    { ratio: 3.12, index: 1.00, cutoff: 5.0, spread: 1.8, balance: 0.75 }
  ].map(Object.freeze));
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
  const MAX_FOREGROUND = 3, MIN_RESTRIKE = 6, REVIEW_PERIOD = 0.5;
  const FOREGROUND_ON = 0.22, FOREGROUND_OFF = 0.18, HARMONIC_LEVEL = 0.03;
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
    { name: "IVmaj9#11", tones: [5, 9, 0, 4, 7, 11] },
    { name: "Isus2", tones: [0, 2, 7] }, { name: "Isus4", tones: [0, 5, 7] }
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
  function bellEnvelope(seed, duration, neighbors = [], policy = {}) {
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
      { value: "swell-long", weight: 0.4 * (policy.preferLong ? 2.5 : 1) }
    ].filter(s => (s.value !== "swell-short" || !policy.lasting) &&
      (s.value === "swell-long" ? intervals.length : !neighbors.some(e => e.shape === s.value)));
    if (!shapes.length) return null;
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
  // The renderer and conductor share these gain breakpoints. Room energy is
  // deliberately a deterministic estimate, not analyser/microphone feedback.
  function bellGainPoints(note, peak) {
    const e = note.envelope, end = e.shape === "swell-short" ? e.attack + e.decay : note.duration;
    if (["chord-strike", "chord-swell", "bass-block"].includes(e.shape)) {
      const safePeak = Math.max(0.0001, peak);
      return [{ time: 0, value: 0, curve: "set" },
        { time: e.attack, value: safePeak, curve: "linear" },
        { time: e.attack + Math.min(0.4, (end - e.attack - e.release) * 0.35), value: safePeak * e.body, curve: "exponential" },
        { time: end - e.release, value: safePeak * e.body * 0.7, curve: "exponential" },
        { time: end - 0.005, value: 0.0001, curve: "exponential" },
        { time: end, value: 0, curve: "linear" }];
    }
    const points = [{ time: 0, value: 0.0001, curve: "set" },
      { time: e.attack, value: Math.max(0.0001, peak), curve: e.shape === "original" ? "exponential" : "linear" }];
    points.push({ time: e.shape === "original" ? end : end - 0.005, value: 0.0001, curve: "exponential" });
    if (e.shape !== "original") points.push({ time: end, value: 0, curve: "linear" });
    return points;
  }
  function gainAt(points, time) {
    if (time < 0) return 0;
    for (let i = 1; i < points.length; i++) if (time <= points[i].time) {
      const a = points[i - 1], b = points[i], x = clamp((time - a.time) / (b.time - a.time), 0, 1);
      return b.curve === "exponential" ? a.value * (b.value / a.value) ** x : a.value + (b.value - a.value) * x;
    }
    return points.at(-1).value;
  }
  function bellPeaks(seed, volume) {
    const rng = random(seed), count = 2 + Math.floor(rng() * 2);
    rng(); // planBell's base modulation ratio
    const amplitudes = Array.from({ length: count }, () => { rng(); return rng(); });
    const sum = amplitudes.reduce((a, b) => a + b, 0);
    return amplitudes.map(a => a / sum * volume);
  }
  function bellEnergy(note, seed) {
    const end = note.envelope.shape === "swell-short" ? note.envelope.attack + note.envelope.decay : note.duration;
    const peaks = note.kind === "bell" ? bellPeaks(seed, note.volume) : [note.volume];
    const curves = peaks.map(peak => note.kind === "organ" ? [
      { time: 0, value: 0, curve: "set" }, { time: note.envelope.attack, value: peak, curve: "linear" },
      { time: note.envelope.attack + note.envelope.hold, value: peak, curve: "linear" },
      { time: end - 0.01, value: Math.min(0.00001, peak), curve: "exponential" },
      { time: end, value: 0, curve: "linear" }
    ] : bellGainPoints(note, peak));
    const times = [...new Set([0, note.envelope.attack, end - 0.005, end, end + roomSeconds(VERSION),
      ...curves.flatMap(points => points.map(p => p.time)),
      ...Array.from({ length: Math.ceil((end + roomSeconds(VERSION)) * 10) + 1 }, (_, i) => i / 10)])]
      .filter(t => t >= 0).sort((a, b) => a - b);
    const wet = [0, 0, 0], taus = [25 / 6, 18 / 6, 8 / 6], weights = [0.55, 0.35, 0.1];
    const levels = [], foreground = [];
    let previous = 0, previousDry = 0, open = null, harmonicUntil = 0;
    for (const t of times) {
      const dry = t >= end || note.volume === 0 ? 0 : curves.reduce((sum, p) => sum + gainAt(p, t), 0) / note.volume;
      for (let i = 0; i < wet.length; i++) {
        const fall = Math.exp(-(t - previous) / taus[i]);
        wet[i] = wet[i] * fall + (dry * dry + previousDry * previousDry) * 0.5 * (1 - fall);
      }
      const level = t >= end + roomSeconds(VERSION) ? 0 : Math.max(dry, 0.35 * Math.sqrt(wet.reduce((sum, p, i) => sum + p * weights[i], 0)));
      const before = levels.at(-1) ?? 0;
      const crossing = threshold => previous + (t - previous) * clamp((threshold - before) / (level - before), 0, 1);
      if (open === null && level >= FOREGROUND_ON) open = crossing(FOREGROUND_ON);
      if (open !== null && level < FOREGROUND_OFF) { foreground.push([open, crossing(FOREGROUND_OFF)]); open = null; }
      if (level >= HARMONIC_LEVEL) harmonicUntil = t;
      levels.push(level); previous = t; previousDry = dry;
    }
    if (open !== null) foreground.push([open, times.at(-1)]);
    return { times, levels, foreground, harmonicUntil };
  }
  function estimatedLevel(energy, time) {
    if (time < 0 || time >= energy.times.at(-1)) return 0;
    let low = 0, high = energy.times.length - 1;
    while (high - low > 1) { const mid = (low + high) >>> 1; if (energy.times[mid] <= time) low = mid; else high = mid; }
    const x = (time - energy.times[low]) / (energy.times[high] - energy.times[low]);
    return energy.levels[low] + (energy.levels[high] - energy.levels[low]) * x;
  }
  function pivotProbability(state, at) {
    if (at < state.upperFreezeUntil || state.suspension) return 0;
    const ramp = (n, a, b) => clamp((n - a) / (b - a), 0, 1);
    return 0.04 + 0.96 * Math.max(ramp(at - state.startedAt, 25, 40),
      ramp(state.moveCount, state.developQuota, state.developQuota + 4));
  }
  function prominent(note, at) {
    if (note.energy) return estimatedLevel(note.energy, at - note.at) >= HARMONIC_LEVEL;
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
    return ([1, 11].includes(pc(distance)) && distance >= 11) || (pc(distance) === 6 && distance >= 18);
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
    constructor({ seed, tone, now, durationLimit = Infinity }) {
      this.performanceDeadline = now + durationLimit;
      if (!validTone(tone)) throw Error("Choose a root from 110 to 200 Hz in 1 Hz steps.");
      this.seed = seed >>> 0;
      this.tone = tone;
      this.rng = random(this.seed);
      this.bassRng = random((this.seed ^ 0xBA550) >>> 0);
      this.organRng = random((this.seed ^ 0x4F524741) >>> 0);
      this.organRegisterRng = random((this.seed ^ 0x4F524752) >>> 0);
      this.nextOrganAt = now;
      this.organEntries = 0;
      this.formRng = random((this.seed ^ 0x464F524D) >>> 0);
      this.organRestPending = false;
      this.organRestUntil = now;
      this.closing = null;
      this.rotationRng = random((this.seed ^ 0x524F5441) >>> 0);
      this.textureRng = random((this.seed ^ 0x54455854) >>> 0);
      this.textureLimit = MAX_UPPER_VOICES;
      this.nextTexture = now + 30 + this.textureRng() * 10;
      this.barePassage = null;
      this.bloomPendingUntil = 0;
      this.texturePassages = 0;
      this.shortArcReserved = false;
      this.members = new Map();
      this.exportPlayers = [];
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
      this.harmonyRng = random((this.seed ^ 0x4841524D) >>> 0);
      this.handoffRng = random((this.seed ^ 0x48414E44) >>> 0);
      this.freezeRng = random((this.seed ^ 0x46524545) >>> 0);
      this.chordState = { homePc: 0, bassRoot: null, chordTones: [...CHORDS[this.chord].tones],
        startedAt: now, moveCount: 0, developQuota: 3 + Math.floor(this.harmonyRng() * 3),
        upperFreezeUntil: now, lastBorrowedAt: -Infinity, suspension: null, revision: 0 };
      this.pendingHandoff = null;
      this.pendingBass = null;
      this.harmonicMemory = [];
      this.carriedTone = null;
      this.lastClearBellAt = -Infinity;
      this.colorRng = random((this.seed ^ 0x434F4C52) >>> 0);
      this.nextReviewAt = now + 2.5;
      this.lastPlannedAt = now;
      this.initialBassAt = now + 15 + this.bassRng() * 10;
    }
    join(id, { seed, length, now }) {
      if (this.members.has(id)) return;
      if (this.members.size >= MAX_MEMBERS) throw Error("This ensemble already has eight windows.");
      if (!["short", "long", "infinite"].includes(length)) throw Error("Choose Short, Long, or Infinite.");
      this.cancelClosing();
      const rng = random(seed);
      const duration = length === "short" ? 60 : length === "long" ? 600 + Math.floor(rng() * 1201) : Infinity;
      // Timing depends only on this voice's seed and start, never on its peers,
      // melodic choices, or the ensemble size. Separate clocks naturally drift.
      const timingRng = random((seed ^ 0x54494D45) >>> 0);
      const period = 60 / (MIN_BPM + timingRng() * (MAX_BPM - MIN_BPM));
      const phase = now + 2.5 + timingRng() * 3;
      const active = this.occupiedUpper(now).size < this.textureLimit && now >= this.bassLockUntil;
      const usedProfiles = new Set([...this.members.values()].map(m => m.bellProfile));
      const preferredProfile = Math.floor(random((seed ^ 0x42454C4C) >>> 0)() * BELL_PROFILES.length);
      const bellProfile = Array.from({ length: BELL_PROFILES.length }, (_, i) => (preferredProfile + i) % BELL_PROFILES.length)
        .find(index => !usedProfiles.has(index));
      this.members.set(id, {
        id, seed: seed >>> 0, length, rng, period, phase, pulse: 0, bellProfile,
        melodyRng: random((seed ^ 0x4D454C) >>> 0), cadence: null,
        mixRng: random((seed ^ 0xC01A0B0) >>> 0), panCenter: null, brightness: null,
        spaceRng: random((seed ^ 0x53504143) >>> 0), nextStrikeAt: now,
        active, activeSince: now, restSince: now, hasEntered: active, targetDuration: duration,
        nextAt: phase, deadline: active ? Math.min(now + duration, this.performanceDeadline) : Infinity,
        step: 0, lastSemi: null, lastKey: null, lastChord: [],
        lastHarmony: -1, peerPitches: new Map(), ending: false, endAt: Infinity,
        entryCount: 0, lastStrikeAt: -Infinity,
        firstSemi: null, motif: [], motifIndex: null, motifStartedAt: null,
        motifRng: random((seed ^ 0x4D4F5446) >>> 0), nextMotifAt: now + 70
      });
      this.exportPlayers = [...this.members.values()].map(m => ({ id: m.id, seed: m.seed, length: m.length }));
    }
    exportRecipe() {
      return { planner: "handoff", seed: this.seed, tone: this.tone, players: this.exportPlayers.map(p => ({ ...p })) };
    }
    leave(id, now) {
      if (this.pendingHandoff?.memberId === id) this.pendingHandoff = null;
      if (this.chordState.suspension?.performer === id) this.chordState.suspension = null;
      if (this.carriedTone?.performer === id) this.carriedTone = null;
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
        this.bassLockUntil = now;
        this.chordState.upperFreezeUntil = now;
        this.chordState.bassRoot = this.lastBassSemi === null ? null : pc(this.lastBassSemi);
        this.chordState.chordTones = [...CHORDS[this.chord].tones].map(n => pc(n + this.key));
        this.pendingBass = null;
        this.initialBassAt = now + 15;
        this.bassDue = this.lastBassSemi === null ? Infinity : now + 15;
      }
      this.voicingChanged(now);
    }
    cancelClosing() {
      if (!this.closing) return;
      for (const member of this.members.values()) {
        if (!member.ending && member.preClosingDeadline !== undefined) member.deadline = member.preClosingDeadline;
        delete member.preClosingDeadline;
      }
      this.closing = null;
    }
    prepareClosing(at) {
      if (this.closing || this.barePassage) return;
      const members = [...this.members.values()].filter(m => !m.ending);
      if (!members.length || members.some(m => !m.hasEntered || !Number.isFinite(m.deadline) || m.active && m.lastSemi === null)) return;
      const end = Math.max(...members.map(m => m.deadline));
      const span = Math.min(45, Math.max(...members.map(m => Math.min(m.targetDuration, this.performanceDeadline))) * 0.25);
      if (at < end - span) return;
      const order = members.filter(m => m.active).sort((a,b) => b.deadline - a.deadline || a.id.localeCompare(b.id));
      if (!order.length) return;
      this.closing = { startedAt: at, end, finalPerformer: order[0].id };
      this.pendingBass = null;
      this.bassDue = Infinity;
      // Return to an earlier harmony only if every held voice and tail permits it.
      if (at >= this.chordState.upperFreezeUntil && !this.chordState.suspension && !this.carriedTone) {
        const held = this.heldUpper();
        const remembered = this.harmonicMemory.find(h => held.every(n => h.tones.includes(pc(n.semi)) &&
          this.safePitch(this.members.get(n.performer), n.semi, at, h.tones)));
        if (remembered) {
          this.chord = remembered.chord;
          this.chordState.chordTones = [...remembered.tones];
          this.chordState.revision = ++this.harmonySerial;
        }
      }
      for (const member of members.filter(m => !m.active)) {
        member.ending = true;
        member.endAt = Math.max(at, ...this.sounding.filter(n => n.performer === member.id).map(n => n.until));
      }
      order.forEach((member, index) => {
        member.preClosingDeadline = member.deadline;
        member.deadline = Math.min(member.deadline, Math.max(at + 2, end - index * 6));
        member.motifIndex = null;
      });
    }
    recallGesture(member, at) {
      if (member.motif.length < 2 || at < member.nextMotifAt) return null;
      if (member.motifIndex === null) {
        member.motifIndex = 0;
        member.motifStartedAt = at;
      }
      if (at - member.motifStartedAt > 40) {
        member.motifIndex = null;
        member.nextMotifAt = at + 70 + member.motifRng() * 60;
        return null;
      }
      const semi = member.motif[member.motifIndex];
      if (!this.pitchPalette().chord.includes(pc(semi)) || !this.safePitch(member, semi, at)) return null;
      return { semi, motion: "recall" };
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
      if (!this.closing && !this.barePassage && this.chordState.bassRoot === null && this.heldUpper().length >= 2 && !Number.isFinite(this.bassDue))
        this.bassDue = Math.max(at + 0.25, this.initialBassAt, this.bassRestUntil);
    }
    rotateUpper(at) {
      const unfinished = [...this.members.values()].filter(m => !m.ending);
      if (!this.shortArcReserved && !this.closing && at >= this.nextTexture && unfinished.length >= 2 &&
          unfinished.every(m => m.length === "short")) {
        this.shortArcReserved = true;
        for (const m of unfinished) if (m.hasEntered) {
          m.beforeArcDeadline = m.deadline;
          m.deadline = Math.min(this.performanceDeadline, Math.max(m.deadline, at + 150));
        }
      }
      if (this.closing || at < this.bassLockUntil || this.pendingBass) return;
      const waiting = () => [...this.members.values()].filter(m => !m.active && !m.ending)
        .sort((a, b) => a.restSince - b.restSince || a.id.localeCompare(b.id));
      const retire = () => {
        const outgoing = this.activeUpper().filter(m => m.id !== this.chordState.suspension?.performer && m.id !== this.carriedTone?.performer)
          .sort((a, b) => a.activeSince - b.activeSince || a.id.localeCompare(b.id))[0];
        if (!outgoing) return at;
        if (this.pendingHandoff?.memberId === outgoing.id) this.pendingHandoff = null;
        outgoing.active = false;
        outgoing.lastSemi = null;
        outgoing.restSince = at;
        return Math.max(at, ...this.sounding.filter(n => n.kind === "bell" && n.performer === outgoing.id).map(n => n.until));
      };
      let textureChanged = false;
      if (at >= this.nextTexture) {
        const count = unfinished.length;
        const previousLimit = this.textureLimit;
        if (this.barePassage) {
          this.barePassage = null;
          this.texturePassages++;
          this.bloomPendingUntil = at + 60;
          this.textureLimit = MAX_UPPER_VOICES;
          this.nextTexture = at + 90 + this.textureRng() * 45;
          this.nextRotation = at + 60 + this.rotationRng() * 30;
          this.bassDue = at + 0.25;
        } else if (count >= 2 && at + 100 < this.performanceDeadline) {
          this.textureLimit = 2;
          this.pendingBass = null;
          this.bassDue = Infinity;
          let settled = at;
          while (this.activeUpper().length > this.upperTarget()) settled = Math.max(settled, retire());
          settled = Math.max(settled, ...this.sounding.filter(n => n.kind !== "bell" ||
            !this.members.get(n.performer)?.active || n.semi !== this.members.get(n.performer)?.lastSemi).map(n => n.until));
          this.barePassage = { clearAt: settled, until: settled + 10 };
          this.nextTexture = settled + 10;
          this.nextRotation = this.nextTexture;
          for (const m of unfinished) if (m.beforeArcDeadline !== undefined) {
            m.deadline = Math.min(this.performanceDeadline, Math.max(m.beforeArcDeadline, this.nextTexture + 75));
            delete m.beforeArcDeadline;
          }
        } else {
          this.nextTexture = at + 90;
        }
        textureChanged = previousLimit !== this.textureLimit;
        if (textureChanged) this.voicingChanged(at);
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
          member.deadline = Math.min(at + member.targetDuration, this.performanceDeadline);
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
        chordState: { ...this.chordState, chordAge: Math.max(0, this.lastPlannedAt - this.chordState.startedAt) },
        members: [...this.members.values()].map(m => ({ id: m.id, length: m.length,
          role: m.ending ? "Finishing" : !m.active ? "Resting" : roles.get(m.id).name, bpm: 60 / m.period,
          frequency: m.lastSemi === null ? null : this.tone * Math.pow(2, m.lastSemi / 12), ending: m.ending })) };
    }
    pitchPalette(chord = this.chord, key = this.key) {
      const tones = chord === this.chord && key === this.key ? this.chordState.chordTones : CHORDS[chord].tones.map(n => pc(n + key));
      return { chord: tones, scale: SCALE.map(n => pc(n + key)) };
    }
    choosePitch(member, at, chord, key, held) {
      const { scale } = this.pitchPalette(chord, key);
      const tones = this.pitchPalette(chord, key).chord;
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
            !compatible(semi, others, tones, scale) || !this.safePitch(member, semi, at, tones)) continue;
        const upper = [...others, { semi }];
        const roots = others.length ? this.bassOptions(upper, at, false, key).filter(o => !o.value.borrowed) : [];
        // Look ahead to a complete quartet while the first notes are chosen.
        // This leaves a usable extension and bass root for the fourth player.
        const expandable = roots.filter(o => this.canCompleteUpper(upper, MAX_UPPER_VOICES, tones, scale, o.value));
        const rootChoices = new Set(roots.map(o => pc(o.value.semi))).size;
        const ninthPotential = roots.some(o => [[2, 4, 7, 11], [2, 3, 7, 10]].some(intervals =>
          upper.every(n => intervals.includes(pc(n.semi - o.value.semi)))));
        const overlap = overlapWeight(semi, this.sounding, at, member, null, tones, scale);
        if (!overlap) continue;
        const register = Math.abs(12 * Math.log2(freq / role.center));
        let weight = Math.exp(-Math.abs(semi - target) / 1.25) * Math.exp(-register / 18) * overlap;
        weight *= voiceLeadingWeight(member, semi, peers, tones, member.lastHarmony !== this.harmonySerial);
        if (tones.includes(pc(semi))) weight *= member.step % 16 >= 13 ? 1.5 : 1.1;
        if (tones.length >= 5 && tones.slice(3).includes(pc(semi))) weight *= 1.6;
        if (semi === member.lastSemi) weight *= 0.7;
        options.push({ value: semi, weight: weight * (ninthPotential ? 3 : 1), rootChoices, expandable: expandable.length });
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
    safePitch(member, semi, at, chord = this.pitchPalette().chord, strict = false) {
      const freq = this.tone * 2 ** (semi / 12), scale = SCALE.map(n => pc(n + this.key));
      if (freq < BELL_FLOOR || freq > BELL_CEILING || !scale.includes(pc(semi))) return false;
      const others = this.heldUpper().filter(n => n.performer !== member.id);
      const resolution = this.chordState.suspension || this.carriedTone;
      if (resolution && resolution.performer !== member.id) others.push({ semi: resolution.resolveToSemi });
      const owned = this.sounding.filter(n => n.kind === "bell" && n.performer !== member.id && n.until > at);
      if ([...others, ...owned].some(n => pc(n.semi) === pc(semi))) return false;
      const ringing = this.sounding.filter(n => n.at <= at && n.until > at && prominent(n, at));
      if (ringing.some(n => n.kind !== "bell" && n.bassChord && !n.bassChord.includes(pc(semi)))) return false;
      if (ringing.some(n => n.kind === "bass" && semi <= n.semi)) return false;
      const peers = [...others, ...ringing];
      if (strict && peers.some(n => [1, 6, 11].includes(pc(semi - n.semi)) &&
          !scaleSeventhAllowed(semi, n.semi, scale))) return false;
      return compatible(semi, peers, chord, scale);
    }
    pivot(at, kind, chord = this.chord, bass = null) {
      const old = { chord: this.chord, tones: [...this.chordState.chordTones], bassRoot: this.chordState.bassRoot };
      if (!this.harmonicMemory.length || this.harmonicMemory.at(-1).tones.join() !== old.tones.join())
        this.harmonicMemory.push(old);
      this.harmonicMemory = this.harmonicMemory.slice(-8);
      this.chord = chord;
      this.harmonySerial++;
      Object.assign(this.chordState, { startedAt: at, moveCount: 0,
        developQuota: 3 + Math.floor(this.harmonyRng() * 3), revision: this.harmonySerial,
        chordTones: bass ? [0, ...bass.tones].map(n => pc(n + bass.semi)) : CHORDS[chord].tones.map(n => pc(n + this.key)) });
      return { kind, revision: this.harmonySerial };
    }
    proposeSlide(member, at) {
      if (member.lastSemi === null) return null;
      const held = this.heldUpper().filter(n => n.performer !== member.id), choices = [];
      for (const delta of [-2, -1, 1, 2]) {
        const semi = member.lastSemi + delta, pitches = [...held.map(n => pc(n.semi)), pc(semi)];
        for (let chord = 0; chord < CHORDS.length; chord++) {
          const tones = CHORDS[chord].tones.map(n => pc(n + this.key));
          if (pitches.every(n => tones.includes(n)) && this.safePitch(member, semi, at, tones) &&
              held.every(n => this.safePitch(this.members.get(n.performer), n.semi, at, tones)))
            choices.push({ value: { semi, chord }, weight: (chord === this.chord ? 0.35 : 1) *
              (tones.length >= 5 ? 2.5 : 1) * (this.harmonicMemory.slice(0, -1).some(h => h.chord === chord) ? 1.8 : 1) / (1 + tones.length - pitches.length) });
        }
      }
      return choices.length ? choose(choices, this.harmonyRng) : null;
    }
    develop(member, at) {
      const previous = member.lastSemi;
      if (previous === null) return { semi: this.choosePitch(member, at, this.chord, this.key,
        new Map(this.activeUpper().map(m => [m.id, m.lastSemi]))), motion: "enter" };
      const chord = this.pitchPalette().chord, options = [];
      for (let semi = -12; semi <= 24; semi++) {
        if (!this.safePitch(member, semi, at)) continue;
        if (semi === previous) options.push({ value: { semi, motion: "hold" }, weight: 0.35 });
        else if (Math.abs(semi - previous) === 12)
          options.push({ value: { semi, motion: "register" }, weight: 0.2 });
        else if (chord.includes(pc(semi))) options.push({ value: { semi, motion: "develop" },
          weight: 0.35 * Math.exp(-Math.abs(semi - previous) / 5) });
      }
      // A suspension belongs to one performer and reserves its resolution.
      // Do not introduce one while a pitched accompaniment is prominent.
      if (!this.chordState.suspension && !this.carriedTone && this.activeUpper().length > 1 && chord.includes(pc(previous)) &&
          !this.sounding.some(n => n.kind !== "bell" && prominent(n, at))) {
        const root = this.chordState.bassRoot ?? pc(CHORDS[this.chord].tones[0] + this.key);
        for (const delta of [-2, -1, 1, 2]) {
          const semi = previous + delta;
          if (!chord.includes(pc(semi)) && [2, 5].includes(pc(semi - root)) && this.safePitch(member, semi, at, chord, true))
            options.push({ value: { semi, motion: "suspend", resolveToSemi: previous }, weight: 0.1 });
        }
      }
      // A held pitch remains a safe continuity fallback when every move is blocked.
      return options.length ? choose(options, this.harmonyRng) : { semi: previous, motion: "hold" };
    }
    conduct(member, at, ending = false) {
      const state = this.chordState, previous = member.lastSemi;
      if (state.suspension?.performer === member.id) {
        const semi = state.suspension.resolveToSemi;
        return this.safePitch(member, semi, at) ? { semi, motion: "resolve" } : null;
      }
      if (ending && previous !== null) return { semi: previous, motion: "hold" };
      if (previous !== null && this.activeUpper().some(m => m.lastSemi === null)) return { semi: previous, motion: "hold" };
      if (this.carriedTone?.performer === member.id && at >= state.upperFreezeUntil) {
        const carried = this.carriedTone;
        if (this.safePitch(member, carried.resolveToSemi, at)) {
          this.carriedTone = null;
          return { semi: carried.resolveToSemi, motion: "carry-resolve" };
        }
        return { semi: previous, motion: "hold" };
      }
      if (at < state.upperFreezeUntil || this.pendingBass) return previous === null ? null : { semi: previous, motion: "hold" };
      if (!this.closing && at < this.bloomPendingUntil && previous !== null) return { semi: previous, motion: "hold" };
      if (this.closing) {
        const semi = member.firstSemi;
        return semi !== null && this.pitchPalette().chord.includes(pc(semi)) && this.safePitch(member, semi, at)
          ? { semi, motion: semi === previous ? "hold" : "recall" } : { semi: previous, motion: "hold" };
      }
      if (!this.carriedTone && !state.suspension) {
        const recall = this.recallGesture(member, at);
        if (recall) return recall;
      }
      if (this.activeUpper().length > 1 && previous !== null && !this.carriedTone && this.harmonyRng() < pivotProbability(state, at)) {
        if (!this.barePassage && at >= Math.max(this.bassRestUntil, state.startedAt + 15) && !state.suspension && this.harmonyRng() < 0.65) {
          const bass = this.chooseBass(this.heldUpper(), at);
          if (bass && (this.lastBassSemi === null || pc(bass.semi) !== pc(this.lastBassSemi)))
            return { semi: previous, motion: "hold", bass };
        }
        const slide = this.proposeSlide(member, at);
        if (slide) return { ...slide, motion: "slide" };
      }
      return this.develop(member, at);
    }
    foregroundIntervals(extra = null) {
      const notes = this.sounding.filter(n => n.kind === "bell" && n.energy);
      if (extra) notes.push(extra);
      return notes.flatMap(n => n.energy.foreground.map(([a, b]) => [n.at + a, n.at + b]));
    }
    roomFits(at, energy) {
      const intervals = this.foregroundIntervals({ at, energy });
      if (this.pendingHandoff) for (const [a, b] of this.pendingHandoff.draft.energy.foreground)
        intervals.push([this.pendingHandoff.at + a, this.pendingHandoff.at + b]);
      const boundaries = intervals.flatMap(([a, b]) => [[a, 1], [b, -1]])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let count = 0;
      for (const [time, delta] of boundaries) {
        count += delta;
        if (time >= at && count > MAX_FOREGROUND) return false;
      }
      return true;
    }
    floorAt(at) {
      const intervals = this.foregroundIntervals();
      let count = intervals.filter(([a, b]) => a <= at && b > at).length;
      if (count <= 1) return at;
      const edges = intervals.flatMap(([a, b]) => [[a, 1], [b, -1]])
        .filter(([t]) => t > at && t <= at + 10).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [time, delta] of edges) { count += delta; if (count <= 1) return time; }
      return Infinity;
    }
    draftBell(member, at, reason = "pulse") {
      const rng = random((member.seed ^ Math.imul(member.entryCount + 1, 0x9E3779B9) ^ 0x45564E54) >>> 0);
      const ending = at >= member.deadline, duration = ending ? 45 : 30 + rng() * 30;
      const seed = Math.floor(rng() * 4294967296);
      const neighbors = this.sounding.filter(n => n.kind === "bell" && n.performer !== member.id &&
        n.at <= at && at - n.at <= ENVELOPE_CONTRAST_WINDOW + (reason === "handoff" ? 1.2 : 0)).map(n => n.envelope);
      const pending = this.pendingHandoff;
      if (pending && pending.memberId !== member.id && Math.abs(pending.at - at) <= ENVELOPE_CONTRAST_WINDOW)
        neighbors.push(pending.draft.note.envelope);
      const envelope = bellEnvelope(seed, duration, neighbors, { lasting: reason !== "pulse" || ending,
        preferLong: reason === "response" });
      if (!envelope) return null;
      const mixRng = random((member.seed ^ Math.imul(member.entryCount + 1, 0x85EBCA6B) ^ 0x4D4958) >>> 0);
      const mix = this.production(member, at, this.roles().get(member.id), this.roles().size, mixRng);
      const note = { kind: "bell", duration: envelope.shape === "swell-short" ? 9 : duration,
        volume: mix.volume, production: { ...mix.production, bellProfile: member.bellProfile }, envelope, tension: 0.12, instability: 0.12 };
      return { seed, note, energy: bellEnergy(note, seed), panCenter: mix.panCenter, ending, reason };
    }
    reserveHandoff(at, response = null) {
      if (this.pendingHandoff) return;
      const floor = this.floorAt(at);
      if (!response && !Number.isFinite(floor)) return;
      const candidates = this.activeUpper().filter(m => m.id !== response?.performer)
        .sort((a, b) => a.lastStrikeAt - b.lastStrikeAt || a.activeSince - b.activeSince || a.id.localeCompare(b.id));
      if (!candidates.length) return;
      const member = candidates[0], reason = response ? "response" : "handoff";
      const gap = response ? 2 + this.handoffRng() * 2 : 1 + this.handoffRng() * 2;
      const target = (response ? response.at : floor) + gap;
      let when = Math.max(at + 0.25, target, member.lastStrikeAt + MIN_RESTRIKE, member.nextStrikeAt);
      const draft = this.draftBell(member, when, reason);
      if (!draft) return;
      // Handoff timing refers to the audible rise, not the peak five seconds later.
      if (!response) when = Math.max(at + 0.25, target - draft.energy.foreground[0][0],
        member.lastStrikeAt + MIN_RESTRIKE, member.nextStrikeAt);
      if (response && when > response.at + 4 + 1e-9) return;
      if (!this.roomFits(when, draft.energy)) return;
      this.pendingHandoff = { memberId: member.id, at: when, draft, floorAt: floor };
    }
    bassOptions(held, at, includeRinging = true, key = this.key) {
      const scale = SCALE.map(n => pc(n + key));
      const pcs = [...new Set(held.map(n => pc(n.semi)))];
      if (pcs.length < 2 || pcs.length !== held.length) return [];
      const fifthRoot = pcs.length === 2 && pcs.includes(this.chordState.homePc) && pcs.includes(pc(this.chordState.homePc + 7))
        ? this.chordState.homePc : undefined;
      const borrowedRoot = fifthRoot === undefined ? null : pc(fifthRoot + 8);
      const ringing = includeRinging ? this.sounding.filter(n => n.at <= at && prominent(n, at)) : [];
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
          (f.tones.includes(pc(n.semi - semi)) || n.kind !== "bell" && pc(n.semi - semi) === 0) &&
          (pc(n.semi - semi) !== 11 || Math.abs(n.semi - semi) >= 11) &&
          (pc(n.semi - semi) !== 6 || Math.abs(n.semi - semi) >= 18)));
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
      const useBorrowed = borrowed.length && at - this.chordState.lastBorrowedAt >= 180 && this.bassRng() < 0.1;
      let choices = useBorrowed ? borrowed : diatonic;
      const differentRoots = choices.filter(o => this.lastBassSemi === null || pc(o.value.semi) !== pc(this.lastBassSemi));
      if (differentRoots.length) choices = differentRoots;
      const remembered = choices.filter(o => this.harmonicMemory.slice(0, -1).some(h =>
        h.tones.length === o.value.tones.length + 1 &&
        [0, ...o.value.tones].every(n => h.tones.includes(pc(n + o.value.semi)))));
      if (remembered.length && this.colorRng() < 0.3) choices = remembered;
      return choices.length ? choose(choices, this.bassRng) : null;
    }
    organVoicing(bass, held, at, low = false) {
      const guides = { maj9: [4, 11, 2], m9: [3, 10, 2], "6/9": [4, 9, 2],
        "9sus4": [5, 10, 2], m11: [3, 10, 5], "13sus4": [5, 10, 9],
        "13": [4, 10, 9], "maj9#11": [4, 11, 6, 2] }[bass.family];
      const chord = [0, ...bass.tones].map(n => pc(n + bass.semi));
      const sounding = [...held, ...this.sounding.filter(n => n.kind === "bell" && prominent(n, at))];
      if (low) sounding.push({ semi: bass.semi });
      const heldClasses = new Set(held.map(n => pc(n.semi - bass.semi)));
      const anchors = guides.slice(0, 2);
      const colors = [...new Set([...guides.slice(2), ...bass.tones])].filter(n => !anchors.includes(n))
        .sort((a, b) => Number(heldClasses.has(a)) - Number(heldClasses.has(b)));
      const intervals = [0, ...anchors, ...colors.slice(0, guides.length - 2)];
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
      if (this.closing || this.barePassage || at < Math.max(this.nextOrganAt, this.organRestUntil)) return [];
      if (this.organRestPending) {
        this.organRestPending = false;
        this.organRestUntil = at + 45 + this.formRng() * 25;
        return [];
      }
      const enter = this.organRng();
      if (this.organEntries && enter >= 0.65) return [];
      const original = this.organVoicing(bass, held, at);
      if (!original) return [];
      // A separate stream leaves entry times, envelopes, and musical draws alone.
      const low = this.organRegisterRng() < 0.85;
      const pitches = (low && this.organVoicing(bass, held, at, true)) || original;
      const duration = 55 + this.organRng() * 20, attack = 8 + this.organRng() * 4;
      const hold = 16 + this.organRng() * 8, volume = (0.04 + this.organRng() * 0.004) / pitches.length;
      this.nextOrganAt = at + duration + TAIL + 20;
      this.organEntries++;
      this.organRestPending = this.formRng() < 0.45;
      const weights = pitches.map(semi => held.some(n => pc(n.semi) === pc(semi)) ? 0.85 : 1);
      const weightTotal = weights.reduce((a, b) => a + b, 0);
      return pitches.map((semi, index) => ({ kind: "organ", freq: this.tone * 2 ** (semi / 12),
        duration, volume: volume * pitches.length * weights[index] / weightTotal, tension: 0, instability: 0,
        production: { brightness: 0.2, panStart: -0.35 + index * 0.7 / (pitches.length - 1),
          panEnd: -0.35 + index * 0.7 / (pitches.length - 1) },
        envelope: { shape: "organ-pad", attack, hold, decay: duration - attack - hold } }));
    }
    reserveBassPivot(at) {
      if (this.closing || this.barePassage || this.pendingBass || Number.isFinite(this.bassDue) || this.carriedTone || this.chordState.suspension ||
          at < Math.max(this.bassRestUntil, this.chordState.startedAt + 15, this.chordState.upperFreezeUntil)) return;
      const held = this.heldUpper();
      if (held.length !== this.upperTarget() || held.filter(n => this.sounding.some(old =>
          old.kind === "bell" && old.performer === n.performer && old.energy &&
          estimatedLevel(old.energy, at + 4 - old.at) >= 0.18)).length < 2) return;
      const bass = this.chooseBass(held, at);
      if (!bass || this.lastBassSemi !== null && pc(bass.semi) === pc(this.lastBassSemi)) return;
      this.pendingBass = { choice: bass };
      this.bassDue = at + 0.25;
    }
    makeBassEvent(at) {
      if (this.closing || this.barePassage) { this.bassDue = Infinity; return null; }
      this.sounding = this.sounding.filter(n => n.until > at);
      const held = this.heldUpper(), target = this.upperTarget();
      const audible = held.filter(n => this.sounding.some(old => old.kind === "bell" &&
        old.performer === n.performer && old.at <= at && old.until > at));
      const reserved = this.pendingBass?.choice;
      const selected = reserved ? this.bassOptions(held, at).find(o => o.value.semi === reserved.semi &&
        o.value.family === reserved.family)?.value : null;
      const bass = held.length === target && audible.length >= 2 && at >= Math.max(this.bassRestUntil, this.chordState.startedAt + 15) &&
        !this.chordState.suspension && this.occupiedUpper(at).size <= target
        ? (selected || this.chooseBass(held, at)) : null;
      if (!bass) { this.bassDue = at + 5; return null; }
      const owner = this.activeUpper().sort((a, b) => b.deadline - a.deadline || a.id.localeCompare(b.id))[0];
      const duration = 28, attack = 3 + this.bassRng();
      const note = { kind: "bass", freq: this.tone * Math.pow(2, bass.semi / 12), duration,
        volume: 0.16 + this.bassRng() * 0.06, tension: 0, instability: 0,
        production: { panStart: 0, panEnd: 0, brightness: 0.2 },
        envelope: { shape: "bass-swell", attack, decay: duration - attack } };
      const clearBells = held.filter(n => this.sounding.some(old => old.kind === "bell" &&
        old.performer === n.performer && old.energy && estimatedLevel(old.energy, at - old.at) >= 0.18)).length;
      const bassLed = clearBells <= 1 && this.formRng() < 0.6;
      const event = { id: ++this.sequence, at, performer: owner.id,
        seed: Math.floor(this.bassRng() * 4294967296), notes: [note, ...(bassLed ? [] : this.organNotes(bass, held, at))], ending: false,
        harmony: CHORDS[this.chord].name, key: this.key, inversion: null, motion: "bass",
        bass: { arrival: bassLed ? "bass-led" : "bells-first", root: pc(bass.semi), borrowed: bass.borrowed, family: bass.family,
          chord: [0, ...bass.tones].map(n => pc(n + bass.semi)), settledSince: this.chordState.startedAt,
          upper: held.map(n => ({ ...n })) } };
      this.bloomPendingUntil = 0;
      this.lastBassSemi = bass.semi;
      this.pivot(at + attack, "bass", this.chord, bass);
      this.chordState.bassRoot = pc(bass.semi);
      if (bass.borrowed) this.chordState.lastBorrowedAt = at;
      this.bassLockUntil = at + attack + 10 + this.freezeRng() * 5;
      this.chordState.upperFreezeUntil = this.bassLockUntil;
      this.carriedTone = null;
      const chord = this.chordState.chordTones;
      for (const upper of held) {
        const interval = pc(upper.semi - bass.semi);
        if (![2, 10, 11].includes(interval)) continue;
        const member = this.members.get(upper.performer);
        const targets = [-1, 1, -2, 2].map(delta => upper.semi + delta).filter(semi =>
          [3, 4, 7].includes(pc(semi - bass.semi)) && this.safePitch(member, semi, at, chord));
        if (targets.length) {
          this.carriedTone = { performer: upper.performer, semi: upper.semi, resolveToSemi: targets[0] };
          break;
        }
      }
      this.bassRestUntil = at + duration + TAIL;
      this.bassDue = Infinity;
      this.pendingBass = null;
      event.conductor = { kind: "bass", revision: this.chordState.revision, bassRoot: this.chordState.bassRoot,
        upperFreezeUntil: this.chordState.upperFreezeUntil, chordTones: [...this.chordState.chordTones] };
      event.bass.freezeUntil = this.bassLockUntil;
      if (bassLed) {
        // Let the low swell speak before the upper voicing is re-articulated.
        // Existing tails continue and every pitch still obeys the arrival freeze.
        this.activeUpper().sort((a,b) => a.lastStrikeAt - b.lastStrikeAt || a.id.localeCompare(b.id))
          .forEach((m,i) => { m.nextStrikeAt = Math.max(m.nextStrikeAt, at + attack + 2 + i * 1.5); });
        this.pendingHandoff = null;
      }
      for (const n of event.notes) this.sounding.push({ semi: Math.round(12 * Math.log2(n.freq / this.tone)),
        kind: n.kind, performer: owner.id, at, duration: n.duration,
        until: at + n.duration + TAIL, envelope: n.envelope,
        energy: bellEnergy(n, event.seed), bassChord: [...event.bass.chord] });
      return event;
    }
    production(member, at, role, count, random = member.mixRng) {
      // A separate random stream keeps production decisions out of melodic timing.
      const panCenter = member.panCenter === null ? role.pan : member.panCenter + clamp(role.pan - member.panCenter, -0.18, 0.18);
      const panStart = clamp(panCenter + (random() - 0.5) * 0.035, -0.6, 0.6);
      const panEnd = clamp(panStart + (random() - 0.5) * 0.08, -0.6, 0.6);
      // Keep contrast across successive entries, and include the tails of voices
      // that have finished/left. This is a planning estimate, not microphone input.
      const peers = this.activeUpper().filter(m => m.id !== member.id)
        .map(m => m.brightness ?? 0);
      const tails = this.sounding.filter(n => n.performer !== member.id && n.kind === "bell")
        .map(n => (n.brightness || 0) * Math.exp(-Math.max(0, at - n.at) / (n.duration * 0.45)));
      const brightest = Math.max(0, ...peers, ...tails);
      const brightness = Math.min(0.26 + random() * 0.52, clamp(0.98 - brightest, 0.18, 0.78));
      const audible = new Set(this.activeUpper().map(m => m.id));
      for (const note of this.sounding)
        if (note.kind === "bell" && at - note.at < note.duration * 0.5) audible.add(note.performer);
      return { production: { panStart, panEnd, brightness }, panCenter,
        volume: 0.4 / Math.sqrt(Math.max(this.barePassage ? MAX_UPPER_VOICES : 1, count, audible.size)) * (1 - 0.12 * brightness) *
          Math.min(1, Math.sqrt(member.period / 7.5)) };
    }
    makeEvent(member, at, draft = null) {
      if (this.closing?.finalPerformer === member.id && at >= member.deadline) {
        const others = [...this.members.values()].filter(m => m.id !== member.id);
        if (others.some(m => !m.ending) || others.some(m => at < m.lastStrikeAt + 6) ||
            this.sounding.some(n => n.until > at + 45 + TAIL - 6)) return null;
      }
      this.sounding = this.sounding.filter(n => n.until > at);
      draft ??= this.draftBell(member, at);
      if (!draft || !this.roomFits(at, draft.energy)) return null;
      const ending = at >= member.deadline;
      const proposal = this.conduct(member, at, ending);
      if (!proposal || proposal.semi === null) return null;
      const previous = member.lastSemi;
      let semi = proposal.semi, clearBell = false;
      // Recolor an existing struck event; never add an attack or change its envelope.
      if (!this.closing && !this.barePassage && !ending && draft.note.envelope.shape === "original" && at - this.lastClearBellAt >= 25 &&
          at >= this.chordState.upperFreezeUntil && at - this.chordState.startedAt >= 8 &&
          !this.pendingBass && !this.carriedTone && !this.chordState.suspension &&
          ["hold", "develop", "register"].includes(proposal.motion) &&
          random((draft.seed ^ 0x434C4541) >>> 0)() < 0.35) {
        const choices = Array.from({ length: 37 }, (_, i) => i - 12).filter(n =>
          this.tone * 2 ** (n / 12) >= 260 && this.pitchPalette().chord.includes(pc(n)) && this.safePitch(member, n, at));
        if (choices.length) {
          semi = choices.reduce((a, b) => Math.abs(a - proposal.semi) <= Math.abs(b - proposal.semi) ? a : b);
          clearBell = true;
          this.lastClearBellAt = at;
          proposal.motion = semi === previous ? "hold" : Math.abs(semi - previous) === 12 ? "register" : "develop";
        }
      }
      if (proposal.motion === "slide") this.pivot(at, "slide", proposal.chord);
      if (proposal.motion === "resolve") this.chordState.suspension = null;
      if (proposal.motion === "suspend") this.chordState.suspension = {
        performer: member.id, neighborPc: pc(semi), resolveToSemi: proposal.resolveToSemi
      };
      const note = { ...draft.note, freq: this.tone * 2 ** (semi / 12),
        tension: this.pitchPalette().chord.includes(pc(semi)) ? 0.12 : 0.25 };
      if (clearBell) {
        note.production = { ...note.production, brightness: 0.65, clearBell: true };
        note.instability = 0.04;
      }
      const event = { id: ++this.sequence, at, performer: member.id, seed: draft.seed, notes: [note],
        ending, harmony: CHORDS[this.chord].name, key: this.key, inversion: this.inversion,
        motion: proposal.motion, trigger: draft.reason,
        conductor: { kind: proposal.motion, revision: this.chordState.revision,
          bassRoot: this.chordState.bassRoot, chordTones: [...this.chordState.chordTones],
          upperFreezeUntil: this.chordState.upperFreezeUntil } };
      const soundDuration = note.envelope.shape === "swell-short" ? note.envelope.attack + note.envelope.decay : note.duration;
      this.sounding.push({ semi, kind: "bell", performer: member.id, at, duration: note.duration,
        until: at + soundDuration + TAIL, brightness: note.production.brightness,
        envelope: note.envelope, roomSeconds: roomSeconds(VERSION), energy: draft.energy });
      member.lastSemi = semi;
      if (member.firstSemi === null) member.firstSemi = semi;
      if (proposal.motion === "recall" && !this.closing && member.motifIndex !== null) {
        if (++member.motifIndex >= member.motif.length) {
          member.motifIndex = null;
          member.nextMotifAt = at + 70 + member.motifRng() * 60;
        }
      } else if (!this.closing && member.motif.length < 3 && member.motif.at(-1) !== semi) {
        member.motif.push(semi);
      }
      member.lastStrikeAt = at;
      member.nextStrikeAt = at + MIN_RESTRIKE;
      // A semitone suspension resolves only after its own old pitch is quiet.
      if (proposal.motion === "suspend" && Math.abs(semi - proposal.resolveToSemi) === 1)
        member.nextStrikeAt = Math.max(member.nextStrikeAt, at + draft.energy.harmonicUntil + 0.2);
      member.entryCount++;
      member.panCenter = draft.panCenter;
      member.brightness = note.production.brightness;
      member.lastKey = this.key;
      member.lastChord = [...this.chordState.chordTones];
      member.lastHarmony = this.harmonySerial;
      member.peerPitches = new Map([...this.members.values()].map(m => [m.id, m.lastSemi]));
      member.step++;
      this.chordState.moveCount++;
      if (ending) {
        member.ending = true;
        member.endAt = Math.max(at + soundDuration + TAIL,
          ...this.sounding.filter(n => n.performer === member.id).map(n => n.until));
        if (this.chordState.suspension?.performer === member.id) this.chordState.suspension = null;
        if (this.carriedTone?.performer === member.id) this.carriedTone = null;
      }
      if (previous !== semi || ending) this.voicingChanged(at);
      if (proposal.bass && !ending) {
        this.pendingBass = { choice: proposal.bass };
        this.bassDue = at + 0.25;
      }
      return event;
    }
    plan(now, horizon = now + 2.5) {
      const ended = [], events = [];
      for (const member of this.members.values()) {
        if (!member.active && !member.ending && member.hasEntered && member.deadline <= now) {
          member.ending = true;
          member.endAt = Math.max(now, ...this.sounding.filter(n => n.performer === member.id).map(n => n.until));
        }
        if (member.ending && member.endAt <= now) {
          ended.push(member.id);
          this.members.delete(member.id);
          if (this.chordState.suspension?.performer === member.id) this.chordState.suspension = null;
          if (this.carriedTone?.performer === member.id) this.carriedTone = null;
        } else if (!member.ending && member.nextAt < now + 0.25) {
          member.pulse = Math.ceil((now + 0.25 - member.phase) / member.period);
          member.nextAt = member.phase + member.pulse * member.period;
        }
      }
      // A suspended scheduler drops missed entries; it never catches up in a burst.
      if (this.nextReviewAt < now + 0.25) this.nextReviewAt = now + 0.25;
      if (this.pendingHandoff && this.pendingHandoff.at < now + 0.25) this.pendingHandoff = null;
      if (this.bassDue < now + 0.25) { this.bassDue = now + 15; this.pendingBass = null; }
      for (let guard = 0; guard < 256; guard++) {
        const upcoming = [...this.members.values()].filter(m => !m.ending)
          .sort((a, b) => a.nextAt - b.nextAt || a.id.localeCompare(b.id));
        if (!upcoming.length) break;
        const at = Math.min(upcoming[0].nextAt, this.nextReviewAt, this.pendingHandoff?.at ?? Infinity, this.bassDue);
        if (at > horizon) break;
        this.lastPlannedAt = at;
        this.sounding = this.sounding.filter(n => n.until > at);
        this.prepareClosing(at);
        this.rotateUpper(at);
        // Rotation may cancel the reservation whose timestamp selected this turn.
        if (at !== this.bassDue && at !== this.nextReviewAt && at !== this.pendingHandoff?.at && at !== upcoming[0].nextAt) continue;
        let event = null;
        if (at === this.bassDue) {
          event = this.makeBassEvent(at);
          if (!event) this.pendingBass = null;
        } else if (at === this.nextReviewAt) {
          this.nextReviewAt += REVIEW_PERIOD;
          this.reserveHandoff(at);
          this.reserveBassPivot(at);
          continue;
        } else {
          let member, draft;
          const pending = this.pendingHandoff;
          if (pending?.at === at) {
            this.pendingHandoff = null;
            member = this.members.get(pending.memberId);
            draft = pending.draft;
          } else {
            member = upcoming[0];
            member.nextAt = member.phase + (++member.pulse) * member.period;
            if (this.pendingHandoff?.memberId === member.id) continue;
          }
          if (!member?.active || member.ending || at < member.nextStrikeAt) continue;
          this.attacks = this.attacks.filter(e => e.at > at - 60);
          if (this.attacks.length >= MAX_BELL_ATTACKS) continue;
          event = this.makeEvent(member, at, draft);
          if (event) this.attacks.push({ at, performer: member.id });
        }
        if (event) {
          events.push(event); this.events.push(event);
          if (event.notes[0].kind === "bell" && event.notes[0].envelope.shape === "original" && this.handoffRng() < 0.7)
            this.reserveHandoff(at, event);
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
      return { format: "open-modular", version: 17, seed: this.seed, tone: this.tone,
        events: events.map(({ at, ...e }) => ({ ...e, time: at - origin })) };
    }
  }

  // Version 18: collective chord blocks. The older Ensemble remains available
  // for reproducing handoff recipes; neither planner changes recorded scores.
  const BLOCK_CHORDS = CHORDS.filter(c => ["Imaj9", "vi9", "IVmaj9", "ii9", "I6/9", "IV6/9", "V9sus4"].includes(c.name));
  const voicingCache = new Map();
  function blockVoicings(tone, chord, count) {
    const key = `${tone}/${chord.name}/${!!chord.includeRoot}/${count}`;
    if (voicingCache.has(key)) return voicingCache.get(key);
    const tones = chord.includeRoot ? chord.tones : chord.tones.slice(1), choices = [], found = [];
    for (let semi = -24; semi <= 24; semi++) {
      const freq = tone * 2 ** (semi / 12);
      if (freq >= BELL_FLOOR && freq <= BELL_CEILING && tones.includes(pc(semi))) choices.push(semi);
    }
    function visit(notes, from) {
      if (notes.length === count) { found.push(notes); return; }
      for (let i = from; i < choices.length; i++) {
        const n = choices[i];
        if (notes.some(old => pc(old) === pc(n) || n - old < 3 || (pc(n - old) === 6 && n - old < 18))) continue;
        visit([...notes, n], i + 1);
      }
    }
    visit([], 0);
    voicingCache.set(key, found);
    return found;
  }
  function blockEnvelope(seed, duration, swell = false, bass = false) {
    const rng = random((seed ^ 0x454E5642) >>> 0);
    const attack = bass ? 0.025 : swell ? 1 + rng() * Math.min(2.5, duration * 0.48 - 1) : 0.005;
    return { shape: bass ? "bass-block" : swell ? "chord-swell" : "chord-strike", attack,
      decay: duration - attack, body: bass ? 0.65 : 0.35 + rng() * 0.2,
      release: Math.min(duration * 0.2, 0.55 + rng() * 0.25) };
  }
  function blockFM(seed, duration) {
    const rng = random((seed ^ 0x464D424C) >>> 0);
    const type = Math.floor(rng() * 3), shade = 0.9 + rng() * 0.2;
    const curves = [[1.6, 0.65, 1.1, 0.3], [1.4, 0.35, 0.8, 1.25], [1.7, 1.1, 0.35, 0.7]];
    return [0, 0.2, 0.65, 1].map((fraction, i) => ({ time: fraction * duration, level: curves[type][i] * shade }));
  }
  class BlockEnsemble {
    constructor({ seed, tone, now, durationLimit = Infinity }) {
      if (!validTone(tone)) throw Error("Choose a root from 110 to 200 Hz in 1 Hz steps.");
      this.seed = seed >>> 0; this.tone = tone; this.members = new Map(); this.events = [];
      this.exportPlayers = []; this.sequence = 0; this.blockIndex = 0; this.harmonySerial = 0;
      this.origin = now + 2.5; this.nextAt = this.origin; this.lastPlannedAt = now;
      this.performanceDeadline = this.origin + durationLimit;
      this.harmonyRng = random(this.seed ^ 0x4348424C);
      this.timingRng = random(this.seed ^ 0x424C544D);
      this.textureRng = random(this.seed ^ 0x424C5458);
      this.eventRng = random(this.seed ^ 0x424C4556);
      this.chord = BLOCK_CHORDS[this.harmonyRng() < 0.5 ? 0 : 3];
      this.chordBlocks = 0; this.chordQuota = 2; this.span = 4;
      this.history = []; this.previousVoicing = []; this.bassSemi = null;
    }
    join(id, { seed, length, now }) {
      if (this.members.has(id)) return;
      if (this.members.size >= MAX_MEMBERS) throw Error("This ensemble already has eight windows.");
      if (!["short", "long", "infinite"].includes(length)) throw Error("Choose Short, Long, or Infinite.");
      const used = new Set([...this.members.values()].map(m => m.bellProfile));
      const first = Math.floor(random(seed ^ 0x42454C4C)() * BELL_PROFILES.length);
      const bellProfile = Array.from({ length: BELL_PROFILES.length }, (_, i) => (first + i) % BELL_PROFILES.length).find(p => !used.has(p));
      const duration = length === "short" ? 90 : length === "long" ? 600 + Math.floor(random(seed)() * 1201) : Infinity;
      const usedPans = new Set([...this.members.values()].map(m => m.pan));
      const pan = [-0.48, 0.48, -0.16, 0.16, -0.32, 0.32, -0.05, 0.05].find(p => !usedPans.has(p));
      this.members.set(id, { id, seed: seed >>> 0, length, bellProfile, pan, lastSemi: null,
        rng: random(seed ^ 0x424C4E54), deadline: Math.min(Math.max(this.origin, now) + duration, this.performanceDeadline),
        active: false, ending: false, endAt: Infinity });
      this.exportPlayers = [...this.members.values()].map(m => ({ id: m.id, seed: m.seed, length: m.length }));
    }
    leave(id, now) {
      this.members.delete(id);
      // Dispatched notes in the common output are allowed to finish. Their
      // score entries therefore remain, including the scheduler's lookahead.
    }
    exportRecipe() { return { planner: "blocks", seed: this.seed, tone: this.tone, players: this.exportPlayers.map(p => ({ ...p })) }; }
    state() {
      return { tone: this.tone, seed: this.seed, harmony: this.chord.name, blockDuration: this.span,
        nextAt: this.nextAt, alignmentCount: this.harmonySerial,
        members: [...this.members.values()].map(m => ({ id: m.id, length: m.length, ending: m.ending,
          role: m.ending ? "Finishing" : !m.active ? "Resting" : this.members.size === 1 ? "Solo" : "Bell voice",
          bpm: 60 / this.span, frequency: m.lastSemi === null ? null : this.tone * 2 ** (m.lastSemi / 12) })) };
    }
    selectVoicing(players, change) {
      let options = blockVoicings(this.tone, this.chord, players.length);
      // Every pitch set is ordered and contains distinct pitch classes. Favor
      // economical movement and a clear top line; revoicings must actually move.
      const scored = options.map(notes => {
        let cost = 0;
        for (let i = 0; i < notes.length; i++) {
          const old = players[i].lastSemi ?? this.previousVoicing[i] ?? (notes.length === 1 ? 9 : -2 + i * 5);
          cost += Math.abs(notes[i] - old) * (i === notes.length - 1 ? 1.4 : 1);
        }
        if (!change && notes.length === this.previousVoicing.length && notes.every((n, i) => n === this.previousVoicing[i])) cost += 16;
        return { value: notes, cost };
      }).sort((a, b) => a.cost - b.cost);
      if (!scored.length) throw Error("No chord voicing fits this register.");
      const best = scored[0].cost;
      const result = choose(scored.filter(o => o.cost <= best + 6).map(o => ({ value: o.value, weight: Math.exp(-(o.cost - best) / 2) })), this.harmonyRng);
      this.previousVoicing = [...result];
      return result;
    }
    makeBlock(at) {
      const available = [...this.members.values()].filter(m => !m.ending);
      if (!available.length) return [];
      const count = this.blockVoiceLimit ? this.blockVoiceLimit(at, available.length) :
        Math.min(available.length, this.blockIndex % 12 === 8 ? 2 : MAX_UPPER_VOICES);
      const offset = Math.floor(this.blockIndex / 2) % available.length;
      const players = Array.from({ length: count }, (_, i) => available[(offset + i) % available.length]);
      // Keep a window in its existing register whenever practical.
      players.sort((a, b) => (a.lastSemi ?? 0) - (b.lastSemi ?? 0) || a.id.localeCompare(b.id));
      let change = this.blockIndex === 0 || this.chordBlocks >= this.chordQuota;
      if (this.prepareHarmony) change = this.prepareHarmony(at, count);
      else {
        if (change && this.blockIndex) {
          const options = BLOCK_CHORDS.filter(c => c !== this.chord && blockVoicings(this.tone, c, count).length);
          this.chord = choose(options.map(c => ({ value: c, weight:
            (1 + c.tones.filter(n => this.chord.tones.includes(n)).length) *
            (this.history.at(-2) === c.name ? 1.5 : 1) })), this.harmonyRng);
          this.harmonySerial++;
        }
        if (change) { this.history.push(this.chord.name); this.history = this.history.slice(-8); this.chordBlocks = 0; this.chordQuota = 2 + (this.harmonyRng() < 0.3 ? 1 : 0); }
      }
      // New harmonies usually have time to register; brief 1–2 second blocks
      // are passing revoicings. Both retain a clear collective attack.
      const durations = change ? [[3, 1], [4, 3], [5, 4], [6, 3], [7, 2]] : [[1, 1], [2, 2], [3, 3], [4, 3], [5, 2], [6, 1], [7, 1]];
      const duration = this.span = choose(durations.map(([value, weight]) => ({ value, weight })), this.timingRng);
      const pitches = this.selectVoicing(players, change);
      const thin = count <= 2 && available.length > 2 && !this.keepSparseBass;
      const swelling = duration >= 4 && count >= 2 && this.blockIndex > 0 && this.textureRng() < 0.28
        ? Math.floor(this.textureRng() * (count - 1)) : -1;
      const makeEvent = (member, notes, seed) => ({ id: ++this.sequence, at, seed, performer: member.id, notes,
        ending: at + duration >= member.deadline, block: this.blockIndex, blockDuration: duration,
        harmony: this.chord.name, motion: change ? "chord" : "voicing", chordTones: [...this.chord.tones] });
      for (const m of available) m.active = players.includes(m);
      const events = players.map((m, i) => {
        const seed = Math.floor(m.rng() * 4294967296), mix = random(seed ^ 0x4D495842);
        m.lastSemi = pitches[i];
        const pan = available.length === 1 ? 0 : m.pan;
        return makeEvent(m, [{ kind: "bell", freq: this.tone * 2 ** (pitches[i] / 12), duration,
          volume: (0.12 + mix() * 0.025) / Math.sqrt(Math.max(count, thin ? 4 : 1)), tension: 0.12, instability: 0.04,
          production: { panStart: pan, panEnd: clamp(pan + (mix() - 0.5) * 0.04, -0.6, 0.6), brightness: 0.45 + mix() * 0.2,
            bellProfile: m.bellProfile, roomSend: 0.3 + duration * 0.04 },
          envelope: blockEnvelope(seed, duration, i === swelling), fmEnvelope: blockFM(seed, duration) }], seed);
      });
      const owner = players.reduce((a, b) => a.deadline >= b.deadline ? a : b);
      if (count >= 2 && !thin) {
        const candidates = [];
        for (let n = -36; n <= 12; n++) if (pc(n) === this.chord.tones[0]) {
          const freq = this.tone * 2 ** (n / 12);
          if (freq >= BASS_FLOOR && freq <= Math.min(100, this.tone * 2 ** (pitches[0] / 12) / 1.1)) candidates.push(n);
        }
        candidates.sort((a, b) => Math.abs(a - (this.bassSemi ?? -17)) - Math.abs(b - (this.bassSemi ?? -17)));
        this.bassSemi = candidates[0];
        const seed = Math.floor(this.eventRng() * 4294967296);
        const notes = [{ kind: "bass", freq: this.tone * 2 ** (this.bassSemi / 12), duration, volume: 0.09,
          tension: 0, instability: 0, production: { panStart: 0, panEnd: 0, brightness: 0.2, roomSend: 0.25 },
          envelope: blockEnvelope(seed, duration, false, true) }];
        if (change && duration >= 4 && this.harmonySerial % 3 === 1) {
          const organPitches = [this.bassSemi, ...pitches.map(n => n - 12)];
          while (organPitches.length < 4) organPitches.push(this.bassSemi + 12);
          for (const semi of organPitches.slice(0, 5)) {
            const attack = 0.06, decay = 0.7;
            notes.push({ kind: "organ", freq: this.tone * 2 ** (semi / 12), duration, volume: 0.024 / organPitches.length,
              tension: 0, instability: 0, production: { panStart: 0, panEnd: 0, brightness: 0.4, roomSend: 0.3 },
              envelope: { shape: "organ-block", attack, hold: duration - attack - decay, decay } });
          }
        }
        events.push(makeEvent(owner, notes, seed));
      }
      for (const m of available) if (at + duration >= m.deadline) {
        m.ending = true; m.endAt = at + duration + TAIL;
      }
      this.chordBlocks++; this.blockIndex++; this.nextAt = at + duration; this.lastPlannedAt = at;
      return events;
    }
    plan(now) {
      const ended = [];
      for (const m of this.members.values()) if (m.ending && now >= m.endAt) { this.members.delete(m.id); ended.push(m.id); }
      const events = [], horizon = now + 1.5;
      // On a real browser suspension restart at a future boundary, never dump
      // missed blocks in a burst. Ordinary polling frequency does not affect RNG.
      if (this.nextAt < now + 0.1) this.nextAt = now + 2.5;
      for (let guard = 0; guard < 4 && this.nextAt <= horizon; guard++) {
        const block = this.makeBlock(this.nextAt);
        if (!block.length) break;
        events.push(...block);
      }
      this.events.push(...events);
      this.events = this.events.filter(e => e.at >= now - SCORE_SECONDS);
      return { events, ended };
    }
    snapshot(now) {
      const events = this.events.filter(e => e.at <= now && e.at >= now - SCORE_SECONDS);
      const origin = events[0]?.at ?? now;
      return { format: "open-modular", version: 18, seed: this.seed, tone: this.tone,
        events: events.map(({ at, ...e }) => ({ ...e, time: at - origin })) };
    }
  }

  // Keep the restored chord planner intact; change only its orchestration.
  class LeadOrganEnsemble extends BlockEnsemble {
    exportRecipe() { return { ...super.exportRecipe(), planner: "lead-organ" }; }
    makeBlock(at) {
      const events = super.makeBlock(at);
      const upper = events.filter(e => e.notes[0].kind === "bell");
      if (!upper.length) return events;
      const lead = upper.reduce((a, b) => a.notes[0].freq > b.notes[0].freq ? a : b);
      this.leadPerformer = lead.performer;
      for (const event of events) {
        if (event.notes[0].kind === "bass") {
          // The other windows now supply the organ harmony themselves.
          event.notes = event.notes.slice(0, 1);
          continue;
        }
        const note = event.notes[0];
        if (event === lead) {
          note.volume = Math.min(0.15, note.volume * 1.2);
          note.envelope = blockEnvelope(event.seed, note.duration, false);
          continue;
        }
        const rng = random(event.seed ^ 0x4F52454E);
        const blockDuration = note.duration;
        const attack = 0.18 + rng() * 0.22, decay = 0.45;
        const profile = note.production.bellProfile;
        note.kind = "organ";
        note.duration = blockDuration + decay;
        note.volume = (0.010 + rng() * 0.002) * (upper.length <= 2 ? 0.8 : 1);
        note.tension = 0; note.instability = 0;
        note.envelope = { shape: "organ-layer", attack, hold: blockDuration - attack, decay };
        note.production.organProfile = profile;
        note.production.roomSend = 0.30;
        delete note.production.bellProfile;
        delete note.fmEnvelope;
        const member = this.members.get(event.performer);
        if (member?.ending) member.endAt = Math.max(member.endAt, at + note.duration + TAIL);
      }
      return events;
    }
    state() {
      const state = super.state();
      state.members = state.members.map(m => ({ ...m, role: m.ending || m.role === "Resting" ? m.role :
        m.id === this.leadPerformer ? "Lead bell" : "Organ voice" }));
      return state;
    }
    snapshot(now) { return { ...super.snapshot(now), version: 22 }; }
  }

  // A separate melodic stream lets the lead form phrases without changing the
  // restored harmony, block clock, window rotation, or individual sound seeds.
  const melodyVoicingCache = new Map();
  function melodyVoicings(tone, chord, count, lead) {
    const key = `${tone}/${chord.name}/${!!chord.includeRoot}/${count}/${lead}`;
    if (melodyVoicingCache.has(key)) return melodyVoicingCache.get(key);
    const choices = [], found = [];
    for (let semi = -24; semi <= lead - 3; semi++) {
      const freq = tone * 2 ** (semi / 12);
      if (freq >= BELL_FLOOR && (chord.includeRoot ? chord.tones : chord.tones.slice(1)).includes(pc(semi)) && pc(semi) !== pc(lead)) choices.push(semi);
    }
    function visit(notes, from) {
      if (notes.length === count) { found.push(notes); return; }
      for (let i = from; i < choices.length; i++) {
        const n = choices[i];
        // Quiet organ voices may form whole-tone seconds; avoid semitone
        // clusters and doubled pitch classes, and leave space below the bell.
        if (notes.some(old => pc(old) === pc(n) || n - old < 2)) continue;
        visit([...notes, n], i + 1);
      }
    }
    visit([], 0);
    melodyVoicingCache.set(key, found);
    return found;
  }
  class ScaleLeadOrganEnsemble extends LeadOrganEnsemble {
    constructor(options) {
      super(options);
      this.melodyRng = random(this.seed ^ 0x4D454C32);
      this.accompanimentRng = random(this.seed ^ 0x41434332);
      this.melodyHistory = [];
      this.melodyDirection = this.melodyRng() < 0.5 ? -1 : 1;
      this.phraseRemaining = 0;
      this.repeatCount = 0;
      this.soundingPitches = new Map();
      this.melodyScale = [];
      for (let semi = -24; semi <= 24; semi++) {
        const freq = this.tone * 2 ** (semi / 12);
        if (freq >= 220 && freq <= BELL_CEILING && SCALE.includes(pc(semi))) this.melodyScale.push(semi);
      }
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: "scale-lead-organ" }; }
    makeBlock(at) {
      let events = super.makeBlock(at);
      if (this.prepareMelody) events = this.prepareMelody(at, events);
      const leadEvent = events.find(e => e.notes[0].kind === "bell");
      if (!leadEvent) return events;
      const organs = events.filter(e => e.notes[0].kind === "organ")
        .sort((a, b) => a.notes[0].freq - b.notes[0].freq);
      const last = this.melodyHistory.at(-1);
      if (!this.phraseRemaining) {
        this.phraseRemaining = 3 + Math.floor(this.melodyRng() * 3);
        if (this.melodyHistory.length && this.melodyRng() < 0.7) this.melodyDirection *= -1;
      }
      const supportingVoicings = semi => this.supportingVoicings ? this.supportingVoicings(organs.length, semi) :
        melodyVoicings(this.tone, this.chord, organs.length, semi);
      const options = this.melodyScale.filter(semi =>
        !(semi === last && this.repeatCount >= 4) && supportingVoicings(semi).length);
      if (!options.some(n => Math.sign(n - last) === this.melodyDirection)) this.melodyDirection *= -1;
      let lastIndex = this.melodyScale.indexOf(last);
      if (lastIndex < 0 && last !== undefined) lastIndex = this.melodyScale.reduce((best, n, i, a) =>
        Math.abs(n - last) < Math.abs(a[best] - last) ? i : best, 0);
      const anchor = last ?? Math.round(12 * Math.log2(leadEvent.notes[0].freq / this.tone));
      const resolving = last !== undefined && !this.chord.tones.includes(pc(last));
      const cadence = this.phraseRemaining === 1 || resolving;
      const ranked = options.map(semi => {
        const delta = last === undefined ? 0 : this.melodyScale.indexOf(semi) - lastIndex;
        const steps = Math.abs(delta), chordTone = this.chord.tones.includes(pc(semi));
        let cost = last === undefined ? Math.abs(semi - anchor) * 0.5 :
          steps === 0 ? 1.1 + this.repeatCount * 0.9 : steps === 1 ? 0 : 1.6 + (steps - 2) * 2.5;
        if (delta && Math.sign(delta) !== this.melodyDirection) cost += 1.15;
        if (semi === this.melodyHistory.at(-2) && semi !== last) cost += 1.3;
        if (cadence && !chordTone) cost += 3.5;
        if (cadence && [this.chord.tones[1], this.chord.tones[3]].includes(pc(semi))) cost -= 0.4;
        if (!cadence && leadEvent.motion === "chord" && !chordTone) cost += 0.8;
        return { value: semi, cost };
      }).sort((a, b) => a.cost - b.cost);
      if (!ranked.length) throw Error("No melodic voicing fits this register.");
      const best = ranked[0].cost;
      const melody = choose(ranked.filter(o => o.cost <= best + 2.5)
        .map(o => ({ value: o.value, weight: Math.exp(-(o.cost - best) / 0.8) })), this.melodyRng);
      this.repeatCount = melody === last ? this.repeatCount + 1 : 1;
      if (last !== undefined && melody !== last) this.melodyDirection = Math.sign(melody - last);
      this.melodyHistory.push(melody);
      this.melodyHistory = this.melodyHistory.slice(-8);
      this.phraseRemaining--;
      const voicings = supportingVoicings(melody).map(notes => {
        let cost = 0;
        for (let i = 0; i < notes.length; i++) {
          const previous = this.soundingPitches.get(organs[i].performer) ??
            Math.round(12 * Math.log2(organs[i].notes[0].freq / this.tone));
          cost += Math.abs(notes[i] - previous);
          if (pc(melody - notes[i]) === 1) cost += 5;
          for (const upper of [...notes.slice(i + 1), melody]) {
            if (upper - notes[i] === 2) cost += 3;
            if (pc(upper - notes[i]) === 6 && upper - notes[i] < 18) cost += 4;
          }
        }
        return { value: notes, cost };
      }).sort((a, b) => a.cost - b.cost);
      const voicingBest = voicings[0].cost;
      const voicing = choose(voicings.filter(o => o.cost <= voicingBest + 2)
        .map(o => ({ value: o.value, weight: Math.exp(-(o.cost - voicingBest)) })), this.accompanimentRng);
      const setPitch = (event, semi) => {
        event.notes[0].freq = this.tone * 2 ** (semi / 12);
        this.soundingPitches.set(event.performer, semi);
      };
      setPitch(leadEvent, melody);
      leadEvent.notes[0].volume *= 10 ** (-2 / 20);
      organs.forEach((event, i) => setPitch(event, voicing[i]));
      return events;
    }
    state() {
      const state = super.state();
      state.members = state.members.map(m => ({ ...m, frequency: this.soundingPitches.has(m.id)
        ? this.tone * 2 ** (this.soundingPitches.get(m.id) / 12) : m.frequency }));
      return state;
    }
    leave(id, now) { super.leave(id, now); this.soundingPitches.delete(id); }
    snapshot(now) { return { ...super.snapshot(now), version: 23 }; }
  }

  // Format 25: phrase memory, independent harmonic spans, and a remembered close.
  // All future choices are seeded; only entries within lookahead leave the planner.
  class RememberingEnsemble extends BlockEnsemble {
    constructor(options) {
      super(options);
      this.formRng = random(this.seed ^ 0x464F524D);
      this.lineRng = random(this.seed ^ 0x4C494E45);
      this.touchRng = random(this.seed ^ 0x544F5543);
      this.scale = [];
      for (let semi = -12; semi <= 24; semi++) {
        const f = this.tone * 2 ** (semi / 12);
        if (f >= 220 && f <= BELL_CEILING && SCALE.includes(pc(semi))) this.scale.push(semi);
      }
      const anchor = Math.min(this.scale.length - 3, 1 + Math.floor(this.lineRng() * 2));
      this.theme = [this.scale[anchor], this.scale[anchor + 1], this.scale[anchor + 2], this.scale[anchor]];
      this.lastMelody = null; this.repeated = 0; this.sectionIndex = 0;
      this.section = null; this.sectionCursor = 0; this.lastVoicing = [];
      this.nextReturn = this.origin + 60 + this.formRng() * 35;
      this.nextThin = this.origin + 35 + this.formRng() * 30;
      this.nextAccent = this.origin + 10; this.lastReturnHarmony = 'Imaj9';
      this.energy = 0.9; this.actualPitches = new Map(); this.upperReservations = [];
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'remembering-phrases' }; }
    line(count) {
      let index = this.scale.indexOf(this.lastMelody);
      if (index < 0) index = this.scale.indexOf(this.theme[0]);
      let direction = this.lineRng() < 0.5 ? -1 : 1;
      const notes = [];
      for (let i = 0; i < count; i++) {
        if (i && this.lineRng() < 0.24) direction *= -1;
        const step = this.lineRng() < 0.14 ? 0 : this.lineRng() < 0.13 ? 2 : 1;
        if (index + direction * step < 0 || index + direction * step >= this.scale.length) direction *= -1;
        index = clamp(index + direction * step, 0, this.scale.length - 1);
        notes.push(this.scale[index]);
      }
      return notes;
    }
    makeSection(at) {
      const available = [...this.members.values()].filter(m => !m.ending);
      if (!available.length) return null;
      const latest = Math.max(...available.map(m => m.deadline));
      const earliest = Math.min(...available.map(m => m.deadline));
      const closing = Number.isFinite(latest) && latest - at <= 34;
      const opening = this.sectionIndex === 0;
      const returning = !opening && !closing && at >= this.nextReturn;
      const thin = closing || (!opening && !returning && at >= this.nextThin);
      if (thin && !closing) this.nextThin = at + 65 + this.formRng() * 60;
      if (returning) this.nextReturn = at + 70 + this.formRng() * 60;
      const oldChord = this.chord;
      if (opening || closing) this.chord = BLOCK_CHORDS.find(c => c.name === 'Imaj9');
      else {
        let choices = BLOCK_CHORDS.filter(c => c.name !== oldChord.name);
        if (returning) choices = choices.filter(c => c.name !== this.lastReturnHarmony);
        this.chord = choose(choices.map(c => ({ value: c, weight:
          1 + c.tones.filter(n => oldChord.tones.includes(n)).length + (c.name === 'vi9' ? 1 : 0) })), this.formRng);
      }
      if (returning || opening) this.lastReturnHarmony = this.chord.name;
      this.harmonySerial++;
      const repeatsHarmony = !opening && !closing && !returning && !thin && earliest - at > 32 && this.formRng() < 0.42;
      const first = opening || returning || closing ? [...this.theme] : this.line(3 + Math.floor(this.lineRng() * 3));
      if ((returning || closing) && first[0] === this.lastMelody && this.repeated >= 4)
        first.unshift(this.scale[(this.scale.indexOf(first[0]) + 1) % this.scale.length]);
      const lines = [first];
      // A second phrase develops the same pitch material while the harmony stays.
      if (repeatsHarmony) lines.push([first[0], ...first.slice(1, -1).reverse(), first.at(-1)]);
      const shapes = { 3: [1.1, 0.7, 2.5], 4: [1.1, 0.65, 0.8, 2.45], 5: [1.1, 0.75, 0.55, 0.8, 2.5] };
      const notes = [], gaps = [], starts = [];
      for (const line of lines) {
        const pulse = 3.8 + this.formRng() * 0.8;
        line.forEach((pitch, i) => {
          if (pitch === this.lastMelody && this.repeated >= 4)
            pitch = this.scale[(this.scale.indexOf(pitch) + 1) % this.scale.length];
          this.repeated = pitch === this.lastMelody ? this.repeated + 1 : 1;
          this.lastMelody = pitch;
          notes.push(pitch); gaps.push(pulse * shapes[line.length][i] * (0.94 + this.formRng() * 0.12));
          starts.push(i === 0);
        });
      }
      let span = Math.min(38, gaps.reduce((a, b) => a + b, 0));
      if (closing) span = Math.max(9, latest - at);
      else {
        if (Number.isFinite(latest) && latest - at > 34 && latest - at < span + 20) span = latest - at - 20;
        if (earliest - at < span) span = Math.max(9, earliest - at);
      }
      const factor = span / gaps.reduce((a, b) => a + b, 0);
      for (let i = 0; i < gaps.length; i++) gaps[i] = Math.round(gaps[i] * factor * 1000) / 1000;
      span = gaps.reduce((a, b) => a + b, 0);
      const offset = this.sectionIndex % available.length;
      const lead = available[offset];
      const supporters = Array.from({ length: Math.min(thin ? 1 : 3, available.length - 1) },
        (_, i) => available[(offset + i + 1) % available.length]);
      for (const member of available) member.active = false;
      this.energy = closing ? 0.68 : this.energy * 0.4 + (0.75 + this.formRng() * 0.43) * 0.6;
      const alternate = { Imaj9: 9, 'I6/9': 9, IVmaj9: 2, 'IV6/9': 2, vi9: 5, ii9: 11, V9sus4: 2 };
      const reinterpret = !opening && !closing && !thin && (returning || this.formRng() < 0.22);
      const bassPc = reinterpret ? alternate[this.chord.name] : this.chord.tones[0];
      const bassChoices = [];
      for (let s = -36; s <= 0; s++) {
        const f = this.tone * 2 ** (s / 12);
        if (pc(s) === bassPc && f >= BASS_FLOOR && f <= 100) bassChoices.push(s);
      }
      bassChoices.sort((a, b) => Math.abs(a - (this.bassSemi ?? -15)) - Math.abs(b - (this.bassSemi ?? -15)));
      this.bassSemi = bassChoices[0];
      const raw = [], held = new Map(), positions = [];
      let t = 0, previous = [...this.lastVoicing];
      const add = (member, time, note, seed, extra = {}) => raw.push({ performer: member.id, offset: time,
        seed, notes: [note], ...extra });
      for (let i = 0; i < notes.length; i++) {
        const pitch = notes[i], duration = Math.max(0.6, Math.min(7, gaps[i] - 0.08, i === notes.length - 1 ? (closing ? 6 : 4.8) : 7));
        const seed = Math.floor(lead.rng() * 4294967296), touch = random(seed ^ 0x544F5543);
        const accent = !closing && at + t >= this.nextAccent && this.touchRng() < 0.24;
        if (accent) this.nextAccent = at + t + 18 + this.touchRng() * 28;
        const color = accent ? 0.72 + touch() * 0.28 : 0.08 + touch() * 0.28;
        const position = (i % first.length) / Math.max(1, first.length - 1);
        const contour = 0.78 + 0.42 * Math.sin(Math.PI * position);
        const level = Math.min(0.14, (0.061 + touch() * 0.014) * this.energy * contour * (accent ? 1.35 : 1));
        const env = blockEnvelope(seed, duration);
        const fm = blockFM(seed, duration);
        fm[0].level = Math.min(2.9, fm[0].level * (accent ? 1.55 : 1));
        add(lead, t, { kind: 'bell', freq: this.tone * 2 ** (pitch / 12), duration, volume: level,
          tension: 0.12, instability: 0.04, envelope: env, fmEnvelope: fm,
          production: { panStart: available.length === 1 ? 0 : lead.pan,
            panEnd: available.length === 1 ? (touch() - 0.5) * 0.05 : clamp(lead.pan + (touch() - 0.5) * 0.06, -0.6, 0.6),
            brightness: 0.45 + touch() * 0.2, bellProfile: lead.bellProfile, roomSend: accent ? 0.3 : 0.38,
            strikeColor: color } }, seed, { phraseStart: starts[i], accent });
        let count = supporters.length, options = melodyVoicings(this.tone, this.chord, count, pitch);
        while (!options.length && count > 0) options = melodyVoicings(this.tone, this.chord, --count, pitch);
        const ranked = options.map(v => ({ value: v, cost: v.reduce((sum, n, k) => sum +
          Math.abs(n - (previous[k] ?? n)) + (previous[k] === undefined || previous[k] === n ? 0 : 12), 0) }))
          .sort((a, b) => a.cost - b.cost);
        const best = ranked[0]?.cost ?? 0;
        const voicing = ranked.length ? choose(ranked.filter(o => o.cost <= best + 1)
          .map(o => ({ value: o.value, weight: Math.exp(best - o.cost) })), this.formRng) : [];
        positions.push(voicing);
        for (let k = 0; k < supporters.length; k++) {
          const member = supporters[k], semi = voicing[k], old = held.get(member.id);
          if (old && old.semi === semi) { old.end = t + gaps[i]; continue; }
          if (old) { old.end = t; held.delete(member.id); }
          if (semi !== undefined) {
            const record = { member, semi, start: t, end: t + gaps[i], seed: Math.floor(member.rng() * 4294967296) };
            held.set(member.id, record); raw.push({ organRecord: record });
          }
        }
        previous = voicing; t += gaps[i];
      }
      this.lastVoicing = previous;
      const events = raw.map(entry => {
        if (!entry.organRecord) return entry;
        const r = entry.organRecord, rng = random(r.seed ^ 0x4F52454E);
        const attack = 0.22 + rng() * 0.18, decay = 0.45, duration = r.end - r.start + decay;
        return { performer: r.member.id, offset: r.start, seed: r.seed, notes: [{ kind: 'organ',
          freq: this.tone * 2 ** (r.semi / 12), duration,
          volume: Math.min(0.0125, (0.009 + rng() * 0.002) * this.energy), tension: 0, instability: 0,
          envelope: { shape: 'organ-layer', attack, hold: duration - attack - decay, decay,
            swell: closing ? 0.8 : 0.88 + rng() * 0.38 },
          production: { panStart: r.member.pan, panEnd: clamp(r.member.pan + (rng() - 0.5) * 0.04, -0.6, 0.6),
            brightness: 0.5, organProfile: r.member.bellProfile, roomSend: 0.3 } }] };
      });
      if (available.length > 1 && (!thin || closing) && this.bassSemi !== undefined) {
        const delay = reinterpret ? 2.2 + this.formRng() * 1.3 : 0.8 + this.formRng() * 0.8;
        const duration = span - delay, seed = Math.floor(this.eventRng() * 4294967296);
        const owner = supporters[0] || lead;
        events.push({ performer: owner.id, offset: delay, seed, notes: [{ kind: 'bass',
          freq: this.tone * 2 ** (this.bassSemi / 12), duration,
          volume: closing ? 0.075 : (reinterpret ? 0.135 : 0.112) * this.energy,
          tension: 0, instability: 0, envelope: blockEnvelope(seed, duration, false, true),
          production: { panStart: 0, panEnd: 0, brightness: 0.2, roomSend: 0.25 } }] });
      }
      events.sort((a, b) => a.offset - b.offset);
      const entries = [];
      for (const event of events) {
        if (!entries.length || Math.abs(entries.at(-1).offset - event.offset) > 1e-9) entries.push({ offset: event.offset, events: [] });
        entries.at(-1).events.push(event);
      }
      const section = { entries, span, start: at, index: this.sectionIndex++, lead: lead.id, players: available.map(m => m.id),
        harmony: this.chord.name, chordTones: [...this.chord.tones], closing,
        kind: opening ? 'opening' : closing ? 'closing' : returning ? 'return' : thin ? 'thin' : repeatsHarmony ? 'breathing' : 'wandering',
        ending: available.filter(m => m.deadline <= at + span + 0.01).map(m => m.id),
        melody: [...notes], voicings: positions, bassPc, reinterpret };
      this.sectionCursor = 0;
      return section;
    }
    makeBlock(at) {
      if (!this.section || this.sectionCursor >= this.section.entries.length) this.section = this.makeSection(at);
      const section = this.section;
      if (!section) return [];
      const entry = section.entries[this.sectionCursor++];
      // Rebase the remainder after a scheduler stall, without playing a backlog.
      section.start = at - entry.offset;
      const events = [];
      for (const spec of entry.events) {
        let member = this.members.get(spec.performer);
        if (!member && spec.notes[0].kind !== 'organ') member = [...this.members.values()].find(m => !m.ending);
        if (!member) continue;
        const note = structuredClone(spec.notes[0]);
        if (note.kind === 'bell' && member.id !== spec.performer) {
          note.production.bellProfile = member.bellProfile;
          note.production.panStart = member.pan; note.production.panEnd = member.pan;
        }
        events.push({ id: ++this.sequence, at, seed: spec.seed, performer: member.id,
          notes: [note], ending: section.ending.includes(member.id),
          block: this.blockIndex, harmony: spec.harmony ?? section.harmony, chordTones: spec.chordTones ?? section.chordTones,
          section: section.index, sectionKind: section.kind, phraseStart: spec.phraseStart === true,
          accent: spec.accent === true, motion: section.reinterpret ? 'reinterpretation' : 'phrase' });
        if (note.kind !== 'bass') {
          this.actualPitches.set(member.id, Math.round(12 * Math.log2(note.freq / this.tone)));
          member.active = true;
        }
        if (note.kind === 'bell') this.leadPerformer = member.id;
      }
      this.upperReservations = this.upperReservations.filter(r => r.until > at + 0.01 && this.members.has(r.id));
      const bell = events.find(e => e.notes[0].kind === 'bell');
      if (bell) {
        const sounding = [...this.upperReservations.map(r => r.semi), ...events.filter(e => e.notes[0].kind !== 'bass')
          .map(e => Math.round(12 * Math.log2(e.notes[0].freq / this.tone)))];
        const leadSemi = Math.round(12 * Math.log2(bell.notes[0].freq / this.tone));
        for (const member of this.members.values()) {
          if (sounding.length >= MAX_UPPER_VOICES) break;
          if (member.ending || section.players.includes(member.id)) continue;
          const pitches = [];
          for (let semi = -24; semi <= leadSemi - 3; semi++) if (this.tone * 2 ** (semi / 12) >= BELL_FLOOR &&
            section.chordTones.slice(1).includes(pc(semi)) && sounding.every(n => pc(n) !== pc(semi) && Math.abs(n - semi) >= 2)) pitches.push(semi);
          if (!pitches.length) continue;
          pitches.sort((a, b) => Math.abs(a - (member.lastSemi ?? leadSemi - 9)) - Math.abs(b - (member.lastSemi ?? leadSemi - 9)));
          const semi = pitches[0], seed = Math.floor(member.rng() * 4294967296);
          const nextBell = section.entries.slice(this.sectionCursor).find(e => e.events.some(s => s.notes[0].kind === 'bell'));
          const held = (nextBell?.offset ?? section.span) - entry.offset;
          const note = { kind: 'organ', freq: this.tone * 2 ** (semi / 12), duration: held + 0.45,
            volume: Math.min(0.0125, 0.0095 * this.energy), tension: 0, instability: 0,
            envelope: { shape: 'organ-layer', attack: 0.25, hold: held - 0.25, decay: 0.45, swell: 1.05 },
            production: { panStart: member.pan, panEnd: member.pan, brightness: 0.5, organProfile: member.bellProfile, roomSend: 0.3 } };
          events.push({ ...bell, id: ++this.sequence, seed, performer: member.id, notes: [note], phraseStart: false, accent: false, ending: false });
          sounding.push(semi); this.actualPitches.set(member.id, semi); member.active = true;
        }
      }
      for (const event of events) if (event.notes[0].kind !== 'bass') {
        const n = event.notes[0];
        this.upperReservations.push({ id: event.performer, semi: Math.round(12 * Math.log2(n.freq / this.tone)),
          until: at + n.duration - (n.kind === 'organ' ? n.envelope.decay : 0) });
      }
      const next = section.entries[this.sectionCursor];
      this.nextAt = section.start + (next ? next.offset : section.span);
      this.span = this.nextAt - at; this.lastPlannedAt = at; this.blockIndex++;
      if (!next) for (const id of section.ending) {
        const m = this.members.get(id);
        if (m) { m.ending = true; m.endAt = section.start + section.span + TAIL + 0.45; }
      }
      return events;
    }
    state() {
      const state = super.state();
      return { ...state, texture: 'phrases', members: state.members.map(m => ({ ...m,
        role: m.ending ? 'Finishing' : !this.members.get(m.id)?.active ? 'Resting' : m.id === this.leadPerformer ? 'Lead bell' : 'Organ voice',
        frequency: this.actualPitches.has(m.id) ? this.tone * 2 ** (this.actualPitches.get(m.id) / 12) : m.frequency })) };
    }
    leave(id, now) { super.leave(id, now); this.actualPitches.delete(id); }
    snapshot(now) { return { ...super.snapshot(now), version: 25 }; }
  }

  // Format 26 keeps phrase memory, but restores the older chord palette's
  // defining thirds, sevenths and extensions. Harmony moves on a steady 4/4
  // grid; the melodic runs retain their flexible internal timing.
  const PHRASE_BPM = 90, PHRASE_BAR = 240 / PHRASE_BPM;
  class RichPhraseEnsemble extends RememberingEnsemble {
    constructor(options) {
      super(options);
      this.richRng = random(this.seed ^ 0x4348424C);
      this.richSoundRng = random(this.seed ^ 0x52494348);
      this.richStructureRng = random(this.seed ^ 0x5248464D);
      this.richChord = BLOCK_CHORDS[this.richRng() < 0.5 ? 0 : 3];
      this.richHistory = []; this.richVoicing = [];
      this.richReturnHarmony = 'Imaj9'; this.richReturnCount = 0;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'rich-phrases' }; }
    nextHarmony(exclude) {
      const previous = this.richChord;
      const options = BLOCK_CHORDS.filter(c => c.name !== previous.name && c.name !== exclude);
      this.richChord = choose(options.map(c => ({ value: c, weight:
        (1 + c.tones.filter(n => previous.tones.includes(n)).length) *
        (this.richHistory.at(-2) === c.name ? 1.5 : 1) })), this.richRng);
      this.richHistory.push(this.richChord.name); this.richHistory = this.richHistory.slice(-8);
      return this.richChord;
    }
    makeSection(at) {
      // The format-25 form stream stays independent of the new accompaniment.
      if (this.formChord) this.chord = this.formChord;
      const section = super.makeSection(at);
      if (!section) return null;
      this.formChord = this.chord;
      const members = [...this.members.values()].filter(m => !m.ending);
      const latest = Math.max(...members.map(m => m.deadline));
      const bars = section.closing ? Math.max(4, Math.ceil((latest - at) / PHRASE_BAR - 1e-7)) :
        Math.max(4, Math.round(section.span / PHRASE_BAR));
      const span = bars * PHRASE_BAR, stretch = span / section.span;
      const bells = section.entries.flatMap(e => e.events.filter(s => s.notes[0].kind === 'bell'));
      for (let i = 0; i < bells.length; i++) {
        const event = bells[i], note = event.notes[0], oldDuration = note.duration;
        event.offset *= stretch;
        note.duration = Math.max(.6, Math.min(7, oldDuration * stretch));
        note.envelope = blockEnvelope(event.seed, note.duration);
        note.fmEnvelope = note.fmEnvelope.map((p, j) => ({ ...p, time: j === 3 ? note.duration : p.time * note.duration / oldDuration }));
      }
      for (let i = 1; i < bells.length; i++) bells[i].offset = Math.max(bells[i].offset, bells[i - 1].offset + .8);
      for (let i = bells.length - 1; i >= 0; i--)
        bells[i].offset = Math.min(bells[i].offset, span - 1.2 - (bells.length - 1 - i) * .8);
      const opening = section.kind === 'opening', returning = section.kind === 'return';
      if (opening || section.closing) this.richChord = BLOCK_CHORDS.find(c => c.name === 'Imaj9');
      else this.nextHarmony(returning ? this.richReturnHarmony : undefined);
      if (returning || opening) this.richReturnHarmony = this.richChord.name;
      if (returning) this.richReturnCount++;
      const chords = [{ offset: 0, chord: this.richChord }];
      // Restore movement inside ordinary phrases. Some two-phrase spans keep
      // one harmony; sparse passages and the final recall always do.
      const holdAcross = section.kind === 'breathing' && this.richStructureRng() < .35;
      if (section.kind !== 'thin' && !section.closing && !holdAcross && bells.length >= 4) {
        const target = bells[Math.floor(bells.length / 2)].offset / PHRASE_BAR;
        const candidates = Array.from({ length: Math.max(0, bars - 3) }, (_, i) => i + 2)
          .sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
        const changeBar = candidates.find(bar => {
          const time = bar * PHRASE_BAR, nearby = bells.map((b, i) => ({ b, i })).filter(({ b }) => Math.abs(b.offset - time) < .8);
          return !nearby.length || nearby.length === 1 &&
            (nearby[0].i === 0 || time - bells[nearby[0].i - 1].offset >= .8) &&
            (nearby[0].i === bells.length - 1 || bells[nearby[0].i + 1].offset - time >= .8);
        });
        if (changeBar !== undefined) chords.push({ offset: changeBar * PHRASE_BAR, chord: this.nextHarmony() });
      }
      for (const chord of chords.slice(1)) for (const bell of bells)
        if (Math.abs(bell.offset - chord.offset) < .8) bell.offset = chord.offset;
      for (let i = 0; i < bells.length; i++) {
        const note = bells[i].notes[0], oldDuration = note.duration;
        note.duration = Math.min(note.duration, (bells[i + 1]?.offset ?? span) - bells[i].offset - .08);
        note.envelope = blockEnvelope(bells[i].seed, note.duration);
        note.fmEnvelope = note.fmEnvelope.map((p, j) => ({ ...p, time: j === 3 ? note.duration : p.time * note.duration / oldDuration }));
      }
      const offset = section.index % members.length, lead = members[offset];
      const thin = section.kind === 'thin' || section.closing;
      const supporters = Array.from({ length: Math.min(thin ? 1 : 3, members.length - 1) },
        (_, i) => members[(offset + i + 1) % members.length]);
      const entries = [], holds = new Map(), organRecords = [];
      let previous = [...this.richVoicing];
      const times = [...new Set([...bells.map(e => e.offset), ...chords.map(c => c.offset), span])].sort((a, b) => a - b);
      const bassAlternates = { Imaj9: 9, 'I6/9': 9, IVmaj9: 2, 'IV6/9': 2, vi9: 5, ii9: 11, V9sus4: 2 };
      for (let i = 0; i < times.length - 1; i++) {
        const time = times[i], end = times[i + 1];
        const harmonic = chords.findLast(c => c.offset <= time + 1e-8), chord = harmonic.chord;
        const currentBell = bells.findLast(e => e.offset <= time + 1e-8) || bells[0];
        const leadSemi = Math.round(12 * Math.log2(currentBell.notes[0].freq / this.tone));
        for (const event of bells.filter(e => Math.abs(e.offset - time) < 1e-8))
          entries.push({ ...event, harmony: chord.name, chordTones: [...chord.tones] });
        let count = supporters.length, choices = melodyVoicings(this.tone, chord, count, leadSemi);
        while (!choices.length && count > 0) choices = melodyVoicings(this.tone, chord, --count, leadSemi);
        const ranked = choices.map(notes => {
          const present = new Set([...notes.map(pc), pc(leadSemi)]);
          let cost = [chord.tones[1], chord.tones[3]].reduce((s, n) => s + (present.has(n) ? 0 : 18), 0);
          if (!present.has(chord.tones[4])) cost += 9;
          notes.forEach((n, k) => {
            cost += Math.abs(n - (previous[k] ?? n)) * .55 + (previous[k] === undefined || previous[k] === n ? 0 : 1.5);
            for (const upper of [...notes.slice(k + 1), leadSemi]) if (upper - n === 2) cost += 2;
          });
          return { value: notes, cost };
        }).sort((a, b) => a.cost - b.cost);
        const best = ranked[0]?.cost ?? 0;
        const voicing = ranked.length ? choose(ranked.filter(v => v.cost <= best + 1.5)
          .map(v => ({ value: v.value, weight: Math.exp(best - v.cost) })), this.richRng) : [];
        for (let k = 0; k < supporters.length; k++) {
          const member = supporters[k], semi = voicing[k], old = holds.get(member.id);
          if (old && old.semi === semi) { old.end = end; continue; }
          if (old) { old.end = time; holds.delete(member.id); }
          if (semi !== undefined) {
            const record = { member, semi, start: time, end, chord, seed: Math.floor(this.richSoundRng() * 4294967296) };
            holds.set(member.id, record); organRecords.push(record);
          }
        }
        previous = voicing;
        if (Math.abs(harmonic.offset - time) < 1e-8 && members.length > 1 && (!thin || section.closing)) {
          const alternate = returning && this.richReturnCount % 2 === 0;
          const bassPc = alternate ? bassAlternates[chord.name] : chord.tones[0];
          const choices = [];
          for (let semi = -36; semi <= 0; semi++) {
            const freq = this.tone * 2 ** (semi / 12);
            if (pc(semi) === bassPc && freq >= BASS_FLOOR && freq <= 100) choices.push(semi);
          }
          choices.sort((a, b) => Math.abs(a - (this.richBass ?? -15)) - Math.abs(b - (this.richBass ?? -15)));
          this.richBass = choices[0];
          const delay = returning ? 60 / PHRASE_BPM : 0;
          const chordEnd = chords.find(c => c.offset > time + 1e-8)?.offset ?? span;
          const duration = chordEnd - time - delay, seed = Math.floor(this.richSoundRng() * 4294967296);
          if (this.richBass !== undefined) entries.push({ performer: (supporters[0] || lead).id, offset: time + delay, seed,
            harmony: chord.name, chordTones: [...chord.tones], notes: [{ kind: 'bass', freq: this.tone * 2 ** (this.richBass / 12),
              duration, volume: section.closing ? .075 : alternate ? .135 : .12,
              tension: 0, instability: 0, envelope: blockEnvelope(seed, duration, false, true),
              production: { panStart: 0, panEnd: 0, brightness: .2, roomSend: .25 } }] });
        }
      }
      this.richVoicing = previous;
      for (const r of organRecords) {
        const rng = random(r.seed ^ 0x4F52454E), attack = .22 + rng() * .18, decay = .45, duration = r.end - r.start + decay;
        entries.push({ performer: r.member.id, offset: r.start, seed: r.seed, harmony: r.chord.name, chordTones: [...r.chord.tones],
          notes: [{ kind: 'organ', freq: this.tone * 2 ** (r.semi / 12), duration,
            volume: (.010 + rng() * .002) * (section.closing ? .72 : thin ? .85 : 1), tension: 0, instability: 0,
            envelope: { shape: 'organ-layer', attack, hold: duration - attack - decay, decay, swell: .94 + rng() * .22 },
            production: { panStart: r.member.pan, panEnd: clamp(r.member.pan + (rng() - .5) * .04, -.6, .6),
              brightness: .5, organProfile: r.member.bellProfile, roomSend: .3 } }] });
      }
      entries.sort((a, b) => a.offset - b.offset);
      const grouped = [];
      for (const event of entries) {
        if (!grouped.length || Math.abs(grouped.at(-1).offset - event.offset) > 1e-8) grouped.push({ offset: event.offset, events: [] });
        grouped.at(-1).events.push(event);
      }
      const firstChord = chords[0].chord;
      this.chord = firstChord;
      return { ...section, kind: section.kind === 'breathing' && !holdAcross ? 'developing' : section.kind,
        span, entries: grouped, harmony: firstChord.name, chordTones: [...firstChord.tones],
        harmonicSpans: chords.map((c, i) => ({ offset: c.offset, end: chords[i + 1]?.offset ?? span, harmony: c.chord.name })),
        ending: members.filter(m => m.deadline <= at + span + .01).map(m => m.id) };
    }
    makeBlock(at) {
      if (this.section && this.sectionCursor < this.section.entries.length) {
        const event = this.section.entries[this.sectionCursor].events[0];
        this.section.harmony = event.harmony; this.section.chordTones = event.chordTones;
      }
      const events = super.makeBlock(at);
      if (events.length) this.chord = BLOCK_CHORDS.find(c => c.name === events[0].harmony) || this.chord;
      return events;
    }
    state() { return { ...super.state(), tempo: PHRASE_BPM, meter: '4/4' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 26 }; }
  }

  // Format 27: shared upper voicing, delayed compatible bass and one seeded kit.
  const LUMINOUS_PIVOTS = [
    {name:'I', root:0, tones:[0,2,4,7,9,11]},
    {name:'vi', root:9, tones:[0,2,4,7,9,11]},
    {name:'IV', root:5, tones:[0,2,4,5,7,9]},
    {name:'ii', root:2, tones:[0,2,4,5,7,9]},
    {name:'bVI', root:8, tones:[0,3,7,8,10], borrowed:true},
    {name:'bVII', root:10, tones:[0,2,5,7,9,10], borrowed:true}
  ];
  class LuminousEnsemble extends BlockEnsemble {
    constructor(options) {
      super(options); this.formRng=random(this.seed^0x4c554d49); this.kitRng=random(this.seed^0x4b495421);
      this.pending=[];this.nextKit= this.origin+45;this.kit=null;this.lastBass=0;this.tacetUntil=this.origin;
      this.activeUpper=[];this.phase=0;this.recentSpans=[];
    }
    exportRecipe(){return {...super.exportRecipe(),planner:'luminous-kit'};}
    makeBlock(at){
      const members=[...this.members.values()].filter(m=>!m.ending);if(!members.length)return [];
      const rng=this.formRng, count=Math.min(4,members.length), offset=this.phase%members.length;
      const players=Array.from({length:count},(_,i)=>members[(offset+i)%members.length]);
      const establish=12+rng()*8, span=establish+8+rng()*4;
      this.span=span;this.recentSpans.push(span);this.recentSpans=this.recentSpans.slice(-4);
      // All pitch classes are diatonic; open spacing avoids low close clusters.
      const shells=[[0,7,11,14],[0,7,9,16],[2,9,12,16],[5,12,16,21],[5,12,14,21]];
      let choices=shells.map(s=>s.slice(0,count)).filter(s=>s.every(n=>this.tone*2**(n/12)<=BELL_CEILING));
      if(!choices.length)choices=blockVoicings(this.tone,{tones:[0,2,4,7,9,11]},count);
      const pitches=choices[Math.floor(rng()*choices.length)];this.activeUpper=pitches.map(pc);
      const compatible=LUMINOUS_PIVOTS.filter(p=>p.root!==this.lastBass&&this.activeUpper.every(n=>p.tones.includes(n))&&
        this.activeUpper.every(n=>![1,6].includes(pc(n-p.root))));
      const pool=compatible.filter(p=>!p.borrowed||rng()<.2);
      const pivot=(pool.length?pool:compatible)[Math.floor(rng()*(pool.length||compatible.length))]||LUMINOUS_PIVOTS[0];
      this.chord={name:pivot.name,tones:pivot.tones};this.lastBass=pivot.root;this.harmonySerial++;
      const events=[], add=(time,member,note)=>{if(['kick','hat'].includes(note.kind))note.windowGain=this.kit?.fade?clamp((this.kit.end-time)/4,.05,1):1;events.push({id:++this.sequence,at:time,seed:Math.floor((['kick','hat'].includes(note.kind)?this.kitRng:rng)()*4294967296),performer:member.id,notes:[note],harmony:pivot.name});};
      const clear=this.phase%3===0;
      players.forEach((m,i)=>{
        m.active=true;m.lastSemi=pitches[i];const seed=Math.floor(rng()*4294967296), duration=span-.12;
        add(at,m,{kind:'bell',freq:this.tone*2**(pitches[i]/12),duration,volume:(.10+rng()*.025)/Math.sqrt(count),tension:0,instability:.015,
          production:{panStart:m.pan,panEnd:clamp(m.pan+(rng()-.5)*.06,-.6,.6),brightness:clear?.65:.35,bellProfile:m.bellProfile,roomSend:.5,strikeColor:clear?.35:0},
          envelope:blockEnvelope(seed,duration,!clear),fmEnvelope:blockFM(seed,duration)});
      });
      if(at>=this.tacetUntil && this.phase%4===2)this.tacetUntil=at+20+rng()*20;
      const pivotAt=Math.max(at+establish,this.tacetUntil);
      if(count>1&&pivotAt<at+span-1){
        let semi=pivot.root-24;while(this.tone*2**(semi/12)<BASS_FLOOR)semi+=12;
        const duration=at+span-pivotAt,seed=Math.floor(rng()*4294967296);
        const envelope=blockEnvelope(seed,duration,false,true);envelope.attack=.3;envelope.decay=duration-.3;
        add(pivotAt,players[0],{kind:'bass',freq:this.tone*2**(semi/12),duration,volume:.08,tension:0,instability:0,
          production:{panStart:0,panEnd:0,brightness:.2,roomSend:.25},envelope});
      }
      const deadline=Math.max(...members.map(m=>m.deadline));
      if(this.phase===0&&deadline-this.origin<=150)this.nextKit=this.origin;
      if(this.kit&&at>=this.kit.start+45&&clear){this.kit.end=at;this.kit=null;this.nextKit=at+60+this.kitRng()*60;}
      if(this.kit&&at>=this.kit.end){this.nextKit=this.kit.end+60+this.kitRng()*60;this.kit=null;}
      if(!this.kit&&at>=this.nextKit&&at+75<deadline){
        const start=pivotAt<at+span-1?pivotAt:at;
        this.kit={start:start+(this.kitRng()<.5?0:1+this.kitRng()),end:0,bpm:clamp(104-26*clamp((this.recentSpans.reduce((a,b)=>a+b,0)/this.recentSpans.length-20)/12,0,1)+(this.kitRng()-.5)*6,78,104),beat:0,nextKickBar:0,fade:this.kitRng()<.5};
        this.kit.end=Math.min(this.kit.start+45+this.kitRng()*45,deadline-15);
      }
      const k=this.kit, kr=this.kitRng;
      if(k){
        const suspended=!this.activeUpper.includes(pc(pivot.root+4))&&!this.activeUpper.includes(pc(pivot.root+3));
        const beat=60/k.bpm, density=pivot.borrowed||suspended?1.2:.8;
        for(;k.start+k.beat*beat<Math.min(at+span,k.end)-1e-8;k.beat+=4){
          const bar=k.start+k.beat*beat;if(bar<at-1e-8)continue;
          const restStart=kr()*3,restEnd=restStart+1+kr();
          const hits=[];
          for(const step of [.5,1.25,1.5,2.5,3.5])if(kr()<.65*density&&!(step>=restStart&&step<restEnd))hits.push(step);
          if(kr()<.3*density){const start=kr()<.5?1.5:2.5,div=kr()<.5?.25:1/3;for(let j=0;j<2+Math.floor(kr()*3);j++){const step=start+j*div;if(step<4&&!(step>=restStart&&step<restEnd))hits.push(step);}}
          for(const step of [...new Set(hits)].sort((a,b)=>a-b)){
            const time=bar+step*beat+(kr()-.5)*.012;if(time>=Math.min(at+span,k.end)-.02)continue;
            const open=kr()<.10*density,accent=kr()<.3,velocity=accent?.75+kr()*.25:.15+kr()*.13;
            add(time,players[0],{kind:'hat',duration:Math.min(open?.18+kr()*.15:.035+kr()*.04,k.end-time,at+span-time),velocity,open,choke:.010+kr()*.005,pan:.15+kr()*.15,cutoff:6500+kr()*2000});
          }
          if(k.beat/4>=k.nextKickBar){
            const interval=span>=25?2+Math.floor(kr()*2):1+Math.floor(kr()*2);
            k.nextKickBar=k.beat/4+interval;
            const time=bar+(kr()<.15?0:kr()<.5?1.5:2.75)*beat;
            if(kr()<.85&&time<Math.min(at+span,k.end)-.05)add(time,players[0],{kind:'kick',duration:Math.min(.25,k.end-time,at+span-time),velocity:.25+kr()*.25,open:false,choke:.012,pan:0,cutoff:120+kr()*60});
          }
        }
      }
      for(const m of members)if(at+span>=m.deadline){m.ending=true;m.endAt=at+span+TAIL;}
      this.phase++;this.nextAt=at+span;this.lastPlannedAt=at;
      return events.sort((a,b)=>a.at-b.at);
    }
    plan(now){
      // Plan full phrases, but dispatch each event only inside normal lookahead.
      const result=super.plan(now);const planned=new Set(result.events.map(e=>e.id));
      this.events=this.events.filter(e=>!planned.has(e.id));
      this.pending.push(...result.events);this.pending.sort((a,b)=>a.at-b.at);
      const events=this.pending.filter(e=>e.at>=now+.01&&e.at<=now+1.5);
      this.pending=this.pending.filter(e=>e.at>now+1.5);
      this.events.push(...events);
      return {events,ended:result.ended};
    }
    snapshot(now){return {...super.snapshot(now),version:27};}
    state(){return {...super.state(),texture:'luminous',activeUpper:[...this.activeUpper],tempo:this.kit?.bpm??null};}
  }

  // Format 28 layers the approved kit over the unchanged format-23 composer.
  const STEADY_KIT_BPM=90;
  class SteadyKitEnsemble extends ScaleLeadOrganEnsemble {
    constructor(options){super(options);this.kitBpm=STEADY_KIT_BPM;this.kitRng=random(this.seed^(42^20261212));this.kitPending=[];this.kitWindow=null;this.kitIndex=0;this.kitSequence=100000;this.kitStopped=false;this.pivotRng=random(this.seed^0x50495654);}
    exportRecipe(){return {...super.exportRecipe(),planner:'original-steady-kit'};}
    makeBlock(at){
      const events=super.makeBlock(at),bell=events.find(e=>e.notes[0].kind==='bell'),bass=events.find(e=>e.notes[0].kind==='bass');
      const upper=events.filter(e=>['bell','organ'].includes(e.notes[0].kind)).map(e=>pc(Math.round(12*Math.log2(e.notes[0].freq/this.tone))));
      if(bass&&bass.motion==='chord'&&bass.notes[0].duration>=4&&this.pivotRng()<.55){
        const old=pc(Math.round(12*Math.log2(bass.notes[0].freq/this.tone)));
        const pivots=this.bassPivotOptions?this.bassPivotOptions():[{root:5,tones:[5,9,0,4,7],name:'IVmaj9'},{root:9,tones:[9,0,4,7],name:'vi7'}];
        const choices=pivots.filter(p=>p.root!==old&&upper.every(n=>p.tones.includes(n)&&![1,6].includes(pc(n-p.root))));
        if(choices.length){const pivot=choices[Math.floor(this.pivotRng()*choices.length)],note=bass.notes[0],delay=1.2;
          let semi=pivot.root-24;while(this.tone*2**(semi/12)<BASS_FLOOR)semi+=12;
          note.freq=this.tone*2**(semi/12);note.duration-=delay;note.envelope=blockEnvelope(bass.seed,note.duration,false,true);bass.at+=delay;bass.harmony=pivot.name;bass.motion='common-tone-pivot';
        }
      }
      const w=this.kitWindow;
      if(this.kitIndex===1&&w&&!w.cutAt&&at>=w.start+48&&at<w.start+w.bars*240/this.kitBpm&&bell?.notes[0].production.brightness>=.5){
        w.cutAt=at;events.push({id:++this.kitSequence,at,seed:0,performer:bell.performer,notes:[{kind:'kit-stop',duration:.005}]});
      }
      return events.sort((a,b)=>a.at-b.at||a.id-b.id);
    }

    planHarmony(now){return super.plan(now);}
    plan(now){
      const result=this.planHarmony(now),horizon=now+1.5,beat=60/this.kitBpm;
      const cutAt=result.events.find(e=>e.notes[0].kind==='kit-stop')?.at;
      if(cutAt!==undefined)this.kitPending=this.kitPending.filter(e=>e.at<cutAt);
      const members=[...this.members.values()];
      if(!members.length)return result;
      const deadline=Math.max(...members.map(m=>m.deadline));
      if(!this.kitWindow&&!this.kitStopped){
        const short=deadline-this.origin<=100;
        this.kitWindow={start:this.origin+(short?14:106),bars:short?18:24,bar:0};
      }
      for(let guard=0;guard<4&&this.kitWindow;guard++){
        const w=this.kitWindow,at=w.start+w.bar*4*beat;
        if(at>horizon)break;
        if(w.bar>=w.bars || w.cutAt && at>=w.cutAt){
          const presets=[[106,24],[250,30],[418,24]];this.kitIndex++;
          this.kitWindow=this.kitIndex<3?{start:this.origin+presets[this.kitIndex][0],bars:presets[this.kitIndex][1],bar:0}:
            {start:w.start+w.bars*4*beat+80+this.kitRng()*40,bars:24+Math.floor(this.kitRng()*7),bar:0};
          continue;
        }
        if(at+4*beat>deadline-20){this.kitWindow=null;this.kitStopped=true;break;}
        const rng=this.kitRng,owner=members[0].id;
        // Seed draw order matches the approved percussion audition.
        for(let j=0;j<4;j++){
          const seed=Math.floor(rng()*4294967296),velocity=[.58,.50,.54,.50][j]+(rng()-.5)*.035;
          this.kitPending.push({id:++this.kitSequence,at:at+j*beat,seed,performer:owner,notes:[{kind:'kick',bpm:this.kitBpm,duration:.25,velocity,open:false,choke:.012,pan:0,cutoff:160}]});
        }
        const steps=rng()<.2?[.5,2.5]:[.5,1.5,2.5,3.5];if(rng()<.3)steps.push(2.75,3);
        for(const step of steps){
          const seed=Math.floor(rng()*4294967296),duration=.04+rng()*.035,accent=rng()<.25,velocity=accent?.75+rng()*.2:.18+rng()*.1;
          const open=accent&&rng()<.3;
          this.kitPending.push({id:++this.kitSequence,at:at+step*beat,seed,performer:owner,notes:[{kind:'hat',bpm:this.kitBpm,duration:open?.2:duration,velocity,accentGain:accent?2.5:1,open,choke:.012,pan:.2,cutoff:accent?11000:7500}]});
          if(open)this.kitPending.push({id:++this.kitSequence,at:at+(step+.25)*beat,seed:Math.floor(rng()*4294967296),performer:owner,notes:[{kind:'hat',bpm:this.kitBpm,duration:.05,velocity:.18+rng()*.1,accentGain:1,open:false,choke:.012,pan:.2,cutoff:7500}]});
        }
        w.bar++;
      }
      // Missed beats after a suspension are dropped, never played in a burst.
      const drums=this.kitPending.filter(e=>e.at>=now+.01&&e.at<=horizon&&(cutAt===undefined||e.at<cutAt));
      this.kitPending=this.kitPending.filter(e=>e.at>horizon&&(cutAt===undefined||e.at<cutAt));
      result.events.push(...drums);result.events.sort((a,b)=>a.at-b.at||a.id-b.id);
      this.events.push(...drums);this.events.sort((a,b)=>a.at-b.at||a.id-b.id);
      return result;
    }
    snapshot(now){return {...super.snapshot(now),version:28};}
    state(){return {...super.state(),tempo:this.kitBpm,meter:'4/4'};}
  }

  class SeedTempoKitEnsemble extends SteadyKitEnsemble {
    constructor(options){super(options);this.kitBpm=78+Math.floor(random(this.seed^0x54454d50)()*27);}
    exportRecipe(){return {...super.exportRecipe(),planner:'seed-tempo-kit'};}
    snapshot(now){return {...super.snapshot(now),version:29};}
  }

  // Change the kit's sound without drawing randomness or moving any attacks.
  // Earlier scores and recipes keep their original percussion renderer.
  class TR808KitEnsemble extends SeedTempoKitEnsemble {
    exportRecipe(){return {...super.exportRecipe(),planner:'808-kit'};}
    plan(now){
      const result=super.plan(now);
      for(const event of result.events){
        const note=event.notes[0];
        if(note.kind==='kick'){note.duration=.42;note.cutoff=180;}
        else if(note.kind==='hat')note.cutoff=note.accentGain>1?12000:10000;
      }
      return result;
    }
    snapshot(now){return {...super.snapshot(now),version:30};}
  }

  // Format 31 listens to the unchanged pitched score. A separate form stream
  // chooses silent gaps and window character without touching harmonic RNG.
  const KIT_PROFILES = [
    {name:'opening',sparse:.2,flurry:.3,accent:.25,open:.3,accentGain:2.5,kickGain:1},
    {name:'spare',sparse:.7,flurry:.08,accent:.16,open:.2,accentGain:2.2,kickGain:.94},
    {name:'lift',sparse:.1,flurry:.45,accent:.34,open:.38,accentGain:3,kickGain:1.08},
    {name:'return',sparse:.5,flurry:.12,accent:.18,open:.24,accentGain:2.4,kickGain:1}
  ];
  class ResponsiveKitEnsemble extends TR808KitEnsemble {
    constructor(options){
      super(options);
      this.kitFormRng=random(this.seed^0x4B495446);
      this.kitTempoShift=6+Math.floor(this.kitFormRng()*4);
      this.drumWindow=null;this.drumWindows=[];this.drumReadyAt=null;
      this.lastKitBpm=this.kitBpm;
      // The historical kitWindow stays null, disabling its fixed-time exit.
    }
    exportRecipe(){return {...super.exportRecipe(),planner:'responsive-808-kit'};}
    startDrumWindow(cue,deadline,short){
      const index=this.drumWindows.length,profile=KIT_PROFILES[index%KIT_PROFILES.length];
      const bpm=profile.name==='lift'?this.kitBpm+(this.kitBpm<=95?this.kitTempoShift:-this.kitTempoShift):this.kitBpm;
      const barSeconds=240/bpm;
      const wanted=profile.name==='spare'?Math.floor(90/barSeconds):short?18:24;
      const bars=Math.min(wanted,Math.floor((deadline-20-cue.at)/barSeconds));
      if(bars*barSeconds<(short?8:45))return;
      this.drumWindow={index,start:cue.at,end:cue.at+bars*barSeconds,bar:0,bars,bpm,profile,
        cueId:cue.id,cueKind:cue.notes[0].kind,exit:'bars'};
      this.drumWindows.push(this.drumWindow);this.lastKitBpm=bpm;
    }
    planDrumBar(window,owner){
      const rng=this.kitRng,p=window.profile,beat=60/window.bpm;
      const at=window.start+window.bar*4*beat;
      const add=(time,note)=>this.kitPending.push({id:++this.kitSequence,at:time,
        seed:Math.floor(rng()*4294967296),performer:owner,
        notes:[{bpm:window.bpm,choke:.012,...note}]});
      for(let j=0;j<4;j++)add(at+j*beat,{kind:'kick',duration:.42,
        velocity:([.58,.50,.54,.50][j]+(rng()-.5)*.035)*p.kickGain,open:false,pan:0,cutoff:180});
      const steps=rng()<p.sparse?[.5,2.5]:[.5,1.5,2.5,3.5];
      if(rng()<p.flurry)steps.push(2.75,3);
      for(const step of steps){
        const accent=rng()<p.accent,open=accent&&rng()<p.open;
        add(at+step*beat,{kind:'hat',duration:open?.2:.04+rng()*.035,
          velocity:accent?.75+rng()*.2:.18+rng()*.1,accentGain:accent?p.accentGain:1,
          open,pan:.2,cutoff:accent?12000:10000});
        if(open)add(at+(step+.25)*beat,{kind:'hat',duration:.05,velocity:.18+rng()*.1,
          accentGain:1,open:false,pan:.2,cutoff:10000});
      }
      window.bar++;
    }
    plan(now){
      const result=this.planHarmony(now),horizon=now+1.5;
      const members=[...this.members.values()];
      if(!members.length)return result;
      const deadline=Math.max(...members.map(m=>m.deadline)),short=deadline-this.origin<=100;
      if(this.drumReadyAt===null)this.drumReadyAt=this.origin+(short?14:106);
      let window=this.drumWindow;
      if(window&&window.end<now+.01){
        this.drumReadyAt=window.end+80+this.kitFormRng()*40;
        this.drumWindow=window=null;
      }
      // Harmonic events can include a bass delayed beyond this poll's horizon;
      // remember its exact onset, then release kit events in normal lookahead.
      if(!window){
        const kind=members.filter(m=>!m.ending).length>=2?'bass':'bell';
        const cue=result.events.find(e=>e.notes[0].kind===kind&&e.at>=this.drumReadyAt&&e.at>=now+.01);
        if(cue){this.startDrumWindow(cue,deadline,short);window=this.drumWindow;}
      }
      if(window){
        if(window.profile.name==='spare'&&!window.cutAt){
          const bell=result.events.find(e=>{
            if(e.notes[0].kind!=='bell'||e.at<window.start+45||e.at>=window.end||e.notes[0].production.brightness<.5)return false;
            const block=result.events.filter(other=>other.block===e.block);
            const exposed=!block.some(other=>other.notes[0].kind==='bass')&&block.filter(other=>other.notes[0].kind==='organ').length<=1;
            return exposed || e.at>=window.start+75;
          });
          if(bell){
            window.cutAt=window.end=bell.at;window.exit='bell';window.exitCueId=bell.id;
            const stop={id:++this.kitSequence,at:bell.at,seed:0,performer:bell.performer,notes:[{kind:'kit-stop',duration:.005}]};
            result.events.push(stop);this.events.push(stop);
          }
        }
        // Do not synthesize missed bars following a suspended browser clock.
        const beat=60/window.bpm;
        window.bar=Math.max(window.bar,Math.floor(Math.max(0,now+.01-window.start)/(4*beat)));
        while(window.bar<window.bars&&window.start+window.bar*4*beat<=horizon&&window.start+window.bar*4*beat<window.end)
          this.planDrumBar(window,members[0].id);
        this.kitPending=this.kitPending.filter(e=>e.at<window.end);
      }
      const drums=this.kitPending.filter(e=>e.at>=now+.01&&e.at<=horizon);
      this.kitPending=this.kitPending.filter(e=>e.at>horizon);
      result.events.push(...drums);this.events.push(...drums);
      result.events.sort((a,b)=>a.at-b.at||a.id-b.id);this.events.sort((a,b)=>a.at-b.at||a.id-b.id);
      return result;
    }
    snapshot(now){return {...super.snapshot(now),version:31};}
    state(){return {...super.state(),tempo:this.drumWindow?.bpm??this.lastKitBpm};}
  }

  // Keep the four-on-the-floor kick exact; only the hat ornaments lean back.
  class GrooveKitEnsemble extends ResponsiveKitEnsemble {
    constructor(options){super(options);this.hatSwing=.56+random(this.seed^0x5357494E)()*.03;}
    exportRecipe(){return {...super.exportRecipe(),planner:'groove-808-kit'};}
    planDrumBar(window,owner){
      const from=this.kitPending.length;
      super.planDrumBar(window,owner);
      const fresh=this.kitPending.splice(from),beat=60/window.bpm;
      for(const hit of fresh)if(hit.notes[0].kind==='kick')hit.notes[0].cutoff=360;
      const hats=fresh.filter(e=>e.notes[0].kind==='hat'),kept=[];
      for(const hit of hats){
        const same=kept.findIndex(e=>Math.abs(e.at-hit.at)<1e-8);
        if(same<0)kept.push(hit);
        else{
          const a=kept[same].notes[0],b=hit.notes[0];
          // A closed choke wins a coincident open bark; never double a tick.
          if(a.open&&!b.open || a.open===b.open&&b.velocity*b.accentGain>a.velocity*a.accentGain)kept[same]=hit;
        }
      }
      const shifted=kept.map(hit=>{
        const note=hit.notes[0],sixteenth=Math.round((hit.at-window.start)/beat*4);
        const closesOpen=hats.some(e=>e.notes[0].open&&Math.abs(hit.at-e.at-beat*.25)<1e-8);
        const swing=!closesOpen&&sixteenth%2===1?(this.hatSwing-.5)*beat*.5:0;
        const touch=!closesOpen&&note.accentGain===1?(random(hit.seed^0x54494D45)()-.5)*.008:0;
        return {...hit,at:hit.at+swing+touch};
      });
      this.kitPending.push(...fresh.filter(e=>e.notes[0].kind==='kick'),...shifted);
    }
    snapshot(now){return {...super.snapshot(now),version:32};}
  }

  function kitHarmonicColor(name=''){
    if(/sus|^[b♭](VI|VII)/.test(name))return 'suspended';
    if(/^(ii|vi)(?![A-Z])/.test(name))return 'minor';
    if(/^(I|IV)(maj|6\/|$)/.test(name))return 'settled';
    return 'moving';
  }
  // Harmony changes the drummer's activity at bar boundaries. Only a new
  // window can choose a new tempo; pitched events and their RNG stay intact.
  class DynamicKitEnsemble extends GrooveKitEnsemble {
    constructor(options){super(options);this.harmonicCues=[];}
    exportRecipe(){return {...super.exportRecipe(),planner:'dynamic-808-kit'};}
    makeBlock(at){
      const events=super.makeBlock(at),bell=events.find(e=>e.notes[0].kind==='bell');
      if(bell){
        const bass=events.find(e=>e.notes[0].kind==='bass'),note=bell.notes[0];
        const state={at,harmony:bell.harmony,frequency:note.freq,brightness:note.production.brightness,
          bassFrequency:bass?.notes[0].freq??null};
        this.harmonicCues.push(state);
        if(bass&&bass.harmony!==bell.harmony)this.harmonicCues.push({...state,at:bass.at,harmony:bass.harmony});
        this.harmonicCues=this.harmonicCues.filter(c=>c.at>=at-120).sort((a,b)=>a.at-b.at);
      }
      return events;
    }
    drumHarmonyAt(at){
      return this.harmonicCues.findLast(c=>c.at<=at+1e-8)??
        {harmony:'Imaj9',frequency:280,brightness:.5,bassFrequency:60};
    }
    startDrumWindow(cue,deadline,short){
      const index=this.drumWindows.length,state=this.drumHarmonyAt(cue.at),color=kitHarmonicColor(state.harmony);
      const high=state.frequency>=330&&state.brightness>=.55;
      const low=state.frequency<330&&(state.bassFrequency??60)<=75;
      const range=this.fasterKit?(color==='settled'?(low?[110,114]:[115,121]):high?[124,130]:[118,126]):
        color==='settled'?(low?[78,84]:[84,92]):high?[96,104]:[88,98];
      const rng=random(this.seed^cue.seed^Math.imul(index+1,0x57494E54));
      const choices=Array.from({length:range[1]-range[0]+1},(_,i)=>range[0]+i);
      const fresh=choices.filter(bpm=>!index||Math.abs(bpm-this.lastKitBpm)>=4);
      const tempos=fresh.length?fresh:choices,bpm=tempos[Math.floor(rng()*tempos.length)];
      const base=KIT_PROFILES[index%KIT_PROFILES.length];
      const profile={name:base.name,accentGain:base.name==='lift'?3.5:base.accentGain,
        kickGain:base.name==='lift'?1.12:base.kickGain};
      const barSeconds=240/bpm,wanted=profile.name==='spare'?Math.floor(90/barSeconds):short?18:this.fasterKit?Math.max(24,Math.ceil(45/barSeconds)):24;
      const bars=Math.min(wanted,Math.floor((deadline-20-cue.at)/barSeconds));
      if(bars*barSeconds<(short?8:45))return;
      this.drumWindow={index,start:cue.at,end:cue.at+bars*barSeconds,bar:0,bars,bpm,profile,
        cueId:cue.id,cueKind:cue.notes[0].kind,entryHarmony:state.harmony,tempoRange:range,exit:'bars',barPlans:[]};
      this.drumWindows.push(this.drumWindow);this.lastKitBpm=bpm;
    }
    planDrumBar(window,owner){
      const bar=window.bar,beat=60/window.bpm,at=window.start+bar*4*beat;
      const state=this.drumHarmonyAt(at),color=kitHarmonicColor(state.harmony),settled=color==='settled';
      const rng=random(this.seed^Math.imul(window.index+1,0x4452554D)^Math.imul(bar+1,0x42415253));
      const p=window.profile,lift=p.name==='lift',gather=p.name==='spare'&&at-window.start>=40;
      const restrained=p.name==='spare'&&!gather||p.name==='return';
      const halfTime=settled&&rng()<.65;
      let steps=settled?[.5,2.5]:[.5,1.5,2.5,3.5];
      if(settled&&rng()<(lift||gather?.3:.12))steps.push(3.5);
      if(!settled&&rng()<(restrained?.42:.18))steps=steps.filter(s=>s!==1.5&&s!==2.5);
      const flurryChance=settled?.08:color==='suspended'?.6:.42;
      const flurry=rng()<clamp(flurryChance+(lift?.12:0)+(gather?.1:0)-(restrained?.12:0),0,.75);
      const tripletChoice=flurry&&rng()<.5;
      const triplet=!this.straightKit&&tripletChoice;
      if(flurry){
        const start=2.5,division=triplet?1/3:.25,count=triplet?3:2+Math.floor(rng()*3);
        steps=steps.filter(s=>s<start);
        for(let i=0;i<count;i++)steps.push(start+i*division);
      }
      steps=[...new Set(steps)].sort((a,b)=>a-b);
      const accentChance=(settled?.12:color==='suspended'?.42:.32)+(lift?.1:0)+(gather?.12:0)-(restrained?.06:0);
      const hats=[];
      const addHat=(step,forcedClose=false)=>{
        if(step>=4)return;
        const old=hats.find(h=>Math.abs(h.step-step)<1e-8);
        if(old){if(forcedClose){old.note.open=false;old.note.duration=.05;old.exact=true;}return;}
        const upbeat=Math.abs(step%1-.5)<1e-8;
        const accent=!forcedClose&&rng()<(upbeat?accentChance:accentChance*.35);
        const open=accent&&rng()<(settled?.12:lift?.46:.34);
        const seed=Math.floor(rng()*4294967296);
        hats.push({step,seed,exact:forcedClose,note:{kind:'hat',bpm:window.bpm,duration:open?.2:forcedClose?.05:.04+rng()*.035,
          velocity:accent?.75+rng()*.2:.18+rng()*.1,accentGain:accent?(gather?2.9:p.accentGain):1,
          open,choke:.012,pan:.2,cutoff:accent?12000:10000}});
      };
      for(const step of steps)addHat(step);
      for(const hit of [...hats])if(hit.note.open)addHat(hit.step+.25,true);
      hats.sort((a,b)=>a.step-b.step);
      const touch=.94+rng()*.12,kickSteps=halfTime?[0,2]:[0,1,2,3];
      for(const step of kickSteps){
        const nearbyAccent=hats.some(h=>h.step>=step&&h.step<step+1&&h.note.accentGain>1);
        const velocity=clamp([.58,.50,.54,.50][step]*touch*(.88+rng()*.24)*
          (nearbyAccent?1.04:1)*(gather?1:p.kickGain),.38,.8);
        this.kitPending.push({id:++this.kitSequence,at:at+step*beat,seed:Math.floor(rng()*4294967296),performer:owner,
          notes:[{kind:'kick',bpm:window.bpm,duration:.42,velocity,open:false,choke:.012,pan:0,cutoff:360}]});
      }
      for(const hit of hats){
        const sixteenth=hit.step*4,onSixteenth=Math.abs(sixteenth-Math.round(sixteenth))<1e-8;
        const inTriplet=triplet&&hit.step>=2.5;
        const swing=!hit.exact&&!hit.note.open&&!inTriplet&&onSixteenth&&Math.round(sixteenth)%2===1?(this.hatSwing-.5)*beat*.5:0;
        // Triplet flurries and choke follow-ups remain exactly on their grid.
        const human=!hit.exact&&!inTriplet&&onSixteenth&&hit.note.accentGain===1?(random(hit.seed^0x54494D45)()-.5)*.008:0;
        this.kitPending.push({id:++this.kitSequence,at:at+hit.step*beat+swing+human,seed:hit.seed,performer:owner,notes:[hit.note]});
      }
      window.barPlans.push({at,harmony:state.harmony,color,halfTime,triplet,hatCount:hats.length,gather});
      window.bar++;
    }
    snapshot(now){return {...super.snapshot(now),version:33};}
  }

  class StraightKitEnsemble extends DynamicKitEnsemble {
    constructor(options){super(options);this.straightKit=true;}
    exportRecipe(){return {...super.exportRecipe(),planner:'straight-808-kit'};}
    snapshot(now){return {...super.snapshot(now),version:34};}
  }

  class FasterKitEnsemble extends StraightKitEnsemble {
    constructor(options){super(options);this.fasterKit=true;this.kitBpm=110+Math.floor(random(this.seed^0x54454d50)()*21);this.lastKitBpm=this.kitBpm;}
    exportRecipe(){return {...super.exportRecipe(),planner:'faster-808-kit'};}
    snapshot(now){return {...super.snapshot(now),version:35};}
  }

  // The granular return borrows recorded bell gestures, without consuming the
  // ordinary melody, harmony, or sound streams. Most thin passages stay bare.
  const GRANULAR_SPAN = 8.4, GRANULAR_DURATION = 8.65, GRANULAR_BREAK = 12.5;
  function granularPlan(seed, sourceCount = 5) {
    const rng = random(seed ^ 0x4752414E), grains = [];
    for (let burst = 0; burst < GRANULAR_SPAN && grains.length < 480; burst += 0.055 + rng() * 0.24) {
      const count = 3 + Math.floor(rng() * 8);
      for (let j = 0; j < count && grains.length < 480; j++) {
        const time = burst + j * (0.003 + rng() * 0.018) + rng() * 0.025;
        if (time >= GRANULAR_SPAN) continue;
        const phase = time / GRANULAR_SPAN, center = Math.min(sourceCount - 1, Math.floor(phase * sourceCount));
        let sourceIndex = center;
        if (rng() < 0.38) sourceIndex = clamp(center + (rng() < 0.5 ? -1 : 1), 0, sourceCount - 1);
        if (rng() < 0.1) sourceIndex = Math.floor(rng() * sourceCount);
        const pitch = rng(), octave = pitch < 0.58 ? 2 : pitch < 0.82 ? 1 : pitch < 0.94 ? 4 : 0.5;
        const rate = octave * 2 ** ((rng() - 0.5) * 65 / 1200);
        const duration = 0.028 + rng() ** 1.4 * 0.17;
        const pan = (rng() * 2 - 1) * 0.85;
        grains.push({ time, duration, sourceIndex, rate, glide: 1 + (rng() - 0.5) * 0.12,
          offset: 0.006 + rng() ** 1.7 * 0.6, reverse: rng() < 0.28,
          level: (0.22 + rng() * 0.43) * (0.18 + 0.82 * Math.sin(Math.PI * phase) ** 0.7),
          pan, panEnd: clamp(pan + (rng() - 0.5) * 0.3, -0.95, 0.95) });
      }
    }
    return grains.sort((a, b) => a.time - b.time);
  }
  // The optional drummer owns no pitched voice and follows the shared conductor.
  class DrummerEnsemble extends FasterKitEnsemble {
    constructor(options){super(options);this.drummer=null;this.kitControls=[];this.kitLevelHistory=[];}
    hasParticipant(id){return this.members.has(id)||this.drummer?.id===id;}
    controlKit(id,level,now){
      this.kitControls.push({id:++this.kitSequence,at:now+.3,seed:0,performer:id,
        notes:[{kind:'kit-level',duration:.02,level}]});
      this.kitLevelHistory.push(this.kitControls.at(-1));
    }
    join(id,options){
      if(options.role!=='drummer')return super.join(id,options);
      if(this.drummer&&this.drummer.id!==id)throw Error('This ensemble already has a drummer.');
      if(this.drummer)return;
      const level=options.level??1;
      if(!Number.isFinite(level)||level<0||level>1)throw Error('Choose a drum level from 0 to 100%.');
      this.drummer={id,role:'Drummer',length:options.length,seed:options.seed,level};
      this.controlKit(id,level,options.now);
    }
    setDrummerLevel(id,level,now){
      if(this.drummer?.id!==id)return;
      if(!Number.isFinite(level)||level<0||level>1)throw Error('Choose a drum level from 0 to 100%.');
      this.drummer.level=level;this.controlKit(id,level,now);
    }
    leave(id,now){
      if(this.drummer?.id!==id)return super.leave(id,now);
      this.controlKit(id,0,now);this.drummer=null;this.drumWindow=null;this.kitPending=[];
      this.drumReadyAt=now+2;
    }
    planDrumBar(window){return super.planDrumBar(window,this.drummer.id);}
    plan(now){
      const result=this.drummer?super.plan(now):this.planHarmony(now);
      const controls=this.kitControls.filter(e=>e.at<=now+1.5);
      this.kitControls=this.kitControls.filter(e=>e.at>now+1.5);
      result.events.push(...controls);this.events.push(...controls);
      result.events.sort((a,b)=>a.at-b.at||a.id-b.id);this.events.sort((a,b)=>a.at-b.at||a.id-b.id);
      return result;
    }
    exportRecipe(){return {...super.exportRecipe(),planner:'separate-drummer',
      players:[...this.members.values()].map(m=>({id:m.id,seed:m.seed,length:m.length})),
      drummer:this.drummer?{...this.drummer,role:'drummer'}:null};}
    state(){const state=super.state();return {...state,members:[...state.members,...(this.drummer?[{...this.drummer,
      playing:Boolean(this.drumWindow),bpm:this.drumWindow?.bpm??null}]:[])]};}
    snapshot(now){
      const score={...super.snapshot(now),version:36};
      const first=this.events.find(e=>e.at<=now&&e.at>=now-SCORE_SECONDS);
      const carried=first&&this.kitLevelHistory.findLast(e=>e.at<first.at);
      if(carried)score.events.unshift({...carried,time:0,at:undefined});
      return score;
    }
  }

  // A seeded long-form arrangement. Historical planners remain replayable.
  class StructuredEnsemble extends DrummerEnsemble {
    constructor(options){
      super(options);this.form=null;this.formLog=[];this.openingFigure=[];this.recalled=new Set();
      this.usedDrumSections=new Set();this.returnIndex=0;this.returnKey=null;
      const rng=random(this.seed^0x4D4F5446);
      this.grooveMotif=Array.from({length:4},(_,bar)=>{
        const accent=bar%2?2.5:.5;
        return [.5,2.5,...(rng()<.6?[3.5]:[])].map(step=>({step,accent:step===accent,
          open:bar===3&&step===accent,velocity:step===accent?.78+rng()*.14:.18+rng()*.08}));
      });
    }
    join(id,options){
      if(this.hasParticipant(id))return;
      if(!['short','long'].includes(options.length))throw Error('Choose Short or Long.');
      super.join(id,options);
      const member=this.members.get(id);
      if(member&&options.length==='short'){
        const duration=180+Math.floor(random(this.seed^0x53484F52)()*61);
        member.deadline=Math.min(Math.max(this.origin,options.now)+duration,this.performanceDeadline);
      }
    }
    ensureForm(){
      if(this.form)return;
      const members=[...this.members.values()];
      const rng=random(this.seed^0x464F524D);
      const duration=Math.max(30,...members.map(m=>m.deadline-this.origin));
      const short=members.every(m=>m.length==='short');
      const edges=[0,...(short?[1/6,2/3,5/6]:[.15,.35,.45,.7,.8,.925]).map(v=>v+(rng()-.5)*.02),1];
      this.form={duration,short,edges,phases:short?[0,1,2,6]:[0,1,2,3,4,5,6]};
    }
    sectionAt(at){
      this.ensureForm();const f=this.form,cycle=0,base=this.origin;
      const progress=(at-base)/f.duration;
      let segment=f.edges.findIndex((edge,i)=>i>0&&progress<edge)-1;
      if(segment<0)segment=f.phases.length-1;
      const index=f.phases[segment];
      return {index,cycle,key:`${cycle}:${index}`,name:['Opening','First groove','Open space','Main groove','Recollection','Groove return','Coda'][index],
        start:base+f.edges[segment]*f.duration,end:base+f.edges[segment+1]*f.duration};
    }
    makeBlock(at){
      const section=this.sectionAt(at),previousRepeats=this.repeatCount;
      let events=super.makeBlock(at);const bell=events.find(e=>e.notes[0].kind==='bell');
      if(!bell)return events;
      if(this.formLog.at(-1)?.key!==section.key)this.formLog.push({...section,actualStart:at});
      const organs=events.filter(e=>e.notes[0].kind==='organ').sort((a,b)=>a.notes[0].freq-b.notes[0].freq);
      const bass=events.find(e=>e.notes[0].kind==='bass');
      const figureLength=this.form.short?2:4;
      if(this.openingFigure.length<figureLength)this.openingFigure.push({
        freq:bell.notes[0].freq,organs:organs.map(e=>e.notes[0].freq),bass:bass?.notes[0].freq,
        harmony:bell.harmony,chordTones:[...bell.chordTones]});
      const recall=[4,5,6].includes(section.index)&&this.openingFigure.length===figureLength;
      if(recall&&!this.recalled.has(section.key)){
        if(this.returnKey!==section.key){this.returnKey=section.key;this.returnIndex=0;}
        const original=this.openingFigure[this.returnIndex];
        const remembered=this.revoiceRecollection?this.revoiceRecollection(original,events,previousRepeats):original;
        const last=this.melodyHistory.at(-2),semi=Math.round(12*Math.log2(remembered.freq/this.tone));
        // Never turn a remembered figure into five repeated strikes.
        if(!(last===semi&&previousRepeats>=4)){
          bell.notes[0].freq=remembered.freq;bell.recollection=this.returnIndex;
          const kept=organs.slice(0,remembered.organs.length);
          events=events.filter(e=>e.notes[0].kind!=='organ'||kept.includes(e));
          kept.forEach((e,i)=>e.notes[0].freq=remembered.organs[i]);
          const upper=[remembered.freq,...kept.map(e=>e.notes[0].freq)].map(f=>pc(Math.round(12*Math.log2(f/this.tone))));
          const oldRoot=remembered.bass===undefined?null:pc(Math.round(12*Math.log2(remembered.bass/this.tone)));
          const pivot=(this.recollectionPivotOptions?this.recollectionPivotOptions():
            BLOCK_CHORDS.filter(c=>['IVmaj9','vi9','Imaj9','ii9'].includes(c.name)))
            .find(c=>c.tones[0]!==oldRoot&&upper.every(n=>c.tones.includes(n)));
          const harmony=pivot?.name??remembered.harmony;
          if(bass){
            if(pivot){let n=pivot.tones[0]-36;while(this.tone*2**(n/12)<BASS_FLOOR)n+=12;
              bass.notes[0].freq=this.tone*2**(n/12);bass.motion='remembered-common-tone';}
            else if(remembered.bass)bass.notes[0].freq=remembered.bass;
            else events=events.filter(e=>e!==bass);
          }
          for(const e of events){e.harmony=harmony;e.chordTones=pivot?[...pivot.tones]:[...remembered.chordTones];}
          this.melodyHistory[this.melodyHistory.length-1]=semi;
          this.repeatCount=last===semi?previousRepeats+1:1;
          for(const e of [bell,...kept])this.soundingPitches.set(e.performer,Math.round(12*Math.log2(e.notes[0].freq/this.tone)));
          this.returnIndex++;if(this.returnIndex===figureLength)this.recalled.add(section.key);
        }
      }
      // The rests belong to the whole ensemble, even when no drummer is open.
      const thin=[2,4,6].includes(section.index),intro=section.index===0;
      if(thin||intro){
        const originalLimit=thin?(section.index===6&&this.recalled.has(section.key)?0:1):at<section.start+(section.end-section.start)*.5?0:2;
        const allowed=this.sectionOrganLimit?this.sectionOrganLimit(section,at,originalLimit):originalLimit;
        let count=0;events=events.filter(e=>e.notes[0].kind==='organ'?count++<allowed:e.notes[0].kind!=='bass'||!thin);
      }
      if(section.index===2&&this.formLog.at(-1).actualStart===at){
        bell.notes[0].production.brightness=Math.max(.62,bell.notes[0].production.brightness);
        bell.notes[0].envelope=blockEnvelope(bell.seed,bell.notes[0].duration,false);
      }
      for(const e of events){e.formSection=section.index;e.formCycle=section.cycle;}
      // Let drum density read the voicing that actually sounds after a recall.
      for(const cue of this.harmonicCues)if(cue.at>=at){cue.harmony=bell.harmony;cue.frequency=bell.notes[0].freq;}
      return events;
    }
    startFormWindow(cue,section,deadline){
      const bpm=section.index===3?clamp(this.kitBpm+(this.kitBpm<=120?6:-6),110,130):this.kitBpm;
      const end=Math.min(deadline-1,section.end+(section.index===5?Math.min(8*240/bpm,this.form.duration*.035):7));
      if(end-cue.at<240/bpm)return;
      const w={index:this.drumWindows.length,key:section.key,section:section.index,cycle:section.cycle,
        start:cue.at,end,nominalEnd:section.end,bar:0,bars:Math.ceil((end-cue.at)/(240/bpm)),bpm,
        profile:{name:section.index===3?'lift':section.index===5?'return':'opening'},
        cueId:cue.id,cueKind:cue.notes[0].kind,barPlans:[],exit:'bars',kickEnd:section.end};
      this.drumWindow=w;this.drumWindows.push(w);this.lastKitBpm=bpm;this.usedDrumSections.add(section.key);
    }
    planDrumBar(w){
      const bar=w.bar,beat=60/w.bpm,at=w.start+bar*4*beat,owner=this.drummer.id;
      const color=kitHarmonicColor(this.drumHarmonyAt(at).harmony);
      const variation=Math.floor(bar/8),rng=random(this.seed^Math.imul(w.cycle+1,0x53454354)^Math.imul(variation+1,0x56415249));
      const touch=random(this.seed^Math.imul(w.index+1,0x544F5543)^Math.imul(bar+1,0x42415253));
      const motif=this.grooveMotif[bar%4],hats=motif.map(h=>({...h}));
      const progress=(at-w.start)/Math.max(1,w.nominalEnd-w.start);
      const develop=(w.section===3&&progress>.3)||(this.form.short&&progress>.5),full=w.section===3&&progress>.65;
      if(develop)hats.push({step:1.5,accent:false,open:false,velocity:.22});
      // One ghost-note edit per eight-bar phrase; anchor accents never move.
      if(bar%8===6&&rng()< (color==='settled'?.35:.7))hats.push({step:2.75,accent:false,open:false,velocity:.2});
      const windowGain=w.section===3?clamp((w.nominalEnd-at)/(4*240/w.bpm),.05,1):1;
      const add=(time,note)=>{if(time<w.end)this.kitPending.push({id:++this.kitSequence,at:time,seed:Math.floor(touch()*4294967296),performer:owner,
        notes:[{bpm:w.bpm,choke:.012,windowGain,...note}]});};
      const kickSteps=[0,1,2,3].filter(step=>!(bar%8===7&&step===0&&rng()<.25));
      for(const step of kickSteps)if(at+step*beat<w.kickEnd)add(at+step*beat,{kind:'kick',duration:.42,
        velocity:clamp([.58,.5,.54,.5][step]*(.94+touch()*.12),.38,.8),open:false,pan:0,cutoff:360});
      // Sparse punctuation: at most one snare per eight bars, 88% offbeat.
      const snareRng=random(this.seed^Math.imul(w.index+1,0x534E4152)^Math.imul(variation+1,0x534E4150));
      if(bar%8===5&&at<w.nominalEnd&&snareRng()<.48){
        const offbeat=snareRng()<.88,choices=offbeat?[.5,1.75,2.5,3.5]:[1,3];
        const step=choices[Math.floor(snareRng()*choices.length)];
        add(at+step*beat,{kind:'snare',duration:.13+snareRng()*.05,velocity:.28+snareRng()*.14,
          open:false,pan:-.12,cutoff:4500});
      }
      const closes=[];
      for(const h of hats){
        const open=h.open&&(w.section!==1||bar>=4),accentGain=h.accent?(full?2.9:2.5):1;
        const swing=Number.isInteger(h.step*2)?0:(this.hatSwing-.5)*beat*.5;
        add(at+h.step*beat+swing,{kind:'hat',duration:open?.2:.05,velocity:h.velocity,accentGain,open,pan:.2,cutoff:h.accent?12000:10000});
        if(open)closes.push(h.step+.25);
      }
      for(const step of closes)if(step<4&&!hats.some(h=>h.step===step))add(at+step*beat,{kind:'hat',duration:.05,velocity:.2,accentGain:1,open:false,pan:.2,cutoff:10000});
      w.barPlans.push({at,bar,motif:bar%4,variation,color,kickSteps,anchors:motif.filter(h=>h.accent).map(h=>h.step),triplet:false});
      w.bar++;
    }
    plan(now){
      const result=this.planHarmony(now),horizon=now+1.5;
      let w=this.drumWindow;
      const stopWindow=(at,cue)=>{
        w.end=at;w.exit=cue?'bell':'bars';w.exitCueId=cue?.id;
        const stop={id:++this.kitSequence,at,seed:0,performer:this.drummer.id,notes:[{kind:'kit-stop',duration:.005}]};
        result.events.push(stop);this.events.push(stop);w.stopped=true;
      };
      if(this.drummer){
        if(w&&!w.stopped){
          const cue=result.events.find(e=>e.notes[0].kind==='bell'&&e.at>=w.nominalEnd&&e.at<=w.end);
          if(cue&&(w.cut===undefined?w.section!==5:w.cut))stopWindow(cue.at,cue);
          if(w.cut===undefined&&w.section===5&&cue&&!w.codaStarted){w.kickEnd=cue.at;w.codaStarted=true;}
          if(!w.stopped&&w.end<=horizon&&w.end>=now+.03)stopWindow(w.end,null);
        }
        if(w&&w.end<now+.01){this.drumWindow=null;w=null;}
        if(!w){
          const candidates=result.events.filter(e=>e.notes[0].kind==='bass'||e.notes[0].kind==='bell');
          // Prefer a bass arrival; solo and intentionally bass-free passages use a bell cue.
          const entry=candidates.find(e=>e.notes[0].kind==='bass'&&[1,3,5].includes(e.formSection))??candidates.find(e=>[1,3,5].includes(e.formSection));
          if(entry){const section=this.sectionAt(entry.at);
            if([1,3,5].includes(section.index)&&!this.usedDrumSections.has(section.key)&&entry.at>=now+.03){
              const deadline=Math.max(...[...this.members.values()].map(m=>m.deadline));
              this.startFormWindow(entry,section,deadline);w=this.drumWindow;
            }
          }
        }
        if(w){
          const barSeconds=240/w.bpm;
          w.bar=Math.max(w.bar,Math.floor(Math.max(0,now+.03-w.start)/barSeconds));
          while(w.bar<w.bars&&w.start+w.bar*barSeconds<=horizon&&w.start+w.bar*barSeconds<w.end)this.planDrumBar(w);
          this.kitPending=this.kitPending.filter(e=>e.at<w.end&&(e.notes[0].kind!=='kick'||e.at<w.kickEnd));
        }
      }
      const dispatched=this.kitPending.filter(e=>e.at>=now+.03&&e.at<=horizon);
      this.kitPending=this.kitPending.filter(e=>e.at>horizon);
      const controls=this.kitControls.filter(e=>e.at<=horizon);this.kitControls=this.kitControls.filter(e=>e.at>horizon);
      result.events.push(...dispatched,...controls);this.events.push(...dispatched,...controls);
      result.events.sort((a,b)=>a.at-b.at||a.id-b.id);this.events.sort((a,b)=>a.at-b.at||a.id-b.id);
      return result;
    }
    state(){return {...super.state(),formSection:this.formLog.at(-1)?.name??'Opening'};}
    exportRecipe(){return {...super.exportRecipe(),planner:'structured-ensemble'};}
    snapshot(now){return {...super.snapshot(now),version:37};}
  }

  // Format 38 keeps the established form and drummer, but gives each duration
  // its own tonal journey. Only this planner opts into the hooks above; saved
  // format-37 arrangements continue to use their original random streams.
  const HARMONIC_PATHS = {
    short: [
      ['Imaj9', 'vi7', 'IVmaj9', 'ii9', 'I6/9'],
      ['I6/9', 'IV6/9', 'ii7', 'vi9', 'Imaj9'],
      ['Imaj7', 'ii9', 'IVmaj9', 'V9sus4', 'I6/9']
    ],
    long: [
      ['vi9', 'IVmaj9', 'ii7', 'Imaj9', 'iii7', 'IV6/9'],
      ['vi7', 'ii9', 'IVmaj7', 'I6/9', 'iii7', 'vi9'],
      ['vi9', 'Imaj9', 'IV6/9', 'ii7', 'V9sus4', 'Imaj7']
    ]
  };
  const JOURNEY_CHORDS = [...CHORDS, { name: 'iii7', tones: [4, 7, 11, 2] }];
  function journeyChord(name, center) {
    const source = JOURNEY_CHORDS.find(c => c.name === name);
    return { name: center ? `${name} [+${center}]` : name, family: name, includeRoot: true,
      tones: source.tones.map(n => pc(n + center)) };
  }

  // Borrow Open's breadth of FM colors, but hold a carrier bank and spectrum
  // for a whole section. Only touch and very slight detuning vary per strike.
  function openBellTimbre(seed, note) {
    const rng = random(note.production.bellSectionSeed ^ 0x4F50454E);
    const touch = random(seed ^ 0x544F5548), color = note.production.strikeColor;
    const count = 2 + Math.floor(rng() * 2), warm = color < .3;
    const ratio = warm ? (rng() < .7 ? 2 : 3) + (rng() - .5) * .04 : 1.5 + rng() * 2.5;
    const spread = .3 + rng() * 1.5;
    const voices = Array.from({ length: count }, () => ({
      amp: .15 + rng() * .85, modRatio: ratio,
      modIndex: warm ? .7 + rng() * .8 : color < .68 ? 1 + rng() * 1.8 : 1.6 + rng() * 2.3,
      frequency: note.freq + (rng() - .5) * 2 * spread
    }));
    const totalAmp = voices.reduce((sum, v) => sum + v.amp, 0);
    const prominent = voices.filter(v => v.amp / totalAmp >= .1);
    const trigger = prominent.find(v => {
      const gap = Math.abs(note.freq * v.modRatio - 2 * v.frequency);
      return v.amp / totalAmp >= .2 && v.modIndex / v.modRatio >= 1.2 && gap >= 12 && gap <= 45;
    });
    if (trigger) {
      const low = Math.max(...prominent.map(v => 2 * v.frequency - 6));
      const high = Math.min(...prominent.map(v => 2 * v.frequency + 6));
      if (low <= high) {
        const side = note.freq * trigger.modRatio < 2 * trigger.frequency ? -1 : 1;
        const refined = clamp(note.freq * (2 + side * Math.min(.02, 4 / note.freq)), low, high) / note.freq;
        for (const v of voices) { v.modIndex = Math.min(v.modIndex / v.modRatio, 1.2) * refined; v.modRatio = refined; }
      }
    }
    for (const v of voices) { v.modIndex *= .98 + touch() * .04; v.frequency += (touch() - .5) * .16; }
    const cutoff = warm ? 2.4 + rng() * 1.4 : color < .68 ? 3 + rng() * 2.2 : 4.5 + rng() * 3;
    return { voices, totalAmp, filterCutoff: Math.min(6000, note.freq * cutoff) };
  }

  function openBellGesture(sectionSeed, duration, { style = 'rounded', exposed = false }, seed = sectionSeed) {
    const rng = random(sectionSeed ^ 0x47455354), touch = random(seed ^ 0x544F5543);
    const swell = !exposed && duration >= 4 && style === 'swell';
    const warm = ['warm', 'swell'].includes(style);
    const color = warm ? .08 + rng() * .2 : style === 'metal' ? .76 + rng() * .2 : .38 + rng() * .24;
    // Draw the section's envelope before applying duration bounds or touch,
    // so a short note never changes the next note's timbral identity.
    const rise = rng(), body = .32 + rng() * (warm ? .32 : .22), releaseBase = .3 + rng() * .35;
    const attack = swell ? Math.min(1 + rise * 2, duration * .44)
      : exposed || style === 'metal' ? .005 + rise * .007 : warm ? .06 + rise * .06 : .012 + rise * .043;
    const release = Math.min(duration * .23, releaseBase + (touch() - .5) * .04);
    const envelope = { shape: swell ? 'chord-swell' : 'chord-strike', attack,
      decay: duration - attack, body: body * (.97 + touch() * .06), release };
    // The FM gesture belongs to the section too: a quick spectral decay,
    // a slow bloom or one returning crest, scaled to each note's duration.
    const motion = rng(), bloom = style === 'swell', breathe = !bloom && style !== 'metal' && motion < .5;
    const times = bloom ? [0, .2 + rng() * .12, .68 + rng() * .12, 1]
      : [0, .04 + rng() * .08, .22 + rng() * .18, 1];
    const levels = bloom ? [.08 + rng() * .12, .7 + rng() * .5, .25 + rng() * .5, .01 + rng() * .04]
      : breathe ? [1, .18 + rng() * .18, .55 + rng() * .4, .01 + rng() * .03]
      : [.85 + rng() * .45, .12 + rng() * .2, .008 + rng() * .025, .003 + rng() * .007];
    return { color, envelope, fmEnvelope: times.map((t, i) => ({ time: t * duration, level: levels[i] })),
      level: (.9 + rng() * .1) * (.94 + touch() * .12) * (color > .68 ? .9 : 1),
      drift: (rng() - .5) * .24 + (touch() - .5) * .03 };
  }

  class HarmonicEnsemble extends StructuredEnsemble {
    constructor(options) {
      super(options);
      this.keyCenter = 0; this.harmonicLog = []; this.chapter = null; this.harmonyHoldUntil = 0;
      this.scalePcs = [...SCALE]; this.bridgeScale = null;
    }
    ensureForm() {
      super.ensureForm();
      if (this.journeyReady) return;
      this.journeyReady = true;
      const salt = this.form.short ? 0x53484F54 : 0x4C4F4E47;
      this.harmonyRng = random(this.seed ^ salt ^ 0x4841524D);
      this.melodyRng = random(this.seed ^ salt ^ 0x4D454C4F);
      this.timingRng = random(this.seed ^ salt ^ 0x54494D45);
      this.accompanimentRng = random(this.seed ^ salt ^ 0x564F4943);
      this.journeyRng = random(this.seed ^ salt ^ 0x4A4F5552);
      this.journeyDirection = this.journeyRng() < .5 ? 5 : 7;
    }
    chapterAt(at) {
      const section = this.sectionAt(at), progress = (at - section.start) / (section.end - section.start);
      const d = this.journeyDirection, other = d === 5 ? 7 : 5;
      let center = 0, part = 0;
      if (this.form.short) {
        if (section.index === 1) { part = progress >= .4 ? 1 : 0; center = part ? d : 0; }
        if (section.index === 2) center = d;
      } else {
        if (section.index === 1) { part = progress >= .5 ? 1 : 0; center = part ? pc(d * 2) : d; }
        if (section.index === 2) center = d;
        if (section.index === 3) { part = progress >= .5 ? 1 : 0; center = part ? other : 0; }
      }
      return { key: `${section.index}:${part}`, center,
        minor: section.index === 2 || !this.form.short && [0, 4].includes(section.index) };
    }
    prepareHarmony(at, count) {
      const chapter = this.chapterAt(at), fresh = this.chapter?.key !== chapter.key;
      if (!fresh && blockVoicings(this.tone, this.chord, count).length &&
          (this.chordBlocks < this.chordQuota || at < this.harmonyHoldUntil)) return false;
      const previous = this.chord, oldScale = this.scalePcs;
      if (fresh) {
        this.chapter = chapter;
        const paths = HARMONIC_PATHS[this.form.short ? 'short' : 'long'];
        this.chordPath = paths[Math.floor(this.journeyRng() * paths.length)];
        this.pathIndex = this.chordPath.findIndex(n => chapter.minor ? n.startsWith('vi') : n.startsWith('I'));
        if (this.pathIndex < 0) this.pathIndex = 0;
      }
      this.scalePcs = SCALE.map(n => pc(n + chapter.center));
      const movingKey = chapter.center !== this.keyCenter;
      this.bridgeScale = movingKey ? this.scalePcs.filter(n => oldScale.includes(n)) : null;
      let chosen;
      if (movingKey) {
        const last = pc(this.melodyHistory.at(-1) ?? 0);
        const names = ['Imaj9', 'IVmaj9', 'ii9', 'vi9', 'I6/9', 'IV6/9', 'ii7', 'vi7', 'iii7', 'V9sus4'];
        const options = names.map(n => journeyChord(n, chapter.center)).filter(c =>
          c.tones.every(n => this.bridgeScale.includes(n)) && blockVoicings(this.tone, c, count).length);
        chosen = choose(options.map(c => ({ value: c, weight:
          (1 + c.tones.filter(n => previous.tones.includes(n)).length) * (c.tones.includes(last) ? 4 : 1) })), this.journeyRng);
      } else {
        for (let i = 0; i < this.chordPath.length; i++) {
          const candidate = journeyChord(this.chordPath[this.pathIndex++ % this.chordPath.length], chapter.center);
          if ((!this.blockIndex || candidate.name !== previous.name) && blockVoicings(this.tone, candidate, count).length) { chosen = candidate; break; }
        }
      }
      if (!chosen) throw Error('No common-tone harmony fits this ensemble.');
      this.chord = chosen; this.keyCenter = chapter.center; this.chordBlocks = 0;
      this.chordQuota = this.form.short ? 2 + Math.floor(this.journeyRng() * 2) : 3 + Math.floor(this.journeyRng() * 3);
      this.harmonyHoldUntil = movingKey ? at + 12 + this.journeyRng() * 6 : at;
      if (this.blockIndex) this.harmonySerial++;
      this.history.push(chosen.name); this.history = this.history.slice(-8);
      this.harmonicLog.push({ at, center: this.keyCenter, harmony: chosen.name,
        tones: [...chosen.tones], bridge: movingKey, previousScale: [...oldScale] });
      return true;
    }
    prepareMelody(at, events) {
      const section = this.sectionAt(at), thin = [2, 4, 6].includes(section.index);
      const limit = thin ? (section.index === 6 && this.recalled.has(section.key) ? 0 : 1)
        : section.index === 0 ? (at < (section.start + section.end) / 2 ? 0 : 2) : 3;
      let supporters = 0;
      events = events.filter(e => e.notes[0].kind !== 'organ' || supporters++ < limit);
      const sparse = limit <= 1;
      let floor = sparse ? (this.form.short ? 165 : 110) : 220;
      let ceiling = sparse && !this.form.short && section.index !== 6 ? 330 : BELL_CEILING;
      if (section.index === 2 && this.formLog.at(-1)?.index !== 2) { floor = 300; ceiling = BELL_CEILING; }
      const pcs = this.bridgeScale ?? this.scalePcs;
      this.melodyScale = [];
      for (let n = -24; n <= 24; n++) {
        const f = this.tone * 2 ** (n / 12);
        if (f >= floor && f <= ceiling && pcs.includes(pc(n))) this.melodyScale.push(n);
      }
      return events;
    }
    bassPivotOptions() {
      // A bridge holds its entire common-tone chord while old room tails decay.
      if (this.bridgeScale) return [];
      return ['IVmaj9', 'vi7'].map(name => { const c = journeyChord(name, this.keyCenter);
        return { ...c, root: c.tones[0] }; });
    }
    sectionBell(section) {
      // The coda remembers the opening instrument as well as its pitches.
      const index = section.index === 6 ? 0 : section.index;
      const salt = this.form.short ? 0x53424C4C : 0x4C424C4C;
      const seed = Math.floor(random(this.seed ^ salt ^ Math.imul(index + 1, 0x53454354))() * 4294967296);
      const styles = this.form.short ? { 0: 'rounded', 1: 'warm', 2: 'metal' }
        : { 0: 'swell', 1: 'rounded', 2: 'metal', 3: 'metal', 4: 'swell', 5: 'rounded' };
      return { seed, style: styles[index] };
    }
    makeBlock(at) {
      const events = super.makeBlock(at), section = this.sectionAt(at);
      const bell = events.find(e => e.notes[0].kind === 'bell');
      if (bell) {
        const n = bell.notes[0], identity = this.sectionBell(section);
        const gesture = openBellGesture(identity.seed, n.duration, {
          style: identity.style,
          exposed: section.index === 2 && this.formLog.at(-1).actualStart === at
        }, bell.seed);
        n.envelope = gesture.envelope; n.fmEnvelope = gesture.fmEnvelope; n.volume *= gesture.level;
        n.production.strikeColor = gesture.color;
        n.production.bellSectionSeed = identity.seed;
        n.production.brightness = .3 + gesture.color * .45;
        n.production.panEnd = clamp(n.production.panStart + gesture.drift, -.6, .6);
      }
      return events;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'harmonic-ensemble' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 38 }; }
  }

  // Format 39 refines the same four slots, section map and free bell block
  // clock. The drum grid has one continuous phase even while the kit is absent.
  const DUB = Object.freeze({ bpmMin: 86, bpmMax: 96, upperMin: 240, upperMax: 1320,
    bassMin: 41.2, bassMax: 110, lowLimit: 220, upperGap: 4, bassGap: 7, tail: 25.465 });
  const dubClash = (a, b) => [1, 6].includes(pc(Math.round(Math.abs(a - b))));
  const dubVoicingCache = new Map();
  function dubVoicings(tone, chord, count, bass) {
    const key = `${tone}/${chord.tones}/${count}/${bass}`;
    if (dubVoicingCache.has(key)) return dubVoicingCache.get(key);
    const choices = [], found = [];
    for (let n = -12; n < 48; n++) {
      const f = tone * 2 ** (n / 12);
      if (f > DUB.upperMin && f <= DUB.upperMax && chord.tones.includes(pc(n)) &&
          (bass === null || n - bass >= DUB.bassGap && !dubClash(n, bass))) choices.push(n);
    }
    function visit(notes, from) {
      if (notes.length === count) { found.push(notes); return; }
      for (let i = from; i < choices.length; i++) {
        const n = choices[i];
        if (notes.some(old => n - old < DUB.upperGap || pc(n) === pc(old) || dubClash(n, old))) continue;
        visit([...notes, n], i + 1);
      }
    }
    visit([], 0); dubVoicingCache.set(key, found); return found;
  }
  function dubTone(seed, freq, duration, bass = false) {
    const r = random(seed ^ 0x44554246), swell = !bass && duration >= 2 && r() < .16;
    const ratios = freq >= 480 ? [.5, 1, 2, 2, 3] : [1, 2, 2, 3];
    return {
      attack: bass ? .25 + r() * .4 : swell ? .6 + r() * .8 : .006 + r() * .039,
      release: Math.min(duration * .25, .3 + r() * .55), body: .38 + r() * .2,
      ratio: bass ? 1 : ratios[Math.floor(r() * ratios.length)],
      index: bass ? .12 + r() * .18 : .15 + r() * .55,
      cutoff: bass ? 180 + r() * 270 : 950 + r() * 3250,
      transientRatio: bass ? 1 : [Math.SQRT2, 2.76][Math.floor(r() * 2)],
      transientIndex: bass ? 0 : 1 + r() * 1.8,
      transientDecay: .08 + r() * .09, transientRelease: .01,
      panDrift: bass ? 0 : (r() - .5) * .08
    };
  }
  class DubEnsemble extends HarmonicEnsemble {
    constructor(options) {
      super(options);
      this.kitBpm = this.masterBpm = 86 + Math.floor(random(this.seed ^ 0x44554254)() * 11);
      this.dubRng = random(this.seed ^ 0x44554248); this.dubGroups = []; this.dubPending = [];
      this.dubPitches = []; this.dubUntil = -Infinity; this.dubPivotNext = false;
      this.dubVoiceSerial = 0; this.dubStage = 0; this.dubCues = []; this.dubLog = [];
      this.dubCell = []; this.dubCellStep = 0; this.dubOpening = [];
      this.dubLastBell = null; this.dubRepeats = 0;
      this.nextDrumEntryAt = this.origin;
    }
    bassSemiFor(root) {
      const choices = [];
      for (let n = -36; n <= 0; n++) {
        const f = this.tone * 2 ** (n / 12);
        if (pc(n) === root && f >= DUB.bassMin && f <= DUB.bassMax) choices.push(n);
      }
      return choices.sort((a,b)=>Math.abs(a-(this.dubBass??-15))-Math.abs(b-(this.dubBass??-15)))[0];
    }
    chooseDubVoicing(chord, bass, count) {
      const options = dubVoicings(this.tone, chord, count, bass).map(notes => ({ value: notes,
        cost: notes.reduce((sum,n,i)=>sum+Math.abs(n-(this.dubPitches[i]??(14+i*6))),0) }));
      if (!options.length) return null;
      options.sort((a,b)=>a.cost-b.cost); const best = options[0].cost;
      return choose(options.filter(o=>o.cost<=best+4).map(o=>({value:o.value,weight:Math.exp((best-o.cost)/2)})),this.dubRng);
    }
    prepareHarmony(at, count) {
      this.ensureForm();
      const size = Math.min(4, this.members.size);
      if (at < this.dubUntil && this.dubPitches.length === size) return false;
      const chapter = this.chapterAt(at);
      if (this.dubChapter !== chapter.key || this.dubPitches.length !== size) {
        this.dubChapter = chapter.key; this.dubCell = []; this.dubCellStep = 0;
      }
      let pivot = null;
      const recall = this.dubCellStep >= 2 ? this.dubCell[this.dubCellStep - 2] : null;
      if (recall) pivot = { chord: recall.chord, bass: recall.bass, notes: [...recall.notes] };
      if (!pivot && this.dubCellStep === 1 && this.dubPitches.length === size) {
        const candidates = ['Imaj9','vi7','vi9','IVmaj9','ii9'].map(name=>journeyChord(name,this.keyCenter));
        if (this.dubRng() < .14) for (const [name,root] of [['bVImaj9',8],['bVIImaj9',10]])
          candidates.push({name,tones:[0,4,7,11,2].map(n=>pc(n+root+this.keyCenter)),includeRoot:true});
        const options = candidates.filter(c=>c.tones[0]!==pc(this.dubBass??0)).flatMap(c=>{
          const bass=this.bassSemiFor(c.tones[0]),notes=this.chooseDubVoicing(c,bass,size);
          if(!notes)return [];
          const common=notes.filter(n=>this.dubPitches.some(p=>pc(p)===pc(n))).length;
          return common>=Math.min(2,size)?[{value:{chord:c,bass,notes},weight:2**(common*2)}]:[];
        });
        if(options.length)pivot=choose(options,this.dubRng);
      }
      let changed = false;
      if (pivot) {
        this.dubChord=pivot.chord; this.dubBass=pivot.bass; this.dubPitches=pivot.notes;
      } else {
        this.chordBlocks=this.chordQuota; this.harmonyHoldUntil=at;
        changed=super.prepareHarmony(at,count);
        this.dubChord=this.chord; this.dubBass=this.bassSemiFor(this.chord.tones[0]);
        this.dubPitches=this.chooseDubVoicing(this.dubChord,this.dubBass,size);
        if(!this.dubPitches)throw Error('No open four-voice voicing fits this root.');
      }
      this.dubPivotNext=!this.dubPivotNext; this.dubStage++;
      if (this.dubCellStep < 2) this.dubCell[this.dubCellStep] = {
        chord: this.dubChord, bass: this.dubBass, notes: [...this.dubPitches] };
      if (this.dubOpening.length < 2) this.dubOpening.push({
        chord: this.dubChord, bass: this.dubBass, notes: [...this.dubPitches] });
      this.dubCellStep = (this.dubCellStep + 1) % 4;
      this.dubUntil=at+12+this.dubRng()*12;
      this.dubLog.push({at,until:this.dubUntil,pivot:Boolean(pivot),refrain:Boolean(recall),harmony:this.dubChord.name,
        upper:[...this.dubPitches],bass:this.dubBass});
      return changed;
    }
    bassPivotOptions(){return [];}
    makeBlock(at) {
      const proposed=super.makeBlock(at),section=this.sectionAt(at);
      if(!proposed.length)return proposed;
      // Keep the existing form's recollections, now remembering the actual
      // open voicing rather than the pre-filter proposal.
      const rememberedIndex=proposed.find(e=>e.recollection!==undefined)?.recollection;
      if(rememberedIndex!==undefined && this.dubOpening.length){
        const memory=this.dubOpening[rememberedIndex%this.dubOpening.length];
        if(memory.notes.length===this.dubPitches.length){
          this.dubChord=memory.chord;this.dubBass=memory.bass;this.dubPitches=[...memory.notes];this.dubStage++;
        }
      }
      const members=[...this.members.values()],pitched=proposed.filter(e=>['bell','organ','bass'].includes(e.notes[0].kind));
      const upper=pitched.filter(e=>e.notes[0].kind!=='bass');
      const selected=[...upper].sort((a,b)=>members.findIndex(m=>m.id===a.performer)-members.findIndex(m=>m.id===b.performer));
      const slots=members.length<=4?new Map(members.map((m,i)=>[m.id,i])):new Map(selected.map((e,i)=>[e.performer,i]));
      const targets=pitched.map(e=>{
        const bass=e.notes[0].kind==='bass';
        const slot=slots.get(e.performer);
        return {event:e,bass,semi:bass?this.dubBass:this.dubPitches[Math.min(slot,this.dubPitches.length-1)]};
      }).filter(t=>t.semi!==undefined);
      // A sparse refrain still has a melodic turn: do not let one exposed
      // note repeat indefinitely just because its chord remains beautiful.
      const alone=targets.filter(t=>!t.bass);
      if(alone.length===1&&alone[0].semi===this.dubLastBell&&this.dubRepeats>=4){
        const alternatives=dubVoicings(this.tone,this.dubChord,1,this.dubBass)
          .map(n=>n[0]).filter(n=>pc(n)!==pc(alone[0].semi))
          .sort((a,b)=>Math.abs(a-alone[0].semi)-Math.abs(b-alone[0].semi));
        if(alternatives.length)alone[0].semi=alternatives[0];
      }
      // A bass root is one sustained voice, not a new low oscillator on every block.
      const active=this.dubGroups.filter(g=>g.until>at);
      let desired=targets.filter(t=>!t.bass||!active.some(g=>g.kind==='bass'&&g.semi===t.semi&&!g.damping));
      let exiting=this.drumWindow&&!this.drumWindow.stopped&&this.drumWindow.cut&&at>=this.drumWindow.nominalEnd;
      if(exiting)desired=desired.filter(t=>!t.bass).slice(-1);
      const damp=new Set();
      for(const g of active)for(const t of desired){
        const same=g.performer===t.event.performer&&g.kind===(t.bass?'bass':'bell')&&g.semi===t.semi;
        if(same)continue;
        if(g.kind==='bass'&&t.bass || g.kind==='bell'&&!t.bass&&
          (g.performer===t.event.performer||pc(g.semi)===pc(t.semi)||Math.abs(g.semi-t.semi)<4) || dubClash(g.semi,t.semi))damp.add(g);
      }
      const desiredOwners=new Set(desired.filter(t=>!t.bass).map(t=>t.event.performer));
      if(new Set([...active.filter(g=>g.kind==='bell').map(g=>g.performer),...desiredOwners]).size>4)
        for(const g of active)if(g.kind==='bell'&&!desiredOwners.has(g.performer))damp.add(g);
      let start=at; const result=[];
      const fade=1.5+this.dubRng()*.7;
      for(const g of damp){
        if(!g.damping){g.damping=true;g.until=Math.min(g.until,at+fade);
          result.push({id:++this.sequence,at,seed:0,performer:g.performer,
            notes:[{kind:'voice-damp',duration:fade,targets:[g.id],cutoff:280}]});}
        start=Math.max(start,g.until+.01);
      }
      if(desired.some(t=>t.bass))start=this.origin+Math.ceil((start-this.origin)/(60/this.masterBpm)-1e-9)*60/this.masterBpm;
      if(this.drumWindow&&!this.drumWindow.stopped&&this.drumWindow.cut&&start>=this.drumWindow.nominalEnd){
        exiting=true;desired=desired.filter(t=>!t.bass).slice(-1);
      }
      if(start>at)this.nextAt=Math.max(this.nextAt,start+this.span);
      for(const t of desired){
        const e=t.event,old=e.notes[0],kind=t.bass?'bass':'bell';
        if(!t.bass&&t.semi===this.dubLastBell&&this.dubRepeats>=4)continue;
        let group=this.dubGroups.find(g=>g.performer===e.performer&&g.kind===kind&&g.semi===t.semi&&!g.damping&&g.until>start);
        if(group&&group.stage===this.dubStage&&group.strikes>=4&&!t.bass)continue;
        if(!group){group={id:`v${++this.dubVoiceSerial}`,performer:e.performer,kind,semi:t.semi,start,until:start,strikes:0};this.dubGroups.push(group);}
        if(group.stage!==this.dubStage){group.stage=this.dubStage;group.strikes=0;}group.strikes++;
        const r=random(e.seed^0x44554244),duration=t.bass?Math.max(2,this.dubUntil-start):Math.max(1,Math.min(8,this.span*(.85+r()*.3)));
        const freq=this.tone*2**(t.semi/12),sound=dubTone(e.seed,freq,duration,t.bass);
        if(exiting&&!t.bass)sound.attack=.006;
        const note={kind,freq,duration,volume:t.bass?.085:(.056/Math.sqrt(Math.max(1,upper.length)))*(.94+r()*.12),
          tension:0,instability:0,voiceId:group.id,dub:sound,
          production:{panStart:t.bass?0:old.production.panStart,panEnd:t.bass?0:clamp(old.production.panStart+sound.panDrift,-.6,.6),
            brightness:.5,roomSend:t.bass?.25:old.production.roomSend??.4}};
        group.until=Math.max(group.until,start+duration+DUB.tail);
        const event={...e,at:start,notes:[note],harmony:this.dubChord.name,chordTones:[...this.dubChord.tones],
          motion:t.bass?'common-tone-pivot':e.motion};
        result.push(event);this.soundingPitches.set(e.performer,t.semi);
        if(!t.bass){this.dubRepeats=t.semi===this.dubLastBell?this.dubRepeats+1:1;this.dubLastBell=t.semi;}
        this.dubCues.push({at:start,harmony:this.dubChord.name,frequency:freq});
        const member=this.members.get(e.performer);if(member?.ending)member.endAt=Math.max(member.endAt,group.until);
      }
      this.dubGroups=this.dubGroups.filter(g=>g.until>at);
      this.dubCues=this.dubCues.filter(c=>c.at>=at-120);
      if(this.dubUntil>start+.6)this.nextAt=Math.max(start+.6,Math.min(this.nextAt,this.dubUntil));
      return result.sort((a,b)=>a.at-b.at||a.id-b.id);
    }
    planHarmony(now){
      const result=BlockEnsemble.prototype.plan.call(this,now),horizon=now+1.5;
      const future=new Set(result.events.filter(e=>e.at>horizon));
      this.events=this.events.filter(e=>!future.has(e));this.dubPending.push(...future);
      const ready=this.dubPending.filter(e=>e.at<=horizon&&e.at>=now+.03);
      this.dubPending=this.dubPending.filter(e=>e.at>horizon);
      result.events=result.events.filter(e=>!future.has(e));result.events.push(...ready);this.events.push(...ready);
      result.events.sort((a,b)=>a.at-b.at||a.id-b.id);this.events.sort((a,b)=>a.at-b.at||a.id-b.id);
      return result;
    }
    drumHarmonyAt(at){return this.dubCues.findLast(c=>c.at<=at)??{harmony:this.dubChord?.name??'Imaj9'};}
    startFormWindow(cue,section,deadline){
      if(cue.at<this.nextDrumEntryAt)return;
      const beat=60/this.masterBpm,start=this.origin+Math.ceil((cue.at-this.origin)/beat-1e-9)*beat;
      const room=Math.min(90,section.end+6-start,deadline-1-start);
      if(room<45)return;
      const r=random(this.seed^Math.imul(this.drumWindows.length+1,0x44525749));
      const duration=45+r()*Math.max(0,Math.min(38,room-7));
      const cut=this.drumWindows.length%2===0,end=start+Math.min(room,duration+(cut?7:0));
      const w={index:this.drumWindows.length,key:section.key,section:section.index,cycle:0,start,end,
        nominalEnd:start+duration,bar:0,bars:Math.ceil((end-start)/(4*beat)),bpm:this.masterBpm,
        profile:{name:cut?'cut':'taper'},cut,cueId:cue.id,cueKind:cue.notes[0].kind,barPlans:[],exit:'bars',kickEnd:end};
      this.drumWindow=w;this.drumWindows.push(w);this.usedDrumSections.add(section.key);
      this.nextDrumEntryAt=end+60+r()*60;
    }
    planDrumBar(w){
      const bar=w.bar,beat=60/this.masterBpm,at=w.start+bar*4*beat;
      const r=random(this.seed^Math.imul(w.index+1,0x44554257)^Math.imul(bar+1,0x44554242));
      const color=kitHarmonicColor(this.drumHarmonyAt(at).harmony),busy=color==='suspended'||color==='minor';
      const half=color==='settled'&&Math.floor(bar/4)%3===2;
      const windowGain=w.cut?1:clamp((w.nominalEnd-at)/(2*4*beat),.05,1);
      const add=(step,note)=>{const time=at+step*beat;if(time<w.end)this.kitPending.push({id:++this.kitSequence,at:time,
        seed:Math.floor(r()*4294967296),performer:this.drummer.id,notes:[{bpm:this.masterBpm,choke:.012,windowGain,...note}]});};
      const kickSteps=half?[0,2]:[0,1,2,3];
      for(const step of kickSteps)add(step,{kind:'kick',duration:.42,velocity:[.58,.52,.55,.52][step]*(.9+r()*.2),
        open:false,pan:0,cutoff:120+r()*40});
      const rest=r()<.3?{start:r()<.5?1:2,length:r()<.5?1:2}:null;
      const hits=[.5,2.5,...(r()<(busy?.8:.25)?[1.5,3.5]:[])].map(step=>({step,accent:step===(bar%2?.5:2.5)}));
      const triplet=busy&&r()<.18,skitter=r()<(busy?.55:.18);
      if(skitter)for(const step of triplet?[3,3+1/3,3+2/3]:[2.75,3,3.25])hits.push({step,accent:false});
      const unique=[...new Map(hits.map(h=>[h.step,h])).values()].sort((a,b)=>a.step-b.step);
      const closes=[];
      for(const h of unique){
        if(rest&&h.step>=rest.start&&h.step<rest.start+rest.length)continue;
        const open=h.accent&&r()<(busy?.35:.1),velocity=h.accent?.75+r()*.25:.15+r()*.13;
        add(h.step,{kind:'hat',duration:open?.2:.05,velocity,accentGain:1,open,pan:.2,cutoff:h.accent?12000:10000});
        if(open)closes.push(h.step+.25);
      }
      for(const step of closes)if(step<4&&!unique.some(h=>h.step===step)&&!(rest&&step>=rest.start&&step<rest.start+rest.length))
        add(step,{kind:'hat',duration:.05,velocity:.15+r()*.13,accentGain:1,open:false,pan:.2,cutoff:10000});
      w.barPlans.push({at,bar,color,half,kickSteps,triplet:triplet&&skitter,rest});w.bar++;
    }
    plan(now){
      if(now>=this.nextDrumEntryAt){const section=this.sectionAt(now);if(section.end-now>=45)this.usedDrumSections.delete(section.key);}
      return super.plan(now);
    }
    state(){const s=super.state();return {...s,tempo:this.masterBpm,harmony:this.dubChord?.name??s.harmony,
      members:s.members.map(m=>m.role==='Drummer'?m:{...m,role:m.ending?'Finishing':this.members.get(m.id)?.active?'Bell voice':'Resting'})};}
    exportRecipe(){return {...super.exportRecipe(),planner:'dub-ensemble'};}
    snapshot(now){const s={...super.snapshot(now),version:39,masterBpm:this.masterBpm};
      const ids=new Set(s.events.flatMap(e=>e.notes.map(n=>n.voiceId)).filter(Boolean));
      s.events=s.events.map(e=>e.notes[0].kind==='voice-damp'?{...e,notes:[{...e.notes[0],targets:e.notes[0].targets.filter(id=>ids.has(id))}]}:e)
        .filter(e=>e.notes[0].kind!=='voice-damp'||e.notes[0].targets.length);return s;}
  }

  // Format 40 adds production motion without consuming musical random streams.
  function motionParameters(seed) {
    const r = random(seed ^ 0x4d4f544e);
    return { wetRate: .015 + r() * .02, wetPhase: r() * Math.PI * 2,
      macroPeriod: 60 + r() * 120, macroPhase: r() * Math.PI * 2,
      hatPeriod: 40 + r() * 40, hatPhase: r() * Math.PI * 2, hatDepth: .08 + r() * .02 };
  }
  function motionLevel(m, elapsed = 0) {
    return m.target + (m.level - m.target) * Math.exp(-Math.max(0, elapsed) / (m.target ? 12 : 18));
  }
  function motionWetCutoff(m, elapsed = 0) {
    const p = motionParameters(m.seed);
    return 1850 + 2400 * motionLevel(m, elapsed) +
      250 * Math.sin(2 * Math.PI * p.wetRate * (m.clock + elapsed) + p.wetPhase);
  }
  function motionHatCutoff(m) {
    const p = motionParameters(m.seed);
    return 10000 * (1 + p.hatDepth * Math.sin(2 * Math.PI * m.clock / p.hatPeriod + p.hatPhase));
  }
  class MovingDubEnsemble extends DubEnsemble {
    motionAt(at) {
      const changes = this.drumWindows.flatMap(w => [{ at: w.start, window: true }, { at: w.end, window: false }]);
      changes.push(...this.kitLevelHistory.map(e => ({ at: e.at, audible: e.notes[0].level > 0 })));
      changes.sort((a,b) => a.at - b.at);
      let level = 0, target = 0, time = this.origin, active = false, audible = false;
      for (const c of changes) {
        if (c.at > at) break;
        level = motionLevel({ level, target }, c.at - time); time = c.at;
        if (c.window !== undefined) active = c.window;
        if (c.audible !== undefined) audible = c.audible;
        target = active && audible ? 1 : 0;
      }
      return { seed: this.seed, clock: Math.max(0, at - this.origin),
        level: motionLevel({ level, target }, at - time), target };
    }
    leave(id, now) {
      if (this.drummer?.id === id && this.drumWindow) this.drumWindow.end = Math.min(this.drumWindow.end, now + .3);
      super.leave(id, now);
    }
    plan(now) {
      const result = super.plan(now);
      for (const e of result.events) {
        if (e.spectralMotion) continue;
        e.spectralMotion = this.motionAt(e.at);
      }
      return result;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'moving-dub-ensemble' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 40 }; }
  }

  // Restore the reference's format-35 pitched arrangement and drum windows,
  // retaining the separate drummer controls and new wet/hat movement.
  class ReferenceEnsemble extends DrummerEnsemble {
    motionAt(at) { return MovingDubEnsemble.prototype.motionAt.call(this, at); }
    leave(id, now) {
      if (this.drummer?.id === id && this.drumWindow) this.drumWindow.end = Math.min(this.drumWindow.end, now + .3);
      super.leave(id, now);
    }
    plan(now) {
      const result = super.plan(now);
      for (const event of result.events) event.spectralMotion = this.motionAt(event.at);
      return result;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'reference-ensemble' }; }
    snapshot(now) {
      const score = super.snapshot(now);
      return { ...score, version: 41, events: score.events.map(event => ({ ...event,
        spectralMotion: event.spectralMotion ?? this.motionAt(event.at ?? this.origin) })) };
    }
  }

  // Reference instruments with recurring harmony and bounded study lengths.
  // Format 41 remains available unchanged for existing saved performances.
  class WarmStudyEnsemble extends StructuredEnsemble {
    constructor(options) {
      super(options);
      this.sequenceStep = 0; this.sequenceLog = [];
      const rng = random(this.seed ^ 0x5741524D);
      this.studySeconds = { short: 140 + Math.floor(rng() * 30), long: 625 + Math.floor(rng() * 250) };
      const paths = [
        ['Imaj9', 'vi9', 'IVmaj9', 'ii9'],
        ['vi9', 'IVmaj9', 'Imaj9', 'ii9'],
        ['Imaj9', 'ii9', 'IVmaj9', 'vi9']
      ];
      this.chordSequence = paths[Math.floor(rng() * paths.length)].map(name => BLOCK_CHORDS.find(c => c.name === name));
    }
    join(id, options) {
      super.join(id, options);
      const member = this.members.get(id);
      // Reserve the full room tail and the longest final block/organ release.
      // Joining another window cannot extend a study beyond its original clock.
      if (member) member.deadline = Math.min(this.origin + this.studySeconds[options.length] - TAIL - 7.45,
        this.performanceDeadline);
    }
    prepareHarmony(at, count) {
      if (this.blockIndex && this.chordBlocks < this.chordQuota) return false;
      this.chord = this.chordSequence[this.sequenceStep % this.chordSequence.length];
      if (!blockVoicings(this.tone, this.chord, count).length) throw Error('No reference chord voicing fits.');
      this.sequenceIteration = Math.floor(this.sequenceStep / this.chordSequence.length);
      this.sequenceLog.push({ at, iteration: this.sequenceIteration, step: this.sequenceStep % 4, harmony: this.chord.name });
      this.sequenceStep++;
      this.chordBlocks = 0; this.chordQuota = this.form.short ? 2 : 4;
      if (this.blockIndex) this.harmonySerial++;
      this.history.push(this.chord.name); this.history = this.history.slice(-8);
      return true;
    }
    makeBlock(at) {
      const events = super.makeBlock(at);
      const bell = events.find(e => e.notes[0].kind === 'bell');
      if (bell) {
        const note = bell.notes[0];
        // Restore the reference strike after the historical exposed-section accent.
        const mix = random(bell.seed ^ 0x4D495842); mix(); mix();
        note.production.brightness = .45 + mix() * .2;
        note.envelope = blockEnvelope(bell.seed, note.duration, false);
        // One original FM gesture per complete chord pass. Keep the reference
        // pitch-relative LP and voice profile; only the FM shade changes.
        const iteration = this.sectionAt(at).index === 6 ? 0 : this.sequenceIteration;
        const colorSeed = (this.seed ^ Math.imul(iteration + 1, 0x434F4C52)) >>> 0;
        const depth = [1, .82, .94, 1.08][iteration % 4];
        note.fmEnvelope = blockFM(colorSeed, note.duration).map(p => ({ ...p, level: p.level * depth }));
      }
      return events;
    }
    motionAt(at) { return MovingDubEnsemble.prototype.motionAt.call(this, at); }
    leave(id, now) { ReferenceEnsemble.prototype.leave.call(this, id, now); }
    plan(now) {
      const result = super.plan(now);
      for (const event of result.events) event.spectralMotion = this.motionAt(event.at);
      return result;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'warm-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 44 }; }
  }

  // The warm study's instruments and recurring form share the drum clock.
  // Independent drum draws never consume the melodic random streams.
  class ForegroundStudyEnsemble extends WarmStudyEnsemble {
    constructor(options) {
      super(options);
      this.beatGrids = [{ at: this.origin, bpm: this.kitBpm }];
    }
    snapBeat(at, divisions = 2) {
      const grid = this.beatGrids.findLast(g => g.at <= at + 1e-6) ?? this.beatGrids[0];
      const step = 60 / grid.bpm / divisions;
      return grid.at + Math.ceil((at - grid.at) / step - 1e-6) * step;
    }
    makeBlock(at) {
      at = this.snapBeat(at);
      const section = this.sectionAt(at);
      const bpm = this.sectionBpm ? this.sectionBpm(section) :
        section.index === 3 ? clamp(this.kitBpm + (this.kitBpm <= 120 ? 6 : -6), 110, 130) : this.kitBpm;
      if (this.beatGrids.at(-1).bpm !== bpm) this.beatGrids.push({ at, bpm });
      const events = super.makeBlock(at);
      if (!events.length) return events;
      const halfBeat = 30 / bpm, previousSpan = this.span;
      // Round the block's length, not each voice independently. The next bell
      // starts exactly after this one while the organ/reverb releases remain.
      this.span = Math.min(Math.floor(7 / halfBeat), Math.max(3, Math.round(previousSpan / halfBeat))) * halfBeat;
      const change = this.span - previousSpan;
      for (const event of events) {
        const oldAt = event.at, nextAt = this.snapBeat(oldAt), shift = nextAt - oldAt;
        event.at = nextAt; event.blockDuration = this.span;
        for (const note of event.notes) {
          const duration = note.duration;
          note.duration += change - shift;
          if (note.envelope.shape === 'organ-layer') note.envelope.hold += change - shift;
          else note.envelope.decay = note.duration - note.envelope.attack;
          if (note.fmEnvelope) note.fmEnvelope = note.fmEnvelope.map((p,i) => ({
            ...p, time: i === 3 ? note.duration : p.time / duration * note.duration }));
        }
        for (const cue of this.harmonicCues) if (Math.abs(cue.at - oldAt) < 1e-6) cue.at = nextAt;
      }
      for (const member of this.members.values()) if (member.ending)
        member.endAt = Math.max(member.endAt, ...events.filter(e => e.performer === member.id)
          .flatMap(e => e.notes.map(n => e.at + n.duration + TAIL)));
      this.nextAt = at + this.span;
      return events.sort((a,b) => a.at-b.at || a.id-b.id);
    }
    startFormWindow(cue, section, deadline) {
      super.startFormWindow(cue, section, deadline);
      // The return's kick ends at the actual coda arrival. Keep planning it
      // until that cue is known, rather than leaving a gap at the nominal end.
      if (this.drumWindow?.section === 5) this.drumWindow.kickEnd = this.drumWindow.end;
    }
    planDrumBar(w) {
      const bar = w.bar, beat = 60 / w.bpm, at = w.start + bar * 4 * beat;
      const first = this.kitPending.length;
      super.planDrumBar(w);
      let hits = this.kitPending.slice(first);
      const rng = random(this.seed ^ Math.imul(w.index + 1, 0x46524F4E) ^ Math.imul(bar + 1, 0x48415453));
      const gain = hits[0]?.notes[0].windowGain ?? 1;
      const has = (kind, step) => hits.some(e => e.notes[0].kind === kind && Math.abs(e.at - at - step * beat) < .04);
      const add = (step, note) => {
        const time = at + step * beat;
        if (time >= w.end || note.kind === 'kick' && time >= w.kickEnd || has(note.kind, step)) return;
        const event = { id: ++this.kitSequence, at: time, seed: Math.floor(rng() * 4294967296),
          performer: this.drummer.id, notes: [{ bpm: w.bpm, choke: .012, windowGain: gain, ...note }] };
        hits.push(event);
      };
      // A continuous quarter-note floor during the active window, including
      // the downbeats the historical pattern occasionally omitted.
      for (const step of [0, 1, 2, 3]) add(step, { kind: 'kick', duration: .42,
        velocity: [.58, .5, .54, .5][step], open: false, pan: 0, cutoff: 360 });
      // The third bar leaves a hole; the fourth answers with a short flurry.
      // Preserve the remembered accents and open/closed-hat chokes.
      if (bar % 4 === 2) hits = hits.filter(e => !(e.notes[0].kind === 'hat' &&
        e.notes[0].accentGain === 1 && Math.abs(e.at - at - 3.5 * beat) < .04));
      for (const e of hits) if (e.notes[0].kind === 'hat' && e.notes[0].accentGain === 1)
        e.notes[0].velocity = Math.max(e.notes[0].velocity, .30 + rng() * .06);
      const hat = step => {
        if (hits.filter(e => e.notes[0].kind === 'hat').length >= 6) return;
        add(step, { kind: 'hat', duration: .045 + rng() * .015,
          velocity: .30 + rng() * .08, accentGain: 1, open: false, pan: .2, cutoff: 11000 });
      };
      hat(1.5);
      if (bar % 4 !== 2) hat(3.5);
      if (bar % 4 === 1) hat(1.75);
      if (bar % 4 === 3) { hat(2.75); hat(3); }
      if (bar % 4 === 0 && rng() < .3) hat(.25);
      const ride = ((w.section === 3 || this.form.short) && bar >= 8 && Math.floor(bar / 8) % 2 === 1) ||
        (w.section === 5 && bar >= 4 && bar < 12);
      if (ride) {
        // The right hand moves to the ride for a phrase. Quiet closed hats on
        // beats two/four leave space for its pulse and offbeat skip notes.
        hits = hits.filter(e => e.notes[0].kind !== 'hat');
        for (const step of [1,3]) add(step, { kind:'hat', duration:.045, velocity:.25,
          accentGain:1, open:false, pan:.2, cutoff:10000 });
        for (const step of [0,1,1.5,2,3,...(bar % 2 || rng() < .65 ? [3.5] : [])])
          add(step, { kind:'ride', duration:.75 + rng()*.25,
            velocity:(Number.isInteger(step)?step%2?.46:.36:.24)+rng()*.035,
            open:false, pan:-.18, cutoff:8000 });
      }
      // No swing or human timing offsets: every drum attack is on the same
      // straight sixteenth grid as the kick. Dynamics provide the variation.
      for (const hit of hits) hit.at = at + Math.round((hit.at-at)/beat*4)*beat/4;
      this.kitPending.splice(first, this.kitPending.length - first, ...hits.sort((a,b) => a.at-b.at || a.id-b.id));
      const plan = w.barPlans.at(-1);
      plan.ride = ride;
      plan.kickSteps = [0,1,2,3].filter(step => at + step * beat < w.kickEnd && at + step * beat < w.end);
      plan.dryHatSteps = hits.filter(e => e.notes[0].kind === 'hat').map(e => (e.at-at)/beat);
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'foreground-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 45 }; }
  }

  // Keep the format-45 composition and beat grid; only the kick renderer changes.
  class MutedKickStudyEnsemble extends ForegroundStudyEnsemble {
    exportRecipe() { return { ...super.exportRecipe(), planner: 'muted-kick-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 46 }; }
  }

  // One stationary route per study. Density, dwell and bass inversion evolve
  // independently of the instrument streams; saved formats retain their routes.
  const climateChord = (name, tones, color, sparse = false, borrowed = false) =>
    Object.freeze({ name, tones: Object.freeze(tones), color, sparse, borrowed, includeRoot: true });
  const CLIMATE_ROUTES = Object.freeze([
    { name: 'Cool Dorian', scale: [0, 2, 3, 5, 7, 9, 10], chords: [
      climateChord('i9', [0, 3, 7, 10, 2], 3),
      climateChord('IV6', [5, 9, 0, 2], 9),
      climateChord('v9', [7, 10, 2, 5, 9], 10),
      climateChord('isus2', [0, 2, 7], 7, true)] },
    { name: 'Borrowed light', scale: SCALE, chords: [
      climateChord('Imaj9', [0, 4, 7, 11, 2], 4),
      climateChord('iii7', [4, 7, 11, 2], 7),
      climateChord('bVIImaj9', [10, 2, 5, 9, 0], 10, false, true),
      climateChord('Isus2', [0, 2, 7], 7, true)] },
    { name: 'Luminous', scale: SCALE, chords: [
      climateChord('Imaj9', [0, 4, 7, 11, 2], 4),
      climateChord('ii7', [2, 5, 9, 0], 5),
      climateChord('IVsus2', [5, 7, 0], 0, true),
      climateChord('vi9', [9, 0, 4, 7, 11], 0)] }
  ].map(route => Object.freeze({ ...route, scale: Object.freeze([...route.scale]), chords: Object.freeze(route.chords) })));
  function climateMelody(tone, route, chord) {
    const tones = chord.sparse || chord.borrowed ? chord.tones : route.scale;
    const notes = [];
    for (let semi = 0; semi <= 24; semi++) {
      const freq = tone * 2 ** (semi / 12);
      if (freq >= 220 && freq <= BELL_CEILING && tones.includes(pc(semi))) notes.push(semi);
    }
    return notes;
  }
  function climateVoicings(tone, chord, count, lead) {
    return melodyVoicings(tone, chord, count, lead).filter(notes => {
      const tones = [lead, ...notes].map(pc);
      return (!count || tones.includes(chord.color)) &&
        (count < 2 || !chord.name.includes('9') || tones.includes(chord.tones.at(-1)));
    });
  }
  class ClimateStudyEnsemble extends MutedKickStudyEnsemble {
    constructor(options) {
      super(options);
      // Preserve the earlier route draw, so its third option stays luminous.
      const rng = random(this.seed ^ 0x5741524D);
      // Leave enough sounding material even when the quieter final tail trims.
      this.studySeconds = { short: 150 + Math.floor(rng() * 25), long: 650 + Math.floor(rng() * 225) };
      this.route = CLIMATE_ROUTES[Math.floor(rng() * CLIMATE_ROUTES.length)];
      this.chordSequence = this.route.chords;
      this.keepSparseBass = true;
      this.climatePlans = new Map();
      this.previousClimateBass = null;
    }
    climatePlan(step) {
      if (this.climatePlans.has(step)) return this.climatePlans.get(step);
      this.ensureForm();
      const iteration = Math.floor(step / 4), slot = step % 4, chord = this.chordSequence[slot];
      const pass = random(this.seed ^ Math.imul(iteration + 1, 0x4457454C));
      const patterns = this.form.short ? [[2, 3, 2, 1], [3, 2, 1, 2], [2, 1, 3, 2]] :
        [[4, 6, 3, 5], [5, 3, 6, 4], [6, 4, 5, 3]];
      const dwell = patterns[Math.floor(pass() * patterns.length)][slot];
      const detail = random(this.seed ^ Math.imul(step + 1, 0x44454E53));
      const upperLimit = chord.sparse ? 2 : detail() < .45 ? 3 : 4;
      const inversion = detail();
      const bassPc = !iteration || chord.borrowed || inversion < .6 ? chord.tones[0] :
        inversion < .9 || chord.sparse ? pc(chord.tones[0] + 7) : chord.tones[1];
      const result = { chord, iteration, slot, dwell, upperLimit, bassPc };
      this.climatePlans.set(step, result);
      return result;
    }
    blockVoiceLimit(at, available) {
      const changing = !this.blockIndex || this.chordBlocks >= this.chordQuota;
      const plan = this.climatePlan(this.sequenceStep - (changing ? 0 : 1));
      const melody = climateMelody(this.tone, this.route, plan.chord);
      for (let count = Math.min(available, plan.upperLimit); count > 0; count--)
        if (blockVoicings(this.tone, plan.chord, count).length &&
            melody.filter(lead => climateVoicings(this.tone, plan.chord, count - 1, lead).length).length >= 2) return count;
      throw Error('No climate voicing fits this register.');
    }
    prepareHarmony(at) {
      if (this.blockIndex && this.chordBlocks < this.chordQuota) return false;
      const plan = this.climatePlan(this.sequenceStep);
      this.chord = plan.chord; this.sequenceIteration = plan.iteration;
      this.sequenceLog.push({ at, iteration: plan.iteration, step: plan.slot, harmony: this.chord.name,
        blocks: plan.dwell, upperLimit: plan.upperLimit, bassPc: plan.bassPc });
      this.sequenceStep++; this.chordBlocks = 0; this.chordQuota = plan.dwell;
      if (this.blockIndex) this.harmonySerial++;
      this.history.push(this.chord.name); this.history = this.history.slice(-8);
      return true;
    }
    prepareMelody(at, events) {
      this.melodyScale = climateMelody(this.tone, this.route, this.chord);
      return events;
    }
    supportingVoicings(count, lead) { return climateVoicings(this.tone, this.chord, count, lead); }
    bassPivotOptions() { return []; }
    recollectionPivotOptions() { return []; }
    revoiceRecollection(remembered, events, previousRepeats) {
      const organs = events.filter(e => e.notes[0].kind === 'organ').sort((a,b) => a.notes[0].freq - b.notes[0].freq);
      const bass = events.find(e => e.notes[0].kind === 'bass');
      const last = this.melodyHistory.at(-2), wanted = Math.round(12 * Math.log2(remembered.freq / this.tone));
      const options = this.melodyScale.filter(n => !(n === last && previousRepeats >= 4))
        .flatMap(lead => this.supportingVoicings(organs.length, lead).map(notes => ({ lead, notes,
          distance: Math.abs(lead - wanted), cost: notes.reduce((sum,n,i) => sum +
            Math.abs(n - 12 * Math.log2(organs[i].notes[0].freq / this.tone)), 0) })));
      options.sort((a,b) => a.distance - b.distance || a.cost - b.cost);
      if (!options.length) throw Error('No remembered figure fits the current harmony.');
      const chosen = options[0];
      return { freq: this.tone * 2 ** (chosen.lead / 12), organs: chosen.notes.map(n => this.tone * 2 ** (n / 12)),
        bass: bass?.notes[0].freq, harmony: this.chord.name, chordTones: [...this.chord.tones] };
    }
    makeBlock(at) {
      const events = super.makeBlock(at), bass = events.find(e => e.notes[0].kind === 'bass');
      if (bass) {
        const plan = this.climatePlan(this.sequenceStep - 1), candidates = [];
        for (let semi = -36; semi <= 0; semi++) {
          const freq = this.tone * 2 ** (semi / 12);
          if (pc(semi) === plan.bassPc && freq >= BASS_FLOOR && freq <= 100) candidates.push(semi);
        }
        candidates.sort((a,b) => Math.abs(a - (this.previousClimateBass ?? -17)) - Math.abs(b - (this.previousClimateBass ?? -17)));
        const semi = candidates[0];
        if (semi === undefined) throw Error('No bass inversion fits this register.');
        bass.notes[0].freq = this.tone * 2 ** (semi / 12);
        this.previousClimateBass = this.bassSemi = semi;
        for (const cue of this.harmonicCues) if (Math.abs(cue.at - bass.at) < 1e-6) cue.bassFrequency = bass.notes[0].freq;
      }
      return events;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'climate-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 47 }; }
  }

  // The organ connects the registers while the final groove dissolves into
  // the remembered close. Format 47 remains an exact replayable checkpoint.
  class WarmArcStudyEnsemble extends ClimateStudyEnsemble {
    ensureForm() {
      super.ensureForm();
      if (this.warmArcReady) return;
      this.warmArcReady = true;
      if (!this.form.short) {
        const rng = random(this.seed ^ 0x57415243);
        this.form = { ...this.form, phases: [0, 1, 2, 3, 4, 6],
          edges: [0, ...[.14, .34, .44, .74, .92].map(edge => edge + (rng() - .5) * .015), 1] };
      }
    }
    sectionOrganLimit(section, at, original) {
      if (section.index === 6) return 1;
      if (section.index === 0) return Math.max(1, original);
      return this.chord.sparse ? 1 : 2;
    }
    sectionBpm(section) {
      return !this.form.short && [3, 4].includes(section.index) ?
        clamp(this.kitBpm + (this.kitBpm <= 120 ? 6 : -6), 110, 130) : this.kitBpm;
    }
    shapeOrgan(event, note, section, progress) {
      const touch = random(event.seed ^ 0x5741524F);
      const span = note.envelope.attack + note.envelope.hold;
      const attack = Math.min(.65 + touch() * .25, span * .45), decay = 1.35 + touch() * .4;
      note.duration = span + decay;
      note.envelope = { shape: 'organ-layer', attack, hold: span - attack, decay };
      note.volume *= 1.26 * (section.index === 6 ? .75 - .4 * progress : 1);
      note.production.roomSend = .34;
      const member = this.members.get(event.performer);
      if (member?.ending) member.endAt = Math.max(member.endAt, event.at + note.duration + TAIL);
    }
    makeBlock(at) {
      const events = super.makeBlock(at), actual = events.find(e => e.notes[0].kind === 'bell')?.at ?? at;
      const section = this.sectionAt(actual);
      const progress = clamp((actual - section.start) / (section.end - section.start), 0, 1);
      for (const event of events) for (const note of event.notes) {
        const touch = random(event.seed ^ 0x5741524F);
        if (note.kind === 'organ') {
          this.shapeOrgan(event, note, section, progress);
        } else if (note.kind === 'bell') {
          const fade = section.index === 4 ? .9 - .18 * progress : section.index === 6 ? .72 - .3 * progress : 1;
          note.volume *= .96 * (.84 + touch() * .18) * fade;
          note.production.roomSend = Math.min(.72, note.production.roomSend + .08);
        }
      }
      return events;
    }
    startFormWindow(cue, section, deadline) {
      super.startFormWindow(cue, section, deadline);
      const w = this.drumWindow;
      if (this.form.short || !w || w.section !== 3) return;
      w.fadeStart = this.origin + this.form.edges[this.form.phases.indexOf(4)] * this.form.duration;
      w.nominalEnd = this.origin + this.form.edges[this.form.phases.indexOf(6)] * this.form.duration;
      w.end = Math.min(deadline - 1, w.nominalEnd + 7);
      w.kickEnd = w.nominalEnd;
      w.bars = Math.ceil((w.end - w.start) * w.bpm / 240);
    }
    planDrumBar(w) {
      const first = this.kitPending.length;
      super.planDrumBar(w);
      if (w.fadeStart === undefined) return;
      const plan = w.barPlans.at(-1), beat = 60 / w.bpm;
      const fade = clamp((plan.at - w.fadeStart) / (w.nominalEnd - w.fadeStart), 0, 1);
      if (!fade) return;
      const proposed = this.kitPending.slice(first), firstHat = proposed.find(e => e.notes[0].kind === 'hat');
      const hits = proposed.filter(event => {
        const kind = event.notes[0].kind, step = Math.round((event.at - plan.at) / beat * 4) / 4;
        if (kind === 'snare') return false;
        if (kind === 'kick') return fade < .3 || fade < .65 && [0, 2].includes(step) ||
          fade < .85 && step === 0 && plan.bar % 2 === 0;
        if (kind === 'ride') return (step === 0 || fade < .55 && step === 2) && (fade < .8 || plan.bar % 2 === 0);
        if (kind === 'hat') return fade < .35 || fade < .7 && (event.notes[0].accentGain > 1 || [1, 3].includes(step)) ||
          fade >= .7 && event === firstHat && plan.bar % 2 === 0;
        return true;
      });
      for (const event of hits) event.notes[0].windowGain = clamp((event.notes[0].windowGain ?? 1) * (1 - fade) ** 1.25, .05, 1);
      this.kitPending.splice(first, this.kitPending.length - first, ...hits);
      plan.arcFade = fade;
      plan.kickSteps = hits.filter(e => e.notes[0].kind === 'kick').map(e => (e.at - plan.at) / beat);
      plan.dryHatSteps = hits.filter(e => e.notes[0].kind === 'hat').map(e => (e.at - plan.at) / beat);
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'warm-arc-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 48 }; }
  }

  // Restore the reference's rootless organ shells and original articulation
  // across all climates. Decide density before voice leading, never by deleting
  // notes from an already voiced chord. Format 48 remains an exact checkpoint.
  class ReferenceVoicingStudyEnsemble extends WarmArcStudyEnsemble {
    constructor(options) {
      super(options);
      this.chordSequence = this.route.chords.map(chord => Object.freeze({ ...chord, includeRoot: false }));
      // The reference consumed its initial dwell draw before choosing voices.
      // Keep that seed alignment; recurring dwell now has its own stream.
      this.harmonyRng();
    }
    climatePlan(step) {
      const plan = super.climatePlan(step);
      if (!plan.iteration && !plan.chord.sparse) plan.upperLimit = 4;
      return plan;
    }
    blockVoiceLimit(at, available) {
      const changing = !this.blockIndex || this.chordBlocks >= this.chordQuota;
      const plan = this.climatePlan(this.sequenceStep - (changing ? 0 : 1));
      const section = this.sectionAt(at);
      const limit = section.index === 6 ? 2 : [2, 4].includes(section.index) ? 3 : 4;
      const melody = climateMelody(this.tone, this.route, plan.chord);
      for (let count = Math.min(available, plan.upperLimit, limit); count > 0; count--)
        if (blockVoicings(this.tone, plan.chord, count).length &&
            melody.filter(lead => melodyVoicings(this.tone, plan.chord, count - 1, lead).length).length >= 2) return count;
      throw Error('No reference voicing fits this register.');
    }
    supportingVoicings(count, lead) { return melodyVoicings(this.tone, this.chord, count, lead); }
    sectionOrganLimit() { return 3; }
    shapeOrgan(event, note, section, progress) {
      // LeadOrganEnsemble already supplies the reference's seeded 0.18–0.4 s
      // attack, 0.45 s release, registration, level and 30% room send.
      if (section.index === 6) note.volume *= .75 - .4 * progress;
    }
    makeBlock(at) {
      const events = super.makeBlock(at), bell = events.find(event => event.notes[0].kind === 'bell');
      if (!bell) return events;
      const note = bell.notes[0], upper = events.filter(event => ['bell', 'organ'].includes(event.notes[0].kind)).length;
      const peak = Math.max(...note.fmEnvelope.map(point => point.level));
      this.referenceBell ??= { profile: note.production.bellProfile, brightness: note.production.brightness, peak, upper };
      // A rotating player must not introduce a new, harder bell part. Keep the
      // opening identity, vary its FM shape by chord pass, and bound the energy.
      note.production.bellProfile = this.referenceBell.profile;
      note.production.brightness = Math.min(note.production.brightness, this.referenceBell.brightness);
      const depth = Math.min(1, this.referenceBell.peak / peak);
      note.fmEnvelope = note.fmEnvelope.map(point => ({ ...point, level: point.level * depth }));
      // Thinning the organ must not raise the lead by the inverse voice count.
      note.volume *= Math.sqrt(Math.min(1, upper / this.referenceBell.upper));
      return events;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'reference-voicing-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 49 }; }
  }

  // A single harmonic bell replaces the changing metallic FM gestures. The
  // small overtone component decays once and cannot bloom again in a late pass.
  function gentleBellFM(duration) {
    return [
      { time: 0, level: 1 },
      { time: Math.min(.12, duration * .2), level: .32 },
      { time: Math.min(.7, duration * .65), level: .08 },
      { time: duration, level: .05 }
    ];
  }
  class GentleBellStudyEnsemble extends ReferenceVoicingStudyEnsemble {
    makeBlock(at) {
      const events = super.makeBlock(at);
      for (const event of events) for (const note of event.notes) if (note.kind === 'bell') {
        note.production.bellProfile = 0;
        note.fmEnvelope = gentleBellFM(note.duration);
      }
      return events;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'gentle-bell-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 50 }; }
  }

  // Keep the reference bells and every other event; remove only the ride.
  class NoRideStudyEnsemble extends ReferenceVoicingStudyEnsemble {
    planDrumBar(window) {
      const first = this.kitPending.length;
      // Retain the original random draws so later hats and kicks stay identical.
      super.planDrumBar(window);
      const hits = this.kitPending.slice(first).filter(event => event.notes[0].kind !== 'ride');
      this.kitPending.splice(first, this.kitPending.length - first, ...hits);
      window.barPlans.at(-1).ride = false;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'no-ride-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 51 }; }
  }

  // Keep the same score events; the renderer lowers both hat types by 30%.
  class QuietHatStudyEnsemble extends NoRideStudyEnsemble {
    exportRecipe() { return { ...super.exportRecipe(), planner: 'quiet-hat-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 52 }; }
  }

  class BloomStudyEnsemble extends QuietHatStudyEnsemble {
    makeBlock(at) {
      const events = super.makeBlock(at);
      if (this.form.short) return events;
      const organs = events.filter(e => e.notes[0].kind === 'organ');
      const section = this.sectionAt(events.find(e => e.notes[0].kind === 'bell')?.at ?? at);
      const p = clamp((at - section.start) / (section.end - section.start), 0, 1);
      const smooth = p * p * (3 - 2 * p);
      const bloom = section.index === 3 ? smooth : section.index === 4 ? 1 - smooth : 0;
      const lowest = organs.reduce((a,e) => !a || e.notes[0].freq < a.notes[0].freq ? e : a, null);
      for (const event of organs) { event.organBloom = bloom; event.organFoundation = event === lowest; }
      return events;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'bloom-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 53 }; }
  }

  class PickupStudyEnsemble extends BloomStudyEnsemble {
    startFormWindow(cue, section, deadline) {
      super.startFormWindow(cue, section, deadline);
      const w = this.drumWindow;
      if (this.form.short || this.snarePickupDone || !w || w.section !== 3) return;
      this.snarePickupDone = true;
      const beat = 60 / w.bpm, rng = random(this.seed ^ 0x5049434B);
      for (let i = 0; i < 3; i++) this.kitPending.push({
        id: ++this.kitSequence, at: w.start - (1.5 - i * .5) * beat,
        seed: Math.floor(rng() * 4294967296), performer: this.drummer.id, snarePickup: true,
        notes: [{kind:'snare', bpm:w.bpm, duration:.12, velocity:[.16,.21,.27][i],
          open:false, choke:.012, pan:-.12, cutoff:4500, windowGain:.45}]
      });
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'pickup-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 54 }; }
  }

  class HatVariationStudyEnsemble extends PickupStudyEnsemble {
    planDrumBar(w) {
      const first = this.kitPending.length;
      super.planDrumBar(w);
      if (this.form.short || w.section !== 3 || w.fadeStart === undefined) return;

      // Count only full bars in the middle-late part of the main groove.
      // The slower withdrawal after fadeStart keeps its original phrasing.
      const plan = w.barPlans.at(-1), beat = 60 / w.bpm;
      const bars = (w.fadeStart - w.start) / (4 * beat);
      if (plan.bar < bars * .48 || plan.bar + 1 > bars * .76 || plan.at + 4 * beat > w.end) return;

      // At most one lift and one closed response per eight bars. A separate
      // seed for each phrase keeps skipped bars from shifting later choices.
      const phrase = Math.floor(plan.bar / 8), bar = plan.bar % 8;
      const rng = random(this.seed ^ 0x48415456 ^ Math.imul(phrase + 1, 0x50485241));
      const liftHalf = rng() < .5 ? 0 : 4;
      const hits = this.kitPending.slice(first);
      const hats = hits.filter(e => e.notes[0].kind === 'hat');
      const sparse = hats.length === 2;
      const liftBar = liftHalf + (sparse ? (rng() < .5 ? 2 : 3) : 1);
      const replyBar = 4 - liftHalf + (sparse ? (rng() < .5 ? 2 : 3) : 3);
      if (bar !== liftBar && bar !== replyBar) return;

      const tick = e => Math.round((e.at - plan.at) * 4 / beat);
      const snare = hits.find(e => e.notes[0].kind === 'snare');
      const hat = (step, velocity, open = false) => ({
        id: ++this.kitSequence, at: plan.at + step * beat / 4,
        seed: Math.floor(rng() * 4294967296), performer: this.drummer.id,
        notes: [{ ...hats[0].notes[0], duration: open ? .18 : .05, velocity,
          accentGain: 1, cutoff: 11000, open }]
      });
      let variation;
      if (bar === liftBar) {
        // Open a quiet offbeat, letting the next sixteenth close it.
        const step = sparse && liftHalf === 0 ? 10 : 6;
        if (snare && [step, step + 1].includes(tick(snare))) return;
        variation = hats.filter(e => ![step, step + 1].includes(tick(e)));
        variation.push(hat(step, .78, true), hat(step + 1, .32));
      } else {
        // Trade the loud open accent or the second backbeat for three
        // closed strokes, leaving the rest of the bar to the bell.
        const step = rng() < .5 ? 9 : 10;
        variation = hats.filter(e => tick(e) < 9);
        variation.push(hat(step, .42), hat(step + 1, .86), hat(step + 2, .29));
      }
      const revised = hits.filter(e => e.notes[0].kind !== 'hat').concat(variation);
      revised.sort((a,b) => a.at - b.at || a.id - b.id);
      this.kitPending.splice(first, hits.length, ...revised);
      plan.dryHatSteps = revised.filter(e => e.notes[0].kind === 'hat').map(e => tick(e) / 4);
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: 'hat-variation-study' }; }
    snapshot(now) { return { ...super.snapshot(now), version: 55 }; }
  }

  class GranularLeadOrganEnsemble extends ScaleLeadOrganEnsemble {
    constructor(options) {
      super(options);
      this.granularRng = random(this.seed ^ 0x4752414E);
      this.recentBells = [];
      this.barePassages = 2;
      this.nextGranularAt = this.origin;
      this.granularOwner = null;
    }
    exportRecipe() { return { ...super.exportRecipe(), planner: "granular-lead-organ" }; }
    makeBlock(at) {
      this.granularOwner = null;
      const available = [...this.members.values()].filter(m => !m.ending);
      if (available.length >= 2 && this.blockIndex % 12 === 8) {
        const fits = available.every(m => m.deadline >= at + GRANULAR_BREAK);
        if (fits && this.recentBells.length === 5 && this.barePassages >= 2 &&
            at >= this.nextGranularAt && this.granularRng() < 0.4) {
          const owner = available.find(m => m.id === this.leadPerformer) || available[0];
          const seed = Math.floor(this.granularRng() * 4294967296);
          this.barePassages = 0;
          this.nextGranularAt = at + 120 + this.granularRng() * 60;
          this.granularOwner = owner.id;
          for (const m of available) m.active = false;
          this.span = GRANULAR_BREAK; this.nextAt = at + GRANULAR_BREAK; this.lastPlannedAt = at;
          return [{ id: ++this.sequence, at: at + 1.25, seed, performer: owner.id,
            ending: false, block: this.blockIndex++, harmony: this.chord.name, motion: "granular",
            notes: [{ kind: "granular", duration: GRANULAR_DURATION,
              sources: this.recentBells.map(s => JSON.parse(JSON.stringify(s))) }] }];
        }
        this.barePassages++;
      }
      const thinDuo = available.length === 2 && this.blockIndex % 12 === 8;
      let events = super.makeBlock(at);
      if (thinDuo) {
        events = events.filter(e => e.notes[0].kind === "bell");
        for (const m of available) m.active = events.some(e => e.performer === m.id);
      }
      for (const event of events) if (event.notes[0].kind === "bell") {
        this.recentBells.push({ seed: event.seed, note: JSON.parse(JSON.stringify(event.notes[0])) });
        this.recentBells = this.recentBells.slice(-5);
      }
      return events;
    }
    state() {
      const state = super.state();
      return { ...state, texture: this.granularOwner ? "granular" : "chords",
        members: state.members.map(m => this.granularOwner && !m.ending
          ? { ...m, role: m.id === this.granularOwner ? "Granular bells" : "Resting" } : m) };
    }
    snapshot(now) { return { ...super.snapshot(now), version: 24 }; }
  }

  function exportFrameLength(channels, sampleRate, minimumFrames = 0) {
    const full = channels[0].length, threshold = 0.0001; // -80 dBFS peak, both channels.
    let last = -1;
    for (const channel of channels) {
      for (let i = channel.length - 1; i > last; i--) {
        if (!Number.isFinite(channel[i]) || Math.abs(channel[i]) >= threshold) { last = i; break; }
      }
    }
    if (last < 0) return full; // Do not disguise an unexpectedly silent render.
    return Math.min(full, Math.max(minimumFrames, last + 1 + Math.ceil(sampleRate * 2)));
  }
  function validateScore(input) { return validateScoreInternal(input); }
  function validateScoreInternal(input, modernKit = false, warmBed = false) {
    const fail = () => { throw Error("This is not a supported Open Modular score."); };
    const number = (n, min, max) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
    const seed = n => number(n, 0, 4294967295) && Number.isInteger(n);
    if ([41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55].includes(input?.version)) {
      const clean = validateScoreInternal({ ...input, version: input.version >= 42 ? 37 : 36 }, input.version >= 45, input.version === 48);
      if (input.version >= 51 && clean.events.some(event => event.notes.some(note => note.kind === 'ride'))) fail();
      return { ...clean, version: input.version, events: clean.events.map((event, index) => {
        const m = input.events[index].spectralMotion;
        if (!m || m.seed !== input.seed || !number(m.clock, 0, 1e9) ||
            !number(m.level, 0, 1) || ![0, 1].includes(m.target)) fail();
        const source = input.events[index];
        const bloom = input.version >= 53 && event.notes[0].kind === 'organ';
        if (bloom && (!number(source.organBloom ?? 0, 0, 1) || typeof (source.organFoundation ?? false) !== 'boolean')) fail();
        if (input.version >= 54 && source.snarePickup !== undefined && (source.snarePickup !== true || event.notes[0].kind !== 'snare')) fail();
        return { ...event, ...(input.version >= 54 && source.snarePickup ? {snarePickup:true} : {}), ...(bloom ? {organBloom: source.organBloom ?? 0, organFoundation: source.organFoundation ?? false} : {}), spectralMotion: { seed: m.seed, clock: m.clock, level: m.level, target: m.target } };
      }) };
    }
    if (!input || input.format !== "open-modular" || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, VERSION].includes(input.version) ||
        !seed(input.seed) || !validTone(input.tone, input.version) ||
        !Array.isArray(input.events) || !input.events.length ||
        input.events.length > (input.version >= 18 ? 9200 : input.version >= 4 ? MAX_EVENTS : input.version === 3 ? 2048 : 512)) fail();
    if(input.version>=39&&(!Number.isInteger(input.masterBpm)||!number(input.masterBpm,86,96)))fail();
    const scale = registerScale(input.version);
    let previous = -1, lastGranular = -Infinity, granularCount = 0;
    const attacks = [];
    const events = input.events.map((e, i) => {
      if (!e || !number(e.time, 0, SCORE_SECONDS) || e.time < previous || !seed(e.seed) ||
          typeof e.performer !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(e.performer) ||
          !Array.isArray(e.notes) || !e.notes.length || e.notes.length > (input.version >= 9 ? 6 : 2)) fail();
      previous = e.time;
      while (attacks.length && attacks[0] <= e.time - 60) attacks.shift();
      if (attacks.length >= (input.version >= 31 ? modernKit ? 480 : 360 : input.version >= 18 ? 300 : input.version >= 4 ? MAX_ATTACKS : input.version === 3 ? 64 : 15)) fail();
      attacks.push(e.time);
      const notes = e.notes.map((n, j) => {
        if(input.version>=39&&n?.kind==='voice-damp'){
          if(e.notes.length!==1||!number(n.duration,1.5,2.2)||n.cutoff!==280||!Array.isArray(n.targets)||
            !n.targets.length||n.targets.length>8||n.targets.some(id=>typeof id!=='string'||!/^v\d{1,6}$/.test(id)))fail();
          return {kind:'voice-damp',duration:n.duration,targets:[...new Set(n.targets)],cutoff:n.cutoff};
        }
        if(input.version>=39&&['bell','bass'].includes(n?.kind)){
          const bass=n.kind==='bass',d=n.dub,p=n.production;
          if(e.notes.length!==1||typeof n.voiceId!=='string'||!/^v\d{1,6}$/.test(n.voiceId)||
            !number(n.freq,bass?DUB.bassMin:DUB.upperMin+.00001,bass?DUB.bassMax:DUB.upperMax)||
            !number(n.duration,bass?2:1,bass?24:8)||!number(n.volume,0,.1)||n.tension!==0||n.instability!==0||
            !p||!number(p.panStart,-.6,.6)||!number(p.panEnd,-.6,.6)||p.brightness!==.5||!number(p.roomSend,0,1)||
            bass&&(p.panStart!==0||p.panEnd!==0)||!d)fail();
          if(!number(d.attack,bass?.25:.006,bass?.65:1.4)||!bass&&!number(d.attack,.006,.045)&&!number(d.attack,.6,1.4)||
            !number(d.release,.25,.85)||d.attack+d.release>=n.duration||!number(d.body,.38,.58)||
            ![.5,1,2,3].includes(d.ratio)||d.ratio===.5&&n.freq<480||bass&&d.ratio!==1||
            !number(d.index,bass?.12:.15,bass?.3:.7)||!number(d.cutoff,bass?180:950,bass?450:4200)||
            !(bass?d.transientRatio===1:[Math.SQRT2,2.76].includes(d.transientRatio))||
            !number(d.transientIndex,bass?0:1,bass?0:2.8)||!number(d.transientDecay,.08,.17)||d.transientRelease!==.01||
            !number(d.panDrift,bass?0:-.04,bass?0:.04))fail();
          return {kind:n.kind,freq:n.freq,duration:n.duration,volume:n.volume,tension:0,instability:0,voiceId:n.voiceId,
            production:{panStart:p.panStart,panEnd:p.panEnd,brightness:.5,roomSend:p.roomSend},
            dub:Object.fromEntries(['attack','release','body','ratio','index','cutoff','transientRatio','transientIndex','transientDecay','transientRelease','panDrift'].map(k=>[k,d[k]]))};
        }
        if(input.version>=39&&!['kick','hat','kit-stop','kit-level'].includes(n?.kind))fail();
        if(input.version>=36&&n?.kind==='kit-level'){if(e.notes.length!==1||n.duration!==.02||!number(n.level,0,1))fail();return {kind:'kit-level',duration:.02,level:n.level};}
        if(input.version>=28&&n?.kind==='kit-stop'){if(e.notes.length!==1||n.duration!==.005)fail();return {kind:'kit-stop',duration:.005};}
        if(input.version>=37&&n?.kind==='snare'){
          if(e.notes.length!==1||!number(n.duration,.1,.2)||!number(n.velocity,.15,.5)||n.open!==false||n.choke!==.012||!number(n.pan,-.5,.5)||n.cutoff!==4500||!number(n.bpm,110,130)||!number(n.windowGain??1,.05,1))fail();
          return {kind:'snare',duration:n.duration,velocity:n.velocity,open:false,choke:.012,pan:n.pan,cutoff:4500,bpm:n.bpm,windowGain:n.windowGain??1};
        }
        if (modernKit && n?.kind === 'ride') {
          if(e.notes.length!==1||!number(n.duration,.5,1.3)||!number(n.velocity,.15,.65)||n.open!==false||n.choke!==.012||!number(n.pan,-.5,.5)||n.cutoff!==8000||!number(n.bpm,110,130)||!number(n.windowGain??1,.05,1))fail();
          return {kind:'ride',duration:n.duration,velocity:n.velocity,open:false,choke:.012,pan:n.pan,cutoff:8000,bpm:n.bpm,windowGain:n.windowGain??1};
        }
        if (input.version >= 27 && ['kick','hat'].includes(n?.kind)) {
          if(input.version>=39&&(n.bpm!==input.masterBpm||n.kind==='kick'&&!number(n.cutoff,120,160)||
            n.kind==='hat'&&(!number(n.velocity,.15,.28)&&!number(n.velocity,.75,1))))fail();
          if(e.notes.length!==1 || !number(n.duration,.005,.5) || !number(n.velocity,.15,1) || typeof n.open!=='boolean' || !number(n.choke,.01,.015) || !number(n.pan,-.5,.5) || !number(n.cutoff,n.kind==='kick'?120:6500,n.kind==='kick'?(input.version>=32?360:180):input.version>=28?12000:8500))fail();
          if(n.windowGain!==undefined&&!number(n.windowGain,.05,1))fail();
          if(n.accentGain!==undefined&&(input.version<28||!number(n.accentGain,1,input.version>=33?3.5:3)))fail();
          if(n.bpm!==undefined&&(input.version<28||!number(n.bpm,60,180)))fail();
          return {kind:n.kind,duration:n.duration,velocity:n.velocity,open:n.open,choke:n.choke,pan:n.pan,cutoff:n.cutoff,windowGain:n.windowGain??1,...(n.accentGain!==undefined?{accentGain:n.accentGain}:{}),...(n.bpm!==undefined?{bpm:n.bpm}:{})};
        }
        if (n?.kind === "granular") {
          if (input.version !== 24 || e.notes.length !== 1 || n.duration !== GRANULAR_DURATION ||
              !Array.isArray(n.sources) || n.sources.length !== 5 || e.time - lastGranular < 30 || ++granularCount > 30) fail();
          lastGranular = e.time;
          const sources = n.sources.map(s => {
            if (!s || !seed(s.seed) || s.note?.kind !== "bell" || s.note.envelope?.shape !== "chord-strike" ||
                !number(s.note.volume, 0, 0.15)) fail();
            const validated = validateScore({ format: "open-modular", version: 23, seed: input.seed, tone: input.tone,
              events: [{ time: 0, seed: s.seed, performer: "source", notes: [s.note] }] });
            return { seed: s.seed, note: validated.events[0].notes[0] };
          });
          return { kind: "granular", duration: GRANULAR_DURATION, sources };
        }
        const kindValid = input.version >= 22 ? e.notes.length === 1 && ["bell", "bass", "organ"].includes(n?.kind) : input.version >= 9 ? (j === 0 ? ["bell", "bass"].includes(n?.kind) &&
          (e.notes.length === 1 || n.kind === "bass" && e.notes.length >= 5) : n?.kind === "organ")
          : input.version >= 6 ? e.notes.length === 1 && ["bell", "bass"].includes(n?.kind)
          : n?.kind === (j === 0 ? "bell" : "bass");
        if (!n || !kindValid ||
            !number(n.freq, n.kind === "bell" ? 110 * scale : n.kind === "organ" ? (input.version >= 10 ? 41.2 : 82.4) * scale : bassFloor(input.version),
              (n.kind === "organ" ? 523.25 : input.version >= 6 && n.kind === "bass" ? 174.62 : 415.30) * scale) ||
            !number(n.duration, input.version >= 25 ? 0.6 : input.version >= 18 ? 1 : n.kind === "organ" ? 55 : 5, n.kind === "organ" ? 75 : input.version >= 8 && n.kind === "bell" ? 60 : 40) ||
            !number(n.volume, 0, n.kind === "organ" ? (warmBed ? .017 : input.version >= 10 ? 0.0125 : 0.025) : 0.5) ||
            !number(n.tension, 0, 1) || !number(n.instability, 0, 1)) fail();
        const clean = { kind: n.kind, freq: n.freq, duration: n.duration, volume: n.volume,
          tension: n.tension, instability: n.instability };
        if (input.version >= 2) {
          const p = n.production;
          if (!p || !number(p.panStart, -0.6, 0.6) || !number(p.panEnd, -0.6, 0.6) ||
              !number(p.brightness, 0.18, 0.78) ||
              (n.kind === "bass" && (p.panStart !== 0 || p.panEnd !== 0))) fail();
          clean.production = { panStart: p.panStart, panEnd: p.panEnd, brightness: p.brightness };
          if (input.version >= 18 && p.roomSend !== undefined) {
            if (!number(p.roomSend, 0, 1)) fail();
            clean.production.roomSend = p.roomSend;
          }
          if (input.version >= 22 && n.kind === "organ") {
            if (!Number.isInteger(p.organProfile) || !number(p.organProfile, 0, BELL_PROFILES.length - 1)) fail();
            clean.production.organProfile = p.organProfile;
          }
          if (input.version >= 17 && p.bellProfile !== undefined) {
            if (n.kind !== "bell" || !Number.isInteger(p.bellProfile) || !number(p.bellProfile, 0, BELL_PROFILES.length - 1)) fail();
            clean.production.bellProfile = p.bellProfile;
          }
          if (p.strikeColor !== undefined) {
            if (input.version < 25 || n.kind !== "bell" || !number(p.strikeColor, 0, 1)) fail();
            clean.production.strikeColor = p.strikeColor;
          }
          if (input.version >= 38 && n.kind === "bell" && p.strikeColor === undefined) fail();
          if (input.version >= 38 && n.kind === "bell") {
            if (!seed(p.bellSectionSeed)) fail();
            clean.production.bellSectionSeed = p.bellSectionSeed;
          }
          if (input.version >= 16 && p.clearBell !== undefined) {
            if (n.kind !== "bell" || typeof p.clearBell !== "boolean") fail();
            clean.production.clearBell = p.clearBell;
          }
        }
        if (input.version >= 22 && n.kind === "organ") {
          const p = n.envelope;
          if (!p || p.shape !== "organ-layer" || !number(n.duration, input.version >= 25 ? 1 : 1.45, warmBed ? 9 : input.version >= 25 ? 40.45 : 7.45) ||
              !number(p.attack, warmBed ? .25 : .18, warmBed ? 1 : .4) ||
              (warmBed ? !number(p.decay, 1.2, 1.8) : p.decay !== .45) || !number(p.hold, input.version >= 25 ? 0.1 : 0.6, input.version >= 25 ? 39.8 : 6.82) ||
              Math.abs(p.attack + p.hold + p.decay - n.duration) > 1e-9) fail();
          clean.envelope = { shape: p.shape, attack: p.attack, hold: p.hold, decay: p.decay };
          if (p.swell !== undefined) {
            if (input.version < 25 || !number(p.swell, 0.65, 1.35)) fail();
            clean.envelope.swell = p.swell;
          }
          return clean;
        }
        const blockShape = input.version >= 18 && ["chord-strike", "chord-swell", "bass-block", "organ-block"].includes(n.envelope?.shape);
        if (blockShape) {
          const p = n.envelope;
          if (!number(n.duration, input.version >= 25 ? 0.6 : 1, input.version === 27 || input.version >= 25 && n.kind === "bass" ? 40 : 7)) fail();
          if (n.kind === "organ") {
            if (p.shape !== "organ-block" || p.attack !== 0.06 || p.decay !== 0.7 ||
                !number(p.hold, 0.24, 6.24) || Math.abs(p.attack + p.hold + p.decay - n.duration) > 1e-9) fail();
            clean.envelope = { shape: p.shape, attack: p.attack, hold: p.hold, decay: p.decay };
          } else {
            if (n.kind === "bass" ? p.shape !== "bass-block" || (input.version === 27 ? !number(p.attack,.025,.3) : p.attack !== 0.025) :
                !["chord-strike", "chord-swell"].includes(p.shape) ||
                (p.shape === "chord-strike" ? (input.version >= 38 ? !number(p.attack, .005, .12) : p.attack !== 0.005) : n.duration < 4 || !number(p.attack, 1, n.duration * 0.48))) fail();
            if (!number(p.body, 0.3, 0.7) || !number(p.release, 0.1, 0.8) ||
                p.attack + p.release >= n.duration || !number(p.decay, 0.5, input.version === 27 || input.version >= 25 && n.kind === "bass" ? 40 : 7) || Math.abs(p.attack + p.decay - n.duration) > 1e-9) fail();
            clean.envelope = { shape: p.shape, attack: p.attack, decay: p.decay, body: p.body, release: p.release };
          }
          if (n.kind === "bell") {
            if (!Number.isInteger(clean.production.bellProfile) || !Array.isArray(n.fmEnvelope) || n.fmEnvelope.length !== 4) fail();
            let previousTime = -1;
            clean.fmEnvelope = n.fmEnvelope.map((point, index) => {
              if (!point || !number(point.time, 0, n.duration) || point.time <= previousTime ||
                  index === 0 && point.time !== 0 || index === 3 && point.time !== n.duration || !number(point.level, input.version >= 38 ? .002 : .05, 3)) fail();
              previousTime = point.time;
              return { time: point.time, level: point.level };
            });
          }
          return clean;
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
      let motion;
      if (input.version >= 40) {
        const m = e.spectralMotion;
        if (!m || m.seed !== input.seed || !number(m.clock, 0, 1e9) ||
            !number(m.level, 0, 1) || ![0,1].includes(m.target)) fail();
        motion = { seed: m.seed, clock: m.clock, level: m.level, target: m.target };
      }
      return { ...(motion ? { spectralMotion: motion } : {}), id: i + 1, time: e.time, seed: e.seed, performer: e.performer,
        ending: e.ending === true, notes };
    });
    if(input.version>=39){
      // Include wet tails: imported scores cannot bypass the conductor.
      const groups=new Map();
      for(const e of events)for(const n of e.notes){
        if(n.kind==='voice-damp'){
          for(const id of n.targets){const old=groups.get(id);if(!old||old.damping)fail();
            old.damping=true;old.until=Math.min(old.until,e.time+n.duration);}
        }else if(n.dub){
          const semi=12*Math.log2(n.freq/input.tone);
          if(Math.abs(semi-Math.round(semi))>1e-6)fail();
          const old=groups.get(n.voiceId);
          if(old&&(old.damping||old.kind!==n.kind||old.freq!==n.freq||old.performer!==e.performer))fail();
          const active=[...groups.values()].filter(g=>g.until>e.time+1e-8&&g.id!==n.voiceId);
          if(n.kind==='bell'&&active.filter(g=>g.kind==='bell').length>=4)fail();
          for(const g of active){
            const gap=Math.abs(semi-g.semi);
            if(dubClash(semi,g.semi)||n.kind==='bass'&&g.kind==='bass'||
              n.kind==='bell'&&g.kind==='bell'&&(pc(Math.round(semi))===pc(Math.round(g.semi))||gap<4-1e-6)||
              n.kind!==g.kind&&gap<7-1e-6)fail();
          }
          groups.set(n.voiceId,{id:n.voiceId,kind:n.kind,freq:n.freq,semi,performer:e.performer,
            until:Math.max(old?.until??0,e.time+n.duration+DUB.tail)});
        }
      }
    }
    return { format: "open-modular", version: input.version, seed: input.seed, tone: input.tone,
      ...(input.version>=39?{masterBpm:input.masterBpm}:{}),events };
  }
  const api = { VERSION, BELL_PROFILES, MAX_MEMBERS, MAX_UPPER_VOICES, MAX_BELL_ATTACKS, BELL_FLOOR, BELL_CEILING, BASS_FLOOR, BASS_CEILING, bassFloor, validTone, SCORE_SECONDS, MIN_BPM, MAX_BPM, MAX_ATTACKS, MAX_EVENTS, TAIL, roomSeconds, roomProfile, CHORDS, BASS_FAMILIES, ALIGNMENT_WINDOW, ALIGNMENT_RELEASE, ALIGNMENT_COOLDOWN, ENVELOPE_CONTRAST_WINDOW, clock, random, bellEnvelope,
    exportFrameLength, bellGainPoints, gainAt, bellEnergy, estimatedLevel, pivotProbability, MAX_FOREGROUND, MIN_RESTRIKE, FOREGROUND_ON, FOREGROUND_OFF, HARMONIC_LEVEL, melodicTarget, prominent, chordDissonanceAllowed, voiceLeadingWeight, overlapWeight, Ensemble, BlockEnsemble, LeadOrganEnsemble, ScaleLeadOrganEnsemble, RememberingEnsemble, RichPhraseEnsemble, LuminousEnsemble, SteadyKitEnsemble, SeedTempoKitEnsemble, TR808KitEnsemble, ResponsiveKitEnsemble, GrooveKitEnsemble, DynamicKitEnsemble, StraightKitEnsemble, FasterKitEnsemble, DrummerEnsemble, StructuredEnsemble, HarmonicEnsemble, DubEnsemble, MovingDubEnsemble, ReferenceEnsemble, WarmStudyEnsemble, ForegroundStudyEnsemble, MutedKickStudyEnsemble, ClimateStudyEnsemble, WarmArcStudyEnsemble, ReferenceVoicingStudyEnsemble, GentleBellStudyEnsemble, NoRideStudyEnsemble, QuietHatStudyEnsemble, BloomStudyEnsemble, PickupStudyEnsemble, HatVariationStudyEnsemble, gentleBellFM, CLIMATE_ROUTES, motionParameters, motionLevel, motionWetCutoff, motionHatCutoff, DUB, dubTone, dubClash, dubVoicings, openBellTimbre, openBellGesture, kitHarmonicColor, STEADY_KIT_BPM, LUMINOUS_PIVOTS, PHRASE_BPM, PHRASE_BAR, GranularLeadOrganEnsemble, granularPlan, GRANULAR_DURATION, GRANULAR_BREAK, BLOCK_CHORDS, blockVoicings, blockEnvelope, blockFM, validateScore };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OpenModular = api;
})(globalThis);
