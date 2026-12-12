const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const { validateScore } = require('../../modular-core.js');

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    window.modularProbe = { contexts: [], messages: [], starts: [], edges: [], errors: [] };
    window.addEventListener('error', e => modularProbe.errors.push(e.message));
    const NativeContext = window.AudioContext;
    window.AudioContext = new Proxy(NativeContext, {
      construct(Target, args) { const ctx = new Target(...args); modularProbe.contexts.push(ctx); return ctx; }
    });
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(destination, ...args) {
      modularProbe.edges.push({ source: this, destination });
      return connect.call(this, destination, ...args);
    };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(time) {
      if (this.frequency.value > 10) modularProbe.starts.push({ time, frequency: this.frequency.value });
      return start.call(this, time);
    };
    if (window.SharedWorker) {
      const NativeWorker = window.SharedWorker;
      window.SharedWorker = new Proxy(NativeWorker, {
        construct(Target, args) {
          const worker = new Target(...args);
          worker.port.addEventListener('message', e => modularProbe.messages.push(e.data));
          return worker;
        }
      });
    }
  });
});
test.afterEach(async ({ context }, info) => {
  if (info.status === info.expectedStatus) return;
  for (const page of context.pages()) {
    console.log('Modular diagnostic', await page.evaluate(() => ({
      url: location.href, ensemble: document.getElementById('ensembleStatus')?.textContent,
      status: document.getElementById('windowStatus')?.textContent,
      clock: window.OpenModular?.clock(), contexts: window.modularProbe?.contexts.map(c => ({ state: c.state, time: c.currentTime })),
      messages: window.modularProbe?.messages.slice(-8), errors: window.modularProbe?.errors
    })).catch(() => 'Page closed'));
  }
});
async function open(page, room) {
  await page.goto('/modular.html?room=' + room);
  await expect(page.locator('#modularPlay')).toBeEnabled();
  await expect(page.locator('#modularLength option')).toHaveText(['Short','Long']);
}
async function scoreControls(page) { await page.locator('.modular-scores').evaluate(e => e.open = true); }

test('one Play synchronizes four players with the reference bell and organ arrangement', async ({ context }) => {
  const pages=[];
  for(let i=0;i<4;i++){const page=await context.newPage();await open(page,'shared-attacks');pages.push(page);}
  for(const page of pages) expect(await page.evaluate(()=>modularProbe.contexts.length)).toBe(0);
  await pages[0].locator('#modularPlay').click();
  for(const page of pages) await expect(page.locator('#ensembleStatus')).toHaveText('4 voices · 121 Hz');
  await expect.poll(()=>pages[0].evaluate(()=>modularProbe.starts.length)).toBeGreaterThan(0);
  const result=await pages[0].evaluate(()=>{
    const p=modularProbe,batch=p.messages.find(m=>m.type==='events').events;
    const bells=batch.filter(e=>e.notes[0].kind==='bell');
    const organs=batch.filter(e=>e.notes[0].kind==='organ');
    const upper=[...bells,...organs];
    const first=p.starts.filter(n=>Math.abs(n.time-p.starts[0].time)<1e-6);
    const direct=p.edges.filter(e=>e.destination===p.contexts[0].destination);
    const recording=p.edges.filter(e=>e.destination.stream?.getAudioTracks);
    return {bells,organs,upper,first,outputs:direct.length,recording:recording.length,sharedMix:direct[0].source===recording[0].source};
  });
  expect(result.bells).toHaveLength(1);
  expect(result.organs).toHaveLength(3); // The reference opens with a full rootless organ shell.
  expect(new Set(result.upper.map(e=>e.at)).size).toBe(1);
  expect(result.organs[0].notes[0].volume).toBeLessThan(result.bells[0].notes[0].volume);
  expect(result.organs[0].notes[0].envelope.decay).toBe(.45);
  expect(new Set(result.upper.map(e=>((Math.round(12*Math.log2(e.notes[0].freq/121))%12)+12)%12)).size).toBe(4);
  for(const e of result.bells){const n=e.notes[0];
    expect(n.envelope.attack).toBe(.005);
    expect(n.freq).toBeGreaterThanOrEqual(220);
    expect(n.freq).toBeLessThanOrEqual(415.3);
  }
  expect(result.first.length).toBeGreaterThan(0); // Sparse opening starts the shared output.
  expect(result.outputs).toBe(1);expect(result.recording).toBe(1);expect(result.sharedMix).toBe(true);
  for(const page of pages.slice(1)) expect(await page.evaluate(()=>modularProbe.contexts.length)).toBe(0);
  await expect(pages[0].locator('#audioHostStatus')).toContainText('Keep it open');
  await pages[2].locator('#modularStop').click();
  for(const page of pages)await expect(page.locator('#ensembleStatus')).toHaveText('Ready for a voice.');
});

test('repeated Open clicks launch distinct silent players in one room and keep the launcher available', async ({ page }) => {
  await page.goto('/?room=launcher-ensemble');
  const launch = page.getByRole('button', { name: 'Open', exact: true });
  const players = [];
  for (let i = 0; i < 2; i++) {
    const opened = page.waitForEvent('popup');
    await launch.click();
    const player = await opened;
    players.push(player);
    await expect(player).toHaveURL('/modular.html?room=launcher-ensemble');
    await expect(player.locator('#modularPlay')).toBeEnabled();
    await expect(player.locator('#modularTone')).toHaveAttribute('min', '110');
    await expect(player.locator('#modularTone')).toHaveAttribute('max', '200');
    await expect(player.locator('#modularTone')).toHaveAttribute('step', '1');
    expect(await player.evaluate(() => modularProbe.contexts.length)).toBe(0);
    expect(await player.evaluate(() => window.opener)).toBe(null);
    await expect(player.getByRole('link', { name: 'Open page' })).toHaveAttribute('href', /index\.html\?room=launcher-ensemble$/);
  }
  expect(players[0]).not.toBe(players[1]);
  await expect(page).toHaveURL('/?room=launcher-ensemble');
  expect(await page.evaluate(() => modularProbe.contexts.length)).toBe(0);
  await players[0].locator('#modularTone').fill('155');
  await players[0].locator('#modularPlay').click();
  await expect(players[1].locator('#modularTone')).toHaveValue('155');
  for (const player of players) await expect(player.locator('#ensembleStatus')).toHaveText('2 voices · 155 Hz');
});

test('a blocked Open pop-up keeps the launcher and offers a working player link', async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await page.goto('/?room=blocked-launch');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page).toHaveURL('/?room=blocked-launch');
  await expect(page.locator('#popupHelp')).toBeVisible();
  const fallback = page.getByRole('link', { name: 'Open a player in a new tab' });
  const opened = page.waitForEvent('popup');
  await fallback.click();
  const player = await opened;
  await expect(player).toHaveURL('/modular.html?room=blocked-launch');
  await expect(player.locator('#modularPlay')).toBeEnabled();
  expect(await player.evaluate(() => modularProbe.contexts.length)).toBe(0);
});

test('the simple Open page fits a narrow screen and supports keyboard launching', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  const launch = page.getByRole('button', { name: 'Open', exact: true });
  await expect(launch).toBeFocused();
  await expect(launch).toHaveCSS('outline-style', 'solid');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const opened = page.waitForEvent('popup');
  await page.keyboard.press('Enter');
  await expect((await opened).locator('#modularPlay')).toBeEnabled();
});

test('player lengths stay independent and non-host windows can leave or join at chord boundaries', async ({ page, context }) => {
  await open(page,'trio');await page.locator('#modularLength').selectOption('short');
  const second=await context.newPage();await open(second,'trio');await second.locator('#modularLength').selectOption('long');
  const third=await context.newPage();
  // A replacement worker can report its idle state without the old stop message.
  await third.addInitScript(()=>{
    const NativeWorker=window.SharedWorker;
    window.SharedWorker=new Proxy(NativeWorker,{construct(Target,args){
      const worker=new Target(...args);
      worker.port.addEventListener('message',event=>{if(event.data.type==='groupStopped')event.stopImmediatePropagation();});
      return worker;
    }});
  });
  await open(third,'trio');
  await page.locator('#modularPlay').click();
  for(const p of [page,second,third])await expect(p.locator('#ensembleStatus')).toHaveText('3 voices · 121 Hz');
  const state=await page.evaluate(()=>modularProbe.messages.filter(m=>m.type==='state').at(-1));
  expect(state.members.map(m=>m.length)).toEqual(['short','long','short']);
  await second.close();await expect(third.locator('#ensembleStatus')).toHaveText('2 voices · 121 Hz');
  const count=await page.evaluate(()=>modularProbe.starts.length);
  await expect.poll(()=>page.evaluate(()=>modularProbe.starts.length),{timeout:40000}).toBeGreaterThan(count);
  const fourth=await context.newPage();await fourth.goto('/modular.html?room=trio');
  await expect(fourth.locator('#ensembleStatus')).toHaveText('3 voices · 121 Hz');
  await expect(fourth.locator('#modularLength')).toHaveValue('short');
  expect(await fourth.evaluate(()=>modularProbe.contexts.length)).toBe(0);
  await page.close();
  await expect(third.locator('#ensembleStatus')).toHaveText('Ready for a voice.');
  await expect(third.locator('#windowStatus')).toContainText('audio window');
  await third.locator('#modularPlay').click();
  await expect(third.locator('#ensembleStatus')).toHaveText('2 voices · 121 Hz');
  await expect.poll(()=>third.evaluate(()=>modularProbe.starts.length)).toBeGreaterThan(0);
  await third.locator('#modularStop').click();
});

for (const length of ['short', 'long']) test(`new windows inherit ${length}, and stopped windows retain manual choices`, async ({ page, context }) => {
  await open(page, 'inherit-' + length);
  await page.locator('#modularLength').selectOption(length);
  await page.locator('#modularPlay').click();
  // AudioContext.resume can be slower in Firefox. A window opened before the
  // group starts is an existing manual participant, not a later inherited one.
  await expect(page.locator('#ensembleStatus')).toHaveText('1 voice · 121 Hz');
  const second = await context.newPage();
  await second.goto('/modular.html?room=inherit-' + length);
  await expect(second.locator('#ensembleStatus')).toHaveText('2 voices · 121 Hz');
  await expect(second.locator('#modularLength')).toHaveValue(length);
  await expect(second.locator('#modularLength')).toBeDisabled();
  const joined = await page.evaluate(() => modularProbe.messages.filter(m => m.type === 'state').at(-1));
  expect(joined.members.map(m => m.length)).toEqual([length, length]);
  await page.locator('#modularStop').click();
  await expect(second.locator('#modularLength')).toBeEnabled();
  const override = length === 'short' ? 'long' : 'short';
  await second.locator('#modularLength').selectOption(override);
  const third = await context.newPage();
  await open(third, 'inherit-' + length);
  await expect(third.locator('#modularLength')).toHaveValue(length);
  await page.locator('#modularPlay').click();
  await expect(second.locator('#modularLength')).toHaveValue(override);
  const replayed = await page.evaluate(() => modularProbe.messages.filter(m => m.type === 'state').at(-1));
  expect(replayed.members.map(m => m.length)).toEqual([length, override, length]);
  await page.locator('#modularStop').click();
});

test('saved scores contain every voice, replay independently, and export real non-silent WAV audio', async ({ page, context }) => {
  test.setTimeout(90000);
  await open(page, 'score');
  await page.locator('#modularPlay').click();
  const second = await context.newPage();
  await second.goto('/modular.html?room=score');
  await expect.poll(() => page.evaluate(() => {
    const now = OpenModular.clock();
    return new Set(modularProbe.messages.filter(m => m.type === 'event' && m.event.at <= now).map(m => m.event.performer)).size;
  }), { timeout: 30000 }).toBe(2); // Sparse opening lets lead ownership rotate before both voices sound.
  await scoreControls(page);
  await expect(page.locator('#saveScore')).toBeEnabled();
  const downloaded = page.waitForEvent('download');
  await page.locator('#saveScore').click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toMatch(/^open-modular-.*\.json$/);
  const score = validateScore(JSON.parse(await fs.readFile(await file.path(), 'utf8')));
  expect(new Set(score.events.map(e => e.performer)).size).toBe(2);
  await page.locator('#modularStop').click();
  await page.locator('#loadScore').setInputFiles({ name: 'ensemble.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(score)) });
  await expect(page.locator('#loadedScoreStatus')).toContainText('2 voices');
  await page.locator('#replayScore').click();
  await expect(page.locator('#windowStatus')).toContainText('Playing the loaded ensemble');
  await expect(second.locator('#ensembleStatus')).toHaveText('Ready for a voice.');
  const wavDownload = page.waitForEvent('download');
  await page.locator('#exportScore').click();
  const wavFile = await wavDownload;
  expect(wavFile.suggestedFilename()).toMatch(/^open-modular-.*\.wav$/);
  const wav = await fs.readFile(await wavFile.path());
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
  expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
  expect(wav.readUInt32LE(24)).toBe(44100);
  expect(wav.length).toBeGreaterThan(44100 * 4 * 20);
  let energy = 0;
  for (let i = 44; i < wav.length; i += 128) energy += Math.abs(wav.readInt16LE(i));
  expect(energy).toBeGreaterThan(10000);
  expect(await page.evaluate(() => modularProbe.errors)).toEqual([]);
});

test('full performance button downloads a complete melodic WAV and a reusable generated score', async ({ page, context }) => {
  test.setTimeout(1800000);
  const players = [page];
  for (let i = 1; i < 4; i++) players.push(await context.newPage());
  for (const player of players) {
    await open(player, 'full-melodic-export');
    await player.locator('#modularLength').selectOption('short');
  }
  const drummer=await context.newPage();await drummer.goto('/modular.html?room=full-melodic-export&role=drummer');
  await expect(drummer.locator('#drummerControls')).toBeVisible();
  await page.locator('#modularPlay').click();
  const exporter = players[1];
  await scoreControls(exporter);
  await expect(exporter.locator('#exportEnsemble')).toBeEnabled();
  let downloading = exporter.waitForEvent('download');
  await exporter.locator('#exportEnsemble').click();
  // Export owns its recipe and must finish independently of live playback.
  await page.locator('#modularStop').click();
  const wavFile = await downloading;
  expect(wavFile.suggestedFilename()).toMatch(/\.wav$/);
  const wav = await fs.readFile(await wavFile.path());
  await expect(exporter.locator('#loadedScoreStatus')).toContainText('Generated full performance');
  await expect(exporter.locator('#exportScore')).toBeEnabled();
  downloading = exporter.waitForEvent('download');
  await exporter.locator('#saveLoadedScore').click();
  const scoreFile = await downloading;
  const scoreBytes = await fs.readFile(await scoreFile.path());
  const score = validateScore(JSON.parse(scoreBytes.toString('utf8')));
  expect(score.version).toBe(55);
  expect(new Set(score.events.map(e => e.performer)).size).toBe(5);
  const kinds = new Set(score.events.flatMap(e => e.notes.map(n => n.kind)));
  expect(kinds.has('ride')).toBe(false);
  for (const kind of ['bell', 'organ', 'bass', 'kick', 'hat']) expect(kinds.has(kind)).toBe(true);
  for (const kind of kinds) expect(['bell', 'organ', 'bass', 'kick', 'hat', 'snare', 'ride', 'kit-stop', 'kit-level']).toContain(kind);
  // The final figure leaves a breath while the accompaniment finishes its hold.
  expect(Math.max(...score.events.map(e => e.time + e.notes[0].duration))).toBeGreaterThanOrEqual(100);
  let last, repeated = 0;
  for (const event of score.events.filter(e => e.notes[0].kind === 'bell')) {
    const f = event.notes[0].freq;
    repeated = f === last ? repeated + 1 : 1; last = f;
    expect(repeated).toBeLessThanOrEqual(4);
  }
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
  expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
  expect(wav.readUInt16LE(22)).toBe(2);
  expect(wav.readUInt32LE(24)).toBe(44100);
  expect(wav.readUInt16LE(34)).toBe(16);
  const duration = (wav.length - 44) / (44100 * 4);
  expect(duration).toBeGreaterThanOrEqual(120);
  expect(duration).toBeLessThanOrEqual(180);
  const dryEnd = Math.max(...score.events.flatMap(e => e.notes.map(n => e.time + n.duration)));
  expect(duration).toBeGreaterThanOrEqual(dryEnd + 2);
  expect(duration).toBeLessThanOrEqual(dryEnd + 25.466);
  let peak = 0, endpoint = 0;
  for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  for (let i = wav.length - 400; i < wav.length; i += 2) endpoint = Math.max(endpoint, Math.abs(wav.readInt16LE(i)));
  expect(peak).toBeGreaterThan(500); expect(peak).toBeLessThan(32767);
  expect(endpoint).toBeLessThanOrEqual(4);
  await exporter.reload();
  await scoreControls(exporter);
  await exporter.locator('#loadScore').setInputFiles({ name: 'generated.json', mimeType: 'application/json', buffer: scoreBytes });
  await expect(exporter.locator('#replayScore')).toBeEnabled();
  await exporter.locator('#replayScore').click();
  await expect(exporter.locator('#windowStatus')).toContainText('Playing the loaded ensemble');
  downloading = exporter.waitForEvent('download');
  await exporter.locator('#exportScore').click();
  const again = await fs.readFile(await (await downloading).path());
  expect(again.length).toBe(wav.length);
  let maxDifference = 0;
  for (let i = 44; i < wav.length; i += 2) maxDifference = Math.max(maxDifference, Math.abs(wav.readInt16LE(i) - again.readInt16LE(i)));
  if(maxDifference>3)for(const [name,body] of [['first.wav',wav],['again.wav',again],['score.json',scoreBytes]])
    await test.info().attach(name,{body,contentType:name.endsWith('.wav')?'audio/wav':'application/json'});
  expect(maxDifference).toBeLessThanOrEqual(3);
  for (const player of players) expect(await player.evaluate(() => modularProbe.errors)).toEqual([]);
  console.log('Full melodic WAV', { duration, dryEnd, peak, endpoint, maxDifference, events: score.events.length });
});

test('Stop during startup cancels joining; a paused audio context leaves the ensemble', async ({ page, context }) => {
  await open(page, 'lifecycle');
  await page.evaluate(() => {
    document.getElementById('modularPlay').click();
    document.getElementById('modularStop').click();
  });
  await expect(page.locator('#modularPlay')).toBeEnabled();
  await expect(page.locator('#ensembleStatus')).toHaveText('Ready for a voice.');
  await page.locator('#modularPlay').click();
  const second = await context.newPage();
  await second.goto('/modular.html?room=lifecycle');
  await expect(second.locator('#ensembleStatus')).toContainText('2 voices');
  await page.evaluate(() => modularProbe.contexts[0].suspend());
  await expect(page.locator('#windowStatus')).toContainText('Audio paused');
  await expect(second.locator('#ensembleStatus')).toHaveText('Ready for a voice.');
  await page.locator('#modularPlay').click();
  await expect(second.locator('#ensembleStatus')).toContainText('2 voices');
});

test('room names isolate ensembles and blocked popups offer a usable link', async ({ page, context }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await open(page, 'separate-a');
  await page.locator('#modularTone').fill('110');
  await page.locator('#modularPlay').click();
  const second = await context.newPage();
  await open(second, 'separate-b');
  await second.locator('#modularTone').fill('200');
  await second.locator('#modularPlay').click();
  await expect(page.locator('#ensembleStatus')).toHaveText('1 voice · 110 Hz');
  await expect(second.locator('#ensembleStatus')).toHaveText('1 voice · 200 Hz');
  await page.locator('#addWindow').click();
  await expect(page.locator('#popupFallback')).toBeVisible();
  await expect(page.locator('#popupFallback')).toHaveAttribute('href', /modular\.html\?room=separate-a$/);
});

test('unsupported browsers fail clearly; malformed scores stay silent; narrow layout fits', async ({ page }) => {
  await page.addInitScript(() => { delete window.SharedWorker; });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/modular.html');
  await expect(page.locator('#windowStatus')).toContainText('supported desktop browser');
  await expect(page.locator('#modularPlay')).toBeDisabled();
  await scoreControls(page);
  await page.locator('#loadScore').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":99}') });
  await expect(page.locator('#loadedScoreStatus')).toContainText('Could not load');
  await expect(page.locator('#replayScore')).toBeDisabled();
  expect(await page.evaluate(() => modularProbe.contexts.length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(page.getByRole('link', { name: 'Open page' })).toBeVisible();
});

test('saved production renders left/right placement and contrasting bright/dark attacks in native WAV audio', async ({ page }) => {
  const score = { format: 'open-modular', version: 2, seed: 42, tone: 200,
    events: [[0, -0.5, 0.78], [20, 0.5, 0.2]].map(([time, pan, brightness], i) => ({
      time, seed: 81, performer: `w${i + 1}`, notes: [{ kind: 'bell', freq: 200,
        duration: 8, volume: 0.25, tension: 0.12, instability: 0.12,
        production: { panStart: pan, panEnd: pan, brightness } }]
    })) };
  await open(page, 'production');
  await scoreControls(page);
  await page.locator('#loadScore').setInputFiles({ name: 'production.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(score)) });
  await expect(page.locator('#exportScore')).toBeEnabled();
  const download = page.waitForEvent('download');
  await page.locator('#exportScore').click();
  const wav = await fs.readFile(await (await download).path());
  const rate = wav.readUInt32LE(24);
  function attack(at) {
    let left = 0, right = 0, mono = 0, difference = 0, previous = 0;
    // First 30–250 ms: direct strike and early room response, before the FM settles.
    for (let i = Math.floor((at + 0.03) * rate); i < (at + 0.25) * rate; i++) {
      const l = wav.readInt16LE(44 + i * 4) / 32768, r = wav.readInt16LE(46 + i * 4) / 32768;
      const sum = l + r;
      left += l * l; right += r * r; mono += sum * sum;
      if (previous) difference += (sum - previous) ** 2;
      previous = sum;
    }
    return { left, right, highFrequencyProxy: difference / mono };
  }
  const bright = attack(0), dark = attack(20);
  console.log('Modular production PCM', { bright, dark });
  expect(bright.left).toBeGreaterThan(bright.right * 1.5);
  expect(dark.right).toBeGreaterThan(dark.left * 1.5);
  // Normalized sample-to-sample energy measures high-frequency emphasis, not loudness.
  expect(bright.highFrequencyProxy).toBeGreaterThan(dark.highFrequencyProxy * 1.2);
});

test('three envelope shapes render reproducibly across reload with slow onsets and complete reverb tails', async ({ page }) => {
  test.setTimeout(90000);
  const score = { format: 'open-modular', version: 5, seed: 42, tone: 200,
    events: [
      { shape: 'original', attack: 0.01, decay: 8.99 },
      { shape: 'swell-short', attack: 1, decay: 0.05 },
      { shape: 'swell-long', attack: 1, decay: 8 }
    ].map((envelope, i) => ({ time: 2 + i * 35, seed: 81, performer: 'a', notes: [{
      kind: 'bell', freq: 200, duration: 9, volume: 0.25, tension: 0.12, instability: 0.12,
      production: { brightness: 0.5, panStart: 0, panEnd: 0 }, envelope
    }] })) };
  const render = async () => {
    await open(page, 'envelope-render');
    await scoreControls(page);
    await page.locator('#loadScore').setInputFiles({ name: 'envelopes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(score)) });
    const downloading = page.waitForEvent('download');
    await page.locator('#exportScore').click();
    return fs.readFile(await (await downloading).path());
  };
  const wav = await render();
  await page.reload();
  const again = await render();
  expect(again.length).toBe(wav.length);
  let maxDifference = 0, squareError = 0, signal = 0;
  for (let i = 44; i < wav.length; i += 2) {
    const a = wav.readInt16LE(i), b = again.readInt16LE(i);
    maxDifference = Math.max(maxDifference, Math.abs(a - b));
    squareError += (a - b) ** 2; signal += a * a;
  }
  const samples = (wav.length - 44) / 2;
  const rmsDifference = Math.sqrt(squareError / samples);
  const signalRms = Math.sqrt(signal / samples);
  // Sparse, quiet scores need an absolute quantization floor: one 16-bit
  // step RMS, while retaining the two-step bound on every individual sample.
  expect(maxDifference).toBeLessThanOrEqual(2);
  expect(rmsDifference).toBeLessThanOrEqual(Math.max(1, signalRms * 0.0001));
  const rate = wav.readUInt32LE(24), duration = (wav.length - 44) / (4 * rate);
  const rms = (start, end) => {
    let sum = 0, count = 0;
    for (let i = Math.floor(start * rate); i < Math.floor(end * rate); i++) {
      for (let ch = 0; ch < 2; ch++) { const v = wav.readInt16LE(44 + 4 * i + ch * 2); sum += v * v; count++; }
    }
    return Math.sqrt(sum / count);
  };
  const originalOnset = rms(2.03, 2.2);
  const slowOnset = rms(37.03, 37.2), swellPeak = rms(37.8, 38.02);
  const shortTail = rms(38.3, 39), longBody = rms(73.5, 74);
  const finalTail = rms(duration - 0.25, duration - 0.001);
  console.log('Envelope PCM', { originalOnset, slowOnset, swellPeak, shortTail, longBody, finalTail, maxDifference, rmsDifference, signalRms });
  expect(originalOnset).toBeGreaterThan(slowOnset * 5);
  expect(swellPeak).toBeGreaterThan(slowOnset * 5);
  expect(shortTail).toBeGreaterThan(1); // Reverb survives the quick source fade.
  expect(longBody).toBeGreaterThan(shortTail * 1.5);
  expect(finalTail).toBeLessThan(2);
  expect(await page.evaluate(() => modularProbe.errors)).toEqual([]);
});

for (const version of [16,17]) test(`clear upper bells export with preserved sound and a quiet trimmed endpoint v${version}`, async ({page}) => {
  test.setTimeout(90000);
  await open(page,'clear-export');
  const score={format:'open-modular',version,seed:42,tone:121,events:[{time:0,seed:81,performer:'a',notes:[{
    kind:'bell',freq:300,duration:30,volume:0.2,tension:0.12,instability:0.04,
    production:{brightness:0.65,panStart:0,panEnd:0,clearBell:true,bellProfile:version>=17?3:undefined},
    envelope:{shape:'original',attack:0.01,decay:29.99,curve:'continuous'}
  }]}]};
  const download=page.waitForEvent('download');
  await page.evaluate(score=>window.OpenModularAudio.export(score),score);
  const wav=await fs.readFile(await(await download).path());
  const rate=wav.readUInt32LE(24),frames=(wav.length-44)/4;
  expect(frames/rate).toBeGreaterThanOrEqual(32);
  expect(frames/rate).toBeLessThanOrEqual(55.466);
  let peak=0;for(let i=44;i<wav.length;i+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(i)));
  expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);
  let ending=0;for(let i=wav.length-400;i<wav.length;i+=2)ending=Math.max(ending,Math.abs(wav.readInt16LE(i)));
  expect(ending).toBeLessThanOrEqual(4);
  expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
});

test('melodic lead bell and organ blocks export evolving stereo audio reproducibly with complete quiet tails',async({page})=>{
 test.setTimeout(120000);
 const {ScaleLeadOrganEnsemble}=require('../../modular-core');
 const e=new ScaleLeadOrganEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'infinite',now:0});
 for(let tick=0;tick<150;tick++)e.plan(tick/5);
 const score=validateScore(e.snapshot(30));
 const render=async()=>{
  await open(page,'block-export');
  const download=page.waitForEvent('download');
  await page.evaluate(score=>OpenModularAudio.export(score),score);
  return fs.readFile(await(await download).path());
 };
 const wav=await render();await page.reload();const again=await render();
 expect(again.length).toBe(wav.length);
 let peak=0,error=0,stereo=0,signal=0,maxDifference=0;
 for(let i=44;i<wav.length;i+=2){const a=wav.readInt16LE(i),b=again.readInt16LE(i);peak=Math.max(peak,Math.abs(a));error+=(a-b)**2;signal+=a*a;maxDifference=Math.max(maxDifference,Math.abs(a-b));}
 for(let i=44;i<wav.length;i+=4)stereo+=(wav.readInt16LE(i)-wav.readInt16LE(i+2))**2;
 const samples=(wav.length-44)/2,rate=wav.readUInt32LE(24),duration=(wav.length-44)/(rate*4);
 const dryEnd=Math.max(...score.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
 expect(peak).toBeGreaterThan(500);expect(peak).toBeLessThan(32767);
 expect(stereo).toBeGreaterThan(signal*0.01);
 expect(maxDifference).toBeLessThanOrEqual(3);
 expect(Math.sqrt(error/samples)).toBeLessThanOrEqual(Math.max(1,Math.sqrt(signal/samples)*0.0001));
 expect(duration).toBeGreaterThanOrEqual(dryEnd+2);expect(duration).toBeLessThanOrEqual(dryEnd+25.466);
 let endpoint=0;for(let i=wav.length-400;i<wav.length;i+=2)endpoint=Math.max(endpoint,Math.abs(wav.readInt16LE(i)));
 expect(endpoint).toBeLessThanOrEqual(4);
 expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
 console.log('Chord block PCM',{peak,duration,dryEnd,maxDifference,stereoRatio:stereo/signal});
});

test('phrase exports preserve long holds and the continuous room across render batches', async ({ page }) => {
  test.setTimeout(180000);
  const { RememberingEnsemble } = require('../../modular-core');
  const e = new RememberingEnsemble({ seed: 42, tone: 121, now: 0 });
  for (let i = 0; i < 4; i++) e.join('w' + i, { seed: 81 + i * 136, length: 'short', now: 0 });
  for (let tick = 0; tick < 220; tick++) e.plan(tick / 5);
  const score = validateScore(e.snapshot(44));
  expect(score.events.some(e => e.notes[0].kind === 'organ' && e.time < 25 && e.time + e.notes[0].duration > 25)).toBe(true);
  const render = async () => {
    await open(page, 'phrase-export');
    const download = page.waitForEvent('download');
    await page.evaluate(score => OpenModularAudio.export(score), score);
    return fs.readFile(await (await download).path());
  };
  const queued = await render();
  const source = await fs.readFile(require.resolve('../../player.js'), 'utf8');
  const marker = 'if (sessionSnapshot.modular && sessionSnapshot.version >= 25 && typeof offlineCtx.suspend === "function" && typeof offlineCtx.resume === "function") {';
  expect(source.includes(marker)).toBe(true);
  await page.route('**/player.js*', route => route.fulfill({ contentType: 'text/javascript', body: source.replace(marker, 'if (false) {') }));
  const upfront = await render();
  expect(queued.length).toBe(upfront.length);
  let difference = 0, peak = 0, signal = 0, stereo = 0, error = 0;
  for (let i = 44; i < queued.length; i += 2) {
    const a = queued.readInt16LE(i), b = upfront.readInt16LE(i);
    difference = Math.max(difference, Math.abs(a - b)); peak = Math.max(peak, Math.abs(a)); signal += a * a; error += (a - b) ** 2;
  }
  for (let i = 44; i < queued.length; i += 4) stereo += (queued.readInt16LE(i) - queued.readInt16LE(i + 2)) ** 2;
  // WebKit's graph-building paths can differ by four PCM steps at individual
  // samples; the total RMS difference must still stay below one PCM step.
  expect(difference).toBeLessThanOrEqual(4);
  expect(Math.sqrt(error / ((queued.length - 44) / 2))).toBeLessThanOrEqual(1);
  expect(peak).toBeGreaterThan(500); expect(peak).toBeLessThan(32767);
  expect(stereo).toBeGreaterThan(signal * .01);
  const dryEnd = Math.max(...score.events.map(e => e.time + e.notes[0].duration));
  const duration = (queued.length - 44) / (44100 * 4);
  expect(duration).toBeGreaterThanOrEqual(dryEnd + 2);
  let endpoint = 0;
  for (let i = queued.length - 400; i < queued.length; i += 2) endpoint = Math.max(endpoint, Math.abs(queued.readInt16LE(i)));
  expect(endpoint).toBeLessThanOrEqual(4);
  expect(await page.evaluate(() => modularProbe.errors)).toEqual([]);
  console.log('Phrase export PCM', { difference, peak, duration, dryEnd, endpoint });
});

function granularFixture() {
  const core=require('../../modular-core');
  const e=new core.GranularLeadOrganEnsemble({seed:1,tone:121,now:0});
  for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'short',now:0});
  for(let i=0;i<350;i++)e.plan(i/5);
  const score=validateScore(e.snapshot(70));
  const cloud=score.events.find(e=>e.notes[0].kind==='granular');
  const next=score.events.find(e=>e.time>cloud.time+cloud.notes[0].duration);
  return validateScore({...score,events:[{...cloud,time:.5},
    ...score.events.filter(e=>e.time===next.time).map(e=>({...e,time:12}))]});
}

async function trackGrains(context) {
  await context.addInitScript(()=>{
    window.grainProbe=[];
    const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start=function(time,...args){
      if(this.buffer?.length===66150)grainProbe.push({node:this,time,stops:[]});
      return start.call(this,time,...args);
    };
    AudioBufferSourceNode.prototype.stop=function(time){
      const entry=grainProbe.find(x=>x.node===this);if(entry)entry.stops.push(time);
      return stop.call(this,time);
    };
  });
}

test('live granular preparation schedules complete bursts and Stop cancels sources and pending preparation',async({page,context})=>{
  await trackGrains(context);await open(page,'granular-lifecycle');
  const cloud=granularFixture().events[0];
  const result=await page.evaluate(async event=>{
    await OpenModularAudio.start(1,24);
    const at=OpenModular.clock()+2;
    const ok=await OpenModularAudio.scheduleBatch([{...event,at}]);
    const ctx=modularProbe.contexts[0],sources=grainProbe.filter(p=>p.node.context===ctx);
    return {ok,count:sources.length,expected:OpenModular.granularPlan(event.seed).length,
      earliest:Math.min(...sources.map(p=>p.time))-ctx.currentTime,
      latest:Math.max(...sources.map(p=>p.stops[0]))-Math.min(...sources.map(p=>p.time))};
  },cloud);
  expect(result.ok).toBe(true);expect(result.count).toBe(result.expected);
  expect(result.earliest).toBeGreaterThan(.03);expect(result.latest).toBeLessThan(8.65);
  await page.evaluate(()=>OpenModularAudio.stop());
  await expect.poll(()=>page.evaluate(()=>grainProbe.filter(p=>p.node.context===modularProbe.contexts[0])
    .every(p=>p.stops.length>=2&&p.stops.at(-1)<=p.node.context.currentTime+.01))).toBe(true);
  const canceled=await page.evaluate(async event=>{
    await OpenModularAudio.start(99,24);
    event.notes[0].sources.forEach(s=>s.seed=(s.seed+1)>>>0);
    const before=grainProbe.length;
    const pending=OpenModularAudio.scheduleBatch([{...event,at:OpenModular.clock()+2}]);
    OpenModularAudio.stop();
    return {scheduled:await pending,added:grainProbe.length-before};
  },cloud);
  expect(canceled).toEqual({scheduled:false,added:0});
  expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
});

test('granular scores replay and export reproducible stereo clouds with quiet complete tails',async({page,context})=>{
  test.setTimeout(180000);
  await trackGrains(context);
  const score=granularFixture(),bytes=Buffer.from(JSON.stringify(score));
  const load=async()=>{
    await open(page,'granular-export');await scoreControls(page);
    await page.locator('#loadScore').setInputFiles({name:'granular.json',mimeType:'application/json',buffer:bytes});
    await expect(page.locator('#exportScore')).toBeEnabled();
  };
  await load();await page.locator('#replayScore').click();
  await expect(page.locator('#windowStatus')).toContainText('Playing the loaded ensemble');
  await expect.poll(()=>page.evaluate(()=>grainProbe.filter(p=>p.node.context===modularProbe.contexts[0]).length)).toBeGreaterThan(100);
  await page.locator('#modularStop').click();
  const render=async()=>{
    const downloading=page.waitForEvent('download');await page.locator('#exportScore').click();
    return fs.readFile(await(await downloading).path());
  };
  const wav=await render();await page.reload();await load();const again=await render();
  expect(again.length).toBe(wav.length);
  let peak=0,error=0,stereo=0,signal=0;
  for(let i=44;i<wav.length;i+=2){const x=wav.readInt16LE(i),y=again.readInt16LE(i);peak=Math.max(peak,Math.abs(x));error=Math.max(error,Math.abs(x-y));signal+=x*x;}
  for(let i=44;i<wav.length;i+=4)stereo+=(wav.readInt16LE(i)-wav.readInt16LE(i+2))**2;
  expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);expect(error).toBeLessThanOrEqual(3);
  expect(stereo).toBeGreaterThan(signal*.01);
  const duration=(wav.length-44)/(44100*4),dryEnd=Math.max(...score.events.map(e=>e.time+e.notes[0].duration));
  expect(duration).toBeGreaterThanOrEqual(dryEnd+2);expect(duration).toBeLessThanOrEqual(dryEnd+25.466);
  let endpoint=0;for(let i=wav.length-400;i<wav.length;i+=2)endpoint=Math.max(endpoint,Math.abs(wav.readInt16LE(i)));
  expect(endpoint).toBeLessThanOrEqual(4);expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
  console.log('Granular WAV',{duration,dryEnd,peak,maxDifference:error,endpoint});
});

for(const version of[28,30,31,32,33])test(`native format-${version} kit stop silences an accented open hat and kick without a room tail`,async({page})=>{
 const score={format:'open-modular',version,seed:42,tone:121,events:[
 {time:1,seed:81,performer:'w0',notes:[{kind:'hat',bpm:92,duration:.2,velocity:.9,accentGain:2.5,open:true,choke:.012,pan:.2,cutoff:version>=30?12000:11000}]},
 {time:1,seed:82,performer:'w0',notes:[{kind:'kick',bpm:92,duration:version>=30?.42:.25,velocity:.58,open:false,choke:.012,pan:0,cutoff:version>=32?360:version>=30?180:160}]},
 {time:1.06,seed:0,performer:'w0',notes:[{kind:'kit-stop',duration:.005}]}]};
 await open(page,'native-kit-cut');const download=page.waitForEvent('download');await page.evaluate(s=>OpenModularAudio.export(s),score);const wav=await fs.readFile(await(await download).path());const sr=wav.readUInt32LE(24);let peak=0,after=0;
 for(let i=44;i<wav.length;i+=2){const v=Math.abs(wav.readInt16LE(i));peak=Math.max(peak,v);if((i-44)/(4*sr)>1.08)after=Math.max(after,v);}
 expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);expect(after).toBeLessThanOrEqual(8);console.log('Native dry cut',{peak,after});
});

test('native groove delay repeats at dotted eighths and alternates left and right',async({page})=>{
 const score={format:'open-modular',version:32,seed:42,tone:121,events:[
 {time:1,seed:81,performer:'w0',notes:[{kind:'hat',bpm:120,duration:.06,velocity:.9,accentGain:2.5,open:false,choke:.012,pan:.2,cutoff:12000}]}]};
 await open(page,'native-groove-echo');
 const download=page.waitForEvent('download');await page.evaluate(s=>OpenModularAudio.export(s),score);
 const wav=await fs.readFile(await(await download).path()),sr=wav.readUInt32LE(24);
 const energy=(at,ch)=>{let sum=0;for(let i=Math.floor(at*sr);i<Math.floor((at+.09)*sr);i++){const v=wav.readInt16LE(44+i*4+ch*2);sum+=v*v;}return sum;};
 const first=[energy(1.375,0),energy(1.375,1)],second=[energy(1.75,0),energy(1.75,1)],third=[energy(2.125,0),energy(2.125,1)];
 expect(first[0]).toBeGreaterThan(first[1]*3);expect(second[1]).toBeGreaterThan(second[0]*3);expect(third[0]).toBeGreaterThan(third[1]*3);
 expect(first[0]).toBeGreaterThan(100);expect(second[1]).toBeGreaterThan(10);expect(third[0]).toBeGreaterThan(1);
 expect(second[1]).toBeLessThan(first[0]*.5);expect(third[0]).toBeLessThan(second[1]*.5);
 const duration=(wav.length-44)/(sr*4);
 expect(duration).toBeGreaterThan(4.06);
 let endpoint=0;for(let i=wav.length-400;i<wav.length;i+=2)endpoint=Math.max(endpoint,Math.abs(wav.readInt16LE(i)));
 expect(endpoint).toBeLessThanOrEqual(4);
 expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
 console.log('Native groove echoes',{first,second,third});
});

test('separate drummer joins without taking a melodic slot, changes level, and leaves independently',async({context,page})=>{
 await open(page,'separate-drummer');await page.locator('#modularLength').selectOption('short');
 await page.locator('#modularPlay').click();
 const popup=page.waitForEvent('popup');await page.locator('#addDrummer').click();const drummer=await popup;
 await expect(drummer.locator('#drummerControls')).toBeVisible();
 await expect(page.locator('#ensembleStatus')).toHaveText('1 voice + drummer · 121 Hz');
 await expect(drummer.locator('#windowStatus')).toContainText('Listening');
 expect(await drummer.evaluate(()=>modularProbe.contexts.length)).toBe(0);
 await drummer.locator('#drummerLevel').fill('35');
 await expect.poll(()=>page.evaluate(()=>modularProbe.messages.filter(m=>m.type==='state').at(-1)?.members.find(m=>m.role==='Drummer')?.level)).toBe(.35);
 await expect.poll(()=>page.evaluate(()=>modularProbe.messages.filter(m=>m.type==='events').flatMap(m=>m.events).filter(e=>e.notes[0].kind==='kit-level').at(-1)?.notes[0].level)).toBe(.35);
 const duplicate=await context.newPage();await duplicate.goto('/modular.html?room=separate-drummer&role=drummer');
 await expect(duplicate.locator('#windowStatus')).toContainText('already open');await duplicate.close();
 await expect(page.locator('#ensembleStatus')).toHaveText('1 voice + drummer · 121 Hz');
 await drummer.close();await expect(page.locator('#ensembleStatus')).toHaveText('1 voice · 121 Hz');
 await expect(page.locator('#addDrummer')).toBeEnabled();
 await expect.poll(()=>page.evaluate(()=>modularProbe.messages.filter(m=>m.type==='events').flatMap(m=>m.events).filter(e=>e.notes[0].kind==='kit-level').at(-1)?.notes[0].level)).toBe(0);
 expect(await page.evaluate(()=>OpenModularAudio.state().running)).toBe(true);
 await page.locator('#modularStop').click();
});

test('native varied bells export reproducibly with swelled and metallic attacks and a complete tail',async({page})=>{
 test.setTimeout(240000);
 const core=require('../../modular-core');
 const selections=new Map();
 for(let seed=0;seed<256&&selections.size<3;seed++){
  const g=core.openBellGesture(seed,7,{style:['swell','rounded','metal'][seed%3]});
  const family=g.envelope.shape==='chord-swell'?'swell':g.color>.68?'metal':'rounded';
  if(!selections.has(family))selections.set(family,{seed,g});
 }
 expect(selections.size).toBe(3);
 const score={format:'open-modular',version:38,seed:42,tone:121,events:[...selections.values()].map(({seed,g},i)=>({
  time:i*3,seed,performer:'bell',notes:[{kind:'bell',freq:242,duration:7,volume:.055*g.level,tension:.12,instability:.04,
   production:{panStart:-.2,panEnd:-.2+g.drift,brightness:.5,bellProfile:0,bellSectionSeed:seed,strikeColor:g.color,roomSend:.5},
   envelope:g.envelope,fmEnvelope:g.fmEnvelope}]}))};
 await open(page,'varied-bell-export');
 const load=async()=>{await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'varied.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});await expect(page.locator('#exportScore')).toBeEnabled();};
 const render=async()=>{const download=page.waitForEvent('download');await page.locator('#exportScore').click();return fs.readFile(await(await download).path());};
 await load();const a=await render();
 await page.reload();await load();const b=await render();
 expect(a.length).toBe(b.length);expect(a.readUInt32LE(24)).toBe(44100);expect(a.readUInt16LE(22)).toBe(2);
 let peak=0,diff=0;for(let i=44;i<a.length;i+=2){peak=Math.max(peak,Math.abs(a.readInt16LE(i)));diff=Math.max(diff,Math.abs(a.readInt16LE(i)-b.readInt16LE(i)));}
 const duration=(a.length-44)/(44100*4);expect(duration).toBeGreaterThanOrEqual(15);expect(duration).toBeLessThanOrEqual(38.466);
 expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);expect(diff).toBeLessThanOrEqual(1);
 let endpoint=0;for(let i=a.length-400;i<a.length;i+=2)endpoint=Math.max(endpoint,Math.abs(a.readInt16LE(i)));
 expect(endpoint).toBeLessThanOrEqual(4);expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
 console.log('Varied bell WAV',{duration,peak,diff,endpoint});
});

for(const version of [39,40])test(`native dub format ${version} wet motion, tail grooming and choked kit export reproducibly`,async({page})=>{
 // Independent long room returns make this deliberately heavier than the
 // historical single-convolver render, especially on shared CI machines.
 test.setTimeout(480000);await open(page,'dub-native-export');
 const score=require('../fixtures/dub-score.cjs')(version);
 const load=async()=>{await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'dub.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});await expect(page.locator('#exportScore')).toBeEnabled();};
 const render=async()=>{const download=page.waitForEvent('download');await page.locator('#exportScore').click();return fs.readFile(await(await download).path());};
 await load();const a=await render();
 await page.reload();await load();const b=await render();
 expect(a.length).toBe(b.length);expect(a.readUInt32LE(24)).toBe(44100);expect(a.readUInt16LE(22)).toBe(2);
 let peak=0,diff=0;for(let i=44;i<a.length;i+=2){peak=Math.max(peak,Math.abs(a.readInt16LE(i)));diff=Math.max(diff,Math.abs(a.readInt16LE(i)-b.readInt16LE(i)));}
 const duration=(a.length-44)/(44100*4);expect(duration).toBeGreaterThanOrEqual(20.02);expect(duration).toBeLessThanOrEqual(43.486);
 expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(10000);expect(diff).toBeLessThanOrEqual(1);
 let endpoint=0;for(let i=a.length-400;i<a.length;i+=2)endpoint=Math.max(endpoint,Math.abs(a.readInt16LE(i)));
 expect(endpoint).toBeLessThanOrEqual(4);expect(await page.evaluate(()=>modularProbe.errors)).toEqual([]);
 await fs.writeFile('/tmp/open-dub-native-check.wav',a);
 console.log('Dub WAV',{duration,peak,diff,endpoint});
});

test('native drummer level is included in WAV, mutes delay tails, and survives score reload',async({page})=>{
 test.setTimeout(120000);await open(page,'drummer-export');
 const kick={kind:'kick',bpm:120,duration:.25,velocity:.7,open:false,choke:.012,pan:0,cutoff:360};
 const hat={kind:'hat',bpm:120,duration:.2,velocity:.9,open:true,choke:.012,pan:.2,cutoff:12000,accentGain:2.5};
 const score={format:'open-modular',version:37,seed:42,tone:121,events:[
  {time:0,seed:1,performer:'d',notes:[{kind:'kit-level',duration:.02,level:.5}]},
  {time:.1,seed:2,performer:'d',notes:[kick]},
  {time:.4,seed:8,performer:'d',notes:[{kind:'snare',bpm:120,duration:.15,velocity:.4,open:false,choke:.012,pan:-.12,cutoff:4500}]},
  {time:.6,seed:3,performer:'d',notes:[hat]},
  {time:.8,seed:4,performer:'d',notes:[{kind:'kit-level',duration:.02,level:0}]},
  {time:1,seed:5,performer:'d',notes:[kick]}
 ]};
 const render=async()=>{const d=page.waitForEvent('download');await page.locator('#exportScore').click();return fs.readFile(await(await d).path());};
 await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'drummer.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});
 await expect(page.locator('#exportScore')).toBeEnabled();const a=await render();const b=await render();
 const sr=a.readUInt32LE(24);let peak=0,muted=0,diff=0;
 expect(a.length).toBe(b.length);
 for(let i=44;i<a.length;i+=2){const x=a.readInt16LE(i);peak=Math.max(peak,Math.abs(x));diff=Math.max(diff,Math.abs(x-b.readInt16LE(i)));if((i-44)/4/sr>1)muted=Math.max(muted,Math.abs(x));}
 expect(peak).toBeGreaterThan(10);expect(peak).toBeLessThan(32767);expect(muted).toBe(0);expect(diff).toBeLessThanOrEqual(1);
 console.log('Drummer WAV',{peak,muted,diff});
});

test('native reference bell and organ motion exports reproducibly with complete tails',async({page})=>{
 test.setTimeout(240000);await open(page,'reference-native-export');
 const score=require('../fixtures/reference-score.cjs')();
 const render=async()=>{await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'reference.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});const download=page.waitForEvent('download');await page.locator('#exportScore').click();return fs.readFile(await(await download).path());};
 const a=await render();await page.reload();const b=await render();expect(a.length).toBe(b.length);
 let peak=0,diff=0;for(let i=44;i<a.length;i+=2){peak=Math.max(peak,Math.abs(a.readInt16LE(i)));diff=Math.max(diff,Math.abs(a.readInt16LE(i)-b.readInt16LE(i)));}
 expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);expect(diff).toBeLessThanOrEqual(2);
 const duration=(a.length-44)/(44100*4),end=Math.max(...score.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
 expect(duration).toBeGreaterThanOrEqual(end+2);expect(duration).toBeLessThanOrEqual(end+25.466);
 let endpoint=0;for(let i=a.length-400;i<a.length;i+=2)endpoint=Math.max(endpoint,Math.abs(a.readInt16LE(i)));expect(endpoint).toBeLessThanOrEqual(4);
 console.log('Reference WAV',{duration,peak,diff,endpoint});
});

for(const name of ['warm','foreground','muted-kick','climate','warm-arc','reference-voicing','gentle-bell','no-ride','bloom','pickup','hat-variation']) test(`native ${name} study bell and organ motion exports reproducibly with complete tails`,async({page})=>{
 test.setTimeout(240000);await open(page,'reference-native-export');
 const score=require(`../fixtures/${name}-score.cjs`)();if(name==='no-ride')score.version=52;
 const render=async()=>{await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'reference.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});const download=page.waitForEvent('download');await page.locator('#exportScore').click();return fs.readFile(await(await download).path());};
 const a=await render();await page.reload();const b=await render();expect(a.length).toBe(b.length);
 let peak=0,diff=0;for(let i=44;i<a.length;i+=2){peak=Math.max(peak,Math.abs(a.readInt16LE(i)));diff=Math.max(diff,Math.abs(a.readInt16LE(i)-b.readInt16LE(i)));}
 expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);expect(diff).toBeLessThanOrEqual(2);
 const duration=(a.length-44)/(44100*4),end=Math.max(...score.events.flatMap(e=>e.notes.map(n=>e.time+n.duration)));
 expect(duration).toBeGreaterThanOrEqual(end+2);expect(duration).toBeLessThanOrEqual(end+25.466);
 let endpoint=0;for(let i=a.length-400;i<a.length;i+=2)endpoint=Math.max(endpoint,Math.abs(a.readInt16LE(i)));expect(endpoint).toBeLessThanOrEqual(4);
 console.log('Reference WAV',{duration,peak,diff,endpoint});
});

test('native gentle bell removes upper partial energy from a late Long strike',async({page})=>{
 test.setTimeout(180000);await open(page,'gentle-bell-spectrum');
 const core=require('../../modular-core'),e=new core.ReferenceVoicingStudyEnsemble({seed:42,tone:121,now:0});
 for(let i=0;i<4;i++)e.join('w'+i,{seed:81+i*136,length:'long',now:0});
 for(let i=0;i<2400;i++)e.plan(i/5);
 const source=core.validateScore(e.snapshot(480));
 const late=source.events.find(x=>x.time>400&&x.notes[0].kind==='bell'&&x.notes[0].freq>300&&x.notes[0].duration>3);
 expect(late).toBeTruthy();const results=[];
 for(const version of [49,50]){
  const score={...source,version,events:[{...late,time:1}]};await scoreControls(page);
  await page.locator('#loadScore').setInputFiles({name:'late-bell.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});
  const download=page.waitForEvent('download');await page.locator('#exportScore').click();
  const wav=await fs.readFile(await(await download).path()),sr=wav.readUInt32LE(24),n=sr*3;
  // Compare the third partial with the fundamental, so a gain-only change
  // cannot pass. Windowed bins include both slightly detuned carriers.
  const samples=new Float64Array(n);let total=0;
  for(let i=0;i<n;i++){
   const frame=sr+i,x=(wav.readInt16LE(44+frame*4)+wav.readInt16LE(46+frame*4))/2;
   samples[i]=x*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));total+=x*x;
  }
  function bandEnergy(hz){
   const center=Math.round(hz*n/sr);let energy=0;
   for(let k=center-3;k<=center+3;k++){
    const coefficient=2*Math.cos(2*Math.PI*k/n);let a=0,b=0;
    for(const x of samples){const next=x+coefficient*a-b;b=a;a=next;}
    energy+=a*a+b*b-coefficient*a*b;
   }
   return energy;
  }
  expect(total).toBeGreaterThan(1000);
  results.push({ratio:bandEnergy(late.notes[0].freq*3)/bandEnergy(late.notes[0].freq),rms:Math.sqrt(total/n)});
 }
 expect(results[1].ratio).toBeLessThan(results[0].ratio*.25);
 expect(results[1].rms).toBeGreaterThan(results[0].rms*.6);
 console.log('Late bell upper-frequency ratio',results);
});

test('native foreground kit has a stronger dry floor, audible hats and silent mute tails',async({page})=>{
 test.setTimeout(180000);await open(page,'foreground-balance');
 const levels={};
 for(const version of [44,45])for(const kind of ['kick','hat','ride']){
  if(kind==='ride'&&version===44)continue;
  const note={kind,bpm:120,duration:kind==='kick'?.42:kind==='ride'?.9:.05,velocity:kind==='kick'?.58:kind==='ride'?.4:.8,...(kind==='hat'?{accentGain:2.5}:{}),open:false,choke:.012,pan:kind==='hat'?.2:0,cutoff:kind==='kick'?360:kind==='ride'?8000:12000};
  const score={format:'open-modular',version,seed:42,tone:121,events:[
   {time:0,notes:[{kind:'kit-level',duration:.02,level:1}]},
   {time:.1,notes:[note]},
   {time:1,notes:[{kind:'kit-level',duration:.02,level:0}]},
   {time:1.2,notes:[note]}
  ].map((e,i)=>({...e,seed:i,performer:'d',spectralMotion:{seed:42,clock:e.time,level:0,target:1}}))};
  await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'balance.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});
  const download=page.waitForEvent('download');await page.locator('#exportScore').click();const wav=await fs.readFile(await(await download).path());
  const sr=wav.readUInt32LE(24);let energy=0,peak=0,muted=0;
  for(let i=44;i<wav.length;i+=2){const x=wav.readInt16LE(i),time=(i-44)/(sr*4);peak=Math.max(peak,Math.abs(x));if(time>=.1&&time<.3)energy+=x*x;if(time>1.1)muted=Math.max(muted,Math.abs(x));}
  expect(peak).toBeGreaterThan(20);expect(peak).toBeLessThan(32767);expect(muted).toBe(0);levels[`${kind}${version}`]={energy,peak};
 }
 for(const kind of ['kick','hat']){
  expect(10*Math.log10(levels[`${kind}45`].energy/levels[`${kind}44`].energy)).toBeGreaterThan(6);
  expect(levels[`${kind}45`].peak/levels[`${kind}44`].peak).toBeGreaterThan(1.8);
 }
 expect(levels.ride45.energy/levels.hat45.energy).toBeGreaterThan(.5);
 expect(levels.ride45.energy/levels.hat45.energy).toBeLessThan(8);
 console.log('Foreground drum balance',levels);
});

test('native muted kick reduces sustained body while retaining attack contrast and silent mute tails',async({page})=>{
 test.setTimeout(120000);await open(page,'muted-kick-balance');const rendered=[];
 for(const version of [45,46]){
  const kick={kind:'kick',bpm:120,duration:.42,velocity:.58,open:false,choke:.012,pan:0,cutoff:360};
  const score={format:'open-modular',version,seed:42,tone:121,events:[
   {time:0,notes:[{kind:'kit-level',duration:.02,level:1}]},{time:.1,notes:[kick]},
   {time:.7,notes:[{kind:'kit-level',duration:.02,level:0}]},{time:1,notes:[kick]}
  ].map((e,i)=>({...e,seed:i,performer:'d',spectralMotion:{seed:42,clock:e.time,level:0,target:1}}))};
  await scoreControls(page);await page.locator('#loadScore').setInputFiles({name:'kick.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(score))});
  const download=page.waitForEvent('download');await page.locator('#exportScore').click();const wav=await fs.readFile(await(await download).path());
  const sr=wav.readUInt32LE(24);let attack=0,body=0,peak=0,muted=0;
  for(let i=44;i<wav.length;i+=2){const x=wav.readInt16LE(i),time=(i-44)/(sr*4);peak=Math.max(peak,Math.abs(x));if(time>=.1&&time<.115)attack+=x*x;if(time>=.15&&time<.35)body+=x*x;if(time>.8)muted=Math.max(muted,Math.abs(x));}
  expect(peak).toBeGreaterThan(100);expect(peak).toBeLessThan(32767);expect(muted).toBe(0);rendered.push({attack,body,peak});
 }
 const bodyChangeDb=10*Math.log10(rendered[1].body/rendered[0].body);
 const contrastChangeDb=10*Math.log10((rendered[1].attack/rendered[1].body)/(rendered[0].attack/rendered[0].body));
 console.log('Muted kick comparison',{rendered,bodyChangeDb,contrastChangeDb});
 expect(bodyChangeDb).toBeLessThan(-4);expect(bodyChangeDb).toBeGreaterThan(-16);expect(contrastChangeDb).toBeGreaterThan(2);
});
