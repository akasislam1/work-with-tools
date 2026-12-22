"use strict";
(function () {
  const { $, el } = PK, KEY = "wt_email_signature", TEXT = ["name", "job", "org", "dept", "phone", "wa", "mail", "web", "addr", "pic", "fb", "li", "ig", "yt", "x", "gh", "cta", "ctaUrl", "note"];
  const look = PK.seg($("look"), make), app = PK.seg($("app"), how), DEMO = { name: "Rahim Uddin", job: "Sales Manager", org: "Example Ltd.", phone: "+880 1712 345678", mail: "rahim@example.com", web: "example.com" };
  const SOCIAL = [["fb", "Facebook", "facebook.com/"], ["li", "LinkedIn", "linkedin.com/in/"], ["ig", "Instagram", "instagram.com/"], ["yt", "YouTube", "youtube.com/@"], ["x", "X", "x.com/"], ["gh", "GitHub", "github.com/"]];
  const HOW = {
    gmail: ["Press Copy signature.", "In Gmail on a computer, open Settings (the gear), then See all settings.", "Under General, find Signature and press Create new.", "Paste with Ctrl+V.", "Choose it for new emails and for replies, then press Save Changes at the bottom."],
    outlook: ["Press Copy signature.", "In Outlook, open Settings, then Accounts and Signatures. In older versions: File, Options, Mail, Signatures.", "Make a new signature and paste with Ctrl+V.", "Choose it for new messages and for replies, then save."],
    apple: ["Press Copy signature.", "In Mail on a Mac, open Settings, then Signatures.", "Press + and turn off “Always match my default message font”.", "Paste with Command+V. Pictures may only show once you write an email."]
  };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const web = (s) => /^https?:\/\//i.test(s) ? s : /^[a-z][a-z\d+.-]*:/i.test(s) && !/^[\w.-]+:\d/.test(s) ? "" : "https://" + s;
  const tel = (s) => s.replace(/[০-৯]/g, (c) => c.charCodeAt(0) - 0x9e6).replace(/[^\d+]/g, "");
  let size = null, tried = "", demo = true;

  function html() {
    const typed = {}; TEXT.forEach((k) => { typed[k] = $(k).value.trim(); }); demo = !TEXT.some((k) => typed[k]); const d = demo ? Object.assign({}, typed, DEMO) : typed;
    const c = $("ink").value, font = $("font").value.replace(/"/g, "'"), v = look.get(), base = "font-family:" + font + ";", a = (href, t, s) => href ? '<a href="' + esc(href) + '" style="color:' + (s || "#444444") + ';text-decoration:none">' + esc(t) + "</a>" : esc(t);
    const row = (h, s) => '<tr><td style="' + base + "font-size:13px;line-height:19px;color:#444444;padding:0;" + (s || "") + '">' + h + "</td></tr>", tag = (t) => '<span style="color:' + c + ';font-weight:bold">' + t + "</span>&nbsp;", rows = [];
    if (d.name) rows.push(row(esc(d.name), "font-size:18px;line-height:24px;font-weight:bold;color:" + (v === "plain" ? "#222222" : c) + ";"));
    const work = [d.job, d.dept].filter(Boolean).map(esc).join(", "); if (work || d.org) rows.push(row([work, d.org && "<b>" + esc(d.org) + "</b>"].filter(Boolean).join(" | ")));
    const wa = tel(d.wa).replace(/^\+|^00/, ""), phones = [d.phone && tag("T") + a("tel:" + tel(d.phone), d.phone), d.wa && tag("WhatsApp") + a(/^0/.test(wa) ? "" : "https://wa.me/" + wa, d.wa)].filter(Boolean), nets = [d.mail && tag("E") + a("mailto:" + d.mail, d.mail), d.web && tag("W") + a(web(d.web), d.web.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))].filter(Boolean);
    const first = rows.length; if (v === "stack") phones.concat(nets).forEach((x) => rows.push(row(x))); else [phones, nets].forEach((x) => { if (x.length) rows.push(row(x.join(" &nbsp; "))); }); if (d.addr) rows.push(row(tag("A") + esc(d.addr))); if (rows.length > first && first) rows[first] = rows[first].replace("padding:0;", "padding:8px 0 0 0;");
    const soc = SOCIAL.filter((s) => d[s[0]]).map(([k, n, home]) => a(web(/\/|\.(?:com|be|me|net)$/i.test(d[k]) ? d[k] : home + d[k].replace(/^@/, "")), n, c)); if (soc.length) rows.push(row(soc.join(' <span style="color:#bbbbbb">|</span> '), "padding:8px 0 0 0;font-weight:bold;"));
    if (d.cta && d.ctaUrl && web(d.ctaUrl)) rows.push(row('<table cellpadding="0" cellspacing="0" border="0" role="presentation"><tr><td bgcolor="' + c + '" style="' + base + "background:" + c + ';border-radius:6px;padding:8px 16px;font-size:13px;font-weight:bold"><a href="' + esc(web(d.ctaUrl)) + '" style="color:' + (light(c) ? "#111111" : "#ffffff") + ';text-decoration:none">' + esc(d.cta) + "</a></td></tr></table>", "padding:12px 0 0 0;"));
    const list = '<table cellpadding="0" cellspacing="0" border="0" role="presentation">' + rows.join("") + "</table>", pic = web(d.pic), k = size && d.pic ? Math.min(90 / size[0], 90 / size[1]) : 0, round = $("round").checked && k && Math.abs(size[0] / size[1] - 1) < .05;
    const img = k && pic ? '<img src="' + esc(pic) + '" width="' + Math.round(size[0] * k) + '" height="' + Math.round(size[1] * k) + '" alt="' + esc(d.name || d.org) + '" style="display:block;border:0;' + (round ? "border-radius:50%;" : "") + '">' : "";
    let out = v === "stack" || v === "plain" ? (img ? '<tr><td style="padding:0 0 10px 0">' + img + "</td></tr>" : "") + "<tr><td>" + list + "</td></tr>" : "<tr>" + (img ? '<td valign="top" style="padding:0 16px 0 0">' + img + "</td>" : "") + '<td valign="top" style="' + (v === "line" ? "border-left:3px solid " + c + ";padding:0 0 0 16px" : "padding:0") + '">' + list + "</td></tr>";
    if (d.note) out += '<tr><td colspan="2" style="' + base + 'font-size:11px;line-height:15px;color:#888888;padding:12px 0 0 0">' + esc(d.note) + "</td></tr>"; return '<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="' + base + '">' + out + "</table>";
  }
  const light = (c) => [1, 3, 5].reduce((s, i, k) => s + parseInt(c.slice(i, i + 2), 16) * [.299, .587, .114][k], 0) > 170;
  function photo() {
    const p = $("pic").value.trim(), n = $("picNote"), u = p && web(p); if (p === tried) return; tried = p; size = null; n.style.color = ""; n.textContent = "It must be a picture that is already online. A picture from your computer would not reach the people you write to."; if (!u) return;
    const im = new Image(); im.onload = () => { if (tried !== p) return; size = [im.naturalWidth || 90, im.naturalHeight || 90]; n.textContent = "The picture works." + ($("round").checked && Math.abs(size[0] / size[1] - 1) >= .05 ? " It is not square, so it is not made round." : ""); make(); }; im.onerror = () => { if (tried !== p) return; n.style.color = "#a32024"; n.textContent = "This link does not open as a picture, so it is left out."; make(); }; im.src = u;
  }
  function make() {
    const h = html(); $("view").innerHTML = h; $("copy").disabled = $("code").disabled = $("save").disabled = demo; $("info").textContent = demo ? "This is an example. Fill in your details on the form." : h.length > 10000 ? "Careful: this is " + TK.num(h.length) + " characters. Gmail allows 10,000." : /^0/.test(tel($("wa").value)) ? "Write the WhatsApp number with its country code, such as +880, so its link works." : "";
    try { if (demo) localStorage.removeItem(KEY); else { const s = { look: look.get(), ink: $("ink").value, font: $("font").value, round: $("round").checked }; TEXT.forEach((k) => { s[k] = $(k).value; }); localStorage.setItem(KEY, JSON.stringify(s)); } } catch (e) { /* private window */ }
  }
  function how() { $("how").textContent = ""; HOW[app.get()].forEach((t) => $("how").append(el("li", { textContent: t }))); }
  const say = (b, t) => { const w = b.dataset.w = b.dataset.w || b.textContent; b.textContent = t; setTimeout(() => { b.textContent = w; }, 1800); };
  /* Copies the design itself, not its code, so it can be pasted into the signature box */
  async function rich() {
    const h = html(); try { await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([h], { type: "text/html" }), "text/plain": new Blob([$("view").innerText], { type: "text/plain" }) })]); return true; } catch (e) { /* older browsers */ }
    const r = document.createRange(), s = getSelection(); r.selectNodeContents($("view")); s.removeAllRanges(); s.addRange(r); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* no */ } s.removeAllRanges(); return ok;
  }
  $("copy").onclick = async () => say($("copy"), await rich() ? "Copied. Now paste it" : "Could not copy"); $("code").onclick = async () => say($("code"), await TK.copy(html()) ? "Copied" : "Could not copy");
  $("save").onclick = () => PK.download(new Blob(['<!DOCTYPE html><html><head><meta charset="utf-8"><title>Email signature</title></head><body>' + html() + "</body></html>"], { type: "text/html" }), "email-signature.html");
  $("clear").onclick = () => { TEXT.forEach((k) => { $(k).value = ""; }); photo(); make(); $("name").focus(); };
  $("view").addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); });
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s) { TEXT.forEach((k) => { $(k).value = s[k] || ""; }); if (s.look) look.set(s.look); if (/^#[\da-f]{6}$/i.test(s.ink)) $("ink").value = s.ink; if (s.font) $("font").value = s.font; if (!$("font").value) $("font").selectedIndex = 0; $("round").checked = s.round !== false; } } catch (e) { /* nothing saved */ }
  TEXT.forEach((k) => $(k).addEventListener("input", make)); $("pic").addEventListener("input", PK.debounce(photo, 400)); ["ink", "font", "round"].forEach((k) => $(k).addEventListener("input", () => { make(); })); how(); photo(); make();
})();
