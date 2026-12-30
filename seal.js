// End-to-end sealing: phone <-> backend. Same file in the browser and in Node (WebCrypto).
// Encryption only: it does NOT prove who sent a package (that is the signature, not built yet).
(function (root) {
  const c = root.crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
  const EC = { name: "ECDH", namedCurve: "P-256" };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
  const un = s => Uint8Array.from(atob(s), x => x.charCodeAt(0));
  async function key(priv, pub, epk) {
    const bits = await c.deriveBits({ name: "ECDH", public: pub }, priv, 256);
    const k = await c.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
    return c.deriveKey({ name: "HKDF", hash: "SHA-256", salt: un(epk), info: enc.encode("atms-v1") }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function lock(k, dir, obj) {
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const ct = await c.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(dir) }, k, enc.encode(JSON.stringify(obj)));
    return { iv: b64(iv), ct: b64(ct) };
  }
  const open = async (k, dir, box) => JSON.parse(dec.decode(await c.decrypt({ name: "AES-GCM", iv: un(box.iv), additionalData: enc.encode(dir) }, k, un(box.ct))));
  // phone side
  async function seal(backendJwk, obj) {
    const pub = await c.importKey("jwk", backendJwk, EC, false, []);
    const eph = await c.generateKey(EC, false, ["deriveBits"]);
    const epk = b64(await c.exportKey("raw", eph.publicKey));
    const k = await key(eph.privateKey, pub, epk);
    return { box: { epk, ...(await lock(k, "req", obj)) }, reply: r => open(k, "res", r) };
  }
  // backend side
  async function unseal(privateKey, box) {
    const pub = await c.importKey("raw", un(box.epk), EC, false, []);
    const k = await key(privateKey, pub, box.epk);
    return { obj: await open(k, "req", box), reply: obj => lock(k, "res", obj) };
  }
  const api = { seal, unseal, EC };
  if (typeof module !== "undefined") module.exports = api; else root.atmsSeal = api;
})(globalThis);
