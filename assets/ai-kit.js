/* Shared parts of the AI tools (translator, transcription, subtitles, PDF questions, YouTube text). Loaded after photo-kit.js.
   The visitor's own key is used. Text and sound go from the browser straight to the AI company they picked, never to our server.
   The key is kept in the same place as in Stock Metadata Generator, so it has to be added only once. */
window.AI = (function () {
  "use strict";
  const { $, el } = PK;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage is full or off */ } } };
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- the AI companies ----------
     room: about how many tokens of text fit in one question. Groq's free plan takes only 8,000 tokens a minute, answer included.
     piece: how many tokens to translate at once. out: longest answer to ask for (0 = the company decides). sound: seconds of sound in one question.
     see: the model that can look at photos, if the usual one cannot. */
  const G = "https://generativelanguage.googleapis.com/v1beta/models", bearer = (key) => ({ Authorization: "Bearer " + key });
  const COMPANY = {
    gemini: {
      name: "Google Gemini", label: "Google Gemini (free plan)", keyUrl: "https://aistudio.google.com/app/apikey", room: 180000, piece: 5000, out: 0, sound: 300,
      models: ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite"],
      list: (key) => [G + "?pageSize=200", { headers: { "x-goog-api-key": key } }],
      pick: (d) => (d.models || []).filter((m) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace(/^models\//, "")).filter((id) => /^gemini-/.test(id) && !/image|tts|audio|live|embedding|robotics|computer|transcribe|veo|lyria/.test(id)),
      request: (key, model, q) => [G + "/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: q.system }] }, contents: [{ role: "user", parts: (q.files || []).map((f) => ({ inline_data: { mime_type: f.type, data: f.data } })).concat([{ text: q.text }]) }], generationConfig: q.json ? { responseMimeType: "application/json" } : {} })
      }],
      answer(d) {
        const c = (d.candidates || [])[0], t = c && c.content && (c.content.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join(""), why = (d.promptFeedback && d.promptFeedback.blockReason) || (c && c.finishReason) || "";
        if (why === "MAX_TOKENS") throw fail("long", "The answer was too long for Gemini. Try a shorter text.");
        if (!t || !t.trim()) throw fail("blocked", "Gemini gave no answer" + (why && why !== "STOP" ? " (" + why.toLowerCase().replace(/_/g, " ") + ")" : "") + ". Try again, or choose another model.");
        return t;
      }
    },
    groq: chat("Groq", "Groq (free plan)", "https://console.groq.com/keys", "https://api.groq.com/openai/v1", { room: 3200, piece: 900, out: 4000, sound: 600, stt: "whisper-large-v3", see: "qwen/qwen3.8-27b", models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"] },
      (d) => (d.data || []).filter((m) => m.active !== false).map((m) => m.id).filter((id) => !/whisper|guard|orpheus|tts|safeguard|compound/i.test(id))),
    mistral: chat("Mistral", "Mistral", "https://console.mistral.ai/api-keys", "https://api.mistral.ai/v1", { room: 50000, piece: 3000, out: 0, sound: 900, stt: "voxtral-mini-transcribe-3", models: ["mistral-medium-latest", "mistral-small-latest", "mistral-large-latest"] },
      (d) => (d.data || []).filter((m) => m.capabilities && m.capabilities.completion_chat && !/^(codestral|devstral|ft:)|embed|ocr|moderation/.test(m.id)).map((m) => m.id))
  };
  function chat(name, label, keyUrl, base, o, pick) {
    return Object.assign({
      name, label, keyUrl, base, pick, list: (key) => [base + "/models", { headers: bearer(key) }],
      request(key, model, q) {
        const link = (f) => "data:" + f.type + ";base64," + f.data, content = q.files ? [{ type: "text", text: q.text }].concat(q.files.map((f) => ({ type: "image_url", image_url: name === "Groq" ? { url: link(f) } : link(f) }))) : q.text, b = { model, messages: [{ role: "system", content: q.system }, { role: "user", content }] };
        if (q.json) b.response_format = { type: "json_object" }; if (o.out) b.max_completion_tokens = q.out || o.out; if (/gpt-oss/.test(model)) b.reasoning_effort = "low"; // more thinking would use up the free minute
        return [base + "/chat/completions", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, bearer(key)), body: JSON.stringify(b) }];
      },
      answer(d) {
        const c = (d.choices || [])[0], v = c && c.message && c.message.content, t = String(Array.isArray(v) ? v.map((p) => p.text || "").join("") : v || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*<\/think>/, "");
        if (c && c.finish_reason === "length") throw fail("long", "The answer was too long for " + name + ". Try a shorter text.");
        if (!t.trim()) throw fail("blocked", name + " gave no answer. Try again, or choose another model."); return t;
      }
    }, o);
  }

  /* ---------- settings ---------- */
  const old = store.get("sm_set") || {}, set = Object.assign({ company: COMPANY[old.provider] ? old.provider : "gemini", models: {} }, store.get("ai_set")); if (!COMPANY[set.company]) set.company = "gemini"; set.models = set.models || {};
  const extra = {}, keys = () => store.get("sm_keys") || {}, list = (c) => String(keys()[c || set.company] || "").split(/[\s,]+/).filter(Boolean), co = () => COMPANY[set.company], model = () => set.models[set.company] || co().models[0];

  /* ---------- the line on the page and the box for the key ---------- */
  let box = null, waiting = null, onChange = () => {}; const U = {};
  function init(o) {
    o = o || {}; onChange = o.change || onChange;
    U.who = el("b", {}); U.open = el("button", { type: "button", className: "pk-btn sm" }); U.open.onclick = () => openBox();
    $("ai").append(el("span", {}, "Uses your own AI key. ", U.who), U.open);
    const opt = Object.keys(COMPANY).map((k) => el("option", { value: k, textContent: COMPANY[k].label })), f = (id, label, n) => { n.id = id; return el("div", { className: "pk-f" }, el("label", { htmlFor: id, textContent: label }), n); };
    U.co = el("select", {}, ...opt); U.key = el("input", { type: "text", className: "ai-key-in", autocomplete: "off", spellcheck: false, placeholder: "Paste your key here" }); U.link = el("a", { target: "_blank", rel: "noopener" }); U.state = el("p", { className: "pk-msg", hidden: true }); U.state.setAttribute("role", "status"); U.model = el("select", {});
    U.forget = el("button", { type: "button", className: "pk-btn sm", textContent: "Remove key" }); U.save = el("button", { type: "submit", className: "pk-btn ai-save", textContent: "Save" }); const no = el("button", { type: "button", className: "pk-btn", textContent: "Cancel" });
    const form = el("form", {}, el("h2", { id: "ai-h", textContent: "Your AI key" }), el("p", { className: "pk-note", textContent: "You need a key once. It stays in this browser and works in all our AI tools." }), f("ai-co", "AI company", U.co), f("ai-key", "Key", U.key), el("p", { className: "pk-note" }, U.link), U.state,
      el("details", {}, el("summary", { textContent: "More" }), f("ai-model", "Model", U.model), el("p", { className: "pk-note", textContent: "You can paste several keys with a space between them." })),
      el("p", { className: "pk-note", textContent: "What you add here goes to the company you choose. On a free plan it may be used to improve their AI, so leave out private things." }), el("div", { className: "pk-row" }, U.forget, el("span", { style: "flex:1" }), no, U.save));
    box = el("dialog", { className: "ai-box" }, form); box.setAttribute("aria-labelledby", "ai-h"); document.querySelector("main").append(box);
    U.co.onchange = () => { set.company = U.co.value; store.set("ai_set", set); paint(); say(""); onChange(); }; U.model.onchange = () => { set.models[set.company] = U.model.value; store.set("ai_set", set); };
    U.forget.onclick = () => { const k = keys(); delete k[set.company]; store.set("sm_keys", k); paint(); say("The key is removed from this browser.", "ok"); };
    no.onclick = () => box.close(); box.addEventListener("click", (e) => { if (e.target === box) box.close(); }); box.addEventListener("close", () => { const w = waiting; waiting = null; if (w) w(list().length > 0 && box.saved); }); form.addEventListener("submit", saveKey); paint();
  }
  function say(t, kind) { PK.msg(U.state, t, kind); }
  function paint() {
    const n = list().length; U.who.textContent = n ? co().name : ""; U.open.textContent = n ? "Change" : "Add AI key"; U.open.classList.toggle("ai-need", !n); U.co.value = set.company; U.key.value = keys()[set.company] || ""; U.link.href = co().keyUrl; U.link.textContent = "Get a " + co().name + " key"; U.forget.hidden = !n;
    const m = [...new Set(co().models.concat(extra[set.company] || [], set.models[set.company] || []))]; U.model.replaceChildren(...m.map((v) => el("option", { value: v, textContent: v }))); U.model.value = model();
  }
  function openBox(t) { box.saved = false; paint(); say(t || "", t && "err"); if (!box.open) box.showModal(); U.key.focus(); }
  async function saveKey(e) {
    e.preventDefault(); const c = co(), v = U.key.value.trim(), k = v.split(/[\s,]+/).filter(Boolean); if (!k.length) return say("Paste your key first.", "err"); U.save.disabled = true; say("Checking your key…"); let bad = "";
    for (let i = 0; i < k.length && !bad; i++) try {
      const r = await fetch(...c.list(k[i])); if (r.ok) { const m = c.pick(await r.json()); if (m.length) { extra[set.company] = m; if (!set.models[set.company] && !m.includes(c.models[0])) { const best = c.models.find((x) => m.includes(x)) || m[0]; set.models[set.company] = best; } } }
      else if (r.status !== 429 && r.status < 500) bad = c.name + " did not accept " + (k.length > 1 ? "key " + (i + 1) : "this key") + ". Copy it again and make sure nothing is missing.";
    } catch (err) { bad = "Could not reach " + c.name + ". Check your internet connection and try again."; }
    U.save.disabled = false; if (bad) return say(bad, "err"); const all = keys(); all[set.company] = v; store.set("sm_keys", all); store.set("ai_set", set); box.saved = true; paint(); box.close(); onChange();
  }
  /* True when there is a key. Without one the box opens, and the work goes on after the key is saved. */
  const ready = () => list().length ? Promise.resolve(true) : new Promise((r) => { openBox(); waiting = r; });

  /* ---------- asking ---------- */
  let turn = 0;
  async function call(make, job, tell) {
    const c = co(), k = list(); let last = null, refused = 0;
    for (let n = 0; n < Math.max(5, k.length + 3); n++) {
      job.check(); const key = k[turn++ % k.length], ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 300000); job.onStop = () => ctl.abort(); let r, d;
      try { const [url, init] = make(key); r = await fetch(url, Object.assign({ signal: ctl.signal }, init)); d = await r.json().catch(() => ({})); }
      catch (e) { job.check(); last = fail("net", "Could not reach " + c.name + ". Check your internet connection and try again."); await pause(2 * (n + 1), job); continue; }
      finally { clearTimeout(timer); job.onStop = null; }
      job.check(); if (r.ok) return d;
      const x = Array.isArray(d) ? d[0] || {} : d, raw = (x.error && x.error.message) || x.message || x.detail || "", said = String(typeof raw === "string" ? raw : JSON.stringify(raw)).replace(/\s+/g, " ").slice(0, 260);
      if (r.status === 401 || r.status === 403 || (r.status === 400 && /api key/i.test(said))) { last = fail("key", c.name + " refused your key. " + said); if (++refused >= k.length) throw last; continue; }
      if (r.status === 404) throw fail("key", c.name + " does not offer this model to your key. Choose another model under “More”.");
      if (r.status === 413 || /too large|context.{0,20}(length|window)|maximum context/i.test(said)) throw fail("long", "This is too long for one question to " + c.name + ". " + said);
      if (r.status === 429 || r.status >= 500) {
        last = fail("busy", r.status === 429 ? c.name + " says your key has reached its limit. Wait a little, add another key or choose another model. " + said : c.name + " is busy right now. Please try again."); if (n + 1 < k.length) continue;
        const m = /(?:retry|try again) in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)(m?)s)?/i.exec(said), asked = m && (m[1] || m[2] || m[3]) ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (m[4] ? 1 : Math.ceil(+m[3] || 0)) + 1 : 0; if (asked > 120 || (/per day|PerDay/i.test(said) && !asked)) throw last;
        await pause(asked || Math.min(60, 4 * Math.pow(2, n)), job, (s) => tell && tell(c.name + " asked us to slow down. Going on in " + s + " seconds.")); if (tell) tell(""); continue;
      }
      throw fail("api", c.name + " could not do this. " + said);
    }
    throw last;
  }
  async function pause(s, job, each) { for (; s > 0; s--) { job.check(); if (each) each(s); await sleep(1000); } job.check(); }
  /* q: {system, text, json, files: [{type, data (base64)}]}. With json the answer is an object. */
  async function ask(q, job, tell) {
    for (let n = 0; ; n++) {
      const t = co().answer(await call((key) => co().request(key, q.files && co().see || model(), q), job, tell)); if (!q.json) return t.trim();
      const s = t.replace(/```(?:json)?/gi, ""), a = s.indexOf("{"), b = s.lastIndexOf("}"); try { const o = JSON.parse(s.slice(a, b + 1)); if (o && typeof o === "object") return o; } catch (e) { /* asked once more below */ }
      if (n) throw fail("format", "The AI answer was not in the right form. Please try again.");
    }
  }
  /* One credit for each finished job. A job that failed can be tried again without a new credit. */
  let paid = false;
  async function credit() { if (paid) return; if (window.WT_LIMIT) { const d = await window.WT_LIMIT.reserve(1); if (!d.ok) throw fail("limit", d.message || "You have used your free credits for today."); } paid = true; }
  const spent = () => { paid = false; };

  /* A button that starts a job and stops it again. fn gets {check, onStop}. */
  function task(btn, fn, o) {
    const word = btn.textContent, msg = o && o.msg || $("msg"); let job = null; const leave = (e) => e.preventDefault();
    async function start() {
      if (job) { job.stopped = true; if (job.onStop) job.onStop(); btn.disabled = true; return; }
      if (o && o.can && !o.can()) return; if (!(await ready()) || job) return; const mine = job = { stopped: false, onStop: null, check() { if (mine.stopped) throw fail("stop", "Stopped"); } };
      btn.textContent = "Stop"; btn.setAttribute("aria-busy", "true"); PK.msg(msg, ""); window.addEventListener("beforeunload", leave); let wake = null; try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { /* the screen may turn off */ }
      try { await credit(); await fn(mine); spent(); if (o && o.done) o.done(); }
      catch (e) { if (mine.stopped) PK.msg(msg, "Stopped."); else { const known = e && (e.code || (e.constructor === Error && /^[A-Z].{8,300}[.”]$/.test(e.message))); if (!known) console.error(e); PK.msg(msg, known ? e.message : "Something went wrong. Please try again.", "err"); if (e && e.code === "key") openBox(e.message); if (msg.scrollIntoView) msg.scrollIntoView({ block: "nearest" }); } }
      job = null; window.removeEventListener("beforeunload", leave); if (wake) wake.release().catch(() => {}); btn.textContent = word; btn.disabled = false; btn.removeAttribute("aria-busy"); if (o && o.end) o.end();
    }
    btn.addEventListener("click", start); return { busy: () => !!job, start };
  }

  /* ---------- text ---------- */
  /* About how many tokens a text is. English is about 4 letters a token, Bangla and most other scripts need far more. */
  const size = (t) => { const a = (t.match(/[\x00-\x7f]/g) || []).length; return Math.ceil(a / 3.6 + (t.length - a) * 0.8); };
  /* Cuts a long text at empty lines, lines or sentences. The pieces joined together are exactly the text. */
  function cut(t, max) {
    const out = []; let cur = "", n = 0; const add = (s) => { const k = size(s); if (cur && n + k > max) { out.push(cur); cur = ""; n = 0; } cur += s; n += k; };
    (t.match(/[^\n]*\n+|[^\n]+$/g) || []).forEach((line) => { if (size(line) <= max) return add(line); (line.match(/[\s\S]*?(?:[.!?।॥。！？]+["'”’)\]]*\s+|$)/g) || [line]).filter(Boolean).forEach((s) => { while (size(s) > max) { const k = Math.max(1, Math.floor(s.length * max / size(s) * 0.9)), at = s.lastIndexOf(" ", k); const p = at > k / 2 ? at + 1 : k; add(s.slice(0, p)); s = s.slice(p); } add(s); }); });
    if (cur) out.push(cur); return out;
  }
  const LANG = "Bangla:bn,English:en,Hindi:hi,Urdu:ur,Arabic:ar,Assamese:as,Burmese:my,Chinese (Simplified):zh,Chinese (Traditional):zh,Czech:cs,Danish:da,Dutch:nl,Filipino:tl,Finnish:fi,French:fr,German:de,Greek:el,Gujarati:gu,Hebrew:he,Hungarian:hu,Indonesian:id,Italian:it,Japanese:ja,Kannada:kn,Khmer:km,Korean:ko,Malay:ms,Malayalam:ml,Marathi:mr,Nepali:ne,Norwegian:no,Persian:fa,Polish:pl,Portuguese:pt,Punjabi:pa,Romanian:ro,Russian:ru,Sinhala:si,Spanish:es,Swahili:sw,Swedish:sv,Tamil:ta,Telugu:te,Thai:th,Turkish:tr,Ukrainian:uk,Vietnamese:vi".split(",").map((x) => x.split(":"));
  const say2 = (n) => n === "Bangla" ? "Bangla (Bengali, as written in Bangladesh)" : n;
  function langs(sel, first, value) { if (first) sel.append(el("option", { value: "", textContent: first })); LANG.forEach(([n]) => sel.append(el("option", { value: n, textContent: n }))); sel.value = value || ""; }
  const RTL = /^(Arabic|Urdu|Persian|Hebrew)$/;

  /* ---------- sound to text (needs media-kit.js) ---------- */
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => no(new Error("This file could not be read.")); r.readAsDataURL(blob); });
  const secs = (v) => { if (typeof v === "number") return v; const p = String(v == null ? "" : v).trim().replace(",", ".").replace(/s$/, "").split(":"); return p.length && p.length < 4 && p.every((x) => /^\d+(\.\d+)?$/.test(x)) ? p.reduce((a, x) => a * 60 + +x, 0) : NaN; };
  /* Where to cut a long recording: at the quietest moment in the last 20 seconds before each limit, so that no word is cut in two */
  async function plan(m, step, job, tell) {
    if (m.dur <= step * 1.15) return [[0, m.dur]]; const per = 5, n = Math.ceil(m.dur * per); tell("Listening for quiet moments…"); const p = await MK.peaks(m, n, () => {}, () => job.stopped); job.check(); const out = []; let a = 0;
    while (m.dur - a > step * 1.15) { let best = a + step, low = 9; for (let i = Math.floor((a + step - Math.min(20, step / 4)) * per); i < (a + step) * per && i < n; i++) { const v = (p[i - 1] || 0) + p[i] + (p[i + 1] || 0); if (v < low) { low = v; best = (i + 0.5) / per; } } out.push([a, best]); a = best; } out.push([a, m.dur]); return out;
  }
  async function hear(blob, len, o, job, tell) {
    const c = co(), code = (LANG.find((l) => l[0] === o.lang) || [])[1]; let raw;
    if (c.stt) {
      const d = await call((key) => { const f = new FormData(); f.append("file", blob, "sound.mp3"); f.append("model", c.stt); if (code) f.append("language", code); if (set.company === "groq") { f.append("response_format", "verbose_json"); f.append("temperature", "0"); f.append("timestamp_granularities[]", "segment"); } else f.append("timestamp_granularities", "segment"); return [c.base + "/audio/transcriptions", { method: "POST", headers: bearer(key), body: f }]; }, job, tell);
      raw = (d.segments || []).filter((s) => !(s.no_speech_prob > 0.6 && s.avg_logprob < -1)).map((s) => ({ s: s.start, e: s.end, t: s.text })); if (!raw.length && d.text && !(d.segments || []).length) raw = [{ s: 0, e: len, t: d.text }];
    } else {
      const d = await ask({ json: true, files: [{ type: "audio/mp3", data: await b64(blob) }], system: "You write down exactly what is said in a recording. You never summarise, translate, correct or add anything.", text: "Write down everything that is said in this recording, which is " + MK.time(len, 0) + " long." + (o.lang ? " The language is " + say2(o.lang) + "." : " Keep each part in the language that is spoken, in its own script.") + ' Answer with one JSON object: {"segments":[{"start":"MM:SS.s","end":"MM:SS.s","text":"..."}]}. Each segment is one sentence or phrase of at most ' + (o.short ? 6 : 15) + " seconds. The times are counted from the start of this recording and must match the speech closely. If nobody speaks, answer {\"segments\":[]}." }, job, tell);
      raw = (Array.isArray(d.segments) ? d.segments : []).map((x) => ({ s: secs(x.start), e: secs(x.end), t: x.text }));
    }
    /* Times that are missing, run backwards or pass the end are put right. A phrase that repeats again and again is a known mistake of these models. */
    const out = []; let at = 0, same = 0; raw.forEach((x) => { const t = String(x.t || "").replace(/\s+/g, " ").trim(); if (!t) return; const s = Math.min(len, Math.max(at, x.s >= 0 ? +x.s : at)), e = Math.min(len, x.e > s ? +x.e : s + Math.min(6, Math.max(1, t.length / 14))), q = out[out.length - 1]; same = q && q.t === t ? same + 1 : 0; if (same > 1 || e - s < 0.05) return; out.push({ s, e, t }); at = s; }); return out;
  }
  /* The whole recording. state keeps the finished parts, so a job that stopped halfway goes on where it was. */
  async function listen(m, o, state, job, tell, onPart) {
    if (!state.cuts) { state.cuts = await plan(m, co().sound, job, tell); state.done = []; }
    for (let i = state.done.length; i < state.cuts.length; i++) {
      const [a, b] = state.cuts[i], where = state.cuts.length > 1 ? "part " + (i + 1) + " of " + state.cuts.length : "the sound"; tell("Preparing " + where + "…", i / state.cuts.length);
      const blob = await MK.audio(m, { format: "mp3", kbps: 32, channels: 1, rate: 16000, ranges: [[a, b]], tags: false }, { check: job.check, tick() {} }); tell("The AI is listening to " + where + "…", (i + 0.3) / state.cuts.length);
      const got = await hear(blob, b - a, o, job, (t) => tell(t || "The AI is listening to " + where + "…")); state.done.push(got.map((x) => ({ s: x.s + a, e: x.e + a, t: x.t }))); onPart(state.done.flat());
    }
    return state.done.flat();
  }

  return { init, ready, ask, task, size, cut, langs, LANG, RTL, say: say2, listen, fail, company: () => set.company, name: () => co().name, limit: (k) => co()[k] };
})();
