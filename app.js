const out = document.getElementById("o"), button = document.getElementById("b");
const socket = io(ATMS.api, { transports: ["websocket"] });
const say = t => out.textContent = t;
socket.on("connect_error", () => say("Cannot reach the server."));
button.onclick = async () => {
  try {
    const start = performance.now();
    const p = await atmsSeal.seal(ATMS.pub, { command: "hello from my phone", id: crypto.randomUUID(), expires: Date.now() + 10000 });
    say("Sending...");
    socket.timeout(5000).emit("req", { box: p.box }, async (err, r) => {
      if (err || !r.box) return say("Failed: " + (err ? "no answer" : r.error));
      say("What shsite carried:\n" + p.box.ct.slice(0, 80) + "...\n\nWhat only your phone can read:\n" +
        JSON.stringify(await p.reply(r.box), null, 1) + "\n\n" + Math.round(performance.now() - start) + " ms");
    });
  } catch (e) { say("Failed: " + e.message); }
};
if (location.hash === "#run") socket.on("connect", button.onclick);
