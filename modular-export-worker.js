/* Compose away from the live coordinator and audio/UI threads. */
"use strict";
importScripts("modular-core.js?v=modular-22");
self.onmessage = ({ data }) => {
  try {
    const ensemble = new OpenModular.Ensemble({ seed: data.seed, tone: data.tone, now: 0 });
    for (const player of data.players) {
      ensemble.join(player.id, { seed: player.seed, length: player.length, now: 0 });
      const member = ensemble.members.get(player.id);
      if (player.length === "infinite") member.targetDuration = 1800;
      if (member.active && player.length === "infinite") member.deadline = 1800;
    }
    const events = [];
    for (let tick = 0; tick <= 9000 && ensemble.members.size; tick++) {
      const now = tick / 5;
      events.push(...ensemble.plan(now).events);
    }
    if (!events.length) throw Error("No notes were generated.");
    const included = events.filter(e => e.at <= 1800);
    const origin = included[0].at;
    const score = { format: "open-modular", version: OpenModular.VERSION, seed: data.seed, tone: data.tone,
      events: included.map(({ at, ...event }) => ({ ...event, time: at - origin })) };
    self.postMessage({ score: OpenModular.validateScore(score) });
  } catch (error) { self.postMessage({ error: error.message }); }
};
