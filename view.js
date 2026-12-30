// Shows the app in a screen of the chosen size, shrunk to fit this one.
import { VIEWS } from "./views.js";
const frame = document.getElementById("app"), box = document.getElementById("box"), menu = document.getElementById("menu");
menu.innerHTML = `<a href="./">Home</a>` + VIEWS.map(([id, name]) => `<a href="#${id}">${name}</a>`).join("");
function show() {
  const [id, name, w, h] = VIEWS.find(v => v[0] === location.hash.slice(1)) || VIEWS[0];
  const k = Math.min(1, (innerWidth - 16) / w, (innerHeight - menu.offsetHeight - 16) / h);
  Object.assign(box.style, { width: `${w * k}px`, height: `${h * k}px` });
  Object.assign(frame.style, { width: `${w}px`, height: `${h}px`, transform: `scale(${k})` });
  frame.title = name; if (!frame.getAttribute("src")) frame.src = "index.html#open";
  for (const a of menu.children) a.className = a.getAttribute("href") === `#${id}` ? "on" : "";
}
addEventListener("hashchange", show); addEventListener("resize", show); show();
