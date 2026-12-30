// The phone's side of sign-in (protocol v1). The device key cannot be read out of the phone.
import { request } from "./link.js";
const RP = "atms.slh1.com", enc = new TextEncoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const sha = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", typeof s === "string" ? enc.encode(s) : s));
export const canonical = o => JSON.stringify(o, (k, v) => v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
const store = (mode, act) => new Promise((done, fail) => {
  const open = indexedDB.open("atms", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("k");
  open.onerror = () => fail(open.error);
  open.onsuccess = () => { const tx = open.result.transaction("k", mode), q = act(tx.objectStore("k"));
    tx.oncomplete = () => { open.result.close(); done(q.result); }; tx.onerror = () => fail(tx.error); };
});
export const device = () => store("readonly", s => s.get("device"));
async function assert(credId, challenge) {
  const c = await navigator.credentials.get({ publicKey: { challenge, rpId: RP, userVerification: "required",
    allowCredentials: [{ type: "public-key", id: un(credId) }] } });
  return { credId, authData: b64(c.response.authenticatorData), clientData: b64(c.response.clientDataJSON), sig: b64(c.response.signature) };
}
const sign = async (d, bytes) => b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, d.keys.privateKey, bytes));

export async function enrol(invite) {
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const cred = await navigator.credentials.create({ publicKey: { rp: { id: RP, name: "ATMS" }, challenge: crypto.getRandomValues(new Uint8Array(32)),
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "ATMS", displayName: "ATMS" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }], authenticatorSelection: { userVerification: "required", residentKey: "preferred" } } });
  const credId = b64(cred.rawId), passkey = b64(cred.response.getPublicKey()), pub = b64(await crypto.subtle.exportKey("spki", keys.publicKey));
  const transcript = await sha(canonical({ v: 1, op: "enrol", invite: b64(await sha(invite)), credId, passkey, device: pub }));
  const r = await request("enrol", { invite, credId, passkey, device: pub, assertion: await assert(credId, transcript), deviceSig: await sign({ keys }, transcript) });
  // computed here as well, so the number the admin compares is this phone's own
  const fingerprint = [...await sha(passkey + pub)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 12);
  if (fingerprint !== r.fingerprint) throw new Error("the server saw different keys");
  await store("readwrite", s => s.put({ credId, keys }, "device"));
  return fingerprint;
}
export async function signIn() {
  const d = await device(); if (!d) throw new Error("this phone is not enrolled yet");
  const challenge = un((await request("challenge")).challenge);
  const who = await request("signIn", { assertion: await assert(d.credId, challenge), deviceSig: await sign(d, challenge) });
  session = { id: who.session, device: d };
  return who;
}
let session = null;                       // memory only: closing the app signs out
export const signedIn = () => !!session;
const RAISES = ["auto_on", "size_up"];
export async function command(action, account = "*", value = null) {
  if (!session) throw new Error("sign in first");
  const d = session.device, body = canonical({ v: 1, env: "prod", to: "shares", session: session.id, device: d.credId,
    account, action, value, id: crypto.randomUUID(), expires: Date.now() + 9000 });
  const m = { body, sig: await sign(d, enc.encode(body)) };
  if (RAISES.includes(action)) m.assertion = await assert(d.credId, un((await request("stepUp", { body })).challenge));
  return request("run", m);
}
