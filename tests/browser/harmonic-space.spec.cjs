const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

test('restored ensemble retains organ air, filtered E1 fundamentals, headroom, and repeatable full tails', async ({ page }) => {
  test.setTimeout(180000);
  await page.addInitScript(() => {
    window.highpassProbe = [];
    const create = BaseAudioContext.prototype.createBiquadFilter;
    BaseAudioContext.prototype.createBiquadFilter = function(...args) {
      const node = create.apply(this, args); highpassProbe.push(node); return node;
    };
  });
  const bass = volume => ({ kind: 'bass', freq: 41.2034446141, duration: 28, volume,
    tension: 0, instability: 0, production: { brightness: 0.2, panStart: 0, panEnd: 0 },
    envelope: { shape: 'bass-swell', attack: 4, decay: 24 } });
  const organ = [0, 4, 11, 14].map((semi, i) => ({ kind: 'organ', freq: 41.2034446141 * 2 ** (semi / 12),
    duration: 55, volume: 0.0125, tension: 0, instability: 0,
    production: { brightness: 0.2, panStart: -0.35 + i * 0.7 / 3, panEnd: -0.35 + i * 0.7 / 3 },
    envelope: { shape: 'organ-pad', attack: 10, hold: 18, decay: 27 } }));
  const score = { format: 'open-modular', version: 15, seed: 42, tone: 121, events: [
    // A silent bass isolates the quiet organ's measured rise and held chord.
    { time: 2, performer: 'a', seed: 81, notes: [bass(0), ...organ] },
    { time: 40, performer: 'a', seed: 67, notes: [bass(0.22)] }
  ] };
  for (const time of [44, 56]) for (let i = 0; i < 4; i++) score.events.push({
    time, performer: 'w' + i, seed: 81 + i, notes: [{ kind: 'bell',
      freq: 41.2034446141 * 2 ** ([28, 31, 35, 38][i] / 12), duration: 30,
      volume: 0.25, tension: 0.12, instability: 0.12,
      production: { brightness: 0.5, panStart: 0, panEnd: 0 },
      envelope: i === 0 ? { shape: 'original', attack: 0.01, decay: 29.99 } :
        i === 2 ? { shape: 'swell-short', attack: 5, decay: 0.05, curve: 'continuous' } :
        { shape: 'swell-long', attack: i === 1 ? 5 : 2, decay: i === 1 ? 25 : 28, curve: 'continuous' } }]
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const render = async (input = score) => {
    await page.goto('/modular.html?room=organ-render');
    await expect(page.locator('#modularPlay')).toBeEnabled();
    await page.getByText('Keep a performance', { exact: true }).click();
    await page.locator('#loadScore').setInputFiles({ name: 'organ.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(input)) });
    const download = page.waitForEvent('download');
    await page.locator('#exportScore').click();
    return fs.readFile(await (await download).path());
  };
  const before = await render({ ...score, version: 10, tone: 121,
    events: [score.events[0]] });
  const wav = await render(), again = await render(), rate = wav.readUInt32LE(24);
  const response = await page.evaluate(() => highpassProbe.filter(n => n.type === 'highpass' && n.frequency.value < 100).map(n => {
    const magnitude = new Float32Array(3), phase = new Float32Array(3);
    n.getFrequencyResponse(new Float32Array([6, 41.2, 110]), magnitude, phase);
    return { cutoff: n.frequency.value, magnitude: [...magnitude] };
  }));
  expect(response.length).toBe(3 + score.events.reduce((sum, e) => sum + e.notes.length, 0));
  expect(response.slice(0, 3).map(n => n.cutoff)).toEqual([12, 60, 40]);
  for (const filter of response.filter(n => n.cutoff <= 13)) {
    expect(filter.magnitude[0]).toBeLessThan(0.25); // Subsonic rumble is attenuated.
    expect(filter.magnitude[1]).toBeGreaterThan(0.99); // E1 survives each dry stage.
    expect(filter.magnitude[1]).toBeLessThanOrEqual(1);
    expect(filter.magnitude[2]).toBeLessThanOrEqual(1); // No resonant boost.
  }
  expect(again.length).toBe(wav.length);
  let peak = 0, maxDifference = 0, error = 0, energy = 0;
  for (let i = 44; i < wav.length; i += 2) {
    const a = wav.readInt16LE(i), b = again.readInt16LE(i);
    peak = Math.max(peak, Math.abs(a)); maxDifference = Math.max(maxDifference, Math.abs(a - b));
    error += (a - b) ** 2; energy += a ** 2;
  }
  const samples = (wav.length - 44) / 2, duration = samples / (2 * rate);
  const rms = (start, end) => {
    let energy = 0, count = 0;
    for (let i = Math.floor(start * rate); i < Math.floor(end * rate); i++) for (let ch = 0; ch < 2; ch++) {
      const v = wav.readInt16LE(44 + i * 4 + ch * 2); energy += v * v; count++;
    }
    return Math.sqrt(energy / count);
  };
  const measurements = { rise: rms(2.1, 2.5), organ: rms(20, 24), held: rms(27, 29),
    fullEnsemble: rms(44.1, 45), tail: rms(duration - 0.25, duration - 0.001), peak, maxDifference,
    errorRms: Math.sqrt(error / samples), signalRms: Math.sqrt(energy / samples), duration };
  // A two-pole 2 kHz high-pass isolates the air above this low organ's six
  // harmonics. Process from zero so the analysis filter settles before 20 s.
  const airRms = audio => {
    const w = 2 * Math.PI * 2000 / rate, c = Math.cos(w), alpha = Math.sin(w) / Math.SQRT2;
    const b0 = (1 + c) / (2 * (1 + alpha)), b1 = -2 * b0, b2 = b0;
    const a1 = -2 * c / (1 + alpha), a2 = (1 - alpha) / (1 + alpha);
    let energy = 0, samples = 0;
    for (let ch = 0; ch < 2; ch++) {
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < 24 * rate; i++) {
        const x = audio.readInt16LE(44 + i * 4 + ch * 2);
        const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        if (i >= 20 * rate) { energy += y * y; samples++; }
      }
    }
    return Math.sqrt(energy / samples);
  };
  measurements.airBefore = airRms(before); measurements.airNow = airRms(wav);
  console.log('Organ and spectral-room PCM', measurements);
  expect(measurements.organ).toBeGreaterThan(10);
  expect(measurements.organ).toBeGreaterThan(measurements.rise * 5);
  expect(measurements.held).toBeGreaterThan(measurements.organ * 0.4);
  expect(measurements.organ).toBeLessThan(measurements.fullEnsemble * 0.5);
  expect(measurements.airNow).toBeGreaterThan(Math.max(2, measurements.airBefore * 4));
  expect(measurements.airNow).toBeLessThan(measurements.organ * 0.25);
  expect(duration).toBeGreaterThanOrEqual(86 + 25.465);
  expect(measurements.tail).toBeLessThan(2);
  expect(peak).toBeLessThan(32767);
  // Near-DC recursive filters expose a few additional PCM rounding steps in
  // native DSP. Bound peaks to four steps and retain the strict RMS limit.
  expect(maxDifference).toBeLessThanOrEqual(4);
  expect(Math.sqrt(error / samples)).toBeLessThanOrEqual(Math.max(1, Math.sqrt(energy / samples) * 0.0001));
  expect(errors).toEqual([]);
});

test('long-tail scores render extended room sound, sustained bells, overlap headroom, and reproducible WAVs', async ({ page }) => {
  test.setTimeout(120000);
  const bell = (time, shape, attack, duration, freq = 200, performer = 'a') => ({
    time, performer, seed: 81, notes: [{ kind: 'bell', freq, duration, volume: 0.25,
      tension: 0.12, instability: 0.12, production: { brightness: 0.5, panStart: 0, panEnd: 0 },
      envelope: { shape, attack, decay: shape === 'swell-short' ? 0.2 : duration - attack,
        ...(shape === 'original' ? {} : { curve: 'continuous' }) } }]
  });
  const score = { format: 'open-modular', version: 8, seed: 42, tone: 121, events: [
    bell(2, 'swell-short', 5, 9), bell(35, 'swell-long', 5, 60),
    { time: 74, performer: 'a', seed: 67, notes: [{ kind: 'bass', freq: 66, duration: 28,
      volume: 0.22, tension: 0, instability: 0, production: { brightness: 0.2, panStart: 0, panEnd: 0 },
      envelope: { shape: 'bass-swell', attack: 4, decay: 24 } }] }
  ] };
  // Repeated four-note major ninth voicings overlap their own long decays and bass.
  for (const time of [80, 96]) for (let i = 0; i < 4; i++)
    score.events.push(bell(time, 'original', 0.01, 45, 132 * 2 ** ([4, 7, 11, 14][i] / 12), 'w' + i));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const render = async () => {
    await page.goto('/modular.html?room=long-room-render');
    await expect(page.locator('#modularPlay')).toBeEnabled();
    await page.getByText('Keep a performance', { exact: true }).click();
    await page.locator('#loadScore').setInputFiles({ name: 'long-room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(score)) });
    const download = page.waitForEvent('download');
    await page.locator('#exportScore').click();
    return fs.readFile(await (await download).path());
  };
  const wav = await render(), again = await render(), rate = wav.readUInt32LE(24);
  expect(again.length).toBe(wav.length);
  let peak = 0, maxDifference = 0, error = 0, energy = 0;
  for (let i = 44; i < wav.length; i += 2) {
    const a = wav.readInt16LE(i), b = again.readInt16LE(i);
    peak = Math.max(peak, Math.abs(a)); maxDifference = Math.max(maxDifference, Math.abs(a - b));
    error += (a - b) ** 2; energy += a ** 2;
  }
  const samples = (wav.length - 44) / 2, duration = samples / (2 * rate);
  const rms = (start, end) => {
    let energy = 0, count = 0;
    for (let i = Math.floor(start * rate); i < Math.floor(end * rate); i++) for (let ch = 0; ch < 2; ch++) {
      const v = wav.readInt16LE(44 + i * 4 + ch * 2); energy += v * v; count++;
    }
    return Math.sqrt(energy / count);
  };
  const measurements = { roomAfterOldTail: rms(20, 22), sustainedBell: rms(60, 62),
    finalTail: rms(duration - 0.25, duration - 0.001), peak, maxDifference, duration };
  console.log('Long-room PCM', measurements);
  expect(measurements.roomAfterOldTail).toBeGreaterThan(1);
  expect(measurements.sustainedBell).toBeGreaterThan(10);
  expect(duration).toBeGreaterThanOrEqual(141 + 25.465);
  expect(measurements.finalTail).toBeLessThan(2);
  expect(peak).toBeLessThan(32767);
  expect(maxDifference).toBeLessThanOrEqual(2);
  expect(Math.sqrt(error / samples)).toBeLessThanOrEqual(Math.max(1, Math.sqrt(energy / samples) * 0.0001));
  expect(errors).toEqual([]);
});

test('a fifth player participates in shared variable-density blocks without doubled pitches', async ({ context }) => {
  await context.addInitScript(()=>{
    window.blockStates=[];
    const NativeWorker=window.SharedWorker;
    window.SharedWorker=new Proxy(NativeWorker,{construct(Target,args){
      const worker=new Target(...args);
      worker.port.addEventListener('message',({data})=>{if(data.type==='state'&&data.members?.length===5)blockStates.push(data);});
      return worker;
    }});
  });
  const pages=[];
  for(let i=0;i<5;i++){
    const page=await context.newPage();await page.goto('/modular.html?room=resting-quartet');
    await expect(page.locator('#modularPlay')).toBeEnabled();pages.push(page);
  }
  await pages[0].locator('#modularPlay').click();
  for(const page of pages)await expect(page.locator('#ensembleStatus')).toHaveText('5 voices · 121 Hz');
  // Read one conductor snapshot, rather than separate UI reads across a boundary.
  await expect.poll(()=>pages[0].evaluate(()=>blockStates.at(-1)?.members.filter(m=>m.role!=='Resting'&&m.frequency).length??0)).toBeGreaterThanOrEqual(2);
  const state=await pages[0].evaluate(()=>blockStates.at(-1)),active=state.members.filter(m=>m.role!=='Resting'&&m.frequency);
  expect(active.length).toBeLessThanOrEqual(4);
  expect(state.members.filter(m=>m.role==='Resting')).toHaveLength(5-active.length);
  expect(new Set(active.map(m=>((Math.round(12*Math.log2(m.frequency/121))%12)+12)%12)).size).toBe(active.length);
  await pages[0].locator('#modularStop').click();
  for(const page of pages)await expect(page.locator('#modularPlay')).toBeEnabled();
});

test('five-second swells and a warm bass render audible rises, deterministic exports, and complete tails', async ({ page }) => {
  test.setTimeout(90000);
  const bell = (shape, attack, decay, duration, time) => ({ time, seed: 81, performer: 'a', notes: [{
    kind: 'bell', freq: 200, duration, volume: 0.25, tension: 0.12, instability: 0.12,
    production: { brightness: 0.5, panStart: 0, panEnd: 0 },
    envelope: { shape, attack, decay, ...(shape === 'original' ? {} : { curve: 'continuous' }) }
  }] });
  const score = { format: 'open-modular', version: 7, seed: 42, tone: 121, events: [
    bell('original', 0.01, 8.99, 9, 2),
    bell('swell-short', 5, 0.2, 9, 25),
    bell('swell-long', 5, 7, 12, 48),
    { time: 70, seed: 67, performer: 'a', notes: [{ kind: 'bass', freq: 80.75,
      duration: 28, volume: 0.22, tension: 0, instability: 0,
      production: { brightness: 0.2, panStart: 0, panEnd: 0 },
      envelope: { shape: 'bass-swell', attack: 4, decay: 24 } }] }
  ] };
  score.events.push({ ...structuredClone(score.events[3]), time: 110 });
  score.events.at(-1).notes[0].freq = 66;
  // Stress peak overlap: four upper notes of a major ninth over its bass.
  for (let i = 0; i < 4; i++) {
    const upper = bell('original', 0.01, 8.99, 9, 114);
    upper.performer = 'mix' + i;
    upper.notes[0].freq = 132 * 2 ** ([4, 7, 11, 14][i] / 12);
    score.events.push(upper);
  }
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const render = async () => {
    await page.goto('/modular.html?room=long-swell-render');
    await expect(page.locator('#modularPlay')).toBeEnabled();
    await page.getByText('Keep a performance', { exact: true }).click();
    await page.locator('#loadScore').setInputFiles({ name: 'long-swells.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(score)) });
    const download = page.waitForEvent('download');
    await page.locator('#exportScore').click();
    return fs.readFile(await (await download).path());
  };
  const wav = await render(), again = await render();
  expect(again.length).toBe(wav.length);
  let maxDifference = 0, peak = 0, error = 0, energy = 0;
  for (let i = 44; i < wav.length; i += 2) {
    const a = wav.readInt16LE(i), b = again.readInt16LE(i);
    maxDifference = Math.max(maxDifference, Math.abs(a - b));
    peak = Math.max(peak, Math.abs(a)); error += (a-b)**2; energy += a*a;
  }
  const samples = (wav.length - 44) / 2;
  const rmsDifference = Math.sqrt(error / samples), signalRms = Math.sqrt(energy / samples);
  expect(maxDifference).toBeLessThanOrEqual(2);
  expect(rmsDifference).toBeLessThanOrEqual(Math.max(1, signalRms * 0.0001));
  expect(peak).toBeLessThan(32767);
  const rate = wav.readUInt32LE(24), duration = (wav.length-44)/(rate*4);
  const rms = (start, end) => {
    let energy = 0, count = 0;
    for (let i = Math.floor(start*rate); i < Math.floor(end*rate); i++) {
      for (let ch = 0; ch < 2; ch++) { const v = wav.readInt16LE(44+i*4+ch*2); energy += v*v; count++; }
    }
    return Math.sqrt(energy/count);
  };
  const measurements = {
    early: rms(25.2,25.7), middle: rms(26.8,27.2), late: rms(29.5,30),
    reverb: rms(30.5,32), longPeak: rms(52.5,53), longDecay: rms(54,55),
    bassEarly: rms(70.1,70.5), bassRise: rms(72.5,73.5), tail: rms(duration-.25,duration-.001), peak, maxDifference, rmsDifference, signalRms
  };
  console.log('Five-second swell PCM', measurements);
  expect(measurements.middle).toBeGreaterThan(measurements.early*2);
  expect(measurements.late).toBeGreaterThan(measurements.middle*1.2);
  expect(measurements.reverb).toBeGreaterThan(1);
  expect(measurements.longDecay).toBeGreaterThan(measurements.longPeak*.1);
  expect(measurements.bassRise).toBeGreaterThan(measurements.bassEarly*3);
  expect(measurements.tail).toBeLessThan(2);
  expect(errors).toEqual([]);
});
