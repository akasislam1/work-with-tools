/* Turns text into speech with Piper voices. Runs beside the page, so the page stays usable. */
"use strict";
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/", ESPEAK = "https://cdn.jsdelivr.net/npm/espeak-ng@1.0.2/dist/", VOICES = "https://huggingface.co/rhasspy/piper-voices/resolve/97f2183611472245675bc257b5849a85ad0e853e/";
let espeak = null, sound = null, ready = {}, stopped = 0;

/* Large files are kept in the browser, so they are only downloaded once */
async function fetchFile(url, onBytes) {
  let cache = null; try { cache = await caches.open("wt-voices-1"); const hit = await cache.match(url); if (hit) { const b = await hit.arrayBuffer(); if (b.byteLength) { onBytes(b.byteLength); return b; } } } catch (e) { cache = null; }
  const r = await fetch(url); if (!r.ok) throw new Error("NET " + r.status); const parts = [], rd = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(n); }
  const b = new Blob(parts); if (cache) try { await cache.put(url, new Response(b, { headers: { "content-type": "application/octet-stream" } })); } catch (e) { /* no room: it is downloaded again next time */ } return b.arrayBuffer();
}
async function load(v) {
  if (ready.id === v.id) return; const total = v.bytes + 18485010, got = [0, 0], tell = (i) => (n) => { got[i] = n; postMessage({ type: "load", p: Math.min(1, (got[0] + got[1]) / total) }); };
  if (!self.ort) { importScripts(ORT + "ort.wasm.min.js"); ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; }
  const [wasm, model, conf] = await Promise.all([espeak ? null : fetchFile(ESPEAK + "espeak-ng.wasm", tell(1)), fetchFile(VOICES + v.path, tell(0)), fetchFile(VOICES + v.path + ".json", () => {})]);
  if (!espeak) espeak = { make: (await import(ESPEAK + "espeak-ng.js")).default, mod: await WebAssembly.compile(wasm) };
  if (sound) { await sound.release(); sound = null; ready = {}; } sound = await ort.InferenceSession.create(new Uint8Array(model)); ready = { id: v.id, conf: JSON.parse(new TextDecoder().decode(conf)) };
}
/* Letters -> sounds, written in the phonetic alphabet */
async function sounds(text, lang) {
  const e = await espeak.make({ arguments: ["--phonout", "out", "-q", "-b", "1", "--ipa", "-v", lang, "--", text], print() {}, printErr() {}, instantiateWasm(imports, ok) { WebAssembly.instantiate(espeak.mod, imports).then((i) => ok(i)); return {}; } });
  return e.FS.readFile("out", { encoding: "utf8" }).replace(/\([a-z-]+\)/g, "").trim().replace(/\s*\n\s*/g, ", ");
}
function ids(p) {
  const M = ready.conf.phoneme_id_map, out = [...M["^"], ...M._], a = Array.from(p.normalize("NFD")); for (let i = 0; i < a.length; i++) { let k = a[i]; if (a[i + 1] && M[k + a[i + 1]]) k += a[++i]; if (M[k]) out.push(...M[k], ...M._); } out.push(...M.$); return out;
}
async function say(d) {
  await load(d.voice); const c = ready.conf, L = (a) => new ort.Tensor("int64", BigInt64Array.from(a.map(BigInt)), a.length > 1 ? [1, a.length] : [1]);
  for (let i = 0; i < d.parts.length; i++) {
    if (stopped >= d.id) return; const p = d.parts[i], ph = await sounds(p.text, c.espeak.voice); let wave = new Float32Array(0);
    if (/[^\s,.]/.test(ph)) { const x = ids(ph + p.end), feed = { input: new ort.Tensor("int64", BigInt64Array.from(x.map(BigInt)), [1, x.length]), input_lengths: L([x.length]), scales: new ort.Tensor("float32", Float32Array.from([c.inference.noise_scale, c.inference.length_scale / d.speed, c.inference.noise_w]), [3]) }; if (c.num_speakers > 1) feed.sid = L([d.voice.speaker || 0]); wave = Float32Array.from((await sound.run(feed))[sound.outputNames[0]].data); }
    postMessage({ type: "part", id: d.id, i, wave, rate: c.audio.sample_rate }, [wave.buffer]); await new Promise((r) => setTimeout(r, 0)); // lets a stop message in
  }
  postMessage({ type: "done", id: d.id });
}
onmessage = (e) => { const d = e.data; if (d.type === "stop") { stopped = d.id; return; } say(d).catch((x) => { console.error(x); postMessage({ type: "fail", id: d.id, text: String((x && x.message) || x) }); }); };
