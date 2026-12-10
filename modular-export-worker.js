/* Compose away from the live coordinator and audio/UI threads. */
"use strict";
importScripts("modular-core.js?v=modular-28");
self.onmessage = ({ data }) => {
  try {
    // Historical handoffs reserve a closing minute; blocks reserve the final room tail.
    const legacy = data.planner === "handoff";
    const phrases = data.planner === "phrases";
    const staggered = data.planner === "staggered";
    const gentle = data.planner === "gentle";
    const Planner = gentle ? OpenModular.GentleEnsemble : staggered ? OpenModular.StaggeredEnsemble : legacy ? OpenModular.Ensemble : phrases ? OpenModular.PhraseEnsemble : OpenModular.BlockEnsemble;
    const ensemble = new Planner({ seed: data.seed, tone: data.tone, now: 0, durationLimit: legacy ? 1740 : 1770 });
    for (const player of data.players) {
      ensemble.join(player.id, { seed: player.seed, length: player.length, now: 0 });

    }
    const events = [];
    for (let tick = 0; tick <= 9000 && ensemble.members.size; tick++) {
      const now = tick / 5;
      events.push(...ensemble.plan(now).events);
    }
    if (!events.length) throw Error("No notes were generated.");
    const included = events.filter(e => e.at <= 1800);
    const origin = included[0].at;
    const score = { format: "open-modular", version: gentle ? OpenModular.VERSION : staggered ? 20 : legacy ? 17 : phrases ? 19 : 18, seed: data.seed, tone: data.tone,
      events: included.map(({ at, ...event }) => ({ ...event, time: at - origin })) };
    self.postMessage({ score: OpenModular.validateScore(score) });
  } catch (error) { self.postMessage({ error: error.message }); }
};
