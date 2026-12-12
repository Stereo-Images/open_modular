const core = require('../../modular-core');
module.exports = () => {
  const ensemble = new core.HatVariationStudyEnsemble({seed: 42, tone: 121, now: 0});
  for (let i = 0; i < 4; i++) ensemble.join('w'+i, {seed: 81 + i*136, length: 'long', now: 0});
  ensemble.join('d', {role: 'drummer', seed: 91, length: 'long', level: 1, now: 0});
  for (let i = 0; i < 2325; i++) ensemble.plan(i/5);
  const score = core.validateScore(ensemble.snapshot(465));
  const events = score.events.filter(e => e.time >= 445 && e.time < 463);
  return {...score, events: events.map(e => ({...e, time: e.time - events[0].time}))};
};
