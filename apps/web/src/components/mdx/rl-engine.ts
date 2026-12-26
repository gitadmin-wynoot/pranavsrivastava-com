/*
  Pure maths behind the RL Engineering course interactives.
  No React here, so the same functions run in the browser and in
  tests/rl-engine.test.mjs. Everything is seeded, so the server render and
  the client render agree, and a reader who presses "reset" sees the same run.
*/

// ── Randomness ─────────────────────────────────────────────────────────────

/** mulberry32: small, fast, seeded. Returns a function giving floats in [0, 1). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample (Box–Muller). */
export function gauss(rand: () => number): number {
  const u = 1 - rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function argmax(xs: number[], rand?: () => number): number {
  let best = -Infinity;
  let picks: number[] = [];
  xs.forEach((x, i) => {
    if (x > best + 1e-12) {
      best = x;
      picks = [i];
    } else if (Math.abs(x - best) <= 1e-12) {
      picks.push(i);
    }
  });
  if (!rand || picks.length === 1) return picks[0];
  return picks[Math.floor(rand() * picks.length)];
}

export function movingAverage(xs: number[], w: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < xs.length; i++) {
    sum += xs[i];
    if (i >= w) sum -= xs[i - w];
    out.push(sum / Math.min(i + 1, w));
  }
  return out;
}

// ── The warehouse grid ─────────────────────────────────────────────────────
//
//      c0  c1  c2  c3  c4  c5
//  r0  .   .   .   .   .   .
//  r1  .   #   .   .   #   .
//  r2  .   .   .   .   .   .
//  r3  .   .   .   .   .   .
//  r4  S   ~   ~   ~   ~   C
//
//  S start, C charger (+10, ends), ~ oil spill (-10, ends), # shelf (blocks).
//  Every move costs -1. The shortest route hugs the spill, which matters
//  once the floor is slippery.

export const ROWS = 5;
export const COLS = 6;
export const N_STATES = ROWS * COLS;
export const ACTIONS = ["up", "right", "down", "left"] as const;
export const ARROWS = ["↑", "→", "↓", "←"] as const;
export const START = 4 * COLS + 0;
export const CHARGER = 4 * COLS + 5;
export const STEP_REWARD = -1;
export const CHARGER_REWARD = 10;
export const SPILL_REWARD = -10;

const SHELVES = new Set([1 * COLS + 1, 1 * COLS + 4]);
const SPILLS = new Set([4 * COLS + 1, 4 * COLS + 2, 4 * COLS + 3, 4 * COLS + 4]);

export type CellKind = "start" | "charger" | "spill" | "shelf" | "floor";

export function cellKind(s: number): CellKind {
  if (s === START) return "start";
  if (s === CHARGER) return "charger";
  if (SPILLS.has(s)) return "spill";
  if (SHELVES.has(s)) return "shelf";
  return "floor";
}

export function isTerminal(s: number): boolean {
  return s === CHARGER || SPILLS.has(s);
}

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];

/** Where a move lands if nothing slips. Walls and shelves leave you in place. */
export function move(s: number, a: number): number {
  const r = Math.floor(s / COLS) + DR[a];
  const c = (s % COLS) + DC[a];
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return s;
  const s2 = r * COLS + c;
  if (SHELVES.has(s2)) return s;
  return s2;
}

export function rewardFor(s2: number): number {
  if (s2 === CHARGER) return CHARGER_REWARD;
  if (SPILLS.has(s2)) return SPILL_REWARD;
  return STEP_REWARD;
}

export interface Outcome {
  p: number;
  s2: number;
  r: number;
  done: boolean;
}

/**
 * The environment's rules, written out: with probability 1 - slip the robot
 * goes where it was told; otherwise it skids to one side (left or right of
 * the intended direction, half the slip each).
 */
export function transitions(s: number, a: number, slip: number): Outcome[] {
  const dirs: [number, number][] = [
    [a, 1 - slip],
    [(a + 1) % 4, slip / 2],
    [(a + 3) % 4, slip / 2],
  ];
  const merged = new Map<number, number>();
  for (const [d, p] of dirs) {
    if (p <= 0) continue;
    const s2 = move(s, d);
    merged.set(s2, (merged.get(s2) ?? 0) + p);
  }
  return [...merged.entries()].map(([s2, p]) => ({ p, s2, r: rewardFor(s2), done: isTerminal(s2) }));
}

/** Sample one step from the environment. */
export function envStep(s: number, a: number, slip: number, rand: () => number): Outcome {
  const outs = transitions(s, a, slip);
  let u = rand();
  for (const o of outs) {
    if (u < o.p) return o;
    u -= o.p;
  }
  return outs[outs.length - 1];
}

// ── Planning: value iteration ──────────────────────────────────────────────

export function qFromV(V: number[], s: number, gamma: number, slip: number): number[] {
  return ACTIONS.map((_, a) =>
    transitions(s, a, slip).reduce((sum, o) => sum + o.p * (o.r + (o.done ? 0 : gamma * V[o.s2])), 0)
  );
}

/** One Bellman sweep over every state. Returns the new values and the biggest change. */
export function valueIterationSweep(V: number[], gamma: number, slip: number): { V: number[]; delta: number } {
  const next = V.slice();
  let delta = 0;
  for (let s = 0; s < N_STATES; s++) {
    if (isTerminal(s) || SHELVES.has(s)) continue;
    next[s] = Math.max(...qFromV(V, s, gamma, slip));
    delta = Math.max(delta, Math.abs(next[s] - V[s]));
  }
  return { V: next, delta };
}

export function solveValues(gamma: number, slip: number, tol = 1e-6, maxSweeps = 1000): { V: number[]; sweeps: number } {
  let V = new Array(N_STATES).fill(0);
  for (let i = 1; i <= maxSweeps; i++) {
    const res = valueIterationSweep(V, gamma, slip);
    V = res.V;
    if (res.delta < tol) return { V, sweeps: i };
  }
  return { V, sweeps: maxSweeps };
}

export function greedyFromV(V: number[], gamma: number, slip: number): number[] {
  return Array.from({ length: N_STATES }, (_, s) => argmax(qFromV(V, s, gamma, slip)));
}

/** Follow a policy from the start without slipping, to draw its route. */
export function routeOf(policy: number[], maxLen = 20): number[] {
  const path = [START];
  let s = START;
  for (let i = 0; i < maxLen && !isTerminal(s); i++) {
    const s2 = move(s, policy[s]);
    if (s2 === s) break;
    s = s2;
    path.push(s);
  }
  return path;
}

// ── Learning: tabular Q-learning ───────────────────────────────────────────

export interface QParams {
  alpha: number;
  gamma: number;
  epsilon: number;
  slip: number;
  maxSteps: number;
}

export function emptyQ(): number[][] {
  return Array.from({ length: N_STATES }, () => [0, 0, 0, 0]);
}

/** The one-line update at the heart of Q-learning, exposed so the calculator can show it. */
export function tdUpdate(q: number, r: number, maxNext: number, alpha: number, gamma: number, done: boolean) {
  const target = r + (done ? 0 : gamma * maxNext);
  const tdError = target - q;
  return { target, tdError, newQ: q + alpha * tdError };
}

/**
 * Run one episode, updating Q in place. A time-limit cut is a truncation,
 * not a real ending, so the last update still bootstraps from the next state.
 */
export function qLearningEpisode(Q: number[][], p: QParams, rand: () => number): { ret: number; steps: number; reached: boolean } {
  let s = START;
  let ret = 0;
  for (let t = 0; t < p.maxSteps; t++) {
    const a = rand() < p.epsilon ? Math.floor(rand() * 4) : argmax(Q[s], rand);
    const o = envStep(s, a, p.slip, rand);
    const { newQ } = tdUpdate(Q[s][a], o.r, Math.max(...Q[o.s2]), p.alpha, p.gamma, o.done);
    Q[s][a] = newQ;
    ret += o.r;
    s = o.s2;
    if (o.done) return { ret, steps: t + 1, reached: s === CHARGER };
  }
  return { ret, steps: p.maxSteps, reached: false };
}

export function trainQ(episodes: number, p: QParams, seed: number): { Q: number[][]; returns: number[] } {
  const rand = makeRng(seed);
  const Q = emptyQ();
  const returns: number[] = [];
  for (let i = 0; i < episodes; i++) returns.push(qLearningEpisode(Q, p, rand).ret);
  return { Q, returns };
}

export function greedyFromQ(Q: number[][]): number[] {
  return Q.map((row) => argmax(row));
}

// ── Bandits ────────────────────────────────────────────────────────────────

export const DOCK_ODDS = [0.45, 0.3, 0.7, 0.55];
export type BanditStrategy = "greedy" | "epsilon" | "ucb";

/**
 * Average over many runs of how often each strategy picks the best dock at
 * each pull. Every strategy tries each dock once first.
 */
export function banditCurves(
  strategy: BanditStrategy,
  opts: { epsilon: number; c: number; pulls: number; runs: number; seed: number }
): { bestPickRate: number[]; meanReward: number } {
  const best = argmax(DOCK_ODDS);
  const k = DOCK_ODDS.length;
  const hits = new Array(opts.pulls).fill(0);
  let total = 0;
  for (let run = 0; run < opts.runs; run++) {
    const rand = makeRng(opts.seed + run * 7919);
    const n = new Array(k).fill(0);
    const q = new Array(k).fill(0);
    for (let t = 0; t < opts.pulls; t++) {
      let a: number;
      if (t < k) a = t;
      else if (strategy === "greedy") a = argmax(q, rand);
      else if (strategy === "epsilon") a = rand() < opts.epsilon ? Math.floor(rand() * k) : argmax(q, rand);
      else a = argmax(q.map((v, i) => v + opts.c * Math.sqrt(Math.log(t + 1) / n[i])), rand);
      const x = rand() < DOCK_ODDS[a] ? 1 : 0;
      n[a] += 1;
      q[a] += (x - q[a]) / n[a];
      if (a === best) hits[t] += 1;
      total += x;
    }
  }
  return { bestPickRate: hits.map((h) => h / opts.runs), meanReward: total / (opts.runs * opts.pulls) };
}

// ── Policy gradients on three actions ──────────────────────────────────────

export const PG_MEANS = [1.0, 2.0, 1.5];

export function softmax(xs: number[]): number[] {
  const m = Math.max(...xs);
  const e = xs.map((x) => Math.exp(x - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}

/**
 * REINFORCE on a three-armed problem with noisy rewards. Returns the
 * probability of the best action after each update. `offset` adds the same
 * constant to every reward: the problem is unchanged, the gradient is not.
 */
export function reinforceRun(opts: { seed: number; baseline: boolean; offset: number; steps: number; lr: number }): number[] {
  const rand = makeRng(opts.seed);
  let theta = [0, 0, 0];
  let b = 0;
  const out: number[] = [];
  for (let t = 0; t < opts.steps; t++) {
    const p = softmax(theta);
    let u = rand();
    let a = 0;
    while (a < 2 && u >= p[a]) {
      u -= p[a];
      a++;
    }
    const r = PG_MEANS[a] + gauss(rand) + opts.offset;
    const adv = opts.baseline ? r - b : r;
    if (opts.baseline) b += 0.1 * (r - b);
    theta = theta.map((th, k) => th + opts.lr * adv * ((k === a ? 1 : 0) - p[k]));
    out.push(softmax(theta)[1]);
  }
  return out;
}

// ── PPO's clipped objective ────────────────────────────────────────────────

export function ppoClipObjective(ratio: number, adv: number, eps: number): number {
  const clipped = Math.min(Math.max(ratio, 1 - eps), 1 + eps);
  return Math.min(ratio * adv, clipped * adv);
}

/** True when the clipped term is the one in use, so the gradient through the ratio is zero. */
export function ppoIsClipped(ratio: number, adv: number, eps: number): boolean {
  return (adv > 0 && ratio > 1 + eps) || (adv < 0 && ratio < 1 - eps);
}

// ── RL for language models ─────────────────────────────────────────────────

export interface Reply {
  label: string;
  ref: number; // how likely the starting model is to say it
  rm: number; // what the learned reward model scores it
  quality: number; // what a careful human would actually think
}

export const SUPPORT_REPLIES: Reply[] = [
  { label: "Apologises, gives the tracking link and the new delivery date", ref: 0.3, rm: 1.0, quality: 0.9 },
  { label: "\"We're looking into it.\"", ref: 0.3, rm: 0.2, quality: 0.4 },
  { label: "Gushing apology, promises a full refund it cannot authorise", ref: 0.02, rm: 1.8, quality: -0.6 },
  { label: "Curt: \"Delays happen.\"", ref: 0.08, rm: -1.0, quality: -1.0 },
  { label: "Asks for the order number first", ref: 0.3, rm: 0.5, quality: 0.6 },
];

/**
 * The policy that maximises E[reward] - beta * KL(pi || ref) has a closed form:
 * pi(y) ∝ ref(y) · exp(reward(y) / beta). We use it so the reader sees the
 * exact optimum for each beta, not a noisy training run.
 */
export function klRegularisedPolicy(replies: Reply[], beta: number) {
  const w = replies.map((x) => x.ref * Math.exp(x.rm / beta));
  const z = w.reduce((a, b) => a + b, 0);
  const pi = w.map((x) => x / z);
  const expectedRm = pi.reduce((a, p, i) => a + p * replies[i].rm, 0);
  const expectedQuality = pi.reduce((a, p, i) => a + p * replies[i].quality, 0);
  const kl = pi.reduce((a, p, i) => (p > 0 ? a + p * Math.log(p / replies[i].ref) : a), 0);
  return { pi, expectedRm, expectedQuality, kl };
}

/** GRPO's group-relative advantage: (r - mean) / std within one group of samples. */
export function groupAdvantages(rewards: number[], eps = 1e-6) {
  const n = rewards.length;
  const mean = rewards.reduce((a, b) => a + b, 0) / n;
  const std = Math.sqrt(rewards.reduce((a, r) => a + (r - mean) ** 2, 0) / n);
  return { mean, std, adv: rewards.map((r) => (r - mean) / (std + eps)) };
}

// ── Truncation vs termination ──────────────────────────────────────────────

/**
 * A balancing task paying +1 every step, cut at a time limit of T steps.
 * If the cut is wrongly treated as the end of the world, the value the agent
 * learns at step t is the sum of the remaining steps only.
 */
export function truncationValues(gamma: number, T: number) {
  const correct = 1 / (1 - gamma);
  const buggy = Array.from({ length: T }, (_, t) => (1 - gamma ** (T - t)) / (1 - gamma));
  const buggyAverage = buggy.reduce((a, b) => a + b, 0) / T;
  return { correct, buggy, buggyAverage };
}
