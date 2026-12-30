import { profile } from "./chart.js";
// SAMPLE DATA ONLY. Made-up, repeatable numbers until sign-in exists. Real data will replace sample().
export const TICKERS = ["ES", "NQ", "RTY", "YM", "AMD", "NVDA"];
const base = { ES: 7690, NQ: 28000, RTY: 3120, YM: 52900, AMD: 210, NVDA: 190 };
const random = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
// Marketscore is one reading for the whole market, not one per ticker.
export const market = (() => {
  const r = random(4242), up = [], down = [];
  let u = 20, d = 17;
  const keep = v => Math.max(-20, Math.min(62, v));
  for (let i = 0; i < 390; i++) {
    u = keep(u + (r() - .5) * 9 + ((i < 40 ? 38 : i < 60 ? 20 : 0) - u) * .08);
    d = keep(d + (r() - .5) * 9 + ((i < 40 ? 14 : 45) - d) * .06);
    up.push(u); down.push(d);
  }
  return { up, down };
})();
// Four whole days before today, each placed against the day after it: a few open with a gap.
function history(ticker, unit, open) {
  const days = [];
  for (let d = 3, next = open; d >= 0; d--) {
    const r = random(911 + d * 37 + TICKERS.indexOf(ticker) * 101), bars = [];
    let p = 0, drift = 0;
    for (let i = 0; i < 390; i++) {
      // a fast half hour now and then leaves single prints behind
      drift = drift * .9 + (r() - .49) * unit * .9 + (i >= 90 + d * 30 && i < 120 + d * 30 ? unit * .12 : 0);
      const o = p, c = o + drift + (r() - .5) * unit * 2;
      bars.push({ o, c, h: Math.max(o, c) + r() * unit, l: Math.min(o, c) - r() * unit, v: 100 + r() * 900 }); p = c;
    }
    const gap = [25, 0, 0, 26][d], move = gap ? next - gap * unit - Math.max(...bars.map(b => b.h)) : next - p;
    for (const b of bars) for (const k of ["o", "h", "l", "c"]) b[k] += move;
    days.unshift(bars); next = bars[0].o;
  }
  return days;
}
export function sample(ticker) {
  const r = random(7 + TICKERS.indexOf(ticker) * 101), unit = base[ticker] / 4000, bars = [];
  let p = base[ticker], drift = 0;
  for (let i = 0; i < 390; i++) {
    drift = drift * .9 + (r() - .49) * unit * .9;
    const o = p, c = o + drift + (r() - .5) * unit * 2;
    bars.push({ o, c, h: Math.max(o, c) + r() * unit, l: Math.min(o, c) - r() * unit, v: 100 + r() * 900 }); p = c;
  }
  const e = bars[360].c;
  const days = history(ticker, unit, bars[0].o), y = days[3];
  const prev = { open: y[0].o, close: y[y.length - 1].c, poc: profile(y).poc };
  // the half hour before the open, ending where the day starts
  let q = bars[0].o; const pre = [];
  for (let i = 29; i >= 0; i--) { const c = q, o = c - (r() - .5) * unit * 2; pre.unshift({ o, c, h: Math.max(o, c) + r() * unit, l: Math.min(o, c) - r() * unit, v: 50 + r() * 300 }); q = o; }
  // call and put counts for each five minutes, fills and brad prints: made up like the rest
  const counts = Array.from({ length: 78 }, () => [r() < .25 ? Math.ceil(r() * 8) : 0, r() < .2 ? Math.ceil(r() * 8) : 0]);
  const fills = [{ side: "long", in: 215, out: 262 }, { side: "short", in: 300, out: 338 }, { side: "long", in: 360 }];
  const prints = [{ day: 1, lo: bars[300].h + unit * 6, hi: bars[300].h + unit * 9 }, { day: 3, lo: bars[100].l - unit * 8, hi: bars[100].l - unit * 5 }];
  return { ticker, bars, days, prev, pre, counts, fills, prints, trade: { side: "long", entry: e, stop: e - unit * 9, target: e + unit * 14 } };
}
// One more tick on the newest candle.
export function tick(data) {
  const b = data.bars[data.bars.length - 1];
  b.c += (Math.random() - .5) * (b.o / 8000); b.h = Math.max(b.h, b.c); b.l = Math.min(b.l, b.c);
}
