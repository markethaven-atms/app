// Screens. SAMPLE DATA: nothing here reads an account or sends a trading command.
import { totals, drawCandles, drawScore, windowOf, aggregate, series, SESSION, AXIS, FOOT, candleTypes, crossovers, clock } from "./chart.js";
import { PANELS, dayRows } from "./panels.js";
import { TICKERS, sample, tick, market } from "./data.js";
import { send } from "./link.js";
import { enrol, signIn, signedIn, command } from "./auth-client.js";

import { VIEWS } from "./views.js";
const STEP = { ES: 2.5, NQ: 10, RTY: 1, YM: 20, AMD: 1, NVDA: 1 }; // points per arrow press
const root = document.getElementById("root"), nav = document.querySelector("nav");
const data = Object.fromEntries(TICKERS.map(t => [t, sample(t)]));
const state = { tab: "home", ticker: "NQ", interval: 1, depth: 120, pan: 0, zoomY: 1, offY: 0, cross: null,
  clip: { on: innerWidth < 700, px: 4 }, // left side: keep candles this wide and let older ones run off
  // per ticker: hold the value info above or below on the chart, and the points of space past it
  hold: Object.fromEntries(TICKERS.map(t => [t, { top: { on: false, pts: STEP[t] }, bottom: { on: false, pts: STEP[t] } }])), show: { TWAP: true, Bands: true, VWAP: true, EMA34: true, "Value area": true, "Collapse TPO": false, "Brad prints": true, Gaps: true, Singles: true, "High/low": false, "Prev open": false, "Prev close": false, "Prev POC": false, Trades: true },
  auto: true, size: { ES: 1, NQ: 1 }, note: "", edit: "", account: "" };
// the studies and their colours, as drawn; tapping one makes it stand out
const LEGEND = ["TWAP", "Bands", "VWAP", "EMA34", "Value area"];
state.panels = { "News": true, "Trend index": true, "Focus trades": true }; // under the chart, large screens only
state.popup = "";
// what the person chose to see is kept on this device
// inside the grid each cell is its own chart and remembers its own ticker and time frame
const cell = /^#cell=(p\.[A-Z]{2,5}|(?:\d\.)?[0-5])$/.exec(location.hash)?.[1];
const KEPT = cell === undefined ? "atms-view" : `atms-cell-${cell}`, keep = () => localStorage.setItem(KEPT, JSON.stringify({ show: state.show, panels: state.panels, hold: state.hold, clip: state.clip,
  ...(cell === undefined ? {} : { ticker: state.ticker, interval: state.interval, depth: state.depth, folded: state.folded, noms: state.noms }) }));
if (cell !== undefined) { state.tab = "chart"; state.ticker = cell.startsWith("p.") ? cell.slice(2) : ["NQ", "ES", "RTY", "YM", "AMD", "NVDA"][cell.slice(-1)]; state.folded = true; }
try { const v = JSON.parse(localStorage.getItem(KEPT));
  if (cell !== undefined && v) { if (TICKERS.includes(v.ticker)) state.ticker = v.ticker; if ([1, 5, 10].includes(v.interval)) state.interval = v.interval; if (v.depth > 0 && v.depth <= SESSION) state.depth = v.depth; state.folded = v.folded !== false; state.noms = !!v.noms; }
  if (typeof v?.clip?.on === "boolean" && v.clip.px >= 2 && v.clip.px <= 20) state.clip = { on: v.clip.on, px: +v.clip.px }; for (const k of ["show", "panels"]) for (const n in state[k]) if (typeof v?.[k]?.[n] === "boolean") state[k][n] = v[k][n];
  for (const n in state.hold) for (const side of ["top", "bottom"]) { const h = v?.hold?.[n]?.[side]; if (typeof h?.on === "boolean" && h.pts >= 0) state.hold[n][side] = { on: h.on, pts: +h.pts }; } } catch {}
const panel = name => `<section class="panel"><h2>${name}</h2>${PANELS[name](data, data[state.ticker].counts)}</section>`;
const toggles = (kind, group) => `<div class="studies">${seg(kind, Object.keys(group).map(k => [k, k]), k => group[k])}</div>`;
// Named layouts for one chart: ticker, time frame and everything chosen about it, kept on this device.
const SAVED = "atms-saved", saved = () => { try { return JSON.parse(localStorage.getItem(SAVED)) || {}; } catch { return {}; } };
const PARTS = ["ticker", "interval", "depth", "show", "panels", "hold", "clip"];
const safe = t => t.replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
const layoutList = () => `<h2>Layouts</h2><div class="layouts">${Object.keys(saved()).map(k => `<span class="pair"><button class="btn flat" data-lopen="${safe(k)}">${safe(k)}</button><button class="btn flat" data-ldrop="${safe(k)}" aria-label="Delete ${safe(k)}">\u00d7</button></span>`).join("")}<input id="lname" maxlength="20" placeholder="Name this layout" aria-label="Layout name"><button class="btn flat" data-lsave="1">Save</button></div>`;
function popup() {
  if (!state.popup) return "";
  const inside = state.popup === "day"
    ? `<h2>Day information · ${state.ticker}</h2>${dayRows(data[state.ticker]).map(([k, v]) => `<div class="row"><span class="mute">${k}</span><b>${v}</b></div>`).join("")}`
    : `${cell === undefined ? layoutList() : ""}<h2>On the chart</h2>${toggles("show", state.show)}<h2>Under the chart (large screens)</h2>${toggles("panel", state.panels)}`;
  return `<div class="veil"><div class="pop card" role="dialog">${inside}<div class="actions"><button data-close="1">Close</button></div></div></div>`;
}
const wide = matchMedia("(min-width: 1000px)");
const SECTIONS = { home: "Home", chart: "Chart", market: "Market", trades: "Trades", controls: "Controls", accounts: "Accounts" };

const f = (n, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = n => (n >= 0 ? "+" : "") + f(n);
const tone = n => n < 0 ? "red" : "green";
const head = title => `<header><img src="icon-192.png" alt=""><b>${title}</b><em>Sample data</em></header>`;
const tabs = () => `<div class="tabs">${TICKERS.map(t => `<button data-ticker="${t}" class="${t === state.ticker ? "on" : ""}">${t}</button>`).join("")}</div>`;
const seg = (kind, items, on) => `<div class="seg">${items.map(([v, label]) => `<button data-${kind}="${v}" class="${on(v) ? "on" : ""}">${label}</button>`).join("")}</div>`;
const last = d => d.bars[d.bars.length - 1];
const holds = () => `<div class="holds">${[["top", "Top"], ["bottom", "Bottom"]].map(([side, name]) => { const h = state.hold[state.ticker][side];
  return `<span class="group"><span>${name}</span>${seg("hold", [[side, "Hold"]], () => h.on)}<span class="step"><button data-margin="${side}:-1" aria-label="${name} margin down">\u25bc</button><output id="margin-${side}">${h.pts}</output><button data-margin="${side}:1" aria-label="${name} margin up">\u25b2</button></span></span>`; }).join("")}<span class="group"><span>Left</span>${seg("clip", [["on", "Clip"]], () => state.clip.on)}<span class="step"><button data-px="-1" aria-label="narrower candles">\u25bc</button><output id="px">${state.clip.px}</output><button data-px="1" aria-label="wider candles">\u25b2</button></span></span></div>`;
const change = d => last(d).c - d.bars[0].o;
const stat = (label, value, cls = "") => `<div><small>${label}</small><b class="${cls}">${value}</b></div>`;
// Highs and lows of the day up to a minute: the level, how many times a new one was made, and when.
const extremes = (s, upto) => {
  const hi = { v: s[0], n: 0, at: 0 }, lo = { v: s[0], n: 0, at: 0 };
  for (let i = 1; i <= upto; i++) { if (s[i] > hi.v) { hi.v = s[i]; hi.n++; hi.at = i; } if (s[i] < lo.v) { lo.v = s[i]; lo.n++; lo.at = i; } }
  return { hi, lo };
};
const level = (name, e) => `${name} ${f(e.v)} · count ${e.n} · ${clock(e.at)}`;
function scoreHead(minute) {
  const n = market.up.length, m = minute === undefined ? n - 1 : Math.min(n - 1, minute), title = `<h2>Marketscore `;
  if (m < 0) return `${title}<span class="key">No score kept for that day</span></h2>`;
  const u = market.up[m], d = market.down[m];
  return `${title}${minute === undefined ? "" : `<span class="key">${clock(m)}</span>`}<span class="key up">Upside ${f(u)}</span><span class="key down">Downside ${f(d)}</span><span class="key">Delta ${signed(u - d)}</span></h2>
    <div class="extremes">${[["Upside", market.up, "up"], ["Downside", market.down, "down"]].map(([name, s, cls]) => { const e = extremes(s, m); return `<div class="${cls}"><small>${name}</small><span>${level("High", e.hi)}</span><span>${level("Low", e.lo)}</span></div>`; }).join("")}</div>`;
}
const sides = () => `<div class="ms">${[["Upside", market.up, "up"], ["Downside", market.down, "down"]].map(([name, s, cls]) =>
  { const e = extremes(s, s.length - 1); return `<div class="${cls}"><small>${name}</small><b>${f(s[s.length - 1])}</b><i>${level("High", e.hi)}</i><i>${level("Low", e.lo)}</i></div>`; }).join("")}</div>`;
function scoreStats() {
  const x = crossovers(market.up, market.down), n = market.up.length, within = m => x.filter(i => i >= n - m).length;
  const types = candleTypes(aggregate(data[state.ticker].bars, state.interval)), count = t => types.filter(v => v === t).length;
  return `<div class="stats">${stat(state.ticker, f(last(data[state.ticker]).c))}${stat("X-overs", x.length)}${stat("5 / 15 / 30 min", `${within(5)} / ${within(15)} / ${within(30)}`)}${stat("Blue / magenta", `${count(3)} / ${count(-3)}`)}${stat("Delta", signed(market.up[n - 1] - market.down[n - 1]))}</div>`;
}
const scorePanel = () => `<section class="panel"><div id="ms-head">${scoreHead()}</div>`;

const made = (id, model, ticker, side, at, entry, risk) => { const way = side === "Long" ? 1 : -1;
  return { id, model, ticker, side, at, entry, stop: entry - way * risk, target: entry + way * risk * 1.5 }; };
const TRADES = [
  made("a", "NQ model A", "NQ", "Long", "09:41", data.NQ.trade.entry, data.NQ.trade.entry - data.NQ.trade.stop),
  made("b", "ES model A", "ES", "Short", "10:02", last(data.ES).c - 4, 13)];
const points = t => (last(data[t.ticker]).c - t.entry) * (t.side === "Long" ? 1 : -1);
const CLOSED = [["YM model B", "Short", "09:32", "09:58", "53129", "53093", "+36.00"], ["NQ model A", "Long", "09:31", "09:37", "29490", "29502", "+12.00"]];
const ACCOUNTS = [
  { id: "apex1", name: "Apex ····1111", state: "Connected", tone: "green", plan: "Legacy 50k", balance: "$52,310", today: "+$420", contracts: "ES 1 · NQ 1", models: "NQ model A, ES model A" },
  { id: "apex2", name: "Apex ····2222", state: "Waiting for approval", tone: "mute", plan: "Regular 50k", balance: "—", today: "—", contracts: "—", models: "None yet" },
  { id: "schwab", name: "Schwab ····3333", state: "Sign in at Schwab", tone: "mute", plan: "Stocks", balance: "—", today: "—", contracts: "—", models: "None yet" }];

const tradeCard = t => `<div class="card trade">
  <div class="row"><span><b>${t.model}</b> <span class="tag ${t.side === "Long" ? "green" : "red"}">${t.side}</span><br><small>opened ${t.at}</small></span><b class="pts ${tone(points(t))}" data-pts="${t.id}">${signed(points(t))}</b></div>
  <div class="now"><small>${t.ticker} now</small><b data-now="${t.ticker}">${f(last(data[t.ticker]).c)}</b></div>
  <div class="stats">${stat("Entry", f(t.entry))}${stat("Stop", f(t.stop), "red")}${stat("Target", f(t.target), "green")}</div>
  ${state.edit === t.id ? `<div class="edit"><label>Stop<input id="new-stop" inputmode="decimal" value="${t.stop}"></label><label>Target<input id="new-target" inputmode="decimal" value="${t.target}"></label></div>
    <div class="actions"><button data-do="apply" data-id="${t.id}" class="primary">Apply</button><button data-do="cancel">Cancel</button></div>`
  : `<div class="actions"><button data-do="breakeven" data-id="${t.id}">Stop to entry</button><button data-do="edit" data-id="${t.id}">Edit levels</button><button data-do="exit" data-id="${t.id}" class="danger">Close</button></div>`}</div>`;

const screens = {
  home() {
    return head("ATMS") + `${scorePanel()}${sides()}<canvas id="score"></canvas>${scoreStats()}</section>
      <div class="board">${TICKERS.map(t => { const d = data[t]; return `<button class="card" data-open="${t}"><span>${t}</span><b>${f(last(d).c)}</b><small class="${tone(change(d))}">${signed(change(d))}</small></button>`; }).join("")}</div>
      <div class="card stats">${stat("Today", "+$420", "green")}${stat("Open trades", 2)}${stat("Auto trading", state.auto ? "On" : "Off")}</div>`;
  },
  chart() {
    const d = data[state.ticker], move = change(d);
    return tabs() + `<header><b>${d.ticker}</b><span id="price">${f(last(d).c)}</span><span id="move" class="${tone(move)}">${signed(move)}</span><em>Sample data</em></header>
      <div class="bar">${seg("interval", [[1, "1m"], [5, "5m"], [10, "10m"]], v => +v === state.interval)}${seg("depth", [[30, "30m"], [60, "1h"], [120, "2h"], [240, "4h"], [390, "Day"]], v => +v === state.depth)}${seg("zoom", [[1, "Zoom out"], [-1, "Zoom in"]], () => false)}${seg("price", [["in", "Price +"], ["out", "Price \u2212"], ["fit", "Fit price"]], () => false)}${cell === undefined ? "" : `<div class="seg"><button id="fold">Controls</button><button id="ms">Marketscore</button></div>`}<div class="seg"><button id="pop">Pop out</button></div>${seg("popup", [["day", "Day info"], ["settings", "Settings"]], () => false)}</div>
      <section class="panel"><div class="counts">${["C#", "P#"].map((n, i) => `<span>${n}: <b>${totals(d.counts)[i]}</b></span>`).join("")}</div>${holds()}<small id="ohlc"></small><canvas id="candles"></canvas><div class="legend">${LEGEND.map(n => `<button data-focus="${n}" class="${state.focus === n ? "on" : ""}"><i></i>${n}</button>`).join("")}</div></section>
      ${scorePanel()}<canvas id="score"></canvas>${scoreStats()}</section>
      ${wide.matches ? `<div class="under">${Object.keys(state.panels).filter(n => state.panels[n]).map(panel).join("")}</div>` : ""}${popup()}`;
  },
  market() {
    return head("Market") + Object.keys(PANELS).map(panel).join("");
  },
  trades() {
    return head("Trades today") + `<h2>Open</h2><div class="cards">${TRADES.map(tradeCard).join("")}</div>
      <div class="note" role="status">${state.note || "These buttons are a preview. Nothing is sent."}</div>
      <h2>Closed</h2><div class="scroll card"><table><tr><th>Model</th><th>Side</th><th>Opened</th><th>Closed</th><th>Entry</th><th>Exit</th><th>Points</th></tr>${CLOSED.map(r =>
        `<tr><td>${r[0]}</td><td class="${r[1] === "Long" ? "green" : "red"}">${r[1]}</td>${r.slice(2, 6).map(v => `<td>${v}</td>`).join("")}<td class="${tone(parseFloat(r[6]))}">${r[6]}</td></tr>`).join("")}</table></div>`;
  },
  controls() {
    if (signedIn()) return liveControls();
    return head("Controls") + `<h2>My accounts</h2><div class="card list">
      <div class="row"><span>Auto trading</span><button class="toggle ${state.auto ? "on" : ""}" id="auto">${state.auto ? "ON" : "OFF"}</button></div>
      ${Object.entries(state.size).map(([t, n]) => `<div class="row"><span>${t} contracts</span><span class="step"><button data-size="${t}" data-by="-1">−</button><output>${n}</output><button data-size="${t}" data-by="1">+</button></span></div>`).join("")}</div>
      <div class="actions"><button id="close">Close my positions</button><button class="danger" id="stop">STOP ALL TRADING</button></div>
      <div class="note" role="status">${state.note || "These controls are a preview. Nothing is sent."}</div>`;
  },
  accounts() {
    const a = ACCOUNTS.find(x => x.id === state.account);
    if (a) return head(a.name) + `<button class="back" data-acct="">‹ All accounts</button>
      <div class="card stats">${stat("Balance", a.balance)}${stat("Today", a.today)}${stat("Plan", a.plan)}</div>
      <div class="card list"><div class="row"><span>Connection</span><span class="${a.tone}">${a.state}</span></div><div class="row"><span>Contracts</span><span>${a.contracts}</span></div><div class="row"><span>Models</span><span>${a.models}</span></div></div>
      <div class="actions"><button data-tab="controls">Controls</button><button data-tab="trades">Trades</button></div>`;
    return head("Accounts") + `<div class="card list">${ACCOUNTS.map(x => `<button class="row" data-acct="${x.id}"><span>${x.name}<br><small>${x.plan}</small></span><span class="${x.tone}">${x.state} ›</span></button>`).join("")}</div>
      <div class="card"><small>To add one: turn the account on at your computer, set it to Auto, pick Apex or Schwab, then the admin approves. Nothing trades before that.</small></div>
      <div class="card"><b>Connection</b><br><small>Sends a sealed test message to the server. No account data.</small><button class="btn flat" id="ping">Send test message</button><pre id="out"></pre></div>`;
  },
};

// Signed in: the switches are the server's, which records them. There is no broker behind it.
let server = null;
function liveControls() {
  const rows = Object.entries(server?.accounts || {});
  return `<header><img src="icon-192.png" alt=""><b>Controls</b><em>Test server</em></header>
    <div class="note">Saved on the server. No broker is connected, so nothing trades.</div>` +
    rows.map(([name, a]) => `<h2>${esc(name)}</h2><div class="card list"><div class="row"><span>Auto trading</span><button class="toggle ${a.auto ? "on" : ""}" id="auto" data-account="${esc(name)}">${a.auto ? "ON" : "OFF"}</button></div>` +
      ["ES", "NQ"].map(t => `<div class="row"><span>${t} contracts</span><span class="step"><button data-size="${t}" data-by="-1" data-account="${esc(name)}">−</button><output>${a.size[t]}</output><button data-size="${t}" data-by="1" data-account="${esc(name)}">+</button></span></div>`).join("") +
      `</div><div class="actions"><button id="close" data-account="${esc(name)}">Close positions</button></div>`).join("") +
    `<div class="actions"><button class="danger" id="stop">STOP ALL TRADING</button></div><div class="note" role="status">${esc(state.note || (rows.length ? "Ready." : "No accounts yet."))}</div>`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
async function act(action, account, value, done) {
  try { await command(action, account, value); state.note = done; } catch (err) { state.note = err.message; }
  try { server = await command("view"); } catch (err) { state.note = `${state.note} ${err.message}`; } // keep "stopped" on screen when locked
  render();
}
// How many candles fit the chosen time span (never fewer than 10, so a 10 minute view is still a chart).
const shape = () => ({ ...state, cross: state.cross || (state.sync == null ? null : { minute: state.sync }), hold: state.hold[state.ticker], count: Math.max(10, Math.ceil(state.depth / state.interval)) });
function draw() {
  const c = document.getElementById("candles"), s = document.getElementById("score"); if (!s) return;
  const head = document.getElementById("ms-head");
  // the score's own time under the finger; a crosshair from the candles uses that candle's minute
  const under = (from, to, inset) => Math.floor(from + state.cross.x / (s.clientWidth - AXIS - inset) * (to - from));
  if (!c) {
    const m = state.cross ? Math.max(0, Math.min(market.up.length - 1, under(0, market.up.length, 0))) : undefined;
    if (head) head.innerHTML = scoreHead(m);
    return drawScore(s, market, 0, market.up.length, 0, state.cross?.x);
  }
  const d = data[state.ticker], view = shape(), all = series(d, state.interval), shown = drawCandles(c, d, view), [, z] = windowOf(all.length, shown.count, state.pan), b = all[z - 1];
  state.step = shown.step; state.shown = shown.count;
  drawScore(s, market, shown.from, shown.to, shown.inset, shown.crossX);
  tell(state.cross ? shown.crossMinute ?? null : null);
  head.innerHTML = scoreHead(!state.cross ? (state.sync == null ? undefined : shown.crossMinute) : state.cross.y == null ? Math.max(shown.from, Math.min(shown.to - 1, under(shown.from, shown.to, shown.inset))) : shown.crossMinute);
  document.getElementById("ohlc").textContent = `${clock(b.from % SESSION)}  O ${f(b.o)} H ${f(b.h)} L ${f(b.l)} C ${f(b.c)}`;
  document.getElementById("price").textContent = f(last(d).c);
  const move = change(d), m = document.getElementById("move");
  m.textContent = signed(move); m.className = tone(move);
}
const bus = cell === undefined ? null : new BroadcastChannel("atms-cross");
let told = null;
function tell(minute) { if (bus && minute !== told) bus.postMessage(told = minute); }
if (bus) bus.onmessage = e => { state.sync = e.data; state.cross = null; told = null; draw(); };
function render() {
  root.innerHTML = screens[state.tab]();
  for (const b of nav.children) b.classList.toggle("on", b.dataset.tab === state.tab);
  document.body.classList.toggle("folded", !!state.folded); document.body.classList.toggle("noms", !!state.noms);
  draw(); drag();
}
// Drag sideways for earlier candles, up or down to move the prices, on the price numbers to stretch them.
// A tap puts up the crosshair (a mouse only has to hover); drag it with a finger, tap again to put it away.
function drag() {
  const c = document.getElementById("candles"), s = document.getElementById("score");
  if (c) touchable(c, false);
  if (s) touchable(s, true);
}
// On the score a finger only scrubs: there is no price to move and the time span follows the candles.
function touchable(c, score) {
  let from = null;
  const spot = e => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: score ? null : e.clientY - r.top }; };
  const onScale = x => !score && x - c.getBoundingClientRect().left > c.clientWidth - AXIS, own = () => state.zoomY !== 1 || state.offY !== 0;
  // a finger still scrolls the page, except on the price numbers, on the crosshair or once the person has set their own scale
  c.addEventListener("touchstart", e => { if (!score && (own() || state.cross || onScale(e.touches[0].clientX))) e.preventDefault(); }, { passive: false });
  c.onpointerdown = e => { from = { x: e.clientX, y: e.clientY, pan: state.pan, zoomY: state.zoomY, offY: state.offY, scale: onScale(e.clientX), lift: own(), moved: false, touch: e.pointerType !== "mouse", had: !!state.cross }; c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => {
    if (e.pointerType === "mouse") state.cross = onScale(e.clientX) ? null : spot(e);
    if (!from) return e.pointerType === "mouse" && draw();
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from.moved ||= Math.abs(dx) > 6 || Math.abs(dy) > 6;
    if (!from.moved) return;
    if (from.scale) state.zoomY = stretch(from.zoomY * Math.exp(dy / 150));
    else if (from.touch && (score || from.had)) state.cross = spot(e);
    else if (!score) {
      const max = series(data[state.ticker], state.interval).length - state.shown;
      state.pan = Math.max(0, Math.min(max, from.pan + Math.round(dx / state.step)));
      // a small wobble while dragging sideways leaves the fit alone
      if (from.lift ||= Math.abs(dy) > 12) state.offY = from.offY + dy / (c.clientHeight - FOOT) * state.zoomY;
    }
    draw();
  };
  c.onpointerup = e => { if (from?.touch && !from.moved && !from.scale) { state.cross = from.had ? null : spot(e); draw(); } from = null; };
  c.onpointercancel = () => from = null;
  c.onpointerleave = e => { if (e.pointerType === "mouse" && state.cross) { state.cross = null; draw(); } };
  c.ondblclick = e => { if (onScale(e.clientX)) { fitPrice(); draw(); } };
}
function enter() {
  nav.hidden = false;
  nav.innerHTML = Object.entries(SECTIONS).map(([k, v]) => `<button data-tab="${k}">${v}</button>`).join("") +
    (window === top ? `<a href="grid.html">Grid</a><a href="./">Views</a>` : ""); // back to the opening screen; a view frame has its own menu
  render();
}

// Trade buttons change this screen only: the server has no broker and no stop or target command yet.
function trade(what, id) {
  const t = TRADES.find(x => x.id === id), NOTHING = " Nothing was sent: this is sample data.";
  if (what === "edit") state.edit = id;
  else if (what === "cancel") state.edit = "";
  else if (what === "apply") {
    const stop = +document.getElementById("new-stop").value, target = +document.getElementById("new-target").value;
    if (!(stop > 0 && target > 0)) state.note = "Enter a number for both.";
    else { t.stop = stop; t.target = target; state.edit = ""; state.note = `${t.model}: stop ${f(stop)}, target ${f(target)}.` + NOTHING; }
  }
  else if (what === "breakeven") { t.stop = t.entry; state.note = `${t.model}: stop moved to entry.` + NOTHING; }
  else state.note = `${t.model}: close.` + NOTHING;
  render();
}

const SPANS = [30, 60, 120, 240, SESSION]; // never more than one day of candles
function span(depth) { state.depth = depth; state.pan = 0; state.clip.on = false; keep(); } // asked for a span: show all of it
const stretch = z => Math.max(.05, Math.min(8, z)), fitPrice = () => { state.zoomY = 1; state.offY = 0; };
document.addEventListener("click", async e => {
  if (e.target.classList.contains("veil")) { state.popup = ""; return render(); } // a tap outside puts it away
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset, NOTHING = " Nothing was sent: this is sample data.";
  if (d.close) { state.popup = ""; return render(); }
  if (b.id === "demo") return enter();
  if (b.id === "enrol") {
    msg("Setting up...");
    try { msg(`Now ask the admin to approve fingerprint ${await enrol(document.getElementById("invite").value.trim())}`); } catch (err) { msg(err.message); }
    return;
  }
  if (b.id === "signin") {
    msg("Signing in...");
    try { const who = await signIn(); server = await command("view"); state.note = ""; msg(`Signed in as ${who.name}. Controls talk to the test server; the other screens show sample data.`); } catch (err) { msg(/locked/.test(err.message) ? `${err.message}. To stop trading: Open the app, then Controls.` : err.message); }
    return;
  }
  if (b.id === "ping") {
    const out = document.getElementById("out"); out.textContent = "Sending...";
    try { const r = await send("hello from my phone");
      out.textContent = `What shsite carried:\n${r.carried}...\n\nWhat only your phone can read:\n${JSON.stringify(r.reply, null, 1)}`;
    } catch (err) { out.textContent = "Failed: " + err.message; }
    return;
  }
  if (signedIn() && state.tab === "controls" && !d.tab) {
    const a = d.account, on = b.classList.contains("on");
    if (b.id === "auto") return act(on ? "auto_off" : "auto_on", a, null, `${a}: auto trading turned ${on ? "off" : "on"}.`);
    if (d.size) return act(+d.by > 0 ? "size_up" : "size_down", a, { symbol: d.size, by: 1 }, `${a}: ${d.size} set to ${server.accounts[a].size[d.size] + +d.by}.`);
    if (b.id === "close") return act("close", a, null, `${a}: close recorded.`);
    if (b.id === "stop") return act("stop", "*", null, "All trading is stopped.");
  }
  if (d.do) return trade(d.do, d.id);
  if (d.acct !== undefined) state.account = d.acct;
  else if (d.interval) { state.interval = +d.interval; state.pan = 0; }
  else if (d.open) { fitPrice(); state.ticker = d.open; state.pan = 0; state.tab = "chart"; }
  else if (d.tab) { state.popup = ""; state.tab = d.tab; state.note = ""; state.edit = ""; state.account = ""; }
  else if (d.ticker) { fitPrice(); state.ticker = d.ticker; state.pan = 0; }
  else if (d.hold) { const h = state.hold[state.ticker][d.hold]; h.on = !h.on; fitPrice(); keep(); }
  else if (d.margin) { const [side, by] = d.margin.split(":"), h = state.hold[state.ticker][side]; h.pts = Math.max(0, h.pts + by * STEP[state.ticker]); fitPrice(); keep(); }
  else if (d.clip) { state.clip.on = !state.clip.on; state.pan = 0; keep(); }
  else if (d.px) { state.clip = { on: true, px: Math.max(2, Math.min(20, state.clip.px + +d.px)) }; keep(); }
  else if (d.price === "fit") fitPrice();
  else if (d.price) state.zoomY = stretch(state.zoomY * (d.price === "in" ? 1 / 1.4 : 1.4));
  else if (d.depth) span(+d.depth);
  else if (d.zoom) { const i = SPANS.filter(v => v < state.depth).length + +d.zoom; span(SPANS[Math.max(0, Math.min(SPANS.length - 1, i))]); }
  else if (d.show) { state.show[d.show] = !state.show[d.show]; keep(); }
  else if (d.panel) { state.panels[d.panel] = !state.panels[d.panel]; keep(); }
  else if (d.popup) state.popup = d.popup;
  else if (d.lsave) { const k = document.getElementById("lname").value.trim(); if (!k) return; localStorage.setItem(SAVED, JSON.stringify({ ...saved(), [k]: Object.fromEntries(PARTS.map(p => [p, state[p]])) })); }
  else if (d.ldrop !== undefined) { const all = saved(); delete all[d.ldrop]; localStorage.setItem(SAVED, JSON.stringify(all)); }
  else if (d.lopen !== undefined) { const v = saved()[d.lopen]; if (!v) return; for (const p of PARTS) if (v[p] !== undefined) state[p] = structuredClone(v[p]); state.pan = 0; state.popup = ""; fitPrice(); keep(); }
  else if (d.focus) state.focus = state.focus === d.focus ? "" : d.focus;
  else if (d.size) { state.size[d.size] = Math.max(0, Math.min(10, state.size[d.size] + +d.by)); state.note = `${d.size} set to ${state.size[d.size]} on this screen only.` + NOTHING; }
  else if (b.id === "auto") { state.auto = !state.auto; state.note = `Auto trading ${state.auto ? "on" : "off"} on this screen only.` + NOTHING; }
  else if (b.id === "close") state.note = "Close." + NOTHING;
  else if (b.id === "stop") state.note = "Stop all trading." + NOTHING;
  else if (b.id === "fold") state.folded = !state.folded;
  else if (b.id === "ms") state.noms = !state.noms;
  else if (b.id === "pop") { // its own window, starting as this chart looks now
    localStorage.setItem(`atms-cell-p.${state.ticker}`, JSON.stringify({ show: state.show, panels: state.panels, hold: state.hold, clip: state.clip, ticker: state.ticker, interval: state.interval, depth: state.depth, folded: true, noms: state.noms }));
    return window.open(`index.html#cell=p.${state.ticker}`, `atms-${state.ticker}`, "popup,width=900,height=700");
  }
  else return;
  if (cell !== undefined) keep();
  state.cross = null;
  render();
});
// trade cards update in place, so a stop being typed is not wiped
function prices() {
  for (const t of TRADES) {
    tick(data[t.ticker]);
    const now = document.querySelector(`[data-now="${t.ticker}"]`), p = document.querySelector(`[data-pts="${t.id}"]`);
    now.textContent = f(last(data[t.ticker]).c); p.textContent = signed(points(t)); p.className = `pts ${tone(points(t))}`;
  }
}
setInterval(() => { if (document.hidden) return; if (state.tab === "chart") { tick(data[state.ticker]); draw(); } else if (state.tab === "trades") prices(); }, 1000);
addEventListener("resize", draw);
addEventListener("keydown", e => { if (e.key === "Escape" && state.popup) { state.popup = ""; render(); } });
wide.addEventListener("change", () => { if (!nav.hidden) render(); });
root.innerHTML = `<div class="signin"><img src="icon-192.png" alt=""><button class="btn" id="signin">Sign in with Face ID</button>
  <details><summary>I have an invite</summary><input id="invite" autocomplete="off" autocapitalize="off" placeholder="Invite code"><button class="btn flat" id="enrol">Set up this phone</button></details>
  <p id="msg" class="mute" role="status"></p><button class="btn flat" id="demo">Open the app</button>
  <p class="views">${VIEWS.map(([id, name]) => `<a class="btn flat" href="view.html#${id}">${name}</a>`).join("")}<a class="btn flat" href="grid.html">Chart grid</a></p></div>`;
const msg = t => document.getElementById("msg").textContent = t;
setTimeout(() => { const s = document.getElementById("splash"); if (!s) return; s.className = "gone"; setTimeout(() => s.remove(), 600); }, 1000);
if (cell !== undefined) document.body.classList.add("cell");
if (location.hash === "#open" || cell !== undefined) { document.getElementById("splash").remove(); enter(); } // inside a view frame
if (navigator.serviceWorker) navigator.serviceWorker.register("sw.js").catch(() => {});
