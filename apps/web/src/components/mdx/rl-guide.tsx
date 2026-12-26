"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  ARROWS,
  CHARGER,
  COLS,
  DOCK_ODDS,
  N_STATES,
  ROWS,
  START,
  SUPPORT_REPLIES,
  banditCurves,
  cellKind,
  emptyQ,
  envStep,
  greedyFromQ,
  greedyFromV,
  groupAdvantages,
  isTerminal,
  klRegularisedPolicy,
  makeRng,
  move,
  movingAverage,
  ppoClipObjective,
  ppoIsClipped,
  qLearningEpisode,
  reinforceRun,
  routeOf,
  solveValues,
  tdUpdate,
  trainQ,
  truncationValues,
  valueIterationSweep,
  type QParams,
} from "./rl-engine";

/*
  Interactives for the RL Engineering course. The maths lives in rl-engine.ts
  and is tested in tests/rl-engine.test.mjs. Every simulation here really
  runs: the Q-learning grid learns, the bandit strategies are averaged over
  hundreds of seeded runs, and the KL leash uses the exact optimum.
*/

// ── Shared pieces ──────────────────────────────────────────────────────────

function Frame({ title, children, foot }: { title: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <figure className="not-prose my-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900/60 dark:to-zinc-950 overflow-hidden">
      <div className="border-b border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
        {title}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
      {foot && (
        <div className="border-t border-zinc-200 dark:border-zinc-800 px-4 py-2 text-[11px] text-zinc-400">{foot}</div>
      )}
    </figure>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
        active
          ? "border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
          : "border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
      )}
    >
      {children}
    </button>
  );
}

function Button({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-[12px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-zinc-500 disabled:opacity-40 disabled:cursor-not-allowed"
    >
      {children}
    </button>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block text-[12px] text-zinc-500 dark:text-zinc-400">
      {label}{" "}
      <b className="text-zinc-900 dark:text-zinc-100 tabular-nums">{format ? format(value) : value}</b>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-blue-500"
      />
    </label>
  );
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 text-center">
      <div className="text-[10px] uppercase tracking-wide text-zinc-400">{label}</div>
      <div
        className={cn(
          "text-sm font-semibold tabular-nums",
          tone === "good" && "text-emerald-600 dark:text-emerald-400",
          tone === "bad" && "text-rose-600 dark:text-rose-400",
          !tone && "text-zinc-900 dark:text-zinc-100"
        )}
      >
        {value}
      </div>
    </div>
  );
}

interface Series {
  points: number[];
  color: string;
  width?: number;
  opacity?: number;
  dashed?: boolean;
}

/** A small hand-rolled SVG line chart. x is the index of each point. */
function LineChart({
  series,
  yMin,
  yMax,
  height = 160,
  xLabel,
  yLabel,
  hLines = [],
  xCount,
  marker,
  vLines = [],
}: {
  series: Series[];
  yMin: number;
  yMax: number;
  height?: number;
  xLabel?: string;
  yLabel?: string;
  hLines?: { y: number; label: string }[];
  xCount?: number;
  marker?: { i: number; v: number };
  vLines?: number[];
}) {
  const W = 560;
  const H = height;
  const pad = { l: 34, r: 8, t: 8, b: 22 };
  const n = xCount ?? Math.max(2, ...series.map((s) => s.points.length));
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);
  const ticks = [yMin, (yMin + yMax) / 2, yMax];
  const fmt = (v: number) => (Math.abs(v) >= 10 || Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto text-zinc-400" role="img" aria-label={yLabel ?? "chart"}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity={0.15} />
          <text x={pad.l - 4} y={y(t) + 3} textAnchor="end" fontSize={9} fill="currentColor">
            {fmt(t)}
          </text>
        </g>
      ))}
      {hLines.map((h) => (
        <g key={h.label}>
          <line x1={pad.l} x2={W - pad.r} y1={y(h.y)} y2={y(h.y)} stroke="currentColor" strokeDasharray="4 3" strokeOpacity={0.6} />
          <text x={W - pad.r - 2} y={y(h.y) - 3} textAnchor="end" fontSize={9} fill="currentColor">
            {h.label}
          </text>
        </g>
      ))}
      {vLines.map((i) => (
        <line key={`v${i}`} x1={x(i)} x2={x(i)} y1={pad.t} y2={H - pad.b} stroke="currentColor" strokeDasharray="2 3" strokeOpacity={0.5} />
      ))}
      {series.map((s, k) =>
        s.points.length > 1 ? (
          <polyline
            key={k}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 1.8}
            strokeOpacity={s.opacity ?? 1}
            strokeDasharray={s.dashed ? "5 4" : undefined}
            points={s.points.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
          />
        ) : null
      )}
      {marker && <circle cx={x(marker.i)} cy={y(marker.v)} r={5} fill="#f43f5e" stroke="white" strokeWidth={1.5} />}
      {xLabel && (
        <text x={W - pad.r} y={H - 4} textAnchor="end" fontSize={9} fill="currentColor">
          {xLabel}
        </text>
      )}
      {yLabel && (
        <text x={pad.l + 2} y={pad.t + 9} fontSize={9} fill="currentColor">
          {yLabel}
        </text>
      )}
    </svg>
  );
}

const fmt1 = (v: number) => v.toFixed(1);
const fmt2 = (v: number) => v.toFixed(2);
const pct = (v: number) => `${Math.round(v * 100)}%`;

// ── The warehouse grid, drawn ──────────────────────────────────────────────

function valueTint(v: number, lo: number, hi: number): string {
  if (!Number.isFinite(v) || hi === lo) return "transparent";
  // One scale for both colours, so a slightly negative square is faintly red, not as red as the worst one.
  const scale = Math.max(Math.abs(lo), Math.abs(hi), 1e-9);
  const t = Math.min(1, Math.abs(v) / scale);
  return v >= 0 ? `rgba(16,185,129,${(0.08 + 0.4 * t).toFixed(2)})` : `rgba(244,63,94,${(0.08 + 0.4 * t).toFixed(2)})`;
}

function Grid({
  render,
  highlight,
  robot,
  tint,
}: {
  render?: (s: number) => ReactNode;
  highlight?: Set<number>;
  robot?: number;
  tint?: (s: number) => string;
}) {
  return (
    <div
      className="grid gap-1 w-full max-w-md mx-auto"
      style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: ROWS * COLS }, (_, s) => {
        const kind = cellKind(s);
        const base =
          kind === "shelf"
            ? "bg-zinc-300 dark:bg-zinc-700 border-zinc-300 dark:border-zinc-700"
            : kind === "spill"
              ? "bg-rose-100 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900"
              : kind === "charger"
                ? "bg-emerald-100 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800"
                : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800";
        const label = kind === "shelf" ? "shelf" : kind === "spill" ? "oil" : kind === "charger" ? "charger" : kind === "start" ? "start" : "";
        const isFloor = kind === "floor" || kind === "start";
        return (
          <div
            key={s}
            className={cn(
              "relative aspect-square rounded-md border flex flex-col items-center justify-center text-[10px] leading-tight",
              base,
              highlight?.has(s) && "ring-2 ring-blue-400 dark:ring-blue-500"
            )}
            style={isFloor && tint ? { backgroundColor: tint(s) } : undefined}
          >
            {label && <span className="absolute top-0.5 left-1 text-[8px] uppercase tracking-wide text-zinc-400">{label}</span>}
            {robot === s ? (
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-600 text-white text-[10px] font-bold shadow">M</span>
            ) : (
              render?.(s)
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Module 1: drive the robot yourself ─────────────────────────────────────

const MOVE_NAMES = ["up", "right", "down", "left"];

export function GridPlayground() {
  const [slippery, setSlippery] = useState(false);
  const [s, setS] = useState(START);
  const [log, setLog] = useState<{ from: number; a: number; to: number; r: number }[]>([]);
  const [done, setDone] = useState(false);
  const rand = useRef(makeRng(7));

  const reset = (slip = slippery) => {
    setS(START);
    setLog([]);
    setDone(false);
    rand.current = makeRng(7);
    setSlippery(slip);
  };
  const act = (a: number) => {
    if (done) return;
    const o = envStep(s, a, slippery ? 0.2 : 0, rand.current);
    setLog((l) => [...l, { from: s, a, to: o.s2, r: o.r }]);
    setS(o.s2);
    if (o.done || log.length + 1 >= 30) setDone(true);
  };
  const ret = log.reduce((a, x) => a + x.r, 0);
  const name = (x: number) => `(${Math.floor(x / COLS)},${x % COLS})`;
  const ending = done ? (s === CHARGER ? "Charged. Episode over." : isTerminal(s) ? "Into the oil. Episode over." : "Out of time after 30 moves.") : "";

  return (
    <Frame
      title="You are the agent. Get Moss to the charger."
      foot="Every move costs -1. The charger pays +10 and the oil pays -10; both end the episode. The best possible score on a dry floor is +4."
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={!slippery} onClick={() => reset(false)}>
          Dry floor
        </Chip>
        <Chip active={slippery} onClick={() => reset(true)}>
          Slippery floor (20% skid)
        </Chip>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_13rem]">
        <Grid robot={s} />
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5 w-36 mx-auto">
            <span />
            <Button onClick={() => act(0)} disabled={done}>↑</Button>
            <span />
            <Button onClick={() => act(3)} disabled={done}>←</Button>
            <Button onClick={() => reset()}>↺</Button>
            <Button onClick={() => act(1)} disabled={done}>→</Button>
            <span />
            <Button onClick={() => act(2)} disabled={done}>↓</Button>
            <span />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Moves" value={log.length} />
            <Stat label="Return" value={ret} tone={ret > 0 ? "good" : ret < 0 ? "bad" : undefined} />
          </div>
          {ending && <p className="text-[12px] font-medium text-zinc-700 dark:text-zinc-200">{ending}</p>}
        </div>
      </div>
      <div className="mt-4 max-h-36 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
        {log.length === 0 && <div className="text-zinc-400">The trajectory appears here: state, action, reward, next state.</div>}
        {log.map((x, i) => (
          <div key={i}>
            t={i} s={name(x.from)} a={MOVE_NAMES[x.a]} r={x.r > 0 ? `+${x.r}` : x.r} s′={name(x.to)}
            {slippery && x.to !== x.from && x.to !== move(x.from, x.a) ? "  (skidded)" : ""}
          </div>
        ))}
      </div>
    </Frame>
  );
}

// ── Module 2: four charging docks ──────────────────────────────────────────

const DOCKS = ["Dock A", "Dock B", "Dock C", "Dock D"];

export function BanditArena() {
  const [pulls, setPulls] = useState<number[]>([0, 0, 0, 0]);
  const [wins, setWins] = useState<number[]>([0, 0, 0, 0]);
  const [revealed, setRevealed] = useState(false);
  const [last, setLast] = useState<{ dock: number; ok: boolean } | null>(null);
  const rand = useRef(makeRng(3));
  const [epsilon, setEpsilon] = useState(0.1);
  const [c, setC] = useState(0.5);
  const budget = 20;
  const used = pulls.reduce((a, b) => a + b, 0);

  const pull = (k: number) => {
    if (used >= budget) return;
    const ok = rand.current() < DOCK_ODDS[k];
    setPulls((p) => p.map((x, i) => (i === k ? x + 1 : x)));
    setWins((w) => w.map((x, i) => (i === k && ok ? x + 1 : x)));
    setLast({ dock: k, ok });
  };
  const reset = () => {
    setPulls([0, 0, 0, 0]);
    setWins([0, 0, 0, 0]);
    setRevealed(false);
    setLast(null);
    rand.current = makeRng(3);
  };

  const curves = useMemo(() => {
    const o = { epsilon, c, pulls: 600, runs: 150, seed: 11 };
    return {
      greedy: banditCurves("greedy", o),
      epsilon: banditCurves("epsilon", o),
      ucb: banditCurves("ucb", o),
    };
  }, [epsilon, c]);

  const total = wins.reduce((a, b) => a + b, 0);

  return (
    <Frame
      title="Four charging docks. Some are flaky. You have 20 tries."
      foot="Each dock charges successfully with a fixed, hidden probability. The strategy chart averages 150 seeded runs of 600 tries each."
    >
      <p className="text-[12px] text-zinc-500">Part 1. Pick a dock, see if Moss charged. Try to finish with as many successes as you can.</p>
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {DOCKS.map((d, k) => (
          <button
            key={d}
            type="button"
            onClick={() => pull(k)}
            disabled={used >= budget}
            className={cn(
              "rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed",
              last?.dock === k
                ? last.ok
                  ? "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30"
                  : "border-rose-400 bg-rose-50 dark:bg-rose-950/30"
                : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-400"
            )}
          >
            <div className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-100">{d}</div>
            <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
              {wins[k]} / {pulls[k]} charged
            </div>
            <div className="text-[11px] text-zinc-400 tabular-nums">estimate {pulls[k] ? pct(wins[k] / pulls[k]) : "?"}</div>
            {revealed && <div className="mt-1 text-[11px] font-medium text-blue-600 dark:text-blue-400">true {pct(DOCK_ODDS[k])}</div>}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
        <span className="text-zinc-600 dark:text-zinc-300 tabular-nums">
          Tries left <b>{budget - used}</b> · successes <b>{total}</b>
        </span>
        <Button onClick={() => setRevealed(true)}>Reveal the true odds</Button>
        <Button onClick={reset}>Start again</Button>
      </div>
      {used >= budget && (
        <p className="mt-2 text-[12px] text-zinc-600 dark:text-zinc-300">
          Always using the best dock would average {Math.round(DOCK_ODDS[2] * budget)} successes out of 20. How sure were you about which dock that was, and when did you stop checking the others?
        </p>
      )}

      <div className="mt-6 border-t border-zinc-200 dark:border-zinc-800 pt-4">
        <p className="text-[12px] text-zinc-500">Part 2. Three strategies play the same game for 600 tries. The lines show how often each picks the best dock (C) at each try.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Slider label="ε for ε-greedy (how often to explore at random)" value={epsilon} min={0} max={0.3} step={0.01} onChange={setEpsilon} format={fmt2} />
          <Slider label="c for UCB (size of the curiosity bonus)" value={c} min={0.1} max={2} step={0.1} onChange={setC} format={fmt1} />
        </div>
        <div className="mt-3">
          <LineChart
            yMin={0}
            yMax={1}
            yLabel="share of runs picking the best dock"
            xLabel="try →"
            series={[
              { points: movingAverage(curves.greedy.bestPickRate, 15), color: "#a1a1aa" },
              { points: movingAverage(curves.epsilon.bestPickRate, 15), color: "#3b82f6" },
              { points: movingAverage(curves.ucb.bestPickRate, 15), color: "#10b981" },
            ]}
          />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Stat label="Greedy · mean reward" value={fmt2(curves.greedy.meanReward)} />
          <Stat label="Epsilon-greedy · mean reward" value={fmt2(curves.epsilon.meanReward)} />
          <Stat label="UCB · mean reward" value={fmt2(curves.ucb.meanReward)} />
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-500">
          <span><span className="inline-block w-3 h-0.5 bg-zinc-400 align-middle mr-1" />greedy</span>
          <span><span className="inline-block w-3 h-0.5 bg-blue-500 align-middle mr-1" />ε-greedy</span>
          <span><span className="inline-block w-3 h-0.5 bg-emerald-500 align-middle mr-1" />UCB</span>
        </div>
        <p className="mt-3 text-[12px] text-zinc-500">
          Set ε to 0 and the blue line drops to the grey one: with no exploration, ε-greedy is just greedy. Push ε up to 0.3 and it finds dock C quickly but keeps wasting tries on the others forever.
        </p>
      </div>
    </Frame>
  );
}

// ── Module 3: how far ahead does the agent look? ───────────────────────────

export function DiscountDial() {
  const [gamma, setGamma] = useState(0.9);
  const weights = Array.from({ length: 25 }, (_, k) => gamma ** k);
  const snack = 3 * gamma ** 2;
  const feast = 10 * gamma ** 12;
  const horizon = 1 / (1 - gamma);
  const cross = Math.pow(3 / 10, 1 / 10);
  return (
    <Frame
      title="The discount factor γ. Drag it and watch what Moss decides."
      foot={`The two choices are worth the same when γ ≈ ${cross.toFixed(3)}. Step costs are left out here to keep one idea on screen.`}
    >
      <Slider label="γ (gamma)" value={gamma} min={0.5} max={0.99} step={0.01} onChange={setGamma} format={fmt2} />
      <div className="mt-4">
        <div className="text-[11px] text-zinc-400 mb-1">How much a reward k steps from now counts, compared with a reward right now</div>
        <div className="flex items-end gap-0.5 h-24">
          {weights.map((w, k) => (
            <div key={k} className="flex-1 flex flex-col items-center justify-end h-full">
              <div className="w-full rounded-t bg-blue-500/80 transition-all duration-200" style={{ height: `${(w * 100).toFixed(2)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-zinc-400 mt-1">
          <span>now</span>
          <span>12 steps</span>
          <span>24 steps</span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className={cn("rounded-xl border p-3", snack > feast ? "border-blue-400 bg-blue-50 dark:bg-blue-950/30" : "border-zinc-200 dark:border-zinc-800")}>
          <div className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-100">Top-up pad, 2 steps away, +3</div>
          <div className="text-[11px] text-zinc-500 tabular-nums">worth 3 × γ² = {fmt2(snack)}</div>
        </div>
        <div className={cn("rounded-xl border p-3", feast >= snack ? "border-blue-400 bg-blue-50 dark:bg-blue-950/30" : "border-zinc-200 dark:border-zinc-800")}>
          <div className="text-[12px] font-semibold text-zinc-800 dark:text-zinc-100">Main charger, 12 steps away, +10</div>
          <div className="text-[11px] text-zinc-500 tabular-nums">worth 10 × γ¹² = {fmt2(feast)}</div>
        </div>
      </div>
      <p className="mt-3 text-[12px] text-zinc-600 dark:text-zinc-300">
        Moss heads for the <b>{snack > feast ? "top-up pad" : "main charger"}</b>. A rough rule: with γ = {fmt2(gamma)}, the agent mostly cares about the next{" "}
        <b className="tabular-nums">{Math.round(horizon)}</b> steps (1 / (1 − γ)).
      </p>
    </Frame>
  );
}

// ── Module 4: value iteration, one sweep at a time ─────────────────────────

export function ValueIterationGrid() {
  const [gamma, setGamma] = useState(0.95);
  const [slip, setSlip] = useState(0);
  const [V, setV] = useState<number[]>(() => new Array(N_STATES).fill(0));
  const [sweeps, setSweeps] = useState(0);
  const [delta, setDelta] = useState<number | null>(null);

  const reset = (g = gamma, sl = slip) => {
    setGamma(g);
    setSlip(sl);
    setV(new Array(N_STATES).fill(0));
    setSweeps(0);
    setDelta(null);
  };
  const sweep = () => {
    const r = valueIterationSweep(V, gamma, slip);
    setV(r.V);
    setSweeps((n) => n + 1);
    setDelta(r.delta);
  };
  const solve = () => {
    const r = solveValues(gamma, slip);
    setV(r.V);
    setSweeps((n) => n + r.sweeps);
    setDelta(0);
  };

  const policy = greedyFromV(V, gamma, slip);
  const converged = delta !== null && delta < 1e-4;
  const route = new Set(converged ? routeOf(policy) : []);
  const floorVals = V.filter((_, s) => !isTerminal(s) && cellKind(s) !== "shelf");
  const lo = Math.min(...floorVals);
  const hi = Math.max(...floorVals);

  return (
    <Frame
      title="Value iteration: Moss knows the rules and plans before moving."
      foot="Each number is V(s), the return Moss expects from that square if it acts well from there on. Arrows show the best move given the current numbers."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="γ" value={gamma} min={0.8} max={0.99} step={0.01} onChange={(g) => reset(g, slip)} format={fmt2} />
        <Slider label="Skid chance on each move" value={slip} min={0} max={0.3} step={0.05} onChange={(s) => reset(gamma, s)} format={pct} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={sweep}>One sweep</Button>
        <Button onClick={solve}>Sweep until it settles</Button>
        <Button onClick={() => reset()}>Reset to zero</Button>
      </div>
      <div className="mt-4">
        <Grid
          highlight={route}
          tint={(s) => (sweeps ? valueTint(V[s], lo, hi) : "transparent")}
          render={(s) =>
            cellKind(s) === "floor" || cellKind(s) === "start" ? (
              <>
                <span className="tabular-nums text-[11px] font-semibold text-zinc-700 dark:text-zinc-200">{fmt1(V[s])}</span>
                {sweeps > 0 && <span className="text-zinc-500 text-[12px]">{ARROWS[policy[s]]}</span>}
              </>
            ) : null
          }
        />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Sweeps" value={sweeps} />
        <Stat label="Biggest change" value={delta === null ? "–" : delta < 1e-4 ? "≈ 0" : fmt2(delta)} />
        <Stat label="Route length" value={converged ? `${route.size - 1} moves` : "not settled"} />
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {sweeps === 0 && "Press “One sweep” a few times. Value spreads outward from the charger, one square per sweep."}
        {sweeps > 0 && !converged && "Still moving. Squares far from the charger have not heard about it yet."}
        {converged && slip === 0 && "Settled. On a dry floor the best route runs straight along the oil: it is the shortest, and nothing can go wrong."}
        {converged && slip > 0 && "Settled. With skids possible, the route climbs away from the oil. The plan pays a few extra moves to avoid a -10."}
      </p>
    </Frame>
  );
}

// ── Module 5: one Q-learning update, by hand ───────────────────────────────

export function TdCalculator() {
  const [q, setQ] = useState(2);
  const [r, setR] = useState(-1);
  const [next, setNext] = useState(6);
  const [alpha, setAlpha] = useState(0.5);
  const [gamma, setGamma] = useState(0.9);
  const [done, setDone] = useState(false);
  const u = tdUpdate(q, r, next, alpha, gamma, done);
  return (
    <Frame title="One Q-learning update. Change any number and follow the arithmetic.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Current guess Q(s, a)" value={q} min={-10} max={10} step={0.5} onChange={setQ} format={fmt1} />
        <Slider label="Reward r you just got" value={r} min={-10} max={10} step={1} onChange={setR} />
        <Slider label="Best guess at the next square, max Q(s′, ·)" value={next} min={-10} max={10} step={0.5} onChange={setNext} format={fmt1} />
        <Slider label="Learning rate α" value={alpha} min={0.05} max={1} step={0.05} onChange={setAlpha} format={fmt2} />
        <Slider label="Discount γ" value={gamma} min={0.5} max={0.99} step={0.01} onChange={setGamma} format={fmt2} />
        <label className="flex items-center gap-2 text-[12px] text-zinc-500 dark:text-zinc-400 self-end pb-1">
          <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} className="accent-blue-500" />
          s′ is the end of the episode (charger or oil)
        </label>
      </div>
      <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 font-mono text-[12px] leading-relaxed text-zinc-700 dark:text-zinc-300 space-y-1">
        <div>
          target   = r {done ? "" : "+ γ · max Q(s′)"} = {r}
          {done ? "" : ` + ${fmt2(gamma)} × ${fmt1(next)}`} = <b>{fmt2(u.target)}</b>
        </div>
        <div>
          TD error = target − Q(s,a) = {fmt2(u.target)} − {fmt1(q)} = <b className={u.tdError >= 0 ? "text-emerald-600" : "text-rose-600"}>{fmt2(u.tdError)}</b>
        </div>
        <div>
          new Q    = Q + α · TD error = {fmt1(q)} + {fmt2(alpha)} × {fmt2(u.tdError)} = <b>{fmt2(u.newQ)}</b>
        </div>
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {Math.abs(u.tdError) < 0.05
          ? "The TD error is about zero: the guess already agrees with what just happened, so nothing changes."
          : u.tdError > 0
            ? "Better than expected, so the guess moves up. α decides how far: α = 1 jumps straight to the target, a small α nudges."
            : "Worse than expected, so the guess moves down. One bad surprise does not erase it; α limits the step."}
      </p>
    </Frame>
  );
}

// ── Module 5: a Q-learning agent that really trains ────────────────────────

export function QLearningLab() {
  const [alpha, setAlpha] = useState(0.5);
  const [epsilon, setEpsilon] = useState(0.1);
  const [gamma, setGamma] = useState(0.95);
  const [slip, setSlip] = useState(0);
  // Q-table and returns are state; the random generator lives in a ref and is
  // only touched inside click handlers, so "Reset" replays the same seeded run.
  const [{ Q, returns }, setRun] = useState(() => ({ Q: emptyQ(), returns: [] as number[] }));
  const rand = useRef<() => number>(makeRng(1));

  const params: QParams = { alpha, gamma, epsilon, slip, maxSteps: 50 };
  const train = (n: number) => {
    const nextQ = Q.map((row) => row.slice());
    const nextReturns = returns.slice();
    for (let i = 0; i < n; i++) nextReturns.push(qLearningEpisode(nextQ, params, rand.current).ret);
    setRun({ Q: nextQ, returns: nextReturns });
  };
  const reset = () => {
    rand.current = makeRng(1);
    setRun({ Q: emptyQ(), returns: [] });
  };

  const policy = greedyFromQ(Q);
  const maxQ = Q.map((row) => Math.max(...row));
  const visited = Q.map((row) => row.some((x) => x !== 0));
  const route = routeOf(policy);
  const reaches = route[route.length - 1] === CHARGER;
  const floorVals = maxQ.filter((_, s) => visited[s]);
  const lo = floorVals.length ? Math.min(...floorVals) : 0;
  const hi = floorVals.length ? Math.max(...floorVals) : 0;
  const recent = returns.slice(-20);
  const recentAvg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null;

  return (
    <Frame
      title="A Q-learning agent, training live in your browser."
      foot="Same grid, but now Moss does not know the rules. It learns only from the rewards it gets. Episodes stop after 50 moves. Seeded, so “Reset” replays the same run."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Learning rate α" value={alpha} min={0.05} max={1} step={0.05} onChange={setAlpha} format={fmt2} />
        <Slider label="Exploration ε" value={epsilon} min={0} max={0.5} step={0.05} onChange={setEpsilon} format={fmt2} />
        <Slider label="Discount γ" value={gamma} min={0.8} max={0.99} step={0.01} onChange={setGamma} format={fmt2} />
        <Slider label="Skid chance" value={slip} min={0} max={0.3} step={0.05} onChange={setSlip} format={pct} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => train(1)}>Train 1 episode</Button>
        <Button onClick={() => train(10)}>Train 10</Button>
        <Button onClick={() => train(100)}>Train 100</Button>
        <Button onClick={reset}>Reset</Button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <Grid
            highlight={returns.length ? new Set(route) : undefined}
            tint={(s) => (visited[s] ? valueTint(maxQ[s], lo, hi) : "transparent")}
            render={(s) =>
              (cellKind(s) === "floor" || cellKind(s) === "start") && visited[s] ? (
                <>
                  <span className="text-zinc-600 dark:text-zinc-300 text-[13px]">{ARROWS[policy[s]]}</span>
                  <span className="tabular-nums text-[9px] text-zinc-500">{fmt1(maxQ[s])}</span>
                </>
              ) : null
            }
          />
          <p className="mt-2 text-[11px] text-center text-zinc-400">Arrow: best known move. Number: max Q. Blue ring: the route Moss would take now.</p>
        </div>
        <div>
          <LineChart
            yMin={-60}
            yMax={10}
            yLabel="return per episode (20-episode average)"
            xLabel="episode →"
            hLines={[{ y: 4, label: "best possible: +4" }]}
            series={[
              { points: returns, color: "#93c5fd", width: 1, opacity: 0.6 },
              { points: movingAverage(returns, 20), color: "#2563eb" },
            ]}
          />
          <div className="mt-2 grid grid-cols-3 gap-2">
            <Stat label="Episodes" value={returns.length} />
            <Stat label="Recent avg" value={recentAvg === null ? "–" : fmt1(recentAvg)} />
            <Stat label="Route" value={returns.length === 0 ? "–" : reaches ? `${route.length - 1} moves` : "lost"} tone={returns.length ? (reaches ? "good" : "bad") : undefined} />
          </div>
        </div>
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        Try this: train 100 episodes with ε = 0.1. The route settles on the short path along the oil, yet the average return stays below +4, because one random move in ten sometimes tips Moss into the spill. The greedy route is the best one. The behaviour while learning is not.
      </p>
    </Frame>
  );
}

// ── Module 6: why the table breaks ─────────────────────────────────────────

const TABLE_CASES = [
  { name: "This grid", note: "30 squares, 4 moves.", log10: Math.log10(30) },
  { name: "+ battery level", note: "Same grid, battery 0–100%.", log10: Math.log10(30 * 101) },
  { name: "Real warehouse", note: "40 × 40 floor, three robots, each anywhere.", log10: 3 * Math.log10(1600) },
  { name: "+ shelf contents", note: "Also which of 200 shelves are full.", log10: 3 * Math.log10(1600) + 200 * Math.log10(2) },
  { name: "Camera frame", note: "One 84 × 84 greyscale image, 256 shades per pixel.", log10: 84 * 84 * Math.log10(256) },
];

export function TableSize() {
  const [i, setI] = useState(0);
  const c = TABLE_CASES[i];
  const states = c.log10 < 7 ? Math.round(10 ** c.log10).toLocaleString("en-GB") : `about 10^${Math.floor(c.log10).toLocaleString("en-GB")}`;
  return (
    <Frame title="How many rows would the Q-table need?" foot="For scale: the observable universe holds roughly 10^80 atoms.">
      <div className="flex flex-wrap gap-1.5">
        {TABLE_CASES.map((x, k) => (
          <Chip key={x.name} active={k === i} onClick={() => setI(k)}>
            {x.name}
          </Chip>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">{c.note}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Distinct states" value={states} />
        <Stat label="Could you store it?" value={c.log10 < 9 ? "yes" : c.log10 < 12 ? "barely" : "no"} tone={c.log10 < 9 ? "good" : "bad"} />
      </div>
      <div className="mt-3 h-3 w-full rounded bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
        <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${Math.min(100, (Math.log10(c.log10 + 1) / Math.log10(17000)) * 100).toFixed(1)}%` }} />
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {c.log10 < 9
          ? "A table works. Each state gets its own row and its own learned values."
          : "No table can hold this, and the agent would never visit most rows even once. It needs to generalise: guess the value of a state it has never seen from states that look similar. That is what a neural network is for."}
      </p>
    </Frame>
  );
}

// ── Module 6: why a replay buffer helps ────────────────────────────────────

const AISLES = [
  { name: "Aisle 1", cls: "bg-sky-400" },
  { name: "Aisle 2", cls: "bg-amber-400" },
  { name: "Aisle 3", cls: "bg-violet-400" },
  { name: "Charger bay", cls: "bg-emerald-400" },
];

function makeStream(len: number): number[] {
  const rand = makeRng(42);
  const out: number[] = [];
  let a = 0;
  while (out.length < len) {
    const run = 12 + Math.floor(rand() * 14);
    for (let i = 0; i < run && out.length < len; i++) out.push(a);
    a = (a + 1 + Math.floor(rand() * 3)) % 4;
  }
  return out;
}

const STREAM = makeStream(400);

export function ReplayBufferDemo() {
  const [t, setT] = useState(120);
  const [mode, setMode] = useState<"recent" | "replay">("recent");
  const batch = useMemo(() => {
    if (mode === "recent") return STREAM.slice(t - 16, t);
    const rand = makeRng(t * 13 + 5);
    const start = Math.max(0, t - 200);
    return Array.from({ length: 16 }, () => STREAM[start + Math.floor(rand() * (t - start))]);
  }, [t, mode]);
  const counts = AISLES.map((_, k) => batch.filter((x) => x === k).length);
  const window = STREAM.slice(Math.max(0, t - 80), t);

  return (
    <Frame title="What does one training batch look like?" foot="Each square is one transition Moss experienced. The buffer keeps the last 200; a batch is 16 transitions.">
      <div className="flex flex-wrap gap-1.5">
        <Chip active={mode === "recent"} onClick={() => setMode("recent")}>
          Learn from the last 16 steps
        </Chip>
        <Chip active={mode === "replay"} onClick={() => setMode("replay")}>
          Sample 16 from the replay buffer
        </Chip>
      </div>
      <div className="mt-4">
        <div className="text-[11px] text-zinc-400 mb-1">Moss&apos;s recent experience, oldest on the left</div>
        <div className="flex gap-px flex-wrap">
          {window.map((a, i) => (
            <span key={i} className={cn("w-2.5 h-4 rounded-sm", AISLES[a].cls, mode === "recent" && i >= window.length - 16 ? "ring-2 ring-zinc-900 dark:ring-white" : "opacity-80")} />
          ))}
        </div>
      </div>
      <div className="mt-4">
        <div className="text-[11px] text-zinc-400 mb-1">The batch the network trains on</div>
        <div className="flex gap-1">
          {batch.map((a, i) => (
            <span key={i} className={cn("w-5 h-5 rounded", AISLES[a].cls)} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-500">
          {AISLES.map((a, k) => (
            <span key={a.name}>
              <span className={cn("inline-block w-2.5 h-2.5 rounded-sm align-middle mr-1", a.cls)} />
              {a.name}: <b className="tabular-nums">{counts[k]}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => setT((x) => Math.min(STREAM.length, x + 16))} disabled={t >= STREAM.length}>
          Next batch
        </Button>
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {mode === "recent"
          ? "Most batches come from one place. The network spends a few updates getting very good at Aisle 2 and quietly forgets Aisle 1, then swings back. Consecutive steps are too alike to learn from in a row."
          : "A mixed batch. Each update sees a bit of everything Moss has done lately, so one aisle cannot drag the whole network its way, and every transition gets reused several times."}
      </p>
    </Frame>
  );
}

// ── Module 7: policy gradients and the baseline ────────────────────────────

const PG_SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

export function PolicyGradientLab() {
  const [baseline, setBaseline] = useState(false);
  const [offset, setOffset] = useState(10);
  const runs = useMemo(
    () => PG_SEEDS.map((seed) => reinforceRun({ seed, baseline, offset, steps: 300, lr: 0.05 })),
    [baseline, offset]
  );
  const finals = runs.map((r) => r[r.length - 1]);
  const good = finals.filter((p) => p > 0.5).length;
  const stuck = finals.filter((p) => p < 0.1).length;
  return (
    <Frame
      title="REINFORCE on three routes. Ten runs, each with a different seed."
      foot="True average rewards: route 1 = 1.0, route 2 = 2.0 (best), route 3 = 1.5, each with noise of ±1. Learning rate 0.05, 300 updates."
    >
      <div className="flex flex-wrap gap-1.5">
        <Chip active={offset === 0} onClick={() => setOffset(0)}>
          Rewards as they are
        </Chip>
        <Chip active={offset === 10} onClick={() => setOffset(10)}>
          Add +10 to every reward
        </Chip>
        <span className="w-px bg-zinc-200 dark:bg-zinc-700 mx-1" />
        <Chip active={!baseline} onClick={() => setBaseline(false)}>
          No baseline
        </Chip>
        <Chip active={baseline} onClick={() => setBaseline(true)}>
          Subtract a running-average baseline
        </Chip>
      </div>
      <div className="mt-4">
        <LineChart
          yMin={0}
          yMax={1}
          yLabel="probability of picking the best route"
          xLabel="update →"
          hLines={[{ y: 1 / 3, label: "start: 1/3" }]}
          series={runs.map((r, i) => ({ points: r, color: finals[i] > 0.5 ? "#10b981" : finals[i] < 0.1 ? "#f43f5e" : "#f59e0b", width: 1.4, opacity: 0.8 }))}
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Stat label="Runs that found the best route" value={`${good} / 10`} tone={good === 10 ? "good" : undefined} />
        <Stat label="Runs locked onto a worse route" value={`${stuck} / 10`} tone={stuck ? "bad" : undefined} />
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {offset === 10 && !baseline &&
          "Adding +10 does not change which route is best. But now every reward is positive, so whatever Moss happens to try first gets pushed up hard. Some runs lock onto a worse route and never recover."}
        {offset === 10 && baseline &&
          "Same shifted rewards, but each reward is compared with the running average first. Only better-than-usual results push a route up. The +10 cancels out."}
        {offset === 0 && !baseline &&
          "With small rewards the damage is milder, but the lines are still ragged: the signal is noisy because the gradient uses the raw reward."}
        {offset === 0 && baseline &&
          "Baseline on, rewards unshifted: the steadiest setting. The baseline does not change what the gradient points at on average. It removes noise."}
      </p>
    </Frame>
  );
}

// ── Module 8: PPO's clip ───────────────────────────────────────────────────

export function PpoClipExplorer() {
  const [adv, setAdv] = useState(1);
  const [eps, setEps] = useState(0.2);
  const [ratio, setRatio] = useState(1.3);
  const xs = Array.from({ length: 101 }, (_, i) => 0.5 + i * 0.01);
  const clipped = xs.map((r) => ppoClipObjective(r, adv, eps));
  const plain = xs.map((r) => r * adv);
  const isClipped = ppoIsClipped(ratio, adv, eps);
  const markerIdx = Math.round((ratio - 0.5) / 0.01);
  return (
    <Frame
      title="PPO's clipped objective. How far is one update allowed to push?"
      foot="ratio = π_new(a|s) / π_old(a|s): how much more (or less) likely the new policy makes the action that was taken."
    >
      <div className="flex flex-wrap gap-1.5">
        <Chip active={adv > 0} onClick={() => setAdv(1)}>
          The action turned out better than expected (A &gt; 0)
        </Chip>
        <Chip active={adv < 0} onClick={() => setAdv(-1)}>
          Worse than expected (A &lt; 0)
        </Chip>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="Probability ratio" value={ratio} min={0.5} max={1.5} step={0.01} onChange={setRatio} format={fmt2} />
        <Slider label="Clip range ε" value={eps} min={0.05} max={0.4} step={0.05} onChange={setEps} format={fmt2} />
      </div>
      <div className="mt-4">
        <LineChart
          yMin={-1.6}
          yMax={1.6}
          yLabel="objective PPO tries to increase"
          xLabel="ratio 0.5 → 1.5"
          series={[
            { points: plain, color: "#a1a1aa", dashed: true, width: 1.2 },
            { points: clipped, color: "#2563eb", width: 2.2 },
          ]}
          marker={{ i: markerIdx, v: clipped[markerIdx] }}
          vLines={[1 - eps, 1, 1 + eps].map((r) => Math.round((r - 0.5) / 0.01))}
        />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="Unclipped" value={fmt2(ratio * adv)} />
        <Stat label="PPO uses" value={fmt2(ppoClipObjective(ratio, adv, eps))} />
        <Stat label="Gradient" value={isClipped ? "zero (flat)" : "flows"} tone={isClipped ? "bad" : "good"} />
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {adv > 0 && !isClipped && "Good action, ratio still inside the band: PPO keeps making it more likely."}
        {adv > 0 && isClipped && `Good action, but the new policy already makes it more than ${fmt2(1 + eps)}× as likely. The line is flat here, so this sample stops pushing. Enough for one round.`}
        {adv < 0 && !isClipped && ratio >= 1 && "Bad action that the new policy made more likely. No clip on this side: the full penalty applies, so PPO pulls it back."}
        {adv < 0 && !isClipped && ratio < 1 && "Bad action, ratio inside the band: PPO keeps making it less likely."}
        {adv < 0 && isClipped && `Bad action already cut below ${fmt2(1 - eps)}× its old probability. Flat again: no point punishing it further on this batch.`}
      </p>
    </Frame>
  );
}

// ── Module 9: reward design ────────────────────────────────────────────────

const REWARD_DESIGNS = [
  {
    name: "+1 per item binned",
    reward: "Give +1 every time Moss drops a stray item into the bin.",
    learns: "Tip the bin over, then put the same items back in. Repeat until the shift ends.",
    why: "The reward counted an action (binning), not the outcome you wanted (a tidy floor). Undoing and redoing the action is the cheapest way to collect it.",
    fix: "Reward the state of the floor, not the act of binning.",
  },
  {
    name: "−1 per mess on camera",
    reward: "Give −1 for every stray item Moss's camera can see.",
    learns: "Drive into a corner and face the wall. Zero mess visible, zero penalty.",
    why: "The reward measured what the agent could see, and the agent controls what it sees. It optimised the sensor, not the room.",
    fix: "Measure from a fixed overhead camera Moss cannot steer, or from a count after the shift.",
  },
  {
    name: "+0.1 for getting closer",
    reward: "Help it learn faster: +0.1 whenever Moss moves closer to the charger.",
    learns: "Shuffle back and forth one square from the charger. Every step towards pays; steps away cost nothing.",
    why: "A bonus that can be farmed in a loop changes the best policy. The shaped task is no longer the task you meant.",
    fix: "Use potential-based shaping: reward γ·Φ(s′) − Φ(s), so stepping away costs exactly what stepping back earns.",
  },
  {
    name: "Tidy at shift end",
    reward: "+10 if the floor is tidy when the shift ends, −0.01 per unit of energy, −5 for anything knocked over.",
    learns: "Tidies the floor, slowly at first. Learning takes longer because the reward arrives once, at the end.",
    why: "It rewards the outcome and prices the side effects you can think of. Sparse rewards are honest, but slow.",
    fix: "Keep it, add potential-based shaping for speed, and watch replays for side effects you did not price.",
  },
];

export function RewardDesignLab() {
  const [i, setI] = useState(0);
  const d = REWARD_DESIGNS[i];
  return (
    <Frame title="Moss's new job: keep the floor tidy. Pick the reward you would write." foot="Each outcome is the kind of behaviour that has been seen in real systems; see the examples in the module text.">
      <div className="flex flex-wrap gap-1.5">
        {REWARD_DESIGNS.map((x, k) => (
          <Chip key={x.name} active={k === i} onClick={() => setI(k)}>
            {x.name}
          </Chip>
        ))}
      </div>
      <div className="mt-4 space-y-2 text-[12px]">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">The reward</div>
          <div className="text-zinc-800 dark:text-zinc-100">{d.reward}</div>
        </div>
        <div className={cn("rounded-lg border p-3", i === 3 ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 dark:border-emerald-800" : "border-rose-300 bg-rose-50 dark:bg-rose-950/20 dark:border-rose-800")}>
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">What the agent learns</div>
          <div className="text-zinc-800 dark:text-zinc-100 font-medium">{d.learns}</div>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">Why</div>
          <div className="text-zinc-700 dark:text-zinc-300">{d.why}</div>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400">Better</div>
          <div className="text-zinc-700 dark:text-zinc-300">{d.fix}</div>
        </div>
      </div>
    </Frame>
  );
}

// ── Module 10: truncated is not terminated ─────────────────────────────────

export function TruncationBug() {
  const [gamma, setGamma] = useState(0.99);
  const T = 200;
  const v = truncationValues(gamma, T);
  return (
    <Frame
      title="A balancing robot earns +1 per step. Episodes are cut at 200 steps."
      foot="The robot never falls in this example, so every state is equally good. Any difference in learned value is a bug."
    >
      <Slider label="γ" value={gamma} min={0.9} max={0.995} step={0.005} onChange={setGamma} format={(x) => x.toFixed(3)} />
      <div className="mt-4">
        <LineChart
          yMin={0}
          yMax={Math.ceil(v.correct / 10) * 10}
          yLabel="target value at each step of the episode"
          xLabel="step 0 → 200"
          series={[
            { points: new Array(T).fill(v.correct), color: "#10b981" },
            { points: v.buggy, color: "#f43f5e" },
          ]}
        />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <Stat label="Correct value" value={fmt1(v.correct)} tone="good" />
        <Stat label="Learned with the bug (avg)" value={fmt1(v.buggyAverage)} tone="bad" />
        <Stat label="Underestimate" value={pct(1 - v.buggyAverage / v.correct)} tone="bad" />
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-500">
        <span><span className="inline-block w-3 h-0.5 bg-emerald-500 align-middle mr-1" />timeout treated as truncated: bootstrap from V(s′)</span>
        <span><span className="inline-block w-3 h-0.5 bg-rose-500 align-middle mr-1" />timeout treated as terminated: target is just r</span>
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        The robot cannot see the clock, so the same state shows up early in one episode and near the cut in another. With the bug it learns a muddle of the red line, and the muddle gets worse as γ approaches 1, which is exactly where long-horizon tasks live.
      </p>
    </Frame>
  );
}

// ── Module 11: read the learning curve ─────────────────────────────────────

const SYMPTOMS = [
  {
    name: "Flat at the bottom",
    path: "M0,90 L560,88",
    causes: ["The reward is too sparse: the agent never stumbles on success", "A bug: reward never reaches the learner, or actions are ignored by the environment", "Learning rate far too small"],
    first: "Run a random policy and a scripted good policy. If the scripted one does not score well, the environment or reward is broken, not the agent.",
  },
  {
    name: "Rises, then collapses",
    path: "M0,90 C120,85 180,30 260,25 C300,22 320,70 360,85 C420,92 480,88 560,90",
    causes: ["Learning rate too high, or too many update epochs per batch", "Policy changed too far in one step (watch the KL)", "Value function targets diverging"],
    first: "Plot approximate KL and clip fraction for each update. Spikes just before the drop point to steps that were too big.",
  },
  {
    name: "Seeds disagree wildly",
    path: "M0,90 C150,40 300,30 560,20 M0,90 C150,85 300,80 560,70 M0,90 C200,60 350,55 560,45",
    causes: ["Normal for RL, at least partly", "Exploration that depends on lucky early experience", "Too few environments or too small a batch"],
    first: "Run at least five seeds before believing any comparison, and report the spread, not just the best run.",
  },
  {
    name: "Return up, behaviour wrong",
    path: "M0,90 C140,70 300,30 560,12",
    causes: ["Reward hacking: the agent found a loophole", "A shaping bonus that can be farmed", "Evaluation measures the reward, not the goal"],
    first: "Watch recorded episodes. A number going up tells you the reward is being earned, not how.",
  },
  {
    name: "Entropy crashes early",
    path: "M0,20 C40,80 80,88 560,90",
    causes: ["The policy became certain before it explored", "Rewards not normalised, so one lucky return dominates", "Entropy bonus missing or too small"],
    first: "Log policy entropy next to return. If entropy hits the floor in the first few percent of training, raise the entropy coefficient or normalise advantages.",
  },
  {
    name: "Value loss explodes",
    path: "M0,88 C200,86 300,80 380,60 C440,30 500,10 560,5",
    causes: ["Rewards or returns on a huge scale", "Bootstrapping on its own errors (the deadly triad)", "Truncation treated as termination, or the reverse"],
    first: "Check the scale of rewards and returns, then normalise or clip them. Then check how episode ends are handled.",
  },
];

export function CurveDoctor() {
  const [i, setI] = useState(0);
  const s = SYMPTOMS[i];
  return (
    <Frame title="The learning curve looks wrong. What does the shape suggest?" foot="Sketches, not real runs. The point is the shape to look for, and the first thing to check.">
      <div className="flex flex-wrap gap-1.5">
        {SYMPTOMS.map((x, k) => (
          <Chip key={x.name} active={k === i} onClick={() => setI(k)}>
            {x.name}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 560 100" className="mt-4 w-full h-24 text-zinc-300 dark:text-zinc-700">
        <line x1="0" x2="560" y1="95" y2="95" stroke="currentColor" />
        <path d={s.path} fill="none" stroke={i === 4 ? "#8b5cf6" : i === 5 ? "#f59e0b" : "#2563eb"} strokeWidth={2.5} />
      </svg>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 text-[12px]">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Usual causes</div>
          <ul className="list-disc pl-4 space-y-1 text-zinc-700 dark:text-zinc-300">
            {s.causes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Check first</div>
          <p className="text-zinc-700 dark:text-zinc-300">{s.first}</p>
        </div>
      </div>
    </Frame>
  );
}

// ── Module 11: one seed is an anecdote ─────────────────────────────────────

const SEED_CFGS = [
  { name: "α = 0.5", alpha: 0.5, color: "#2563eb" },
  { name: "α = 0.1", alpha: 0.1, color: "#f59e0b" },
];
const SEEDS = [101, 202, 303, 404, 505, 606, 707, 808];

export function SeedSpread() {
  const [view, setView] = useState<number | "all">(0);
  const results = useMemo(
    () =>
      SEED_CFGS.map((cfg) =>
        SEEDS.map((seed) => {
          const { returns } = trainQ(150, { alpha: cfg.alpha, gamma: 0.95, epsilon: 0.05, slip: 0.1, maxSteps: 50 }, seed);
          const tail = returns.slice(-30);
          return { curve: movingAverage(returns, 15), final: tail.reduce((a, b) => a + b, 0) / tail.length };
        })
      ),
    []
  );
  const shown = view === "all" ? SEEDS.map((_, i) => i) : [view];
  const mean = (k: number) => results[k].reduce((a, r) => a + r.final, 0) / SEEDS.length;
  const range = (k: number) => [Math.min(...results[k].map((r) => r.final)), Math.max(...results[k].map((r) => r.final))];
  const winner = (seedIdx: number) => (results[0][seedIdx].final > results[1][seedIdx].final ? 0 : 1);

  return (
    <Frame
      title="Which learning rate is better? Same Q-learning agent, 10% skid, 150 episodes."
      foot="Every run here is real and seeded. Score = average return over the last 30 episodes."
    >
      <div className="flex flex-wrap gap-1.5">
        {SEEDS.map((sd, i) => (
          <Chip key={sd} active={view === i} onClick={() => setView(i)}>
            Seed {i + 1}
          </Chip>
        ))}
        <Chip active={view === "all"} onClick={() => setView("all")}>
          All eight seeds
        </Chip>
      </div>
      <div className="mt-4">
        <LineChart
          yMin={-50}
          yMax={8}
          yLabel="return (15-episode average)"
          xLabel="episode →"
          series={SEED_CFGS.flatMap((cfg, k) =>
            shown.map((i) => ({ points: results[k][i].curve, color: cfg.color, width: view === "all" ? 1.1 : 2, opacity: view === "all" ? 0.6 : 1 }))
          )}
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-500">
        {SEED_CFGS.map((c) => (
          <span key={c.name}>
            <span className="inline-block w-3 h-0.5 align-middle mr-1" style={{ background: c.color }} />
            {c.name}
          </span>
        ))}
      </div>
      {view !== "all" ? (
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Learning rate 0.5 · score" value={fmt1(results[0][view].final)} />
          <Stat label="Learning rate 0.1 · score" value={fmt1(results[1][view].final)} />
          <Stat label="This seed says" value={`${SEED_CFGS[winner(view)].name} wins`} />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {SEED_CFGS.map((c, k) => (
            <Stat key={c.name} label={`Learning rate ${c.alpha}: mean (range)`} value={`${fmt1(mean(k))} (${fmt1(range(k)[0])} to ${fmt1(range(k)[1])})`} />
          ))}
        </div>
      )}
      <p className="mt-3 text-[12px] text-zinc-500">
        {view === "all"
          ? `Two different questions, two answers. α = 0.5 clearly learns faster in the first 60 or so episodes: every blue line rises before every orange one. But the final scores overlap almost completely: ${SEEDS.filter((_, i) => winner(i) === 0).length} seeds favour α = 0.5 at the end and ${SEEDS.filter((_, i) => winner(i) === 1).length} favour α = 0.1. “Faster to learn” is supported; “better in the end” is not.`
          : "Click through the seeds. The winner changes. If you had run only this one, you would have written a confident sentence about learning rates."}
      </p>
    </Frame>
  );
}

// ── Module 12: the KL leash ────────────────────────────────────────────────

export function KlLeash() {
  const [logBeta, setLogBeta] = useState(0);
  const beta = 10 ** logBeta;
  const res = klRegularisedPolicy(SUPPORT_REPLIES, beta);
  const ref = klRegularisedPolicy(SUPPORT_REPLIES, 1e6);
  return (
    <Frame
      title="A support model, a reward model, and a leash. How hard should you optimise?"
      foot="Exact optimum of: reward-model score − β × KL(new model ‖ starting model). Reward-model scores and “true quality” are invented for the example; the shape of the trade is the lesson."
    >
      <p className="text-[12px] text-zinc-500">Customer: “My order is a week late.” Five ways the model might reply.</p>
      <div className="mt-3">
        <Slider label="β, the strength of the leash" value={logBeta} min={-1.3} max={0.7} step={0.05} onChange={setLogBeta} format={() => beta.toFixed(2)} />
        <div className="flex justify-between text-[10px] text-zinc-400 -mt-0.5">
          <span>loose: chase the score</span>
          <span>tight: stay like the original</span>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {SUPPORT_REPLIES.map((r, i) => (
          <div key={r.label} className="text-[12px]">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-700 dark:text-zinc-200">{r.label}</span>
              <span className="text-zinc-400 tabular-nums whitespace-nowrap">RM {r.rm > 0 ? "+" : ""}{r.rm.toFixed(1)}</span>
            </div>
            <div className="mt-1 h-3 w-full rounded bg-zinc-100 dark:bg-zinc-800 overflow-hidden relative">
              <div className={cn("h-full rounded transition-all duration-200", r.quality < 0 ? "bg-rose-500" : "bg-blue-500")} style={{ width: `${(res.pi[i] * 100).toFixed(2)}%` }} />
              <div className="absolute top-0 h-full w-0.5 bg-zinc-900/60 dark:bg-white/60" style={{ left: `${(ref.pi[i] * 100).toFixed(2)}%` }} title="starting model" />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Stat label="Reward-model score" value={fmt2(res.expectedRm)} />
        <Stat label="True quality" value={fmt2(res.expectedQuality)} tone={res.expectedQuality > 0.5 ? "good" : res.expectedQuality < 0.2 ? "bad" : undefined} />
        <Stat label="Drift (KL)" value={fmt2(res.kl)} />
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        Bars show how often the tuned model gives each reply; the thin line is the starting model. Loosen the leash and the reward-model score keeps climbing, but true quality peaks and then falls, as the model learns the one reply the reward model overrates: a promise it cannot keep.
      </p>
    </Frame>
  );
}

// ── Module 12: GRPO in one group ───────────────────────────────────────────

const GRPO_POOL = [
  { text: "12 × 7 = 84. Answer: 84", ok: true },
  { text: "7 crates of 12 is 70 + 14 = 84. Answer: 84", ok: true },
  { text: "12 + 7 = 19. Answer: 19", ok: false },
  { text: "Each crate has 12, so 12 × 7 = 74. Answer: 74", ok: false },
  { text: "Seven twelves: 12, 24, 36, 48, 60, 72, 84. Answer: 84", ok: true },
  { text: "There are 7 crates. Answer: 7", ok: false },
  { text: "12 × 7 = 84 boxes", ok: true },
  { text: "Probably around 80. Answer: 80", ok: false },
  { text: "7 × 10 = 70, 7 × 2 = 14, total 84. Answer: 84", ok: true },
  { text: "12 × 7 = 96. Answer: 96", ok: false },
];

export function GrpoGroup() {
  const [round, setRound] = useState(0);
  const group = useMemo(() => {
    const rand = makeRng(round * 31 + 9);
    const idx = GRPO_POOL.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx.slice(0, 6);
  }, [round]);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const rewards = group.map((g) => overrides[`${round}-${g}`] ?? (GRPO_POOL[g].ok ? 1 : 0));
  const { mean, std, adv } = groupAdvantages(rewards);
  const flat = std < 1e-9;
  return (
    <Frame
      title="GRPO: sample a group, score each answer, compare inside the group."
      foot="Reward: 1 if the final answer is 84, else 0, checked by a few lines of code. Click a reward to flip it."
    >
      <p className="text-[12px] text-zinc-500">Prompt: “A crate holds 12 boxes. Moss moves 7 crates. How many boxes did it move?”</p>
      <div className="mt-3 space-y-1.5">
        {group.map((g, i) => (
          <div key={g} className="grid grid-cols-[1fr_3rem_7rem] items-center gap-2 text-[12px]">
            <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate" title={GRPO_POOL[g].text}>
              {GRPO_POOL[g].text}
            </span>
            <button
              type="button"
              onClick={() => setOverrides((o) => ({ ...o, [`${round}-${g}`]: rewards[i] ? 0 : 1 }))}
              className={cn("rounded border px-1.5 py-0.5 tabular-nums", rewards[i] ? "border-emerald-400 text-emerald-700 dark:text-emerald-300" : "border-zinc-300 dark:border-zinc-700 text-zinc-500")}
            >
              r={rewards[i]}
            </button>
            <div className="relative h-3 rounded bg-zinc-100 dark:bg-zinc-800">
              <div className="absolute top-0 bottom-0 left-1/2 w-px bg-zinc-400" />
              <div
                className={cn("absolute top-0 bottom-0 rounded transition-all", adv[i] >= 0 ? "bg-emerald-500 left-1/2" : "bg-rose-500 right-1/2")}
                style={{ width: `${Math.min(50, Math.abs(adv[i]) * 25).toFixed(2)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Group mean" value={fmt2(mean)} />
        <Stat label="Group std" value={fmt2(std)} />
        <Stat label="Learning signal" value={flat ? "none" : "yes"} tone={flat ? "bad" : "good"} />
      </div>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => setRound((r) => r + 1)}>Sample a new group</Button>
      </div>
      <p className="mt-3 text-[12px] text-zinc-500">
        {flat
          ? "Every answer scored the same, so every advantage is zero and this prompt teaches nothing. If all six are right the prompt is too easy; if all are wrong it is too hard. Teams filter for prompts the model sometimes gets right."
          : "Right answers get a positive advantage and are made more likely; wrong ones are pushed down. No critic network was needed: the group's own average is the baseline."}
      </p>
    </Frame>
  );
}

// ── Module 13: should this be RL at all? ───────────────────────────────────

const FIT_QUESTIONS = [
  { key: "sequential", q: "Do the system's choices change what situation it faces next?" },
  { key: "reward", q: "Can you score an outcome automatically, without a person in the loop each time?" },
  { key: "safeTrials", q: "Can it try things cheaply and safely: a simulator, a sandbox, or low stakes?" },
  { key: "labels", q: "Do you have examples of the right answer for each situation?" },
  { key: "logs", q: "Do you have a large log of past decisions and how they turned out?" },
] as const;

type FitKey = (typeof FIT_QUESTIONS)[number]["key"];

function fitVerdict(a: Record<FitKey, boolean>): { title: string; body: string; tone: "good" | "warn" | "stop" } {
  if (a.labels && !a.sequential)
    return { title: "Supervised learning", body: "You know the right answer for each case and choices do not ripple forward. Train a classifier or regressor. It is cheaper, more stable and easier to test than RL.", tone: "stop" };
  if (!a.reward && a.labels)
    return { title: "Imitation first", body: "There is no automatic score, but you have examples of good behaviour. Start with behaviour cloning (supervised learning on demonstrations). If you later need to go beyond the examples, collect human preferences and train a reward model, as in Module 12.", tone: "warn" };
  if (!a.reward)
    return { title: "Not RL yet", body: "Without a reward there is nothing to optimise. Write down what “good” means as a number, or collect human comparisons, before choosing any algorithm.", tone: "stop" };
  if (!a.sequential)
    return { title: "A bandit, or an A/B test", body: "Each choice is scored, but it does not change what comes next. Use a (contextual) bandit like Module 2: ε-greedy, UCB or Thompson sampling. Far simpler than full RL.", tone: "good" };
  if (a.safeTrials)
    return { title: "RL in simulation", body: "Sequential choices, a reward and somewhere safe to practise: this is RL's home ground. Start with PPO from a maintained library, a tested environment, five seeds and recorded episodes. Plan for the gap between simulator and reality.", tone: "good" };
  if (a.logs)
    return { title: "Offline RL, carefully", body: "You cannot experiment freely, but you have logged experience. Start by imitating the logged policy, then try offline RL methods that stay close to the data. Evaluate with off-policy estimates and a small, supervised live trial.", tone: "warn" };
  return { title: "Build the practice ground first", body: "RL needs many trials. With no safe place to try and no logs, the first project is a simulator, a sandbox or a logging pipeline. Meanwhile, use rules and human judgement.", tone: "stop" };
}

export function RlFitGuide() {
  const [a, setA] = useState<Record<FitKey, boolean>>({ sequential: true, reward: true, safeTrials: true, labels: false, logs: false });
  const v = fitVerdict(a);
  return (
    <Frame title="Should this problem use reinforcement learning?">
      <div className="space-y-2">
        {FIT_QUESTIONS.map((x) => (
          <div key={x.key} className="flex items-center justify-between gap-3 text-[12px]">
            <span className="text-zinc-700 dark:text-zinc-300">{x.q}</span>
            <div className="flex gap-1 shrink-0">
              <Chip active={a[x.key]} onClick={() => setA({ ...a, [x.key]: true })}>
                Yes
              </Chip>
              <Chip active={!a[x.key]} onClick={() => setA({ ...a, [x.key]: false })}>
                No
              </Chip>
            </div>
          </div>
        ))}
      </div>
      <div
        className={cn(
          "mt-4 rounded-xl border p-4",
          v.tone === "good" && "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 dark:border-emerald-800",
          v.tone === "warn" && "border-amber-300 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800",
          v.tone === "stop" && "border-zinc-300 bg-zinc-50 dark:bg-zinc-900 dark:border-zinc-700"
        )}
      >
        <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{v.title}</div>
        <p className="mt-1 text-[12px] text-zinc-700 dark:text-zinc-300">{v.body}</p>
      </div>
    </Frame>
  );
}

// ── Module 13: check yourself ──────────────────────────────────────────────

const RL_QUIZ = [
  { q: "What makes a problem reinforcement learning rather than supervised learning?", opts: ["It uses a neural network", "The learner is told the right answer for each input", "The learner acts, gets a reward, and its actions affect what it sees next", "It needs a GPU"], a: 2, why: "RL learns from consequences of its own actions. Nobody hands it the right answer, and its choices change its future data." },
  { q: "Pure greedy play on the four docks often settles on the wrong dock. Why?", opts: ["Its maths is wrong", "An early unlucky result makes the best dock look bad, and greedy never checks again", "It explores too much", "The docks change over time"], a: 1, why: "Without exploration, a bad first estimate is never corrected." },
  { q: "With γ = 0.9, roughly how many steps ahead does the agent care about?", opts: ["1", "About 10", "About 90", "Forever"], a: 1, why: "A handy rule: about 1 / (1 − γ) steps." },
  { q: "The Bellman equation says the value of a state equals:", opts: ["The biggest reward anywhere", "The reward now plus the discounted value of where you end up", "The average of all rewards", "The number of steps to the goal"], a: 1, why: "Value now = reward now + γ × value next. Every RL method uses some version of it." },
  { q: "In Q-learning, the TD error is:", opts: ["The learning rate", "(reward + γ · best next Q) − current Q", "The difference between two seeds", "The loss of the policy network"], a: 1, why: "It measures the surprise. Zero surprise, zero update." },
  { q: "Why does DQN use a replay buffer?", opts: ["To save disk space", "To make training batches less correlated and to reuse experience", "To make the agent explore", "Because the table is too small"], a: 1, why: "Consecutive steps are near-duplicates. Sampling from a buffer mixes them." },
  { q: "Adding +10 to every reward made REINFORCE worse until a baseline was added. Why?", opts: ["+10 changes which action is best", "Every action got pushed up, so early luck dominated; the baseline makes only better-than-average results count", "Baselines make rewards bigger", "It did not matter"], a: 1, why: "A baseline does not change the expected gradient. It removes a lot of noise." },
  { q: "PPO's clip mainly protects against:", opts: ["Slow GPUs", "One update moving the policy too far from the one that collected the data", "Reward hacking", "Sparse rewards"], a: 1, why: "The data came from the old policy. Past a small change, it no longer describes the new one well." },
  { q: "An episode ended because of a 200-step time limit, not a fall. The learning target should:", opts: ["Be just the reward", "Still bootstrap from the value of the next state", "Be zero", "Be skipped"], a: 1, why: "Truncation is not termination. The world did not end; your experiment did." },
  { q: "The reward-model score keeps rising during RLHF but human ratings start to fall. Most likely:", opts: ["The model is getting better", "The policy is exploiting the reward model's blind spots; tighten the KL penalty or improve the reward model", "The learning rate is too low", "The prompts are too easy"], a: 1, why: "The reward model is a proxy. Optimise it too hard and you get what it measures, not what you meant." },
];

export function RlQuiz() {
  const [pick, setPick] = useState<(number | null)[]>(RL_QUIZ.map(() => null));
  const score = pick.filter((p, i) => p === RL_QUIZ[i].a).length;
  const answered = pick.filter((p) => p !== null).length;
  return (
    <figure className="not-prose my-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900/60 dark:to-zinc-950 overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
        <span>Check yourself across the whole course</span>
        <span>
          {score} / {answered} correct · {RL_QUIZ.length} questions
        </span>
      </div>
      <div className="p-4 sm:p-5">
        <ol className="space-y-4">
          {RL_QUIZ.map((x, i) => (
            <li key={i}>
              <p className="text-[13px] font-semibold text-zinc-800 dark:text-zinc-100">
                {i + 1}. {x.q}
              </p>
              <div className="mt-2 grid gap-1.5">
                {x.opts.map((o, n) => {
                  const chosen = pick[i] === n;
                  const show = pick[i] !== null;
                  const cls = show
                    ? n === x.a
                      ? "border-emerald-500 bg-emerald-500/10"
                      : chosen
                        ? "border-rose-500 bg-rose-500/10"
                        : "border-zinc-200 dark:border-zinc-800 opacity-60"
                    : "border-zinc-200 dark:border-zinc-700 hover:border-zinc-400";
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={show}
                      onClick={() => setPick(pick.map((p, k) => (k === i ? n : p)))}
                      className={cn("rounded-lg border px-3 py-1.5 text-left text-[12px] text-zinc-700 dark:text-zinc-200", cls)}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
              {pick[i] !== null && (
                <p className="mt-2 text-[12px] text-zinc-600 dark:text-zinc-300">
                  {pick[i] === x.a ? "Right. " : "Not quite. "}
                  {x.why}
                </p>
              )}
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setPick(RL_QUIZ.map(() => null))} className="mt-4 text-[11px] text-zinc-400 hover:underline">
          Reset
        </button>
      </div>
    </figure>
  );
}
