// The sealed channel: phone -> shsite (carries) -> shares (opens).
let socket;
export async function send(command) {
  socket ||= io(ATMS.api, { transports: ["websocket"] });
  const p = await atmsSeal.seal(ATMS.pub, { command, id: crypto.randomUUID(), expires: Date.now() + 10000 });
  const r = await socket.timeout(5000).emitWithAck("req", { box: p.box }).catch(() => { throw new Error("no answer"); });
  if (!r?.box) throw new Error(r?.error || "bad reply");
  return { carried: p.box.ct.slice(0, 60), reply: await p.reply(r.box) };
}
// A request to the backend's sign-in server: returns its result or throws its refusal.
export async function request(op, args = {}) {
  socket ||= io(ATMS.api, { transports: ["websocket"] });
  const p = await atmsSeal.seal(ATMS.pub, { op, args, id: crypto.randomUUID(), expires: Date.now() + 10000 });
  const r = await socket.timeout(5000).emitWithAck("req", { box: p.box }).catch(() => { throw new Error("no answer"); });
  if (!r?.box) throw new Error(r?.error || "bad reply");
  const answer = await p.reply(r.box);
  if (!answer.ok) throw new Error(answer.error || "sign-in is not set up on the server yet");
  return answer.result;
}
