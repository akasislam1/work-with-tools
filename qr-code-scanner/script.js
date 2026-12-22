"use strict";
(function () {
  const { $, el } = PK, V = "https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/"; let seen = new Map(), stream = null, turn = 0, back = true, ready = null;
  const lib = () => ready || (ready = PK.loadScript(V + "iife/reader/index.js").then(() => { window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, d) => p.endsWith(".wasm") ? V + "reader/" + p : d + p } }); return window.ZXingWASM; }).catch((e) => { ready = null; throw e; }));
  const read = async (data, hard) => (await (await lib()).readBarcodes(data, { tryHarder: hard, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: hard ? 50 : 4 })).filter((r) => r.isValid && r.text);

  /* ---------- what is in the code ---------- */
  const un = (s) => s.replace(/\\([\\;,:"nN])/g, (m, c) => /n/i.test(c) ? "\n" : c);
  function wifi(t) { const o = {}, re = /([A-Z0-9]+):((?:\\.|[^;\\])*);?/gi, s = t.slice(5); let m; while ((m = re.exec(s))) o[m[1].toUpperCase()] = un(m[2]).replace(/^"(.*)"$/, "$1"); return o; }
  function vcard(t) { const rows = [], NAME = { FN: "Name", ORG: "Company", TITLE: "Job", TEL: "Phone", EMAIL: "Email", URL: "Website", ADR: "Address", NOTE: "Note", BDAY: "Birthday" }, L = t.replace(/\r?\n[ \t]/g, "").split(/\r?\n/); L.forEach((l) => { const m = /^(?:[\w-]+\.)?([A-Z]+)[^:]*:(.*)$/i.exec(l), k = m && m[1].toUpperCase(), v = m && un(m[2]).split(";").filter(Boolean).join(k === "ADR" ? ", " : " ").trim(); if (m && NAME[k] && v) rows.push([NAME[k], v]); }); if (!rows.some((r) => r[0] === "Name")) { const n = L.find((l) => /^N[:;]/i.test(l)); if (n) rows.unshift(["Name", un(n.slice(n.indexOf(":") + 1)).split(";").slice(0, 2).reverse().join(" ").trim()]); } return rows; }
  function mecard(t) { const NAME = { N: "Name", TEL: "Phone", EMAIL: "Email", URL: "Website", ADR: "Address", ORG: "Company", NOTE: "Note" }, rows = [], re = /([A-Z]+):((?:\\.|[^;\\])*);/gi, s = t.slice(7); let m; while ((m = re.exec(s))) if (NAME[m[1].toUpperCase()] && m[2]) rows.push([NAME[m[1].toUpperCase()], m[1].toUpperCase() === "N" ? un(m[2]).split(",").reverse().join(" ").trim() : un(m[2])]); return rows; }
  /* Payment codes (EMVCo, such as Bangla QR) are a row of two-digit name, two-digit length, value */
  function pay(t) { const o = {}; let i = 0; while (i + 4 <= t.length) { const k = t.slice(i, i + 2), n = +t.slice(i + 2, i + 4); if (!/^\d\d$/.test(k) || !(n >= 0) || i + 4 + n > t.length) return null; o[k] = t.substr(i + 4, n); i += 4 + n; } return i === t.length && o["00"] === "01" && o["63"] ? o : null; }
  const time = (s) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(?:\d\d)?(Z)?)?/.exec(s || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] + (m[4] ? " " + m[4] + ":" + m[5] + (m[6] ? " UTC" : "") : "") : s; };
  const dec = (s) => { try { return decodeURIComponent(s.replace(/\+/g, " ")); } catch (e) { return s; } };

  /* {title, rows: [[name, value]], go: [button text, address], copy: [button text, text], warn} */
  function about(r) {
    const t = r.text.trim(); let m;
    if (/^WIFI:/i.test(t)) { const w = wifi(t); return { title: "WiFi", rows: [["Network", w.S || ""], ["Password", w.P || "None"], ["Security", w.T && w.T.toLowerCase() !== "nopass" ? w.T : "Open"]], copy: w.P ? ["Copy password", w.P] : null }; }
    if (/^BEGIN:VCARD/i.test(t)) return { title: "Contact", rows: vcard(t), save: ["Save contact", t, "contact.vcf", "text/vcard"] }; if (/^MECARD:/i.test(t)) return { title: "Contact", rows: mecard(t) };
    if (/BEGIN:VEVENT/i.test(t)) { const g = (k) => { const x = new RegExp("^" + k + "[^:\\r\\n]*:(.*)$", "im").exec(t); return x ? un(x[1]).trim() : ""; }; return { title: "Event", rows: [["What", g("SUMMARY")], ["Where", g("LOCATION")], ["Starts", time(g("DTSTART"))], ["Ends", time(g("DTEND"))]].filter((x) => x[1]), save: ["Save event", /BEGIN:VCALENDAR/i.test(t) ? t : "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n" + t + "\r\nEND:VCALENDAR", "event.ics", "text/calendar"] }; }
    if ((m = /^mailto:([^?]*)\??(.*)$/i.exec(t))) { const q = new URLSearchParams(m[2]); return { title: "Email", rows: [["To", dec(m[1])], ["Subject", q.get("subject")], ["Message", q.get("body")]].filter((x) => x[1]), go: ["Write email", t] }; }
    if ((m = /^MATMSG:TO:(.*?);(?:SUB:(.*?);)?(?:BODY:(.*?);)?/is.exec(t))) return { title: "Email", rows: [["To", m[1]], ["Subject", m[2]], ["Message", m[3]]].filter((x) => x[1]), go: ["Write email", "mailto:" + encodeURIComponent(m[1]) + "?subject=" + encodeURIComponent(m[2] || "") + "&body=" + encodeURIComponent(m[3] || "")] };
    if ((m = /^tel:(.+)$/i.exec(t))) return { title: "Phone number", rows: [["Number", m[1]]], go: ["Call", "tel:" + m[1].replace(/[^\d+*#,]/g, "")], copy: ["Copy number", m[1]] };
    if ((m = /^(?:smsto|sms):([^:?]*)(?::|\?body=)?(.*)$/is.exec(t))) return { title: "SMS", rows: [["To", m[1]], ["Message", /\?body=/i.test(t) ? dec(m[2]) : m[2]]].filter((x) => x[1]), go: ["Write SMS", "sms:" + m[1].replace(/[^\d+]/g, "") + (m[2] ? "?body=" + encodeURIComponent(/\?body=/i.test(t) ? dec(m[2]) : m[2]) : "")] };
    if ((m = /^geo:(-?[\d.]+),(-?[\d.]+)/i.exec(t))) return { title: "Place", rows: [["Position", m[1] + ", " + m[2]]], go: ["Open map", "https://www.google.com/maps?q=" + m[1] + "," + m[2]] };
    const p = pay(t); if (p) return { title: "Payment code", rows: [["Paid to", p["59"]], ["City", p["60"]], ["Amount", p["54"]]].filter((x) => x[1]), warn: "To pay, scan this code in your payment app. Check the name there before you pay." };
    if (/^otpauth(-migration)?:/i.test(t)) return { title: "Login code setup", rows: [], warn: "This holds the secret key for your login codes. Scan it only in your authenticator app, and never share it." };
    if (/^(https?:\/\/|www\.)\S+$/i.test(t)) try { const u = new URL(/^www\./i.test(t) ? "https://" + t : t); const warn = u.username || u.password ? "This link hides its real website behind another name. Do not open it unless you trust it." : /(^|\.)xn--/.test(u.hostname) ? "This website name has unusual letters that can look like a known name. Be careful." : /^[\d.]+$|^\[/.test(u.hostname) ? "This link has a number instead of a website name. Open it only if you know it." : u.protocol === "http:" ? "This link is not secure (http). Do not type passwords there." : ""; return { title: "Link", rows: [["Website", u.hostname]], raw: true, go: ["Open link", u.href], warn, copy: ["Copy link", t] }; } catch (e) { /* plain text */ }
    const code = !/QR|Matrix|Aztec|PDF|Maxi/i.test(r.format); return { title: code ? "Barcode" : "Text", rows: code ? [["Number", t]] : [], raw: !code, go: code && /EAN|UPC/i.test(r.format) ? ["Search this number", "https://www.google.com/search?q=" + encodeURIComponent(t)] : null };
  }
  function show(r, from) {
    const key = r.format + "\n" + r.text, old = seen.get(key); if (old) { $("list").prepend(old.li); return false; } const a = about(r), li = el("li", { className: "pk-card" }), acts = el("div", { className: "pk-row" });
    li.append(el("h2", {}, a.title, el("span", { textContent: String(r.format).replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^QRCode$/, "QR code") }), from ? el("span", { textContent: from }) : null)); if (a.rows.length) { const d = el("dl"); a.rows.forEach(([k, v]) => d.append(el("dt", { textContent: k }), el("dd", { textContent: v }))); li.append(d); } if (a.raw || (!a.rows.length && !a.warn)) li.append(el("p", { className: "raw", textContent: r.text })); if (a.warn) li.append(el("p", { className: "pk-note", textContent: a.warn }));
    if (a.go) acts.append(el("a", { className: "pk-btn sm", href: a.go[1], textContent: a.go[0], target: /^https?:/.test(a.go[1]) ? "_blank" : "", rel: "noopener noreferrer nofollow" })); if (a.save) { const b = el("button", { type: "button", className: "pk-btn sm", textContent: a.save[0] }); b.onclick = () => PK.download(new Blob([a.save[1]], { type: a.save[3] }), a.save[2]); acts.append(b); }
    [a.copy, a.copy && a.title !== "WiFi" ? null : ["Copy" + (a.rows.length ? " all text" : ""), r.text]].filter(Boolean).forEach(([w, v]) => { const b = el("button", { type: "button", className: "pk-btn sm", textContent: w }); b.onclick = async () => { b.textContent = await TK.copy(v) ? "Copied" : "Could not copy"; setTimeout(() => { b.textContent = w; }, 1500); }; acts.append(b); }); li.append(acts); seen.set(key, { li, text: r.text }); $("list").prepend(li); $("acts").hidden = false; return true;
  }

  /* ---------- pictures ---------- */
  async function pixels(f) {
    let img; try { img = await PK.openImage(f); } catch (e) { if (/\.hei[cf]$/i.test(f.name)) throw new Error("Your browser cannot open HEIC photos. Change it with our HEIC to JPG tool first."); throw e; }
    const k = Math.min(1, 4000 / Math.max(img.width, img.height)), edge = 20, c = PK.canvas(img.width * k + edge * 2, img.height * k + edge * 2), x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, edge, edge, c.width - edge * 2, c.height - edge * 2); PK.close(img); return c;
  }
  async function hunt(c) {
    const get = (a) => a.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, a.width, a.height); let r = await read(get(c), true); if (r.length) return r;
    /* Small or soft codes are often found after a change of size */
    for (const s of [2, 0.5, 0.25]) { const w = c.width * s, h = c.height * s; if (Math.max(w, h) > 5000 || Math.min(w, h) < 60) continue; const d = PK.canvas(w, h); PK.draw(d.getContext("2d", { willReadFrequently: true }), c, 0, 0, c.width, c.height, 0, 0, d.width, d.height); r = await read(get(d), true); if (r.length) return r; }
    return r;
  }
  async function files(list) {
    const my = ++turn, pics = list.slice(0, 30), miss = []; let n = 0; closeCam();
    for (let i = 0; i < pics.length; i++) { if (my !== turn) return; PK.msg($("msg"), pics.length > 1 ? "Reading picture " + (i + 1) + " of " + pics.length + "…" : "Reading…"); await PK.breathe(); try { const r = await hunt(await pixels(pics[i])); if (my !== turn) return; if (!r.length) miss.push(pics[i].name); r.reverse().forEach((x) => { show(x, pics.length > 1 ? pics[i].name : ""); n++; }); } catch (e) { if (pics.length === 1) return PK.msg($("msg"), e.message, "err"); miss.push(pics[i].name); } }
    if (miss.length) PK.msg($("msg"), pics.length === 1 ? "No code was found in this picture. Crop it so that the code fills most of it, then try again." : "No code was found in: " + miss.join(", "), "err"); else PK.msg($("msg"), n > 1 ? n + " codes found." : "", "ok");
  }

  /* ---------- camera ---------- */
  function closeCam() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $("live").hidden = true; $("cam").hidden = false; $("video").srcObject = null; }
  async function openCam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return PK.msg($("msg"), "Your browser cannot use the camera here. Take a photo and choose it above.", "err"); const my = ++turn; closeCam(); PK.msg($("msg"), "Starting the camera…");
    let s; try { [s] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: back ? "environment" : "user", width: { ideal: 1280 }, height: { ideal: 720 } } }), lib()]); } catch (e) { PK.msg($("msg"), e.name === "NotAllowedError" ? "The camera is blocked. Click the camera sign beside the address of this page and allow it." : e.name === "NotFoundError" || e.name === "OverconstrainedError" ? "No camera was found. Choose a picture instead." : e.name === "NotReadableError" ? "Another program is using the camera. Close it and try again." : e.message, "err"); return; }
    if (my !== turn) { s.getTracks().forEach((t) => t.stop()); return; } stream = s; const v = $("video"), track = s.getVideoTracks()[0]; v.srcObject = s; $("live").hidden = false; $("cam").hidden = true; PK.msg($("msg"), ""); try { await v.play(); } catch (e) { /* it starts on its own */ }
    const caps = track.getCapabilities ? track.getCapabilities() : {}; $("torch").hidden = !caps.torch; $("torch").setAttribute("aria-pressed", "false"); navigator.mediaDevices.enumerateDevices().then((d) => { $("flip").hidden = d.filter((x) => x.kind === "videoinput").length < 2; }).catch(() => {}); track.onended = () => { if (stream === s) closeCam(); };
    const c = PK.canvas(1, 1), x = c.getContext("2d", { willReadFrequently: true });
    while (stream === s) { if (v.videoWidth && !document.hidden) { c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0); let r = []; try { r = await read(x.getImageData(0, 0, c.width, c.height), false); } catch (e) { closeCam(); PK.msg($("msg"), e.message, "err"); return; } if (stream !== s) return; if (r.length) { r.forEach((q) => show(q, "")); if (navigator.vibrate) navigator.vibrate(80); closeCam(); $("cam").textContent = "Scan another"; $("list").scrollIntoView({ block: "nearest", behavior: "smooth" }); return; } } await new Promise((k) => setTimeout(k, 90)); }
  }
  $("cam").onclick = openCam; $("stop").onclick = () => { turn++; closeCam(); }; $("flip").onclick = () => { back = !back; openCam(); }; $("torch").onclick = async () => { const on = $("torch").getAttribute("aria-pressed") !== "true"; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); $("torch").setAttribute("aria-pressed", on); } catch (e) { $("torch").hidden = true; } }; window.addEventListener("pagehide", closeCam);
  $("clear").onclick = () => { turn++; seen = new Map(); $("list").textContent = ""; $("acts").hidden = true; PK.msg($("msg"), ""); }; const w = $("all").textContent; $("all").onclick = async () => { $("all").textContent = await TK.copy(Array.from(seen.values(), (v) => v.text).join("\n")) ? "Copied" : "Could not copy"; setTimeout(() => { $("all").textContent = w; }, 1500); };
  PK.picker({ zone: $("drop"), input: $("file"), onFiles: files });
})();
