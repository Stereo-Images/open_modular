const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../modular-core');

function perform(Planner, seed, {length = 'long', drummer = true, step = .2} = {}) {
  const ensemble = new Planner({seed, tone: 121, now: 0});
  for (let i = 0; i < 4; i++) ensemble.join('w' + i, {seed: 81 + i*136, length, now: 0});
  if (drummer) ensemble.join('d', {role: 'drummer', seed: 91, length, level: 1, now: 0});
  const recipe = ensemble.exportRecipe();
  for (let i = 0; i * step < 920 && ensemble.members.size; i++) ensemble.plan(i * step);
  return {ensemble, recipe, score: core.validateScore(ensemble.snapshot(920))};
}

const isHat = e => e.notes[0].kind === 'hat';
// validateScore numbers events in time order, so adding a hat renumbers later events.
const withoutId = ({id, ...event}) => event;

test('only hats in the Long variation change across all three chord routes', () => {
  const routes = new Set(), placements = new Set();
  for (const seed of [0, 3, 42]) {
    const prior = perform(core.PickupStudyEnsemble, seed).score;
    const {ensemble, score} = perform(core.HatVariationStudyEnsemble, seed);
    assert.equal(score.version, 55);
    routes.add(ensemble.route.name);
    const w = ensemble.drumWindows.find(w => w.section === 3);
    const bar = 240 / w.bpm, start = w.start - ensemble.events[0].at;
    const span = w.fadeStart - w.start;
    const keep = e => !isHat(e) || e.time < start + .48 * span || e.time >= start + .76 * span;
    assert.deepEqual(score.events.filter(keep).map(withoutId), prior.events.filter(keep).map(withoutId));

    const bars = s => {
      const groups = new Map();
      for (const e of s.events.filter(e => !keep(e))) {
        const index = Math.floor((e.time - start) / bar + 1e-6);
        if (!groups.has(index)) groups.set(index, []);
        groups.get(index).push(withoutId(e));
      }
      return groups;
    };
    const before = bars(prior), after = bars(score), changed = [];
    let lifts = 0, responses = 0;
    for (const [index, hits] of after) {
      if (JSON.stringify(hits) === JSON.stringify(before.get(index))) continue;
      changed.push(index);
      assert.ok(index * bar >= span * .48 && (index + 1) * bar <= span * .76);
      assert.ok(hits.length <= 6);
      const steps = hits.map(e => (e.time - start - index * bar) * 16 / bar);
      assert.ok(steps.every(s => Math.abs(s - Math.round(s)) < 1e-6));
      assert.equal(new Set(steps.map(Math.round)).size, steps.length);
      const open = hits.findIndex(e => e.notes[0].open);
      if (open >= 0) {
        lifts++;
        assert.ok(Math.abs(steps[open + 1] - steps[open] - 1) < 1e-6);
        assert.equal(hits[open + 1].notes[0].open, false);
        assert.equal(hits[open].notes[0].accentGain, 1);
      } else {
        responses++;
        const last = steps.slice(-3);
        assert.ok(last.length === 3 && Math.abs(last[2] - last[0] - 2) < 1e-6);
        assert.ok(hits.at(-1).notes[0].velocity < hits.at(-2).notes[0].velocity);
      }
    }
    assert.ok(lifts && responses);
    placements.add(changed.join(','));
    if (seed === 42) {
      assert.equal(createHash('sha256').update(JSON.stringify(prior)).digest('hex'),
        '89b59f52ce0564fd2b1804f58515c2df7b650d8cfe8202198c8e489abbb11ddb');
      assert.deepEqual([lifts, responses], [3, 3]);
      for (const i of changed) assert.ok(start + i*bar >= 420 && start + (i+1)*bar <= 480);
    }
  }
  assert.equal(routes.size, 3);
  assert.equal(placements.size, 3);
});

test('Short and drummer-free performances keep the entire previous arrangement', () => {
  for (const options of [{length:'short'}, {drummer:false}]) {
    const {score} = perform(core.HatVariationStudyEnsemble, 42, options);
    assert.deepEqual({...score, version:54}, perform(core.PickupStudyEnsemble, 42, options).score);
  }
});

test('current generation agrees across polling rates and the full-performance worker', () => {
  const {recipe, score} = perform(core.HatVariationStudyEnsemble, 42);
  assert.deepEqual(perform(core.HatVariationStudyEnsemble, 42, {step:.1}).score, score);
  let result;
  const scope = {OpenModular:core, importScripts(){}, self:{postMessage(r){ result = r; }}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../modular-export-worker'), 'utf8'), scope);
  scope.self.onmessage({data:recipe});
  assert.ok(result.score, result.error);
  assert.equal(JSON.stringify(result.score), JSON.stringify(score));
});
