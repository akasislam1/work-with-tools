/* =====================================================================
   Invoice & Quotation Maker – Work With Tools  (/invoice-maker/)
   Runs fully in the browser. Data is kept in this browser's localStorage.
   ===================================================================== */
(function () {
  "use strict";

  /* site.js checks every file picked on a tool page against the free daily
     limit. A logo or signature is not a "file to process", so by default this
     tool keeps those uploads out of the count. Set to true to count them. */
  var COUNT_UPLOADS_TOWARD_FREE_LIMIT = false;

  var CDN = {
    h2c: "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
    jspdf: "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"
  };

  /* ------------------------------------------------------------------ *
   * Helpers
   * ------------------------------------------------------------------ */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5); }
  function num(v) { if (typeof v === "number") return isFinite(v) ? v : 0; var s = String(v == null ? "" : v).trim().replace(/[,\s]/g, "").replace(/[০-৯]/g, function (d) { return "০১২৩৪৫৬৭৮৯".indexOf(d); }); var n = parseFloat(s); return isFinite(n) ? n : 0; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n, l) { n = String(n); while (n.length < (l || 2)) n = "0" + n; return n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(iso, n) { var p = String(iso).split("-").map(Number); if (!p[0]) return ""; var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + Number(n))); return d.toISOString().slice(0, 10); }
  function round(x, d) { var f = Math.pow(10, d); return Math.round((x + (x >= 0 ? 1 : -1) * 1e-9) * f) / f; }
  function getPath(o, p) { return p.split(".").reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function setPath(o, p, v) { var ks = p.split("."), last = ks.pop(); var t = ks.reduce(function (a, k) { if (a[k] == null || typeof a[k] !== "object") a[k] = {}; return a[k]; }, o); t[last] = v; }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }
  function safeName(s) { return String(s || "").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "document"; }
  var BN_D = "০১২৩৪৫৬৭৮৯";
  function toBn(s) { return String(s).replace(/[0-9]/g, function (d) { return BN_D[d]; }); }

  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Your browser storage is full. Remove some saved documents or use a smaller logo.", "error"); return false; } }
  };
  var K = { cur: "wti_current", docs: "wti_docs", clients: "wti_clients", products: "wti_products", profile: "wti_profile", counters: "wti_counters" };

  /* ------------------------------------------------------------------ *
   * Reference data
   * ------------------------------------------------------------------ */
  var TYPES = {
    invoice:   { name: "Invoice",          prefix: "INV-",  date2: "due",      party: "billTo",       paid: true,  hi: "balance" },
    quotation: { name: "Quotation",        prefix: "QT-",   date2: "valid",    party: "quoteFor",     hi: "total" },
    estimate:  { name: "Estimate",         prefix: "EST-",  date2: "valid",    party: "quoteFor",     hi: "total" },
    proforma:  { name: "Proforma",         prefix: "PI-",   date2: "valid",    party: "billTo",       paid: true, hi: "balance" },
    receipt:   { name: "Receipt",          prefix: "RCPT-", date2: null,       party: "receivedFrom", hi: "received" },
    po:        { name: "Purchase order",   prefix: "PO-",   date2: "delivery", party: "vendor",       hi: "total" },
    credit:    { name: "Credit note",      prefix: "CN-",   date2: null,       party: "billTo",       paid: true, hi: "total" },
    challan:   { name: "Delivery challan", prefix: "DC-",   date2: null,       party: "deliverTo",    hi: null }
  };
  var TYPE_ORDER = ["invoice", "quotation", "estimate", "proforma", "receipt", "po", "credit", "challan"];

  // code, symbol, name, major unit, minor unit, decimals, bangla major, bangla minor
  var CURRENCIES = [
    ["BDT", "৳", "Bangladeshi Taka", "Taka", "Poisha", 2, "টাকা", "পয়সা"],
    ["INR", "₹", "Indian Rupee", "Rupees", "Paise", 2, "রুপি", "পয়সা"],
    ["USD", "$", "US Dollar", "Dollars", "Cents", 2, "ডলার", "সেন্ট"],
    ["EUR", "€", "Euro", "Euros", "Cents", 2, "ইউরো", "সেন্ট"],
    ["GBP", "£", "British Pound", "Pounds", "Pence", 2, "পাউন্ড", "পেন্স"],
    ["AED", "AED", "UAE Dirham", "Dirhams", "Fils", 2, "দিরহাম", "ফিলস"],
    ["SAR", "SAR", "Saudi Riyal", "Riyals", "Halalas", 2, "রিয়াল", "হালালা"],
    ["QAR", "QAR", "Qatari Riyal", "Riyals", "Dirhams", 2, "রিয়াল", "দিরহাম"],
    ["KWD", "KD", "Kuwaiti Dinar", "Dinars", "Fils", 3, "দিনার", "ফিলস"],
    ["OMR", "OMR", "Omani Rial", "Rials", "Baisa", 3, "রিয়াল", "বাইসা"],
    ["BHD", "BD", "Bahraini Dinar", "Dinars", "Fils", 3, "দিনার", "ফিলস"],
    ["MYR", "RM", "Malaysian Ringgit", "Ringgit", "Sen", 2, "রিঙ্গিত", "সেন"],
    ["SGD", "S$", "Singapore Dollar", "Dollars", "Cents", 2, "ডলার", "সেন্ট"],
    ["PKR", "Rs", "Pakistani Rupee", "Rupees", "Paisa", 2, "রুপি", "পয়সা"],
    ["NPR", "Rs", "Nepalese Rupee", "Rupees", "Paisa", 2, "রুপি", "পয়সা"],
    ["LKR", "Rs", "Sri Lankan Rupee", "Rupees", "Cents", 2, "রুপি", "সেন্ট"],
    ["CAD", "C$", "Canadian Dollar", "Dollars", "Cents", 2, "ডলার", "সেন্ট"],
    ["AUD", "A$", "Australian Dollar", "Dollars", "Cents", 2, "ডলার", "সেন্ট"],
    ["NZD", "NZ$", "New Zealand Dollar", "Dollars", "Cents", 2, "ডলার", "সেন্ট"],
    ["JPY", "¥", "Japanese Yen", "Yen", "", 0, "ইয়েন", ""],
    ["CNY", "¥", "Chinese Yuan", "Yuan", "Fen", 2, "ইউয়ান", "ফেন"],
    ["HKD", "HK$", "Hong Kong Dollar", "Dollars", "Cents", 2, "ডলার", "সেন্ট"],
    ["KRW", "₩", "South Korean Won", "Won", "", 0, "ওন", ""],
    ["THB", "฿", "Thai Baht", "Baht", "Satang", 2, "বাট", "সাতাং"],
    ["IDR", "Rp", "Indonesian Rupiah", "Rupiah", "Sen", 0, "রুপিয়া", "সেন"],
    ["PHP", "₱", "Philippine Peso", "Pesos", "Centavos", 2, "পেসো", "সেন্টাভো"],
    ["VND", "₫", "Vietnamese Dong", "Dong", "", 0, "ডং", ""],
    ["TRY", "₺", "Turkish Lira", "Lira", "Kurus", 2, "লিরা", "কুরুস"],
    ["ZAR", "R", "South African Rand", "Rand", "Cents", 2, "র‍্যান্ড", "সেন্ট"],
    ["NGN", "₦", "Nigerian Naira", "Naira", "Kobo", 2, "নায়রা", "কোবো"],
    ["KES", "KSh", "Kenyan Shilling", "Shillings", "Cents", 2, "শিলিং", "সেন্ট"],
    ["EGP", "E£", "Egyptian Pound", "Pounds", "Piastres", 2, "পাউন্ড", "পিয়াস্ত্র"],
    ["CHF", "CHF", "Swiss Franc", "Francs", "Rappen", 2, "ফ্রাঁ", "রাপেন"],
    ["SEK", "kr", "Swedish Krona", "Kronor", "Ore", 2, "ক্রোনা", "ওরে"],
    ["NOK", "kr", "Norwegian Krone", "Kroner", "Ore", 2, "ক্রোন", "ওরে"],
    ["DKK", "kr", "Danish Krone", "Kroner", "Ore", 2, "ক্রোন", "ওরে"],
    ["PLN", "zł", "Polish Zloty", "Zloty", "Groszy", 2, "জ্লোটি", "গ্রোশ"],
    ["BRL", "R$", "Brazilian Real", "Reais", "Centavos", 2, "রিয়াল", "সেন্টাভো"],
    ["MXN", "MX$", "Mexican Peso", "Pesos", "Centavos", 2, "পেসো", "সেন্টাভো"],
    ["RUB", "₽", "Russian Ruble", "Rubles", "Kopecks", 2, "রুবল", "কোপেক"]
  ];
  var CUR = {};
  CURRENCIES.forEach(function (c) { CUR[c[0]] = { code: c[0], sym: c[1], name: c[2], major: c[3], minor: c[4], dec: c[5], bnMajor: c[6], bnMinor: c[7] }; });
  var SOUTH_ASIA = { BDT: 1, INR: 1, PKR: 1, NPR: 1, LKR: 1 };

  var PAPER = { A4: { w: 794, h: 1123, fmt: "a4" }, Letter: { w: 816, h: 1056, fmt: "letter" } };
  var TEMPLATES = [["modern", "Modern"], ["classic", "Classic"], ["minimal", "Minimal"], ["bold", "Bold"], ["corporate", "Corporate"], ["elegant", "Elegant"], ["compact", "Compact"]];
  var ACCENTS = ["#1f4bd8", "#0e7490", "#0f766e", "#15803d", "#7c3aed", "#be185d", "#dc2626", "#ea580c", "#b45309", "#0c1a3a", "#334155"];
  var FONTS = ["Instrument Sans", "Inter", "Poppins", "Roboto", "Lora", "Merriweather", "Playfair Display", "IBM Plex Mono", "Hind Siliguri"];

  var TAX_PRESETS = [
    ["VAT 15% (Bangladesh)", "single", [["VAT", 15]]],
    ["VAT 5% (BD)", "single", [["VAT", 5]]],
    ["GST 18% (CGST + SGST)", "multi", [["CGST", 9], ["SGST", 9]]],
    ["IGST 18%", "single", [["IGST", 18]]],
    ["VAT 5% (UAE)", "single", [["VAT", 5]]],
    ["VAT 15% (KSA)", "single", [["VAT", 15]]],
    ["VAT 20% (UK)", "single", [["VAT", 20]]],
    ["GST 10% (AU)", "single", [["GST", 10]]]
  ];

  /* Labels printed on the document. Every one can be renamed in Design → Rename labels. */
  var L = {
    en: {
      t_invoice: "Invoice", t_quotation: "Quotation", t_estimate: "Estimate", t_proforma: "Proforma Invoice", t_receipt: "Payment Receipt",
      t_po: "Purchase Order", t_credit: "Credit Note", t_challan: "Delivery Challan",
      billTo: "Bill To", quoteFor: "Quotation For", receivedFrom: "Received From", vendor: "Vendor", deliverTo: "Deliver To", shipTo: "Ship To",
      no: "No.", date: "Date", due: "Due Date", valid: "Valid Until", delivery: "Delivery Date", terms: "Terms", net: "Net {n}", onReceipt: "Due on receipt",
      hNo: "#", hItem: "Item & Description", hSku: "Code", hQty: "Qty", hRate: "Rate", hDisc: "Disc.", hTax: "Tax", hAmount: "Amount",
      subtotal: "Subtotal", discount: "Discount", shipping: "Shipping", adjust: "Adjustment", roundOff: "Round Off", total: "Total",
      paid: "Amount Paid", balance: "Balance Due", received: "Amount Received", inclTax: "Includes {tax}", totalQty: "Total quantity",
      inWords: "Amount in Words", payment: "Payment Details", scan: "Scan to pay", notes: "Notes", termsC: "Terms & Conditions",
      sign: "Authorized Signature", page: "Page", taxId: "Tax ID", only: "Only", and: "and",
      st_paid: "PAID", st_unpaid: "UNPAID", st_overdue: "OVERDUE", st_draft: "DRAFT", st_accepted: "ACCEPTED", st_cancelled: "CANCELLED",
      footer: "Thank you for your business!"
    },
    bn: {
      t_invoice: "ইনভয়েস", t_quotation: "কোটেশন", t_estimate: "এস্টিমেট", t_proforma: "প্রোফর্মা ইনভয়েস", t_receipt: "মানি রিসিপ্ট",
      t_po: "ক্রয় আদেশ", t_credit: "ক্রেডিট নোট", t_challan: "ডেলিভারি চালান",
      billTo: "বিল প্রাপক", quoteFor: "যার জন্য", receivedFrom: "যার কাছ থেকে গৃহীত", vendor: "সরবরাহকারী", deliverTo: "প্রাপক", shipTo: "ডেলিভারি ঠিকানা",
      no: "নং", date: "তারিখ", due: "পরিশোধের শেষ তারিখ", valid: "মেয়াদ", delivery: "ডেলিভারির তারিখ", terms: "শর্ত", net: "{n} দিনের মধ্যে", onReceipt: "প্রাপ্তির সাথে সাথে",
      hNo: "ক্রম", hItem: "পণ্য ও বিবরণ", hSku: "কোড", hQty: "পরিমাণ", hRate: "দর", hDisc: "ছাড়", hTax: "কর", hAmount: "মূল্য",
      subtotal: "উপমোট", discount: "ছাড়", shipping: "ডেলিভারি চার্জ", adjust: "সমন্বয়", roundOff: "রাউন্ড অফ", total: "সর্বমোট",
      paid: "পরিশোধিত", balance: "বকেয়া", received: "গৃহীত অর্থ", inclTax: "{tax} সহ", totalQty: "মোট পরিমাণ",
      inWords: "কথায়", payment: "পেমেন্ট তথ্য", scan: "স্ক্যান করে পেমেন্ট করুন", notes: "নোট", termsC: "শর্তাবলি",
      sign: "অনুমোদিত স্বাক্ষর", page: "পৃষ্ঠা", taxId: "বিআইএন / ভ্যাট নং", only: "মাত্র", and: "",
      st_paid: "পরিশোধিত", st_unpaid: "অপরিশোধিত", st_overdue: "মেয়াদোত্তীর্ণ", st_draft: "খসড়া", st_accepted: "গৃহীত", st_cancelled: "বাতিল",
      footer: "আপনার সাথে ব্যবসা করতে পেরে আমরা আনন্দিত। ধন্যবাদ!"
    }
  };
  var LABEL_GROUPS = [
    ["Titles", ["t_invoice", "t_quotation", "t_estimate", "t_proforma", "t_receipt", "t_po", "t_credit", "t_challan"]],
    ["Parties & dates", ["billTo", "quoteFor", "receivedFrom", "vendor", "deliverTo", "shipTo", "no", "date", "due", "valid", "delivery", "terms", "net", "onReceipt", "taxId"]],
    ["Item table", ["hNo", "hItem", "hSku", "hQty", "hRate", "hDisc", "hTax", "hAmount", "totalQty"]],
    ["Totals", ["subtotal", "discount", "shipping", "adjust", "roundOff", "total", "paid", "balance", "received", "inclTax"]],
    ["Other", ["inWords", "payment", "scan", "notes", "termsC", "sign", "page", "only"]],
    ["Stamps", ["st_paid", "st_unpaid", "st_overdue", "st_draft", "st_accepted", "st_cancelled"]]
  ];

  var MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTH_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MON_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

  /* ------------------------------------------------------------------ *
   * Numbers, money, dates, words
   * ------------------------------------------------------------------ */
  var GROUP_LOCALE = { sa: "en-IN", intl: "en-US", eu: "de-DE", fr: "fr-FR" };
  function dec(s) { var d = parseInt(s.decimals, 10); return isNaN(d) ? 2 : d; }
  function fmtFixed(n, s, d) {
    var str = Math.abs(n).toLocaleString(GROUP_LOCALE[s.grouping] || "en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    str = str.replace(/ | /g, " ");
    if (s.bnDigits) str = toBn(str);
    return (n < 0 && round(Math.abs(n), d) !== 0 ? "-" : "") + str;
  }
  function fmtNum(n, s) { return fmtFixed(round(n, dec(s)), s, dec(s)); }
  function fmtQty(n, s) { var d = Math.abs(n % 1) > 1e-9 ? Math.min(3, (String(round(n, 3)).split(".")[1] || "").length) : 0; return fmtFixed(n, s, d); }
  function fmtPct(n, s) { return fmtQty(n, s); }
  function curSym(s) {
    if (s.currencyDisplay === "none") return "";
    if (s.customSymbol) return s.customSymbol;
    var c = CUR[s.currency] || CUR.USD;
    return s.currencyDisplay === "code" ? c.code : c.sym;
  }
  function money(n, s) {
    var sym = curSym(s), v = round(n, dec(s));
    var body = fmtFixed(Math.abs(v), s, dec(s));
    var sign = v < 0 ? "-" : "";
    if (!sym) return sign + body;
    return sign + sym + (sym.length > 1 || /[a-z]$/i.test(sym) ? " " : "") + body;
  }
  function fmtDate(iso, s) {
    if (!iso) return "";
    var p = String(iso).split("-").map(Number); if (!p[0] || !p[1] || !p[2]) return iso;
    var y = p[0], m = p[1], d = p[2], bn = s.lang === "bn", out;
    switch (s.dateFmt) {
      case "dmy": out = pad(d) + "/" + pad(m) + "/" + y; break;
      case "mdy": out = pad(m) + "/" + pad(d) + "/" + y; break;
      case "iso": out = iso; break;
      case "long": out = bn ? d + " " + MON_BN[m - 1] + ", " + y : MONTH_EN[m - 1] + " " + d + ", " + y; break;
      default: out = bn ? d + " " + MON_BN[m - 1] + " " + y : pad(d) + " " + MON_EN[m - 1] + " " + y;
    }
    return s.bnDigits ? toBn(out) : out;
  }

  var ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  function w99(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : ""); }
  function w999(n) { var h = Math.floor(n / 100), r = n % 100; return (h ? ONES[h] + " Hundred" + (r ? " " : "") : "") + (r ? w99(r) : ""); }
  function wordsIntl(n) {
    if (n === 0) return "Zero";
    var out = [];
    [[1e12, "Trillion"], [1e9, "Billion"], [1e6, "Million"], [1e3, "Thousand"]].forEach(function (x) {
      if (n >= x[0]) { var q = Math.floor(n / x[0]); out.push((q >= 1000 ? wordsIntl(q) : w999(q)) + " " + x[1]); n %= x[0]; }
    });
    if (n) out.push(w999(n));
    return out.join(" ");
  }
  function wordsSA(n) {
    if (n === 0) return "Zero";
    var out = [];
    if (n >= 1e7) { out.push(wordsSA(Math.floor(n / 1e7)) + " Crore"); n %= 1e7; }
    if (n >= 1e5) { out.push(w99(Math.floor(n / 1e5)) + " Lakh"); n %= 1e5; }
    if (n >= 1e3) { out.push(w99(Math.floor(n / 1e3)) + " Thousand"); n %= 1e3; }
    if (n) out.push(w999(n));
    return out.join(" ");
  }
  var BN100 = ("শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই").split(" ");
  function wordsBn(n) {
    if (n === 0) return BN100[0];
    var out = [];
    if (n >= 1e7) { out.push(wordsBn(Math.floor(n / 1e7)) + " কোটি"); n %= 1e7; }
    if (n >= 1e5) { out.push(BN100[Math.floor(n / 1e5)] + " লক্ষ"); n %= 1e5; }
    if (n >= 1e3) { out.push(BN100[Math.floor(n / 1e3)] + " হাজার"); n %= 1e3; }
    if (n >= 100) { out.push(BN100[Math.floor(n / 100)] + "শত"); n %= 100; }
    if (n) out.push(BN100[n]);
    return out.join(" ");
  }
  function amountWords(v, d) {
    var s = d.settings, c = CUR[s.currency] || CUR.USD, dd = dec(s), a = Math.abs(round(v, dd));
    var major = Math.floor(a + 1e-9), minor = Math.round((a - major) * Math.pow(10, dd));
    if (minor >= Math.pow(10, dd)) { major += 1; minor = 0; }
    if (s.lang === "bn") {
      var t = wordsBn(major) + " " + (c.bnMajor || c.major);
      if (minor && c.bnMinor) t += " " + wordsBn(minor) + " " + c.bnMinor;
      return t + " " + lbl("only", d);
    }
    var W = s.wordsSystem === "intl" ? wordsIntl : wordsSA;
    var e = W(major) + " " + c.major;
    if (minor && c.minor) e += " " + lbl("and", d) + " " + W(minor) + " " + c.minor;
    return e + " " + lbl("only", d);
  }

  /* colours */
  function hexRgb(h) { h = String(h || "").replace("#", ""); if (h.length === 3) h = h.split("").map(function (c) { return c + c; }).join(""); var n = parseInt(h, 16); if (isNaN(n) || h.length !== 6) return [31, 75, 216]; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgbHex(a) { return "#" + a.map(function (x) { return pad(Math.round(x).toString(16)); }).join(""); }
  function mix(a, b, t) { var x = hexRgb(a), y = hexRgb(b); return rgbHex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function inkOn(h) { var c = hexRgb(h).map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); var Lm = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; return Lm > .45 ? "#0c1a3a" : "#ffffff"; }

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */
  var state, dirty = false;

  function guessCurrency() {
    var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* ignore */ }
    var map = { "Asia/Dhaka": "BDT", "Asia/Kolkata": "INR", "Asia/Calcutta": "INR", "Asia/Karachi": "PKR", "Asia/Kathmandu": "NPR", "Asia/Colombo": "LKR", "Asia/Dubai": "AED", "Asia/Riyadh": "SAR", "Asia/Qatar": "QAR", "Asia/Kuwait": "KWD", "Asia/Muscat": "OMR", "Asia/Bahrain": "BHD", "Asia/Kuala_Lumpur": "MYR", "Asia/Singapore": "SGD", "Europe/London": "GBP", "Asia/Tokyo": "JPY", "Australia/Sydney": "AUD", "Australia/Melbourne": "AUD", "America/Toronto": "CAD", "Africa/Lagos": "NGN", "Africa/Nairobi": "KES", "Asia/Manila": "PHP", "Asia/Jakarta": "IDR", "Asia/Bangkok": "THB" };
    if (map[tz]) return map[tz];
    if (/^Europe\/(Berlin|Paris|Madrid|Rome|Amsterdam|Brussels|Vienna|Dublin|Lisbon|Helsinki|Athens)/.test(tz)) return "EUR";
    return "USD";
  }
  function defaultSettings() {
    var cur = guessCurrency(), sa = !!SOUTH_ASIA[cur];
    return {
      currency: cur, currencyDisplay: "symbol", customSymbol: "", decimals: String(CUR[cur].dec), grouping: sa ? "sa" : "intl",
      bnDigits: false, lang: "en", template: "modern", accent: "#1f4bd8", font: "Instrument Sans", dateFmt: "dMy",
      wordsSystem: sa ? "sa" : "intl", paper: cur === "USD" || cur === "CAD" || cur === "MXN" ? "Letter" : "A4",
      cols: { num: true, sku: false, disc: false }, hidePrices: false, round: false, showLogo: true, pageNumbers: true,
      remember: true, quality: "std", fitOne: true
    };
  }
  function newItem(p) { return Object.assign({ id: uid(), name: "", desc: "", sku: "", qty: "1", unit: "", rate: "", disc: "", dt: "%", tax: "" }, p || {}); }

  function getCounters() { return LS.get(K.counters, {}); }
  function nextNumber(type) {
    var c = getCounters()[type] || {}, T = TYPES[type];
    return (c.prefix != null ? c.prefix : T.prefix) + pad(c.next || 1, c.len || 4);
  }
  function bumpCounter(type, number) {
    var m = String(number || "").match(/^(.*?)(\d+)(\D*)$/); if (!m || m[3]) return;
    var all = getCounters(), cur = all[type] || {}, n = parseInt(m[2], 10) + 1;
    if (cur.prefix === m[1] && (cur.next || 1) > n) return;
    all[type] = { prefix: m[1], next: n, len: m[2].length };
    LS.set(K.counters, all);
  }

  function defaultDoc(type) {
    type = type || "invoice";
    var p = LS.get(K.profile, null) || {};
    var s = Object.assign(defaultSettings(), clone(p.settings || {}));
    s.cols = Object.assign({ num: true, sku: false, disc: false }, s.cols || {});
    s.hidePrices = type === "challan";
    var d = {
      v: 1, id: uid(), type: type, number: nextNumber(type), numberAuto: true,
      date: todayISO(), date2: "", termsDays: type === "invoice" ? (p.termsDays != null ? p.termsDays : "15") : "", status: "draft",
      from: Object.assign({ logo: "", name: "", address: "", phone: "", email: "", website: "", taxId: "", extra: "" }, clone(p.from || {})),
      to: { name: "", company: "", address: "", phone: "", email: "", taxId: "" },
      ship: { on: false, name: "", address: "" },
      meta: [],
      items: [newItem()],
      tax: p.tax ? clone(p.tax) : { mode: "none", inclusive: false, list: [{ name: "VAT", rate: "15" }] },
      discount: { value: "", type: "%" }, shipping: "", adjust: { label: "", value: "" }, paid: "",
      payment: p.payment || "", qr: Object.assign({ type: "none", value: "", upi: "", name: "" }, clone(p.qr || {})),
      notes: "", terms: (p.termsText && p.termsText[type]) || "",
      sign: Object.assign({ mode: "none", img: "", text: "", name: "", title: "" }, clone(p.sign || {})),
      stamp: "auto", footer: p.footer != null ? p.footer : L[s.lang].footer,
      settings: s, labels: clone(p.labels || {}),
      created: Date.now(), updated: Date.now()
    };
    applyTypeDates(d);
    return d;
  }
  function applyTypeDates(d) {
    var T = TYPES[d.type];
    if (!T.date2) { d.date2 = ""; return; }
    if (d.type === "invoice") { if (d.termsDays !== "" && d.termsDays !== "custom") d.date2 = addDays(d.date, d.termsDays); }
    else if (!d.date2) d.date2 = addDays(d.date, d.type === "po" ? 7 : 15);
  }
  function upgrade(d) {
    var base = defaultDoc(d.type && TYPES[d.type] ? d.type : "invoice");
    var out = Object.assign(base, d);
    ["from", "to", "ship", "tax", "discount", "adjust", "qr", "sign"].forEach(function (k) { out[k] = Object.assign({}, base[k], d[k] || {}); });
    out.settings = Object.assign(defaultSettings(), d.settings || {});
    out.settings.cols = Object.assign({ num: true, sku: false, disc: false }, (d.settings || {}).cols || {});
    out.labels = d.labels || {};
    out.items = (d.items || []).map(function (it) { return newItem(it); });
    if (!out.items.length) out.items.push(newItem());
    out.meta = d.meta || [];
    return out;
  }

  function lbl(key, d) {
    d = d || state;
    var o = d.labels && d.labels[d.settings.lang] && d.labels[d.settings.lang][key];
    if (o) return o;
    var set = L[d.settings.lang] || L.en;
    return set[key] != null ? set[key] : (L.en[key] != null ? L.en[key] : key);
  }

  /* ------------------------------------------------------------------ *
   * Calculation
   * ------------------------------------------------------------------ */
  function calc(d) {
    var s = d.settings, dd = dec(s), hp = s.hidePrices;
    var rows = d.items.map(function (it) {
      var qty = num(it.qty), rate = hp ? 0 : num(it.rate), gross = qty * rate;
      var disc = s.cols.disc && !hp ? (it.dt === "flat" ? num(it.disc) : gross * num(it.disc) / 100) : 0;
      return { it: it, qty: qty, rate: rate, gross: gross, disc: disc, net: round(gross - disc, dd), tax: num(it.tax) };
    });
    var subtotal = rows.reduce(function (a, r) { return a + r.net; }, 0);
    var gd = num(d.discount.value);
    gd = d.discount.type === "flat" ? gd : subtotal * gd / 100;
    gd = round(gd, dd);
    var after = subtotal - gd, ratio = subtotal ? after / subtotal : 0;
    var taxes = [], incl = !!d.tax.inclusive, mode = hp ? "none" : d.tax.mode;
    if (mode === "item") {
      var g = {}, nm = (d.tax.list[0] && d.tax.list[0].name) || "Tax";
      rows.forEach(function (r) { if (!r.tax) return; var base = r.net * ratio; var t = incl ? base - base / (1 + r.tax / 100) : base * r.tax / 100; g[r.tax] = (g[r.tax] || 0) + t; });
      Object.keys(g).map(Number).sort(function (a, b) { return a - b; }).forEach(function (rt) { taxes.push({ name: nm, rate: rt, amount: round(g[rt], dd) }); });
    } else if (mode === "single" || mode === "multi") {
      var list = (mode === "single" ? d.tax.list.slice(0, 1) : d.tax.list).filter(function (t) { return num(t.rate); });
      var R = list.reduce(function (a, t) { return a + num(t.rate); }, 0);
      var baseEx = incl ? after / (1 + R / 100) : after;
      taxes = list.map(function (t) { return { name: t.name || "Tax", rate: num(t.rate), amount: round(baseEx * num(t.rate) / 100, dd) }; });
    }
    var taxTotal = taxes.reduce(function (a, t) { return a + t.amount; }, 0);
    var shipping = hp ? 0 : num(d.shipping), adj = hp ? 0 : num(d.adjust.value);
    var total = round(after + (incl ? 0 : taxTotal) + shipping + adj, dd), roundOff = 0;
    if (s.round && !hp) { var rt2 = Math.round(total); roundOff = round(rt2 - total, dd); total = rt2; }
    var paid = TYPES[d.type].paid ? num(d.paid) : (d.type === "receipt" ? total : 0);
    var qtyTotal = rows.reduce(function (a, r) { return a + r.qty; }, 0);
    return { rows: rows, subtotal: subtotal, gd: gd, after: after, taxes: taxes, taxTotal: taxTotal, incl: incl, shipping: shipping, adj: adj, roundOff: roundOff, total: total, paid: paid, balance: round(total - paid, dd), qtyTotal: qtyTotal };
  }

  /* ------------------------------------------------------------------ *
   * QR code
   * ------------------------------------------------------------------ */
  var qrCache = {};
  function qrText(d, c) {
    var q = d.qr || {};
    if (q.type === "link" || q.type === "text") return (q.value || "").trim();
    if (q.type === "upi" && q.upi) {
      var e = encodeURIComponent;
      return "upi://pay?pa=" + e(q.upi.trim()) + (q.name ? "&pn=" + e(q.name) : "") + (c.balance > 0 ? "&am=" + c.balance.toFixed(2) : "") + "&cu=INR&tn=" + e(lbl("t_" + d.type, d) + " " + d.number);
    }
    return "";
  }
  function qrImg(text) {
    if (!text || typeof window.qrcode !== "function") return "";
    if (qrCache[text]) return qrCache[text];
    try {
      if (window.qrcode.stringToBytesFuncs && window.qrcode.stringToBytesFuncs["UTF-8"]) window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs["UTF-8"];
      var q = window.qrcode(0, "M"); q.addData(text); q.make();
      var n = q.getModuleCount(), cell = 8, m = 2, size = (n + m * 2) * cell;
      var cv = document.createElement("canvas"); cv.width = cv.height = size;
      var ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size); ctx.fillStyle = "#0c1a3a";
      for (var r = 0; r < n; r++) for (var col = 0; col < n; col++) if (q.isDark(r, col)) ctx.fillRect((col + m) * cell, (r + m) * cell, cell, cell);
      var url = cv.toDataURL("image/png");
      var keys = Object.keys(qrCache); if (keys.length > 20) delete qrCache[keys[0]];
      return (qrCache[text] = url);
    } catch (e) { return ""; }
  }

  /* ------------------------------------------------------------------ *
   * The document (HTML that is shown, printed and turned into a PDF)
   * ------------------------------------------------------------------ */
  function lines(text) {
    return String(text || "").replace(/\s+$/, "").split("\n").map(function (l) { return '<div class="d-ln">' + (esc(l) || "&nbsp;") + "</div>"; }).join("");
  }
  function box(label, inner, cls) {
    return '<div class="d-box ' + (cls || "") + '"><div class="d-lbl">' + esc(label) + "</div>" + inner + "</div>";
  }
  function stampFor(d, c) {
    var st = d.stamp || "auto";
    if (st === "none") return null;
    if (st === "auto") {
      if (d.type === "receipt" && c.total > 0) st = "paid";
      else if ((d.type === "invoice" || d.type === "proforma") && (d.status === "paid" || (c.total > 0 && c.paid > 0 && c.balance <= 0))) st = "paid";
      else if (d.status === "cancelled") st = "cancelled";
      else return null;
    }
    var color = { paid: "", accepted: "", unpaid: "s-red", overdue: "s-red", cancelled: "s-gray", draft: "s-blue" }[st] || "";
    return { text: lbl("st_" + st, d), cls: color };
  }

  function docHTML(d, opt) {
    opt = opt || {};
    var s = d.settings, c = calc(d), T = TYPES[d.type], P = PAPER[s.paper] || PAPER.A4, hp = s.hidePrices;
    var M = function (v) { return money(v, s); }, N = function (v) { return fmtNum(v, s); };
    var ac = /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : "#1f4bd8";
    var style = "--ac:" + ac + ";--ac-soft:" + mix(ac, "#ffffff", 0.9) + ";--ac-ink:" + inkOn(ac) + ";--df:'" + esc(s.font).replace(/'/g, "") + "';width:" + P.w + "px;min-height:" + P.h + "px";
    var h = [];
    h.push('<div class="doc t-' + esc(s.template) + " lang-" + esc(s.lang) + (opt.print ? " print" : "") + '" style="' + style + '" lang="' + (s.lang === "bn" ? "bn" : "en") + '">');

    /* head */
    var f = d.from, contact = [f.phone, f.email].filter(Boolean);
    var fl = [];
    if (f.address) fl.push(nl2br(f.address));
    if (contact.length) fl.push(contact.map(function (x, i) { return i === 1 || x === f.email ? '<span data-href="mailto:' + esc(f.email) + '">' + esc(x) + "</span>" : esc(x); }).join(" &nbsp;•&nbsp; "));
    if (f.website) fl.push('<span data-href="' + esc(/^https?:\/\//i.test(f.website) ? f.website : "https://" + f.website) + '">' + esc(f.website) + "</span>");
    if (f.taxId) fl.push(esc(lbl("taxId", d)) + ": " + esc(f.taxId));
    if (f.extra) fl.push(nl2br(f.extra));
    var st = stampFor(d, c);
    var stack = s.showLogo && f.logo && num(f.logoAR) > 2.1;
    h.push('<div class="d-head"><div class="d-brand' + (stack ? " d-stack" : "") + '">');
    if (s.showLogo && f.logo) h.push('<img class="d-logo" src="' + f.logo + '" alt="">');
    h.push('<div class="d-from">' + (f.name ? '<div class="d-bizname">' + esc(f.name) + "</div>" : "") + (fl.length ? '<div class="d-lines">' + fl.join("<br>") + "</div>" : "") + "</div></div>");
    h.push('<div class="d-titlebox"><div class="d-title">' + esc(lbl("t_" + d.type, d)) + "</div>" + (d.number ? '<div class="d-no">' + esc(lbl("no", d)) + " " + esc(d.number) + "</div>" : "") + (st ? '<div class="d-stamp ' + st.cls + '">' + esc(st.text) + "</div>" : "") + "</div></div>");

    /* parties + meta */
    var t = d.to, pn = t.name || t.company, pl = [];
    if (t.name && t.company) pl.push(esc(t.company));
    if (t.address) pl.push(nl2br(t.address));
    var tc = [t.phone, t.email].filter(Boolean); if (tc.length) pl.push(tc.map(esc).join(" &nbsp;•&nbsp; "));
    if (t.taxId) pl.push(esc(lbl("taxId", d)) + ": " + esc(t.taxId));
    h.push('<div class="d-parties">');
    if (pn || pl.length) h.push('<div class="d-party"><div class="d-lbl">' + esc(lbl(T.party, d)) + "</div>" + (pn ? '<div class="d-pname">' + esc(pn) + "</div>" : "") + (pl.length ? '<div class="d-pl">' + pl.join("<br>") + "</div>" : "") + "</div>");
    if (d.ship.on && (d.ship.name || d.ship.address)) h.push('<div class="d-party"><div class="d-lbl">' + esc(lbl("shipTo", d)) + "</div>" + (d.ship.name ? '<div class="d-pname">' + esc(d.ship.name) + "</div>" : "") + (d.ship.address ? '<div class="d-pl">' + nl2br(d.ship.address) + "</div>" : "") + "</div>");
    var meta = [[lbl("date", d), fmtDate(d.date, s)]];
    if (T.date2 && d.date2) meta.push([lbl(T.date2, d), fmtDate(d.date2, s)]);
    if (d.type === "invoice" && d.termsDays !== "" && d.termsDays !== "custom" && d.termsDays != null) meta.push([lbl("terms", d), String(d.termsDays) === "0" ? lbl("onReceipt", d) : lbl("net", d).replace("{n}", s.bnDigits ? toBn(d.termsDays) : d.termsDays)]);
    d.meta.forEach(function (m) { if (m.k || m.v) meta.push([m.k, m.v]); });
    var hiVal = null, hiLbl = "";
    if (!hp && T.hi) {
      if (T.hi === "balance") { hiLbl = c.paid > 0 ? lbl("balance", d) : lbl("total", d); hiVal = c.paid > 0 ? c.balance : c.total; }
      else if (T.hi === "received") { hiLbl = lbl("received", d); hiVal = c.total; }
      else { hiLbl = lbl("total", d); hiVal = c.total; }
    }
    h.push('<div class="d-metabox"><table class="d-meta">' + meta.map(function (m) { return "<tr><td>" + esc(m[0]) + "</td><td>" + esc(m[1]) + "</td></tr>"; }).join("") + "</table>" + (hiVal != null ? '<div class="d-due"><small>' + esc(hiLbl) + "</small><b>" + esc(M(hiVal)) + "</b></div>" : "") + "</div>");
    h.push("</div>");

    /* items */
    var showNo = s.cols.num !== false, showSku = !!s.cols.sku, showDisc = !!s.cols.disc && !hp, showTax = d.tax.mode === "item" && !hp;
    h.push('<table class="d-items"><thead><tr>' + (showNo ? '<th class="c-no">' + esc(lbl("hNo", d)) + "</th>" : "") + "<th>" + esc(lbl("hItem", d)) + "</th>" + (showSku ? "<th>" + esc(lbl("hSku", d)) + "</th>" : "") + '<th class="r">' + esc(lbl("hQty", d)) + "</th>" + (hp ? "" : '<th class="r">' + esc(lbl("hRate", d)) + "</th>") + (showDisc ? '<th class="r">' + esc(lbl("hDisc", d)) + "</th>" : "") + (showTax ? '<th class="r">' + esc(lbl("hTax", d)) + "</th>" : "") + (hp ? "" : '<th class="r">' + esc(lbl("hAmount", d)) + "</th>") + "</tr></thead><tbody>");
    var shown = c.rows.filter(function (r) { return r.it.name || r.it.desc || r.net || r.it.rate; });
    if (!shown.length) {
      var span = 2 + (showNo ? 1 : 0) + (showSku ? 1 : 0) + (hp ? 0 : 2) + (showDisc ? 1 : 0) + (showTax ? 1 : 0) - (showNo ? 0 : 0);
      h.push('<tr class="d-empty"><td colspan="' + span + '">' + (opt.export ? "" : "Your items will appear here") + "</td></tr>");
    }
    shown.forEach(function (r, i) {
      var it = r.it;
      h.push("<tr>" + (showNo ? '<td class="c-no">' + (s.bnDigits ? toBn(i + 1) : i + 1) + "</td>" : "") +
        "<td>" + (it.name ? '<div class="i-name">' + esc(it.name) + "</div>" : "") + (it.desc ? '<div class="i-desc">' + nl2br(it.desc) + "</div>" : "") + "</td>" +
        (showSku ? "<td>" + esc(it.sku) + "</td>" : "") +
        '<td class="r">' + fmtQty(r.qty, s) + (it.unit ? " " + esc(it.unit) : "") + "</td>" +
        (hp ? "" : '<td class="r">' + N(r.rate) + "</td>") +
        (showDisc ? '<td class="r">' + (num(it.disc) ? (it.dt === "flat" ? N(num(it.disc)) : fmtPct(num(it.disc), s) + "%") : "–") + "</td>" : "") +
        (showTax ? '<td class="r">' + (r.tax ? fmtPct(r.tax, s) + "%" : "–") + "</td>" : "") +
        (hp ? "" : '<td class="r">' + N(r.net) + "</td>") + "</tr>");
    });
    h.push("</tbody></table>");
    if (hp && shown.length) h.push('<div class="d-tq">' + esc(lbl("totalQty", d)) + ": " + fmtQty(c.qtyTotal, s) + "</div>");

    /* bottom: words, payment, qr, notes | totals */
    var left = [];
    if (!hp && s.wordsSystem !== "off" && c.total) left.push(box(lbl("inWords", d), '<div class="d-ln">' + esc(amountWords(c.total, d)) + "</div>", "d-words"));
    var payBox = d.payment && d.payment.trim() ? box(lbl("payment", d), lines(d.payment)) : "";
    var qt = qrText(d, c), qi = qt ? qrImg(qt) : "";
    var qrHtml = qi ? '<div class="d-qr"' + (d.qr.type === "link" ? ' data-href="' + esc(qt) + '"' : "") + '><img src="' + qi + '" alt="QR code"><div><div class="d-lbl">' + esc(lbl("scan", d)) + "</div>" + (d.qr.type === "link" ? '<div class="d-pl" style="font-size:11px;word-break:break-all">' + esc(qt.replace(/^https?:\/\//, "")) + "</div>" : "") + "</div></div>" : "";
    if (payBox && qrHtml) left.push('<div class="d-payrow">' + payBox + qrHtml + "</div>");
    else if (payBox || qrHtml) left.push(payBox || qrHtml);
    if (false) left.push('<div class="d-qr"' + (d.qr.type === "link" ? ' data-href="' + esc(qt) + '"' : "") + '><img src="' + qi + '" alt="QR code"><div><div class="d-lbl">' + esc(lbl("scan", d)) + "</div>" + (d.qr.type === "link" ? '<div class="d-pl" style="font-size:11px;word-break:break-all">' + esc(qt.replace(/^https?:\/\//, "")) + "</div>" : "") + "</div></div>");
    if (d.notes && d.notes.trim()) left.push(box(lbl("notes", d), lines(d.notes)));
    var tot = [];
    if (!hp) {
      var row = function (a, b, cls) { tot.push("<tr" + (cls ? ' class="' + cls + '"' : "") + "><td>" + esc(a) + "</td><td>" + esc(b) + "</td></tr>"); };
      row(lbl("subtotal", d), M(c.subtotal));
      if (c.gd) row(lbl("discount", d) + (d.discount.type === "%" ? " (" + fmtPct(num(d.discount.value), s) + "%)" : ""), "-" + M(c.gd));
      if (!c.incl) c.taxes.forEach(function (x) { row(x.name + " (" + fmtPct(x.rate, s) + "%)", M(x.amount)); });
      if (c.shipping) row(lbl("shipping", d), M(c.shipping));
      if (c.adj) row(d.adjust.label || lbl("adjust", d), M(c.adj));
      if (c.roundOff) row(lbl("roundOff", d), M(c.roundOff));
      row(d.type === "receipt" ? lbl("received", d) : lbl("total", d), M(c.total), "t-grand");
      if (c.incl) c.taxes.forEach(function (x) { row(lbl("inclTax", d).replace("{tax}", x.name + " " + fmtPct(x.rate, s) + "%"), M(x.amount), "t-mut"); });
      if (T.paid && c.paid > 0) { tot.push('<tr class="t-gap"><td colspan="2"></td></tr>'); row(lbl("paid", d), "-" + M(c.paid)); row(lbl("balance", d), M(c.balance), "t-bal"); }
    }
    if (left.length || tot.length) h.push('<div class="d-bottom"><div class="d-left">' + left.join("") + "</div>" + (tot.length ? '<div class="d-totals"><table>' + tot.join("") + "</table></div>" : "") + "</div>");

    /* terms (left) + signature (right) share one row */
    var endL = d.terms && d.terms.trim() ? '<div class="d-terms">' + box(lbl("termsC", d), lines(d.terms)) + "</div>" : "";
    var endR = "", sg = d.sign || {};
    if (sg.mode && sg.mode !== "none") {
      var mark = "";
      if ((sg.mode === "draw" || sg.mode === "upload") && sg.img) mark = '<img src="' + sg.img + '" alt="">';
      if (sg.mode === "type" && sg.text) mark = '<div class="d-sign-typed">' + esc(sg.text) + "</div>";
      endR = '<div class="d-sign"><div class="d-sign-in">' + mark + '<div class="d-sign-line">' + esc(sg.name || lbl("sign", d)) + "</div>" + (sg.name ? '<div class="d-sign-sub">' + esc(sg.title || lbl("sign", d)) + "</div>" : sg.title ? '<div class="d-sign-sub">' + esc(sg.title) + "</div>" : "") + "</div></div>";
    }
    if (endL || endR) h.push('<div class="d-end">' + (endL || "<div></div>") + endR + "</div>");
    if (d.footer && d.footer.trim()) h.push('<div class="d-foot"><div class="d-foot-in">' + nl2br(d.footer) + "</div></div>");

    h.push("</div>");
    return h.join("");
  }

  /* ------------------------------------------------------------------ *
   * Page plan: where each PDF page starts and ends.
   * The same plan draws the dashed page guides in the preview, so the
   * preview shows exactly where the PDF pages will break.
   * ------------------------------------------------------------------ */
  /* If the content runs only a little past one page, tighten the spacing so it fits on one. */
  function autoTight(el, P) {
    el.classList.remove("d-tight");
    if (!state.settings.fitOne) return;
    var H = el.offsetHeight;
    if (H > P.h + 2 && H < P.h * 1.22) { el.classList.add("d-tight"); if (el.offsetHeight > P.h + 2) el.classList.remove("d-tight"); }
  }
  var PM = { top: 40, bottom: 38 }; // margins (px) on continuation pages / reserved for page number
  function computePlan(el, P, scale) {
    scale = scale || 1;
    var base = el.getBoundingClientRect();
    var H = el.offsetHeight;
    function box(n) { var r = n.getBoundingClientRect(); return { top: (r.top - base.top) / scale, bottom: (r.bottom - base.top) / scale }; }
    if (H <= P.h + 2) return { pages: [{ start: 0, end: H, thead: null }], H: H };
    var atoms = [];
    $$(".d-head,.d-parties,.d-items tbody tr,.d-totals,.d-ln,.d-qr,.d-sign,.d-foot,.d-tq,.i-name", el).forEach(function (n) { atoms.push(box(n)); });
    $$(".d-lbl", el).forEach(function (n) { var b = box(n), nx = n.nextElementSibling; if (nx) b.bottom = Math.max(b.bottom, box(nx).bottom); atoms.push(b); });
    var thead = $(".d-items thead", el), table = $(".d-items", el), th = null, tb = null;
    if (thead) {
      th = box(thead); tb = box(table);
      var first = $(".d-items tbody tr", el);
      atoms.push({ top: th.top, bottom: first ? box(first).bottom : th.bottom });
    }
    var cands = [];
    atoms.forEach(function (a) { cands.push(a.top, a.bottom); });
    cands = cands.map(function (y) { return Math.round(y); }).filter(function (y) {
      if (y <= 0 || y >= H) return false;
      for (var i = 0; i < atoms.length; i++) { if (atoms[i].top < y - 0.5 && atoms[i].bottom > y + 0.5) return false; }
      return true;
    }).sort(function (a, b) { return a - b; });
    var pages = [], start = 0, guard = 0;
    while (start < H - 1 && guard++ < 200) {
      var isFirst = !pages.length;
      var rep = (!isFirst && th && start > th.bottom && start < tb.bottom - 2) ? { top: th.top, h: th.bottom - th.top } : null;
      var avail = isFirst ? P.h - PM.bottom : P.h - PM.top - PM.bottom - (rep ? rep.h : 0);
      if (H - start <= avail) { pages.push({ start: start, end: H, thead: rep }); break; }
      var limit = start + avail, best = -1;
      for (var k = 0; k < cands.length; k++) { var cy = cands[k]; if (cy > start + 60 && cy <= limit) best = cy; }
      if (best < 0) best = Math.floor(limit);
      pages.push({ start: start, end: best, thead: rep });
      start = best;
    }
    return { pages: pages, H: H };
  }

  /* ------------------------------------------------------------------ *
   * Preview
   * ------------------------------------------------------------------ */
  var host, stage, sizer, scaleBox, zoom = "fit", curScale = 1, lastPlan = null;
  function render() {
    host.innerHTML = docHTML(state);
    var el = host.firstElementChild;
    $$("img", el).forEach(function (im) { if (!im.complete) im.addEventListener("load", layoutPreview, { once: true }); });
    layoutPreview();
    updateMini();
    if ($("#designCard").open) thumbsSoon();
  }
  function layoutPreview() {
    var el = host.firstElementChild; if (!el) return;
    var P = PAPER[state.settings.paper] || PAPER.A4;
    var avail = Math.max(200, stage.clientWidth - 32);
    curScale = zoom === "fit" ? Math.min(1, avail / P.w) : zoom;
    scaleBox.style.width = P.w + "px";
    scaleBox.style.transform = "scale(" + curScale + ")";
    $$(".pv-guide", el).forEach(function (g) { g.remove(); });
    autoTight(el, P);
    lastPlan = computePlan(el, P, curScale);
    lastPlan.pages.forEach(function (pg, i) {
      if (!i) return;
      var g = document.createElement("div"); g.className = "pv-guide"; g.style.top = pg.start + "px";
      g.innerHTML = "<span>Page " + (i + 1) + "</span>"; el.appendChild(g);
    });
    sizer.style.width = P.w * curScale + "px";
    sizer.style.height = el.offsetHeight * curScale + "px";
    var n = lastPlan.pages.length;
    $("#pageInfo").textContent = (state.settings.paper === "Letter" ? "Letter" : "A4") + " · " + n + (n === 1 ? " page" : " pages");
    $("#zoomLbl").textContent = zoom === "fit" ? "Fit" : Math.round(zoom * 100) + "%";
  }

  var thumbsSoon = debounce(function () {
    $$(".im-tpl").forEach(function (b) {
      var d = clone(state); d.settings.template = b.dataset.tpl;
      var th = $(".im-tpl-thumb", b), w = th.clientWidth || 100;
      th.innerHTML = "<div>" + docHTML(d, { export: true }) + "</div>";
      th.firstChild.style.transform = "scale(" + (w / (PAPER[d.settings.paper] || PAPER.A4).w) + ")";
    });
  }, 500);

  function updateMini() {
    var c = calc(state), s = state.settings, T = TYPES[state.type], out = [];
    if (s.hidePrices) { $("#sumMini").innerHTML = ""; return; }
    out.push("<div><span>Subtotal</span><span>" + esc(money(c.subtotal, s)) + "</span></div>");
    if (c.gd) out.push("<div><span>Discount</span><span>-" + esc(money(c.gd, s)) + "</span></div>");
    if (c.taxTotal) out.push("<div><span>Tax" + (c.incl ? " (included)" : "") + "</span><span>" + esc(money(c.taxTotal, s)) + "</span></div>");
    out.push('<div class="big"><span>Total</span><span>' + esc(money(c.total, s)) + "</span></div>");
    if (T.paid && c.paid) out.push('<div class="big"><span>Balance due</span><span>' + esc(money(c.balance, s)) + "</span></div>");
    $("#sumMini").innerHTML = out.join("");
    var n = state.items.filter(function (i) { return i.name || i.rate; }).length;
    $("#itemCount").textContent = n ? String(n) : "";
    $$(".it").forEach(function (rowEl) {
      var r = c.rows.filter(function (x) { return x.it.id === rowEl.dataset.id; })[0];
      var o = $(".it-amt", rowEl); if (o && r) o.textContent = s.hidePrices ? "" : money(r.net, s);
    });
  }

  /* ------------------------------------------------------------------ *
   * Editor
   * ------------------------------------------------------------------ */
  function fillForm(root) {
    $$("[data-k]", root).forEach(function (el) {
      var v = getPath(state, el.dataset.k);
      if (el.type === "checkbox") el.checked = !!v;
      else if (el.type === "radio") el.checked = String(v) === el.value;
      else if (el.type === "color") el.value = /^#[0-9a-f]{6}$/i.test(v) ? v : "#1f4bd8";
      else el.value = v == null ? "" : v;
    });
    $$("textarea", root).forEach(autoGrow);
  }
  function autoGrow(t) { if (!t || t.tagName !== "TEXTAREA") return; t.style.height = "auto"; t.style.height = Math.min(320, t.scrollHeight + 2) + "px"; }

  function refreshEditor() {
    var T = TYPES[state.type], s = state.settings;
    $$("#typeTabs button").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.type === state.type)); });
    $("#docCardTitle").textContent = T.name + " details";
    $("#toCardTitle").textContent = { billTo: "Bill to", quoteFor: "Quotation for", receivedFrom: "Received from", vendor: "Vendor (supplier)", deliverTo: "Deliver to" }[T.party];
    $("#lblDate2").textContent = { due: "Due date", valid: "Valid until", delivery: "Delivery date" }[T.date2] || "Date";
    $$("[data-show-type]").forEach(function (el) { el.hidden = el.dataset.showType.split(",").indexOf(state.type) < 0; });
    $$("[data-show-if]").forEach(function (el) { el.hidden = !getPath(state, el.dataset.showIf); });
    $$("[data-hide-if]").forEach(function (el) { el.hidden = !!getPath(state, el.dataset.hideIf); });
    $$("[data-hide-tax]").forEach(function (el) { el.hidden = state.tax.mode === el.dataset.hideTax; });
    $$("[data-show-qr]").forEach(function (el) { el.hidden = el.dataset.showQr.split(",").indexOf(state.qr.type) < 0; });
    $$("[data-show-sign]").forEach(function (el) { el.hidden = el.dataset.showSign !== state.sign.mode; });
    $$("[data-hide-sign]").forEach(function (el) { el.hidden = state.sign.mode === el.dataset.hideSign; });
    $("#qrValLbl").textContent = state.qr.type === "text" ? "Text in the QR code" : "Link";
    $$("#swatches .im-swatch[data-c]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.c.toLowerCase() === String(s.accent).toLowerCase())); });
    $$(".im-tpl").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.tpl === s.template)); });
    var conv = $("#btnConvert");
    if (state.type === "quotation" || state.type === "estimate" || state.type === "proforma") { conv.hidden = false; conv.textContent = "Convert to invoice"; conv.dataset.to = "invoice"; }
    else if (state.type === "invoice") { conv.hidden = false; conv.textContent = "Make receipt"; conv.dataset.to = "receipt"; }
    else conv.hidden = true;
    $("#discType").options[1].textContent = curSym(s) || "Amount";
    if (state.sign.mode === "upload" && state.sign.img) { $("#sigPreview").src = state.sign.img; $("#sigPreview").hidden = false; } else $("#sigPreview").hidden = true;
    renderLogo(); renderItems(); renderTaxList(); renderMeta();
    if (state.sign.mode === "draw") sigPad.redraw();
  }

  function renderLogo() {
    var has = !!state.from.logo;
    $("#logoImg").hidden = !has; if (has) $("#logoImg").src = state.from.logo;
    $("#logoEmpty").hidden = has; $("#logoRemove").hidden = !has;
  }

  function renderItems() {
    var s = state.settings, hp = s.hidePrices, sym = curSym(s) || "Amt";
    var showDisc = s.cols.disc && !hp, showTax = state.tax.mode === "item" && !hp, showSku = s.cols.sku;
    $("#items").innerHTML = state.items.map(function (it, i) {
      return '<div class="it" data-id="' + it.id + '">' +
        '<div class="it-top"><button type="button" class="it-handle" aria-label="Drag to reorder item ' + (i + 1) + '" title="Drag to reorder">⋮⋮</button>' +
        '<span class="it-n">' + (i + 1) + "</span>" +
        '<input class="it-name" data-f="name" list="prodList" placeholder="Item or service" value="' + esc(it.name) + '" aria-label="Item name">' +
        '<output class="it-amt"></output>' +
        '<button type="button" class="im-del" data-del aria-label="Remove item ' + (i + 1) + '">×</button></div>' +
        '<div class="it-fields">' +
        '<label>Qty<input data-f="qty" inputmode="decimal" value="' + esc(it.qty) + '"></label>' +
        '<label>Unit<input data-f="unit" list="unitList" placeholder="pcs" value="' + esc(it.unit) + '"></label>' +
        (hp ? "" : '<label>Rate<input data-f="rate" inputmode="decimal" placeholder="0" value="' + esc(it.rate) + '"></label>') +
        (showDisc ? '<label>Discount<span class="it-disc"><input data-f="disc" inputmode="decimal" placeholder="0" value="' + esc(it.disc) + '"><select data-f="dt"><option value="%"' + (it.dt !== "flat" ? " selected" : "") + '>%</option><option value="flat"' + (it.dt === "flat" ? " selected" : "") + ">" + esc(sym) + "</option></select></span></label>" : "") +
        (showTax ? '<label>Tax %<input data-f="tax" inputmode="decimal" placeholder="0" value="' + esc(it.tax) + '"></label>' : "") +
        (showSku ? '<label>Code / HSN<input data-f="sku" value="' + esc(it.sku) + '"></label>' : "") +
        "</div>" +
        '<textarea class="it-desc" data-f="desc" rows="1" placeholder="Description (optional)" aria-label="Description">' + esc(it.desc) + "</textarea></div>";
    }).join("");
    $$("#items textarea").forEach(autoGrow);
    updateMini();
  }

  function renderTaxList() {
    var m = state.tax.mode, box = $("#taxList");
    if (m === "none") { box.innerHTML = ""; return; }
    if (!state.tax.list.length) state.tax.list.push({ name: "VAT", rate: "" });
    if (m === "item") {
      box.innerHTML = '<div class="im-row"><label class="im-f"><span>Tax name on the document</span><input data-t="0" data-tf="name" value="' + esc(state.tax.list[0].name) + '" placeholder="VAT, GST, Tax"></label></div><p class="im-hint" style="margin:0">Enter the tax % on each item above. Totals are grouped by rate.</p>';
      return;
    }
    var rows = m === "multi" ? state.tax.list : state.tax.list.slice(0, 1);
    box.innerHTML = rows.map(function (t, i) {
      return '<div class="tx-row"><input data-t="' + i + '" data-tf="name" value="' + esc(t.name) + '" placeholder="Tax name (e.g. VAT)" aria-label="Tax name"><span class="tx-rate"><input data-t="' + i + '" data-tf="rate" inputmode="decimal" value="' + esc(t.rate) + '" placeholder="0" aria-label="Tax rate"><b>%</b></span>' +
        (m === "multi" && rows.length > 1 ? '<button type="button" class="im-del" data-tdel="' + i + '" aria-label="Remove tax">×</button>' : "<span></span>") + "</div>";
    }).join("") + (m === "multi" ? '<button type="button" class="im-link" id="addTax">+ Add another tax</button>' : "");
  }

  function renderMeta() {
    $("#metaList").innerHTML = state.meta.map(function (m, i) {
      return '<div class="im-kv-row"><input data-m="' + i + '" data-mf="k" value="' + esc(m.k) + '" placeholder="Label (e.g. PO No.)" aria-label="Field label"><input data-m="' + i + '" data-mf="v" value="' + esc(m.v) + '" placeholder="Value" aria-label="Field value"><button type="button" class="im-del" data-mdel="' + i + '" aria-label="Remove field">×</button></div>';
    }).join("");
  }

  var scheduleRender = (function () { var raf = 0; return function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; render(); }); }; })();
  var autosave = debounce(function () { LS.set(K.cur, state); }, 400);
  function changed() { dirty = true; state.updated = Date.now(); scheduleRender(); autosave(); }

  /* hooks for particular fields */
  var hooks = {
    "date": function () { applyTypeDates(state); fillForm($("#editor")); },
    "termsDays": function () { applyTypeDates(state); fillForm($("#editor")); },
    "date2": function () { if (state.type === "invoice") { state.termsDays = "custom"; $('[data-k="termsDays"]').value = "custom"; } },
    "number": function () { state.numberAuto = false; },
    "settings.currency": function (v) {
      var c = CUR[v]; if (!c) return;
      state.settings.decimals = String(c.dec);
      state.settings.grouping = SOUTH_ASIA[v] ? "sa" : (state.settings.grouping === "sa" ? "intl" : state.settings.grouping);
      if (state.settings.wordsSystem !== "off") state.settings.wordsSystem = SOUTH_ASIA[v] ? "sa" : "intl";
      fillForm($("#designCard"));
    },
    "settings.lang": function (v) {
      state.settings.bnDigits = v === "bn";
      var other = v === "bn" ? L.en.footer : L.bn.footer;
      if (!state.footer || state.footer === other) state.footer = L[v].footer;
      fillForm($("#editor"));
    },
    "settings.paper": function () { thumbsSoon(); },
    "settings.hidePrices": function () { fillForm($("#editor")); },
    "sign.mode": function (v) { if (v === "draw" || v === "upload") { if (state.sign.img && state.sign.mode !== state.sign.imgMode) state.sign.img = ""; } }
  };

  function onBind(e) {
    var el = e.target, k = el && el.dataset && el.dataset.k;
    if (!k) return;
    var onChange = el.type === "checkbox" || el.type === "radio" || el.tagName === "SELECT";
    if ((e.type === "change") !== onChange) return;
    if (el.type === "radio" && !el.checked) return;
    var v = el.type === "checkbox" ? el.checked : el.value;
    setPath(state, k, v);
    if (hooks[k]) hooks[k](v);
    if (el.tagName === "TEXTAREA") autoGrow(el);
    if (el.hasAttribute("data-re")) refreshEditor();
    changed();
  }

  /* items */
  function itemIndex(el) { var row = el.closest(".it"); if (!row) return -1; var id = row.dataset.id; for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return i; return -1; }
  function onItemInput(e) {
    var el = e.target, f = el.dataset.f; if (!f) return;
    var i = itemIndex(el); if (i < 0) return;
    state.items[i][f] = el.value;
    if (el.tagName === "TEXTAREA") autoGrow(el);
    if (f === "name" && e.type === "change") fillFromProduct(i, el.value);
    changed(); updateMini();
  }
  function fillFromProduct(i, name) {
    var p = LS.get(K.products, []).filter(function (x) { return x.name.toLowerCase() === String(name).trim().toLowerCase(); })[0];
    if (!p) return;
    var it = state.items[i];
    if (!num(it.rate)) it.rate = p.rate || "";
    if (!it.unit) it.unit = p.unit || "";
    if (!it.desc) it.desc = p.desc || "";
    if (!it.sku) it.sku = p.sku || "";
    if (!it.tax && p.tax) it.tax = p.tax;
    renderItems(); changed();
  }
  function addItem(p, focus) {
    state.items.push(newItem(p)); renderItems(); changed();
    if (focus !== false) { var rows = $$(".it"); var last = rows[rows.length - 1]; if (last) { $(".it-name", last).focus(); last.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }
  }

  /* ------------------------------------------------------------------ *
   * Images (logo / signature)
   * ------------------------------------------------------------------ */
  function readImage(file, maxW, maxH) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) return reject(new Error("Please choose an image file (PNG, JPG, SVG or WEBP)."));
      if (file.size > 15 * 1024 * 1024) return reject(new Error("That image is larger than 15 MB. Please use a smaller one."));
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error("Could not read that file.")); };
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || 600, h = img.naturalHeight || 300;
          var sc = Math.min(1, maxW / w, maxH / h);
          var cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w * sc)); cv.height = Math.max(1, Math.round(h * sc));
          var ctx = cv.getContext("2d"); ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, cv.width, cv.height);
          var out = cv.toDataURL("image/png");
          if (out.length > 450000) { var wp = cv.toDataURL("image/webp", 0.9); if (wp.indexOf("data:image/webp") === 0 && wp.length < out.length) out = wp; }
          resolve(out);
        };
        img.onerror = function () { reject(new Error("That image could not be opened. Try saving it as PNG or JPG.")); };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  /* File inputs that should not count toward the site's free file limit. */
  var freeFile = {};
  function onFiles(input, handler) {
    if (COUNT_UPLOADS_TOWARD_FREE_LIMIT) { input.addEventListener("change", function () { var f = Array.prototype.slice.call(input.files || []); input.value = ""; if (f.length) handler(f); }); return; }
    freeFile[input.id] = handler;
  }
  window.addEventListener("change", function (e) {
    var el = e.target;
    if (!el || el.type !== "file" || !freeFile[el.id]) return;
    e.stopImmediatePropagation();
    var f = Array.prototype.slice.call(el.files || []); el.value = "";
    if (f.length) freeFile[el.id](f);
  }, true);
  window.addEventListener("dragover", function (e) { if (e.target.closest && e.target.closest("[data-free-drop]")) { e.preventDefault(); e.target.closest("[data-free-drop]").classList.add("over"); } }, true);
  window.addEventListener("dragleave", function (e) { var z = e.target.closest && e.target.closest("[data-free-drop]"); if (z) z.classList.remove("over"); }, true);
  window.addEventListener("drop", function (e) {
    var z = e.target.closest && e.target.closest("[data-free-drop]");
    if (!z) return;
    e.preventDefault(); z.classList.remove("over");
    if (COUNT_UPLOADS_TOWARD_FREE_LIMIT) return;
    e.stopImmediatePropagation();
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) setLogo(f);
  }, true);

  function setLogo(file) {
    readImage(file, 900, 360).then(function (url) {
      var im = new Image();
      im.onload = function () { state.from.logo = url; state.from.logoAR = Math.round(im.naturalWidth / im.naturalHeight * 100) / 100; renderLogo(); changed(); toast("Logo added", "ok"); };
      im.src = url;
    })
      .catch(function (err) { toast(err.message, "error"); });
  }

  /* signature pad */
  var sigPad = (function () {
    var cv, ctx, drawing = false, pts = [], strokes = [], dpr = 1;
    function size() {
      if (!cv) return;
      var r = cv.getBoundingClientRect(); if (!r.width) return;
      dpr = Math.max(1, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#13275e";
      redraw();
    }
    function line(p) {
      if (p.length < 2) { ctx.beginPath(); ctx.arc(p[0].x, p[0].y, 1.3, 0, 6.3); ctx.fillStyle = "#13275e"; ctx.fill(); return; }
      ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y);
      for (var i = 1; i < p.length - 1; i++) { var mx = (p[i].x + p[i + 1].x) / 2, my = (p[i].y + p[i + 1].y) / 2; ctx.lineWidth = p[i].w; ctx.quadraticCurveTo(p[i].x, p[i].y, mx, my); }
      ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y); ctx.stroke();
    }
    function redraw() {
      if (!ctx) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (!strokes.length && state.sign.mode === "draw" && state.sign.img && state.sign.imgMode === "draw") {
        var im = new Image(); im.onload = function () { var r = cv.getBoundingClientRect(); var sc = Math.min(r.width / im.width, r.height / im.height, 1); ctx.drawImage(im, (r.width - im.width * sc) / 2, (r.height - im.height * sc) / 2, im.width * sc, im.height * sc); }; im.src = state.sign.img;
      }
      strokes.forEach(function (s) { ctx.lineWidth = 2.4; line(s); });
    }
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: e.pressure && e.pointerType === "pen" ? 1.4 + e.pressure * 2.4 : 2.4 }; }
    function exportImg() {
      if (!strokes.length) return;
      var xs = [], ys = []; strokes.forEach(function (s) { s.forEach(function (p) { xs.push(p.x); ys.push(p.y); }); });
      var m = 6, x0 = Math.max(0, Math.min.apply(null, xs) - m), y0 = Math.max(0, Math.min.apply(null, ys) - m);
      var x1 = Math.max.apply(null, xs) + m, y1 = Math.max.apply(null, ys) + m;
      var sc = 3, out = document.createElement("canvas"); out.width = Math.round((x1 - x0) * sc); out.height = Math.round((y1 - y0) * sc);
      var c2 = out.getContext("2d"); c2.scale(sc, sc); c2.translate(-x0, -y0); c2.lineCap = "round"; c2.lineJoin = "round"; c2.strokeStyle = "#13275e";
      var keep = ctx; ctx = c2; strokes.forEach(function (s) { ctx.lineWidth = 2.4; line(s); }); ctx = keep;
      state.sign.img = out.toDataURL("image/png"); state.sign.imgMode = "draw"; changed();
    }
    function init() {
      cv = $("#sigCanvas");
      cv.addEventListener("pointerdown", function (e) { e.preventDefault(); if (!strokes.length && state.sign.img) { ctx.clearRect(0, 0, cv.width, cv.height); } drawing = true; cv.setPointerCapture(e.pointerId); pts = [pos(e)]; strokes.push(pts); });
      cv.addEventListener("pointermove", function (e) { if (!drawing) return; pts.push(pos(e)); ctx.lineWidth = 2.4; line(pts.slice(-3)); });
      function end() { if (!drawing) return; drawing = false; redraw(); exportImg(); }
      cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end); cv.addEventListener("pointerleave", end);
      $("#sigClear").addEventListener("click", function () { strokes = []; state.sign.img = ""; redraw(); changed(); });
      if ("ResizeObserver" in window) new ResizeObserver(function () { size(); }).observe(cv);
      $("#editor").addEventListener("toggle", function () { setTimeout(size, 30); }, true);
    }
    return { init: init, redraw: function () { setTimeout(size, 20); }, reset: function () { strokes = []; } };
  })();

  /* ------------------------------------------------------------------ *
   * Export: PDF / PNG / print
   * ------------------------------------------------------------------ */
  var loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { delete loaded[src]; rej(new Error("Could not load the PDF engine. Please check your internet connection and try again.")); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }
  function waitImages(el) {
    return Promise.all($$("img", el).map(function (im) {
      if (im.complete && im.naturalWidth) return im.decode ? im.decode().catch(function () {}) : null;
      return new Promise(function (r) { im.onload = im.onerror = function () { r(); }; });
    }));
  }
  function busy(on, text) { $("#busy").hidden = !on; if (text) $("#busyText").textContent = text; }

  async function renderPages() {
    await Promise.all([loadScript(CDN.h2c), loadScript(CDN.jspdf)]);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    var s = state.settings, P = PAPER[s.paper] || PAPER.A4;
    var wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;left:-30000px;top:0;width:" + P.w + "px;background:#fff;pointer-events:none;z-index:-1";
    wrap.innerHTML = docHTML(state, { export: true });
    document.body.appendChild(wrap);
    try {
      var el = wrap.firstElementChild;
      await waitImages(el);
      autoTight(el, P);
      if (document.fonts && document.fonts.load) { try { await document.fonts.load("700 16px '" + s.font + "'"); await document.fonts.load("400 16px 'Hind Siliguri'"); } catch (e) { /* ignore */ } }
      var plan = computePlan(el, P, 1);
      var links = $$("[data-href]", el).map(function (n) { var r = n.getBoundingClientRect(), b = el.getBoundingClientRect(); return { url: n.dataset.href, x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; });
      var want = s.quality === "high" ? 3 : 2.2;
      var H = el.offsetHeight;
      var scale = Math.max(1, Math.min(want, 30000 / H, Math.sqrt(160e6 / (P.w * H))));
      var canvas = await window.html2canvas(el, { scale: scale, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: P.w, imageTimeout: 15000 });
      var pages = plan.pages.map(function (pg, i) {
        var pc = document.createElement("canvas"); pc.width = Math.round(P.w * scale); pc.height = Math.round(P.h * scale);
        var ctx = pc.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pc.width, pc.height);
        var y = i === 0 ? 0 : PM.top;
        if (pg.thead) { ctx.drawImage(canvas, 0, Math.round(pg.thead.top * scale), canvas.width, Math.round(pg.thead.h * scale), 0, Math.round(y * scale), pc.width, Math.round(pg.thead.h * scale)); y += pg.thead.h; }
        var hgt = Math.min(pg.end - pg.start, (canvas.height / scale) - pg.start);
        ctx.drawImage(canvas, 0, Math.round(pg.start * scale), canvas.width, Math.round(hgt * scale), 0, Math.round(y * scale), pc.width, Math.round(hgt * scale));
        pg.offset = y - pg.start;
        if (plan.pages.length > 1 && s.pageNumbers) {
          var label = lbl("page") + " " + (i + 1) + " / " + plan.pages.length;
          if (s.bnDigits) label = toBn(label);
          ctx.font = "600 " + Math.round(10.5 * scale) + "px '" + s.font + "', 'Hind Siliguri', sans-serif";
          ctx.fillStyle = "#8a96ad"; ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
          ctx.fillText(label, Math.round((P.w - 54) * scale), Math.round((P.h - 16) * scale));
          if (i > 0 && state.number) { ctx.textAlign = "left"; ctx.fillText(lbl("t_" + state.type) + " " + state.number, Math.round(54 * scale), Math.round((P.h - 16) * scale)); }
        }
        return pc;
      });
      return { pages: pages, plan: plan, P: P, links: links };
    } finally { wrap.remove(); }
  }

  function fileBase() {
    var t = state.to.company || state.to.name;
    return safeName(TYPES[state.type].name + " " + (state.number || "") + (t ? " " + t : ""));
  }
  async function buildPdf() {
    var r = await renderPages(), P = r.P, jsPDF = window.jspdf.jsPDF;
    var pdf = new jsPDF({ unit: "pt", format: P.fmt, orientation: "portrait", compress: true });
    var W = pdf.internal.pageSize.getWidth(), Hh = pdf.internal.pageSize.getHeight(), k = W / P.w;
    var q = state.settings.quality === "high" ? 0.95 : 0.9;
    r.pages.forEach(function (pc, i) {
      if (i) pdf.addPage(P.fmt, "portrait");
      pdf.addImage(pc.toDataURL("image/jpeg", q), "JPEG", 0, 0, W, Hh, undefined, "FAST");
      var pg = r.plan.pages[i];
      r.links.forEach(function (l) {
        if (l.y >= pg.start && l.y + l.h <= pg.end + 1) { try { pdf.link(l.x * k, (l.y + pg.offset) * k, l.w * k, l.h * k, { url: l.url }); } catch (e) { /* ignore */ } }
      });
    });
    pdf.setProperties({ title: lbl("t_" + state.type) + " " + (state.number || ""), subject: (state.to.company || state.to.name || ""), author: state.from.name || "", creator: "Work With Tools – Invoice & Quotation Maker" });
    return pdf;
  }
  function downloadBlob(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  async function downloadPdf() {
    busy(true, "Preparing your PDF…");
    try {
      var pdf = await buildPdf();
      downloadBlob(pdf.output("blob"), fileBase() + ".pdf");
      autoSaveOnExport();
      toast("PDF downloaded", "ok");
    } catch (e) { console.error(e); toast(e.message || "Could not make the PDF. Please try again.", "error"); }
    finally { busy(false); }
  }
  async function sharePdf() {
    busy(true, "Preparing your PDF…");
    try {
      var pdf = await buildPdf();
      var file = new File([pdf.output("blob")], fileBase() + ".pdf", { type: "application/pdf" });
      busy(false);
      await navigator.share({ files: [file], title: lbl("t_" + state.type) + " " + state.number, text: shareText() });
      autoSaveOnExport();
    } catch (e) { busy(false); if (e && e.name !== "AbortError") toast("Sharing is not available here. Use Download PDF instead.", "error"); }
  }
  async function downloadPng() {
    busy(true, "Preparing image…");
    try {
      var r = await renderPages(), base = fileBase();
      for (var i = 0; i < r.pages.length; i++) {
        var blob = await new Promise(function (res) { r.pages[i].toBlob(res, "image/png"); });
        downloadBlob(blob, base + (r.pages.length > 1 ? " page " + (i + 1) : "") + ".png");
        await new Promise(function (res) { setTimeout(res, 350); });
      }
      toast(r.pages.length > 1 ? r.pages.length + " images downloaded" : "Image downloaded", "ok");
    } catch (e) { console.error(e); toast(e.message || "Could not make the image.", "error"); }
    finally { busy(false); }
  }
  function fillPrint() {
    var P = PAPER[state.settings.paper] || PAPER.A4;
    $("#printRoot").innerHTML = docHTML(state, { print: true, export: true });
    var live = host.firstElementChild; if (live && live.classList.contains("d-tight")) $("#printRoot .doc").classList.add("d-tight");
    var st = $("#printPageStyle"); if (!st) { st = document.createElement("style"); st.id = "printPageStyle"; document.head.appendChild(st); }
    st.textContent = "@page{size:" + (P.fmt === "a4" ? "A4" : "letter") + " portrait;margin:12mm 0 12mm 0}@page:first{margin-top:0}";
  }
  async function printDoc() {
    fillPrint();
    await waitImages($("#printRoot"));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    window.print();
  }
  function autoSaveOnExport() { if (dirty || !isSaved(state.id)) saveDoc(true); }

  /* ------------------------------------------------------------------ *
   * Storage: documents, clients, products, profile
   * ------------------------------------------------------------------ */
  function docsAll() { return LS.get(K.docs, []); }
  function isSaved(id) { return docsAll().some(function (d) { return d.id === id; }); }
  function saveDoc(quiet) {
    var docs = docsAll(), i = -1;
    for (var j = 0; j < docs.length; j++) if (docs[j].id === state.id) i = j;
    state.updated = Date.now();
    var copy = clone(state);
    if (i >= 0) docs[i] = copy; else docs.unshift(copy);
    if (!LS.set(K.docs, docs)) return false;
    bumpCounter(state.type, state.number);
    if (state.settings.remember) { rememberClient(true); rememberProducts(); }
    dirty = false; LS.set(K.cur, state);
    updateCount(); fillClientPick(); fillProdList();
    if (!quiet) toast("Saved to My documents", "ok");
    return true;
  }
  function updateCount() { var n = docsAll().length, el = $("#docCount"); el.hidden = !n; el.textContent = n; }

  function clientKey(c) { return ((c.company || "") + "|" + (c.name || "")).trim().toLowerCase(); }
  function rememberClient(quiet) {
    var t = state.to; if (!t.name && !t.company) { if (!quiet) toast("Enter a client name first", "error"); return; }
    var list = LS.get(K.clients, []), key = clientKey(t), found = false;
    list = list.map(function (c) { if (clientKey(c) === key) { found = true; return Object.assign({}, c, clone(t), { ship: clone(state.ship) }); } return c; });
    if (!found) list.unshift(Object.assign({ id: uid() }, clone(t), { ship: clone(state.ship) }));
    LS.set(K.clients, list); fillClientPick();
    if (!quiet) toast(found ? "Client updated" : "Client saved", "ok");
  }
  function rememberProducts() {
    var list = LS.get(K.products, []);
    state.items.forEach(function (it) {
      if (!it.name || !num(it.rate)) return;
      var key = it.name.trim().toLowerCase(), hit = list.filter(function (p) { return p.name.trim().toLowerCase() === key; })[0];
      var rec = { name: it.name.trim(), desc: it.desc, unit: it.unit, rate: it.rate, tax: it.tax, sku: it.sku };
      if (hit) Object.assign(hit, rec); else list.push(Object.assign({ id: uid() }, rec));
    });
    LS.set(K.products, list);
  }
  function fillClientPick() {
    var sel = $("#clientPick"), list = LS.get(K.clients, []);
    sel.innerHTML = '<option value="">' + (list.length ? "Choose a saved client…" : "No saved clients yet") + "</option>" + list.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.company ? c.company + (c.name ? " – " + c.name : "") : c.name) + "</option>"; }).join("");
  }
  function fillProdList() {
    $("#prodList").innerHTML = LS.get(K.products, []).map(function (p) { return '<option value="' + esc(p.name) + '">' + esc((p.rate ? p.rate + " " : "") + (p.unit || "")) + "</option>"; }).join("");
  }
  function saveProfile() {
    var p = LS.get(K.profile, {}) || {};
    p.from = clone(state.from); p.payment = state.payment; p.qr = clone(state.qr); p.sign = clone(state.sign);
    p.footer = state.footer; p.settings = clone(state.settings); delete p.settings.hidePrices;
    p.labels = clone(state.labels); p.tax = clone(state.tax);
    p.termsText = p.termsText || {}; p.termsText[state.type] = state.terms;
    if (state.type === "invoice") p.termsDays = state.termsDays;
    if (LS.set(K.profile, p)) toast("Saved. New documents will start with these details.", "ok");
  }

  /* ------------------------------------------------------------------ *
   * Drawer (documents / clients / products)
   * ------------------------------------------------------------------ */
  var drawerTab = "docs", docQuery = "", docFilter = "";
  function openDrawer(tab) { drawerTab = tab || drawerTab; $("#drawer").hidden = false; renderDrawer(); setTimeout(function () { var f = $("#drawerBody input, #drawerBody button"); if (f) f.focus(); }, 50); }
  function closeDrawer() { $("#drawer").hidden = true; }
  function effStatus(d) {
    var c = calc(upgrade(d));
    if ((d.type === "invoice") && d.status !== "paid" && d.status !== "cancelled" && d.date2 && d.date2 < todayISO() && c.balance > 0) return "overdue";
    if (d.type === "quotation" || d.type === "estimate") { if (d.status === "draft" && d.date2 && d.date2 < todayISO()) return "expired"; }
    return d.status || "draft";
  }
  function renderDrawer() {
    $$(".im-tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === drawerTab); b.setAttribute("aria-selected", String(b.dataset.tab === drawerTab)); });
    $("#drawerTitle").textContent = { docs: "My documents", clients: "Clients", products: "Products & services" }[drawerTab];
    var body = $("#drawerBody");
    if (drawerTab === "docs") {
      var docs = docsAll().map(upgrade);
      var stats = {};
      docs.forEach(function (d) {
        if (d.type !== "invoice" || d.status === "cancelled") return;
        var c = calc(d), cur = d.settings.currency, st = stats[cur] || (stats[cur] = { s: d.settings, inv: 0, paid: 0, due: 0, over: 0 });
        var paid = d.status === "paid" ? c.total : Math.min(c.paid, c.total);
        st.inv += c.total; st.paid += paid; st.due += c.total - paid; if (effStatus(d) === "overdue") st.over += c.total - paid;
      });
      var q = docQuery.toLowerCase();
      var list = docs.filter(function (d) {
        if (docFilter && d.type !== docFilter && effStatus(d) !== docFilter) return false;
        if (!q) return true;
        return [d.number, d.to.name, d.to.company, d.to.email, TYPES[d.type].name].join(" ").toLowerCase().indexOf(q) > -1;
      });
      var sh = Object.keys(stats).map(function (cur) {
        var x = stats[cur], s = Object.assign({}, x.s, { bnDigits: false });
        return '<div class="im-stats"><div class="im-stat"><small>Invoiced (' + cur + ')</small><b>' + esc(money(x.inv, s)) + '</b></div><div class="im-stat good"><small>Received</small><b>' + esc(money(x.paid, s)) + '</b></div><div class="im-stat"><small>Outstanding</small><b>' + esc(money(x.due, s)) + '</b></div>' + (x.over ? '<div class="im-stat warn"><small>Overdue</small><b>' + esc(money(x.over, s)) + "</b></div>" : "") + "</div>";
      }).join("");
      body.innerHTML = sh +
        '<div class="im-filter"><input type="search" id="docSearch" placeholder="Search number or client" value="' + esc(docQuery) + '" aria-label="Search documents"><select id="docFilter" aria-label="Filter"><option value="">All</option>' +
        TYPE_ORDER.map(function (t) { return '<option value="' + t + '"' + (docFilter === t ? " selected" : "") + ">" + TYPES[t].name + "s</option>"; }).join("") +
        '<option value="overdue"' + (docFilter === "overdue" ? " selected" : "") + '>Overdue</option><option value="paid"' + (docFilter === "paid" ? " selected" : "") + '>Paid</option><option value="draft"' + (docFilter === "draft" ? " selected" : "") + ">Drafts</option></select></div>" +
        (list.length ? '<div class="im-list">' + list.map(function (d) {
          var c = calc(d), es = effStatus(d), s = Object.assign({}, d.settings, { bnDigits: false });
          return '<div class="im-li" data-doc="' + esc(d.id) + '"><div class="im-li-top"><div><span class="im-badge b-type">' + esc(TYPES[d.type].name) + '</span> <span class="im-badge b-' + es + '">' + esc(es) + "</span><br><b>" + esc(d.number || "(no number)") + "</b> <small>· " + esc(d.to.company || d.to.name || "No client") + "</small><br><small>" + esc(fmtDate(d.date, s)) + (d.date2 ? " → " + esc(fmtDate(d.date2, s)) : "") + (d.id === state.id ? " · <b>open now</b>" : "") + '</small></div><div class="im-li-amt">' + (d.settings.hidePrices ? "" : esc(money(c.total, s))) + "</div></div>" +
            '<div class="im-li-act"><button type="button" class="im-btn im-soft" data-dopen>Open</button><button type="button" class="im-btn" data-ddup>Duplicate</button><select data-dstatus aria-label="Status">' +
            ["draft", "sent", "partial", "paid", "accepted", "declined", "cancelled"].map(function (x) { return '<option value="' + x + '"' + (d.status === x ? " selected" : "") + ">" + x[0].toUpperCase() + x.slice(1) + "</option>"; }).join("") +
            '</select><button type="button" class="im-btn im-ghost" data-ddel style="margin-left:auto;color:var(--danger)">Delete</button></div></div>';
        }).join("") + "</div>" : '<div class="im-empty">' + (docs.length ? "Nothing matches your search." : "No saved documents yet.<br>Click <b>Save</b> (or press Ctrl+S) and they will appear here.") + "</div>") +
        (docs.length ? '<div class="im-inline im-wrap"><button type="button" class="im-btn" id="exportCsv">Export list to Excel (CSV)</button></div>' : "");
    } else if (drawerTab === "clients") {
      var cl = LS.get(K.clients, []);
      body.innerHTML = cl.length ? '<div class="im-list">' + cl.map(function (c) {
        return '<div class="im-li" data-client="' + esc(c.id) + '"><div class="im-li-top"><div><b>' + esc(c.company || c.name) + "</b>" + (c.company && c.name ? " <small>· " + esc(c.name) + "</small>" : "") + "<br><small>" + esc([c.email, c.phone].filter(Boolean).join(" · ")) + "</small>" + (c.address ? "<br><small>" + esc(c.address.split("\n")[0]) + "</small>" : "") + '</div></div><div class="im-li-act"><button type="button" class="im-btn im-soft" data-cuse>Use on this document</button><button type="button" class="im-btn im-ghost" data-cdel style="margin-left:auto;color:var(--danger)">Delete</button></div></div>';
      }).join("") + "</div>" : '<div class="im-empty">No saved clients yet.<br>Fill in a client and click <b>Save client</b>, or simply save a document.</div>';
    } else {
      var pr = LS.get(K.products, []);
      var s2 = Object.assign({}, state.settings, { bnDigits: false });
      body.innerHTML = '<form class="im-li" id="prodForm"><b>Add a product or service</b><div class="im-row"><label class="im-f"><span>Name</span><input name="name" required></label><label class="im-f"><span>Rate</span><input name="rate" inputmode="decimal"></label><label class="im-f"><span>Unit</span><input name="unit" list="unitList"></label></div><label class="im-f"><span>Description</span><input name="desc"></label><div><button class="im-btn im-soft" type="submit">Add product</button></div></form>' +
        (pr.length ? '<div class="im-list">' + pr.map(function (p) {
          return '<div class="im-li" data-prod="' + esc(p.id) + '"><div class="im-li-top"><div><b>' + esc(p.name) + "</b>" + (p.desc ? "<br><small>" + esc(p.desc) + "</small>" : "") + '</div><div class="im-li-amt">' + (p.rate ? esc(money(num(p.rate), s2)) : "") + (p.unit ? " <small>/ " + esc(p.unit) + "</small>" : "") + '</div></div><div class="im-li-act"><button type="button" class="im-btn im-soft" data-puse>Add to items</button><button type="button" class="im-btn im-ghost" data-pdel style="margin-left:auto;color:var(--danger)">Delete</button></div></div>';
        }).join("") + "</div>" : '<div class="im-empty">Products you use on saved documents are remembered here, so next time you only type the name.</div>');
    }
  }
  function exportCsv() {
    var rows = [["Type", "Number", "Date", "Due / valid", "Client", "Company", "Email", "Currency", "Subtotal", "Discount", "Tax", "Total", "Paid", "Balance", "Status"]];
    docsAll().map(upgrade).forEach(function (d) {
      var c = calc(d);
      rows.push([TYPES[d.type].name, d.number, d.date, d.date2, d.to.name, d.to.company, d.to.email, d.settings.currency, c.subtotal.toFixed(2), c.gd.toFixed(2), c.taxTotal.toFixed(2), c.total.toFixed(2), c.paid.toFixed(2), c.balance.toFixed(2), effStatus(d)]);
    });
    var csv = "﻿" + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\r\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "documents-" + todayISO() + ".csv");
  }

  /* ------------------------------------------------------------------ *
   * Modal / toast
   * ------------------------------------------------------------------ */
  function modal(o) {
    return new Promise(function (resolve) {
      var m = $("#modal"), b = $(".im-modal-box", m), prev = document.activeElement;
      b.innerHTML = "<h2 id=\"modalTitle\">" + esc(o.title) + "</h2>" + (o.html || (o.text ? "<p>" + esc(o.text) + "</p>" : "")) +
        '<div class="im-modal-act">' + o.actions.map(function (a, i) { return '<button type="button" class="im-btn ' + (a.primary ? "im-primary" : a.danger ? "im-danger" : "") + '" data-i="' + i + '">' + esc(a.label) + "</button>"; }).join("") + "</div>";
      m.hidden = false;
      function done(v) { m.hidden = true; document.removeEventListener("keydown", key, true); if (prev && prev.focus) prev.focus(); resolve(v); }
      function key(e) { if (e.key === "Escape") { e.stopPropagation(); done(null); } }
      document.addEventListener("keydown", key, true);
      $$(".im-modal-act button", b).forEach(function (btn) { btn.addEventListener("click", function () { var a = o.actions[btn.dataset.i]; done(a.value !== undefined ? a.value : (o.collect ? o.collect(b, a) : a.label)); }); });
      m.onclick = function (e) { if (e.target === m) done(null); };
      var first = $("input,textarea,select", b) || $(".im-primary", b) || $("button", b); if (first) first.focus();
      if (o.onOpen) o.onOpen(b);
    });
  }
  var toastT;
  function toast(msg, type) {
    var t = $("#toast"); if (!t) return;
    t.textContent = msg; t.className = "im-toast show " + (type || "");
    clearTimeout(toastT); toastT = setTimeout(function () { t.className = "im-toast " + (type || ""); }, type === "error" ? 5000 : 2600);
  }

  /* ------------------------------------------------------------------ *
   * Document actions
   * ------------------------------------------------------------------ */
  async function confirmLeave() {
    if (!dirty || isBlank()) return true;
    var v = await modal({ title: "Save this document first?", text: "You have changes that are not in My documents yet.", actions: [{ label: "Cancel", value: null }, { label: "Don't save", value: "discard" }, { label: "Save", value: "save", primary: true }] });
    if (v === "save") return saveDoc(true);
    return v === "discard";
  }
  function isBlank() { return !state.to.name && !state.to.company && !state.items.some(function (i) { return i.name || num(i.rate); }); }
  function loadDoc(d, keepDirty) {
    state = upgrade(d); dirty = !!keepDirty; sigPad.reset();
    fillForm(document); refreshEditor(); render(); LS.set(K.cur, state);
  }
  async function newDoc(type) {
    if (!(await confirmLeave())) return;
    loadDoc(defaultDoc(type || state.type));
    toast("New " + TYPES[state.type].name.toLowerCase() + " started");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function switchType(type) {
    if (type === state.type) return;
    var wasAuto = state.numberAuto, old = state.type;
    state.type = type;
    if (wasAuto) state.number = nextNumber(type);
    if (type === "challan") state.settings.hidePrices = true; else if (old === "challan") state.settings.hidePrices = false;
    if (type === "invoice" && state.termsDays === "") state.termsDays = "15";
    if (!TYPES[type].date2) state.date2 = ""; else if (TYPES[old].date2 !== TYPES[type].date2) { state.date2 = ""; applyTypeDates(state); }
    fillForm(document); refreshEditor(); changed();
  }
  async function convert(to) {
    if (dirty && !isBlank()) saveDoc(true);
    var src = clone(state), d = clone(state);
    d.id = uid(); d.type = to; d.number = nextNumber(to); d.numberAuto = true; d.date = todayISO(); d.status = to === "receipt" ? "paid" : "draft";
    d.created = d.updated = Date.now();
    d.meta = (d.meta || []).filter(function (m) { return m.k; });
    d.meta.unshift({ k: (src.settings.lang === "bn" ? lbl("t_" + src.type, src) + " " + lbl("no", src) : TYPES[src.type].name + " ref."), v: src.number });
    d.date2 = ""; d.termsDays = to === "invoice" ? (src.termsDays || "15") : "";
    if (to === "receipt") { var c = calc(src); d.items = [newItem({ name: (src.settings.lang === "bn" ? "পরিশোধ: " : "Payment for ") + lbl("t_" + src.type, src) + " " + src.number, qty: "1", rate: String(c.balance > 0 ? c.balance : c.total) })]; d.tax = { mode: "none", inclusive: false, list: src.tax.list }; d.discount = { value: "", type: "%" }; d.shipping = ""; d.adjust = { label: "", value: "" }; d.paid = ""; d.settings.round = false; d.terms = ""; }
    applyTypeDates(d);
    loadDoc(d, true);
    toast(TYPES[to].name + " " + d.number + " created from " + src.number, "ok");
  }
  function duplicate() {
    var d = clone(state); d.id = uid(); d.number = nextNumber(d.type); d.numberAuto = true; d.date = todayISO(); d.status = "draft"; d.paid = ""; d.created = d.updated = Date.now();
    d.date2 = ""; applyTypeDates(d);
    loadDoc(d, true); closeDrawer(); toast("Copy created as " + d.number, "ok");
  }
  function shareText() {
    var c = calc(state), s = state.settings;
    var who = state.to.name || state.to.company;
    var t = (who ? "Hello " + who + ",\n\n" : "") + "Please find " + TYPES[state.type].name.toLowerCase() + " " + state.number + (state.from.name ? " from " + state.from.name : "") + ".";
    if (!s.hidePrices) t += "\n" + (TYPES[state.type].paid && c.paid ? "Balance due: " : "Total: ") + money(TYPES[state.type].paid && c.paid ? c.balance : c.total, Object.assign({}, s, { bnDigits: false }));
    if (state.date2 && TYPES[state.type].date2) t += "\n" + { due: "Due date", valid: "Valid until", delivery: "Delivery date" }[TYPES[state.type].date2] + ": " + fmtDate(state.date2, Object.assign({}, s, { lang: "en", bnDigits: false }));
    return t + "\n\nThank you!";
  }
  function shareLink() {
    if (!window.LZString) return toast("Could not create a link here.", "error");
    var d = clone(state), note = "";
    var enc = window.LZString.compressToEncodedURIComponent(JSON.stringify(d));
    if (enc.length > 7000) { d.from.logo = ""; d.sign.img = ""; enc = window.LZString.compressToEncodedURIComponent(JSON.stringify(d)); note = " (logo and signature left out to keep the link short)"; }
    var url = location.origin + location.pathname + "#d=" + enc;
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast("Link copied" + note, "ok"); }).catch(function () {
      modal({ title: "Shareable link", html: '<p>Copy this link. Anyone who opens it gets an editable copy of this document.</p><textarea rows="4" readonly style="width:100%">' + esc(url) + "</textarea>", actions: [{ label: "Close", value: 1, primary: true }] });
    });
  }
  function backup() {
    var data = { app: "wwt-invoice-maker", v: 1, exported: new Date().toISOString(), docs: docsAll(), clients: LS.get(K.clients, []), products: LS.get(K.products, []), profile: LS.get(K.profile, null), counters: getCounters() };
    downloadBlob(new Blob([JSON.stringify(data)], { type: "application/json" }), "invoice-maker-backup-" + todayISO() + ".json");
    toast("Backup downloaded", "ok");
  }
  function restore(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var data = JSON.parse(fr.result);
        if (!data || data.app !== "wwt-invoice-maker") throw new Error();
        function merge(key, arr, idf) { var cur = LS.get(key, []), ids = {}; cur.forEach(function (x) { ids[idf(x)] = 1; }); (arr || []).forEach(function (x) { if (!ids[idf(x)]) cur.push(x); }); LS.set(key, cur); }
        merge(K.docs, data.docs, function (x) { return x.id; });
        merge(K.clients, data.clients, function (x) { return clientKey(x); });
        merge(K.products, data.products, function (x) { return String(x.name).toLowerCase(); });
        if (data.profile && !LS.get(K.profile, null)) LS.set(K.profile, data.profile);
        var c = getCounters(); Object.keys(data.counters || {}).forEach(function (k) { if (!c[k] || (data.counters[k].next || 0) > (c[k].next || 0)) c[k] = data.counters[k]; }); LS.set(K.counters, c);
        updateCount(); fillClientPick(); fillProdList();
        toast("Backup restored: " + (data.docs || []).length + " documents", "ok");
        openDrawer("docs");
      } catch (e) { toast("That file is not an Invoice Maker backup.", "error"); }
    };
    fr.readAsText(file);
  }
  async function pasteItems() {
    var txt = await modal({
      title: "Paste items",
      html: '<p>Copy rows from Excel, Google Sheets or a CSV file and paste them below. Columns in this order: <b>Item, Qty, Rate</b>, and optionally <b>Unit, Description</b>.</p><textarea id="pasteBox" rows="8" style="width:100%" placeholder="Website design\t1\t45000\nHosting\t12\t800\tmonth"></textarea>',
      actions: [{ label: "Cancel", value: null }, { label: "Add items", primary: true, value: undefined }],
      collect: function (b) { return $("#pasteBox", b).value; }
    });
    if (!txt) return;
    var rows = txt.split(/\r?\n/).map(function (l) { return l.indexOf("\t") > -1 ? l.split("\t") : parseCsvLine(l); }).filter(function (r) { return r.join("").trim(); });
    if (rows.length > 1 && !/\d/.test((rows[0][1] || "") + (rows[0][2] || ""))) rows.shift(); // header row
    var added = 0;
    if (state.items.length === 1 && !state.items[0].name && !num(state.items[0].rate)) state.items = [];
    rows.forEach(function (r) {
      var name = (r[0] || "").trim(); if (!name) return;
      state.items.push(newItem({ name: name, qty: (r[1] || "1").trim(), rate: (r[2] || "").trim().replace(/[^\d.,-]/g, ""), unit: (r[3] || "").trim(), desc: (r[4] || "").trim() }));
      added++;
    });
    if (!state.items.length) state.items.push(newItem());
    renderItems(); changed(); toast(added + " item" + (added === 1 ? "" : "s") + " added", "ok");
  }
  function parseCsvLine(l) { var out = [], cur = "", q = false; for (var i = 0; i < l.length; i++) { var ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === "," || ch === ";") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; }
  async function addFromLib() {
    var pr = LS.get(K.products, []);
    if (!pr.length) { openDrawer("products"); return; }
    var s = Object.assign({}, state.settings, { bnDigits: false });
    var ids = await modal({
      title: "Add from my products",
      html: '<div class="im-pick">' + pr.map(function (p) { return '<label><input type="checkbox" value="' + esc(p.id) + '"><span><b>' + esc(p.name) + "</b>" + (p.desc ? "<br><small>" + esc(p.desc) + "</small>" : "") + "</span><b>" + (p.rate ? esc(money(num(p.rate), s)) : "") + "</b></label>"; }).join("") + "</div>",
      actions: [{ label: "Cancel", value: null }, { label: "Add selected", primary: true, value: undefined }],
      collect: function (b) { return $$("input:checked", b).map(function (i) { return i.value; }); }
    });
    if (!ids || !ids.length) return;
    if (state.items.length === 1 && !state.items[0].name && !num(state.items[0].rate)) state.items = [];
    ids.forEach(function (id) { var p = pr.filter(function (x) { return x.id === id; })[0]; if (p) state.items.push(newItem({ name: p.name, desc: p.desc || "", unit: p.unit || "", rate: p.rate || "", tax: p.tax || "", sku: p.sku || "" })); });
    renderItems(); changed();
  }
  async function editLabels() {
    var lang = state.settings.lang, cur = (state.labels && state.labels[lang]) || {};
    var html = '<p>Change any word printed on the document (' + (lang === "bn" ? "বাংলা" : "English") + "). Leave a box empty to use the default.</p>" +
      LABEL_GROUPS.map(function (g) { return '<div class="im-sublabel" style="margin:12px 0 6px">' + g[0] + '</div><div class="im-labels">' + g[1].map(function (k) { return "<span>" + esc(L.en[k]) + '</span><input data-lk="' + k + '" placeholder="' + esc(L[lang][k]) + '" value="' + esc(cur[k] || "") + '">'; }).join("") + "</div>"; }).join("");
    var v = await modal({ title: "Rename labels", html: html, actions: [{ label: "Reset all", value: "reset" }, { label: "Cancel", value: null }, { label: "Apply", primary: true, value: undefined }], collect: function (b) { var o = {}; $$("[data-lk]", b).forEach(function (i) { if (i.value.trim()) o[i.dataset.lk] = i.value.trim(); }); return o; } });
    if (v === null) return;
    state.labels = state.labels || {};
    state.labels[lang] = v === "reset" ? {} : v;
    changed(); toast("Labels updated", "ok");
  }
  async function fillSample() {
    if (!isBlank()) { var ok = await modal({ title: "Replace with sample data?", text: "Your current entries in this document will be replaced.", actions: [{ label: "Cancel", value: false }, { label: "Replace", value: true, danger: true }] }); if (!ok) return; }
    var bn = state.settings.lang === "bn";
    Object.assign(state.from, { name: state.from.name || "Northwind Studio", address: state.from.address || "House 12, Road 5, Dhanmondi\nDhaka 1205, Bangladesh", phone: state.from.phone || "+880 1700-000000", email: state.from.email || "hello@northwind.example", website: state.from.website || "www.northwind.example" });
    state.to = { name: "Rahim Uddin", company: "Green Leaf Traders", address: "45 Agrabad C/A\nChattogram 4100", phone: "+880 1800-000000", email: "rahim@greenleaf.example", taxId: "" };
    state.items = [
      newItem({ name: bn ? "ওয়েবসাইট ডিজাইন ও ডেভেলপমেন্ট" : "Website design & development", desc: bn ? "হোম পেজ + ৫টি ভেতরের পেজ, মোবাইল-ফ্রেন্ডলি" : "Home page + 5 inner pages, mobile friendly", qty: "1", unit: "", rate: "45000" }),
      newItem({ name: bn ? "লোগো ও ব্র্যান্ড কিট" : "Logo & brand kit", desc: bn ? "৩টি কনসেপ্ট, ২ বার সংশোধন" : "3 concepts, 2 rounds of changes", qty: "1", rate: "15000" }),
      newItem({ name: bn ? "হোস্টিং ও মেইনটেন্যান্স" : "Hosting & maintenance", qty: "12", unit: bn ? "মাস" : "month", rate: "800" }),
      newItem({ name: bn ? "এসইও সেটআপ" : "SEO setup", qty: "1", rate: "8000" })
    ];
    state.notes = bn ? "কাজের অগ্রগতি প্রতি সপ্তাহে জানানো হবে।" : "Progress updates will be shared every week.";
    state.terms = bn ? "৫০% অগ্রিম, বাকি ৫০% কাজ শেষে।\nইনভয়েসের তারিখ থেকে ১৫ দিনের মধ্যে পরিশোধযোগ্য।" : "50% advance, the remaining 50% on delivery.\nPlease pay within 15 days of the invoice date.";
    state.payment = state.payment || (bn ? "ব্যাংক: ডাচ্‌-বাংলা ব্যাংক, ধানমন্ডি শাখা\nহিসাব নং: 123.456.7890\nবিকাশ (মার্চেন্ট): 01700-000000" : "Bank: Example Bank, Dhanmondi branch\nAccount: Northwind Studio · 123 456 7890\nbKash (merchant): 01700-000000");
    state.discount = { value: "5", type: "%" };
    fillForm(document); refreshEditor(); changed();
  }

  /* shared link on open */
  function readHash() {
    var m = location.hash.match(/^#d=(.+)$/);
    if (!m || !window.LZString) return null;
    try { var d = JSON.parse(window.LZString.decompressFromEncodedURIComponent(m[1])); history.replaceState(null, "", location.pathname + location.search); if (d && d.items) { d.id = uid(); return d; } } catch (e) { /* ignore */ }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * Build static parts of the UI and wire up events
   * ------------------------------------------------------------------ */
  function buildUI() {
    $("#typeTabs").innerHTML = TYPE_ORDER.map(function (t) { return '<button type="button" role="tab" data-type="' + t + '">' + TYPES[t].name + "</button>"; }).join("");
    $("#currencySel").innerHTML = CURRENCIES.map(function (c) { return '<option value="' + c[0] + '">' + c[0] + " – " + c[2] + " (" + c[1] + ")</option>"; }).join("");
    $("#fontSel").innerHTML = FONTS.map(function (f) { return '<option value="' + f + '" style="font-family:\'' + f + '\'">' + f + "</option>"; }).join("");
    $("#tplGrid").innerHTML = TEMPLATES.map(function (t) { return '<button type="button" class="im-tpl" data-tpl="' + t[0] + '" aria-pressed="false"><div class="im-tpl-thumb"></div>' + t[1] + "</button>"; }).join("");
    $("#swatches").insertAdjacentHTML("afterbegin", ACCENTS.map(function (c) { return '<button type="button" class="im-swatch" data-c="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>'; }).join(""));
    $("#taxPresets").innerHTML = TAX_PRESETS.map(function (p, i) { return '<button type="button" data-preset="' + i + '">' + esc(p[0]) + "</button>"; }).join("");
    try { var probe = new File(["x"], "x.pdf", { type: "application/pdf" }); $("#actShare").hidden = !(navigator.canShare && navigator.canShare({ files: [probe] })); } catch (e) { /* ignore */ }
  }

  function wire() {
    document.addEventListener("input", onBind);
    document.addEventListener("change", onBind);

    $("#typeTabs").addEventListener("click", function (e) { var b = e.target.closest("[data-type]"); if (b) switchType(b.dataset.type); });

    var items = $("#items");
    items.addEventListener("input", onItemInput);
    items.addEventListener("change", function (e) { if (e.target.dataset.f === "name" || e.target.tagName === "SELECT") onItemInput(e); });
    items.addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]"); if (!del) return;
      var i = itemIndex(del); if (i < 0) return;
      if (state.items.length === 1) state.items[0] = newItem(); else state.items.splice(i, 1);
      renderItems(); changed();
    });
    items.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.tagName === "INPUT" && !e.isComposing) {
        e.preventDefault();
        var i = itemIndex(e.target);
        if (i === state.items.length - 1) addItem(); else { var nx = $$(".it")[i + 1]; if (nx) $(".it-name", nx).focus(); }
      }
    });
    if (window.Sortable) window.Sortable.create(items, {
      handle: ".it-handle", animation: 150, ghostClass: "sortable-ghost", chosenClass: "sortable-chosen",
      onEnd: function () { var order = $$(".it", items).map(function (r) { return r.dataset.id; }); state.items.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); }); renderItems(); changed(); }
    });
    $("#addItem").addEventListener("click", function () { addItem(); });
    $("#pasteItems").addEventListener("click", pasteItems);
    $("#addFromLib").addEventListener("click", addFromLib);

    $("#taxList").addEventListener("input", function (e) { var el = e.target; if (el.dataset.t == null) return; state.tax.list[+el.dataset.t][el.dataset.tf] = el.value; changed(); });
    $("#taxList").addEventListener("click", function (e) {
      if (e.target.id === "addTax") { state.tax.list.push({ name: "", rate: "" }); renderTaxList(); changed(); var ins = $$("#taxList [data-tf=name]"); ins[ins.length - 1].focus(); }
      var d = e.target.closest("[data-tdel]"); if (d) { state.tax.list.splice(+d.dataset.tdel, 1); renderTaxList(); changed(); }
    });
    $("#taxPresets").addEventListener("click", function (e) {
      var b = e.target.closest("[data-preset]"); if (!b) return; var p = TAX_PRESETS[+b.dataset.preset];
      state.tax.mode = p[1]; state.tax.list = p[2].map(function (x) { return { name: x[0], rate: String(x[1]) }; });
      fillForm($("#editor")); refreshEditor(); changed();
    });

    $("#metaList").addEventListener("input", function (e) { var el = e.target; if (el.dataset.m == null) return; state.meta[+el.dataset.m][el.dataset.mf] = el.value; changed(); });
    $("#metaList").addEventListener("click", function (e) { var d = e.target.closest("[data-mdel]"); if (d) { state.meta.splice(+d.dataset.mdel, 1); renderMeta(); changed(); } });
    $("#addMeta").addEventListener("click", function () { state.meta.push({ k: "", v: "" }); renderMeta(); var ins = $$("#metaList [data-mf=k]"); ins[ins.length - 1].focus(); });

    onFiles($("#logoInput"), function (f) { setLogo(f[0]); });
    $("#logoRemove").addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); state.from.logo = ""; state.from.logoAR = ""; renderLogo(); changed(); });
    onFiles($("#sigInput"), function (f) { readImage(f[0], 700, 260).then(function (u) { state.sign.img = u; state.sign.imgMode = "upload"; refreshEditor(); changed(); }).catch(function (err) { toast(err.message, "error"); }); });
    onFiles($("#restoreInput"), function (f) { restore(f[0]); });

    $("#swatches").addEventListener("click", function (e) { var b = e.target.closest("[data-c]"); if (!b) return; state.settings.accent = b.dataset.c; fillForm($("#designCard")); refreshEditor(); changed(); });
    $("#tplGrid").addEventListener("click", function (e) { var b = e.target.closest("[data-tpl]"); if (!b) return; state.settings.template = b.dataset.tpl; refreshEditor(); changed(); });
    $("#designCard").addEventListener("toggle", function () { if ($("#designCard").open) thumbsSoon(); });

    $("#clientPick").addEventListener("change", function () {
      var c = LS.get(K.clients, []).filter(function (x) { return x.id === this.value; }, this)[0]; if (!c) return;
      state.to = { name: c.name || "", company: c.company || "", address: c.address || "", phone: c.phone || "", email: c.email || "", taxId: c.taxId || "" };
      if (c.ship) state.ship = clone(c.ship);
      fillForm($("#editor")); refreshEditor(); changed(); this.value = "";
      toast("Client filled in");
    });
    $("#saveClient").addEventListener("click", function () { rememberClient(false); });
    $("#saveProfile").addEventListener("click", saveProfile);

    $("#btnNew").addEventListener("click", function () { newDoc(); });
    $("#btnSave").addEventListener("click", function () { saveDoc(); });
    $("#btnSaved").addEventListener("click", function () { openDrawer("docs"); });
    $("#btnPdf").addEventListener("click", downloadPdf);
    $("#btnPdfM").addEventListener("click", downloadPdf);
    $("#btnConvert").addEventListener("click", function () { convert(this.dataset.to); });
    $("#editLabels").addEventListener("click", editLabels);

    var more = $("#moreMenu"), mb = $("#btnMore");
    function closeMore() { more.hidden = true; mb.setAttribute("aria-expanded", "false"); }
    mb.addEventListener("click", function (e) { e.stopPropagation(); more.hidden = !more.hidden; mb.setAttribute("aria-expanded", String(!more.hidden)); if (!more.hidden) $("button", more).focus(); });
    document.addEventListener("click", function (e) { if (!more.hidden && !e.target.closest(".im-menu-wrap")) closeMore(); });
    more.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeMore(); mb.focus(); } });
    more.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]"); if (!b) return; closeMore();
      var a = b.dataset.act;
      if (a === "print") printDoc();
      else if (a === "png") downloadPng();
      else if (a === "share") sharePdf();
      else if (a === "email") {
        var subj = lbl("t_" + state.type) + " " + state.number + (state.from.name ? " – " + state.from.name : "");
        downloadPdf().then(function () { location.href = "mailto:" + encodeURIComponent(state.to.email || "") + "?subject=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(shareText() + "\n\n(The PDF has been downloaded. Please attach it to this email.)"); });
      }
      else if (a === "whatsapp") { var ph = String(state.to.phone || "").replace(/[^\d]/g, ""); window.open("https://wa.me/" + (ph.length >= 10 ? ph : "") + "?text=" + encodeURIComponent(shareText()), "_blank", "noopener"); }
      else if (a === "link") shareLink();
      else if (a === "duplicate") duplicate();
      else if (a === "sample") fillSample();
      else if (a === "clearItems") { state.items = [newItem()]; renderItems(); changed(); }
      else if (a === "backup") backup();
      else if (a === "restore") $("#restoreInput").click();
    });

    /* drawer */
    $("#drawer").addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) return closeDrawer();
      var tab = e.target.closest("[data-tab]"); if (tab) { drawerTab = tab.dataset.tab; return renderDrawer(); }
      if (e.target.id === "exportCsv") return exportCsv();
      var li = e.target.closest("[data-doc]");
      if (li) {
        var id = li.dataset.doc, d = docsAll().filter(function (x) { return x.id === id; })[0]; if (!d) return;
        if (e.target.closest("[data-dopen]")) { (async function () { if (id !== state.id && !(await confirmLeave())) return; loadDoc(d); closeDrawer(); toast("Opened " + (d.number || "document")); })(); }
        else if (e.target.closest("[data-ddup]")) { loadDoc(d); duplicate(); }
        else if (e.target.closest("[data-ddel]")) {
          modal({ title: "Delete " + (d.number || "this document") + "?", text: "It will be removed from this browser. This cannot be undone.", actions: [{ label: "Cancel", value: false }, { label: "Delete", value: true, danger: true }] }).then(function (ok) {
            if (!ok) return; LS.set(K.docs, docsAll().filter(function (x) { return x.id !== id; })); updateCount(); renderDrawer(); toast("Deleted");
          });
        }
        return;
      }
      var cl = e.target.closest("[data-client]");
      if (cl) {
        var cid = cl.dataset.client;
        if (e.target.closest("[data-cuse]")) { var c = LS.get(K.clients, []).filter(function (x) { return x.id === cid; })[0]; if (c) { state.to = { name: c.name || "", company: c.company || "", address: c.address || "", phone: c.phone || "", email: c.email || "", taxId: c.taxId || "" }; if (c.ship) state.ship = clone(c.ship); fillForm(document); refreshEditor(); changed(); closeDrawer(); toast("Client filled in"); } }
        else if (e.target.closest("[data-cdel]")) { LS.set(K.clients, LS.get(K.clients, []).filter(function (x) { return x.id !== cid; })); fillClientPick(); renderDrawer(); }
        return;
      }
      var pr = e.target.closest("[data-prod]");
      if (pr) {
        var pid = pr.dataset.prod, p = LS.get(K.products, []).filter(function (x) { return x.id === pid; })[0];
        if (e.target.closest("[data-puse]") && p) { if (state.items.length === 1 && !state.items[0].name && !num(state.items[0].rate)) state.items = []; addItem({ name: p.name, desc: p.desc || "", unit: p.unit || "", rate: p.rate || "", tax: p.tax || "", sku: p.sku || "" }, false); toast(p.name + " added"); }
        else if (e.target.closest("[data-pdel]")) { LS.set(K.products, LS.get(K.products, []).filter(function (x) { return x.id !== pid; })); fillProdList(); renderDrawer(); }
      }
    });
    $("#drawer").addEventListener("input", function (e) {
      if (e.target.id === "docSearch") { docQuery = e.target.value; var pos = e.target.selectionStart; renderDrawer(); var s = $("#docSearch"); s.focus(); try { s.setSelectionRange(pos, pos); } catch (er) { /* ignore */ } }
    });
    $("#drawer").addEventListener("change", function (e) {
      if (e.target.id === "docFilter") { docFilter = e.target.value; renderDrawer(); }
      if (e.target.matches("[data-dstatus]")) {
        var id = e.target.closest("[data-doc]").dataset.doc, docs = docsAll();
        docs.forEach(function (d) { if (d.id === id) d.status = e.target.value; }); LS.set(K.docs, docs);
        if (id === state.id) { state.status = e.target.value; fillForm($("#editor")); changed(); }
        renderDrawer();
      }
    });
    $("#drawer").addEventListener("submit", function (e) {
      if (e.target.id !== "prodForm") return; e.preventDefault();
      var f = e.target, list = LS.get(K.products, []);
      list.push({ id: uid(), name: f.name.value.trim(), rate: f.rate.value.trim(), unit: f.unit.value.trim(), desc: f.desc.value.trim(), tax: "", sku: "" });
      LS.set(K.products, list); fillProdList(); renderDrawer(); toast("Product added", "ok");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !$("#drawer").hidden && $("#modal").hidden) closeDrawer();
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); saveDoc(); }
      if (mod && e.key.toLowerCase() === "p") { e.preventDefault(); printDoc(); }
    });
    window.addEventListener("pagehide", function () { LS.set(K.cur, state); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") LS.set(K.cur, state); });
    window.addEventListener("beforeprint", function () { if (!$("#printRoot").firstChild) fillPrint(); });
    window.addEventListener("afterprint", function () { $("#printRoot").innerHTML = ""; });

    /* zoom + mobile view */
    $(".pv-zoom").addEventListener("click", function (e) {
      var b = e.target.closest("[data-zoom]"); if (!b) return;
      var steps = [0.5, 0.67, 0.8, 1, 1.25, 1.5], cur = zoom === "fit" ? curScale : zoom;
      if (b.dataset.zoom === "fit") zoom = "fit";
      else if (b.dataset.zoom === "+") zoom = steps.filter(function (x) { return x > cur + 0.01; })[0] || 1.5;
      else zoom = steps.slice().reverse().filter(function (x) { return x < cur - 0.01; })[0] || 0.5;
      layoutPreview();
    });
    $$(".im-mtabs [data-view]").forEach(function (b) {
      b.addEventListener("click", function () {
        document.body.dataset.view = b.dataset.view;
        $$(".im-mtabs [data-view]").forEach(function (x) { x.classList.toggle("on", x === b); });
        window.scrollTo(0, 0); if (b.dataset.view === "preview") setTimeout(layoutPreview, 20);
      });
    });
    if ("ResizeObserver" in window) new ResizeObserver(debounce(layoutPreview, 60)).observe(stage);
    else window.addEventListener("resize", debounce(layoutPreview, 100));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutPreview);
  }

  /* ------------------------------------------------------------------ *
   * Start
   * ------------------------------------------------------------------ */
  function init() {
    host = $("#docHost"); stage = $("#stage"); sizer = $("#sizer"); scaleBox = $("#scaleBox");
    buildUI();
    var shared = readHash(), cur = LS.get(K.cur, null);
    state = shared ? upgrade(shared) : cur && cur.items ? upgrade(cur) : defaultDoc("invoice");
    dirty = !!shared || (cur ? !isSaved(state.id) && !isBlank() : false);
    fillForm(document);
    sigPad.init();
    refreshEditor();
    wire();
    render();
    updateCount(); fillClientPick(); fillProdList();
    if (shared) toast("Opened a shared document. Save it to keep a copy.", "ok");
    window.__invoiceMaker = { get state() { return state; }, calc: calc, amountWords: amountWords, buildPdf: buildPdf, computePlan: computePlan, render: render };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
