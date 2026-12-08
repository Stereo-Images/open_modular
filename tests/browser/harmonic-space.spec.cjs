const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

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

test('a fifth player rests while four upper players hold distinct pitches', async ({ context }) => {
  const pages = [];
  for (let i = 0; i < 5; i++) {
    const page = await context.newPage();
    await page.goto('/modular.html?room=resting-quartet');
    await expect(page.locator('#modularPlay')).toBeEnabled();
    await page.locator('#modularPlay').click();
    // Audio startup is asynchronous; confirm join order before adding the next
    // window so this test identifies the fifth member, not the fifth click.
    await expect(page.locator('#ensembleStatus')).toHaveText(
      `${i + 1} ${i === 0 ? 'voice' : 'voices'} · 121 Hz`, { timeout: 10000 });
    pages.push(page);
  }
  await expect(pages[4].locator('#windowStatus')).toHaveText('Resting. This window will take its turn.');
  for (const page of pages) await expect(page.locator('#ensembleStatus')).toHaveText('5 voices · 121 Hz');
  const pitches = [];
  for (const page of pages.slice(0, 4)) {
    await expect(page.locator('#windowStatus')).toHaveText(/· [\d.]+ Hz$/, { timeout: 12000 });
    const status = await page.locator('#windowStatus').textContent();
    pitches.push((Math.round(12 * Math.log2(Number(status.match(/([\d.]+) Hz$/)[1]) / 121)) % 12 + 12) % 12);
  }
  expect(new Set(pitches).size).toBe(4);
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
