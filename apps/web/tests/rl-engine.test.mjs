import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Execute the actual engine with the workspace compiler; no extra test dependency.
const source = readFileSync(new URL("../src/components/mdx/rl-engine.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
const rl = {};
new Function("exports", compiled.outputText)(rl);

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("transition probabilities sum to one", () => {
  for (const slip of [0, 0.1, 0.3]) {
    for (let s = 0; s < rl.N_STATES; s++) {
      for (let a = 0; a < 4; a++) {
        close(rl.transitions(s, a, slip).reduce((x, o) => x + o.p, 0), 1);
      }
    }
  }
});

test("shelves and edges block movement", () => {
  assert.equal(rl.move(rl.START, 3), rl.START); // left off the edge
  assert.equal(rl.move(0 * 6 + 1, 2), 0 * 6 + 1); // down into a shelf
});

test("value iteration matches a hand-checked value next to the charger", () => {
  const { V } = rl.solveValues(0.9, 0);
  // One step right of (3,5)? No: from (3,5) moving down reaches the charger for +10.
  close(V[3 * 6 + 5], 10, 1e-6);
  // From (3,4): -1 to step to (3,5), then 10 discounted once.
  close(V[3 * 6 + 4], -1 + 0.9 * 10, 1e-6);
});

test("a dry floor takes the short route along the spill; a slippery floor backs away", () => {
  const dry = rl.solveValues(0.95, 0);
  const dryRoute = rl.routeOf(rl.greedyFromV(dry.V, 0.95, 0));
  assert.equal(dryRoute[dryRoute.length - 1], rl.CHARGER);
  assert.equal(dryRoute.length - 1, 7);
  assert.ok(dryRoute.some((s) => Math.floor(s / 6) === 3 && s % 6 === 2), "dry route uses row 3");

  const wet = rl.solveValues(0.95, 0.2);
  const wetRoute = rl.routeOf(rl.greedyFromV(wet.V, 0.95, 0.2));
  assert.equal(wetRoute[wetRoute.length - 1], rl.CHARGER);
  assert.ok(wetRoute.length - 1 > 7, "slippery route is longer");
  assert.ok(wetRoute.some((s) => Math.floor(s / 6) === 2), "slippery route detours through row 2");
  assert.ok(!wetRoute.some((s) => s === 3 * 6 + 2 || s === 3 * 6 + 3), "slippery route avoids the middle of row 3");
});

test("Q-learning finds the charger and its greedy route is the short one", () => {
  const p = { alpha: 0.5, gamma: 0.95, epsilon: 0.1, slip: 0, maxSteps: 50 };
  const { Q, returns } = rl.trainQ(300, p, 1);
  const route = rl.routeOf(rl.greedyFromQ(Q));
  assert.equal(route[route.length - 1], rl.CHARGER);
  assert.equal(route.length - 1, 7);
  const late = returns.slice(-50).reduce((a, b) => a + b, 0) / 50;
  const early = returns.slice(0, 20).reduce((a, b) => a + b, 0) / 20;
  assert.ok(late > early, "returns improve");
});

test("td update arithmetic", () => {
  const u = rl.tdUpdate(2, -1, 6, 0.5, 0.9, false);
  close(u.target, 4.4);
  close(u.tdError, 2.4);
  close(u.newQ, 3.2);
  close(rl.tdUpdate(2, 10, 6, 0.5, 0.9, true).target, 10);
});

test("bandit: epsilon-greedy beats pure greedy at finding the best dock", () => {
  const o = { epsilon: 0.1, c: 0.5, pulls: 1000, runs: 200, seed: 11 };
  const g = rl.banditCurves("greedy", o);
  const e = rl.banditCurves("epsilon", o);
  const u = rl.banditCurves("ucb", o);
  const tail = (x) => x.bestPickRate.slice(-100).reduce((a, b) => a + b, 0) / 100;
  assert.ok(tail(e) > tail(g));
  assert.ok(tail(u) > tail(g));
});

test("REINFORCE without a baseline locks onto a wrong action when rewards are shifted", () => {
  const finals = (baseline) =>
    Array.from({ length: 10 }, (_, i) => rl.reinforceRun({ seed: i + 1, baseline, offset: 10, steps: 300, lr: 0.05 }).at(-1));
  const noBase = finals(false);
  const withBase = finals(true);
  assert.ok(noBase.filter((p) => p < 0.1).length >= 2, `expected some lock-in, got ${noBase}`);
  assert.ok(withBase.every((p) => p > 0.5), `baseline runs should all favour the best action, got ${withBase}`);
});

test("PPO clip flattens the objective outside the trust band", () => {
  close(rl.ppoClipObjective(1.5, 1, 0.2), 1.2);
  close(rl.ppoClipObjective(0.5, -1, 0.2), -0.8);
  close(rl.ppoClipObjective(1.5, -1, 0.2), -1.5); // bad action made more likely: not clipped
  assert.equal(rl.ppoIsClipped(1.5, 1, 0.2), true);
  assert.equal(rl.ppoIsClipped(1.5, -1, 0.2), false);
});

test("KL leash: reward-model score keeps rising as beta falls, true quality peaks then drops", () => {
  const betas = [5, 2, 1, 0.5, 0.2, 0.05];
  const res = betas.map((b) => rl.klRegularisedPolicy(rl.SUPPORT_REPLIES, b));
  for (let i = 1; i < res.length; i++) assert.ok(res[i].expectedRm >= res[i - 1].expectedRm - 1e-9);
  const q = res.map((r) => r.expectedQuality);
  const peak = q.indexOf(Math.max(...q));
  assert.ok(peak > 0 && peak < q.length - 1, `quality should peak in the middle, got ${q}`);
  close(res[0].pi.reduce((a, b) => a + b, 0), 1);
});

test("GRPO: a group where every answer scores the same gives zero advantage", () => {
  const all = rl.groupAdvantages([1, 1, 1, 1]);
  assert.ok(all.adv.every((a) => a === 0));
  const mixed = rl.groupAdvantages([1, 0, 0, 1]);
  close(mixed.mean, 0.5);
  close(mixed.adv[0], 1, 1e-4);
  close(mixed.adv[1], -1, 1e-4);
});

test("truncation bug underestimates value", () => {
  const t = rl.truncationValues(0.99, 200);
  close(t.correct, 100, 1e-9);
  assert.ok(t.buggyAverage < t.correct);
  close(t.buggy[199], 1, 1e-9);
});
