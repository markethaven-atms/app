// Day information, news, trend index and focus trades, with the columns the live page has.
// SAMPLE DATA: the news and counts are made up, and the day formulas are not yet checked against chart.php.
import { profile, clock } from "./chart.js";
const f = n => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const yes = v => v ? "Yes" : "No";
export function dayRows(d) {
  const high = Math.max(...d.bars.map(b => b.h)), low = Math.min(...d.bars.map(b => b.l)), open = d.bars[0].o;
  const y = d.days[d.days.length - 1], area = profile(y);
  return [["Range", f(high - low)], ["Range high", f(high)], ["Range low", f(low)], ["Open gap", f(open - d.prev.close)],
    ["Curr brad weight", "0"], ["Prev brad weight", "N/A"], ["Open above POC", yes(open > d.prev.poc)], ["VAH / VAL", `${f(area.vah)} / ${f(area.val)}`],
    ["Halfback", f((area.high + area.low) / 2)], ["Open above close", yes(open > d.prev.close)], ["Open", f(open)], ["Contract", d.ticker], ["Trade model", "Sample"]];
}
const NEWS = [["08:30", "High", "Sample: jobless claims", "221K", "225K", "219K"], ["10:00", "High", "Sample: consumer confidence", "", "104.0", "102.8"],
  ["10:30", "Medium", "Sample: crude oil inventories", "", "-1.2M", "-0.9M"], ["13:00", "Low", "Sample: 7-year note auction", "", "", "4.11%"]];
const table = (heads, rows) => `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</table></div>`;
export const PANELS = {
  "News": () => table(["#", "Time", "Imp.", "Title", "Act.", "Fore.", "Prev."], NEWS.map((n, i) => [i + 1, ...n])),
  "Trend index": (data, counts) => {
    let net = 0;
    const rows = counts.map(([c, p], i) => { net += c - p; return [clock(i * 5), c - p, net > 0 ? "Up" : net < 0 ? "Down" : "Flat", c, p]; });
    return `<div class="tall">${table(["Time", "+/-", "Trend", "MC", "MP"], rows.reverse())}</div>`;
  },
  "Focus trades": data => table(["Ticker", "Trade", "Strength"], ["ES", "NQ", "YM", "RTY"].map(t => { const d = data[t], move = d.bars[d.bars.length - 1].c - d.bars[0].o;
    return [t, `<span class="${move < 0 ? "red" : "green"}">${move < 0 ? "Put" : "Call"}</span>`, Math.min(10, Math.ceil(Math.abs(move) / d.bars[0].o * 2000))]; })),
};
