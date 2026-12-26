"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
  Figures for "The Rewiring Year" (Notes from the Winter, part six).
  Every number here is sourced in the essay's source list. Where a placement
  is a judgement call rather than a measurement (the checkable frontier map),
  the figure says so. SSR-stable: no randomness, no dates computed at render.
*/

function Shell({ title, children, foot }: { title: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <figure className="not-prose my-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-gradient-to-b from-zinc-50 to-white dark:from-zinc-900/60 dark:to-zinc-950 overflow-hidden">
      <div className="border-b border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">{title}</div>
      <div className="p-4 sm:p-5">{children}</div>
      {foot && <div className="border-t border-zinc-200 dark:border-zinc-800 px-4 py-2 text-[11px] text-zinc-400 leading-relaxed">{foot}</div>}
    </figure>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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

// ── 1. How fast did people pick it up? ─────────────────────────────────────

const ADOPTION = {
  everyone: {
    label: "All US adults",
    rows: [
      { name: "Personal computer", pct: 20, when: "3 years after the IBM PC", color: "bg-zinc-400" },
      { name: "Internet", pct: 20, when: "2 years after it opened to the public", color: "bg-sky-500" },
      { name: "Generative AI", pct: 39.4, when: "2 years after ChatGPT", color: "bg-violet-500" },
    ],
    note: "At home, generative AI spread about twice as fast as the PC or the internet did at the same age.",
  },
  work: {
    label: "At work",
    rows: [
      { name: "Personal computer", pct: 25, when: "3 years in", color: "bg-zinc-400" },
      { name: "Generative AI", pct: 28, when: "2 years in", color: "bg-violet-500" },
    ],
    note: "At work the gap almost closes. Trying a tool is quick; changing how an organisation works is not. Hold on to that difference — it is the whole essay.",
  },
} as const;

export function AdoptionPace() {
  const [k, setK] = useState<keyof typeof ADOPTION>("everyone");
  const d = ADOPTION[k];
  return (
    <Shell
      title="Share of US adults using the technology, at the same age"
      foot="Source: Bick, Blandin and Deming, “The Rapid Adoption of Generative AI” (NBER w32966, 2024), a nationally representative survey. PC and internet figures are the earliest comparable measurements the authors could find."
    >
      <div className="flex gap-1.5">
        {(Object.keys(ADOPTION) as (keyof typeof ADOPTION)[]).map((key) => (
          <Tab key={key} active={k === key} onClick={() => setK(key)}>
            {ADOPTION[key].label}
          </Tab>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {d.rows.map((r) => (
          <div key={r.name} className="grid grid-cols-[8.5rem_1fr_3.5rem] items-center gap-2 text-[12px]">
            <div>
              <div className="font-medium text-zinc-800 dark:text-zinc-100">{r.name}</div>
              <div className="text-[10px] text-zinc-400">{r.when}</div>
            </div>
            <div className="h-4 rounded bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
              <div className={cn("h-full rounded transition-all duration-500", r.color)} style={{ width: `${(r.pct / 45) * 100}%` }} />
            </div>
            <div className="text-right tabular-nums font-semibold text-zinc-800 dark:text-zinc-100">{r.pct}%</div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[12px] text-zinc-600 dark:text-zinc-300">{d.note}</p>
    </Shell>
  );
}

// ── 2. Invention is fast, rewiring is slow ─────────────────────────────────

const ERAS = [
  {
    key: "electricity",
    name: "Electricity",
    milestones: [
      { year: "1882", text: "Edison's Pearl Street station lights lower Manhattan." },
      { year: "c.1900", text: "Barely 5% of the mechanical power in US factories is electric. Most owners just swap the steam engine for one big motor and keep the old layout of shafts and belts." },
      { year: "1919", text: "About half of factory power is electric. Engineers finally redesign the floor: a small motor in every machine, single-storey plants, work laid out by flow." },
      { year: "1920s", text: "Manufacturing productivity surges. The payoff arrives about forty years after the invention, once the work itself was reorganised." },
    ],
    lesson: "The gains came from redesigning the factory, not from the motor.",
  },
  {
    key: "computers",
    name: "Computers",
    milestones: [
      { year: "1971", text: "The microprocessor." },
      { year: "1981", text: "The IBM PC. Offices fill with computers used as faster typewriters." },
      { year: "1987", text: "Robert Solow: “You can see the computer age everywhere but in the productivity statistics.”" },
      { year: "1995–2004", text: "US productivity growth roughly doubles, as firms rebuild supply chains, retail and finance around networked software." },
    ],
    lesson: "Fifteen years of 'where is the payoff?', then a decade of it.",
  },
  {
    key: "ai",
    name: "Generative AI",
    milestones: [
      { year: "2017", text: "The transformer paper." },
      { year: "2022", text: "ChatGPT. Hundreds of millions of people try it within months." },
      { year: "2025–26", text: "Firms report gains; economists' estimates of the economy-wide effect run from 'small so far' (Federal Reserve) to 0.3–1 percentage points a year (Anthropic Economic Index)." },
      { year: "2027", text: "My bet: the rewiring year. Less 'add a chatbot', more 'redesign the workflow around agents that can do a day's task'." },
    ],
    lesson: "We are, I think, around 1910 on the electricity clock — just running it much faster.",
  },
];

export function RewiringCurve() {
  const [i, setI] = useState(2);
  const e = ERAS[i];
  return (
    <Shell
      title="Invention is fast. Rewiring is slow. Three general-purpose technologies."
      foot="Electricity: Paul David, “The Dynamo and the Computer” (1990). Computers: Solow (1987); Brynjolfsson, Rock and Syverson, “The Productivity J-Curve” (2021). The curve is a schematic of the J-curve idea, not plotted data."
    >
      <div className="flex flex-wrap gap-1.5">
        {ERAS.map((x, k) => (
          <Tab key={x.key} active={k === i} onClick={() => setI(k)}>
            {x.name}
          </Tab>
        ))}
      </div>
      <svg viewBox="0 0 560 120" className="mt-4 w-full h-auto" role="img" aria-label="Schematic J-curve">
        <line x1="20" x2="540" y1="70" y2="70" className="stroke-zinc-300 dark:stroke-zinc-700" strokeDasharray="4 4" />
        <path d="M20,70 C120,72 180,92 260,88 C330,84 380,60 430,35 C470,16 510,10 540,8" fill="none" className="stroke-violet-500" strokeWidth={3} />
        <text x="24" y="62" fontSize="10" className="fill-zinc-400">invention</text>
        <text x="200" y="110" fontSize="10" className="fill-zinc-400">investing, learning, reorganising</text>
        <text x="440" y="56" fontSize="10" className="fill-zinc-400">payoff</text>
        {i === 2 && <circle cx="250" cy="88" r="6" className="fill-rose-500" />}
        {i === 2 && <text x="232" y="80" fontSize="10" className="fill-rose-500">2026</text>}
      </svg>
      <ol className="mt-2 space-y-2">
        {e.milestones.map((m) => (
          <li key={m.year} className="grid grid-cols-[4.5rem_1fr] gap-2 text-[12px]">
            <span className="font-mono text-zinc-400">{m.year}</span>
            <span className="text-zinc-700 dark:text-zinc-300">{m.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[12px] font-medium text-zinc-800 dark:text-zinc-100">{e.lesson}</p>
    </Shell>
  );
}

// ── 3. The checkable frontier ──────────────────────────────────────────────

type Domain = {
  name: string;
  check: number; // 0..100: how cheaply can a result be checked?
  progress: number; // 0..100: demonstrated real-world progress by end of 2026
  side: "l" | "r"; // which side of the dot the label sits
  dy?: number; // nudge label vertically (px)
  evidence: string;
  next: string;
  caution: string;
};

const DOMAINS: Domain[] = [
  {
    name: "Mathematical proof",
    check: 96,
    progress: 90,
    side: "l",
    dy: -12,
    evidence: "In May 2026 an OpenAI model produced a counterexample to Erdős's 1946 unit-distance conjecture; Timothy Gowers said he would have recommended it to the Annals without hesitation. DeepMind's system resolved 9 of 353 open Erdős problems with Lean-checked proofs. Science named AI's transformation of maths its 2026 Breakthrough of the Year.",
    next: "Proofs become cheap; understanding them does not. Expect mathematicians to spend 2027 digesting, simplifying and refereeing machine results.",
    caution: "The claimed Riemann proof is machine-checked but not yet humanly understood, and Science itself says it is unclear how many 2026 results will stand.",
  },
  {
    name: "Software",
    check: 84,
    progress: 70,
    side: "r",
    evidence: "METR measures how long a task (in skilled-human time) agents finish half the time; that horizon has doubled roughly every four months since 2024, reaching multi-day tasks by late 2026.",
    next: "Agents that take a ticket, write the change, run the tests and open the pull request become ordinary in 2027.",
    caution: "In a 2025 METR trial, experienced developers on their own codebases were 19% slower with AI tools while believing they were faster. Tests only check what they test.",
  },
  {
    name: "Weather",
    check: 90,
    progress: 80,
    side: "l",
    evidence: "ECMWF's AI model has run operationally since February 2025, NOAA's since January 2026. On 178 tropical cyclones, AI ensembles beat the physics-based ensemble on track.",
    next: "Cheaper, more frequent forecasts reaching places that never had a national weather service worth the name.",
    caution: "The same study finds the AI models underestimate cyclone intensity — the number that decides evacuations.",
  },
  {
    name: "Protein structure",
    check: 70,
    progress: 95,
    side: "l",
    evidence: "AlphaFold predicted structures for over 200 million proteins, is used by over two million researchers in 190 countries, and won the 2024 Nobel Prize in Chemistry.",
    next: "The frontier moves from structure to design and function: proteins, enzymes and binders made to order.",
    caution: "A predicted shape is not a working drug; the wet lab is still the bottleneck.",
  },
  {
    name: "Driving",
    check: 70,
    progress: 76,
    side: "l",
    evidence: "Waymo went from 50,000 to 500,000 paid rides a week between May 2024 and March 2026. Over 339 million driverless miles it reports 4 serious-injury-or-worse crashes where human drivers would be expected to have about 76; IIHS found 68% fewer police-reportable crashes.",
    next: "More cities, highways and airports. The open question is cost per mile, not whether it works.",
    caution: "Most safety figures are Waymo's own analysis; independent checks (Swiss Re, IIHS) agree in direction but small city samples are thin.",
  },
  {
    name: "Cancer screening",
    check: 65,
    progress: 68,
    side: "l",
    evidence: "Sweden's MASAI trial (80,000+ women): AI-supported mammography found 29% more cancers with 44% less reading work for radiologists.",
    next: "AI as the first or second reader in national screening programmes.",
    caution: "More cancers found is not yet lives saved; interval-cancer follow-up is what settles it.",
  },
  {
    name: "Tutoring",
    check: 40,
    progress: 50,
    side: "r",
    evidence: "Strong trials (Nigeria 0.3 SD in six weeks; an instructor-designed AI across 19 universities and 7,200 students, about 0.26 SD) next to modest ones (Khanmigo in US schools, 0.06–0.08 SD a year).",
    next: "Design beats access. Tutors built by teachers, that make students think, are the ones that work.",
    caution: "A German trial found students scored higher with an AI tutor but learned no more on an unassisted test: performance is not learning.",
  },
  {
    name: "Drug discovery",
    check: 30,
    progress: 45,
    side: "r",
    evidence: "Insilico's rentosertib, with an AI-found target and an AI-designed molecule, dosed its first Phase III patient in September 2026 (320 patients, 52 weeks).",
    next: "More AI-designed candidates entering trials. Phase III results for rentosertib are unlikely before 2028.",
    caution: "The real check is a multi-year human trial, which is why this field moves slower than the headlines.",
  },
  {
    name: "Advice, strategy, taste",
    check: 10,
    progress: 35,
    side: "r",
    evidence: "Widely used, hard to score. The BCG 'jagged frontier' study found consultants 40% better on tasks inside AI's abilities and 19 points worse outside them.",
    next: "The scarce skill in 2027 is knowing which side of the frontier a task is on.",
    caution: "Where nothing checks the answer, fluent and wrong look exactly like fluent and right.",
  },
];

export function CheckableFrontier() {
  const [i, setI] = useState(0);
  const d = DOMAINS[i];
  const W = 560;
  const H = 300;
  const px = (v: number) => 40 + (v / 100) * (W - 60);
  const py = (v: number) => H - 30 - (v / 100) * (H - 50);
  return (
    <Shell
      title="The checkable frontier: AI moves fastest where answers can be verified cheaply"
      foot="The evidence in each panel is sourced in the essay. The positions on the map are my judgement, not a measurement: how cheaply a result can be checked (left to right) and how much real-world progress was demonstrated by the end of 2026 (bottom to top)."
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Domains plotted by checkability and progress">
        <line x1="40" x2={W - 20} y1={H - 30} y2={H - 30} className="stroke-zinc-300 dark:stroke-zinc-700" />
        <line x1="40" x2="40" y1="20" y2={H - 30} className="stroke-zinc-300 dark:stroke-zinc-700" />
        <line x1="60" x2={W - 30} y1={H - 50} y2="30" className="stroke-violet-400/40" strokeDasharray="5 5" />
        <text x={W - 20} y={H - 12} textAnchor="end" fontSize="10" className="fill-zinc-400">easy to check →</text>
        <text x="44" y="16" fontSize="10" className="fill-zinc-400">↑ progress by 2026</text>
        {DOMAINS.map((x, k) => (
          <g key={x.name} onClick={() => setI(k)} className="cursor-pointer">
            <circle cx={px(x.check)} cy={py(x.progress)} r={k === i ? 9 : 6} className={k === i ? "fill-violet-500" : "fill-zinc-400 dark:fill-zinc-500 hover:fill-violet-400"} />
            <text x={px(x.check) + (x.side === "l" ? -10 : 10)} y={py(x.progress) + 4 + (x.dy ?? 0)} textAnchor={x.side === "l" ? "end" : "start"} fontSize="10" className={k === i ? "fill-violet-600 dark:fill-violet-300 font-semibold" : "fill-zinc-500 dark:fill-zinc-400"}>
              {x.name}
            </text>
          </g>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {DOMAINS.map((x, k) => (
          <Tab key={x.name} active={k === i} onClick={() => setI(k)}>
            {x.name}
          </Tab>
        ))}
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3 text-[12px]">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Evidence so far</div>
          <p className="text-zinc-700 dark:text-zinc-300">{d.evidence}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 p-3">
          <div className="text-[10px] uppercase tracking-wide text-emerald-600 dark:text-emerald-400 mb-1">What 2027 likely brings</div>
          <p className="text-zinc-700 dark:text-zinc-300">{d.next}</p>
        </div>
        <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-3">
          <div className="text-[10px] uppercase tracking-wide text-amber-600 dark:text-amber-400 mb-1">The caution</div>
          <p className="text-zinc-700 dark:text-zinc-300">{d.caution}</p>
        </div>
      </div>
    </Shell>
  );
}

// ── 4. Ten bets for 2027, to be scored next December ──────────────────────

const BETS = [
  {
    bet: "The best AI agents reliably finish tasks that take a skilled person a full working week.",
    why: "METR's time horizon has doubled roughly every four months for two years. Even half that pace gets there.",
    wrong: "The doubling stalls below a few days, or reliability stays at 50% and never reaches the 80% that real work needs.",
    confidence: 65,
  },
  {
    bet: "At least one AI-produced proof of a famous open problem is accepted in a top journal through normal refereeing.",
    why: "The Erdős unit-distance result was already judged Annals-worthy by Gowers in 2026.",
    wrong: "Journals refuse machine-authored work, or refereeing stalls because nobody can read the proofs.",
    confidence: 60,
  },
  {
    bet: "Robotaxis give over a million paid rides a week in the US.",
    why: "Waymo grew tenfold in under two years and set a million a week as its own target.",
    wrong: "A serious incident or a regulatory pause flattens the curve.",
    confidence: 70,
  },
  {
    bet: "Big-tech AI capex passes $1 trillion for the year.",
    why: "Goldman, UBS, S&P and JPMorgan forecasts for 2027 run from about $1.2 to $1.45 trillion.",
    wrong: "Revenue disappoints and boards cut — the railway-mania ending.",
    confidence: 75,
  },
  {
    bet: "AI revenue grows faster than AI capex in 2027.",
    why: "Run rates at the two largest model labs roughly tripled within 2026.",
    wrong: "Price wars push the cost of intelligence down faster than usage grows, and margins vanish.",
    confidence: 55,
  },
  {
    bet: "The entry-level gap widens before it narrows.",
    why: "Stanford's August 2026 update found employment of 22–25-year-olds in the most exposed jobs about 19% below expected, up from 15% a year earlier.",
    wrong: "Firms rebuild junior roles around AI faster than expected, and the gap closes in 2027 data.",
    confidence: 60,
  },
  {
    bet: "Government statistics start to show AI in productivity — modestly.",
    why: "The electricity and IT payoffs both arrived once work was reorganised; 2027 is when many firms move from pilots to redesign.",
    wrong: "Another year of 'everywhere but in the productivity statistics'.",
    confidence: 50,
  },
  {
    bet: "Electricity, not chips, becomes the most-cited limit on AI growth.",
    why: "The IEA has data-centre demand roughly doubling from 485 TWh in 2025 to around 950–1,000 TWh by 2030.",
    wrong: "Efficiency gains outpace demand, as they did in the 2010s.",
    confidence: 70,
  },
  {
    bet: "A national school system adopts a teacher-designed AI tutor at scale, with an independent evaluation built in.",
    why: "The trials that work share one feature: teachers designed the tutor. That recipe is now well documented.",
    wrong: "Rollouts happen as 'give every child a chatbot', and the evaluations show little learning.",
    confidence: 45,
  },
  {
    bet: "Humanoid robots stay a 2028 story.",
    why: "Tens of thousands shipped in 2026, mostly to research and education. Impressive demos, little paid work.",
    wrong: "A household-name factory or warehouse runs thousands of humanoids on real shifts in 2027.",
    confidence: 70,
  },
];

export function BetsFor2027() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Shell
      title="My ten bets for 2027. Score me next December."
      foot="Confidence is my own, stated so it can be checked. A forecast you cannot be wrong about is not a forecast."
    >
      <ol className="space-y-2">
        {BETS.map((b, k) => (
          <li key={k} className="rounded-lg border border-zinc-200 dark:border-zinc-800">
            <button type="button" onClick={() => setOpen(open === k ? null : k)} className="w-full text-left px-3 py-2 flex items-center gap-3">
              <span className="font-mono text-[11px] text-zinc-400 w-5">{k + 1}</span>
              <span className="flex-1 text-[12px] font-medium text-zinc-800 dark:text-zinc-100">{b.bet}</span>
              <span className="text-[11px] tabular-nums text-violet-600 dark:text-violet-300 font-semibold">{b.confidence}%</span>
            </button>
            {open === k && (
              <div className="px-3 pb-3 pl-11 grid gap-2 sm:grid-cols-2 text-[12px]">
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Why I think so</div>
                  <p className="text-zinc-700 dark:text-zinc-300">{b.why}</p>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-rose-600 dark:text-rose-400">What would prove me wrong</div>
                  <p className="text-zinc-700 dark:text-zinc-300">{b.wrong}</p>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Shell>
  );
}

// ── 5. Same technology, different bets ─────────────────────────────────────

type Bloc = {
  key: string;
  name: string;
  bet: string;
  numbers: { label: string; value: string }[];
  rules: string;
  y2027: string;
  read: string;
};

const BLOCS: Bloc[] = [
  {
    key: "us",
    name: "United States",
    bet: "Win the frontier. Most of the best models, most of the private money, most of the chips.",
    numbers: [
      { label: "Private AI investment, 2025", value: "$285.9bn" },
      { label: "Big-tech AI capex, 2027 forecasts", value: "$1.2–1.45tn" },
      { label: "Lead over best Chinese model (Arena, Mar 2026)", value: "2.7%" },
    ],
    rules: "Light-touch at federal level, with the July 2025 AI Action Plan and a December 2025 executive order setting up challenges to state AI laws. No federal statute pre-empts the states, so companies face a patchwork, with Colorado and California the most active. Export controls on advanced chips to China, loosened and tightened in turn.",
    y2027: "The frontier lead holds, but it is narrow and keeps narrowing. The real question is whether the capex turns into revenue, and whether federal and state rules settle or end up in court.",
    read: "The US is brilliant at inventing and at financing. History says that is necessary, not sufficient.",
  },
  {
    key: "cn",
    name: "China",
    bet: "Win diffusion. Put AI into every factory, phone and public service, and give the models away.",
    numbers: [
      { label: "AI+ target: agent and smart-device penetration by 2027", value: ">70%" },
      { label: "Share of Hugging Face downloads (year to Feb 2026)", value: "41%" },
      { label: "Private AI investment, 2025 (excludes state funds)", value: "$12.4bn" },
    ],
    rules: "The State Council's August 2025 'AI+' plan sets national adoption targets across six sectors. Generative services must be registered with regulators, more than a thousand by 2026, and AI-generated content has had to be labelled since September 2025. Its answer to US chip controls has been efficiency and domestic chips.",
    y2027: "The year of the 70% target. Watch whether it is met in substance or only on paper, and whether Chinese open models stay the default base for developers in the Global South.",
    read: "This is the strategy the history of electricity favours. Chip controls meant to slow China also pushed it into efficiency and openness, which helped spread its models worldwide.",
  },
  {
    key: "eu",
    name: "Europe",
    bet: "Win trust. Write the rules first, and bet that safe, rights-respecting AI becomes what the world buys.",
    numbers: [
      { label: "High-risk AI Act obligations now apply from", value: "2 Dec 2027" },
      { label: "InvestAI mobilisation target", value: "€200bn" },
      { label: "Gigafactory fund within it", value: "€20bn" },
    ],
    rules: "The AI Act is the world's first comprehensive AI law. The 2026 Digital Omnibus delayed its high-risk duties to December 2027 (August 2028 for AI inside regulated products), while transparency duties applied from August 2026. The gigafactory call was still in tender at the end of 2026.",
    y2027: "Europe's real test arrives in December 2027. If its rules turn out workable, the 'Brussels effect' spreads them worldwide, as GDPR did. If they are not, Europe regulates a market it does not build.",
    read: "Trust really is a market, and I would rather build under clear rules than vague ones. But Europe's gap is compute and capital, not rules, and a delay does not fix that.",
  },
  {
    key: "in",
    name: "India",
    bet: "Win reach. Treat AI the way India treated payments: public digital rails, cheap shared compute, every language.",
    numbers: [
      { label: "GPUs onboarded under IndiaAI Mission", value: "~38,000" },
      { label: "Subsidised GPU price", value: "~₹65/hr" },
      { label: "Countries backing the 2026 New Delhi Declaration", value: "~90" },
    ],
    rules: "Voluntary AI Governance Guidelines (November 2025, updated at the February 2026 summit) built on seven principles, and deliberately no standalone AI law for now. AI is to run on India's digital public infrastructure: Aadhaar for identity, UPI for payments, Bhashini for languages.",
    y2027: "Can UPI's playbook, public rails with private apps built on top, work for AI? If it does, India exports a template to the rest of the Global South, not only software.",
    read: "This is the one I find most moving, for reasons I wrote about in Who is AI for. India's advantage was never the biggest model. It is reaching people nobody else is building for.",
  },
  {
    key: "gulf",
    name: "The Gulf",
    bet: "Turn cheap energy and sovereign capital into compute, and become the place where everyone else's models run.",
    numbers: [
      { label: "Stargate UAE planned campus", value: "5 GW" },
      { label: "OpenAI cluster within it", value: "1 GW" },
      { label: "First phase", value: "200 MW, 2026" },
    ],
    rules: "State-led deals tied to US chip export approvals: access to American hardware in exchange for security commitments and investment in the US.",
    y2027: "More capacity coming online. Watch whether the Gulf becomes a neutral compute hub or becomes tied to one bloc.",
    read: "Data centres follow cheap power the way aluminium smelters once did. Energy policy is now AI policy.",
  },
];

export function FourBets() {
  const [i, setI] = useState(0);
  const b = BLOCS[i];
  return (
    <Shell
      title="Same technology, different bets: how the big blocs are playing AI going into 2027"
      foot="Sources in the essay: Stanford AI Index 2026; Hugging Face (via secondary reporting); China State Council 'AI+' opinions (Aug 2025); EU Regulation 2026/1744; IndiaAI Mission and India AI Governance Guidelines; OpenAI and G42 on Stargate UAE. The 'my read' lines are opinion."
    >
      <div className="flex flex-wrap gap-1.5">
        {BLOCS.map((x, k) => (
          <Tab key={x.key} active={k === i} onClick={() => setI(k)}>
            {x.name}
          </Tab>
        ))}
      </div>
      <p className="mt-4 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">{b.bet}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {b.numbers.map((n) => (
          <div key={n.label} className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
            <div className="text-lg font-semibold tabular-nums text-violet-600 dark:text-violet-300">{n.value}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">{n.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 text-[12px]">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3">
          <div className="text-[10px] uppercase tracking-wide text-zinc-400 mb-1">Rules and policy</div>
          <p className="text-zinc-700 dark:text-zinc-300">{b.rules}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 p-3">
          <div className="text-[10px] uppercase tracking-wide text-emerald-600 dark:text-emerald-400 mb-1">What to watch in 2027</div>
          <p className="text-zinc-700 dark:text-zinc-300">{b.y2027}</p>
        </div>
      </div>
      <p className="mt-3 text-[12px] italic text-zinc-600 dark:text-zinc-300">My read: {b.read}</p>
    </Shell>
  );
}
