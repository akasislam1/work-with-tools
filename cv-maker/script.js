"use strict";
(function () {
  const { $, el } = PK, tr = TK.t, KEY = "wt_cv", TEXT = ["name", "job", "phone", "email", "place", "link", "about", "skills", "langs"];
  /* The boxes of each repeated part: [name, label, example, "area" for a large box] */
  const PART = {
    work: [["a", tr("Job title"), tr("Accountant")], ["b", tr("Company"), tr("Padma Textiles Ltd.")], ["d", tr("Dates"), tr("Jan 2022 – now")], ["c", tr("Place"), tr("Dhaka")], ["t", tr("What you did"), tr("One point on each line. Start with what you achieved."), "area"]],
    study: [["a", tr("Degree or exam"), tr("BBA in Accounting")], ["b", tr("School, college or university"), tr("University of Dhaka")], ["d", tr("Year"), tr("2021")], ["c", tr("Result"), tr("CGPA 3.62 of 4.00")]],
    extra: [["a", tr("Name"), tr("Advanced Excel")], ["b", tr("Given by (optional)"), tr("BASIS")], ["d", tr("Year"), tr("2023")], ["t", tr("Details (optional)"), "", "area"]],
    info: [["a", tr("Name"), tr("Father’s name")], ["b", tr("Value"), ""]],
    refs: [["a", tr("Name"), tr("Dr. Selina Akter")], ["b", tr("Job and company"), tr("Professor, University of Dhaka")], ["c", tr("Phone"), ""], ["d", tr("Email"), ""]]
  };
  const WORD = {
    en: { about: "Summary", work: "Work experience", study: "Education", skills: "Skills", langs: "Languages", extra: "Training, projects and awards", info: "Personal details", refs: "References", contact: "Contact" },
    bn: { about: "সংক্ষেপে আমার কথা", work: "কাজের অভিজ্ঞতা", study: "শিক্ষাগত যোগ্যতা", skills: "দক্ষতা", langs: "ভাষা", extra: "প্রশিক্ষণ, প্রকল্প ও পুরস্কার", info: "ব্যক্তিগত তথ্য", refs: "রেফারেন্স", contact: "যোগাযোগ" }
  };
  const INFO = { en: ["Father’s name", "Mother’s name", "Date of birth", "Permanent address", "Nationality", "Religion", "Marital status", "Blood group", "NID"], bn: ["পিতার নাম", "মাতার নাম", "জন্ম তারিখ", "স্থায়ী ঠিকানা", "জাতীয়তা", "ধর্ম", "বৈবাহিক অবস্থা", "রক্তের গ্রুপ", "এনআইডি"] };
  const LANG0 = window.WT_LANG ? "bn" : "en"; // the Bangla page starts with Bangla headings
  const blank = () => ({ look: "clean", lang: LANG0, size: "10", color: "#1f4bd8", first: false, photo: "", name: "", job: "", phone: "", email: "", place: "", link: "", about: "", skills: "", langs: "", work: [], study: [], extra: [], info: [], refs: [] });
  const DEMO = window.WT_LANG && window.WT_LANG.demo || { name: "Karim Islam", job: "Accountant", phone: "+880 1700-000000", email: "karim@example.com", place: "Mirpur, Dhaka", link: "linkedin.com/in/karim-example", about: "Accountant with 4 years of experience in a garments company. Good at monthly reports, VAT returns and finding mistakes early.", skills: "Excel, Tally, VAT returns, Payroll, Stock control", langs: "Bangla (native), English (good)", work: [{ a: "Accountant", b: "Padma Textiles Ltd.", c: "Gazipur", d: "Jan 2022 – now", t: "Prepare monthly accounts for 3 factories\nCut the closing time from 9 days to 4\nTrain 2 junior officers" }, { a: "Junior Accountant", b: "Meghna Traders", c: "Dhaka", d: "2020 – 2021", t: "Kept the daily cash book\nChecked over 200 supplier bills each month" }], study: [{ a: "BBA in Accounting", b: "University of Dhaka", c: "CGPA 3.62 of 4.00", d: "2019" }, { a: "HSC, Business Studies", b: "Dhaka College", c: "GPA 5.00", d: "2015" }], extra: [{ a: "Advanced Excel", b: "Online course", d: "2023", t: "" }], info: [{ a: "Father’s name", b: "Abdul Islam" }, { a: "Date of birth", b: "12 March 1997" }, { a: "Nationality", b: "Bangladeshi" }], refs: [{ a: "Selina Akter", b: "Finance Manager, Padma Textiles Ltd.", c: "+880 1800-000000", d: "selina@example.com" }] };

  /* Only known names and plain text are taken, so a changed file cannot bring in anything else */
  function clean(o) {
    const n = blank(); if (!o || typeof o !== "object") return n; const s = (v, m) => typeof v === "string" ? v.slice(0, m || 6000) : ""; TEXT.forEach((k) => { n[k] = s(o[k]); }); if (["clean", "classic", "two"].includes(o.look)) n.look = o.look; if (o.lang === "en" || o.lang === "bn") n.lang = o.lang; if (["9", "10", "11"].includes(o.size)) n.size = o.size; if (/^#[0-9a-f]{6}$/i.test(o.color)) n.color = o.color; n.first = o.first === true; if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s(o.photo, 2e6))) n.photo = o.photo;
    Object.keys(PART).forEach((k) => { if (Array.isArray(o[k])) n[k] = o[k].slice(0, 60).map((x) => { const r = {}; PART[k].forEach(([q]) => { r[q] = s(x && x[q]); }); return r; }); }); return n;
  }
  let D = blank(); try { D = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* first visit, or saving is off */ }
  const store = PK.debounce(() => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* private window */ } }, 300), look = PK.seg($("look"), (v) => { D.look = v; change(); }), change = () => { store(); draw(); };

  /* ---------- the form ---------- */
  function fill() { TEXT.forEach((k) => { $(k).value = D[k]; }); look.set(D.look); $("lang").value = D.lang; $("size").value = D.size; $("color").value = D.color; $("first").checked = D.first; Object.keys(PART).forEach(items); face(); }
  function items(k) {
    const box = document.querySelector("[data-g=" + k + "] .cv-e"); box.textContent = ""; const flat = k === "info";
    D[k].forEach((r, i) => {
      const row = el("div", { className: "cv-i" + (flat ? " r" : "") }), cell = {}; PART[k].forEach(([q, label, ph, big]) => { const id = k + i + q, n = big ? el("textarea", { id }) : el("input", { type: "text", id, autocomplete: "off" }); n.value = r[q]; n.placeholder = flat && q === "a" ? INFO[D.lang][0] : ph; n.addEventListener("input", () => { r[q] = n.value; change(); }); if (flat) { n.setAttribute("aria-label", label); cell[q] = n; } else cell[q] = el("div", { className: "pk-f" }, el("label", { htmlFor: id, textContent: label }), n); });
      const act = el("div", { className: "pk-row" }), b = (t, name, fn, off) => { const x = el("button", { type: "button", className: "cv-x", textContent: t, title: name, disabled: !!off }); x.setAttribute("aria-label", name); x.onclick = () => { fn(); items(k); change(); }; act.append(x); }; if (!flat) b("↓", tr("Move down"), () => { D[k].splice(i + 1, 0, D[k].splice(i, 1)[0]); }, i === D[k].length - 1); if (i) b("↑", tr("Move up"), () => { D[k].splice(i - 1, 0, D[k].splice(i, 1)[0]); }); b("×", tr("Remove"), () => { D[k].splice(i, 1); });
      if (flat) row.append(cell.a, cell.b, act); else { row.append(cell.a, cell.b); row.append(el("div", { className: "pk-two" }, cell.d, cell.c || null)); if (cell.t) row.append(cell.t); row.append(act); } box.append(row);
    });
  }
  document.querySelectorAll("[data-add]").forEach((b) => { b.onclick = () => { const k = b.dataset.add, r = {}; PART[k].forEach(([q]) => { r[q] = ""; }); if (k === "info") r.a = INFO[D.lang].find((n) => !D.info.some((x) => x.a === n)) || ""; D[k].push(r); items(k); change(); $(k + (D[k].length - 1) + (k === "info" ? "b" : "a")).focus(); }; });
  TEXT.forEach((k) => $(k).addEventListener("input", () => { D[k] = $(k).value; change(); })); ["size", "color"].forEach((k) => $(k).addEventListener("input", () => { D[k] = $(k).value; change(); })); $("first").onchange = () => { D.first = $("first").checked; change(); };
  $("lang").onchange = () => { const from = D.lang; D.lang = $("lang").value; D.info.forEach((r) => { const i = INFO[from].indexOf(r.a); if (i >= 0) r.a = INFO[D.lang][i]; }); items("info"); change(); };
  document.querySelectorAll(".cv-g").forEach((g) => { const k = g.dataset.g; if (k) g.addEventListener("toggle", () => { if (g.open && !D[k].length && (k === "work" || k === "study")) g.querySelector("[data-add]").click(); }); });

  const face = () => { $("face").hidden = $("nophoto").hidden = !D.photo; if (D.photo) $("face").src = D.photo; else $("face").removeAttribute("src"); $("photo").textContent = tr(D.photo ? "Change photo" : "Add a photo"); };
  $("photo").onclick = () => $("pic").click(); $("nophoto").onclick = () => { D.photo = ""; face(); change(); };
  $("pic").onchange = async () => { const f = $("pic").files[0]; $("pic").value = ""; if (!f) return; try { const im = await PK.openImage(f), W = 420, H = 540, k = Math.min(im.width / W, im.height / H), sw = W * k, sh = H * k, c = PK.canvas(W, H), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); /* a face is mostly above the middle */ PK.draw(x, im, (im.width - sw) / 2, (im.height - sh) * .3, sw, sh, 0, 0, W, H); PK.close(im); D.photo = c.toDataURL("image/jpeg", .9); PK.msg($("msg"), ""); face(); change(); } catch (e) { PK.msg($("msg"), e.message, "err"); } };

  /* ---------- the CV ---------- */
  const CSS = `:host{all:initial}*{box-sizing:border-box;margin:0;padding:0}
.p{width:210mm;color:#1b2333;background:#fff;font:400 var(--s)/1.4 var(--f);overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.p>table{width:100%;border-collapse:collapse;table-layout:fixed}.p>table>thead td,.p>table>tfoot td{height:12mm}.p>table>tbody>tr>td{padding:0 16mm;vertical-align:top}
a{color:inherit;text-decoration:none}h1{font-size:2.3em;line-height:1.15;font-weight:700}h2{margin:1em 0 .4em;font-size:1.12em;font-weight:700;break-after:avoid}h3{font-size:1.04em;font-weight:600}ul{padding-left:1.25em}li{margin:.12em 0}
.j{margin-top:.2em;font-size:1.2em}.head{display:flex;gap:8mm;align-items:flex-start}.head>div{flex:1;min-width:0}.head img,.side img{width:28mm;height:36mm;object-fit:cover;border-radius:1mm}
.ct{display:flex;flex-wrap:wrap;gap:.15em 1.3em;margin-top:.6em;color:#4a556c}.i{margin-bottom:.7em}.i:last-child{margin-bottom:0}.i>.t{display:flex;justify-content:space-between;gap:1.5em;break-inside:avoid;break-after:avoid}.i .d{flex:none;max-width:40%;color:#4a556c;text-align:right}.i .o{color:#4a556c;break-inside:avoid;break-after:avoid}.i li,.i .x{break-inside:avoid}.i .x,.i ul{margin-top:.25em}
.short{break-inside:avoid}.kv{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.2em 1.4em;break-inside:avoid}.kv span{color:#4a556c}.rf{display:grid;grid-template-columns:1fr 1fr;gap:1em 2em}.rf>div{break-inside:avoid}
.pre{white-space:pre-wrap}
.clean h1,.clean .j,.clean h2,.two h1,.two h2{color:var(--c)}.clean .j{color:#1b2333}.clean h2{padding-bottom:.2em;border-bottom:.35mm solid var(--c)}
.classic h1,.classic .j{text-align:center}.classic .ct{justify-content:center}.classic .head{padding-bottom:4mm;border-bottom:.7mm double var(--c)}.classic h2{text-align:center;color:var(--c);letter-spacing:.02em}.classic.ph h1,.classic.ph .j{text-align:left}.classic.ph .ct{justify-content:flex-start}
.two .cols{display:grid;grid-template-columns:52mm minmax(0,1fr);gap:9mm;margin-top:6mm}.two .side{padding-right:6mm;border-right:.3mm solid #cfd6e4}.two .main>section:first-child h2,.two .side section:first-child h2{margin-top:0}.two .side img{display:block;margin-bottom:5mm}.two .kv{grid-template-columns:1fr;gap:0}.two .kv b{margin-bottom:.45em;font-weight:400}.two .side .rf{grid-template-columns:1fr}.two .side .ct{display:grid;margin:0}
.no{padding:60mm 0;color:#7a859b;text-align:center;font-size:1.2em}`;
  const wide = $("sheet").attachShadow({ mode: "open" }), host = el("div", { id: "cv-print" }); document.body.append(host); const paper = host.attachShadow({ mode: "open" }), page = el("style", { textContent: "@page{size:A4;margin:0}" }); document.head.append(page);
  const list = (s) => s.split(/[,،;\n]+/).map((x) => x.trim()).filter(Boolean), web = (u) => /^https?:\/\//i.test(u) ? u : "https://" + u, div = (c, ...k) => el("div", { className: c }, ...k);
  function lines(t) { const L = t.split("\n").map((x) => x.replace(/^\s*[-•*–]\s+/, "").trim()).filter(Boolean); return !L.length ? null : L.length === 1 ? el("p", { className: "x", textContent: L[0] }) : el("ul", {}, ...L.map((x) => el("li", { textContent: x }))); }

  function build() {
    const W = WORD[D.lang], v = (k) => D[k].trim(), two = D.look === "two", full = (k) => D[k].filter((r) => PART[k].some(([q]) => r[q].trim() && !(k === "info" && q === "a"))), sec = (k, ...kids) => el("section", {}, el("h2", { textContent: W[k] }), ...kids);
    const contact = () => { const c = div("ct"); if (v("phone")) c.append(el("a", { href: "tel:" + CLEAN(v("phone")), textContent: v("phone") })); if (v("email")) c.append(el("a", { href: "mailto:" + v("email"), textContent: v("email") })); if (v("place")) c.append(el("span", { textContent: v("place") })); if (v("link")) c.append(el("a", { href: web(v("link")), textContent: v("link").replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "") })); return c.childNodes.length ? c : null; };
    const jobs = (k) => full(k).length ? sec(k, ...full(k).map((r) => { const sub = [r.b, r.c].map((x) => (x || "").trim()).filter(Boolean).join(k === "study" ? " · " : ", "); return div("i", div("t", el("h3", { textContent: r.a.trim() || sub }), r.d.trim() ? el("span", { className: "d", textContent: r.d.trim() }) : null), r.a.trim() && sub ? el("p", { className: "o", textContent: sub }) : null, r.t ? lines(r.t) : null); })) : null;
    const S = {
      about: v("about") ? sec("about", el("p", { className: "pre", textContent: v("about") })) : null, work: jobs("work"), study: jobs("study"), extra: jobs("extra"), skills: list(D.skills).length ? sec("skills", two ? el("ul", {}, ...list(D.skills).map((x) => el("li", { textContent: x }))) : el("p", { className: "short", textContent: list(D.skills).join(" · ") })) : null, langs: v("langs") ? sec("langs", ...(two ? list(D.langs).map((x) => el("p", { textContent: x })) : [el("p", { className: "short", textContent: v("langs") })])) : null,
      info: full("info").length ? sec("info", div("kv", ...full("info").flatMap((r) => [el("span", { textContent: r.a.trim() }), el(two ? "b" : "div", { textContent: r.b.trim() })]))) : null, refs: full("refs").length ? sec("refs", div("rf", ...full("refs").map((r) => div("", el("h3", { textContent: r.a.trim() }), ...[r.b, r.c, r.d].filter((x) => x.trim()).map((x) => el("p", { textContent: x.trim() })))))) : null
    };
    const mid = D.first ? [S.study, S.work] : [S.work, S.study], td = el("td"), name = div("", el("h1", { textContent: v("name") }), v("job") ? el("p", { className: "j", textContent: v("job") }) : null), pic = () => D.photo ? el("img", { src: D.photo, alt: "" }) : null, any = v("name") || v("job") || contact() || D.photo || Object.values(S).some(Boolean);
    if (!any) td.append(el("p", { className: "no", textContent: tr("Your CV shows here while you type.") })); else if (two) { const c = contact(); td.append(div("head", name), div("cols", div("side", ...[pic(), c && sec("contact", c), S.skills, S.langs, S.info].filter(Boolean)), div("main", ...[S.about, ...mid, S.extra, S.refs].filter(Boolean)))); } else { const c = contact(); if (c) name.append(c); td.append(div("head", ...[name, pic()].filter(Boolean)), ...[S.about, ...mid, S.skills, S.extra, S.langs, S.info, S.refs].filter(Boolean)); }
    /* The head and foot of a table come back on every printed page. That gives each page its white edge without the date and address that browsers print there. */
    const gap = (t) => el(t, {}, el("tr", {}, el("td"))), root = div("p " + D.look + (D.photo ? " ph" : ""), el("table", {}, gap("thead"), el("tbody", {}, el("tr", {}, td)), gap("tfoot"))), serif = D.look === "classic"; root.lang = D.lang; root.style.setProperty("--s", D.size + "pt"); root.style.setProperty("--c", D.color); root.style.setProperty("--f", serif ? '"Noto Serif","Noto Serif Bengali",Georgia,serif' : '"Noto Sans","Noto Sans Bengali",Arial,sans-serif'); return { root, any };
  }
  const CLEAN = (s) => s.replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6).replace(/[^\d+]/g, "");
  let ready = false; const MM = 96 / 25.4;
  function draw() { const a = build(), b = build(); ready = !!a.any; wide.replaceChildren(el("style", { textContent: CSS }), a.root); paper.replaceChildren(el("style", { textContent: CSS }), b.root); fit(); }
  function fit() { const r = wide.querySelector(".p"); if (!r) return; const h = r.offsetHeight, k = $("view").clientWidth / (210 * MM), n = Math.max(1, Math.ceil((h - 24 * MM - 2) / (273 * MM))); $("sheet").style.transform = "scale(" + k + ")"; $("view").style.height = Math.max(h, 297 * MM) * k + "px"; $("how").textContent = !ready ? "" : (n === 1 ? tr("Fits on 1 page.") : tr("About {0} pages.", n)) + " " + tr("In the print window choose “Save as PDF”."); }
  new ResizeObserver(fit).observe($("view")); if (document.fonts) document.fonts.addEventListener("loadingdone", fit);

  /* The title of the page becomes the name of the PDF */
  const title = document.title; window.addEventListener("beforeprint", () => { if (ready) document.title = (D.name.trim() || "My").replace(/[\\/:*?"<>|]+/g, " ") + " - CV"; }); window.addEventListener("afterprint", () => { document.title = title; });
  $("pdf").onclick = async () => { if (!ready) { PK.msg($("msg"), tr("Fill in your name first."), "err"); $("name").focus(); return; } PK.msg($("msg"), ""); try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* print with what is there */ } window.print(); };

  /* "Clear all" and the example can be taken back, because they replace everything */
  const swap = (b, now) => { const w = b.textContent, old = D; D = clean(now); fill(); change(); b.textContent = tr("Undo"); const was = b.onclick, end = () => { b.textContent = w; b.onclick = was; }, t = setTimeout(end, 8000); b.onclick = () => { clearTimeout(t); D = old; fill(); change(); end(); }; };
  $("demo").onclick = () => swap($("demo"), Object.assign({}, DEMO, { look: D.look, size: D.size, color: D.color })); $("wipe").onclick = () => swap($("wipe"), {});
  $("save").onclick = () => PK.download(new Blob([JSON.stringify(D, null, 1)], { type: "application/json" }), "my-cv-data.json"); $("load").onclick = () => $("data").click();
  $("data").onchange = async () => { const f = $("data").files[0]; $("data").value = ""; if (!f) return; try { const o = JSON.parse(await f.text()); if (!o || !Array.isArray(o.work)) throw 0; D = clean(o); fill(); change(); PK.msg($("msg"), tr("Your CV is open."), "ok"); } catch (e) { PK.msg($("msg"), tr("This is not a data file from this tool."), "err"); } };
  fill(); draw();
})();
