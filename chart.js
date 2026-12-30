// Charts: plain canvas, no library. The arithmetic is exported for the tests.
const typical = b => (b.h + b.l + b.c) / 3;
export const twap = bars => { let s = 0; return bars.map((b, i) => (s += typical(b)) / (i + 1)); };
export const vwap = bars => { let pv = 0, v = 0; return bars.map(b => (pv += typical(b) * b.v) / (v += b.v)); };
export const ema = (bars, n) => { let e; return bars.map(b => e = e === undefined ? typical(b) : e + (typical(b) - e) * 2 / (n + 1)); };
// The server chart's TWAP bands: the running mean of typical price, plus and minus one standard deviation.
export const bands = bars => {
  let s = 0, q = 0;
  const up = [], down = [];
  bars.forEach((b, i) => {
    const p = typical(b), mean = (s += p) / (i + 1), sd = Math.sqrt(Math.max(0, (q += p * p) / (i + 1) - mean * mean));
    up.push(mean + sd); down.push(mean - sd);
  });
  return [up, down];
};
// Volume at price: the busiest price, the prices around it holding 70% of the volume, and the extremes.
export const profile = bars => {
  const high = Math.max(...bars.map(b => b.h)), low = Math.min(...bars.map(b => b.l)), step = (high - low) / 50 || 1, bins = [];
  for (const b of bars) {
    const i = Math.floor((typical(b) - low) / step), x = bins[i] || (bins[i] = { v: 0, pv: 0 });
    x.v += b.v; x.pv += typical(b) * b.v;
  }
  const used = bins.filter(Boolean), total = used.reduce((s, x) => s + x.v, 0), price = x => x.pv / x.v;
  let a = used.reduce((best, x, i) => x.v > used[best].v ? i : best, 0), z = a, sum = used[a].v;
  const poc = price(used[a]);
  while (sum < total * .7) sum += (used[z + 1]?.v ?? -1) >= (used[a - 1]?.v ?? -1) ? used[++z].v : used[--a].v;
  return { poc, val: price(used[a]), vah: price(used[z]), high, low };
};
// Past days and today as one run of candles. Every past day is a whole session, and no candle straddles two.
export const SESSION = 390;
export const sessions = data => [...(data.days || []), data.bars];
export const series = (data, n) => sessions(data).flatMap((s, d) => aggregate(s, n).map(c => ({ ...c, from: c.from + d * SESSION, to: c.to + d * SESSION })));
const extent = bars => [Math.min(...bars.map(b => b.l)), Math.max(...bars.map(b => b.h))];
// What is left of a zone after price has traded from lo to hi.
const untraded = (zones, lo, hi) => zones.flatMap(z => [{ ...z, hi: Math.min(z.hi, lo) }, { ...z, lo: Math.max(z.lo, hi) }]
  .filter((p, i) => p.hi > p.lo && !(i && z.lo >= hi && z.hi <= lo)));
// The server's gap rule (get_singles.php): the open is outside the day before; later trading fills it.
export const gapZones = days => days.flatMap((s, d) => {
  if (!d) return [];
  const [lo, hi] = extent(days[d - 1]), o = s[0].o;
  let zones = o > hi ? [{ day: d, lo: hi, hi: o }] : o < lo ? [{ day: d, lo: o, hi: lo }] : [];
  for (const later of days.slice(d)) zones = untraded(zones, ...extent(later));
  return zones;
});
// Single prints: prices only one half hour traded, not at the day's high or low; later days fill them.
export const singleZones = days => days.flatMap((s, d) => {
  const periods = aggregate(s, 30), [low, high] = extent(s), edges = [...new Set(periods.flatMap(p => [p.l, p.h]))].sort((a, b) => a - b);
  let zones = [];
  for (let i = 1; i < edges.length; i++) {
    const lo = edges[i - 1], hi = edges[i], mid = (lo + hi) / 2;
    if (periods.filter(p => p.l <= mid && p.h >= mid).length !== 1) continue;
    const before = zones[zones.length - 1];
    if (before && before.hi === lo) before.hi = hi; else zones.push({ day: d, lo, hi });
  }
  zones = zones.filter(z => z.lo > low && z.hi < high && z.hi - z.lo >= (high - low) / 100);
  for (const later of days.slice(d + 1)) zones = untraded(zones, ...extent(later));
  return zones;
});
export const range = (bars, lines = []) => {
  const all = [...bars.flatMap(b => [b.h, b.l]), ...lines.flat()];
  return [Math.min(...all), Math.max(...all)];
};
// Which bars to show: `depth` of them, `pan` back from the newest.
export const windowOf = (count, depth, pan) => {
  const back = Math.max(0, Math.min(pan, count - depth));
  return [Math.max(0, count - back - depth), count - back];
};
export const aggregate = (bars, n) => Array.from({ length: Math.ceil(bars.length / n) }, (_, i) => {
  const g = bars.slice(i * n, i * n + n);
  return { o: g[0].o, h: Math.max(...g.map(b => b.h)), l: Math.min(...g.map(b => b.l)), c: g[g.length - 1].c,
    v: g.reduce((s, b) => s + b.v, 0), from: i * n, to: i * n + g.length };
});
// The live chart's rule (chart.php, color_candle_check): 4 all of O H L C higher than the candle before,
// -4 all lower, 3 the first "higher" after red with a grey between, -3 the reverse, else 0.
export const CANDLE = { 0: "#e3e3e3", 4: "#0fdd58", "-4": "#f52714", 3: "#53adfc", "-3": "#e460d2" };
export const candleTypes = bars => {
  let last = 0;
  const types = [];
  bars.forEach((b, i) => {
    const p = bars[i - 1], all = f => p && ["o", "h", "l", "c"].every(k => f(b[k], p[k]));
    let t = all((x, y) => x > y) ? 4 : all((x, y) => x < y) ? -4 : 0;
    if (t === 4 && last < 0 && types[i - 1] === 0) t = 3;
    else if (t === -4 && last > 0 && types[i - 1] === 0) t = -3;
    if (t) last = t;
    types.push(t);
  });
  return types;
};
// The minutes at which the other side took the lead.
export const crossovers = (up, down) => up.flatMap((v, i) => i && (v > down[i]) !== (up[i - 1] > down[i - 1]) ? [i] : []);
export const clock = m => `${String(Math.floor((570 + m) / 60)).padStart(2, "0")}:${String((570 + m) % 60).padStart(2, "0")}`;

export const AXIS = 58, FOOT = 18, LINE_GAP = 20, LETTER = 5, TPO = 14; // z for the premarket, then 13 half hours
// The smallest round price step that keeps lines at least `gap` pixels apart.
export const priceStep = (span, height, gap = LINE_GAP) => {
  const raw = span * gap / height, mag = 10 ** Math.floor(Math.log10(raw));
  return mag * [1, 2, 2.5, 5, 10].find(s => s * mag >= raw * .999);
};
// Who traded at a price: [half hour, column]. Each half hour has its own column unless collapsed.
export const tpo = (periods, price, collapsed) => periods.flatMap((p, i) => p.l <= price && p.h >= price ? [i] : [])
  .map((i, k) => [i, collapsed ? k : i]);
// The server chart's letters: z is the premarket, then one for each half hour.
export const letter = i => ["zABCDEFGHIJKLM"[i], ["#ffffff", "#ff3b30", "#2244ff", "#00ffff"][i] || "#ffffff"];
export const totals = counts => counts.reduce(([c, p], [a, b]) => [c + a, p + b], [0, 0]);
// Arrows as the server chart places them: an entry points the way of the trade, its exit the other way.
export const fillMarks = fills => fills.flatMap(t => [{ minute: t.in, up: t.side === "long" }, ...(t.out === undefined ? [] : [{ minute: t.out, up: t.side !== "long" }])]);
// Today's column: about a tenth of the chart as on the server's, wider only when its letters need it.
export const todayWidth = (width, longest) => Math.max(Math.round(width * .11), longest * LETTER + 6);
// One day's value area as the server's chart draws it: high to low, the green box, POC red, open cyan, close yellow.
function valueBox(g, v, mid, width, y, open, close, focus) {
  const half = width / 2;
  g.fillStyle = "#2b3bb5"; g.fillRect(mid - 1, y(v.high), 2, y(v.low) - y(v.high));
  g.fillStyle = focus ? "rgba(240,220,60,.6)" : "rgba(68,150,76,.55)"; g.fillRect(mid - half, y(v.vah), width, Math.max(2, y(v.val) - y(v.vah)));
  for (const [price, color] of [[v.poc, "#ff3b30"], [open, "#00ffff"], [close, "#ffff55"]])
    if (price !== undefined) { g.fillStyle = color; g.fillRect(mid - half, y(price) - 1, width, 2); }
}
// The dates of the weekdays before today, oldest first. Holidays are not known to the sample.
const datesBack = n => {
  const out = [], d = new Date();
  while (out.length < n) { d.setDate(d.getDate() - 1); if (d.getDay() % 6 && !(d.getMonth() === 11 && d.getDate() === 25) && !(d.getMonth() === 0 && d.getDate() === 1)) out.unshift(`${d.getMonth() + 1}/${d.getDate()}`); }
  return out;
};
function surface(canvas) {
  const r = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
  const g = canvas.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  g.font = "11px -apple-system, sans-serif"; g.textBaseline = "middle"; return { g, w, h };
}
function path(g, values, x, y) { g.beginPath(); values.forEach((v, i) => i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))); }
// Time along the bottom, on the half hour (or finer when zoomed in).
function times(g, from, to, x, w, h, labels = true) {
  const gap = [1, 2, 5, 10, 15, 30, 60, 120].find(s => (w - AXIS) * s / (to - from) >= 48) || 120;
  g.textAlign = "center";
  for (let m = Math.ceil(from / gap) * gap; m < to; m += gap) {
    const at = x(m); g.fillStyle = "#1d2433"; g.fillRect(at, 0, 1, h - FOOT);
    if (labels && at > 16 && at < w - AXIS - 8) { g.fillStyle = "#8a93a6"; g.fillText(clock(((m % SESSION) + SESSION) % SESSION), at, h - FOOT / 2); }
  }
  g.textAlign = "left";
}
export function drawCandles(canvas, data, view) {
  const { g, w, h } = surface(canvas), days = sessions(data), all = series(data, view.interval);
  const boxes = view.show["Value area"];
  const column = boxes ? todayWidth(w - AXIS, TPO) : 0, plot = w - AXIS - column;
  const count = view.clip?.on ? Math.min(view.count, Math.max(10, Math.floor(plot / view.clip.px))) : view.count;
  const [a, z] = windowOf(all.length, count, view.pan), bars = all.slice(a, z), cut = s => s.slice(a, z);
  const types = cut(candleTypes(all)), at = study => { const s = days.flatMap(study); return all.map(b => s[b.to - 1]); }, extra = [];
  // line colours are the server chart's
  if (view.show.TWAP) extra.push([cut(at(twap)), "#d500f9", "TWAP"]);
  if (view.show.Bands) [0, 1].forEach(i => extra.push([cut(at(s => bands(s)[i])), "#e1bee7", i ? "Lower band" : "Upper band"]));
  if (view.show.VWAP) extra.push([cut(at(vwap)), "#29b6f6", "VWAP"]);
  if (view.show.EMA34) extra.push([cut(ema(all, 34)), "#ffa726", "EMA34"]);
  const day = profile(data.bars), marks = [];
  // value area: three days behind the candles and today's, still being built, in its own column on the right
  // one layout at every zoom, as the server chart has it: the candles run over the dated boxes
  const periods = [...aggregate(data.pre, 30), ...aggregate(data.bars, 30)], collapsed = view.show["Collapse TPO"];
  const past = boxes ? days.slice(-4, -1).map(s => ({ ...profile(s), open: s[0].o, close: s[s.length - 1].c })) : [];
  const t = view.show.Trades ? data.trade : null;
  const levels = t ? [[t.target, "#2fd47a", "Target"], [t.entry, "#e9eef7", "Entry"], [t.stop, "#ff5a4f", "Stop"]] : [];
  if (view.show["High/low"]) marks.push([day.high, "#ffd36b", "High"], [day.low, "#ffd36b", "Low"]);
  if (view.show["Prev open"]) marks.push([data.prev.open, "#53adfc", "Prev open"]);
  if (view.show["Prev close"]) marks.push([data.prev.close, "#00e5ff", "Prev close"]);
  if (view.show["Prev POC"]) marks.push([data.prev.poc, "#ff8a65", "Prev POC"]);
  // the price scale fits the candles, never the old days' boxes; trade levels count only when inside or near it
  let [lo, hi] = range(bars);
  const room = (hi - lo) * .35;
  [lo, hi] = range(bars, [...extra.map(e => e[0].filter(v => v > lo - room && v < hi + room)), [...levels, ...marks].map(l => l[0]).filter(v => v > lo - room && v < hi + room)]);
  const held = [...past.flatMap(c => [c.vah, c.val, c.open, c.close]), ...(boxes ? [day.vah, day.val] : [])], hold = view.hold;
  if (hold?.top.on) hi = Math.max(hi, ...held);
  if (hold?.bottom.on) lo = Math.min(lo, ...held);
  hi += hold ? hold.top.pts : 0; lo -= hold ? hold.bottom.pts : 0;
  if (hi <= lo) { hi += 1; lo -= 1; }
  // the person's own scale: zoomY stretches the fitted span, offY moves it (in fitted spans), so it still follows price
  const fit = hi - lo, mid = (lo + hi) / 2 + (view.offY || 0) * fit, half = fit * (view.zoomY || 1) / 2;
  lo = mid - half; hi = mid + half;
  const step = plot / bars.length, y = v => (h - FOOT) - (v - lo) / (hi - lo) * (h - FOOT);
  const x = i => i * step + step / 2, first = bars[0].from, end = bars[bars.length - 1].to;
  const xm = m => (m - first) / view.interval * step;
  times(g, first, end, xm, plot + AXIS, h, !boxes);
  const tick = priceStep(hi - lo, h - FOOT);
  for (let v = Math.ceil(lo / tick) * tick; v < hi; v += tick) { g.fillStyle = "#1d2433"; g.fillRect(0, y(v), w - AXIS, 1); g.fillStyle = "#8a93a6"; if (y(v) > 6) g.fillText(v.toFixed(2), w - AXIS + 6, y(v)); }
  // gaps and single prints still open, from the day they were made to now
  for (const [on, find, color] of [[view.show.Gaps, gapZones, "rgba(240,233,135,.22)"], [view.show.Singles, singleZones, "rgba(0,119,255,.24)"]]) {
    if (!on) continue;
    g.fillStyle = color;
    for (const z of find(days)) {
      const from = Math.max(0, xm(z.day * SESSION)), top = Math.max(0, y(z.hi)), bottom = Math.min(h - FOOT, y(z.lo));
      if (from < w - AXIS && bottom > top) g.fillRect(from, top, w - AXIS - from, Math.max(1, bottom - top));
    }
  }
  if (view.show["Brad prints"]) for (const z of data.prints) {
    const from = Math.max(0, xm(z.day * SESSION)), top = Math.max(0, y(z.hi)), bottom = Math.min(h - FOOT, y(z.lo));
    if (from < w - AXIS && bottom > top) { g.fillStyle = "rgba(153,17,68,.4)"; g.fillRect(from, top, w - AXIS - from, Math.max(2, bottom - top)); }
  }
  g.save(); g.beginPath(); g.rect(0, 0, w - AXIS, h - FOOT); g.clip();
  past.forEach((v, i) => {
    const slot = plot / past.length;
    valueBox(g, v, slot * i + slot / 2, slot * .74, y, v.open, v.close, view.focus === "Value area");
  });
  if (boxes) {
    valueBox(g, day, plot + column / 2, column * .9, y, undefined, undefined, view.focus === "Value area");
    // today's letters, one for each half hour that traded at that price
    const price = at => lo + (h - FOOT - at) / (h - FOOT) * (hi - lo);
    // each half hour has its own place in the box, as on the server's chart
    const pitch = column * .9 / TPO;
    g.font = `bold ${Math.min(10, Math.max(7, Math.round(pitch)))}px -apple-system, sans-serif`; g.textAlign = "center";
    for (let at = Math.max(4, y(Math.max(...periods.map(p => p.h))) + 4); at <= Math.min(h - FOOT, y(Math.min(...periods.map(p => p.l)))); at += 7) {
      for (const [i, k] of tpo(periods, price(at), collapsed)) { const [name, color] = letter(i); g.fillStyle = color; g.fillText(name, plot + column * .05 + pitch * (k + .5), at); }
    }
    g.restore(); g.save(); // the dates sit below the plot
    g.font = "11px -apple-system, sans-serif"; g.textAlign = "center"; g.fillStyle = "#c3cad9";
    const slot = plot / 3, names = datesBack(past.length);
    past.forEach((v, i) => g.fillText(names[i], slot * i + slot / 2, h - FOOT / 2));
    g.fillText("Today", plot + column / 2, h - FOOT / 2); g.textAlign = "left";
  }
  g.restore();
  // entries and exits: the candle boxed in blue, with an arrow under it (up) or over it (down)
  const today = (days.length - 1) * SESSION, fills = view.show.Trades ? fillMarks(data.fills) : [];
  for (const m of fills) {
    const i = bars.findIndex(b => b.from <= today + m.minute && today + m.minute < b.to); if (i < 0) continue;
    const b = bars[i], wide = Math.max(7, Math.min(18, step)), tip = m.up ? y(b.l) + 4 : y(b.h) - 4, tail = m.up ? 9 : -9;
    g.fillStyle = "rgba(83,173,252,.5)"; g.fillRect(x(i) - wide / 2, y(b.h) - 2, wide, y(b.l) - y(b.h) + 4);
    g.fillStyle = m.up ? "#0fdd58" : "#f52714"; g.beginPath(); g.moveTo(x(i), tip); g.lineTo(x(i) - 5, tip + tail); g.lineTo(x(i) + 5, tip + tail); g.fill();
  }
  bars.forEach((b, i) => {
    g.fillStyle = CANDLE[types[i]];
    g.fillRect(x(i) - .5, y(b.h), 1, y(b.l) - y(b.h));
    const bw = Math.max(1, Math.min(14, step * .7)); g.fillRect(x(i) - bw / 2, y(Math.max(b.o, b.c)), bw, Math.max(1, Math.abs(y(b.o) - y(b.c))));
  });
  if (boxes) { // times read upright above the candles, as on the server
    const every = Math.max(1, Math.round(56 / step));
    for (let i = every - 1; i < bars.length; i += every) {
      g.save(); g.translate(x(i), Math.max(34, y(bars[i].h) - 4)); g.rotate(-Math.PI / 2); g.fillStyle = "#c3cad9";
      g.fillText(clock(bars[i].from % SESSION), 0, 0); g.restore();
    }
  }
  g.save(); g.beginPath(); g.rect(0, 0, plot, h - FOOT); g.clip();
  for (const [values, color, name] of extra) { // the day's averages start over each morning, so the line breaks there
    g.lineWidth = view.focus && name.includes(view.focus === "Bands" ? "band" : view.focus) ? 3.5 : 1.3;
    g.strokeStyle = color; g.beginPath();
    values.forEach((v, i) => i && (name === "EMA34" || Math.floor(bars[i].from / SESSION) === Math.floor(bars[i - 1].from / SESSION)) ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)));
    g.stroke();
  }
  g.lineWidth = 1;
  for (const [v, color, name] of levels) { g.setLineDash([5, 4]); g.strokeStyle = color; g.beginPath(); g.moveTo(0, y(v)); g.lineTo(w - AXIS, y(v)); g.stroke(); g.setLineDash([]); const label = `${name} ${v.toFixed(2)}`; g.fillStyle = "rgba(18,23,34,.55)"; g.fillRect(2, y(v) - 14, g.measureText(label).width + 6, 13); g.fillStyle = color; g.fillText(label, 5, y(v) - 7); }
  g.restore();
  // study levels are named on the right; one off the scale is named at the edge, with the way it lies
  // a running line that is off the scale is named at the edge too, or its button looks dead
  for (const [values, color, name] of extra) { const v = values[values.length - 1]; if (v > hi || v < lo) marks.push([v, color, name]); }
  marks.sort((p, q) => q[0] - p[0]);
  // names keep 14px apart: pushed down from the top, then back up from the bottom
  const tops = [];
  marks.forEach(([v], i) => tops[i] = Math.max(i ? tops[i - 1] + 14 : 0, y(v) - 14));
  for (let i = tops.length - 1, max = h - FOOT - 13; i >= 0; i--, max -= 14) tops[i] = Math.min(tops[i], max);
  g.textAlign = "right";
  for (const [i, [v, color, name]] of marks.entries()) {
    const at = y(v), off = v > hi ? "\u25b2 " : v < lo ? "\u25bc " : "";
    if (!off) { g.setLineDash([2, 3]); g.strokeStyle = color; g.beginPath(); g.moveTo(0, at); g.lineTo(w - AXIS, at); g.stroke(); g.setLineDash([]); }
    const text = `${off}${name} ${v.toFixed(2)}`;
    const top = tops[i];
    g.fillStyle = "rgba(18,23,34,.55)"; g.fillRect(w - AXIS - g.measureText(text).width - 8, top, g.measureText(text).width + 6, 13);
    g.fillStyle = color; g.fillText(text, w - AXIS - 5, top + 7);
  }
  g.textAlign = "left";
  const tag = bars[bars.length - 1].c; g.fillStyle = "#e9eef7"; const tagAt = Math.max(8, Math.min(h - FOOT - 8, y(tag))); g.fillRect(w - AXIS + 2, tagAt - 8, AXIS - 2, 16); g.fillStyle = "#0a0d14"; g.fillText(tag.toFixed(2), w - AXIS + 6, tagAt);
  // the crosshair: the candle under the finger, its numbers, and the price at that height
  let crossX, crossMinute;
  const sent = view.cross?.minute, due = (days.length - 1) * SESSION + sent;
  const under = !view.cross ? -1 : sent != null ? bars.findIndex(b => b.from <= due && due < b.to) : Math.max(0, Math.min(bars.length - 1, Math.floor(view.cross.x / step)));
  if (under >= 0) {
    const i = under, b = bars[i], cy = view.cross.y == null ? null : Math.max(0, Math.min(h - FOOT, view.cross.y));
    const day = Math.floor(b.from / SESSION), when = `${day < days.length - 1 ? datesBack(days.length - 1)[day] : "Today"} ${clock(b.from % SESSION)}`;
    crossX = x(i); crossMinute = b.to - 1 - (days.length - 1) * SESSION; // minute of today; before today is negative
    g.font = "11px -apple-system, sans-serif"; g.textAlign = "left"; g.textBaseline = "middle";
    g.setLineDash([3, 3]); g.strokeStyle = "#e9eef7"; g.beginPath(); g.moveTo(crossX, 0); g.lineTo(crossX, h - FOOT); if (cy !== null) { g.moveTo(0, cy); g.lineTo(w - AXIS, cy); } g.stroke(); g.setLineDash([]);
    const tag = (text, left, top, width) => { g.fillStyle = "#e9eef7"; g.fillRect(left, top, width, 16); g.fillStyle = "#0a0d14"; g.fillText(text, left + 4, top + 8); };
    if (cy !== null) tag((lo + (h - FOOT - cy) / (h - FOOT) * (hi - lo)).toFixed(2), w - AXIS + 2, Math.max(0, Math.min(h - FOOT - 16, cy - 8)), AXIS - 2);
    const wide = g.measureText(when).width + 8;
    tag(when, Math.max(0, Math.min(w - AXIS - wide, crossX - wide / 2)), h - FOOT + 1, wide);
    const rows = [[when, "#fff"], ...[["Open", b.o], ["High", b.h], ["Low", b.l], ["Close", b.c]].map(([n, v]) => [`${n} ${v.toFixed(2)}`, "#e9eef7"]),
      ...extra.map(([values, color, name]) => [`${name} ${values[i].toFixed(2)}`, color])];
    const width = Math.max(...rows.map(r => g.measureText(r[0]).width)) + 14, left = crossX > plot / 2 ? 4 : Math.max(4, w - AXIS - width - 4);
    g.fillStyle = "rgba(10,13,20,.92)"; g.fillRect(left, 4, width, rows.length * 15 + 8);
    rows.forEach(([text, color], n) => { g.fillStyle = color; g.fillText(text, left + 7, 16 + n * 15); });
  }
  return { step, count, crossX, crossMinute, inset: column, from: first - (days.length - 1) * SESSION, to: end - (days.length - 1) * SESSION }; // minutes of today
}
// Marketscore as the live page shows it: fixed -50 to 100, zero line, each side filled to zero.
export function drawScore(canvas, market, from = 0, to = market.up.length, inset = 0, mark) {
  const { g, w, h } = surface(canvas), y = v => (h - FOOT - 4) - (v + 50) / 150 * (h - FOOT - 8), x = m => (m - from) / Math.max(1, to - from) * (w - AXIS - inset);
  times(g, from, to, x, w, h);
  for (let v = -50; v <= 100; v += 25) { g.fillStyle = v === 0 ? "#59647c" : "#2a3246"; g.fillRect(0, y(v), w - AXIS, 1); if (v % 50 === 0) { g.fillStyle = "#8a93a6"; g.fillText(String(v), w - AXIS + 6, y(v)); } }
  for (const [line, color, fill] of [[market.down, "#d9482b", "rgba(217,72,43,.24)"], [market.up, "#4a73d9", "rgba(74,115,217,.26)"]]) {
    const start = Math.max(0, from), values = line.slice(start, Math.max(0, to)), at = i => x(start + i + .5);
    if (!values.length) continue;
    path(g, values, at, y); g.lineTo(at(values.length - 1), y(0)); g.lineTo(at(0), y(0)); g.closePath(); g.fillStyle = fill; g.fill();
    path(g, values, at, y); g.strokeStyle = color; g.lineWidth = 1.6; g.stroke();
  }
  if (mark !== undefined) { g.fillStyle = "#e9eef7"; g.fillRect(mark, 0, 1, h - FOOT); }
  const tags = [[market.up, "#4a73d9"], [market.down, "#d9482b"]].map(([line, color]) => ({ v: line[Math.max(0, Math.min(line.length, to) - 1)], color })).sort((p, q) => q.v - p.v);
  let below = 0;
  for (const t of tags) {
    const at = Math.max(below, y(t.v)); below = at + 14;
    g.fillStyle = t.color; g.fillRect(w - AXIS + 2, at - 7, AXIS - 2, 13); g.fillStyle = "#fff"; g.fillText(t.v.toFixed(2), w - AXIS + 6, at);
  }
}
