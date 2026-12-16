#!/usr/bin/env node
// Measures what craftsman runs cost, from Claude Code's own transcripts, and keeps one
// ledger across projects so retro can check model-plan's rules against real numbers.
//
//   node cost.mjs record <repo> [--since YYYY-MM-DD] [--backfill] [--dry-run] [--all]
//   node cost.mjs summary
//   node cost.mjs analyze [--no-backfilled]
//
// The ledger holds raw token counts, IDs and outcomes only: no titles, prompts or code.
// Dollars are computed at report time from PRICES, so editing that table re-prices every
// run already recorded. Set CRAFTSMAN_COST_LEDGER to use another ledger file.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

// List prices in USD per million tokens, from the Claude API reference (cached 2026-10-06).
// `read` is the cache-read price, which differs by model. Cache writes are 1.25x input for
// the 5-minute TTL and 2x input for the 1-hour TTL on every model. `fast` multiplies all
// rates in fast mode; a model without it is left unpriced in fast mode rather than guessed.
// `long` replaces the rates for requests whose prompt exceeds `above` tokens.
const PRICES = {
  "claude-fable-5-1": { in: 10, out: 50, read: 0.25 },
  "claude-mythos-5-1": { in: 10, out: 50, read: 0.25 },
  "claude-fable-5": { in: 10, out: 50, read: 1 },
  "claude-mythos-5": { in: 10, out: 50, read: 1 },
  "claude-opus-5-5": { in: 4, out: 20, read: 0.2, fast: 2 },
  "claude-opus-5": { in: 5, out: 25, read: 0.5, fast: 2 },
  "claude-opus-4-8": { in: 5, out: 25, read: 0.5 },
  "claude-opus-4-7": { in: 5, out: 25, read: 0.5 },
  "claude-opus-4-6": { in: 5, out: 25, read: 0.5 },
  "claude-sonnet-5-5": { in: 2, out: 10, read: 0.2 },
  "claude-sonnet-5": { in: 2, out: 10, read: 0.2 },
  "claude-sonnet-4-6": { in: 3, out: 15, read: 0.3 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5, read: 0.01, long: { above: 100_000, in: 0.5, out: 2.5, read: 0.05 } },
  "claude-haiku-4-5": { in: 1, out: 5, read: 0.1 },
};

// Below this many tickets a group's median says more about luck than about the rule.
const MIN_SAMPLE = 8;
const LONG_PROMPT = 100_000;
const COORDINATOR = "The coordinator sent a message while you were working";
// The plugin was named craftsman-skills before craftsman; transcripts from then still count.
const ORCHESTRATOR_MARK = /<command-name>\/craftsman(-skills)?:orchestrator<\/command-name>/;

const ledgerPath = process.env.CRAFTSMAN_COST_LEDGER
  || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "craftsman", "costs.jsonl");

// ---------- pricing ----------

function priceKey(model) {
  let best = null;
  for (const k of Object.keys(PRICES)) {
    if ((model === k || model.startsWith(k + "-") || model.startsWith(k + "[")) && (!best || k.length > best.length)) best = k;
  }
  return best;
}

// A band is "<model>[:fast][>100k]": the ledger keeps the raw facts that decide the price,
// so a price change never needs the transcripts again.
function bandCost(band, t) {
  const fast = band.includes(":fast");
  const long = band.includes(">100k");
  const model = band.replace(/:fast|>100k/g, "");
  const p = PRICES[priceKey(model)];
  if (!p || (fast && !p.fast)) return null;
  const r = long && p.long ? { ...p, ...p.long } : p;
  const usd = t.in * r.in + t.w5 * r.in * 1.25 + t.w1h * r.in * 2 + t.read * r.read + t.out * r.out;
  return (usd * (fast ? p.fast : 1)) / 1e6;
}

function lineCost(line, unpriced) {
  let sum = 0;
  for (const [band, t] of Object.entries(line.tokens)) {
    const c = bandCost(band, t);
    if (c === null) unpriced?.add(band.replace(/:fast|>100k/g, "") + (band.includes(":fast") ? " (fast)" : ""));
    else sum += c;
  }
  return sum;
}

function family(model) {
  return (String(model || "").match(/haiku|sonnet|opus|fable|mythos/i) || [null])[0]?.toLowerCase() ?? null;
}

// ---------- transcripts ----------

function readJsonl(file) {
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}

function textOf(line) {
  const c = line?.message?.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  return "";
}

function emptyTokens() {
  return { in: 0, w5: 0, w1h: 0, read: 0, out: 0 };
}

function addUsage(tokens, line) {
  const u = line.message.usage;
  const w1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const w5 = u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? 0) : (u.cache_creation_input_tokens ?? 0);
  const prompt = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  const band = line.message.model + (u.speed === "fast" ? ":fast" : "") + (prompt > LONG_PROMPT ? ">100k" : "");
  const t = (tokens[band] ??= emptyTokens());
  t.in += u.input_tokens ?? 0;
  t.w5 += w5;
  t.w1h += w1h;
  t.read += u.cache_read_input_tokens ?? 0;
  t.out += u.output_tokens ?? 0;
}

function roleOf(meta, prompt) {
  const type = (meta.agentType || "").replace(/^craftsman(-skills)?:/, "");
  const variant = type.match(/^craftsman-(implementer|reviewer|explorer|refiner|acceptance)\b/);
  if (["implementer", "reviewer", "explorer", "refiner", "acceptance"].includes(type)) return type;
  if (variant) return variant[1];
  if (/^Report:.*acceptance/m.test(prompt)) return "acceptance";
  if (/^Findings:/m.test(prompt) || /you are the (independent )?reviewer/i.test(prompt)) return "reviewer";
  if (/^Tickets:/m.test(prompt) || /^Write to:.*refine/m.test(prompt)) return "refiner";
  if (/^Ticket:.*Branch:/m.test(prompt) || /^Branch:/m.test(prompt) || /you are the implementer/i.test(prompt)) return "implementer";
  if (/explor|research note/i.test(meta.description || "") || /^(Note|Write one note):/m.test(prompt)) return "explorer";
  return "other";
}

// Ticket lines come in many shapes: "Ticket: 16 (#18) …", "Ticket: #41 12b-1: …",
// "Ticket: #27 (local 23).", so keep every issue number and the first local ID seen.
function ticketRefOf(prompt, description, role) {
  if (role === "refiner" || role === "explorer") return { run: true };
  // Final checks name their files final-… or, in a phased run, phase-<n>-….
  if (/(final|phase-\d+)-(review|acceptance)/.test(prompt) || role === "acceptance") return { id: "final" };
  const line = (prompt.match(/^Ticket:\s*(.+)$/m) || [])[1]
    || (prompt.match(/ticket\s+(\S+)\s*=\s*GitHub issue\s*#\d+/i) || [])[0]
    || (description || "").replace(/^(implement|review|fix)\s+(ticket\s+)?/i, "");
  if (!line) return {};
  const head = line.split(/\.\s|Base:|Branch:/)[0];
  const issues = [...head.matchAll(/#(\d+)/g)].map((m) => m[1]);
  const local = (head.replace(/#\d+/g, " ").match(/(?:^|[\s(])(?:local\s+)?([A-Za-z]?\d+[a-z]?(?:-\d+)?)(?=[\s:;,)]|$)/) || [])[1] || null;
  return { issues, local };
}

function firstTimestamp(file) {
  for (const l of readJsonl(file)) if (l.timestamp) return l.timestamp;
  return "";
}

// ---------- outcomes: HANDOFF.md task graph and git ----------

function parseTaskGraph(md) {
  const section = md.split(/^## Task graph\s*$/m)[1];
  if (!section) return [];
  const rows = section.split(/^## /m)[0].split("\n").filter((l) => l.trim().startsWith("|"));
  const cells = (l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
  if (rows.length < 3) return [];
  const head = cells(rows[0]).map((h) => h.toLowerCase());
  const col = (test) => head.findIndex(test);
  const c = {
    ticket: col((h) => h.startsWith("ticket")),
    model: col((h) => h.includes("impl") && !h.includes("first")),
    first: col((h) => /first.?plan/.test(h)),
    refine: col((h) => h.startsWith("refine")),
    status: col((h) => h.startsWith("status")),
    merge: col((h) => h.startsWith("merge")),
    lesson: col((h) => h.startsWith("lesson")),
  };
  const get = (r, k) => (c[k] >= 0 ? r[c[k]] ?? "" : "");
  const out = [];
  for (const raw of rows.slice(1)) {
    if (/^\|[\s|:-]+\|?$/.test(raw.trim())) continue;
    const r = cells(raw);
    const t = get(r, "ticket");
    const issues = [...t.matchAll(/#(\d+)/g)].map((m) => m[1]);
    const local = t.replace(/#\d+/g, " ").trim().split(/\s+/)[0] || null;
    const model = get(r, "model");
    const all = [model, get(r, "status"), get(r, "merge"), get(r, "lesson"), get(r, "refine")].join(" | ");
    const final = model.split(";").pop().match(/(haiku|sonnet|opus|fable)\s*(?:·\s*(\w+))?\s*\/\s*(haiku|sonnet|opus|fable)/i);
    const first = (get(r, "first").match(/haiku|sonnet|opus|fable/i) || model.match(/first plan\s+(haiku|sonnet|opus|fable)/i) || [])
      .slice(-1)[0];
    const rounds = [...all.matchAll(/(\d+)\s+(?:review\s+)?fix rounds?/gi)].map((m) => +m[1]);
    const mergeRounds = get(r, "merge").match(/·\s*(\d+)/);
    const refine = (get(r, "refine").replace(/^[—-]$/, "") || (all.match(/Refine:\s*([a-z][a-z +]*?)(?:\s*\(|;|\||$)/i) || [])[1] || "").trim();
    // Older task graphs name a split's children in the title: "(umbrella → #41, #42)".
    const children = (((all + " | " + r.join(" | ")).match(/(?:split|umbrella)(?: into)?\s*(?:→|->|:)\s*([^)|;]+)/i) || [])[1] || "")
      .split(/[,\s]+/).filter((x) => /^#?\w/.test(x));
    const status = get(r, "status");
    out.push({
      id: local || (issues[0] ? "#" + issues[0] : t),
      issues, local, children,
      shas: [...get(r, "merge").matchAll(/\b[0-9a-f]{7,40}\b/g)].map((m) => m[0]),
      outcome: {
        impl: final?.[1]?.toLowerCase() ?? null,
        implEffort: final?.[2]?.toLowerCase() ?? null,
        review: final?.[3]?.toLowerCase() ?? null,
        firstPlan: first?.toLowerCase() ?? final?.[1]?.toLowerCase() ?? null,
        fixRounds: rounds.length ? Math.max(...rounds) : mergeRounds ? +mergeRounds[1] : null,
        refine: refine || null,
        splitOf: null,
        parentFirstPlan: null,
        seam: /(^|Lesson:\s*)seam:/im.test(get(r, "lesson") + "\n" + status),
        gate: /(^|Lesson:\s*)gate:/im.test(get(r, "lesson") + "\n" + status),
        status: /merged|closed/i.test(status) ? "merged" : /split|umbrella/i.test(status + t) ? "split" : (status.split(/[\s(;]/)[0] || "").toLowerCase() || null,
        lines: null,
      },
    });
  }
  const find = (ref) => out.find((x) => (ref.startsWith("#") ? x.issues.includes(ref.slice(1)) : x.local?.toLowerCase() === ref.toLowerCase()));
  for (const parent of out) for (const ch of parent.children) {
    const child = find(ch);
    if (!child || child === parent) continue;
    child.outcome.splitOf = parent.id;
    // A split pays off against the tier the parent was first planned at.
    child.outcome.parentFirstPlan = parent.outcome.firstPlan;
  }
  return out;
}

function mergeLines(repo, shas) {
  let sum = 0, any = false;
  for (const sha of shas) {
    try {
      const s = execFileSync("git", ["-C", repo, "diff", "--shortstat", `${sha}^1`, sha], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      sum += +(s.match(/(\d+) insertion/)?.[1] ?? 0) + +(s.match(/(\d+) deletion/)?.[1] ?? 0);
      any = true;
    } catch { /* a SHA from another branch or a typo in the table: leave it out */ }
  }
  return any ? sum : null;
}

// ---------- record ----------

function record(args) {
  const arg = args._[0];
  if (!arg) die("usage: cost.mjs record <repo> [--since YYYY-MM-DD] [--backfill] [--dry-run]");
  let repo;
  try {
    repo = execFileSync("git", ["-C", arg, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  } catch { die(`not a git repository: ${arg}`); }
  const projectDir = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects", repo.replace(/[^A-Za-z0-9]/g, "-"));
  if (!fs.existsSync(projectDir)) die(`no transcripts for ${repo} (looked in ${projectDir})`);

  const handoffPath = path.join(repo, ".orchestration", "HANDOFF.md");
  const handoff = fs.existsSync(handoffPath) ? fs.readFileSync(handoffPath, "utf8") : "";
  const since = args.since || (handoff.match(/^Started (\d{4}-\d{2}-\d{2})/m) || [])[1] || null;
  const graph = parseTaskGraph(handoff);
  for (const row of graph) row.outcome.lines = mergeLines(repo, row.shas);

  const resolve = (ref) => {
    if (ref.run) return { id: "run" };
    if (ref.id) return { id: ref.id };
    // The first issue named is the ticket itself; later ones are usually its parent.
    const row = (ref.issues || []).map((i) => graph.find((x) => x.issues.includes(i))).find(Boolean)
      || graph.find((x) => ref.local && x.local?.toLowerCase() === ref.local.toLowerCase());
    if (row) return { id: row.id, outcome: row.outcome };
    return { id: ref.local || (ref.issues?.[0] ? "#" + ref.issues[0] : "unknown") };
  };

  // Forked and resumed sessions copy earlier transcripts, so a message is counted once,
  // by its API message ID, in the earliest session that holds it.
  const seen = new Set();
  // "<synthetic>" messages are Claude Code's own error placeholders, not API calls.
  const counted = (l) => l.type === "assistant" && l.message?.usage && l.message.id
    && l.message.model !== "<synthetic>" && !seen.has(l.message.id);
  const inWindow = (l) => !since || (l.timestamp || "") >= since;
  const sessions = fs.readdirSync(projectDir).filter((f) => f.endsWith(".jsonl"))
    .map((f) => ({ id: f.slice(0, -6), main: path.join(projectDir, f) }))
    .map((s) => ({ ...s, start: firstTimestamp(s.main) }))
    .sort((a, b) => a.start.localeCompare(b.start));
  // Copies of one agent in several sessions share its ID, so their rounds merge by key.
  const byKey = new Map();
  const push = (line) => {
    const prev = byKey.get(line.key);
    if (!prev) return byKey.set(line.key, line);
    for (const [band, t] of Object.entries(line.tokens)) {
      const p = (prev.tokens[band] ??= emptyTokens());
      for (const k of Object.keys(t)) p[k] += t[k];
    }
    prev.models = [...new Set([...prev.models, ...line.models])];
    prev.ms = Math.max(prev.ms, line.ms);
  };
  let firstTs = null;

  for (const s of sessions) {
    const subDir = path.join(projectDir, s.id, "subagents");
    const agents = (fs.existsSync(subDir)
      ? fs.readdirSync(subDir).filter((f) => f.endsWith(".jsonl")).map((f) => path.join(subDir, f))
        .map((file) => ({ file, start: firstTimestamp(file) })).sort((a, b) => a.start.localeCompare(b.start))
      : []).map(({ file }) => {
      const metaFile = file.replace(/\.jsonl$/, ".meta.json");
      const L = readJsonl(file);
      return { file, L, meta: fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, "utf8")) : {}, prompt: textOf(L.find((l) => l.type === "user")) };
    });
    // A session belongs to the run when any of its agents points at .orchestration/ or is a
    // craftsman agent; early prompts named the folder only in some roles' prompts.
    const ours = (a) => /\.orchestration/.test(a.prompt) || /^craftsman/.test(a.meta.agentType || "");
    const craftsmanSession = agents.some(ours);
    for (const { file, L, meta, prompt } of agents) {
      const role = roleOf(meta, prompt);
      if (!craftsmanSession || (role === "other" && !ours({ prompt, meta }))) continue;
      const ticket = resolve(ticketRefOf(prompt, meta.description, role));
      const agent = L[0]?.agentId || path.basename(file, ".jsonl").replace(/^agent-/, "");
      // A follow-up the coordinator sends after the agent handed back starts a new round:
      // round 0 is the build or review, round n the nth fix or re-check.
      const rounds = [];
      let round = 0, done = false;
      for (const l of L) {
        if (l.type === "user" && done && textOf(l).trimStart().startsWith(COORDINATOR)) { round++; done = false; }
        if (l.type === "assistant") {
          const content = Array.isArray(l.message?.content) ? l.message.content : [];
          done = l.message?.stop_reason === "end_turn" || content.some((b) => b.type === "tool_use" && /handback/i.test(b.name));
        }
        if (!inWindow(l)) continue;
        const r = (rounds[round] ??= { tokens: {}, start: null, end: null, models: new Set(), efforts: {} });
        if (l.timestamp) { r.start ??= l.timestamp; r.end = l.timestamp; }
        if (!counted(l)) continue;
        seen.add(l.message.id);
        addUsage(r.tokens, l);
        r.models.add(l.message.model);
        if (l.effort) r.efforts[l.effort] = (r.efforts[l.effort] || 0) + 1;
      }
      rounds.forEach((r, i) => {
        if (!r || !Object.keys(r.tokens).length) return;
        firstTs = !firstTs || r.start < firstTs ? r.start : firstTs;
        push({
          key: `${agent}|${i}`, session: s.id, agent, role, ticket: ticket.id, round: i,
          models: [...r.models], effort: Object.entries(r.efforts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
          tokens: r.tokens, ms: Date.parse(r.end) - Date.parse(r.start), outcome: ticket.outcome ?? null,
        });
      });
    }

    // The orchestrator's own share: this session's main transcript from the message that
    // invokes the orchestrator skill onward, so earlier conversation stays out.
    const M = readJsonl(s.main);
    const from = M.findIndex((l) => l.type === "user" && ORCHESTRATOR_MARK.test(textOf(l)));
    if (from < 0) continue;
    const tokens = {}, models = new Set();
    let start = null, end = null;
    for (const l of M.slice(from)) {
      if (!inWindow(l)) continue;
      if (l.timestamp) { start ??= l.timestamp; end = l.timestamp; }
      if (!counted(l)) continue;
      seen.add(l.message.id);
      addUsage(tokens, l);
      models.add(l.message.model);
    }
    if (!Object.keys(tokens).length) continue;
    firstTs = !firstTs || start < firstTs ? start : firstTs;
    push({
      key: `orchestrator|${s.id}`, session: s.id, agent: null, role: "orchestrator", ticket: "run", round: 0,
      models: [...models], effort: null, tokens, ms: Date.parse(end) - Date.parse(start), outcome: null,
    });
  }

  const lines = [...byKey.values()];
  if (!lines.length) die(`no craftsman agents found in ${projectDir}${since ? ` since ${since}` : ""}`);
  const run = `${path.basename(repo)}@${since || firstTs.slice(0, 10)}`;
  const recorded = new Date().toISOString();
  for (const l of lines) Object.assign(l, { v: 1, run, repo: path.basename(repo), recorded, backfilled: !!args.backfill });

  let added = 0, updated = 0;
  if (!args["dry-run"]) {
    const ledger = new Map(readLedger().map((l) => [l.key, l]));
    for (const l of lines) { ledger.has(l.key) ? updated++ : added++; ledger.set(l.key, l); }
    fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
    const tmp = ledgerPath + ".tmp";
    fs.writeFileSync(tmp, [...ledger.values()].map((l) => JSON.stringify(l)).join("\n") + "\n");
    fs.renameSync(tmp, ledgerPath);
  }
  printRun(run, lines, args.all);
  console.log(args["dry-run"] ? "Dry run: ledger not written." : `Ledger: ${ledgerPath} (+${added} new, ${updated} updated)`);
}

function printRun(run, lines, all) {
  const unpriced = new Set();
  const cost = (ls) => ls.reduce((s, l) => s + lineCost(l, unpriced), 0);
  const total = cost(lines);
  const hours = lines.filter((l) => l.role !== "orchestrator").reduce((s, l) => s + (l.ms || 0), 0) / 3.6e6;
  const tickets = groupTickets(lines);
  console.log(`Measured ${run}: ~${usd(total)} at list prices · ${lines.filter((l) => l.agent).length} agent rounds · ${hours.toFixed(1)} h agent time`);
  console.log("Ticket | Impl | Fix rounds | Lines | Implement | Review | Total");
  const shown = all ? tickets : tickets.slice(0, 12);
  for (const t of shown) {
    console.log(`${t.id} | ${t.tier ?? "?"}${t.effort === "low" ? "·low" : ""} | ${t.fixRounds ?? "?"} | ${t.lines ?? "?"} | ${usd(t.impl)} | ${t.reviewed ? usd(t.review) : "—"} | ${usd(t.cost)}`);
  }
  if (shown.length < tickets.length) console.log(`… ${tickets.length - shown.length} cheaper tickets (--all lists them)`);
  const byRole = {};
  for (const l of lines) if (!["implementer", "reviewer"].includes(l.role) || l.ticket === "final") {
    const k = l.ticket === "final" ? `final ${l.role}` : l.role;
    byRole[k] = (byRole[k] || 0) + lineCost(l);
  }
  console.log("Run-level: " + Object.entries(byRole).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ~${usd(v)} (${Math.round((100 * v) / total)}%)`).join(" · "));
  if (unpriced.size) console.log(`Unpriced (tokens kept, cost left out): ${[...unpriced].join(", ")}`);
}

// ---------- ledger analysis ----------

function readLedger() {
  return fs.existsSync(ledgerPath) ? readJsonl(ledgerPath) : [];
}

// One entry per ticket: implement, review and their fix rounds together, since that whole
// bill is what a tier choice buys.
function groupTickets(lines) {
  const map = new Map();
  for (const l of lines) {
    if (!["implementer", "reviewer"].includes(l.role) || ["run", "final", "unknown"].includes(l.ticket)) continue;
    const k = `${l.run}|${l.ticket}`;
    const t = map.get(k) ?? { run: l.run, id: l.ticket, impl: 0, review: 0, cost: 0, implRounds: 0, models: [], efforts: [], outcome: null, backfilled: l.backfilled };
    const c = lineCost(l);
    t.cost += c;
    if (l.role === "implementer") { t.impl += c; t.implRounds = Math.max(t.implRounds, l.round); t.models.push(...l.models); if (l.effort) t.efforts.push(l.effort); }
    else { t.review += c; t.reviewed = true; t.reviewModels = [...(t.reviewModels || []), ...l.models]; }
    t.outcome ??= l.outcome;
    map.set(k, t);
  }
  return [...map.values()].map((t) => {
    const o = t.outcome || {};
    return {
      ...t,
      tier: o.impl || family(t.models[0]),
      effort: o.implEffort || (t.efforts.includes("low") ? "low" : null),
      reviewTier: o.review || family(t.reviewModels?.[0]),
      firstPlan: o.parentFirstPlan || o.firstPlan || o.impl || family(t.models[0]),
      fixRounds: o.fixRounds ?? t.implRounds,
      lines: o.lines ?? null,
      refine: o.refine, splitOf: o.splitOf,
    };
  }).filter((t) => t.impl > 0).sort((a, b) => b.cost - a.cost);
}

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function usd(x) {
  if (x == null) return "?";
  const a = Math.abs(x);
  return (x < 0 ? "-$" : "$") + (a < 10 ? a.toFixed(2) : a.toFixed(0));
}

function stat(label, xs, fmt = usd) {
  if (xs.length < MIN_SAMPLE) return `${label}: too few to say (n=${xs.length})`;
  return `${label}: median ${fmt(median(xs))} (n=${xs.length})`;
}

const per100 = (t) => (t.lines ? (100 * t.cost) / t.lines : null);
const TIERS = ["haiku", "sonnet", "opus", "fable"];
const pct = (x) => `${Math.round(x * 100)}%`;

function summary() {
  const lines = readLedger();
  if (!lines.length) return console.log("No measured runs yet.");
  const tickets = groupTickets(lines);
  const runs = new Set(lines.map((l) => l.run));
  console.log(`Measured cost per ticket, implement + review + fix rounds (~$ at list prices, ${tickets.length} tickets in ${runs.size} run${runs.size === 1 ? "" : "s"}):`);
  for (const tier of TIERS) {
    const xs = tickets.filter((t) => t.tier === tier).map((t) => t.cost);
    if (xs.length) console.log(`- ${stat(tier, xs)}`);
  }
  const overhead = runOverhead(lines);
  if (overhead.length) console.log(`- orchestrator overhead: median ${pct(median(overhead))} of a run (n=${overhead.length} run${overhead.length === 1 ? "" : "s"})`);
}

function runOverhead(lines) {
  const byRun = new Map();
  for (const l of lines) {
    const r = byRun.get(l.run) ?? { orch: 0, all: 0 };
    const c = lineCost(l);
    r.all += c;
    if (l.role === "orchestrator") r.orch += c;
    byRun.set(l.run, r);
  }
  return [...byRun.values()].filter((r) => r.orch > 0 && r.all > 0).map((r) => r.orch / r.all);
}

function analyze(args) {
  let lines = readLedger();
  if (args["no-backfilled"]) lines = lines.filter((l) => !l.backfilled);
  if (!lines.length) return console.log("No measured runs yet.");
  const unpriced = new Set();
  lines.forEach((l) => lineCost(l, unpriced));
  const tickets = groupTickets(lines);
  const runs = new Set(lines.map((l) => l.run));
  const back = tickets.filter((t) => t.backfilled).length;
  console.log(`Ledger: ${tickets.length} tickets in ${runs.size} run${runs.size === 1 ? "" : "s"}${back ? `, ${back} backfilled` : ""}. ~$ at list prices; groups under ${MIN_SAMPLE} tickets say "too few".`);
  const by = (pred) => tickets.filter(pred);

  console.log("\n1. Tier cost (model-plan: cheapest tier that gets it right first time)");
  for (const tier of TIERS) {
    const g = by((t) => t.tier === tier);
    if (!g.length) continue;
    console.log(`- ${stat(tier + " per ticket", g.map((t) => t.cost))}; ${stat("per 100 changed lines", g.map(per100).filter((x) => x != null))}`);
  }

  console.log("\n2. Escalation (opus only for a named reason; a rework round costs more than the price gap)");
  for (const tier of TIERS) {
    const g = by((t) => t.tier === tier);
    if (!g.length) continue;
    const reworked = g.filter((t) => t.fixRounds > 0);
    console.log(`- ${tier}: ${pct(reworked.length / g.length)} needed a fix round (n=${g.length}); ${stat("clean", g.filter((t) => !t.fixRounds).map((t) => t.cost))}; ${stat("with rounds", reworked.map((t) => t.cost))}`);
  }
  for (const [name, lo, hi] of [["small (<150 lines)", 0, 150], ["medium (150–600)", 150, 600], ["large (>600)", 600, Infinity]]) {
    const band = by((t) => t.lines != null && t.lines >= lo && t.lines < hi);
    const sonnetRework = band.filter((t) => t.tier === "sonnet" && t.fixRounds > 0).map((t) => t.cost);
    const opusClean = band.filter((t) => t.tier === "opus" && !t.fixRounds).map((t) => t.cost);
    console.log(`- ${name}: ${stat("sonnet with fix rounds", sonnetRework)} vs ${stat("opus first time", opusClean)}`);
  }

  console.log("\n3. Refinement (a refinement or split must pay for itself)");
  const refinerCost = lines.filter((l) => l.role === "refiner").reduce((s, l) => s + lineCost(l), 0);
  const tierPer100 = Object.fromEntries(TIERS.map((tier) => [tier, median(by((t) => t.tier === tier && t.lines).map(per100))]));
  const moved = by((t) => t.firstPlan && t.tier && TIERS.indexOf(t.firstPlan) > TIERS.indexOf(t.tier) && t.lines);
  const saved = moved.reduce((s, t) => s + (tierPer100[t.firstPlan] != null ? (t.lines / 100) * tierPer100[t.firstPlan] - t.cost : 0), 0);
  console.log(`- refiner runs ~${usd(refinerCost)} in all; ${moved.length} tickets moved below their first-plan tier, est. saving ~${usd(saved)} against their first-plan tier's median per 100 lines${moved.length < MIN_SAMPLE ? " (too few to trust)" : ""}`);
  const families = new Map();
  for (const t of by((t) => t.splitOf)) {
    const k = `${t.run}|${t.splitOf}`;
    const f = families.get(k) ?? { cost: 0, lines: 0 };
    f.cost += t.cost; f.lines += t.lines || 0;
    families.set(k, f);
  }
  const famPer100 = [...families.values()].filter((f) => f.lines).map((f) => (100 * f.cost) / f.lines);
  console.log(`- ${stat("split families per 100 lines", famPer100)} vs ${stat("whole tickets per 100 lines", by((t) => !t.splitOf && t.lines).map(per100))}`);
  const overhead = runOverhead(lines);
  console.log(`- orchestrator overhead: ${overhead.length ? `median ${pct(median(overhead))} of a run (n=${overhead.length} run${overhead.length === 1 ? "" : "s"})` : "not measured"}`);

  console.log("\n4. Haiku and low effort (mechanical work goes down a tier or effort level)");
  for (const [name, pred] of [["haiku", (t) => t.tier === "haiku"], ["sonnet · low", (t) => t.tier === "sonnet" && t.effort === "low"], ["sonnet · default", (t) => t.tier === "sonnet" && t.effort !== "low"]]) {
    const g = by(pred);
    console.log(`- ${name}: ${g.length < MIN_SAMPLE ? `too few to say (n=${g.length})` : `${pct(g.filter((t) => !t.fixRounds).length / g.length)} passed review without a fix round (n=${g.length})`}`);
  }

  console.log("\n5. Reviewer share (opus reviews non-trivial work; one reviewer per ticket)");
  for (const tier of TIERS) {
    const g = by((t) => t.reviewTier === tier && t.cost > 0);
    if (g.length) console.log(`- ${stat(`${tier} reviewer, share of ticket cost`, g.map((t) => t.review / t.cost), pct)}`);
  }
  if (unpriced.size) console.log(`\nUnpriced models (left out of every figure): ${[...unpriced].join(", ")}`);
}

// ---------- cli ----------

function die(msg) {
  console.error(msg);
  process.exit(1);
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) out._.push(a);
    else if (a === "--since") out.since = argv[++i];
    else out[a.slice(2)] = true;
  }
  return out;
}

const [cmd, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);
if (cmd === "record") record(args);
else if (cmd === "summary") summary();
else if (cmd === "analyze") analyze(args);
else die("usage: cost.mjs record <repo> [--since YYYY-MM-DD] [--backfill] [--dry-run] [--all] | summary | analyze [--no-backfilled]");
