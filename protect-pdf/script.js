"use strict";
(function () {
  const { $ } = PK;
  const LIB = "https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/dist/";
  const S = { items: [], busy: false };
  const mode = PK.seg($("mode"), () => { S.items.forEach((i) => { i.out = null; i.err = ""; }); $("pw").value = $("pw2").value = ""; PK.msg($("msg")); paint(); });
  const locking = () => mode.get() === "lock";

  /* qpdf does the work. It runs in a worker, so the page does not freeze on a large file, and each file gets a fresh copy. */
  const WORKER = "let load;onmessage=async(e)=>{const{lib,bytes,jobs}=e.data;try{if(!load){importScripts(lib+'qpdf.js');load=true}" +
    "const q=await Module({locateFile:()=>lib+'qpdf.wasm',noInitialRun:true});q.FS.writeFile('/in.pdf',new Uint8Array(bytes));" +
    "const codes=jobs.map((a)=>{try{return q.callMain(a)||0}catch(x){return typeof x.status==='number'?x.status:99}});" +
    "let out=null;try{out=q.FS.readFile('/out.pdf')}catch(x){}postMessage({codes,out},out?[out.buffer]:[])}catch(x){postMessage({fail:String(x&&x.message||x)})}}";
  function qpdf(bytes, jobs) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" })), w = new Worker(url);
      const done = () => { w.terminate(); URL.revokeObjectURL(url); };
      w.onmessage = (e) => { done(); if (e.data.fail) { console.warn(e.data.fail); no(new Error("The PDF part of this tool could not start. Check your internet connection and try again.")); } else ok(e.data); };
      w.onerror = (e) => { done(); console.warn(e.message); no(new Error("Something went wrong with this PDF. It may be too large for this device.")); };
      w.postMessage({ lib: LIB, bytes, jobs }, [bytes]);
    });
  }

  function has(b, text) { // is this text somewhere in the file?
    const t = Array.from(text, (c) => c.charCodeAt(0));
    for (let i = b.indexOf(t[0]); i >= 0; i = b.indexOf(t[0], i + 1)) { let k = 1; while (k < t.length && b[i + k] === t[k]) k++; if (k === t.length) return true; }
    return false;
  }
  function randomKey() { return Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => v.toString(16).padStart(2, "0")).join(""); }

  /* The owner password is random: without it a reader keeps to the limits below, and nobody needs to know it */
  async function lock(it, pw) {
    const a = ["--encrypt", "--user-password=" + pw, "--owner-password=" + randomKey(), "--bits=256"];
    if (!$("print").checked) a.push("--print=none");
    if (!$("copy").checked) a.push("--extract=n");
    if (!$("edit").checked) a.push("--modify=none");
    a.push("--", "/in.pdf", "/out.pdf");
    const r = await qpdf(await it.file.arrayBuffer(), [a, ["--password=" + pw, "--is-encrypted", "/out.pdf"]]); // the second job opens the new file again to be sure
    if ((r.codes[0] !== 0 && r.codes[0] !== 3) || r.codes[1] !== 0 || !r.out) throw new Error("This PDF could not be protected. The file may be damaged.");
    return r.out;
  }
  async function unlock(it, pw) {
    const r = await qpdf(await it.file.arrayBuffer(), [["--password=" + pw, "--decrypt", "/in.pdf", "/out.pdf"]]);
    if ((r.codes[0] !== 0 && r.codes[0] !== 3) || !r.out) throw new Error("That password does not open this PDF. Check capital letters and try again.");
    return r.out;
  }

  const stop = (it) => locking() ? (it.enc ? "Already has a password. Remove it first." : "") : (it.enc ? "" : "This PDF has no password.");
  const outName = (it) => PK.baseName(it.file.name) + (locking() ? "-protected.pdf" : "-unlocked.pdf");
  function paint() {
    const L = locking(), n = S.items.length, ready = S.items.filter((i) => !stop(i)), made = ready.filter((i) => i.out);
    $("work").hidden = !n; $("againBox").hidden = $("permBox").hidden = !L;
    $("pwLbl").textContent = L ? "New password" : "Password of this PDF";
    $("foot").textContent = L ? "Write the password down. It cannot be recovered, not even by us." : "Only remove a password from files you are allowed to open.";
    const v = $("pw").value; $("pwNote").textContent = L && v ? (v.length < 8 ? "Short. Use 12 or more characters for private papers." : v.length < 12 ? "Fair. Longer is safer." : "Good length.") : "";
    $("run").textContent = S.busy ? "Working…" : (L ? "Protect" : "Unlock") + (ready.length > 1 ? " " + ready.length + " PDFs" : " PDF"); $("run").disabled = S.busy || !ready.length;
    S.items.forEach((it) => {
      const s = stop(it), t = it.err || s;
      it.mt.className = "mt" + (t ? " err" : it.out ? " ok" : ""); it.mt.textContent = t || (it.now ? "Working…" : it.out ? (L ? "Protected · " : "Unlocked · ") + PK.fmtSize(it.out.size) : PK.fmtSize(it.file.size));
      it.dl.hidden = !it.out;
    });
    return made;
  }

  async function add(files) {
    if (S.busy) return; let bad = 0; PK.msg($("msg"));
    for (const file of files) {
      let b; try { b = new Uint8Array(await file.arrayBuffer()); } catch (e) { bad++; continue; }
      if (!has(b.subarray(0, 1024), "%PDF-")) { bad++; continue; }
      const it = { file, enc: has(b, "/Encrypt"), out: null, err: "", mt: PK.el("div") };
      it.dl = PK.el("button", { type: "button", className: "pk-btn sm", textContent: "Download", ariaLabel: "Download " + file.name, onclick: () => PK.download(it.out, outName(it)) });
      it.li = PK.el("li", { className: "pk-item" }, PK.el("div", { className: "tx" }, PK.el("div", { className: "nm", textContent: file.name, title: file.name }), it.mt), it.dl,
        PK.el("button", { type: "button", className: "pk-x", textContent: "×", ariaLabel: "Remove " + file.name, onclick: () => { if (S.busy) return; S.items = S.items.filter((x) => x !== it); it.li.remove(); paint(); } }));
      $("list").append(it.li); S.items.push(it);
    }
    if (bad) PK.msg($("msg"), bad + (bad === 1 ? " file is not a PDF and was" : " files are not PDFs and were") + " skipped.", "err");
    // only locked files were added: switch to the side that can do something with them
    if (locking() && S.items.length && S.items.every((i) => i.enc)) { mode.set("unlock"); PK.msg($("msg"), "This PDF already has a password, so you can remove it here."); }
    paint(); if (S.items.length) $("pw").focus({ preventScroll: true });
  }

  $("form").addEventListener("submit", async (e) => {
    e.preventDefault(); if (S.busy) return; const pw = $("pw").value, L = locking(), warn = (t, f) => { PK.msg($("msg"), t, "err"); $(f).focus(); };
    if (!pw) return warn("Type the password first.", "pw");
    if (new TextEncoder().encode(pw).length > 120) return warn("This password is too long. Use up to 120 letters, or 40 in Bangla.", "pw");
    if (L && pw !== $("pw2").value) return warn("The two passwords are not the same.", "pw2");
    const todo = S.items.filter((i) => !stop(i)); if (!todo.length) return;
    S.busy = true; PK.msg($("msg")); todo.forEach((i) => { i.out = null; i.err = ""; });
    for (const it of todo) {
      it.now = true; paint();
      try { it.out = new Blob([L ? await lock(it, pw) : await unlock(it, pw)], { type: "application/pdf" }); } catch (x) { it.err = x.message; }
      it.now = false;
    }
    S.busy = false; const made = paint(), failed = todo.length - made.length;
    try { if (made.length === 1) PK.download(made[0].out, outName(made[0])); else if (made.length) await PK.zip(made.map((i) => ({ name: outName(i), blob: i.out })), L ? "protected-pdfs.zip" : "unlocked-pdfs.zip"); }
    catch (x) { return PK.msg($("msg"), x.message, "err"); }
    if (failed) PK.msg($("msg"), todo.length === 1 ? todo[0].err : failed + " of " + todo.length + " files did not work. See the list.", "err");
    else PK.msg($("msg"), L ? "Done. The new file opens only with your password." : "Done. The new file opens without a password.", "ok");
  });
  $("show").addEventListener("click", () => {
    const on = $("pw").type === "password"; $("pw").type = $("pw2").type = on ? "text" : "password"; $("show").textContent = on ? "Hide" : "Show"; $("show").setAttribute("aria-pressed", on);
  });
  $("pw").addEventListener("input", paint);
  $("clear").addEventListener("click", () => { if (S.busy) return; S.items = []; $("list").replaceChildren(); $("pw").value = $("pw2").value = ""; PK.msg($("msg")); paint(); });
  if (location.hash === "#unlock") mode.set("unlock");
  PK.picker({ zone: $("drop"), input: $("file"), paste: false, onFiles: add });
  paint();
})();
