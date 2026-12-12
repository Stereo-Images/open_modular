/* Open Modular desktop interface. Sound starts only from an explicit click. */
(() => {
  "use strict";
  function initialize() {
    const $ = id => document.getElementById(id);
    const audio = window.OpenModularAudio;
    const { clock, validateScore, validTone } = window.OpenModular;
    const drummer = new URLSearchParams(location.search).get('role') === 'drummer';
    if(drummer){
      document.title='Open Modular — Drummer';
      document.querySelector('.modular-subtitle').textContent='Drummer';
      document.querySelector('.modular-intro').textContent='Kick and hi-hats. One pulse, with space between entries.';
      $('drummerControls').hidden=false;
      $('modularPlay').hidden=true;
      document.querySelector('.modular-settings').hidden=true;
      $('windowStatus').textContent='Press Play in a melodic player. The drummer enters intermittently.';
    }
    const roomParam = new URLSearchParams(location.search).get("room") || "open";
    const room = /^[a-zA-Z0-9_-]{1,40}$/.test(roomParam) ? roomParam : "open";
    const openPage = new URL("index.html", location.href);
    openPage.searchParams.set("room", room);
    $("openPage").href = openPage.href;
    const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 0 && /Macintosh/i.test(navigator.userAgent));
    let worker, id, ready = false, joined = false, joining = false, replaying = false;
    let disposed = false, revision = 0, lastReply = clock(), exporting = false, startingAudio = false;
    let ensemble = { members: [], notes: 0, audioHost: null }, loadedScore = null, requestId = 0;
    const pending = new Map();
    const listeners = [];
    const urls = new Map();
    function listen(target, type, fn) {
      target.addEventListener(type, fn);
      listeners.push(() => target.removeEventListener(type, fn));
    }
    const message = text => { $("windowStatus").textContent = text; };
    function update() {
      const busy = joined || joining || replaying || Boolean(ensemble.audioHost);
      $("modularPlay").disabled = !ready || busy;
      $("modularStop").disabled = !busy;
      $("modularPlay").setAttribute("aria-pressed", String(joined || joining));
      $("modularPlay").classList.toggle("filled", joined || joining);
      $("modularTone").disabled = busy || ensemble.members.length > 0;
      $("modularLength").disabled = busy;
      $("addWindow").disabled = !ready;
      $("addDrummer").disabled = !ready || drummer || ensemble.drummerAvailable || ensemble.members.some(m=>m.role==='Drummer');
      $("saveScore").disabled = !ready || !ensemble.notes;
      $("exportEnsemble").disabled = !ready || !ensemble.notes || exporting;
      $("replayScore").disabled = !loadedScore || busy;
      $("exportScore").disabled = !loadedScore || exporting;
      $("saveLoadedScore").disabled = !loadedScore;
      const count = ensemble.members.filter(m=>m.role!=='Drummer').length;
      const hasDrummer=ensemble.members.some(m=>m.role==='Drummer');
      $("ensembleStatus").textContent = ready
        ? count ? `${count} ${count === 1 ? "voice" : "voices"}${hasDrummer ? " + drummer" : ""} · ${ensemble.tone} Hz` : "Ready for a voice."
        : "Ensemble connection unavailable.";
      const me = ensemble.members.find(member => member.id === id);
      if (me) $("modularLength").value = me.length;
      if (joined && me) message(me.role==='Drummer' ? (me.playing ? `Drumming · ${me.bpm} BPM` : "Listening. Waiting for the next drum passage.") : me.ending ? "Your final note is ringing out." : me.role === "Resting"
        ? "Resting. This window will take its turn." :
        ensemble.texture === "granular" ? "Fragments of the recent bell melody." :
        `${me.role}${ensemble.formSection ? ` · ${ensemble.formSection}` : ""} · ${ensemble.texture === "phrases" ? "Bell phrases" : `${ensemble.blockDuration} s chord`} · ${ensemble.harmony}${ensemble.tempo ? ` · ${ensemble.tempo} BPM` : ""}${me.frequency ? ` · ${me.frequency.toFixed(1)} Hz` : ""}`);
      $("audioHostStatus").textContent = ensemble.audioHost === id
        ? "This window plays the whole ensemble. Keep it open."
        : ensemble.audioHost ? "Sound plays from the window where you pressed Play." : "One Play starts all open players in this room.";
    }
    function post(data) { if (worker && !disposed) worker.port.postMessage(data); }
    function configure(join = false) { post({ type: "configure", length: $("modularLength").value, available: !replaying, role: drummer ? "drummer" : "melodic", level: Number($("drummerLevel").value)/100, join }); }
    function stop(text = "Stopped.") {
      revision++;
      if (joined || joining || ensemble.audioHost === id) post({ type: "leave", reason: text });
      joined = joining = replaying = startingAudio = false;
      audio?.stop();
      if (ready) configure();
      message(text);
      update();
    }
    function fail(text) {
      stop(text);
      ready = false;
      for (const { reject, timer } of pending.values()) { clearTimeout(timer); reject(Error(text)); }
      pending.clear();
      update();
    }
    function requestScore(type = "score") {
      return new Promise((resolve, reject) => {
        const request = ++requestId;
        const timer = setTimeout(() => { pending.delete(request); reject(Error("The ensemble did not respond. Try again.")); }, 5000);
        pending.set(request, { resolve, reject, timer });
        post({ type, request });
      });
    }
    async function generatePerformance() {
      const recipe = await requestScore("performance");
      if (!recipe?.players?.length) throw Error("Start at least one player first.");
      const planner = new Worker("modular-export-worker.js?v=modular-65");
      try {
        return await new Promise((resolve, reject) => {
          planner.onmessage = ({ data }) => {
            if (data.error) reject(Error(data.error));
            else {
              try { loadedScore = validateScore(data.score); $("loadedScoreStatus").textContent = "Generated full performance. Replay or export it again below."; update(); resolve(loadedScore); }
              catch (error) { reject(error); }
            }
          };
          planner.onerror = () => reject(Error("Performance generation failed."));
          planner.postMessage(recipe);
        });
      } finally { planner.terminate(); }
    }
    function downloadScore(score) {
      const url = URL.createObjectURL(new Blob([JSON.stringify(score)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `open-modular-${score.seed.toString(16).padStart(8, "0")}-${Date.now()}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      urls.set(url, setTimeout(() => { URL.revokeObjectURL(url); urls.delete(url); }, 60000));
    }
    async function exportWav(getScore) {
      if (exporting) return;
      exporting = true;
      update();
      $("replayStatus").textContent = "Preparing ensemble WAV…";
      try { await audio.export(await getScore()); }
      catch (error) { $("replayStatus").textContent = `WAV export failed. ${error.message}`; }
      finally { exporting = false; if (!disposed) update(); }
    }
    listen($("modularPlay"), "click", async () => {
      if (!ready || joined || joining || replaying || ensemble.audioHost) return;
      const tone = Number($("modularTone").value);
      if (!validTone(tone)) { message("Choose a root from 110 to 200 Hz in 1 Hz steps."); return; }
      const request = ++revision;
      joining = true;
      startingAudio = true;
      message("Starting the ensemble…");
      update();
      try {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        if (!await audio.start(seed, window.OpenModular.VERSION) || request !== revision) return;
        configure();
        post({ type: "play", tone, seed });
      } catch (error) { if (request === revision) stop(error.message); }
      finally { if (request === revision) startingAudio = false; }
    });
    listen($("modularStop"), "click", () => { if (!replaying) post({ type: "stop" }); stop(); });
    listen($("modularLength"), "change", () => configure());
    function openPlayer(role) {
      const url = new URL("modular.html", location.href);
      url.searchParams.set("room", room);
      if(role==='drummer')url.searchParams.set("role","drummer");
      const popup = window.open(url.href, "_blank", "width=520,height=800,resizable=yes,scrollbars=yes");
      if (popup) { popup.opener = null; $("popupFallback").hidden = true; }
      else {
        $("popupFallback").href = url.href;
        $("popupFallback").hidden = false;
        message("The pop-up was blocked. Use the link below to add a voice.");
      }
    }
    listen($("addWindow"), "click", () => openPlayer('melodic'));
    listen($("addDrummer"), "click", () => openPlayer('drummer'));
    listen($("drummerLevel"), "input", () => {
      $('drummerLevelValue').textContent=$('drummerLevel').value+'%';
      post({type:'drummerLevel',level:Number($('drummerLevel').value)/100});
    });
    listen($("saveScore"), "click", async () => {
      try { downloadScore(await requestScore()); $("replayStatus").textContent = "Ensemble score saved."; }
      catch (error) { $("replayStatus").textContent = error.message; }
    });
    listen($("exportEnsemble"), "click", () => exportWav(generatePerformance));
    listen($("saveLoadedScore"), "click", () => { if (loadedScore) downloadScore(loadedScore); });
    listen($("exportScore"), "click", () => exportWav(() => loadedScore));
    listen($("loadScore"), "change", async () => {
      const file = $("loadScore").files[0];
      loadedScore = null;
      update();
      if (!file) return;
      try {
        if (file.size > 4 * 1024 * 1024) throw Error("Choose an Open Modular score smaller than 4 MB.");
        const parsed = validateScore(JSON.parse(await file.text()));
        if (file !== $("loadScore").files[0] || disposed) return;
        loadedScore = parsed;
        $("loadedScoreStatus").textContent = `${parsed.events.length} events · ${new Set(parsed.events.map(e => e.performer)).size} voices · ${parsed.tone} Hz. Ready to play.`;
      } catch (error) { $("loadedScoreStatus").textContent = `Could not load score. ${error.message}`; }
      update();
    });
    listen($("replayScore"), "click", async () => {
      if (!loadedScore || joined || joining || replaying) return;
      const request = ++revision;
      replaying = true;
      configure();
      startingAudio = true;
      update();
      try {
        if (await audio.replay(loadedScore) && request === revision) message("Playing the loaded ensemble in this window.");
      } catch (error) { if (request === revision) stop(error.message); }
      finally { if (request === revision) startingAudio = false; }
    });
    function connect() {
      if (worker) { worker.port.postMessage({ type: "disconnect" }); worker.port.close(); }
      ready = false;
      worker = new SharedWorker(new URL("modular-worker.js?v=modular-65", location.href), { name: `open-modular-65-${room}` });
      worker.onerror = () => fail("Modular could not connect. Reload this page to try again.");
      worker.port.onmessageerror = () => fail("The ensemble connection failed. Reload to try again.");
      worker.port.onmessage = ({ data }) => {
        if (disposed) return;
        lastReply = clock();
        switch (data.type) {
          case "ready":
            id = data.id;
            if (["short", "long"].includes(data.length)) $("modularLength").value = data.length;
            ready = true; configure(true); update(); break;
          case "state": {
            const lostHost = ensemble.audioHost && !data.audioHost && (joined || joining);
            ensemble = data;
            if (lostHost && !replaying) {
              revision++;
              joined = joining = startingAudio = false;
              audio.stop();
              message("The audio window stopped. Press Play to start again.");
            }
            if (data.members.length && !replaying) $("modularTone").value = data.tone;
            if (joined && !data.members.some(m => m.id === id)) joined = false;
            update();
            break;
          }
          case "groupStarted":
            joining = false;
            joined = data.members.some(m => m.id === id);
            ensemble = { ...ensemble, ...data };
            $("modularTone").value = data.tone;
            update();
            break;
          case "events": {
            if (ensemble.audioHost !== id) break;
            const request = revision;
            (async () => {
              try {
                const scheduled = await audio.scheduleBatch(data.events);
                if (!scheduled && request === revision)
                  stop(audio.state().running ? "This window fell behind. Press Play to restart." : "Audio paused. Press Play to restart.");
              } catch (error) { if (request === revision) stop(`Playback stopped. ${error.message}`); }
            })();
            break;
          }
          case "groupStopped":
            revision++;
            joined = joining = startingAudio = false;
            ensemble.audioHost = null;
            if (!replaying) { audio.stop(); message(data.reason); }
            update();
            break;
          case "left":
            if (joined || joining) { joined = joining = false; message(data.reason); update(); }
            break;
          case "recipe": {
            const request = pending.get(data.request);
            if (request) { clearTimeout(request.timer); pending.delete(data.request); request.resolve(data.recipe); }
            break;
          }
          case "score": {
            const request = pending.get(data.request);
            if (!request) break;
            clearTimeout(request.timer);
            pending.delete(data.request);
            try { request.resolve(validateScore(data.score)); }
            catch { request.reject(Error("No notes have played yet. Wait for the first bell.")); }
            break;
          }
          case "drummerUnavailable": ready=false;stop("A drummer window is already open in this room. Use that window’s level control.");break;
          case "error": stop(data.message); break;
        }
      };
      worker.port.start();
      lastReply = clock();
    }
    const supported = audio && "SharedWorker" in window && !mobile && /^https?:$/.test(location.protocol);
    if (supported) {
      try { connect(); } catch { fail("Modular needs a desktop browser with shared-worker support."); }
    } else {
      $("loadScore").disabled = mobile || !audio;
      message("Modular needs a supported desktop browser and an HTTP(S) page.");
      update();
    }
    const heartbeat = setInterval(() => {
      if (disposed) return;
      if (ready) post({ type: "ping" });
      if (worker && ready && clock() - lastReply > 10) {
        fail("Connection paused. Reconnecting…");
        try { connect(); } catch { message("Reload this window to reconnect."); }
      }
      if (!startingAudio && (ensemble.audioHost === id || replaying) && !audio.state().running) stop("Audio paused. Press Play to restart.");
      if (!startingAudio && replaying && !audio.state().playing) { replaying = false; configure(); message("Loaded score finished."); update(); }
    }, 1000);
    function dispose() {
      if (disposed) return;
      revision++;
      post({ type: "disconnect" });
      joined = joining = replaying = startingAudio = false;
      audio?.stop();
      disposed = true;
      clearInterval(heartbeat);
      worker?.port.close();
      for (const { reject, timer } of pending.values()) { clearTimeout(timer); reject(Error("Window closed.")); }
      pending.clear();
      for (const [url, timer] of urls) { clearTimeout(timer); URL.revokeObjectURL(url); }
      urls.clear();
      listeners.splice(0).forEach(remove => remove());
      window.__OPEN_PLAYER_KILL__?.();
    }
    listen(window, "pagehide", dispose);
    // A back/forward-cache return must create a fresh port and audio context.
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
