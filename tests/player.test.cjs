// Dependency-free lifecycle tests with a controllable audio clock and async recorder.
// These exercise scheduling/state, not browser DSP or device audio routing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function harness(source = fs.readFileSync(path.join(__dirname, '../player.js'), 'utf8')) {
  let wall = 0, nextTimer = 0;
  const timers = new Map(), contexts = [], recordings = [], downloads = [], blobs = [], workers = [];
  const elements = new Map();
  const listeners = [];
  const eventTarget = () => ({
    addEventListener(type, handler) { listeners.push({ target: this, type, handler }); },
    removeEventListener(type, handler) {
      const i = listeners.findIndex(l => l.target === this && l.type === type && l.handler === handler);
      if (i >= 0) listeners.splice(i, 1);
    },
    dispatch(type, event = {}) {
      for (const l of [...listeners]) if (l.target === this && l.type === type)
        l.handler({ type, target: this, ...event });
    }
  });
  const param = () => ({ value: 0, events: [], setValueAtTime(v, t) { this.events.push(["set", v, t]); }, linearRampToValueAtTime(v, t) { this.events.push(["ramp", v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push(["exp", v, t]); },
    setTargetAtTime(v, t, c) { this.events.push(["target", v, t, c]); },
    cancelScheduledValues(t) { this.events.push(["cancel", t]); } });
  class Context {
    constructor() {
      this.currentTime = 0; this.sampleRate = 44100; this.state = 'running';
      this.nodes = []; this.destination = {}; contexts.push(this);
    }
    node(kind) {
      const n = { kind, gain: param(), frequency: param(), detune: param(), Q: param(),
        delayTime: param(), connections: [], disconnected: false,
        connect(to) { this.connections.push(to); }, disconnect() { this.disconnected = true; },
        start(t) { this.startTime = t; }, stop(t) { this.stopTime = t; } };
      this.nodes.push(n); return n;
    }
    createGain() { return this.node('gain'); }
    createStereoPanner() { const n = this.node('panner'); n.pan = param(); return n; }
    createOscillator() { return this.node('oscillator'); }
    createBufferSource() { return this.node('bufferSource'); }
    createBiquadFilter() { return this.node('filter'); }
    createConvolver() { return this.node('convolver'); }
    createDelay() { return this.node('delay'); }
    createWaveShaper() { return this.node('waveshaper'); }
    createDynamicsCompressor() {
      const n=this.node('compressor');for(const key of ['threshold','knee','ratio','attack','release'])n[key]=param();return n;
    }
    createMediaStreamDestination() {
      const n = this.node('stream');
      const track = { stopped: false, stop() { this.stopped = true; } };
      n.stream = { getTracks: () => [track] }; return n;
    }
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, duration: length / rate, sampleRate: rate,
        getChannelData: ch => data[ch] };
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; return Promise.resolve(); }
  }
  class OfflineContext extends Context {
    constructor(channels, length, sampleRate) {
      super(); this.length = length; this.sampleRate = sampleRate;
    }
    startRendering() {
      return new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject; });
    }
    suspend(time) {
      this.suspensions ||= [];
      return new Promise((resolve, reject) => this.suspensions.push({ time, resolve, reject }));
    }
  }
  class Recorder {
    static isTypeSupported() { return true; }
    constructor(stream, options) {
      this.stream = stream; this.mimeType = options?.mimeType || 'audio/mp4';
      this.state = 'inactive'; recordings.push(this);
    }
    start() { if (this.failStart || Recorder.failStart) throw Error('start'); this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
    finish(text) { this.ondataavailable({ data: new Blob([text], { type: this.mimeType }) }); this.onstop(); }
  }
  class Worker {
    constructor(url) {
      assert.equal(url, 'wav-worker.js?v=1.0');
      this.messages = []; this.terminated = false; workers.push(this);
      const self = {
        postMessage: data => queueMicrotask(() => {
          if (!this.terminated) this.onmessage({ data });
        }),
        close() {}
      };
      vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../wav-worker.js'), 'utf8'),
        { self, Blob, Float32Array, ArrayBuffer, DataView });
      this.workerScope = self;
    }
    postMessage(data, transfer = []) {
      this.messages.push({ type: data.type, offset: data.offset, frames: data.channels?.[0]?.length });
      const copy = structuredClone(data, { transfer });
      queueMicrotask(() => { if (!this.terminated) this.workerScope.onmessage({ data: copy }); });
    }
    terminate() { this.terminated = true; }
  }
  function element(id) {
    if (!elements.has(id)) elements.set(id, { value: id === 'tone' ? '110' : 'infinite',
      classList: {
        values: new Set(),
        toggle(name, on) { if (on) this.values.add(name); else this.values.delete(name); },
        contains(name) { return this.values.has(name); }
      }, style: { setProperty(name, value) { this[name] = value; } },
      attributes: {}, setAttribute(name, value) { this.attributes[name] = value; },
      capturedPointers: new Set(),
      setPointerCapture(id) { this.capturedPointers.add(id); },
      hasPointerCapture(id) { return this.capturedPointers.has(id); },
      releasePointerCapture(id) { this.capturedPointers.delete(id); this.dispatch('lostpointercapture', { pointerId: id }); },
      focus() { sandbox.document.activeElement = this; }, select() { this.selected = true; }, ...eventTarget(),
      play: () => Promise.resolve(), pause() {}, remove() {}, click() { downloads.push(this.download); } });
    return elements.get(id);
  }
  const addTimer = (fn, ms, repeat) => {
    const id = ++nextTimer; timers.set(id, { fn, due: wall + ms / 1000, repeat: repeat ? ms / 1000 : 0 }); return id;
  };
  const sandbox = { console, Blob, Float32Array, Uint32Array, ArrayBuffer, DataView,
    navigator: { userAgent: 'desktop', maxTouchPoints: 0 },
    crypto: { getRandomValues(a) { a[0] = 12345; return a; } },
    AudioContext: Context, OfflineAudioContext: OfflineContext, MediaRecorder: Recorder, Worker,
    localStorage: { getItem() { return null; }, setItem() {} },
    URL: class extends URL {
      static createObjectURL(blob) { blobs.push(blob); return 'blob:test'; }
      static revokeObjectURL() {}
    }, URLSearchParams,
    location: new URL('https://stereo-images.github.io/open/player.html'),
    document: { readyState: "loading", getElementById: element, createElement: () => element(Symbol()),
      ...eventTarget(), body: { appendChild() {}, removeChild() {} }, hidden: false },
    ...eventTarget(),
    setTimeout: (fn, ms) => addTimer(fn, ms, false), clearTimeout: id => timers.delete(id),
    setInterval: (fn, ms) => addTimer(fn, ms, true), clearInterval: id => timers.delete(id) };
  sandbox.window = sandbox;
  // Test-only access inside the IIFE, without exposing internals in production.
  const expose = `globalThis.api = { startFromUI, stopAllManual, toggleRecording,
    renderWavExport, bufferToWave, beginNaturalEnd, scheduleNote, handleVisibilityChange,
    // Lazy wrappers also allow loading the original source, which predates planning.
    planDrone: (...args) => planDrone(...args), renderGroup: (...args) => renderGroup(...args),
    createPerformance: (...args) => createPerformance(...args),
    qualifiedEnding: (...args) => qualifiedEnding(...args),
    initializeModularAudio: () => initializeModularAudio(),
    replayFromUI: () => replayFromUI(), copyReplayLink: () => copyReplayLink(),
    replayLastPerformance: () => replayLastPerformance(),
    replayLink: (...args) => replayLink(...args), parseReplayInput: (...args) => parseReplayInput(...args),
    state: () => ({ audioContext, bus, isPlaying, isEndingNaturally, isRecording,
      nodes: activeNodes.size, snapshot: sessionSnapshot }),
    setup: () => { ensureAudioContext(); buildMixBus(); },
    suspend: () => { audioContext.state = 'suspended'; },
    resumeWith: (fn) => { audioContext.resume = fn; }
  };`;
  vm.runInNewContext(source.replace(/\}\)\(\);\s*\/\/ --- END OF SCRIPT ---/, expose + '\n})();'), sandbox);
  function advance(seconds, audio = true) {
    const target = wall + seconds;
    while (wall < target - 1e-9) {
      const step = Math.min(0.05, target - wall); wall += step;
      if (audio) for (const ctx of contexts) if (ctx.state === 'running') ctx.currentTime += step;
      for (const [id, timer] of [...timers]) {
        if (timer.due <= wall + 1e-9 && timers.has(id)) {
          if (timer.repeat) timer.due = wall + timer.repeat; else timers.delete(id);
          timer.fn();
        }
      }
    }
  }
  return { api: sandbox.api, sandbox, advance, contexts, recordings, downloads, blobs, elements, Recorder, workers, listeners, timers };
}

function dialHarness(savedTone = '155') {
  const h = harness();
  h.sandbox.localStorage.getItem = () => JSON.stringify({ tone: savedTone, songDuration: 'short' });
  h.saved = [];
  h.sandbox.localStorage.setItem = (key, value) => h.saved.push({ key, ...JSON.parse(value) });
  h.sandbox.document.dispatch('DOMContentLoaded');
  h.tone = h.elements.get('tone');
  h.pointer = (type, props = {}) => {
    let prevented = false;
    h.tone.dispatch(type, { pointerId: 1, isPrimary: true, button: 0, clientY: 300,
      preventDefault() { prevented = true; }, ...props });
    return prevented;
  };
  return h;
}

function modularAudioHarness() {
  const h = harness();
  h.sandbox.document.body.dataset = { modular: 'true' };
  h.sandbox.OpenModular = { ...require('../modular-core.js'), clock: () => 0 };
  h.api.initializeModularAudio();
  return h;
}

for(const version of [39,40])test(`format-${version} FM transients, wet motion and grooming agree in live/export`,async()=>{
 const score=require('./fixtures/dub-score.cjs')(version),live=modularAudioHarness(),offline=modularAudioHarness();
 await live.sandbox.OpenModularAudio.start(42,version);
 for(const e of score.events){live.contexts[0].currentTime=e.time;live.sandbox.OpenModular.clock=()=>e.time;
  assert.ok(live.sandbox.OpenModularAudio.schedule({...e,at:2.5+e.time}));}
 const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
 if(version===40){assert.equal(ctx.suspensions[0].time,5);ctx.currentTime=5;ctx.suspensions[0].resolve();await new Promise(resolve=>setImmediate(resolve));}
 assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
 if(version===40){
  const wet=ctx.nodes.filter(n=>n.kind==='convolver').flatMap(n=>n.connections).filter(n=>n.kind==='filter'&&n.frequency.events.length);
  assert.equal(wet.length,8);
  for(const n of wet){assert.equal(n.Q.value,-3.1);assert.ok(n.frequency.events.filter(e=>e[0]==='ramp').length>20);
   assert.ok(n.frequency.events.filter(e=>e[0]==='set'||e[0]==='ramp').every(e=>e[1]>=1600&&e[1]<=4500));}
  const liveWet=live.contexts[0].nodes.filter(n=>n.kind==='convolver').flatMap(n=>n.connections).filter(n=>n.kind==='filter'&&n.frequency.events.length);
  const normalize=(nodes,offset)=>nodes.map(n=>n.frequency.events.map(e=>e.map((v,i)=>typeof v==='number'?Math.round((v-((e[0]==='cancel'?i===1:i===2)?offset:0))*1e8)/1e8:v)));
  assert.deepEqual(normalize(liveWet,2.5),normalize(wet,0));
  const hats=ctx.nodes.filter(n=>n.kind==='filter'&&n.type==='bandpass'&&n.frequency.value>9000);
  assert.equal(hats.length,2);assert.notEqual(hats[0].frequency.value,hats[1].frequency.value);
  const bells=ctx.nodes.filter(n=>n.kind==='filter'&&n.type==='lowpass'&&n.Q.value===0&&n.frequency.value<5000&&!n.frequency.events.length);
  assert.equal(bells.length,9,'bells and bass retain the previous fixed filters');
 }
 const transients=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.type==='sine'&&n.frequency.value>10&&n.stopTime-n.startTime<=.180001);
 assert.equal(transients.length,7);
 assert.ok(transients.every(n=>n.stopTime-n.startTime>=.09&&n.stopTime-n.startTime<=.180001));
 const roomBanks=ctx.nodes.filter(n=>n.kind==='convolver');assert.equal(roomBanks.length,9,'one shared-IR bank per generation, reused on restrike');
 assert.ok(roomBanks.every(n=>n.buffer===roomBanks[0].buffer));
 const damped=ctx.nodes.filter(n=>n.kind==='filter'&&n.frequency.events.some(e=>e[0]==='exp'&&e[1]===280));
 assert.equal(damped.length,3);
 for(const filter of damped){const end=filter.frequency.events.at(-1)[2];
  const gain=filter.connections[0];assert.ok(gain.gain.events.some(e=>e[0]==='ramp'&&e[1]===0&&e[2]===end));}
 const hats=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.type==='square'&&n.startTime===.75);
 assert.equal(hats.length,6);assert.ok(hats.every(n=>Math.abs(n.stopTime-.862)<1e-8));
 assert.ok(ctx.nodes.some(n=>n.kind==='bufferSource'&&n.startTime===.75&&Math.abs(n.stopTime-.862)<1e-8));
 assert.equal(ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1).length,1,'kick is one filtered sine');
 const returns=ctx.nodes.filter(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='set'&&e[1]===.24));
 assert.ok(returns.every(n=>n.gain.events.some(e=>e[0]==='ramp'&&e[1]===0&&Math.abs(e[2]-1.205)<1e-8)));
 for(const boundary of ctx.suspensions.slice(version===40?1:0)){ctx.currentTime=boundary.time;boundary.resolve();await new Promise(resolve=>setImmediate(resolve));}
 assert.ok(ctx.nodes.some(n=>n.kind==='convolver'&&n.disconnected&&n.buffer===null));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 live.sandbox.OpenModularAudio.stop();live.advance(.2);assert.equal(live.api.state().nodes,0);
});

function envelopeScore(envelope) {
  return { format: 'open-modular', version: 5, seed: 42, tone: 121,
    events: [{ time: 0, seed: 81, performer: 'a', notes: [
      { kind: 'bell', freq: 121, duration: 9, volume: 0.25, tension: 0.12, instability: 0.12,
        production: { brightness: 0.5, panStart: -0.2, panEnd: 0.2 }, envelope },
      { kind: 'bass', freq: 100, duration: 28, volume: 0.09, tension: 0, instability: 0,
        production: { brightness: 0.2, panStart: 0, panEnd: 0 } }
    ] }] };
}

test('format-38 original-Open bell variation uses identical live, replay and export automation', async () => {
  const core = require('../modular-core');
  for (const seed of [2, 3, 5, 17]) {
    const gesture = core.openBellGesture(seed, 7, { style: ['swell', 'warm', 'rounded', 'metal'][seed % 4] });
    const score = { format: 'open-modular', version: 38, seed: 42, tone: 121, events: [
      { time: 0, seed, performer: 'a', notes: [{ kind: 'bell', freq: 242, duration: 7,
        volume: .055 * gesture.level, tension: .12, instability: .04,
        production: { panStart: -.2, panEnd: -.2 + gesture.drift, brightness: .5,
          bellProfile: 0, bellSectionSeed: seed, strikeColor: gesture.color, roomSend: .5 },
        envelope: gesture.envelope, fmEnvelope: gesture.fmEnvelope }] }
    ] };
    const live = modularAudioHarness(), replay = modularAudioHarness();
    await live.sandbox.OpenModularAudio.start(42, 38);
    assert.ok(live.sandbox.OpenModularAudio.schedule({ ...score.events[0], at: 2.5 }));
    await replay.sandbox.OpenModularAudio.replay(JSON.parse(JSON.stringify(score)));
    const pending = replay.sandbox.OpenModularAudio.export(score), offline = replay.contexts[1];
    assert.deepEqual(voiceControls(live.contexts[0], 2.5), voiceControls(offline));
    assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), voiceControls(offline));
    const planned = core.openBellTimbre(seed, score.events[0].notes[0]);
    const oscillators = offline.nodes.filter(n => n.kind === 'oscillator' && n.startTime === 0);
    for (const voice of planned.voices) assert.ok(oscillators.some(n => n.frequency.value === voice.frequency));
    offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
    await pending; live.sandbox.OpenModularAudio.stop(); replay.sandbox.OpenModularAudio.stop();
  }
});

test('modular playback has one audible output and keeps an independent recording stream', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42);
  const ctx = h.contexts[0], bus = h.api.state().bus;
  assert.equal(bus.masterGain.connections.filter(n => n === ctx.destination).length, 1);
  assert.equal(bus.masterGain.connections.filter(n => n === bus.streamDest).length, 1);
  assert.equal([...h.elements.values()].filter(e => e.id === 'open-airplay-bridge').length, 0);
  h.api.toggleRecording();
  assert.equal(h.recordings.length, 1);
  assert.equal(h.recordings[0].stream, bus.streamDest.stream);
  audio.stop(); h.advance(0.2);
  h.recordings[0].finish('recorded modular audio');
  assert.ok(bus.streamDest.stream.getTracks().every(t => t.stopped));
});

test('all envelope shapes share live/replay/export automation, preserve FM and bass, and retain the room tail', async () => {
  for (const envelope of [
    { shape: 'original', attack: 0.01, decay: 8.99 },
    { shape: 'swell-short', attack: 0.25, decay: 0.05 },
    { shape: 'swell-short', attack: 1, decay: 1 },
    { shape: 'swell-long', attack: 0.25, decay: 8.75 },
    { shape: 'swell-long', attack: 1, decay: 8 }
  ]) {
    const score = envelopeScore(envelope);
    const live = modularAudioHarness();
    await live.sandbox.OpenModularAudio.start(42, score.version);
    assert.ok(live.sandbox.OpenModularAudio.schedule({ ...score.events[0], at: 2.5 }));
    const replay = modularAudioHarness();
    await replay.sandbox.OpenModularAudio.replay(JSON.parse(JSON.stringify(score)));
    const pending = replay.sandbox.OpenModularAudio.export(score);
    const offline = replay.contexts[1];
    const controls = voiceControls(offline);
    assert.deepEqual(voiceControls(live.contexts[0], 2.5), controls);
    assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), controls);
    assert.ok(offline.length / offline.sampleRate >= 28 + 10.465, 'room tail follows the last sounding source');

    const amplitudes = offline.nodes.filter(n => n.kind === 'gain' && n.gain.events[0]?.[1] === 0.0001);
    // The final gain belongs to the bass and must retain its 2-second attack.
    assert.equal(amplitudes.at(-1).gain.events[1][2], 2);
    assert.equal(amplitudes.at(-1).gain.events.at(-1)[2], 28);
    for (const amp of amplitudes.slice(0, -1)) {
      const events = amp.gain.events;
      assert.equal(events[1][2], envelope.attack);
      assert.ok(events.every((e, i) => Number.isFinite(e[1]) && (e[0] !== 'exp' || e[1] > 0) &&
        (!i || e[2] > events[i - 1][2])), 'automation times must be strictly ordered');
      const carrier = offline.nodes.find(n => n.kind === 'oscillator' && n.connections.includes(amp));
      assert.equal(carrier.stopTime, events.at(-1)[2], 'carrier survives through the complete fade');
      if (envelope.shape === 'swell-long') {
        const peak = events[1][1];
        const anchor = events[2];
        assert.equal(anchor[2], 4.5);
        assert.ok(Math.abs(anchor[1] - peak * Math.pow(0.0001 / peak, 4.49 / 8.99)) < 1e-12);
        // The changed tail never exceeds the old envelope after its quiet boundary.
        for (let at = 4.5; at < 8.995; at += 0.05) {
          const varied = anchor[1] * Math.pow(0.0001 / anchor[1], (at - 4.5) / (8.995 - 4.5));
          const original = peak * Math.pow(0.0001 / peak, (at - 0.01) / 8.99);
          assert.ok(varied <= original + 1e-12);
        }
      }
      if (envelope.shape !== 'original') assert.equal(events.at(-1)[1], 0);
    }
    const old = structuredClone(score); old.version = 4;
    const legacy = modularAudioHarness();
    const oldExport = legacy.sandbox.OpenModularAudio.export(old);
    const oldControls = voiceControls(legacy.contexts[0]);
    // FM parameters, filters and stereo trajectories remain unchanged. Only
    // bell amplitude controls and shortened bell stop times may differ.
    const withoutBellAmplitude = items => items.map(item => {
      const copy = structuredClone(item);
      if (copy.stop !== 28) copy.stop = 'bell';
      for (const output of copy.output) {
        const events = output.params.gain?.[1];
        if (events?.[0]?.[1] === 0.0001 && events[1][2] !== 2) output.params.gain[1] = 'bell envelope';
      }
      return copy;
    });
    assert.deepEqual(withoutBellAmplitude(controls), withoutBellAmplitude(oldControls));
    if (envelope.shape === 'original') assert.deepEqual(controls, oldControls);
    legacy.contexts[0].resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
    offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
    await Promise.all([pending, oldExport]);
    const repeat = replay.sandbox.OpenModularAudio.export(score);
    assert.deepEqual(voiceControls(replay.contexts[2]), controls);
    replay.contexts[2].resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
    await repeat;
    replay.advance(40); live.advance(40);
    assert.equal(replay.api.state().nodes, 0);
    live.sandbox.OpenModularAudio.stop(); live.advance(0.2);
    assert.equal(live.api.state().nodes, 0);
  }
});

test('five-second linear swells and bass-only blooms share live/replay/export controls without cutting tails', async () => {
  for (const [kind, envelope, duration] of [
    ['bell', { shape: 'swell-short', attack: 5, decay: 0.05, curve: 'continuous' }, 9],
    ['bell', { shape: 'swell-long', attack: 5, decay: 4, curve: 'continuous' }, 9],
    ['bass', { shape: 'bass-swell', attack: 4, decay: 24 }, 28]
  ]) {
    const score = { format: 'open-modular', version: 6, tone: 121, seed: 42,
      events: [{ time: 0, performer: 'a', seed: 81, notes: [{ kind, freq: kind === 'bell' ? 200 : 80.75,
        duration, volume: 0.2, tension: 0, instability: 0,
        production: { panStart: 0, panEnd: 0, brightness: 0.2 }, envelope }] }] };
    const live = modularAudioHarness();
    await live.sandbox.OpenModularAudio.start(42, score.version);
    assert.ok(live.sandbox.OpenModularAudio.schedule({ ...score.events[0], at: 2.5 }));
    const replay = modularAudioHarness();
    await replay.sandbox.OpenModularAudio.replay(score);
    const pending = replay.sandbox.OpenModularAudio.export(score);
    const offline = replay.contexts[1], controls = voiceControls(offline);
    assert.deepEqual(voiceControls(live.contexts[0], 2.5), controls);
    assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), controls);
    const gains = offline.nodes.filter(n => n.kind === 'gain' && n.gain.events[0]?.[1] === 0.0001);
    for (const gain of gains) {
      const events = gain.gain.events;
      assert.equal(events[1][0], 'ramp');
      assert.equal(events[1][2], envelope.attack);
      assert.equal(events.at(-1)[1], 0);
      assert.equal(events.at(-1)[2], kind === 'bell' && envelope.shape === 'swell-short' ? 5.05 : duration);
      assert.ok(events.every((e, i) => Number.isFinite(e[1]) && (e[0] !== 'exp' || e[1] > 0) && (!i || e[2] > events[i-1][2])));
      const oscillator = offline.nodes.find(n => n.kind === 'oscillator' && n.connections.includes(gain));
      assert.equal(oscillator.stopTime, events.at(-1)[2]);
      if (envelope.shape === 'swell-long') assert.equal(events.length, 4, 'no halfway clamp compresses the new long decay');
    }
    assert.ok(offline.length / offline.sampleRate >= duration + 10.465);
    offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
    await pending;
    replay.advance(45); live.advance(45);
    assert.equal(replay.api.state().nodes, 0);
    live.sandbox.OpenModularAudio.stop(); live.advance(0.2);
    assert.equal(live.api.state().nodes, 0);
  }
});

test('long-tail scores share live, replay, and export rooms while older scores keep their room', async () => {
  for (const version of [7, 8]) {
    const duration = version === 8 ? 60 : 9, room = version === 8 ? 25 : 10;
    const score = { format: 'open-modular', version, seed: 42, tone: 121,
      events: [{ time: 0, performer: 'a', seed: 81, notes: [{
        kind: 'bell', freq: 200, duration, volume: 0.25, tension: 0, instability: 0,
        production: { brightness: 0.5, panStart: 0, panEnd: 0 },
        envelope: { shape: 'swell-long', attack: 5, decay: duration - 5, curve: 'continuous' }
      }] }] };
    const live = modularAudioHarness(), replay = modularAudioHarness();
    await live.sandbox.OpenModularAudio.start(42, version);
    assert.ok(live.sandbox.OpenModularAudio.schedule({ ...score.events[0], at: 2.5 }));
    await replay.sandbox.OpenModularAudio.replay(score);
    const pending = replay.sandbox.OpenModularAudio.export(score), offline = replay.contexts[1];
    assert.deepEqual(voiceControls(live.contexts[0], 2.5), voiceControls(offline));
    assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), voiceControls(offline));
    const impulse = offline.nodes.find(n => n.kind === 'convolver').buffer;
    assert.equal(impulse.duration, room);
    assert.equal(live.api.state().bus.reverbNode.buffer.duration, room);
    for (let ch = 0; ch < 2; ch++) {
      assert.deepEqual(impulse.getChannelData(ch), live.api.state().bus.reverbNode.buffer.getChannelData(ch));
      assert.deepEqual(impulse.getChannelData(ch), replay.api.state().bus.reverbNode.buffer.getChannelData(ch));
    }
    assert.ok(offline.length / offline.sampleRate >= duration + room + 0.465);
    offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
    await pending;
    replay.advance(duration + room - 1);
    assert.ok(replay.api.state().bus, 'room survives after the dry bell finishes');
    replay.advance(2);
    assert.equal(replay.api.state().bus, null, 'cleanup follows the complete long room');
    live.sandbox.OpenModularAudio.stop(); live.advance(0.2);
  }
});

test('switching between legacy and long rooms cannot reuse the wrong cached impulse', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42);
  const long = h.api.state().bus.reverbNode.buffer;
  assert.equal(long.duration, 25);
  await audio.start(42);
  assert.equal(h.api.state().bus.reverbNode.buffer, long);
  await audio.start(42, 7);
  const old = h.api.state().bus.reverbNode.buffer;
  assert.equal(old.duration, 10);
  assert.notEqual(old, long);
  await audio.start(42);
  assert.equal(h.api.state().bus.reverbNode.buffer.duration, 25);
  assert.deepEqual(h.api.state().bus.reverbNode.buffer.getChannelData(0), long.getChannelData(0));
  audio.stop(); h.advance(0.2);
});

test('spectral rooms darken their late tail and never reuse the classic 25-second impulse', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42, 8);
  const classic = h.api.state().bus.reverbNode.buffer;
  await audio.start(42, 9);
  const spectral = h.api.state().bus.reverbNode.buffer;
  assert.equal(spectral.duration, 25);
  assert.notEqual(spectral, classic);
  const differenceRatio = (buffer, from, to) => {
    const x = buffer.getChannelData(0), start = Math.floor(from * buffer.sampleRate), end = Math.floor(to * buffer.sampleRate);
    let difference = 0, energy = 0;
    for (let i = start; i < end; i++) { difference += (x[i] - x[i - 1]) ** 2; energy += x[i] ** 2; }
    assert.ok(energy > 0);
    return difference / energy;
  };
  const early = differenceRatio(spectral, 0.1, 1), late = differenceRatio(spectral, 19, 20);
  assert.ok(late < early * 0.25, 'the high-frequency proxy drops in the late, low-band tail');
  assert.ok(late < differenceRatio(classic, 19, 20) * 0.1);
  const nodes = h.contexts[0].nodes;
  const bands = nodes.filter(n => !n.disconnected && n.kind === 'filter' && n.type === 'bandpass');
  assert.deepEqual(bands.map(n => n.frequency.value), [220, 640, 1500]);
  assert.ok(bands.every(n => n.Q.value === 1.2));
  const blend = bands[0].connections[0];
  assert.equal(blend.gain.value, 0.1);
  assert.ok(!blend.connections.includes(h.api.state().bus.masterGain), 'spectral movement only feeds reverb');
  await audio.start(42, 8);
  assert.deepEqual(h.api.state().bus.reverbNode.buffer.getChannelData(0), classic.getChannelData(0));
  await audio.start(42, 9);
  assert.deepEqual(h.api.state().bus.reverbNode.buffer.getChannelData(0), spectral.getChannelData(0));
  audio.stop(); h.advance(0.2);
});

test('organ registration, phasing, envelopes, and E1 bass share live/replay/export controls and release all nodes', async () => {
  const event = structuredClone(require('./fixtures/modular-v10.json').events.find(e => e.notes.length > 1));
  event.notes[0].freq = 41.2;
  const score = { format: 'open-modular', version: 10, seed: 42, tone: 110, events: [{ ...event, time: 0 }] };
  const live = modularAudioHarness(), replay = modularAudioHarness();
  await live.sandbox.OpenModularAudio.start(42, 10);
  live.sandbox.OpenModularAudio.schedule({ ...event, at: 2.5 });
  await replay.sandbox.OpenModularAudio.replay(score);
  const pending = replay.sandbox.OpenModularAudio.export(score), offline = replay.contexts[1];
  assert.deepEqual(voiceControls(live.contexts[0], 2.5), voiceControls(offline));
  assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), voiceControls(offline));
  const phaseControls = (ctx, origin = 0) => ctx.nodes.filter(n => n.kind === 'oscillator' &&
    n.connections.some(g => g.gain.value === 220)).map(n => ({ rate: n.frequency.value,
      start: Math.round((n.startTime - origin) * 1e8), stop: Math.round((n.stopTime - origin) * 1e8),
      depths: n.connections.map(g => g.gain.value) }));
  const phases = phaseControls(offline);
  assert.equal(phases.length, event.notes.length - 1);
  assert.ok(phases.every(p => p.rate >= 0.008 && p.rate <= 0.014));
  assert.deepEqual(phaseControls(live.contexts[0], 2.5), phases);
  assert.deepEqual(phaseControls(replay.contexts[0], replay.api.state().bus.origin), phases);
  const allpass = offline.nodes.filter(n => n.kind === 'filter' && n.type === 'allpass');
  assert.equal(allpass.length, phases.length * 4);
  assert.ok(offline.nodes.some(n => n.kind === 'oscillator' && n.frequency.value === 41.2), 'bass fundamental is not clamped');
  const duration = event.notes[1].duration;
  const pads = offline.nodes.filter(n => n.kind === 'gain' && n.gain.events[0]?.[1] === 0 &&
    n.gain.events.some(e => e[0] === 'exp'));
  assert.equal(pads.length, phases.length);
  for (const pad of pads) {
    const events = pad.gain.events;
    assert.ok(events.every((e, i) => Number.isFinite(e[1]) && (e[0] !== 'exp' || e[1] > 0) &&
      (!i || e[2] > events[i - 1][2])));
    assert.equal(events.at(-1)[1], 0);
    assert.equal(events.at(-1)[2], duration);
    assert.ok(events[1][1] <= 0.0125);
  }
  const partials = offline.nodes.filter(n => n.kind === 'oscillator' &&
    n.connections.some(gain => gain.connections?.some(amp => pads.includes(amp))));
  assert.equal(partials.length, phases.length * 6);
  assert.ok(partials.every(n => n.stopTime === duration));
  assert.ok(offline.length / offline.sampleRate >= duration + 25.465);
  const impulse = offline.nodes.find(n => n.kind === 'convolver').buffer;
  assert.deepEqual(impulse.getChannelData(0), live.api.state().bus.reverbNode.buffer.getChannelData(0));
  offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  await pending;
  assert.ok(allpass.every(n => n.disconnected));
  replay.advance(duration + 26);
  assert.equal(replay.api.state().nodes, 0);
  live.sandbox.OpenModularAudio.stop(); live.advance(0.2);
  assert.equal(live.api.state().nodes, 0);
});

test('organ flange, 40% filter motion, and wet-only air match live/replay/export and finish cleanly', async () => {
  const saved = require('./fixtures/modular-v10.json');
  const event = { ...structuredClone(saved.events.find(e => e.notes.length > 1)), time: 0 };
  const score = { ...saved, version: 11, events: [event] };
  const live = modularAudioHarness(), replay = modularAudioHarness();
  await live.sandbox.OpenModularAudio.start(score.seed, score.version);
  assert.ok(live.sandbox.OpenModularAudio.schedule({ ...event, at: 2.5 }));
  await replay.sandbox.OpenModularAudio.replay(score);
  const pending = replay.sandbox.OpenModularAudio.export(score), offline = replay.contexts[1];
  assert.deepEqual(voiceControls(live.contexts[0], 2.5), voiceControls(offline));
  assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), voiceControls(offline));
  const hash = x => require('node:crypto').createHash('sha256').update(x).digest('hex');
  const controls = (ctx, origin = 0) => ({
    lfos: ctx.nodes.filter(n => n.kind === 'oscillator' && n.connections.some(g =>
      [0.003, 1500].includes(Math.abs(g.gain.value)))).map(n => ({ rate: n.frequency.value,
      depth: n.connections[0].gain.value, fanout: n.connections[0].connections.length,
      start: Math.round((n.startTime - origin) * 1e8), stop: Math.round((n.stopTime - origin) * 1e8) })),
    noise: ctx.nodes.filter(n => n.kind === 'bufferSource').map(n => ({ loop: n.loop,
      rate: n.buffer.sampleRate, samples: hash(Buffer.from(n.buffer.getChannelData(0).buffer)),
      start: Math.round((n.startTime - origin) * 1e8), stop: Math.round((n.stopTime - origin) * 1e8) }))
  });
  const expected = controls(offline), count = event.notes.length - 1;
  assert.deepEqual(controls(live.contexts[0], 2.5), expected);
  assert.deepEqual(controls(replay.contexts[0], replay.api.state().bus.origin), expected);
  assert.equal(expected.noise.length, count);
  assert.equal(new Set(expected.noise.map(n => n.samples)).size, count, 'independent seeded breath for each organ tone');
  assert.ok(expected.noise.every(n => n.loop && n.rate === 44100));
  for (const lfo of expected.lfos) {
    assert.equal(lfo.fanout, 2, 'tonal and wet-only breath paths share the movement');
    const period = 1 / lfo.rate;
    assert.ok(Math.abs(lfo.depth) === 0.003 ? period >= 180 && period <= 300 : period >= 100 && period <= 180);
  }
  const delays = offline.nodes.filter(n => n.kind === 'delay' && n.delayTime.value === 0.005);
  assert.equal(delays.length, count * 2);
  assert.ok(delays.every(n => n.connections[0].gain.value === 0.25));
  const sweeps = offline.nodes.filter(n => n.kind === 'filter' && n.frequency.value === 900);
  assert.equal(sweeps.length, count * 2);
  assert.ok(sweeps.every(n => n.type === 'lowpass' && n.Q.value === 0.55 && n.connections[0].gain.value === 0.4));
  const shelves = offline.nodes.filter(n => n.kind === 'filter' && n.type === 'highshelf');
  assert.equal(shelves.length, count);
  assert.ok(shelves.every(n => n.frequency.value === 1800 && n.gain.value === 6));
  const reachable = (node, target, seen = new Set()) => {
    if (node === target) return true;
    if (seen.has(node) || node.kind === 'convolver') return false;
    seen.add(node);
    return (node.connections || []).some(next => reachable(next, target, seen));
  };
  const sources = live.contexts[0].nodes.filter(n => n.kind === 'bufferSource');
  const bus = live.api.state().bus;
  for (const source of sources) {
    assert.ok(reachable(source, bus.reverbSend));
    assert.ok(!reachable(source, bus.masterGain), 'breath has no route to the listener that bypasses convolution');
    assert.equal(source.stopTime, 2.5 + event.notes[1].duration);
  }
  const duration = event.notes[1].duration;
  live.advance(2.5 + duration + 0.04);
  assert.ok(sources.every(n => !n.disconnected), 'preserve the short flange and filter settling tail');
  live.advance(0.4);
  assert.ok(sources.every(n => n.disconnected));
  offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  await pending;
  assert.ok(delays.every(n => n.disconnected));
  replay.advance(duration + 26);
  assert.equal(replay.api.state().nodes, 0);
  live.sandbox.OpenModularAudio.stop(); live.advance(0.2);
  assert.equal(live.api.state().nodes, 0);
});

test('failed organ air allocation disconnects its complete partial graph', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42);
  const ctx = h.contexts[0], count = ctx.nodes.length, active = h.api.state().nodes;
  const createBuffer = ctx.createBuffer;
  ctx.createBuffer = function(channels, ...args) {
    if (channels === 1) throw Error('test breath allocation');
    return createBuffer.call(this, channels, ...args);
  };
  const note = require('./fixtures/modular-v10.json').events.find(e => e.notes.length > 1).notes[1];
  assert.throws(() => audio.schedule({ at: 2, seed: 81, notes: [note] }), /test breath allocation/);
  assert.ok(ctx.nodes.slice(count).every(n => n.disconnected));
  assert.equal(h.api.state().nodes, active);
  audio.stop(); h.advance(0.2);
});

test('current bells restore intermediate FM depth, filtering, and pitch spread without changing older timbres', async () => {
  const score = { format: 'open-modular', version: 8, seed: 42, tone: 121,
    events: [{ time: 0, performer: 'a', seed: 81, notes: [{ kind: 'bell', freq: 200, duration: 30,
      volume: 0.25, tension: 0.12, instability: 0.12, production: { brightness: 0.5, panStart: 0, panEnd: 0 },
      envelope: { shape: 'original', attack: 0.01, decay: 29.99 } }] }] };
  const h = modularAudioHarness(), newer = modularAudioHarness(), latest = modularAudioHarness();
  const oldRender = h.sandbox.OpenModularAudio.export(score), old = h.contexts[0];
  const newRender = newer.sandbox.OpenModularAudio.export({ ...score, version: 9 }), current = newer.contexts[0];
  const latestRender = latest.sandbox.OpenModularAudio.export({ ...score, version: 10 }), restored = latest.contexts[0];
  const carriers = ctx => ctx.nodes.filter(n => n.kind === 'oscillator' && n.frequency.value > 190 && n.frequency.value < 210);
  assert.equal(carriers(old).length, carriers(current).length);
  assert.ok(carriers(current).every((n, i) => Math.abs(n.frequency.value - 200) <= Math.abs(carriers(old)[i].frequency.value - 200) * 0.351));
  const indices = ctx => ctx.nodes.filter(n => n.kind === 'gain' && n.gain.events[0]?.[1] > 1).map(n => n.gain.events[0][1]);
  assert.ok(indices(current).every((v, i) => v < indices(old)[i] * 0.5));
  assert.ok(indices(restored).every((v, i) => v > indices(current)[i] * 1.5 && v < indices(old)[i]));
  assert.ok(carriers(restored).every((n, i) => Math.abs(n.frequency.value - 200) > Math.abs(carriers(current)[i].frequency.value - 200) &&
    Math.abs(n.frequency.value - 200) < Math.abs(carriers(old)[i].frequency.value - 200)));
  const cutoff = ctx => ctx.nodes.find(n => n.kind === 'filter' && n.type === 'lowpass' && n.Q.value === 0.6).frequency.value;
  assert.ok(cutoff(current) < cutoff(restored) && cutoff(restored) < cutoff(old));
  old.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  current.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  restored.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  await Promise.all([oldRender, newRender, latestRender]);
});

test('historical format-10 bells retain inharmonic ratios with occasional rounded harmonic color', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42, 10);
  let harmonic = 0;
  for (let seed = 0; seed < 256; seed++) {
    const ctx = h.contexts[0], offset = ctx.nodes.length;
    assert.ok(audio.schedule({ at: 2, seed, notes: [{ kind: 'bell', freq: 200, duration: 30,
      volume: 0.25, tension: 0.12, instability: 0.12, production: { brightness: 0.5, panStart: 0, panEnd: 0 },
      envelope: { shape: 'original', attack: 0.01, decay: 29.99 } }] }));
    const modulators = ctx.nodes.slice(offset).filter(n => n.kind === 'oscillator' && n.frequency.value >= 300);
    assert.ok(modulators.length >= 2);
    if (modulators.every(n => Number.isInteger(n.frequency.value / 200))) harmonic++;
  }
  assert.ok(harmonic > 256 * 0.25 && harmonic < 256 * 0.45);
  audio.stop(); h.advance(0.2);
});

for (const version of [12, 13, 14, 15, 16]) test(`version-${version} pitches and high-pass routes agree in live, replay, and export`, async () => {
  const legacy = require('./fixtures/modular-v11.json');
  const event = structuredClone(legacy.events.find(e => e.notes.length > 1));
  event.time = 0;
  event.notes[0].freq = 41.2;
  const bell = structuredClone(legacy.events.find(e => e.notes[0].kind === 'bell'));
  bell.time = 1;
  bell.notes[0].freq = 110;
  const oldScore = { ...legacy, events: [event, bell] };
  const scale = version === 12 ? 0.5 : 1;
  const score = { ...oldScore, version, tone: oldScore.tone * scale,
    events: oldScore.events.map(e => ({ ...e, notes: e.notes.map(n => ({ ...n, freq: n.freq * scale })) })) };
  const old = modularAudioHarness(), live = modularAudioHarness(), replay = modularAudioHarness();
  const oldPending = old.sandbox.OpenModularAudio.export(oldScore), oldCtx = old.contexts[0];
  await live.sandbox.OpenModularAudio.start(score.seed, score.version);
  for (const e of score.events) assert.ok(live.sandbox.OpenModularAudio.schedule({ ...e, at: e.time + 2.5 }));
  await replay.sandbox.OpenModularAudio.replay(score);
  replay.advance(1.2); // Let the replay scheduler create the second event.
  const pending = replay.sandbox.OpenModularAudio.export(score), offline = replay.contexts[1];
  const oscillators = ctx => ctx.nodes.filter(n => n.kind === 'oscillator' && n.frequency.value >= 1);
  const before = oscillators(oldCtx), after = oscillators(offline);
  assert.equal(after.length, before.length);
  after.forEach((n, i) => {
    assert.equal(n.frequency.value, before[i].frequency.value * scale, 'every carrier, FM modulator, and organ harmonic uses the saved register');
    assert.equal(n.detune.value, before[i].detune.value);
    assert.deepEqual(n.detune.events, before[i].detune.events);
    assert.equal(n.startTime, before[i].startTime); assert.equal(n.stopTime, before[i].stopTime);
  });
  assert.ok(after.some(n => n.frequency.value === 41.2 * scale), 'the bass retains its saved fundamental');
  assert.ok(after.some(n => n.frequency.value > 108 * scale && n.frequency.value < 112 * scale), 'bell carriers use the correct octave');
  const controls = voiceControls(offline);
  assert.deepEqual(voiceControls(live.contexts[0], 2.5), controls);
  assert.deepEqual(voiceControls(replay.contexts[0], replay.api.state().bus.origin), controls);
  const highpasses = ctx => ctx.nodes.filter(n => n.kind === 'filter' && n.type === 'highpass' && n.frequency.value < 100);
  const expected = [12, 60, 40, ...score.events.flatMap(e => e.notes.map(n => Math.max(12, Math.min(55, n.freq * 0.3))))];
  for (const ctx of [live.contexts[0], replay.contexts[0], offline]) {
    assert.deepEqual(highpasses(ctx).map(n => n.frequency.value), expected);
    assert.ok(highpasses(ctx).every(n => n.Q.value === 20 * Math.log10(Math.SQRT1_2)));
  }
  assert.equal(highpasses(oldCtx).length, 0, 'legacy playback has no new filters');
  const bus = live.api.state().bus;
  const voiceFilters = new Set(highpasses(live.contexts[0]).slice(3));
  const reachable = (node, target, blocked = new Set(), seen = new Set()) => {
    if (blocked.has(node)) return false;
    if (node === target) return true;
    if (seen.has(node)) return false;
    seen.add(node);
    return (node.connections || []).some(next => reachable(next, target, blocked, seen));
  };
  for (const source of oscillators(live.contexts[0])) {
    // FM modulators terminate at an AudioParam, not at a signal input.
    if (!reachable(source, bus.masterGain)) continue;
    assert.ok(reachable(source, bus.reverbSend));
    assert.ok(!reachable(source, bus.masterGain, voiceFilters), 'no dry instrument bypass');
    assert.ok(!reachable(source, bus.reverbSend, voiceFilters), 'no wet instrument bypass');
  }
  assert.equal(bus.masterInput.frequency.value, 12);
  assert.deepEqual(bus.masterInput.connections, [bus.masterGain]);
  assert.ok(bus.masterGain.connections.includes(bus.streamDest), 'recording gets the same filtered final mix');
  assert.ok(bus.masterGain.connections.includes(live.contexts[0].destination), 'the final fade follows the filter for click-free Stop');
  assert.equal(bus.reverbSend.connections[0].frequency.value, 60);
  assert.equal(bus.reverbLP.connections[0].frequency.value, 40);
  const duration = Math.max(...score.events.flatMap(e => e.notes.map(n => e.time + n.duration)));
  assert.ok(offline.length / offline.sampleRate >= duration + 25.465);
  for (const ctx of [offline, oldCtx]) ctx.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  await Promise.all([pending, oldPending]);
  assert.ok(highpasses(offline).every(n => n.disconnected));
  replay.advance(duration + 26);
  assert.equal(replay.api.state().nodes, 0);
  assert.ok(highpasses(replay.contexts[0]).every(n => n.disconnected));
  live.sandbox.OpenModularAudio.stop(); live.advance(0.2);
  assert.equal(live.api.state().nodes, 0);
  assert.ok(highpasses(live.contexts[0]).every(n => n.disconnected));
});

for (const version of [8, 9, 10, 11, 12, 13]) test(`a frozen version-${version} performance retains every voice control and both room channels`, async () => {
  const hash = x => require('node:crypto').createHash('sha256').update(x).digest('hex');
  const expected = require(`./fixtures/modular-v${version}-audio.json`);
  const h = modularAudioHarness();
  const pending = h.sandbox.OpenModularAudio.export(require(`./fixtures/modular-v${version}.json`));
  const ctx = h.contexts[0], impulse = ctx.nodes.find(n => n.kind === 'convolver').buffer;
  assert.equal(hash(JSON.stringify(voiceControls(ctx))), expected.controls);
  if (expected.highpasses) assert.deepEqual(ctx.nodes.filter(n => n.kind === 'filter' && n.type === 'highpass')
    .map(n => [n.frequency.value, n.Q.value]), expected.highpasses);
  assert.deepEqual([0, 1].map(ch => hash(Buffer.from(impulse.getChannelData(ch).buffer))), expected.impulse);
  ctx.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  await pending;
});

test('modular audio maps each future event to its own clock and drops late events', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42);
  const event = { at: 2.5, seed: 81, notes: [{ kind: 'bell', freq: 121,
    duration: 25, volume: 0.4, tension: 0.12, instability: 0.12 }] };
  assert.equal(audio.schedule(event), true);
  const voices = h.contexts[0].nodes.filter(n => n.kind === 'oscillator' && n.frequency.value > 10);
  assert.ok(voices.length > 0);
  assert.ok(voices.every(n => n.startTime === 2.5));
  const count = h.contexts[0].nodes.length;
  assert.equal(audio.schedule({ ...event, at: -1 }), false);
  assert.equal(h.contexts[0].nodes.length, count);
  audio.stop(); h.advance(0.2);
  assert.equal(h.api.state().nodes, 0);
  h.sandbox.__OPEN_PLAYER_KILL__();
  assert.equal(h.sandbox.OpenModularAudio, undefined);
});

test('modular score replay and WAV share all planned voice parameters and finish their tails', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  const e = new h.sandbox.OpenModular.Ensemble({ seed: 42, tone: 121, now: 0 });
  e.join('a', { seed: 81, length: 'short', now: 0 });
  e.join('b', { seed: 217, length: 'infinite', now: 0 });
  for (let t = 0; t < 45; t += 0.2) e.plan(t);
  const score = e.snapshot(45);
  await audio.replay(score);
  const origin = h.api.state().bus.origin;
  const exporting = audio.export(score);
  const offline = h.contexts[1];
  h.advance(150);
  assert.deepEqual(voiceControls(h.contexts[0], origin), voiceControls(offline));
  assert.equal(audio.state().playing, false);
  offline.resolve(audioBuffer([new Float32Array(20), new Float32Array(20)]));
  await exporting;
  assert.match(h.downloads[0], /^open-modular-0000002a-\d+\.wav$/);
  assert.equal(h.api.state().nodes, 0);
});

test('modular Stop cancels a pending resume; export validates before allocating audio', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42);
  h.api.suspend();
  let resume;
  h.api.resumeWith(() => new Promise(resolve => { resume = resolve; }));
  const pending = audio.start(99);
  audio.stop();
  h.contexts[0].state = 'running'; resume();
  assert.equal(await pending, false);
  assert.equal(audio.state().playing, false);
  const before = h.contexts.length;
  await assert.rejects(audio.export({ format: 'open-modular', version: 99 }));
  assert.equal(h.contexts.length, before);
});

test('historical format-10 brightness controls FM depth and filtering; strikes start at their assigned positions', async () => {
  const h = modularAudioHarness(), audio = h.sandbox.OpenModularAudio;
  await audio.start(42, 10);
  function strike(production) {
    const ctx = h.contexts[0], before = ctx.nodes.length;
    audio.schedule({ at: 2.5, seed: 81, notes: [{ kind: 'bell', freq: 200,
      duration: 20, volume: 0.25, tension: 0.12, instability: 0.12, ...(production ? { production } : {}) }] });
    const nodes = ctx.nodes.slice(before);
    return { pan: nodes.find(n => n.kind === 'panner').pan.events,
      cutoffs: nodes.filter(n => n.kind === 'filter' && n.type === 'lowpass').map(n => n.frequency.value),
      indices: nodes.filter(n => n.kind === 'gain' && n.gain.events[0]?.[1] > 1).map(n => n.gain.events[0][1]) };
  }
  const bright = strike({ brightness: 0.78, panStart: -0.5, panEnd: -0.46 });
  const dark = strike({ brightness: 0.2, panStart: 0.5, panEnd: 0.46 });
  assert.deepEqual(bright.pan, [['set', -0.5, 2.5], ['ramp', -0.46, 22.5]]);
  assert.deepEqual(dark.pan, [['set', 0.5, 2.5], ['ramp', 0.46, 22.5]]);
  assert.ok(bright.indices.length >= 2 && bright.indices.every((n, i) => n > dark.indices[i] * 2));
  assert.ok(bright.cutoffs.every((n, i) => n > dark.cutoffs[i] * 1.5));
  const legacy = strike();
  assert.equal(legacy.pan[0][1], 0);
  assert.ok(legacy.cutoffs.every(n => n === 700));
  audio.stop(); h.advance(0.2);
  assert.equal(h.api.state().nodes, 0);
});

test('one-click Replay restores the latest score and controls during playback, after Stop, and after an ending', async () => {
  const h = dialHarness('155');
  assert.equal(h.elements.get('replayLast').disabled, true);
  await h.api.replayLastPerformance();
  assert.equal(h.contexts.length, 0);
  assert.equal(h.api.state().snapshot, null);

  h.elements.get('replayInput').value = 'open-run-00000000-abc-g1-121hz-short-48000sr-123';
  await h.api.replayFromUI();
  const original = h.api.state().snapshot;
  const score = JSON.stringify(original.groups);
  assert.equal(h.elements.get('replayLast').disabled, false);
  h.elements.get('replayInput').value = 'unrelated invalid input';
  let randomDraws = 0;
  h.sandbox.crypto.getRandomValues = a => { randomDraws++; a[0] = 54321; return a; };
  const assertReplay = () => {
    const state = h.api.state();
    assert.equal(state.isPlaying, true);
    assert.equal(state.snapshot.seed, 0);
    assert.equal(state.snapshot.tone, 121);
    assert.equal(state.snapshot.duration, 'short');
    assert.equal(state.snapshot.sampleRate, 48000);
    assert.equal(state.snapshot.engine, '1');
    assert.equal(state.snapshot.exportDuration, original.exportDuration);
    assert.equal(JSON.stringify(state.snapshot.groups), score);
    assert.equal(h.elements.get('tone').value, '121');
    assert.equal(h.elements.get('songDuration').value, 'short');
    assert.equal(h.elements.get('hzReadout').textContent, '121');
    assert.equal(h.elements.get('toneDial').style['--tone-angle'], '-102deg');
    assert.equal(randomDraws, 0);
  };
  h.advance(2);
  const oldBus = h.api.state().bus;
  await h.api.replayLastPerformance();
  assertReplay();
  assert.notEqual(h.api.state().bus, oldBus);
  assert.ok(h.api.state().bus.origin > oldBus.origin);

  h.api.stopAllManual(false);
  h.elements.get('tone').value = '200';
  h.elements.get('songDuration').value = 'long';
  await h.api.replayLastPerformance();
  h.advance(0.3); // The pending manual-stop fade must not tear down Replay.
  assertReplay();

  h.advance(original.exportDuration + 1);
  assert.equal(h.api.state().isPlaying, false);
  assert.equal(h.api.state().bus, null);
  assert.equal(h.elements.get('replayLast').disabled, false);
  h.elements.get('replayLast').dispatch('click');
  assertReplay();

  await h.api.startFromUI();
  assert.equal(h.api.state().snapshot.seed, 54321);
  assert.equal(randomDraws, 1);
  await h.api.replayLastPerformance();
  assert.equal(h.api.state().snapshot.seed, 54321);
  assert.equal(randomDraws, 1);
  h.sandbox.__OPEN_PLAYER_KILL__();
  await h.api.replayLastPerformance();
  assert.equal(h.api.state().snapshot, null);
});

test('one-click Replay rebuilds an advanced Infinite continuation from the beginning', async () => {
  const h = dialHarness('121');
  h.elements.get('songDuration').value = 'infinite';
  await h.api.startFromUI();
  const original = h.api.state().snapshot;
  const score = JSON.stringify(original.groups);
  const continuationTime = original.continuation.nextTime;
  h.advance(1900);
  assert.ok(original.continuation.nextTime > continuationTime);
  await h.api.replayLastPerformance();
  const replay = h.api.state().snapshot;
  assert.equal(replay.seed, original.seed);
  assert.equal(JSON.stringify(replay.groups), score);
  assert.notEqual(replay.continuation, original.continuation);
  assert.equal(replay.continuation.nextTime, continuationTime);
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('Stop cancels a pending one-click Replay without losing the saved performance', async () => {
  const h = dialHarness('121');
  await h.api.startFromUI();
  const original = h.api.state().snapshot;
  h.api.suspend();
  let resume;
  h.api.resumeWith(() => new Promise(resolve => { resume = resolve; }));
  const pending = h.api.replayLastPerformance();
  h.api.stopAllManual(true);
  resume(); await pending;
  assert.equal(h.api.state().isPlaying, false);
  assert.equal(h.api.state().snapshot, original);
  assert.equal(h.elements.get('replayLast').disabled, false);
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('replay restores frozen Short and Long scores without changing musical choices', async () => {
  // Frozen from the September engine before adding replay.
  const fixtures = [
    ['d5f9fea7', '110', 'short', 404.615480396285, '572bdecd635a3c3f6506cfe721b3b91e52a70a3b752a73cedcd14f44ebe3087f'],
    ['d1a0b62b', '121', 'long', 947.6810024881768, '63e6d2960f072c300c8a3d672844d4dc6e2ea47702b2fca0b4c1444a11aa34a4']
  ];
  const { createHash } = require('node:crypto');
  for (const [seed, tone, mode, duration, hash] of fixtures) {
    const h = dialHarness(tone);
    h.elements.get('songDuration').value = mode;
    h.elements.get('replayInput').value = `open-run-${seed}-fixture-g1-${tone}hz-${mode}-44100sr-1.wav`;
    await h.api.replayFromUI();
    const snapshot = h.api.state().snapshot;
    assert.equal(snapshot.seed, parseInt(seed, 16));
    assert.equal(snapshot.exportDuration, duration);
    // Math.pow can differ in the final floating-point bits between V8 releases.
    // Eight decimal places preserve far more than audio/time resolution while
    // keeping this fixture portable across Node/browser engine versions.
    const normalized = JSON.stringify(snapshot.groups, (_, v) => typeof v === 'number' ? Number(v.toFixed(8)) : v);
    assert.equal(createHash('sha256').update(normalized).digest('hex'), hash);
    h.sandbox.__OPEN_PLAYER_KILL__();
  }
});

test('new filenames with or without .wav and links restore the score, dial, and export rate', async () => {
  const h = dialHarness('200');
  h.elements.get('replayInput').value = '03b38656';
  h.api.setup(); h.contexts[0].sampleRate = 48000;
  await h.api.replayFromUI();
  const original = h.api.state().snapshot;
  const pending = h.api.renderWavExport();
  assert.equal(h.elements.get('exportWav').disabled, true);
  h.contexts[1].resolve(audioBuffer([new Float32Array(4)]));
  await pending;
  assert.equal(h.elements.get('exportWav').disabled, false);
  assert.match(h.downloads[0], /^open-run-03b38656-[a-z0-9]+-g3-200hz-short-48000sr-\d+\.wav$/);
  for (const value of [h.downloads[0], h.downloads[0].replace('.wav', ' (1).wav'),
    h.downloads[0].replace('.wav', ''), h.downloads[0].replace('.wav', ' (1)'), h.api.replayLink(original)]) {
    const restored = dialHarness();
    restored.elements.get('replayInput').value = value;
    await restored.api.replayFromUI();
    const snapshot = restored.api.state().snapshot;
    assert.equal(snapshot.tone, 200);
    assert.equal(snapshot.duration, 'short');
    assert.equal(snapshot.sampleRate, 48000);
    assert.equal(snapshot.engine, '3');
    assert.equal(JSON.stringify(snapshot.groups), JSON.stringify(original.groups));
    assert.equal(restored.elements.get('tone').value, '200');
    assert.equal(restored.elements.get('hzReadout').textContent, '200');
    assert.equal(restored.elements.get('toneDial').style['--tone-angle'], '135deg');
    const exporting = restored.api.renderWavExport();
    assert.equal(restored.contexts[1].sampleRate, 48000);
    restored.contexts[1].resolve(audioBuffer([new Float32Array(4)]));
    await exporting;
    restored.sandbox.__OPEN_PLAYER_KILL__();
  }
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('qualified endings preserve the recovered eleven-note melody and every planned voice', () => {
  const h = harness();
  for (const seed of [0x03b38656, 0x0b1617ff, 0x0bd8aae6, 0x16dd0502,
    0x284b74f5, 0x2e612fc6, 0x3ea456e2, 0x47a7b7d4, 0x5acb23bd]) {
    const original = h.api.createPerformance(seed, 200, 'short', '1');
    const current = h.api.createPerformance(seed, 200, 'short', '3');
    const notes = current.groups.flatMap(g => g.notes);
    const bells = notes.filter(n => n.kind === 'bell');
    assert.deepEqual(Array.from(bells, n => Math.round(12 * Math.log2(n.freq / 200))),
      [2, 0, 2, 4, 5, 7, 9, 7, 5, 7, 9]);
    assert.equal(current.groups.at(-1).endingKind, 'sixth');
    assert.ok(bells.at(-1).time > 57 && bells.at(-1).time < 60);
    assert.equal(notes.filter(n => n.kind === 'bass').length, 2);
    assert.equal(JSON.stringify(current.groups.map(g => g.notes)),
      JSON.stringify(original.groups.slice(0, current.groups.length).map(g => g.notes)));
    assert.ok(current.exportDuration >= Math.max(...notes.map(n => n.time + n.duration)) + 10.465 - 1e-8);
  }
});

test('open endings reject unsettled harmony, unprepared sixths, leaps, and conflicting drones', () => {
  const h = harness(), pitch = n => 200 * 2 ** (n / 12);
  const history = offsets => offsets.map(n => ({ freq: pitch(n), key: '0:false', tension: 0.05 }));
  const sixth = history([9, 7, 5, 7, 9]);
  const check = (notes = sixth, degree = 5, minor = false, climax = false, drones = []) =>
    h.api.qualifiedEnding(notes, degree, minor, climax, drones, 60);
  assert.equal(check(), 'sixth');
  assert.equal(check(history([7, 5, 4, 5, 7]), 4), 'fifth');
  assert.equal(check(history([0, 2, 4, 7, 9])), null); // New, unprepared pitch.
  assert.equal(check(history([9, 9, 9, 9, 9])), null); // Repetition alone is insufficient.
  assert.equal(check(history([9, 7, 5, 0, 9])), null); // Large final leap.
  assert.equal(check(sixth, 5, true), null);
  assert.equal(check(sixth, 5, false, true), null);
  assert.equal(check(sixth.map((n, i) => i === 2 ? { ...n, key: '1:false' } : n)), null);
  assert.equal(check(sixth.map(n => ({ ...n, tension: 0.3 }))), null);
  const drone = (offset, time = 35) => ({ freq: pitch(offset), time, duration: 22 });
  for (const offset of [8, 3, 10])
    assert.equal(check(sixth, 5, false, false, [drone(offset)]), null);
  assert.equal(check(sixth, 5, false, false, [drone(-12, 59.95)]), null);
  assert.equal(check(sixth, 5, false, false, [drone(-12), drone(-5)]), 'sixth');
});

test('varied seeds retain the engine-1 approach and tonic fallback without changing Infinite', () => {
  const h = harness(), kinds = new Set();
  for (let i = 0; i < 400; i++) {
    const seed = Math.imul(i + 1, 0x9e3779b9) >>> 0;
    const mode = i < 40 ? 'long' : 'short', tone = [110, 155, 200][i % 3];
    const before = h.api.createPerformance(seed, tone, mode, '1');
    const after = h.api.createPerformance(seed, tone, mode, '3');
    const last = after.groups.at(-1);
    kinds.add(last.endingKind);
    assert.equal(last.ending, true);
    assert.ok(last.time >= after.targetDuration - Math.min(6, 1 / after.density));
    assert.equal(after.groups.filter(g => g.ending).length, 1);
    assert.equal(JSON.stringify(after.groups.map(g => g.notes)),
      JSON.stringify(before.groups.slice(0, after.groups.length).map(g => g.notes)));
    assert.ok(after.exportDuration <= before.exportDuration);
  }
  assert.deepEqual([...kinds].sort(), ['fifth', 'sixth', 'tonic']);
  for (const seed of [0, 0x0bd8aae6, 0xffffffff]) {
    const a = h.api.createPerformance(seed, 200, 'infinite', '1');
    const b = h.api.createPerformance(seed, 200, 'infinite', '3');
    assert.equal(JSON.stringify(a.groups), JSON.stringify(b.groups));
    for (let i = 0; i < 20; i++)
      assert.equal(JSON.stringify(a.continuation.next()), JSON.stringify(b.continuation.next()));
  }
});

test('legacy filenames and boundary seeds use explicit current controls', async () => {
  const h = dialHarness('121');
  h.elements.get('songDuration').value = 'long';
  for (const [input, seed] of [
    ['open-run-d1a0b62b-muyo9xsw-1791411784126.wav', 0xd1a0b62b],
    ['open-run-d1a0b62b-muyo9xsw-1791411784126 (2).wav', 0xd1a0b62b],
    ['open-run-d1a0b62b-muyo9xsw-1791411784126', 0xd1a0b62b],
    ['open-run-d1a0b62b-muyo9xsw-1791411784126 (2)', 0xd1a0b62b],
    ['00000000', 0], [' FFFFFFFF ', 0xffffffff]
  ]) {
    h.elements.get('replayInput').value = input;
    await h.api.replayFromUI();
    const snapshot = h.api.state().snapshot;
    assert.equal(snapshot.seed, seed);
    assert.equal(snapshot.tone, 121);
    assert.equal(snapshot.duration, 'long');
    assert.equal(snapshot.engine, input.startsWith('open-run-') ? '1' : '3');
    assert.match(h.elements.get('replayStatus').textContent, /selected root tone and length/);
  }
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('invalid replay data never interrupts or replaces a playing performance', async () => {
  const h = dialHarness(); await h.api.startFromUI();
  const original = h.api.state().snapshot, bus = h.api.state().bus;
  const link = h.api.replayLink(original);
  const invalid = ['', '123', '0x12345678', '123456789', 'zzzzzzzz',
    link.replace('engine=3', 'engine=2'), link.replace('tone=155', 'tone=201'),
    link.replace('tone=155', 'tone=109'), link.replace('tone=155', 'tone=121.5'),
    link.replace('length=short', 'length=300'), link.replace('rate=44100', 'rate=NaN'),
    link.replace('rate=44100', 'rate=0'), link.replace('&rate=44100', ''),
    link + '&seed=00000000', 'https://[invalid/',
    'open-run-00003039-abc-g2-155hz-short-44100sr-123.wav',
    'open-run-00003039-abc-g2-155hz-short-44100sr-123',
    'open-run-00003039-abc-g1-155hz-short-44100sr-123.mp3',
    'open-run-00003039-abc-g1-155hz-short-44100sr-123.wav.bak',
    'open-run-d1a0b62b-muyo9xsw-1791411784126.mp3'];
  for (const input of invalid) {
    h.elements.get('replayInput').value = input;
    await h.api.replayFromUI();
    assert.equal(h.api.state().snapshot, original, input);
    assert.equal(h.api.state().bus, bus, input);
    assert.equal(h.api.state().isPlaying, true, input);
    assert.equal(h.contexts.length, 1, input);
  }
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('replay URLs wait for explicit Load & play and Play still draws a fresh seed', async () => {
  const h = harness();
  h.sandbox.location = new URL('https://stereo-images.github.io/open/player.html?seed=d1a0b62b&tone=121&length=long&engine=1&rate=48000');
  h.sandbox.document.dispatch('DOMContentLoaded');
  assert.equal(h.contexts.length, 0);
  assert.equal(h.api.state().snapshot, null);
  assert.equal(h.elements.get('revisit').open, true);
  assert.equal(h.elements.get('tone').value, '121');
  assert.equal(h.elements.get('songDuration').value, 'long');
  assert.equal(h.elements.get('copyReplay').disabled, true);
  assert.equal(h.elements.get('replayLast').disabled, true);
  await h.api.replayFromUI();
  assert.equal(h.api.state().snapshot.seed, 0xd1a0b62b);
  assert.equal(h.api.state().snapshot.sampleRate, 48000);
  await h.api.startFromUI();
  assert.equal(h.api.state().snapshot.seed, 12345);
  assert.equal(h.api.state().snapshot.sampleRate, 44100);
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('unsupported replay URL reports the problem without starting audio', () => {
  const h = harness();
  h.sandbox.location = new URL('https://stereo-images.github.io/open/player.html?seed=d1a0b62b&tone=121&length=long&engine=2&rate=44100');
  h.sandbox.document.dispatch('DOMContentLoaded');
  assert.equal(h.contexts.length, 0);
  assert.match(h.elements.get('replayStatus').textContent, /needs engine 2/);
  assert.equal(h.elements.get('tone').value, '110');
});

test('copy uses the last performance after Stop and offers manual clipboard fallback', async () => {
  const h = dialHarness('121');
  await h.api.startFromUI();
  const snapshot = h.api.state().snapshot, link = h.api.replayLink(snapshot);
  h.api.stopAllManual(true);
  h.elements.get('tone').value = '200'; h.elements.get('songDuration').value = 'long';
  await h.api.copyReplayLink();
  assert.equal(h.elements.get('replayLinkFallback').hidden, false);
  assert.equal(h.elements.get('replayLink').value, link);
  assert.equal(h.elements.get('replayLink').selected, true);
  let copied;
  h.sandbox.navigator.clipboard = { writeText: async text => { copied = text; } };
  await h.api.copyReplayLink();
  assert.equal(copied, link);
  assert.match(h.elements.get('replayStatus').textContent, /link copied/);
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('Stop cancels a pending replay while its audio context resumes', async () => {
  const h = dialHarness();
  h.api.setup(); h.api.suspend();
  let resume;
  h.api.resumeWith(() => new Promise(resolve => { resume = resolve; }));
  h.elements.get('replayInput').value = '00000000';
  const pending = h.api.replayFromUI();
  h.api.stopAllManual(true); resume(); await pending;
  assert.equal(h.api.state().isPlaying, false);
  assert.equal(h.api.state().snapshot, null);
  h.sandbox.__OPEN_PLAYER_KILL__();
});

test('dial restores the saved frequency, accessible text, and marker', () => {
  const h = dialHarness();
  assert.equal(h.tone.value, '155');
  assert.equal(h.elements.get('hzReadout').textContent, '155');
  assert.equal(h.tone.attributes['aria-valuetext'], '155 hertz');
  assert.equal(h.elements.get('toneDial').style['--tone-angle'], '0deg');
  assert.equal(h.saved.length, 0);
});

test('legacy duration settings migrate to the three current lengths', () => {
  for (const [saved, expected] of [['60', 'short'], ['300', 'short'], ['600', 'long'], ['1800', 'long']]) {
    const h = harness();
    h.sandbox.localStorage.getItem = () => JSON.stringify({ songDuration: saved });
    h.sandbox.document.dispatch('DOMContentLoaded');
    assert.equal(h.elements.get('songDuration').value, expected);
  }
});

test('dial drag works for touch, mouse, and pen without a pointer-down value jump', () => {
  for (const pointerType of ['touch', 'mouse', 'pen']) {
    const h = dialHarness();
    assert.equal(h.pointer('pointerdown', { pointerType }), true);
    assert.equal(h.tone.value, '155');
    assert.equal(h.sandbox.document.activeElement, h.tone);
    assert.equal(h.tone.hasPointerCapture(1), true);
    h.pointer('pointermove', { pointerType, clientY: 260 });
    assert.equal(h.tone.value, '175');
    assert.equal(h.elements.get('hzReadout').textContent, '175');
    assert.equal(h.tone.attributes['aria-valuetext'], '175 hertz');
    assert.equal(h.elements.get('toneDial').style['--tone-angle'], '60deg');
    assert.equal(h.saved.at(-1).tone, '175');
    h.pointer('pointermove', { pointerType, clientY: 330 });
    assert.equal(h.tone.value, '140');
    h.pointer('pointerup', { pointerType });
    assert.equal(h.tone.hasPointerCapture(1), false);
    h.pointer('pointermove', { clientY: 0 });
    assert.equal(h.tone.value, '140');
  }
});

test('dial clamps to 110–200 Hz and ignores secondary pointers and non-left clicks', () => {
  const h = dialHarness();
  assert.equal(h.pointer('pointerdown', { isPrimary: false }), false);
  assert.equal(h.pointer('pointerdown', { button: 2 }), false);
  assert.equal(h.tone.hasPointerCapture(1), false);
  h.pointer('pointerdown');
  h.pointer('pointerdown', { pointerId: 2 });
  h.pointer('pointermove', { pointerId: 2, clientY: 0 });
  h.pointer('pointerup', { pointerId: 2 });
  assert.equal(h.tone.value, '155');
  h.pointer('pointermove', { clientY: -1000 });
  assert.equal(h.tone.value, '200');
  assert.equal(h.elements.get('toneDial').style['--tone-angle'], '135deg');
  h.pointer('pointermove', { clientY: 2000 });
  assert.equal(h.tone.value, '110');
  assert.equal(h.elements.get('toneDial').style['--tone-angle'], '-135deg');
});

test('dial cancellation, lost capture, and blur end the drag and allow a fresh one', () => {
  for (const type of ['pointercancel', 'lostpointercapture', 'blur']) {
    const h = dialHarness();
    h.pointer('pointerdown');
    h.pointer('pointermove', { clientY: 280 });
    h.pointer(type);
    assert.equal(h.tone.hasPointerCapture(1), false);
    h.pointer('pointermove', { clientY: 0 });
    assert.equal(h.tone.value, '165');
    h.pointer('pointerdown');
    h.pointer('pointermove', { clientY: 280 });
    assert.equal(h.tone.value, '175');
  }
});

test('native range input changes also update the dial, readout, and persistence', () => {
  const h = dialHarness();
  h.tone.value = '156';
  h.tone.dispatch('input');
  assert.equal(h.elements.get('hzReadout').textContent, '156');
  assert.equal(h.tone.attributes['aria-valuetext'], '156 hertz');
  assert.equal(h.elements.get('toneDial').style['--tone-angle'], '3deg');
  assert.equal(h.saved.at(-1).tone, '156');
});

test('play cancels an active dial drag and locks the tone until stopped', async () => {
  const h = dialHarness();
  h.pointer('pointerdown');
  h.pointer('pointermove', { clientY: 280 });
  await h.api.startFromUI();
  assert.equal(h.tone.disabled, true);
  assert.equal(h.tone.hasPointerCapture(1), false);
  h.pointer('pointermove', { clientY: 0 });
  assert.equal(h.pointer('pointerdown'), false);
  assert.equal(h.tone.value, '165');
  h.api.stopAllManual(false);
  assert.equal(h.tone.disabled, false);
  h.pointer('pointerdown');
  h.pointer('pointermove', { clientY: 280 });
  assert.equal(h.tone.value, '175');
});

test('Length menu and knob unlock on manual Stop or backgrounding, including during the natural tail', async () => {
  for (const end of ['stop', 'background', 'stop-tail', 'background-tail']) {
    const h = dialHarness();
    const duration = h.elements.get('songDuration');
    assert.equal(duration.disabled, false);
    assert.equal(h.tone.disabled, false);
    await h.api.startFromUI();
    assert.equal(duration.disabled, true);
    assert.equal(h.tone.disabled, true);
    assert.equal(duration.value, 'short');
    if (end.endsWith('-tail')) h.api.beginNaturalEnd();
    if (end.startsWith('stop')) h.api.stopAllManual(false);
    else {
      h.sandbox.navigator.userAgent = 'iPhone';
      h.api.handleVisibilityChange({ type: 'pagehide' });
    }
    assert.equal(duration.disabled, false, end);
    assert.equal(h.tone.disabled, false, end);
    duration.value = 'long';
    duration.dispatch('change');
    assert.equal(h.saved.at(-1).songDuration, 'long');
    await h.api.startFromUI();
    assert.equal(duration.disabled, true);
    assert.equal(h.api.state().snapshot.duration, 'long');
  }
});

test('Play remains active and controls stay locked until the final notes and reverb finish', async () => {
  const h = dialHarness();
  const play = h.elements.get('playNow'), stop = h.elements.get('stop');
  const duration = h.elements.get('songDuration');
  const assertPlaying = () => {
    assert.equal(play.classList.contains('filled'), true);
    assert.equal(stop.classList.contains('filled'), false);
    assert.equal(play.attributes['aria-pressed'], 'true');
    assert.equal(stop.attributes['aria-pressed'], 'false');
    assert.match(h.elements.get('playerStatus').textContent, /^Playing/);
    assert.equal(duration.disabled, true);
    assert.equal(h.tone.disabled, true);
  };
  await h.api.startFromUI();
  for (let seconds = 0; seconds < 600 && !h.api.state().isEndingNaturally; seconds++) h.advance(1);
  assert.equal(h.api.state().isEndingNaturally, true, 'the actual scheduler reaches its ending');
  assertPlaying();
  const { audioContext: ctx, bus } = h.api.state();
  const finishAt = bus.lastVoiceEnd + bus.tailSeconds;
  h.advance(120, false);
  assertPlaying();
  assert.equal(h.api.state().bus, bus, 'wall time alone does not finish playback');
  h.advance(finishAt - ctx.currentTime - 0.1);
  assertPlaying();
  assert.equal(h.api.state().bus, bus);
  h.advance(0.5);
  assert.equal(h.api.state().bus, null);
  assert.equal(play.classList.contains('filled'), false);
  assert.equal(stop.classList.contains('filled'), true);
  assert.equal(play.attributes['aria-pressed'], 'false');
  assert.equal(stop.attributes['aria-pressed'], 'true');
  assert.equal(h.elements.get('playerStatus').textContent, 'Stopped');
  assert.equal(duration.disabled, false);
  assert.equal(h.tone.disabled, false);
});

test('disposing the player releases dial capture and removes dial listeners', () => {
  const h = dialHarness();
  h.pointer('pointerdown');
  h.sandbox.__OPEN_PLAYER_KILL__();
  assert.equal(h.tone.hasPointerCapture(1), false);
  assert.equal(h.listeners.length, 0);
  h.pointer('pointermove', { clientY: 0 });
  assert.equal(h.tone.value, '155');
});

test('rapid Stop → Play cannot tear down the new session', async () => {
  const h = harness(); await h.api.startFromUI();
  const old = h.api.state().bus;
  h.api.stopAllManual(false); h.advance(0.02);
  await h.api.startFromUI(); const current = h.api.state().bus;
  assert.notEqual(current, old); h.advance(0.3);
  assert.equal(h.api.state().bus, current);
  assert.equal(current.masterGain.disconnected, false);
  assert.equal(h.elements.get('songDuration').disabled, true);
  assert.equal(old.streamDest.stream.getTracks()[0].stopped, true);
});

test('export shortcut works from duration and tone controls but respects typing and browser shortcuts', async () => {
  const h = harness();
  h.sandbox.document.dispatch('DOMContentLoaded');
  h.elements.get('songDuration').value = 'short';
  await h.api.startFromUI();
  const keydown = h.listeners.find(l => l.type === 'keydown' && l.target === h.sandbox.document).handler;
  let prevented = 0;
  const press = (target, extra = {}) => keydown({ key: 'E', shiftKey: true, target,
    preventDefault() { prevented++; }, ...extra });
  for (const target of [{ tagName: 'TEXTAREA' }, { tagName: 'INPUT', type: 'text' },
    { isContentEditable: true }]) press(target);
  for (const modifier of ['metaKey', 'ctrlKey', 'altKey', 'repeat', 'isComposing'])
    press({ tagName: 'SELECT' }, { [modifier]: true });
  assert.equal(h.contexts.length, 1);
  assert.equal(prevented, 0);
  press({ tagName: 'SELECT' });
  assert.equal(h.contexts.length, 2);
  assert.match(h.sandbox.document.title, /Rendering WAV/);
  press({ tagName: 'INPUT', type: 'range' });
  assert.equal(h.contexts.length, 2); // duplicate keypress cannot start a second render
  h.contexts[1].resolve(audioBuffer([new Float32Array(4)]));
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert.equal(h.downloads.length, 1);
  press({ tagName: 'INPUT', type: 'range' });
  assert.equal(h.contexts.length, 3);
  h.contexts[2].reject(Error('test render failure'));
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.match(h.sandbox.document.title, /WAV export failed/);
  assert.equal(prevented, 3);
});

test('download URLs survive delayed browser pickup and are released on timeout or disposal', async () => {
  for (const dispose of [false, true]) {
    const h = harness(); let revoked = 0;
    h.sandbox.URL.revokeObjectURL = () => revoked++;
    await h.api.startFromUI();
    const pending = h.api.renderWavExport();
    h.contexts[1].resolve(audioBuffer([new Float32Array(4)]));
    await pending;
    h.advance(1);
    assert.equal(revoked, 0);
    if (dispose) h.sandbox.__OPEN_PLAYER_KILL__();
    else h.advance(60);
    assert.equal(revoked, 1);
    h.advance(60);
    assert.equal(revoked, 1);
  }
});

test('a two-minute callback stall resumes one event ahead of the audio clock', async () => {
  const h = harness(); await h.api.startFromUI();
  const ctx = h.contexts[0]; const before = ctx.nodes.length;
  ctx.currentTime += 120; const resumedAt = ctx.currentTime; h.advance(0.1);
  const added = ctx.nodes.slice(before).filter(n => n.kind === 'oscillator');
  assert.ok(added.length > 0 && added.length <= 12);
  assert.ok(added.every(n => n.startTime >= resumedAt));
  const starts = added.map(n => n.startTime); const count = added.length;
  h.advance(1); assert.equal(ctx.nodes.slice(before).filter(n => n.kind === 'oscillator').length, count);
  assert.ok(Math.max(...starts) - resumedAt < 0.2);
});

test('a clock pause does not skip upcoming musical events', async () => {
  const a = harness(), b = harness(); await a.api.startFromUI(); await b.api.startFromUI();
  a.advance(120, false); a.advance(30); b.advance(30);
  assert.deepEqual(notes(a.contexts[0]), notes(b.contexts[0]));
});

test('a finite session still reaches its natural ending after a long callback stall', async () => {
  const h = harness(); h.sandbox.document.getElementById('songDuration').value = 'short';
  await h.api.startFromUI(); h.contexts[0].currentTime += 120; h.advance(600);
  assert.equal(h.api.state().isPlaying, false); assert.equal(h.api.state().bus, null);
  assert.equal(h.api.state().nodes, 0);
});

test('Stop cancels a Play waiting for audio resume', async () => {
  const h = harness(); h.api.setup(); h.api.suspend();
  let resume; h.api.resumeWith(() => new Promise(r => { resume = r; }));
  const pending = h.api.startFromUI(); h.api.stopAllManual(true);
  h.contexts[0].state = 'running'; resume(); await pending;
  assert.equal(h.api.state().isPlaying, false); assert.equal(h.api.state().bus, null);
});

test('an older rejected resume cannot stop a newer successful Play', async () => {
  const h = harness(); h.api.setup(); h.api.suspend();
  let reject; h.api.resumeWith(() => new Promise((r, j) => { reject = j; }));
  const pending = h.api.startFromUI(); h.contexts[0].state = 'running';
  await h.api.startFromUI(); const current = h.api.state().bus;
  reject(Error('old resume')); await pending;
  assert.equal(h.api.state().bus, current); assert.equal(h.api.state().isPlaying, true);
});

test('two simulated hours keep voice references bounded and preserve the shared reverb', async () => {
  const h = harness(); await h.api.startFromUI(); const bus = h.api.state().bus;
  let peak = 0;
  for (let minute = 0; minute < 120; minute++) {
    h.advance(60); peak = Math.max(peak, h.api.state().nodes);
    assert.ok(h.api.state().nodes < 150);
  }
  assert.ok(peak > 0); assert.equal(bus.reverbNode.disconnected, false);
  assert.ok(h.contexts[0].nodes.filter(n => n.kind === 'oscillator' && n.disconnected).length > 1000);
  h.api.stopAllManual(true); assert.equal(h.api.state().nodes, 0);
});

test('natural cleanup waits for the longest voice, reverb, and audio clock; recording finishes', () => {
  const h = harness(); h.api.setup(); const { audioContext: ctx, bus } = h.api.state();
  h.api.scheduleNote(ctx, bus.masterGain, bus.reverbSend, 110, 0, 60, 0.4);
  const drone = h.api.planDrone(110, 0, 32, 0.4, 'maj', true, () => 0.5, () => 0.5);
  h.api.renderGroup(ctx, bus.masterGain, bus.reverbSend, { notes: drone }, 0);
  h.api.toggleRecording(); h.api.beginNaturalEnd();
  h.advance(61); assert.equal(h.api.state().nodes, 0);
  assert.equal(h.api.state().bus, bus); assert.equal(h.recordings[0].state, 'recording');
  h.advance(120, false); assert.equal(h.api.state().bus, bus);
  h.advance(11); assert.equal(h.api.state().bus, null);
  assert.equal(h.recordings[0].state, 'inactive');
  assert.equal(bus.reverbNode.disconnected, true);
  assert.equal(bus.streamDest.stream.getTracks()[0].stopped, true);
});

test('natural-ending cleanup cannot kill a replacement session', async () => {
  const h = harness(); await h.api.startFromUI(); h.api.beginNaturalEnd();
  await h.api.startFromUI(); const current = h.api.state().bus;
  h.advance(100); assert.equal(h.api.state().bus, current);
  assert.equal(h.elements.get('playNow').classList.contains('filled'), true);
  assert.equal(h.elements.get('stop').classList.contains('filled'), false);
  assert.equal(h.elements.get('songDuration').disabled, true);
});

test('recordings own their chunks and MIME type across delayed stop callbacks', async () => {
  const h = harness(); await h.api.startFromUI();
  h.api.toggleRecording(); const first = h.recordings[0]; first.mimeType = 'audio/mp4';
  h.api.toggleRecording(); h.api.toggleRecording(); const second = h.recordings[1];
  first.finish('first'); assert.equal(h.api.state().isRecording, true);
  h.api.toggleRecording(); second.finish('second');
  assert.equal(await h.blobs[0].text(), 'first'); assert.equal(await h.blobs[1].text(), 'second');
  assert.match(h.downloads[0], /\.m4a$/); assert.match(h.downloads[1], /\.webm$/);
});

test('recording start failure does not leave a false recording state', async () => {
  const h = harness(); await h.api.startFromUI(); h.Recorder.failStart = true;
  h.api.toggleRecording(); assert.equal(h.api.state().isRecording, false);
});

test('mobile backgrounding cancels pending audio resume and closes the context', async () => {
  const h = harness(); h.api.setup(); h.api.suspend();
  h.sandbox.navigator.userAgent = 'iPhone';
  let resume; h.api.resumeWith(() => new Promise(r => { resume = r; }));
  const pending = h.api.startFromUI(); h.api.handleVisibilityChange({ type: 'pagehide' });
  resume(); await pending;
  assert.equal(h.api.state().audioContext, null);
  assert.equal(h.api.state().bus, null); assert.equal(h.api.state().isPlaying, false);
});

test('zero is a valid export seed', async () => {
  const h = harness(); h.sandbox.crypto.getRandomValues = a => { a[0] = 0; return a; };
  await h.api.startFromUI(); h.elements.get('songDuration').value = 'short';
  const pending = h.api.renderWavExport(); assert.equal(h.contexts.length, 2);
  h.contexts[1].reject(Error('render')); await pending;
});

function notes(ctx) {
  // Exclude control oscillators feeding filter detune; compare the musical voices.
  const controls = new Set(ctx.nodes.filter(n => n.kind === 'oscillator' &&
    n.connections.some(g => g.connections?.some(target =>
      ctx.nodes.some(f => f.kind === 'filter' && f.detune === target)))));
  return ctx.nodes.filter(n => n.kind === 'oscillator' && !controls.has(n)).map(n => [n.frequency.value, n.detune.value, n.startTime, n.stopTime]);
}

test('export leaves live notes unchanged, rejects concurrent exports, and recovers from failure', async () => {
  const a = harness(), b = harness(); await a.api.startFromUI(); await b.api.startFromUI();
  a.elements.get('songDuration').value = 'short';
  b.elements.get('songDuration').value = 'short';
  const pending = a.api.renderWavExport(); await a.api.renderWavExport();
  assert.equal(a.contexts.length, 2);
  a.advance(30); b.advance(30); assert.deepEqual(notes(a.contexts[0]), notes(b.contexts[0]));
  a.contexts[1].reject(Error('render')); await pending;
  const retry = a.api.renderWavExport(); assert.equal(a.contexts.length, 3);
  a.contexts[2].reject(Error('render')); await retry;
});

test('live voice parameters and timing match the original source for ten minutes', async (t) => {
  const original = process.env.OPEN_BASELINE;
  if (!original) { t.skip('Set OPEN_BASELINE to an original player.js for comparison'); return; }
  const a = harness(), b = harness(fs.readFileSync(original, 'utf8'));
  await a.api.startFromUI(); await b.api.startFromUI();
  const origin = a.api.state().bus.origin;
  a.advance(602); b.advance(602);
  // Compare the first ten musical minutes, excluding the scheduler lookahead.
  const normalize = (items, offset) => items.filter(n => n[2] - offset < 600).map(n => n.map((v, i) =>
    i >= 2 ? Math.round((v - offset) * 1e8) / 1e8 : v));
  assert.deepEqual(normalize(notes(a.contexts[0]), origin), normalize(notes(b.contexts[0]), 0));
});

// Compare the rendered controls, not just the high-level note plan.
function voiceControls(ctx, origin = 0) {
  const round = x => typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : x;
  const automation = p => p.events.filter(e => e[0] !== 'cancel').map(e =>
    e.map((v, i) => round(i === 2 ? v - origin : v)));
  const params = n => Object.fromEntries(['gain', 'frequency', 'detune', 'Q', 'pan', 'delayTime']
    .filter(k => n[k]).map(k => [k, [round(n[k].value), automation(n[k])]]));
  return ctx.nodes.filter(n => n.kind === 'oscillator' && n.frequency.value >= 1).map(n => ({
    frequency: n.frequency.value, detune: n.detune.value,
    start: round(n.startTime - origin), stop: round(n.stopTime - origin),
    // A carrier feeds its amplitude/filter/panner chain; a modulator feeds index.
    output: n.connections.map(target => ({
      params: params(target),
      next: target.connections?.map(next => ({
        params: params(next),
        next: next.connections?.map(next => ({ params: params(next) }))
      }))
    }))
  }));
}

test('timed exports match live voices, modulation, envelopes, and natural endings', async () => {
  for (const [seed, duration] of [[0, 'short'], [12345, 'short'], [0x0bd8aae6, 'short'], [2, 'long'], [1, 'long']]) {
    const h = harness();
    h.sandbox.crypto.getRandomValues = a => { a[0] = seed; return a; };
    h.sandbox.document.getElementById('songDuration').value = duration;
    await h.api.startFromUI();
    const snapshot = h.api.state().snapshot, origin = h.api.state().bus.origin;
    if (duration === 'short') assert.equal(snapshot.targetDuration, 60);
    else assert.ok(snapshot.targetDuration >= 600 && snapshot.targetDuration <= 1800);
    assert.ok(snapshot.groups.at(-1).ending);
    const pending = h.api.renderWavExport();
    const offline = h.contexts[1];
    assert.equal(offline.length, Math.ceil(snapshot.exportDuration * snapshot.sampleRate));
    h.advance(snapshot.exportDuration + 1);
    assert.equal(h.api.state().bus, null);
    assert.equal(h.api.state().nodes, 0);
    assert.deepEqual(voiceControls(h.contexts[0], origin), voiceControls(offline));
    const pans = (ctx, offset = 0) => ctx.nodes.filter(n => n.kind === 'panner').map(n =>
      n.pan.events.map(e => e.map((v, i) => i === 2 ? Math.round((v - offset) * 1e8) / 1e8 : v)));
    assert.deepEqual(pans(h.contexts[0], origin), pans(offline));
    const longest = Math.max(...notes(offline).map(n => n[3]));
    assert.ok(snapshot.exportDuration >= longest + 10.465 - 1e-8);
    offline.reject(Error('test')); await pending;
  }
});

test('export preserves the last run after Stop, changed controls, and a replacement Play', async () => {
  const h = harness(); h.api.setup();
  h.contexts[0].sampleRate = 48000; h.contexts[0].currentTime = 17;
  h.sandbox.document.getElementById('songDuration').value = 'short';
  await h.api.startFromUI();
  const snapshot = h.api.state().snapshot;
  const first = h.api.renderWavExport(), ctx = h.contexts[1];
  assert.equal(ctx.sampleRate, 48000);
  const expected = voiceControls(ctx);
  h.api.stopAllManual(true);
  h.elements.get('tone').value = '200'; h.elements.get('songDuration').value = 'long';
  ctx.reject(Error('test')); await first;
  const second = h.api.renderWavExport();
  assert.equal(h.api.state().snapshot, snapshot);
  assert.deepEqual(voiceControls(h.contexts[2]), expected);
  // A new run cannot change the already scheduled export or its sample rate.
  h.sandbox.crypto.getRandomValues = a => { a[0] = 54321; return a; };
  await h.api.startFromUI();
  assert.notEqual(h.api.state().snapshot, snapshot);
  assert.equal(h.contexts[2].sampleRate, 48000);
  assert.deepEqual(voiceControls(h.contexts[2]), expected);
  h.contexts[2].reject(Error('test')); await second;
});

test('Infinite exports its fixed first 30 minutes and keeps only bounded playback state', async () => {
  const h = harness(); await h.api.startFromUI();
  const snapshot = h.api.state().snapshot;
  const groupCount = snapshot.groups.length;
  assert.ok(groupCount < 500);
  assert.ok(snapshot.groups.every(g => g.time < 1800 && !g.ending));
  const first = h.api.renderWavExport(); const expected = voiceControls(h.contexts[1]);
  h.advance(7200);
  assert.equal(h.api.state().isPlaying, true);
  assert.ok(h.api.state().nodes < 150);
  assert.equal(snapshot.groups.length, groupCount);
  h.contexts[1].reject(Error('test')); await first;
  const second = h.api.renderWavExport();
  assert.deepEqual(voiceControls(h.contexts[2]), expected);
  h.contexts[2].reject(Error('test')); await second;
});

test('live callback stalls do not move the stored export timeline', async () => {
  const h = harness(); await h.api.startFromUI();
  const before = JSON.stringify(h.api.state().snapshot.groups);
  const first = h.api.renderWavExport(), expected = voiceControls(h.contexts[1]);
  h.contexts[1].reject(Error('test')); await first;
  h.contexts[0].currentTime += 120; h.advance(10);
  assert.equal(JSON.stringify(h.api.state().snapshot.groups), before);
  const second = h.api.renderWavExport();
  assert.deepEqual(voiceControls(h.contexts[2]), expected);
  h.contexts[2].reject(Error('test')); await second;
});

test('live and offline room, resonator phase, and mix automation use a common origin', async () => {
  const h = harness(); h.api.setup();
  h.contexts[0].currentTime = 23;
  h.sandbox.document.getElementById('songDuration').value = 'short';
  const priorCount = h.contexts[0].nodes.length;
  await h.api.startFromUI();
  const liveBus = h.api.state().bus;
  const pending = h.api.renderWavExport(), offline = h.contexts[1];
  const offlineIR = offline.nodes.find(n => n.kind === 'convolver').buffer;
  for (let ch = 0; ch < 2; ch++)
    assert.deepEqual(liveBus.reverbNode.buffer.getChannelData(ch), offlineIR.getChannelData(ch));
  const liveLFOs = h.contexts[0].nodes.slice(priorCount).filter(n => n.kind === 'oscillator' && n.frequency.value < 1);
  const offlineLFOs = offline.nodes.filter(n => n.kind === 'oscillator' && n.frequency.value < 1);
  assert.deepEqual(liveLFOs.map(n => [n.frequency.value, n.startTime - liveBus.origin]),
    offlineLFOs.map(n => [n.frequency.value, n.startTime]));
  const normalize = events => events.map(e => e.map((v, i) => i === 2 ? Math.round((v - liveBus.origin) * 1e8) / 1e8 : v));
  assert.deepEqual(normalize(liveBus.masterGain.gain.events), offline.nodes[0].gain.events);
  const offlineSend = offline.nodes.find(n => n.kind === 'gain' && n.connections.some(to => to.kind === 'delay'));
  assert.deepEqual(normalize(liveBus.reverbSend.gain.events), offlineSend.gain.events);
  offline.reject(Error('test')); await pending;
});

function audioBuffer(channels, sampleRate = 44100) {
  return { numberOfChannels: channels.length, length: channels[0].length, sampleRate,
    getChannelData(channel) { return channels[channel]; },
    copyFromChannel(target, channel, offset) { target.set(channels[channel].subarray(offset, offset + target.length)); }
  };
}

test('worker export produces a valid WAV with original quantization and stereo ordering', async () => {
  const h = harness();
  const left = Float32Array.from([-1, -0.5, -0.25, 0, 0.25, 0.5, 1, 2]);
  const right = Float32Array.from([1, 0.5, 0.25, 0, -0.25, -0.5, -1, -2]);
  const blob = await h.api.bufferToWave(audioBuffer([left, right]));
  const wav = Buffer.from(await blob.arrayBuffer());
  assert.equal(blob.type, 'audio/wav'); assert.equal(wav.length, 44 + 8 * 4);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF'); assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE'); assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 2); assert.equal(wav.readUInt32LE(24), 44100);
  assert.equal(wav.readUInt16LE(34), 16); assert.equal(wav.readUInt32LE(40), 32);
  const actual = Array.from({ length: 16 }, (_, i) => wav.readInt16LE(44 + i * 2));
  assert.deepEqual(actual, [-32768, 32767, -16383, 16383, -8191, 8191, 0, 0, 8191, -8191, 16383, -16383, 32767, -32768, 32767, -32768]);
  assert.equal(left.byteLength, 32); assert.equal(right.byteLength, 32);
  assert.equal(h.workers[0].terminated, true);
});

test('encoding transfers bounded chunks including the final partial chunk', async () => {
  const h = harness(); const frames = 65536 * 2 + 17;
  const channel = new Float32Array(frames); channel[frames - 1] = 1;
  const blob = await h.api.bufferToWave(audioBuffer([channel]));
  const chunks = h.workers[0].messages.filter(m => m.type === 'samples');
  assert.deepEqual(chunks.map(c => [c.offset, c.frames]), [[0, 65536], [65536, 65536], [131072, 17]]);
  assert.equal(blob.size, frames * 2 + 44);
  assert.equal(new DataView(await blob.slice(-2).arrayBuffer()).getInt16(0, true), 32767);
  assert.equal(channel.byteLength, frames * 4);
});

test('encoder failure terminates the worker and allows export to be retried', async () => {
  const h = harness(); await h.api.startFromUI(); h.elements.get('songDuration').value = 'short';
  const pending = h.api.renderWavExport();
  h.contexts[1].resolve(audioBuffer([new Float32Array(0)])); await pending;
  assert.equal(h.workers[0].terminated, true);
  const retry = h.api.renderWavExport();
  h.contexts[2].resolve(audioBuffer([Float32Array.from([0, 0.5, 0])])); await retry;
  assert.equal(h.downloads.length, 1); assert.match(h.downloads[0], /\.wav$/);
});

test('worker startup, runtime, and message failures reject encoding', async () => {
  const h = harness(); const buffer = audioBuffer([new Float32Array(4)]);
  h.sandbox.Worker = class { constructor() { throw Error('blocked worker'); } };
  await assert.rejects(h.api.bufferToWave(buffer), /blocked worker/);
  for (const kind of ['error', 'messageerror']) {
    let terminated = false;
    h.sandbox.Worker = class {
      postMessage() { queueMicrotask(() => this['on' + kind]({ preventDefault() {} })); }
      terminate() { terminated = true; }
    };
    await assert.rejects(h.api.bufferToWave(buffer), /WAV encoder/);
    assert.equal(terminated, true);
  }
});

test('empty and failed recordings release callbacks and report the actual outcome', async () => {
  const h = harness(); await h.api.startFromUI();
  h.api.toggleRecording(); const empty = h.recordings[0];
  empty.state = 'inactive'; empty.onstop();
  assert.equal(h.api.state().isRecording, false);
  assert.equal(empty.onstop, null); assert.equal(empty.ondataavailable, null);
  assert.equal(h.downloads.length, 0);
  assert.equal(h.elements.get('playerStatus').textContent, 'Recording contained no audio');
  h.api.toggleRecording(); const failed = h.recordings[1];
  failed.onerror(); failed.finish('partial');
  assert.equal(h.elements.get('playerStatus').textContent, 'Recording failed; partial audio saved');
  assert.equal(failed.onerror, null); assert.equal(failed.onstop, null);
  assert.equal(await h.blobs[0].text(), 'partial');
  h.Recorder.failStart = true; h.api.toggleRecording();
  assert.equal(h.recordings[2].onstop, null);
});

test('a stalled encoder times out, leaves playback running, and allows export retry', async () => {
  const h = harness(); await h.api.startFromUI(); h.elements.get('songDuration').value = 'short';
  const NativeWorker = h.sandbox.Worker;
  let worker;
  h.sandbox.Worker = class {
    constructor() { worker = this; }
    postMessage() {}
    terminate() { this.terminated = true; }
  };
  const pending = h.api.renderWavExport();
  h.contexts[1].resolve(audioBuffer([new Float32Array(4)]));
  await new Promise(resolve => setImmediate(resolve));
  h.elements.get('songDuration').value = 'infinite';
  h.sandbox.document.hidden = true; h.advance(120);
  assert.equal(worker.terminated, undefined);
  h.sandbox.document.hidden = false; h.advance(31); await pending;
  assert.equal(worker.terminated, true); assert.equal(worker.onmessage, null);
  assert.equal(h.api.state().isPlaying, true);
  h.sandbox.Worker = NativeWorker;
  h.elements.get('songDuration').value = 'short';
  const retry = h.api.renderWavExport();
  h.contexts[2].resolve(audioBuffer([new Float32Array(4)])); await retry;
  assert.equal(h.downloads.length, 1);
});

test('encoder progress renews the watchdog instead of limiting total export time', async () => {
  const h = harness(); let worker;
  h.sandbox.Worker = class {
    constructor() { worker = this; }
    postMessage() {}
    terminate() { this.terminated = true; }
  };
  const pending = h.api.bufferToWave(audioBuffer([new Float32Array(65537)]));
  h.advance(20); worker.onmessage({ data: { type: 'ready' } });
  h.advance(20); worker.onmessage({ data: { type: 'ready' } });
  h.advance(20); worker.onmessage({ data: { type: 'done', blob: new Blob(['wav']) } });
  await pending; assert.equal(worker.terminated, true); assert.equal(h.timers.size, 0);
});

test('disposal removes listeners and prevents late render downloads and stale Play', async () => {
  const h = harness(); h.sandbox.document.dispatch('DOMContentLoaded');
  assert.ok(h.listeners.length > 5);
  await h.api.startFromUI(); h.elements.get('songDuration').value = 'short';
  h.api.toggleRecording(); const recorder = h.recordings[0];
  const pending = h.api.renderWavExport();
  h.sandbox.__OPEN_PLAYER_KILL__(); h.sandbox.__OPEN_PLAYER_KILL__();
  assert.equal(h.listeners.length, 0); assert.equal(recorder.onstop, null);
  assert.equal(h.api.state().audioContext, null); assert.equal(h.api.state().nodes, 0);
  h.contexts[1].resolve(audioBuffer([new Float32Array(4)])); await pending;
  await h.api.startFromUI();
  assert.equal(h.workers.length, 0); assert.equal(h.downloads.length, 0);
  assert.equal(h.contexts.length, 2); assert.equal(h.timers.size, 0);
});

test('disposal cancels active encoding and rejects its pending promise', async () => {
  const h = harness(); let worker;
  h.sandbox.Worker = class {
    constructor() { worker = this; }
    postMessage() {}
    terminate() { this.terminated = true; }
  };
  const pending = h.api.bufferToWave(audioBuffer([new Float32Array(4)]));
  const rejected = assert.rejects(pending, /disposed/);
  h.sandbox.__OPEN_PLAYER_KILL__(); await rejected;
  assert.equal(worker.terminated, true); assert.equal(h.timers.size, 0);
});


test('one moving bank feeds direct sound and pre-reverb, and releases on replacement', async () => {
  const h = harness(); await h.api.startFromUI();
  const ctx = h.contexts[0], first = h.api.state().bus;
  const bands = first.reverbSend.connections.filter(n => n.type === 'bandpass');
  assert.equal(bands.length, 3);
  assert.ok(first.reverbSend.connections.includes(first.reverbPreDelay));
  for (const band of bands) {
    assert.equal(band.Q.value, 3);
    const blend = band.connections[0];
    assert.equal(blend.gain.value, 0.18);
    assert.deepEqual(blend.connections, [first.reverbPreDelay, first.masterGain]);
    assert.ok(!blend.connections.includes(first.reverbSend));
    const modulation = ctx.nodes.find(n => n.connections.includes(band.detune));
    const lfo = ctx.nodes.find(n => n.connections.includes(modulation));
    assert.ok(lfo.frequency.value > 0 && lfo.frequency.value < 0.04);
  }
  const oldNodes = ctx.nodes.slice();
  h.advance(120);
  assert.equal(ctx.nodes.filter(n => n.type === 'bandpass').length, 3);
  h.api.stopAllManual(false); await h.api.startFromUI(); h.advance(0.3);
  assert.ok(bands.every(n => n.disconnected));
  const lfos = oldNodes.filter(n => n.kind === 'oscillator' && n.frequency.value < 1);
  assert.equal(lfos.length, 3);
  assert.ok(lfos.every(n => n.disconnected && Number.isFinite(n.stopTime)));
  assert.equal(h.api.state().bus.masterGain.disconnected, false);
});


test('each bell owns one chance-driven trajectory shared by its partials and both outputs', () => {
  const h = harness(); h.api.setup();
  const {audioContext: ctx, bus} = h.api.state();
  for (let i=0;i<12;i++) h.api.scheduleNote(ctx, bus.masterGain, bus.reverbSend, 220, i*2, 30, 0.4);
  const pans = ctx.nodes.filter(n => n.kind === 'panner');
  assert.equal(pans.length, 12);
  pans.forEach((pan,i) => {
    assert.deepEqual(pan.pan.events[0], ['set', 0, i*2]);
    const ramp = pan.pan.events[1];
    if (ramp) { assert.equal(ramp[2], i*2+30); assert.ok(Math.abs(ramp[1])<=0.22); }
    const level = pan.connections[0];
    assert.equal(level.gain.value, Math.SQRT2);
    assert.deepEqual(level.connections, [bus.masterGain, bus.reverbSend]);
    assert.ok(ctx.nodes.filter(n => n.kind === 'filter' && n.connections.includes(pan)).length >= 2);
  });
  assert.ok(pans.some(p => p.pan.events.length === 1));
  assert.ok(pans.some(p => p.pan.events.length === 2));
  assert.ok(new Set(pans.map(p => p.pan.events[1]?.[1])).size > 2);
  h.advance(31);
  assert.equal(pans[0].disconnected, true);
  assert.equal(pans[1].disconnected, false);
  assert.equal(bus.reverbNode.disconnected, false);
  h.api.stopAllManual(true);
  assert.ok(pans.every(p => p.disconnected)); assert.equal(h.timers.size, 0);
});

test('offline note panners follow note starts and release after render failure', async () => {
  const h = harness(); await h.api.startFromUI(); h.elements.get('songDuration').value = 'short';
  const pending = h.api.renderWavExport(); const ctx = h.contexts[1];
  const pans = ctx.nodes.filter(n => n.kind === 'panner');
  assert.ok(pans.length > 2);
  for (const pan of pans) {
    const start = pan.pan.events[0][2];
    assert.ok(ctx.nodes.some(n => n.kind === 'oscillator' && n.startTime === start));
    assert.equal(pan.pan.events[0][1], 0);
    if (pan.pan.events[1]) assert.ok(pan.pan.events[1][2] > start);
  }
  h.contexts[1].reject(Error('render')); await pending;
  assert.ok(pans.every(n => n.disconnected));
  assert.equal(h.api.state().isPlaying, true);
});


test('failed audio-bus construction releases streams and started resonators before retry', async () => {
  for (const failure of ['convolver', 'resonator']) {
    const h = harness();
    const proto = h.sandbox.AudioContext.prototype;
    const method = failure === 'convolver' ? 'createConvolver' : 'createOscillator';
    const original = proto[method];
    let calls = 0;
    proto[method] = function(...args) {
      if (++calls === (failure === 'convolver' ? 1 : 2)) throw Error('injected allocation failure');
      return original.apply(this, args);
    };
    await h.api.startFromUI();
    const ctx = h.contexts[0];
    assert.equal(h.api.state().isPlaying, false);
    assert.equal(h.api.state().bus, null);
    assert.equal(h.elements.get('songDuration').disabled, false);
    for (const node of ctx.nodes) {
      assert.equal(node.disconnected, true, `${failure}: ${node.kind} must disconnect`);
      if (node.stream) assert.equal(node.stream.getTracks()[0].stopped, true);
      if (node.startTime !== undefined) assert.equal(node.stopTime, ctx.currentTime);
    }
    proto[method] = original;
    await h.api.startFromUI();
    assert.equal(h.api.state().isPlaying, true);
    assert.equal(h.elements.get('songDuration').disabled, true);
    assert.ok(h.api.state().bus);
    h.api.stopAllManual(true);
  }
});


test('failed offline resonator setup stops partial oscillators and leaves export retryable', async () => {
  const h = harness();
  await h.api.startFromUI();
  const liveBus = h.api.state().bus;
  const proto = h.sandbox.OfflineAudioContext.prototype;
  const original = proto.createOscillator;
  let calls = 0;
  proto.createOscillator = function() {
    if (++calls === 2) throw Error('injected offline allocation failure');
    return original.call(this);
  };
  await h.api.renderWavExport();
  const failed = h.contexts[1];
  const oscillators = failed.nodes.filter(n => n.kind === 'oscillator');
  assert.equal(oscillators.length, 1);
  assert.equal(oscillators[0].disconnected, true);
  assert.equal(oscillators[0].stopTime, failed.currentTime);
  assert.equal(h.api.state().bus, liveBus);
  assert.equal(h.api.state().isPlaying, true);
  proto.createOscillator = original;
  const retry = h.api.renderWavExport();
  assert.equal(h.contexts.length, 3);
  assert.equal(typeof h.contexts[2].reject, 'function');
  h.contexts[2].reject(Error('finish test render'));
  await retry;
  h.api.stopAllManual(true);
});


test('clear bell color matches live and export, and new exports trim only final padding', async () => {
  const score={format:'open-modular',version:16,seed:42,tone:121,events:[{time:0,seed:81,performer:'a',notes:[{
    kind:'bell',freq:300,duration:30,volume:0.2,tension:0.12,instability:0.04,
    production:{brightness:0.65,panStart:0,panEnd:0,clearBell:true},
    envelope:{shape:'original',attack:0.01,decay:29.99,curve:'continuous'}
  }]}]};
  const live=modularAudioHarness(), offline=modularAudioHarness();
  await live.sandbox.OpenModularAudio.start(42,16);
  live.sandbox.OpenModularAudio.schedule({...score.events[0],at:2.5});
  const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
  assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
  assert.ok(ctx.nodes.some(n=>n.kind==='filter'&&n.frequency.value===1800));
  const channels=[new Float32Array(ctx.length),new Float32Array(ctx.length)];
  channels[0][100]=0.4;channels[1][40*44100]=0.0002;
  ctx.resolve(audioBuffer(channels));await pending;
  const frames=offline.workers[0].messages.filter(m=>m.type==='samples').reduce((sum,m)=>sum+m.frames,0);
  assert.equal(frames,42*44100+1);
  assert.equal(channels[1][40*44100],Math.fround(0.0002),'the source render remains untouched');
  live.sandbox.OpenModularAudio.stop();live.advance(0.2);
});

test('persistent bell profiles have distinct stable spectra and identical live/export plans',async()=>{
 const {BELL_PROFILES}=require('../modular-core');
 for(let profile=0;profile<BELL_PROFILES.length;profile++){
  const live=modularAudioHarness(),offline=modularAudioHarness();
  const score={format:'open-modular',version:17,seed:42,tone:121,events:[81,95,112].map((seed,i)=>({
   time:i*8,seed,performer:'a',notes:[{kind:'bell',freq:200+i*20,duration:30,volume:0.2,tension:0.12,instability:0.12,
    production:{brightness:0.5,panStart:0,panEnd:0,bellProfile:profile},
    envelope:{shape:'original',attack:0.01,decay:29.99,curve:'continuous'}}]
  }))};
  await live.sandbox.OpenModularAudio.start(42,17);
  for(const e of score.events){
   const before=live.contexts[0].nodes.length;
   assert.ok(live.sandbox.OpenModularAudio.schedule({...e,at:2.5}));
   const nodes=live.contexts[0].nodes.slice(before);
   const mods=nodes.filter(n=>n.kind==='oscillator'&&n.frequency.value===e.notes[0].freq*BELL_PROFILES[profile].ratio);
   assert.equal(mods.length,2);
  }
  // Schedule the same simultaneous test strikes into the export path.
  const simultaneous={...score,events:score.events.map(e=>({...e,time:0}))};
  const pending=offline.sandbox.OpenModularAudio.export(simultaneous),ctx=offline.contexts[0];
  assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
  live.sandbox.OpenModularAudio.stop();live.advance(0.2);
 }
});

test('chord attacks, ongoing FM motion, pan, bass and organ share exact live/export automation',async()=>{
 const core=require('../modular-core');
 const e=new core.BlockEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'infinite',now:0});
 for(let tick=0;tick<400;tick++)e.plan(tick/5);
 const pick=e.events.find(x=>x.notes.some(n=>n.kind==='organ'));
 assert.ok(pick);
 const batch=e.events.filter(x=>x.at===pick.at);
 const score=core.validateScore({format:'open-modular',version:18,seed:42,tone:121,
  events:batch.map(({at,...x})=>({...x,time:0}))});
 const live=modularAudioHarness(),offline=modularAudioHarness();
 await live.sandbox.OpenModularAudio.start(42,18);
 assert.ok(live.sandbox.OpenModularAudio.scheduleBatch(score.events.map(e=>({...e,at:2.5}))));
 const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
 assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
 for(const event of score.events.filter(e=>e.notes[0].kind==='bell')){
  const n=event.notes[0];
  assert.ok(ctx.nodes.some(x=>x.kind==='panner'&&x.pan.events.some(p=>p[1]===n.production.panStart)));
  const starts=ctx.nodes.filter(x=>x.kind==='oscillator'&&Math.abs(x.frequency.value-n.freq)<1);
  assert.ok(starts.every(x=>x.startTime===0&&x.stopTime===n.duration));
 }
 const modGains=ctx.nodes.filter(n=>n.kind==='gain'&&n.connections.some(to=>ctx.nodes.some(o=>o.kind==='oscillator'&&to===o.frequency)));
 assert.ok(modGains.some(n=>n.gain.events.length===4&&n.gain.events.at(-1)[2]===pick.notes[0].duration));
 assert.ok(ctx.length/44100>=pick.notes[0].duration+25);
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 live.sandbox.OpenModularAudio.stop();live.advance(0.2);
});

test('melodic lead bell and separate organ voices retain identical live/export processing and complete overlaps',async()=>{
 const core=require('../modular-core');const e=new core.ScaleLeadOrganEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});e.plan(1);
 const score=core.validateScore(e.snapshot(3));assert.equal(score.events.filter(e=>e.notes[0].kind==='bell').length,1);assert.equal(score.events.filter(e=>e.notes[0].kind==='organ').length,3);
 const live=modularAudioHarness(),offline=modularAudioHarness();await live.sandbox.OpenModularAudio.start(42,23);
 assert.ok(live.sandbox.OpenModularAudio.scheduleBatch(score.events.map(e=>({...e,at:2.5}))));
 const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
 assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
 const organs=score.events.filter(e=>e.notes[0].kind==='organ');
 for(const {notes:[n]} of organs){assert.ok(ctx.nodes.some(x=>x.kind==='panner'&&x.pan.events.some(p=>p[1]===n.production.panStart)));const fundamentals=ctx.nodes.filter(x=>x.kind==='oscillator'&&x.frequency.value===n.freq);assert.ok(fundamentals.length>0);assert.ok(fundamentals.some(x=>x.stopTime===n.duration));}
 const air=ctx.nodes.filter(n=>n.kind==='bufferSource'&&n.loop);assert.equal(air.length,3);assert.equal(new Set(air.map(n=>n.buffer.getChannelData(0)[0])).size,3);
 const shelves=ctx.nodes.filter(n=>n.kind==='filter'&&n.type==='highshelf'&&n.frequency.value===1800);assert.equal(shelves.length,3);assert.ok(shelves.every(n=>n.gain.value===3));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;live.sandbox.OpenModularAudio.stop();
});

for (const version of [25,26]) test(`format-${version} phrase color, swells and sustained voices agree between live and queued export`, async () => {
 const core=require('../modular-core'),Composer=version===25?core.RememberingEnsemble:core.RichPhraseEnsemble,e=new Composer({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});
 for(let i=0;i<650;i++)e.plan(i/5);
 const score=core.validateScore(e.snapshot(130)),live=modularAudioHarness(),offline=modularAudioHarness();
 await live.sandbox.OpenModularAudio.start(42,version);
 for(const event of score.events){
  live.contexts[0].currentTime=event.time;
  live.sandbox.OpenModular.clock=()=>event.time;
  assert.ok(live.sandbox.OpenModularAudio.schedule({...event,at:2.5+event.time}));
 }
 const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
 assert.ok(ctx.suspensions.length>=3);
 const before=ctx.nodes.length;
 for(const boundary of ctx.suspensions){ctx.currentTime=boundary.time;boundary.resolve();await new Promise(resolve=>setImmediate(resolve));}
 assert.ok(ctx.nodes.length>before,'later phrases are scheduled during rendering');
 assert.ok(ctx.nodes.some(n=>n.kind==='oscillator'&&n.frequency.value>10&&n.disconnected),'finished voices are disconnected');
 assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
 assert.ok(score.events.some(e=>e.notes[0].kind==='organ'&&e.notes[0].duration>12));
 assert.ok(score.events.some(e=>e.notes[0].production.strikeColor>.7));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 live.sandbox.OpenModularAudio.stop();
});

test('queued export reports scheduling failure and permits a fresh export', async () => {
 const core=require('../modular-core'),e=new core.RememberingEnsemble({seed:42,tone:121,now:0});
 e.join('w0',{seed:81,length:'short',now:0});for(let i=0;i<650;i++)e.plan(i/5);
 const score=core.validateScore(e.snapshot(130)),h=modularAudioHarness();
 const failed=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 ctx.suspensions[0].reject(Error('suspend failed'));
 await assert.rejects(failed,/suspend failed/);
 const retry=h.sandbox.OpenModularAudio.export(score),fresh=h.contexts[1];
 fresh.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await retry;
});

test('browsers without offline suspension export the same complete phrase score upfront', async () => {
 const core=require('../modular-core'),e=new core.RichPhraseEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});
 for(let i=0;i<650;i++)e.plan(i/5);
 const score=core.validateScore(e.snapshot(130)),fallback=modularAudioHarness(),queued=modularAudioHarness();
 fallback.sandbox.OfflineAudioContext.prototype.suspend=undefined;
 const a=fallback.sandbox.OpenModularAudio.export(score),b=queued.sandbox.OpenModularAudio.export(score);
 const upfront=fallback.contexts[0],ctx=queued.contexts[0];
 assert.equal(upfront.suspensions,undefined);
 for(const boundary of ctx.suspensions){ctx.currentTime=boundary.time;boundary.resolve();await new Promise(resolve=>setImmediate(resolve));}
 assert.deepEqual(voiceControls(upfront),voiceControls(ctx));
 for(const c of[upfront,ctx])c.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));
 await Promise.all([a,b]);
});

test('native hat choke affects every ringing open hat and kit exports deterministically',async()=>{
 const h=modularAudioHarness();const notes=[{kind:'hat',duration:.3,velocity:.8,open:true,choke:.012,pan:.2,cutoff:7500},{kind:'hat',duration:.3,velocity:.25,open:true,choke:.012,pan:.2,cutoff:7500},{kind:'hat',duration:.06,velocity:.9,open:false,choke:.012,pan:.2,cutoff:7500},{kind:'kick',duration:.25,velocity:.35,open:false,choke:.012,pan:0,cutoff:150}];
 const score={format:'open-modular',version:27,seed:42,tone:121,events:notes.map((n,i)=>({time:i*.04,seed:81+i,performer:'w0',notes:[n]}))};
 const p=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 const choked=ctx.nodes.filter(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='cancel'&&e[1]===.08));assert.equal(choked.length,2);
 assert.ok(choked.every(n=>n.gain.events.some(e=>e[0]==='exp'&&e[1]===.0001&&Math.abs(e[2]-.092)<1e-8)));
 assert.equal(ctx.nodes.filter(n=>n.kind==='oscillator'&&n.type==='square').length,18);
 assert.ok(ctx.nodes.some(n=>n.kind==='filter'&&n.frequency.value===150));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await p;
});

test('format-28 hats have quiet stereo taps and a coordinated stop closes their return gains',async()=>{
 const h=modularAudioHarness(),score={format:'open-modular',version:28,seed:42,tone:121,events:[
 {time:0,seed:81,performer:'w0',notes:[{kind:'hat',bpm:120,duration:.2,velocity:.9,accentGain:2.5,open:true,choke:.012,pan:.2,cutoff:11000}]},
 {time:.08,seed:0,performer:'w0',notes:[{kind:'kit-stop',duration:.005}]}]};
 const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 for(const delay of[.25,.5])assert.ok(ctx.nodes.some(n=>n.kind==='delay'&&n.delayTime.value===delay));
 for(const pan of[-.55,.55])assert.ok(ctx.nodes.some(n=>n.kind==='panner'&&n.pan.value===pan));
 for(const level of[.06,.03]){const gain=ctx.nodes.find(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='set'&&e[1]===level&&e[2]===0));assert.ok(gain);assert.ok(gain.gain.events.some(e=>e[0]==='ramp'&&e[1]===.0001&&Math.abs(e[2]-.085)<1e-8));}
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
});

test('808 hats share a metallic bank and choke, with a rounded kick and seeded delay clock',async()=>{
 const h=modularAudioHarness(),score={format:'open-modular',version:30,seed:42,tone:121,events:[
 {time:0,seed:81,performer:'w0',notes:[{kind:'hat',bpm:92,duration:.2,velocity:.9,accentGain:2.5,open:true,choke:.012,pan:.2,cutoff:12000}]},
 {time:.08,seed:82,performer:'w0',notes:[{kind:'hat',bpm:92,duration:.05,velocity:.2,accentGain:1,open:false,choke:.012,pan:.2,cutoff:10000}]},
 {time:.12,seed:83,performer:'w0',notes:[{kind:'kick',bpm:92,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:180}]}]};
 const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 const squares=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.type==='square');
 assert.deepEqual(squares.map(n=>n.frequency.value),[205,304,370,523,541,800,205,304,370,523,541,800]);
 assert.equal(ctx.nodes.filter(n=>n.kind==='bufferSource'&&n.startTime!==undefined).length,0);
 assert.equal(ctx.nodes.filter(n=>n.kind==='filter'&&n.type==='bandpass'&&n.frequency.value===10000).length,2);
 const choked=ctx.nodes.filter(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='cancel'&&e[1]===.08));
 assert.equal(choked.length,1);assert.ok(choked[0].gain.events.some(e=>e[0]==='exp'&&Math.abs(e[2]-.092)<1e-8));
 const kick=ctx.nodes.find(n=>n.kind==='oscillator'&&n.type==='sine'&&n.startTime===.12);
 assert.ok(kick);assert.deepEqual(kick.frequency.events.map(e=>e.slice(0,2)),[['set',150],['exp',58],['exp',48]]);
 assert.ok(Math.abs(kick.stopTime-.54)<1e-8);
 for(const seconds of[30/92,60/92])assert.ok(ctx.nodes.some(n=>n.kind==='delay'&&n.delayTime.value===seconds));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
});

test('bounded groove echoes cross stereo sides, follow each tempo and close with the kit',async()=>{
 const h=modularAudioHarness(),score={format:'open-modular',version:32,seed:42,tone:121,events:[
 {time:0,seed:81,performer:'w0',notes:[{kind:'hat',bpm:92,duration:.2,velocity:.9,accentGain:2.5,open:true,choke:.012,pan:.2,cutoff:12000}]},
 {time:1,seed:82,performer:'w0',notes:[{kind:'hat',bpm:101,duration:.05,velocity:.2,accentGain:1,open:false,choke:.012,pan:.2,cutoff:10000}]},
 {time:1.2,seed:83,performer:'w0',notes:[{kind:'kick',bpm:101,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:360}]},
 {time:1.4,seed:0,performer:'w0',notes:[{kind:'kit-stop',duration:.005}]}]};
 const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 for(const bpm of[92,101])assert.equal(ctx.nodes.filter(n=>n.kind==='delay'&&Math.abs(n.delayTime.value-45/bpm)<1e-10).length,8);
 for(let crossing=0;crossing<8;crossing++){
   const returns=ctx.nodes.filter(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='set'&&e[1]===.24*Math.pow(.38,crossing)));
   assert.equal(returns.length,2);
   for(const n of returns){
     assert.equal(n.connections[0].pan.value,crossing%2?.6:-.6);
     assert.ok(n.gain.events.some(e=>e[0]==='ramp'&&e[1]===.0001&&Math.abs(e[2]-1.405)<1e-8));
   }
 }
 assert.equal(ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1.2).length,6);
 assert.ok(ctx.nodes.some(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='ramp'&&Math.abs(e[1]-.112*.58)<1e-8)));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
});

test('reference bell and organ playback keeps legacy voices with wet-only room motion',async()=>{
 const score=require('./fixtures/reference-score.cjs')(),live=modularAudioHarness(),offline=modularAudioHarness();
 await live.sandbox.OpenModularAudio.start(42,41);
 for(const e of score.events){live.contexts[0].currentTime=e.time;live.sandbox.OpenModular.clock=()=>e.time;assert.ok(live.sandbox.OpenModularAudio.schedule({...e,at:e.time+2.5}));}
 const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
 for(const boundary of ctx.suspensions){ctx.currentTime=boundary.time;boundary.resolve();await new Promise(resolve=>setImmediate(resolve));}
 assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
 const wet=ctx.nodes.filter(n=>n.kind==='convolver').flatMap(n=>n.connections).filter(n=>n.kind==='filter'&&n.type==='lowpass');
 assert.equal(wet.length,1);assert.equal(wet[0].Q.value,-3.1);assert.ok(wet[0].frequency.events.filter(e=>e[0]==='ramp').length>20);
 assert.ok(wet[0].frequency.events.filter(e=>['set','ramp'].includes(e[0])).every(e=>e[1]>=1600&&e[1]<=4500));
 const hats=ctx.nodes.filter(n=>n.kind==='filter'&&n.type==='bandpass'&&n.frequency.value>=9000);
 assert.ok(hats.length);assert.ok(hats.every(n=>n.frequency.value<=11000));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 live.sandbox.OpenModularAudio.stop();live.advance(.2);assert.equal(live.api.state().nodes,0);
});

for(const [name,version] of [['warm',44],['foreground',45],['muted-kick',46],['climate',47],['warm-arc',48],['reference-voicing',49],['gentle-bell',50],['no-ride',52],['bloom',53],['pickup',54],['hat-variation',55]]) test(`${name} study bell and organ playback keeps legacy voices with wet-only room motion`,async()=>{
 const score={...require(`./fixtures/${name}-score.cjs`)(),version},live=modularAudioHarness(),offline=modularAudioHarness();
 await live.sandbox.OpenModularAudio.start(42,version);
 for(const e of score.events){live.contexts[0].currentTime=e.time;live.sandbox.OpenModular.clock=()=>e.time;assert.ok(live.sandbox.OpenModularAudio.schedule({...e,at:e.time+2.5}));}
 const pending=offline.sandbox.OpenModularAudio.export(score),ctx=offline.contexts[0];
 for(const boundary of ctx.suspensions){ctx.currentTime=boundary.time;boundary.resolve();await new Promise(resolve=>setImmediate(resolve));}
 assert.deepEqual(voiceControls(live.contexts[0],2.5),voiceControls(ctx));
 const wet=ctx.nodes.filter(n=>n.kind==='convolver').flatMap(n=>n.connections).filter(n=>n.kind==='filter'&&n.type==='lowpass');
 assert.equal(wet.length,1);assert.equal(wet[0].Q.value,-3.1);assert.ok(wet[0].frequency.events.filter(e=>e[0]==='ramp').length>20);
 assert.ok(wet[0].frequency.events.filter(e=>['set','ramp'].includes(e[0])).every(e=>e[1]>=1600&&e[1]<=4500));
 const hats=ctx.nodes.filter(n=>n.kind==='filter'&&n.type==='bandpass'&&n.frequency.value>=9000);
 assert.ok(hats.length);assert.ok(hats.every(n=>n.frequency.value<=11000));
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 live.sandbox.OpenModularAudio.stop();live.advance(.2);assert.equal(live.api.state().nodes,0);
});

test('format-49 and format-50 organ voices retain the reference registration, envelope and slow effects',async()=>{
 const fixture=require('./fixtures/reference-voicing-score.cjs')(),event=fixture.events.find(e=>e.notes[0].kind==='organ'),renders=[];
 for(const version of [35,49,50]){
  const h=modularAudioHarness(),score={...fixture,version,events:[{...event,time:0}]};
  const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
  renders.push({voices:voiceControls(ctx),lfos:ctx.nodes.filter(n=>n.kind==='oscillator'&&n.frequency.value>0&&n.frequency.value<=.014).map(n=>[n.frequency.value,n.startTime,n.stopTime])});
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
 assert.deepEqual(renders[1],renders[0]);assert.deepEqual(renders[2],renders[0]);assert.equal(renders[1].voices.length,6);
});

test('format-43 kick has deeper filtered body and a short clear transient without changing saved format 42',async()=>{
 for(const version of [42,43]){
 const h=modularAudioHarness(),score={format:'open-modular',version,seed:42,tone:121,events:[{time:1,seed:81,performer:'d',spectralMotion:{seed:42,clock:0,level:0,target:1},notes:[{kind:'kick',bpm:120,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:360}]}]};
 const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 const body=ctx.nodes.find(n=>n.kind==='oscillator'&&n.type==='sine'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===150));
 assert.deepEqual(body.frequency.events.map(e=>e.slice(0,2)),[['set',150],['exp',version===43?52:58],['exp',version===43?42:48]]);
 assert.equal(body.connections[0].frequency.value,version===43?190:360);
 if(version===43){assert.equal(body.connections[0].Q.value,-3.1);const attack=ctx.nodes.find(n=>n.kind==='oscillator'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===800));assert.ok(attack);assert.equal(attack.stopTime,1.012);assert.equal(attack.connections[0].frequency.value,1200);assert.equal(ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1).length,4);}
 else assert.equal(ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1).length,6);
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
});

test('format-44 kick gains body and attack while saved format 43 keeps its level',async()=>{
 const peaks=[];
 for(const version of [43,44]){
 const h=modularAudioHarness(),score={format:'open-modular',version,seed:42,tone:121,events:[{time:1,seed:81,performer:'d',spectralMotion:{seed:42,clock:0,level:0,target:1},notes:[{kind:'kick',bpm:120,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:360}]}]};
 const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 const body=ctx.nodes.find(n=>n.kind==='oscillator'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===150)),amp=body.connections[0].connections[0];
 const peak=amp.gain.events.find(e=>e[0]==='ramp'&&e[2]===1.0015)[1];peaks.push(peak);
 assert.equal(amp.gain.events.some(e=>e[0]==='exp'&&e[2]===1.05&&e[1]===peak*.6),version===44);
 const strike=ctx.nodes.find(n=>n.kind==='oscillator'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===800));
 assert.ok(Math.abs(strike.stopTime-(version===44?1.015:1.012))<1e-10);
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
 assert.ok(Math.abs(peaks[1]/peaks[0]-10**(4/20))<1e-12);
});

test('foreground kit lifts dry attacks independently of echoes, honors mute and bounds short envelopes',async()=>{
 for(const version of [44,45]){
  const h=modularAudioHarness(),score={format:'open-modular',version,seed:42,tone:121,events:[
   {time:0,notes:[{kind:'kit-level',duration:.02,level:1}]},
   {time:1,notes:[{kind:'kick',bpm:120,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:360}]},
   {time:1.5,notes:[{kind:'hat',bpm:120,duration:.005,velocity:.8,accentGain:2.5,open:true,choke:.012,pan:.2,cutoff:12000}]},
   {time:1.502,notes:[{kind:'hat',bpm:120,duration:.05,velocity:.3,accentGain:1,open:false,choke:.012,pan:.2,cutoff:11000}]},
   {time:1.6,notes:[{kind:'kit-level',duration:.02,level:0}]},
   {time:1.7,notes:[{kind:'kit-stop',duration:.005}]}
  ].map((e,i)=>({...e,seed:i,performer:'d',spectralMotion:{seed:42,clock:e.time,level:0,target:1}}))};
  const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
  assert.equal(ctx.nodes.filter(n=>n.kind==='compressor'&&n.threshold.value===-24).length,version===44?1:0);
  const body=ctx.nodes.find(n=>n.kind==='oscillator'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===150));
  assert.equal(body.connections[0].frequency.value,version===45?240:190);
  assert.equal(body.frequency.events.at(-1)[1],42);
  const pan=ctx.nodes.find(n=>n.kind==='panner'&&n.pan.value===.2&&n.connections[0]?.kind==='gain');
  if(version===45){
   assert.ok(ctx.nodes.some(n=>n.kind==='gain'&&n.gain.value===10**(6/20)));
   assert.equal(pan.connections[0].gain.value,10**(14/20));
   const noise=ctx.nodes.filter(n=>n.kind==='bufferSource'&&n.startTime>=1.5);assert.equal(noise.length,2);
   assert.ok(noise.every(n=>n.connections[0].frequency.value===5500));
   const amp=ctx.nodes.find(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='ramp'&&e[2]===1.5015));
   assert.ok(amp.gain.events.some(e=>e[0]==='exp'&&Math.abs(e[2]-1.503)<1e-10));
   assert.ok(amp.gain.events.every(e=>e[0]==='cancel'||Number.isFinite(e[1])));
  }
  for(let i=0;i<8;i++){
   const taps=ctx.nodes.filter(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='set'&&e[1]===.24*.38**i));assert.equal(taps.length,2);
   assert.ok(taps.every(n=>n.gain.events.some(e=>e[0]==='ramp'&&Math.abs(e[2]-1.705)<1e-10)));
  }
  assert.ok(ctx.nodes.some(n=>n.kind==='gain'&&n.gain.events.some(e=>e[0]==='ramp'&&e[1]===0&&e[2]===1.62)));
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
});

test('ride wash survives hat chokes but obeys the common kit cut and releases all nodes',async()=>{
 const h=modularAudioHarness(),score={format:'open-modular',version:45,seed:42,tone:121,events:[
  {time:1,notes:[{kind:'ride',bpm:120,duration:.9,velocity:.4,open:false,choke:.012,pan:-.18,cutoff:8000}]},
  {time:1.1,notes:[{kind:'hat',bpm:120,duration:.05,velocity:.3,open:false,choke:.012,pan:.2,cutoff:10000}]},
  {time:1.4,notes:[{kind:'kit-stop',duration:.005}]}
 ].map((e,i)=>({...e,seed:i,performer:'d',spectralMotion:{seed:42,clock:e.time,level:0,target:1}}))};
 const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
 const ride=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.type==='sine'&&n.startTime===1);assert.equal(ride.length,8);
 const amp=ride[0].connections[0].connections[0].connections[0].connections[0];
 assert.equal(amp.kind,'gain');assert.ok(!amp.gain.events.some(e=>e[0]==='cancel'&&e[1]===1.1));
 assert.ok(amp.gain.events.some(e=>e[0]==='cancel'&&e[1]===1.4));
 assert.ok(amp.gain.events.some(e=>e[0]==='ramp'&&Math.abs(e[2]-1.405)<1e-8));
 assert.equal(ctx.nodes.filter(n=>n.kind==='delay'&&n.delayTime.value===.375).length,8,'only the hat sends to the ping-pong delay');
 ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 assert.ok(ride.every(n=>n.disconnected));
});

test('format-46 damps only the kick body and retains the exact format-45 attack branch',async()=>{
 const attacks=[];
 for(const version of [45,46,47,48,49,50])for(const duration of [.42,.005]){
  const h=modularAudioHarness(),score={format:'open-modular',version,seed:42,tone:121,events:[
   {time:1,seed:81,performer:'d',spectralMotion:{seed:42,clock:0,level:0,target:1},notes:[{kind:'kick',bpm:120,duration,velocity:.58,open:false,choke:.012,pan:0,cutoff:360}]},
   {time:1.1,seed:0,performer:'d',spectralMotion:{seed:42,clock:.1,level:0,target:0},notes:[{kind:'kit-stop',duration:.005}]}
  ]};
  const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
  const body=ctx.nodes.find(n=>n.kind==='oscillator'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===150));
  const low=body.connections[0];assert.equal(low.frequency.value,version>=46?160:240);assert.equal(low.Q.value,-3.1);
  const attack=ctx.nodes.find(n=>n.kind==='oscillator'&&n.frequency.events.some(e=>e[0]==='set'&&e[1]===800));
  const tone=attack.connections[0],touch=tone.connections[0],amp=touch.connections[0];
  if(duration===.42)attacks.push({frequency:attack.frequency.events,stop:attack.stopTime,cutoff:tone.frequency.value,gain:touch.gain.events,amp:amp.gain.events});
  if(version>=46){
   const damper=low.connections[0];assert.equal(damper.connections[0],amp);
   const ramps=damper.gain.events.filter(e=>['set','exp','ramp'].includes(e[0]));
   assert.ok(ramps.every((e,i)=>Number.isFinite(e[1])&&(!i||e[2]>ramps[i-1][2])));
   assert.equal(ramps.at(-1)[1],0);assert.ok(Math.abs(ramps.at(-1)[2]-(1+Math.min(.3,duration)))<1e-8);
   assert.equal(body.frequency.events.at(-1)[1],42);
  }else assert.equal(low.connections[0],amp);
  if(duration===.42)assert.ok(amp.gain.events.some(e=>e[0]==='ramp'&&Math.abs(e[2]-1.105)<1e-8));
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
  assert.ok(ctx.nodes.every(n=>n.kind!=='oscillator'||n.disconnected));
 }
 assert.deepEqual(attacks[0],attacks[1]);assert.deepEqual(attacks[1],attacks[2]);assert.deepEqual(attacks[2],attacks[3]);assert.deepEqual(attacks[3],attacks[4]);
});

test('format-48 shades the static bell filter without changing its pitch, FM or envelope',async()=>{
 const fixture=require('./fixtures/warm-arc-score.cjs')(),event=fixture.events.find(e=>e.notes[0].kind==='bell'),renders=[];
 for(const version of [47,48]){
  const h=modularAudioHarness(),score={...fixture,version,events:[{...event,time:1}]};
  const pending=h.sandbox.OpenModularAudio.export(score),ctx=h.contexts[0];
  const carriers=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1&&n.connections[0]?.connections[0]?.kind==='filter');
  assert.equal(carriers.length,2);
  const filters=carriers.map(n=>n.connections[0].connections[0]);
  assert.ok(filters.every(n=>n.type==='lowpass'&&n.frequency.events.length===0));
  renders.push({cutoffs:filters.map(n=>n.frequency.value),qs:filters.map(n=>n.Q.value),
   oscillators:ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1).map(n=>({frequency:n.frequency.value,automation:n.frequency.events,stop:n.stopTime})),
   gains:ctx.nodes.filter(n=>n.kind==='gain').map(n=>n.gain.events)});
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
 assert.deepEqual(renders[1].cutoffs,renders[0].cutoffs.map(x=>x*.9));
 assert.deepEqual(renders[1].qs,[-3.1,-3.1]);assert.deepEqual(renders[0].qs,[.6,.6]);
 assert.deepEqual(renders[1].oscillators,renders[0].oscillators);assert.deepEqual(renders[1].gains,renders[0].gains);
});

test('format-49 bounds the upper bell spectrum and FM index without a dry-filter sweep',async()=>{
 const fixture=require('./fixtures/reference-voicing-score.cjs')(),original=fixture.events.find(e=>e.notes[0].kind==='bell');
 for(const profile of [2,6]){
  const h=modularAudioHarness(),note={...original.notes[0],freq:415.3,production:{...original.notes[0].production,bellProfile:profile}};
  const pending=h.sandbox.OpenModularAudio.export({...fixture,events:[{...original,time:1,notes:[note]}]}),ctx=h.contexts[0];
  const carriers=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1&&n.connections[0]?.connections[0]?.kind==='filter');
  assert.equal(carriers.length,2);
  for(const carrier of carriers){
   const filter=carrier.connections[0].connections[0];assert.equal(filter.type,'lowpass');assert.equal(filter.Q.value,-3.1);
   assert.equal(filter.frequency.value,1400);assert.equal(filter.frequency.events.length,0);
   const modulation=ctx.nodes.find(n=>n.kind==='gain'&&n.connections.includes(carrier.frequency));assert.ok(modulation);
   assert.equal(modulation.gain.events.length,note.fmEnvelope.length);
   for(let i=0;i<note.fmEnvelope.length;i++)assert.ok(modulation.gain.events[i][1]<=note.freq*.9*note.fmEnvelope[i].level+1e-9);
  }
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
});

test('format-50 removes metallic profiles and renewed FM blooms even from imported bell controls',async()=>{
 const fixture=require('./fixtures/gentle-bell-score.cjs')(),original=fixture.events.find(e=>e.notes[0].kind==='bell');
 for(const profile of [0,1,2,3,4,5,6,7])for(const duration of [.6,7]){
  const h=modularAudioHarness(),note={...original.notes[0],freq:415.3,duration,
   envelope:{shape:'chord-strike',attack:.005,decay:duration-.005,body:.5,release:.1},
   production:{...original.notes[0].production,bellProfile:profile},
   fmEnvelope:[0,.2,.65,1].map((fraction,i)=>({time:duration*fraction,level:[1,3,.2,3][i]}))};
  const pending=h.sandbox.OpenModularAudio.export({...fixture,events:[{...original,time:1,notes:[note]}]}),ctx=h.contexts[0];
  const carriers=ctx.nodes.filter(n=>n.kind==='oscillator'&&n.startTime===1&&n.connections[0]?.connections[0]?.kind==='filter');
  assert.equal(carriers.length,2);
  for(const carrier of carriers){
   const filter=carrier.connections[0].connections[0];
   assert.equal(filter.type,'lowpass');assert.equal(filter.Q.value,-3.1);
   assert.equal(filter.frequency.value,1050);assert.equal(filter.frequency.events.length,0);
   const mod=ctx.nodes.find(n=>n.kind==='gain'&&n.connections.includes(carrier.frequency));assert.ok(mod);
   const oscillator=ctx.nodes.find(n=>n.kind==='oscillator'&&n.connections.includes(mod));
   assert.equal(oscillator.frequency.value,note.freq*2);
   const points=mod.gain.events;assert.equal(points.length,4);
   assert.ok(points[0][1]<=note.freq*.45);
   for(let i=1;i<points.length;i++)assert.ok(points[i][1]<points[i-1][1]);
   assert.ok(points[2][2]<=1.7&&points[2][1]<=note.freq*.45*.08+1e-9);
  }
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
});

test('format-51 restores the exact format-49 bell, organ, bass, drums and room automation',async()=>{
 const fixture=require('./fixtures/no-ride-score.cjs')(),renders=[];
 for(const version of [49,51]){
  const h=modularAudioHarness(),pending=h.sandbox.OpenModularAudio.export({...fixture,version}),ctx=h.contexts[0];
  for(const boundary of ctx.suspensions){ctx.currentTime=boundary.time;boundary.resolve();await new Promise(resolve=>setImmediate(resolve));}
  renders.push({voices:voiceControls(ctx),wet:ctx.nodes.filter(n=>n.kind==='convolver').flatMap(n=>n.connections)
   .filter(n=>n.kind==='filter').map(n=>({type:n.type,q:n.Q.value,frequency:n.frequency.value,automation:n.frequency.events}))});
  ctx.resolve(audioBuffer([new Float32Array(20),new Float32Array(20)]));await pending;
 }
 assert.deepEqual(renders[1],renders[0]);
});
