// Several charts at once: each cell is the app showing one chart, with its own ticker and time frame.
const win = /^#w=([2-9])$/.exec(location.hash)?.[1], id = i => win ? `${win}.${i}` : `${i}`, GRID = win ? `atms-grid.${win}` : "atms-grid"; // each window keeps its own
const SHAPES = { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2] }, grid = document.getElementById("grid"), menu = document.getElementById("menu");
for (const n in SHAPES) menu.insertAdjacentHTML("beforeend", `<button data-n="${n}">${n}</button>`);
function show(n) {
  const [cols, rows] = innerHeight > innerWidth ? [...SHAPES[n]].reverse() : SHAPES[n]; // stacked on an upright screen
  Object.assign(grid.style, { gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` });
  while (grid.children.length > n) grid.lastChild.remove();
  while (grid.children.length < n) { const f = document.createElement("iframe"); f.title = `Chart ${grid.children.length + 1}`; f.src = `index.html#cell=${id(grid.children.length)}`; grid.append(f); }
  for (const b of menu.querySelectorAll("button")) b.className = b.dataset.n === String(n) ? "on" : "";
}
addEventListener("resize", () => show(grid.children.length));
menu.addEventListener("click", e => { const n = e.target.dataset.n; if (n) { localStorage.setItem(GRID, n); show(+n); list(); } });
// A layout is how many charts, and what each one shows. Kept on this device under a name.
const saved = document.getElementById("saved"), name = document.getElementById("name"), layouts = () => { try { return JSON.parse(localStorage.getItem("atms-layouts")) || {}; } catch { return {}; } };
const keep = all => { localStorage.setItem("atms-layouts", JSON.stringify(all)); list(); };
function list(on) {
  saved.replaceChildren(...Object.keys(layouts()).map(k => {
    const pair = document.createElement("span"), open = document.createElement("button"), drop = document.createElement("button");
    pair.className = "pair"; open.textContent = k; open.dataset.open = k; open.className = k === on ? "on" : ""; drop.textContent = "\u00d7"; drop.dataset.drop = k; drop.ariaLabel = `Delete ${k}`;
    pair.append(open, drop); return pair;
  }));
}
document.getElementById("layouts").addEventListener("click", e => {
  const all = layouts(), d = e.target.dataset;
  if (e.target.id === "save" && name.value.trim()) {
    const n = grid.children.length, k = name.value.trim();
    keep({ ...all, [k]: { n, cells: Array.from({ length: n }, (_, i) => localStorage.getItem(`atms-cell-${id(i)}`)) } }); name.value = ""; list(k);
  } else if (d.open && Object.hasOwn(all, d.open)) {
    const { n, cells } = all[d.open];
    cells.forEach((v, i) => v === null ? localStorage.removeItem(`atms-cell-${id(i)}`) : localStorage.setItem(`atms-cell-${id(i)}`, v));
    grid.replaceChildren(); localStorage.setItem(GRID, n); show(n); list(d.open);
  } else if (d.drop) { delete all[d.drop]; keep(all); }
});
list();
const kept = localStorage.getItem(GRID);
show(SHAPES[kept] ? +kept : innerWidth >= 1800 ? 4 : innerWidth >= 1100 ? 2 : 1);
document.getElementById("more").addEventListener("click", () => {
  const n = +(localStorage.getItem("atms-windows") || 0) % 8 + 2; // windows 2 to 9, then round again
  localStorage.setItem("atms-windows", n - 1); window.open(`grid.html#w=${n}`, `atms-grid-${n}`, "popup,width=1400,height=900");
});
