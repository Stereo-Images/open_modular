/* A shared conductor, with one explicitly started audio host for every voice. */
"use strict";
importScripts("modular-core.js?v=modular-59");
const { ReferenceVoicingStudyEnsemble, clock } = OpenModular;
const clients = new Map();
let ensemble = null, host = null, nextId = 0, lastState = 0, performanceLength = null, performanceRecipe = null;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
function send(client, data) { try { client.port.postMessage(data); } catch { disconnect(client, clock()); } }
function broadcast(data) { for (const client of clients.values()) send(client, data); }
function state() {
  return { type: "state", ...(ensemble?.state() || { members: [], tone: null, seed: null }), audioHost: host,
    drummerAvailable: [...clients.values()].some(c=>c.config?.role==="drummer"),
    available: [...clients.values()].filter(c => c.config?.available !== false && c.config).length,
    notes: ensemble?.events.filter(e => e.at <= clock()).length || 0 };
}
function stopGroup(reason = "Ensemble stopped.") {
  // Audio Stop cancels the lookahead too. A subsequently saved score must
  // not include boundaries that had been queued but were never heard.
  if (ensemble) ensemble.events = ensemble.events.filter(e => e.at <= clock());
  for (const id of ensemble?.members.keys() || []) ensemble.leave(id, clock());
  if(ensemble?.drummer)ensemble.leave(ensemble.drummer.id,clock());
  host = null;
  broadcast({ type: "groupStopped", reason }); broadcast(state());
}
function disconnect(client, now) {
  clients.delete(client.id); client.port.close();
  if (client.id === host) stopGroup("The audio window closed. Press Play to start a new ensemble.");
  else { ensemble?.leave(client.id, now); if(host)performanceRecipe=ensemble.exportRecipe(); }
}
self.onconnect = ({ ports: [port] }) => {
  const client = { id: `w${++nextId}`, port, seen: clock(), config: null };
  clients.set(client.id, client);
  port.onmessage = ({ data }) => {
    if (!data || typeof data.type !== "string") return;
    const now = clock(); client.seen = now;
    try {
      switch (data.type) {
        case "configure": {
          if (!["short", "long"].includes(data.length)) throw Error("Choose a valid length.");
          const joining = host && !ensemble.hasParticipant(client.id) && data.join === true;
          const role=client.config?.role || (data.role==='drummer'?'drummer':'melodic');
          if(role==='drummer'&&[...clients.values()].some(c=>c!==client&&c.config?.role==='drummer'))
            return send(client,{type:'drummerUnavailable'});
          const level=Number.isFinite(data.level)?Math.max(0,Math.min(1,data.level)):1;
          client.config = { role, level, length: joining ? performanceLength : data.length, available: data.available !== false };
          if (host && !ensemble.hasParticipant(client.id) && client.config.available && data.join === true) {
            ensemble.join(client.id, { seed: newSeed(), ...client.config, now });
            send(client, { type: "groupStarted", audioHost: host, ...ensemble.state() });
          }
          if(host)performanceRecipe=ensemble.exportRecipe();
          broadcast(state()); break;
        }
        case "play": {
          if (host) { send(client, { type: "error", message: "The ensemble is already playing." }); break; }
          const players = [...clients.values()].filter(c => c.config?.available);
          if (!players.some(c => c === client)) throw Error("This player is not ready.");
          if(client.config.role==='drummer')throw Error('Press Play in a melodic player to start the ensemble.');
          if (players.filter(p=>p.config.role!=='drummer').length > OpenModular.MAX_MEMBERS) throw Error("Open at most eight player windows in this room.");
          ensemble = new ReferenceVoicingStudyEnsemble({ seed: data.seed >>> 0, tone: data.tone, now });
          host = client.id;
          performanceLength = client.config.length;
          for (const player of players) ensemble.join(player.id, { seed: newSeed(), ...player.config, now });
          broadcast({ type: "groupStarted", audioHost: host, ...ensemble.state() });
          if(host)performanceRecipe=ensemble.exportRecipe();
          broadcast(state()); break;
        }
        case "drummerLevel":
          if(client.config?.role==='drummer'&&Number.isFinite(data.level)&&data.level>=0&&data.level<=1){
            client.config.level=data.level;ensemble?.setDrummerLevel(client.id,data.level,now);if(host)performanceRecipe=ensemble.exportRecipe();broadcast(state());
          }
          break;
        case "stop": stopGroup(); break;
        case "leave":
          if (client.id === host) stopGroup(typeof data.reason === "string" ? data.reason : "The audio window stopped. Press Play to start again.");
          else { ensemble?.leave(client.id, now); send(client, { type: "left", reason: "Stopped" }); broadcast(state()); }
          break;
        case "disconnect": disconnect(client, now); broadcast(state()); break;
        case "ping": send(client, { type: "pong" }); break;
        case "performance": send(client, { type: "recipe", request: data.request, recipe: host ? ensemble?.exportRecipe() : performanceRecipe }); break;
        case "score": send(client, { type: "score", request: data.request, score: ensemble?.snapshot(now) || null }); break;
      }
    } catch (error) { send(client, { type: "error", message: error.message }); }
  };
  port.onmessageerror = () => disconnect(client, clock());
  port.start(); send(client, { type: "ready", id: client.id, length: performanceLength }); send(client, state());
};
setInterval(() => {
  const now = clock();
  for (const client of clients.values()) {
    if (host === client.id && now - client.seen > 8)
      stopGroup("The audio window paused. Press Play to start again.");
    // Silent participant tabs can have heavily throttled timers. Their voices
    // are rendered by the host, so a delayed ping must not remove them. Normal
    // closure still sends disconnect; stale idle ports expire after playback.
    if (!host && now - client.seen > 90) disconnect(client, now);
  }
  if (ensemble && host) {
    const { events, ended } = ensemble.plan(now);
    for (const event of events) broadcast({ type: "event", event });
    if (events.length) broadcast({ type: "events", events });
    for (const id of ended) {
      const client = clients.get(id);
      if (client) send(client, { type: "left", reason: "Finished" });
    }
    if (!ensemble.members.size) stopGroup("Finished. The complete room tail has played.");
  }
  if (now - lastState >= 1) { lastState = now; broadcast(state()); }
}, 100);
