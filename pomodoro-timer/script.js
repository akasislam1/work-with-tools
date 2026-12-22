"use strict";
(function () {
  const { $, el } = PK, KEY = "wt_pomodoro", DEF = { focus: 25, short: 5, long: 15, every: 4 }, NAME = { focus: "Focus", short: "Short break", long: "Long break" }, title = document.title;
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  let S = { set: Object.assign({ auto: false, note: false, sound: "bell", vol: 60 }, DEF), tasks: [], now: 0, day: today(), n: 0, min: 0, round: 0 }, end = 0, left = 0, full = 0, on = false, audio = null, lastId = 0;
  const cap = (v, i) => Math.min(+$(i).max, Math.max(+$(i).min, Math.round(+v) || DEF[i]));
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.set && Array.isArray(o.tasks)) { Object.keys(DEF).forEach((k) => { S.set[k] = cap(o.set[k], k); }); S.set.auto = !!o.set.auto; S.set.note = !!o.set.note; if (["bell", "beep", "soft", "off"].includes(o.set.sound)) S.set.sound = o.set.sound; S.set.vol = Math.min(100, Math.max(5, +o.set.vol || 60)); S.tasks = o.tasks.slice(0, 200).map((t) => ({ id: +t.id || 0, t: String(t.t), done: !!t.done, n: +t.n || 0 })); S.now = +o.now || 0; if (o.day === S.day) { S.n = +o.n || 0; S.min = +o.min || 0; S.round = +o.round || 0; } } } catch (e) { /* first visit, or saving is off */ }
  lastId = S.tasks.reduce((m, t) => Math.max(m, t.id), 0); const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private window */ } }, mode = PK.seg($("mode"), (m) => { to(m); });
  const fresh = () => { if (S.day !== today()) { S.day = today(); S.n = S.min = S.round = 0; } };

  /* ---------- sound: made here, so nothing is downloaded ---------- */
  function wake() { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== "running") audio.resume(); } catch (e) { /* no sound */ } }
  function ring() {
    if (S.set.sound === "off") return; wake(); if (!audio) return; const kind = { bell: [[0, 880], [.9, 880], [1.8, 880]], beep: [[0, 1000], [.25, 1000], [.5, 1000], [1.1, 1000], [1.35, 1000], [1.6, 1000]], soft: [[0, 523.25], [.35, 659.25], [.7, 783.99]] }[S.set.sound], v = Math.pow(S.set.vol / 100, 1.5) * .5;
    kind.forEach(([t, f]) => { (S.set.sound === "bell" ? [[1, 1], [2.76, .35], [5.4, .12]] : [[1, 1]]).forEach(([k, a]) => { const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + .05 + t, len = S.set.sound === "beep" ? .16 : S.set.sound === "bell" ? 1.4 / Math.sqrt(k) : 1.1; o.type = S.set.sound === "beep" ? "square" : "sine"; o.frequency.value = f * k; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v * a * (S.set.sound === "beep" ? .4 : 1), at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g).connect(audio.destination); o.start(at); o.stop(at + len + .05); }); });
  }

  /* Browsers slow down the timers of hidden tabs to one a minute, but not those of a worker. The time itself comes from the clock, never from counting. */
  let worker = null, plain = 0; try { worker = new Worker(URL.createObjectURL(new Blob(["let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),250)}"], { type: "text/javascript" }))); worker.onmessage = tick; worker.onerror = () => { worker = null; beat(on); }; } catch (e) { worker = null; }
  function beat(go) { clearInterval(plain); if (worker) worker.postMessage(go ? 1 : 0); else if (go) plain = setInterval(tick, 250); }

  function paint() {
    const m = mode.get(), s = Math.max(0, Math.ceil(left / 1000)), h = Math.floor(s / 3600), t = (h ? h + ":" + String(Math.floor(s / 60) % 60).padStart(2, "0") : String(Math.floor(s / 60)).padStart(2, "0")) + ":" + String(s % 60).padStart(2, "0"); if ($("time").textContent !== t) $("time").textContent = t; $("ring").style.strokeDashoffset = full ? 1 - left / full : 0;
    $("box").className = "po-t " + m; $("go").textContent = on ? "Pause" : left < full ? "Continue" : "Start"; $("round").textContent = m === "focus" ? "Round " + (S.round % S.set.every + 1) + " of " + S.set.every : "Take a rest"; document.title = on || left < full ? t + " · " + NAME[m] : title; $("n").textContent = S.n; $("min").textContent = S.min < 60 ? S.min + " min" : Math.floor(S.min / 60) + " h " + S.min % 60 + " min";
  }
  function to(m) { on = false; beat(false); mode.set(m); left = full = S.set[m] * 60000; paint(); }
  function start() { wake(); $("say").textContent = ""; end = Date.now() + left; on = true; beat(true); paint(); }
  function pause() { left = Math.max(0, end - Date.now()); on = false; beat(false); paint(); }
  function tick() { if (!on) return; left = end - Date.now(); if (left <= 0) { left = 0; finish(true); } else paint(); }
  function finish(real) {
    const m = mode.get(); fresh(); let next = "focus"; if (m === "focus") { if (real) { S.n++; S.min += S.set.focus; const t = S.tasks.find((x) => x.id === S.now); if (t) t.n++; } S.round++; next = S.round % S.set.every === 0 ? "long" : "short"; } save(); list(); const again = real ? S.set.auto : on; to(next); $("say").textContent = !real ? "" : m === "focus" ? "Well done. Time for a " + (next === "long" ? "long" : "short") + " break." : "The break is over. Ready for the next round?";
    if (real) { ring(); if (S.set.note && window.Notification && Notification.permission === "granted") try { const n = new Notification(m === "focus" ? "Time for a break" : "Back to work", { body: $("say").textContent, tag: "wt-pomodoro", icon: "/assets/favicon-32.png" }); n.onclick = () => { window.focus(); n.close(); }; } catch (e) { /* phones refuse this way */ } } if (again) { const w = $("say").textContent; start(); $("say").textContent = w; }
  }

  function list() {
    $("tasks").textContent = ""; S.tasks.forEach((t) => { const c = el("input", { type: "checkbox", checked: t.done, "aria-label": "Done: " + t.t }), n = el("button", { type: "button", className: "n", textContent: t.t, "aria-pressed": t.id === S.now }), x = el("button", { type: "button", className: "pk-x", textContent: "×", "aria-label": "Remove " + t.t });
      c.onchange = () => { t.done = c.checked; if (t.done && S.now === t.id) S.now = (S.tasks.find((q) => !q.done) || { id: 0 }).id; save(); list(); }; n.onclick = () => { S.now = S.now === t.id ? 0 : t.id; save(); list(); }; x.onclick = () => { S.tasks = S.tasks.filter((q) => q !== t); if (S.now === t.id) S.now = 0; save(); list(); }; $("tasks").append(el("li", { className: (t.id === S.now ? "now " : "") + (t.done ? "done" : "") }, c, n, t.n ? el("span", { className: "c", textContent: t.n + (t.n === 1 ? " round" : " rounds") }) : null, x)); });
    $("hint").textContent = S.tasks.length ? "Click a task to work on it. Its rounds are counted." : "Add one task to begin.";
  }
  $("add").onsubmit = (e) => { e.preventDefault(); const t = $("task").value.trim(); if (!t) return; S.tasks.push({ id: ++lastId, t, done: false, n: 0 }); if (!S.now) S.now = lastId; $("task").value = ""; save(); list(); };
  $("go").onclick = () => { if (on) pause(); else start(); }; $("reset").onclick = () => { $("say").textContent = ""; to(mode.get()); }; $("skip").onclick = () => finish(false); $("zero").onclick = () => { S.n = S.min = S.round = 0; save(); paint(); };
  /* A changed length is used at once if this part has not begun, and from the next one if it has */
  Object.keys(DEF).forEach((k) => { $(k).value = S.set[k]; $(k).addEventListener("change", () => { S.set[k] = cap($(k).value, k); $(k).value = S.set[k]; save(); if (k === mode.get() && !on && left === full) to(k); else paint(); }); });
  $("auto").checked = S.set.auto; $("auto").onchange = () => { S.set.auto = $("auto").checked; save(); }; $("sound").value = S.set.sound; $("sound").onchange = () => { S.set.sound = $("sound").value; save(); ring(); }; $("vol").value = S.set.vol; $("vol").oninput = () => { S.set.vol = +$("vol").value; save(); }; $("try").onclick = ring;
  $("note").checked = S.set.note && !!window.Notification && Notification.permission === "granted"; $("note").onchange = async () => { let ok = $("note").checked; if (ok) { if (!window.Notification) { ok = false; $("say").textContent = "This browser cannot show messages."; } else if (await Notification.requestPermission() !== "granted") { ok = false; $("say").textContent = "Messages are blocked for this site. Allow them in the settings of your browser."; } } $("note").checked = S.set.note = ok; save(); };
  document.addEventListener("keydown", (e) => { if (e.code === "Space" && !e.repeat && !e.target.closest("input,button,select,textarea,summary,a")) { e.preventDefault(); $("go").click(); } }); window.addEventListener("beforeunload", (e) => { if (on) { e.preventDefault(); e.returnValue = ""; } }); document.addEventListener("visibilitychange", tick); list(); to("focus");
})();
