/* Image / PDF → Excel, Word, CSV table extractor.
 * Runs 100% in the browser. Uses engine.js (window.TableEngine), PDF.js,
 * and loads Tesseract.js (OCR), ExcelJS and JSZip only when they are needed. */
(function () {
  'use strict';
  var E = window.TableEngine;

  /* ---------- Translations ---------- */
  var translations = {
    en: {
      title: 'Image & PDF to Excel / Word Table Extractor',
      subtitle: 'Turn tables in photos, screenshots, scanned PDFs and normal PDFs into editable Excel, Word or CSV. Merged cells, wrapped rows and Bangla text are handled. Everything runs in your browser; nothing is uploaded.',
      dropTitle: 'Drop PDFs or images here, or click to choose',
      dropHint: 'You can also paste a screenshot with Ctrl+V',
      typeShot: 'Screenshot',
      settings: 'Settings',
      ocrLang: 'Text language (for images and scans)',
      detect: 'Find tables',
      detectAuto: 'Automatically (all tables on the page)',
      detectPage: 'Treat each page as one table',
      pdfText: 'PDF text',
      pdfAuto: 'Use the PDF text, read scanned pages with OCR',
      pdfOcr: 'Always read with OCR (if the PDF text is wrong)',
      optWrap: 'Join wrapped lines', optWrapHint: 'A description that runs onto a second line stays in one row.',
      optBreaks: 'Keep line breaks inside cells', optBreaksHint: 'Off: lines inside a cell are joined with a space.',
      optDigits: 'Convert Bangla digits to 0-9', optDigitsHint: '১২৩ becomes 123, so Excel can calculate with it.',
      pages: '{n} page(s)', selectedPages: '{s} of {n} pages selected',
      selectAll: 'Select all', deselectAll: 'Deselect all',
      run: 'Extract tables', rerun: 'Extract again', cancel: 'Cancel',
      loadingFile: 'Opening {name}…',
      readingPdf: 'Page {i} of {t}: reading text and lines…',
      rendering: 'Page {i} of {t}: preparing the image…',
      loadingOcr: 'Loading the text reader (first time only, about 3–8 MB)…',
      ocr: 'Page {i} of {t}: reading text (OCR) {p}%',
      refine: 'Page {i} of {t}: checking unclear cells {a}/{b}',
      analysing: 'Page {i} of {t}: finding tables…',
      done: 'Done: {n} table(s) found. Check the yellow cells, then download.',
      doneNone: 'No table found. Try "Treat each page as one table" in Settings, or drag over the table with "Select area".',
      cancelled: 'Stopped.',
      resTitle: '{n} table(s) found',
      tableChip: '{label} · {r}×{c}',
      areaChip: '{label} · selected area',
      pageN: 'Page {n}',
      dlExcel: 'Excel (.xlsx)', dlWord: 'Word (.docx)', dlCsv: 'CSV (this table)', copy: 'Copy table',
      copied: 'Table copied. Paste it into Excel, Google Sheets or Word.',
      exHeader: 'First row is a header', exJoin: 'Join tables that continue on the next page', exOne: 'All tables on one Excel sheet', exText: 'Keep numbers as text',
      legendLow: 'Yellow = please check (OCR is not sure)',
      selectArea: 'Select area', rotate: 'Rotate page',
      areaHint: 'Drag a box around the table you want. Only that area is read.',
      undo: 'Undo', row: 'Row', col: 'Column',
      rowAboveT: 'Insert a row above', rowBelowT: 'Insert a row below', colLeftT: 'Insert a column on the left', colRightT: 'Insert a column on the right',
      delRow: 'Delete row', delCol: 'Delete column',
      joinUp: 'Join with row above', joinUpT: 'Move this row’s text into the row above (for wrapped lines)',
      merge: 'Merge cells', unmerge: 'Split cell',
      noTable: 'Pick a table above.',
      building: 'Creating your file…',
      errPassword: 'This PDF is password-protected. Remove the password, then try again.',
      errInvalid: 'This file could not be opened. It may be damaged or not a supported type.',
      errType: 'Only PDF and image files (JPG, PNG, WEBP, BMP, GIF) are supported.',
      errOcr: 'The text reader could not be loaded. Check your internet connection and try again.',
      errGeneric: 'Something went wrong: {msg}',
      areaSmall: 'That area is too small. Drag a bigger box.',
      areaNone: 'No text found in that area.',
      howTitle: 'How to extract a table',
      how1: 'Drop a PDF, a photo or a screenshot (or paste one with Ctrl+V).',
      how2: 'The tool finds every table, reads the text and keeps rows, columns and merged cells.',
      how3: 'Fix anything marked yellow right in the table. Use "Select area" if you only need one part of a page.',
      how4: 'Download Excel, Word or CSV, or copy the table and paste it anywhere.',
      whyTitle: 'What makes it different',
      why1: 'Private: your files never leave your device.',
      why2: 'Keeps merged header cells in Excel and Word.',
      why3: 'Joins wrapped lines (long descriptions in bank statements) into one row.',
      why4: 'Straightens tilted photos, fixes shadows and reads Bangla and English.',
      why5: 'Numbers become real Excel numbers; IDs, phone and account numbers stay exactly as written.',
      why6: 'Tables that continue over many pages can be joined into one.',
      faqTitle: 'Questions',
      faq1q: 'Are my files uploaded?', faq1a: 'No. PDF reading, text recognition (OCR) and the Excel/Word files are all made in your browser. Only the OCR language data is downloaded once.',
      faq2q: 'Which tables work best?', faq2a: 'Clear photos and scans at normal size. For phone photos, hold the phone straight above the page in good light. Tables with lines are read most exactly, but tables without lines work too.',
      faq3q: 'The columns are wrong. What can I do?', faq3a: 'Use "Select area" and drag only over the table, or switch "Find tables" to "Treat each page as one table". You can also merge, split, add and delete rows and columns before downloading.',
      faq4q: 'Does it read Bangla?', faq4a: 'Yes. Choose "বাংলা + English" in Settings. Turn on "Convert Bangla digits to 0-9" if you want to calculate with the numbers in Excel.',
      lang: 'বাংলা'
    },
    bn: {
      title: 'ছবি ও PDF থেকে Excel / Word টেবিল এক্সট্র্যাক্টর',
      subtitle: 'ছবি, স্ক্রিনশট, স্ক্যান করা PDF বা সাধারণ PDF-এর টেবিলকে এডিটযোগ্য Excel, Word বা CSV বানান। মার্জ করা সেল, দুই লাইনে ভাঙা লেখা আর বাংলা লেখাও ঠিকমতো আসে। সবকিছু আপনার ব্রাউজারেই হয়, কিছুই আপলোড হয় না।',
      dropTitle: 'PDF বা ছবি এখানে ছেড়ে দিন, বা ক্লিক করে বাছাই করুন',
      dropHint: 'Ctrl+V চেপে স্ক্রিনশটও পেস্ট করতে পারেন',
      typeShot: 'স্ক্রিনশট',
      settings: 'সেটিংস',
      ocrLang: 'লেখার ভাষা (ছবি ও স্ক্যানের জন্য)',
      detect: 'টেবিল খোঁজা',
      detectAuto: 'স্বয়ংক্রিয় (পেজের সব টেবিল)',
      detectPage: 'প্রতিটি পেজকে একটি টেবিল ধরুন',
      pdfText: 'PDF-এর লেখা',
      pdfAuto: 'PDF-এর লেখা ব্যবহার করুন, স্ক্যান পেজ OCR দিয়ে পড়ুন',
      pdfOcr: 'সবসময় OCR দিয়ে পড়ুন (PDF-এর লেখা ভুল হলে)',
      optWrap: 'ভাঙা লাইন জোড়া দিন', optWrapHint: 'দুই লাইনে যাওয়া বিবরণ একই সারিতে থাকবে।',
      optBreaks: 'সেলের ভেতরের লাইন ব্রেক রাখুন', optBreaksHint: 'বন্ধ থাকলে সেলের লাইনগুলো স্পেস দিয়ে জোড়া হবে।',
      optDigits: 'বাংলা সংখ্যাকে 0-9 করুন', optDigitsHint: '১২৩ হবে 123, যাতে Excel হিসাব করতে পারে।',
      pages: '{n}টি পেজ', selectedPages: '{n}টির মধ্যে {s}টি পেজ বাছাই করা',
      selectAll: 'সব সিলেক্ট', deselectAll: 'সব বাদ দিন',
      run: 'টেবিল বের করুন', rerun: 'আবার বের করুন', cancel: 'বাতিল',
      loadingFile: '{name} খোলা হচ্ছে…',
      readingPdf: 'পেজ {i}/{t}: লেখা ও লাইন পড়া হচ্ছে…',
      rendering: 'পেজ {i}/{t}: ছবি তৈরি হচ্ছে…',
      loadingOcr: 'লেখা পড়ার টুল লোড হচ্ছে (শুধু প্রথমবার, প্রায় ৩–৮ MB)…',
      ocr: 'পেজ {i}/{t}: লেখা পড়া হচ্ছে (OCR) {p}%',
      refine: 'পেজ {i}/{t}: অস্পষ্ট সেল আবার দেখা হচ্ছে {a}/{b}',
      analysing: 'পেজ {i}/{t}: টেবিল খোঁজা হচ্ছে…',
      done: 'শেষ: {n}টি টেবিল পাওয়া গেছে। হলুদ সেলগুলো একবার দেখে নিন, তারপর ডাউনলোড করুন।',
      doneNone: 'কোনো টেবিল পাওয়া যায়নি। সেটিংসে "প্রতিটি পেজকে একটি টেবিল ধরুন" দিন, অথবা "এরিয়া সিলেক্ট" দিয়ে টেবিলের ওপর বক্স টানুন।',
      cancelled: 'থামানো হয়েছে।',
      resTitle: '{n}টি টেবিল পাওয়া গেছে',
      tableChip: '{label} · {r}×{c}',
      areaChip: '{label} · সিলেক্ট করা অংশ',
      pageN: 'পেজ {n}',
      dlExcel: 'Excel (.xlsx)', dlWord: 'Word (.docx)', dlCsv: 'CSV (এই টেবিল)', copy: 'টেবিল কপি',
      copied: 'টেবিল কপি হয়েছে। Excel, Google Sheets বা Word-এ পেস্ট করুন।',
      exHeader: 'প্রথম সারি হেডার', exJoin: 'পরের পেজে চলে যাওয়া টেবিল জোড়া দিন', exOne: 'সব টেবিল একই Excel শিটে', exText: 'সংখ্যাকে লেখা হিসেবে রাখুন',
      legendLow: 'হলুদ = একবার দেখে নিন (OCR নিশ্চিত নয়)',
      selectArea: 'এরিয়া সিলেক্ট', rotate: 'পেজ ঘোরান',
      areaHint: 'যে টেবিলটি দরকার তার চারপাশে বক্স টানুন। শুধু ওই অংশটাই পড়া হবে।',
      undo: 'আনডু', row: 'সারি', col: 'কলাম',
      rowAboveT: 'ওপরে সারি যোগ', rowBelowT: 'নিচে সারি যোগ', colLeftT: 'বাঁয়ে কলাম যোগ', colRightT: 'ডানে কলাম যোগ',
      delRow: 'সারি মুছুন', delCol: 'কলাম মুছুন',
      joinUp: 'ওপরের সারির সাথে জোড়া', joinUpT: 'এই সারির লেখা ওপরের সারিতে নিয়ে যান (ভাঙা লাইনের জন্য)',
      merge: 'সেল মার্জ', unmerge: 'সেল আলাদা',
      noTable: 'ওপর থেকে একটি টেবিল বাছাই করুন।',
      building: 'ফাইল তৈরি হচ্ছে…',
      errPassword: 'এই PDF পাসওয়ার্ড দিয়ে সুরক্ষিত। পাসওয়ার্ড সরিয়ে আবার চেষ্টা করুন।',
      errInvalid: 'ফাইলটি খোলা গেল না। এটি নষ্ট বা অসমর্থিত হতে পারে।',
      errType: 'শুধু PDF আর ছবি (JPG, PNG, WEBP, BMP, GIF) দেওয়া যাবে।',
      errOcr: 'লেখা পড়ার টুল লোড হলো না। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
      errGeneric: 'সমস্যা হয়েছে: {msg}',
      areaSmall: 'অংশটি খুব ছোট। আরেকটু বড় বক্স টানুন।',
      areaNone: 'ওই অংশে কোনো লেখা পাওয়া যায়নি।',
      howTitle: 'কীভাবে টেবিল বের করবেন',
      how1: 'PDF, ছবি বা স্ক্রিনশট দিন (অথবা Ctrl+V দিয়ে পেস্ট করুন)।',
      how2: 'টুলটি সব টেবিল খুঁজে লেখা পড়ে, সারি, কলাম আর মার্জ করা সেল ঠিক রাখে।',
      how3: 'হলুদ চিহ্নিত সেল টেবিলেই ঠিক করুন। পেজের একটা অংশ দরকার হলে "এরিয়া সিলেক্ট" ব্যবহার করুন।',
      how4: 'Excel, Word বা CSV ডাউনলোড করুন, অথবা টেবিল কপি করে যেকোনো জায়গায় পেস্ট করুন।',
      whyTitle: 'কেন এটা আলাদা',
      why1: 'প্রাইভেট: আপনার ফাইল আপনার ডিভাইস থেকে কোথাও যায় না।',
      why2: 'Excel আর Word-এ মার্জ করা হেডার সেল ঠিক থাকে।',
      why3: 'ব্যাংক স্টেটমেন্টের লম্বা বিবরণের মতো ভাঙা লাইন এক সারিতে জোড়া দেয়।',
      why4: 'বাঁকা ছবি সোজা করে, ছায়া ঠিক করে, বাংলা ও ইংরেজি পড়ে।',
      why5: 'সংখ্যা Excel-এ আসল সংখ্যা হয়; আইডি, ফোন ও অ্যাকাউন্ট নম্বর ঠিক যেমন লেখা তেমনই থাকে।',
      why6: 'অনেক পেজ জুড়ে থাকা টেবিল একটিতে জোড়া দেওয়া যায়।',
      faqTitle: 'প্রশ্ন',
      faq1q: 'আমার ফাইল কি আপলোড হয়?', faq1a: 'না। PDF পড়া, লেখা চেনা (OCR) আর Excel/Word ফাইল বানানো সব আপনার ব্রাউজারেই হয়। শুধু OCR-এর ভাষার ডেটা একবার ডাউনলোড হয়।',
      faq2q: 'কোন টেবিল সবচেয়ে ভালো আসে?', faq2a: 'পরিষ্কার ছবি ও স্ক্যান। ফোনে ছবি তুললে আলোতে, পেজের ঠিক ওপর থেকে সোজা করে তুলুন। লাইনওয়ালা টেবিল সবচেয়ে নিখুঁত আসে, লাইন ছাড়া টেবিলও কাজ করে।',
      faq3q: 'কলাম ভুল এসেছে, কী করব?', faq3a: '"এরিয়া সিলেক্ট" দিয়ে শুধু টেবিলের ওপর বক্স টানুন, অথবা "টেবিল খোঁজা" থেকে "প্রতিটি পেজকে একটি টেবিল ধরুন" দিন। ডাউনলোডের আগে সারি-কলাম মার্জ, আলাদা, যোগ ও মুছতেও পারবেন।',
      faq4q: 'বাংলা পড়তে পারে?', faq4a: 'হ্যাঁ। সেটিংসে "বাংলা + English" বাছাই করুন। Excel-এ হিসাব করতে চাইলে "বাংলা সংখ্যাকে 0-9 করুন" চালু করুন।',
      lang: 'English'
    }
  };

  /* ---------- basics ---------- */
  var PDFJS_VERSION = '3.11.174';
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VERSION + '/pdf.worker.min.js';
  var CDN = {
    tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    exceljs: 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js',
    jszip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'
  };
  var $ = function (id) { return document.getElementById(id); };
  var lang = 'en';
  try { var saved = localStorage.getItem('wt_te_lang'); if (saved && translations[saved]) lang = saved; } catch (e) { /* ignore */ }
  if (!translations[lang]) lang = 'en';
  function t(key, vars) {
    var s = (translations[lang] && translations[lang][key]) || translations.en[key] || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) { el.title = t(el.dataset.i18nTitle); });
    $('langBtn').textContent = t('lang');
    updatePageCount(); renderChips();
  }
  $('langBtn').addEventListener('click', function () {
    lang = lang === 'en' ? 'bn' : 'en';
    try { localStorage.setItem('wt_te_lang', lang); } catch (e) { /* ignore */ }
    applyLang();
  });

  var els = {
    drop: $('drop'), file: $('file'), status: $('status'), bar: $('bar'), fill: $('barFill'),
    pagesBox: $('pagesBox'), thumbs: $('thumbs'), pageCount: $('pageCount'), toggleAll: $('toggleAll'),
    run: $('runBtn'), cancel: $('cancelBtn'), results: $('results'), chips: $('chips'), resTitle: $('resTitle'),
    pv: $('pv'), ov: $('ov'), viewer: $('viewer'), vhint: $('vhint'), ed: $('ed'), pageLabel: $('pageLabel')
  };
  function setStatus(msg, isError) {
    els.status.textContent = msg || '';
    els.status.classList.toggle('error', !!isError);
  }
  function setProgress(p) {
    if (p == null) { els.bar.classList.remove('on'); els.fill.style.width = '0'; return; }
    els.bar.classList.add('on'); els.fill.style.width = Math.round(p * 100) + '%';
    els.bar.setAttribute('aria-valuenow', Math.round(p * 100));
  }
  function toast(msg) {
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 2600);
  }
  var scripts = {};
  function loadScript(src) {
    if (!scripts[src]) scripts[src] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { delete scripts[src]; rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
    return scripts[src];
  }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function opt(id) { var el = $(id); return el.type === 'checkbox' ? el.checked : el.value; }

  /* remember settings */
  ['optLang', 'optDetect', 'optPdf', 'optWrap', 'optBreaks', 'optDigits', 'exHeader', 'exJoin', 'exOne', 'exText'].forEach(function (id) {
    var el = $(id);
    try { var v = localStorage.getItem('wt_te_' + id); if (v != null) { if (el.type === 'checkbox') el.checked = v === '1'; else if ([].some.call(el.options, function (o) { return o.value === v; })) el.value = v; } } catch (e) { /* ignore */ }
    el.addEventListener('change', function () { try { localStorage.setItem('wt_te_' + id, el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value); } catch (e) { /* ignore */ } });
  });
  // first visit: pick Bangla OCR if the browser language is Bangla
  try { if (!localStorage.getItem('wt_te_optLang') && /^bn/i.test(navigator.language || '')) $('optLang').value = 'ben+eng'; } catch (e) { /* ignore */ }

  /* ---------- state ---------- */
  var pages = [];      // [{kind:'pdf'|'img', doc, num, file, name, label, rot, selected, data, P, tables, thumb}]
  var results = [];    // [{pg, table, label, area}]
  var cur = -1;        // index into results
  var viewPg = null;   // page shown in the viewer
  var busy = false, cancelFlag = false;
  var baseName = 'tables';
  var sel = null;      // editor selection {r0,c0,r1,c1}
  var undoStack = [];

  /* ---------- OCR worker ---------- */
  var ocr = { worker: null, langs: null, onProgress: null };
  async function getWorker(langs) {
    if (ocr.worker && ocr.langs === langs) return ocr.worker;
    if (ocr.worker) { try { await ocr.worker.terminate(); } catch (e) { /* ignore */ } ocr.worker = null; }
    setStatus(t('loadingOcr'));
    try { await loadScript(CDN.tesseract); } catch (e) { throw new Error('OCR_LOAD'); }
    var w = await Tesseract.createWorker(langs.split('+'), 1, {
      logger: function (m) { if (ocr.onProgress && m.status === 'recognizing text') ocr.onProgress(m.progress); }
    });
    ocr.worker = w; ocr.langs = langs;
    return w;
  }
  function grayToCanvas(g, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d'), id = ctx.createImageData(w, h), d = id.data;
    for (var i = 0, j = 0; i < g.length; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = g[i]; d[j + 3] = 255; }
    ctx.putImageData(id, 0, 0); return c;
  }
  function confOf(data) {
    var ws = (data.words || []).filter(function (w) { return w.text && w.text.trim(); });
    if (!ws.length) return 0;
    return ws.reduce(function (s, w) { return s + w.confidence; }, 0) / ws.length;
  }

  /* ---------- loading files ---------- */
  var IMG_RE = /^image\/(png|jpe?g|webp|bmp|gif)$/i, IMG_EXT = /\.(png|jpe?g|webp|bmp|gif)$/i;
  async function loadFiles(list) {
    if (busy) return;
    var files = Array.prototype.slice.call(list || []).filter(function (f) {
      return f.type === 'application/pdf' || /\.pdf$/i.test(f.name) || IMG_RE.test(f.type) || IMG_EXT.test(f.name);
    });
    if (!files.length) { setStatus(t('errType'), true); return; }
    clearAll();
    baseName = (files[0].name || 'tables').replace(/\.[^.]+$/, '') || 'tables';
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      setStatus(t('loadingFile', { name: f.name || 'image' }));
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        try {
          var doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
          for (var p = 1; p <= doc.numPages; p++) {
            pages.push({ kind: 'pdf', doc: doc, num: p, name: f.name, label: files.length > 1 ? f.name + ' · ' + t('pageN', { n: p }) : t('pageN', { n: p }), rot: 0, selected: true });
          }
        } catch (err) {
          setStatus(err && err.name === 'PasswordException' ? t('errPassword') : t('errInvalid'), true);
          if (files.length === 1) return;
        }
      } else {
        pages.push({ kind: 'img', file: f, name: f.name || 'image', label: f.name || 'image', rot: 0, selected: true });
      }
    }
    if (!pages.length) return;
    els.drop.classList.add('compact');
    els.pagesBox.hidden = false;
    renderThumbs();
    updatePageCount();
    if (pages.length <= 12) run(); else setStatus(t('selectedPages', { s: pages.length, n: pages.length }));
  }
  function clearAll() {
    pages.forEach(function (pg) { if (pg.thumbUrl) URL.revokeObjectURL(pg.thumbUrl); });
    pages = []; results = []; cur = -1; viewPg = null; sel = null; undoStack = [];
    els.thumbs.innerHTML = ''; els.results.hidden = true; setProgress(null);
  }

  function renderThumbs() {
    els.thumbs.innerHTML = '';
    pages.forEach(function (pg, i) {
      var li = document.createElement('li'); li.className = pg.selected ? 'sel' : ''; li.dataset.i = i;
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = pg.selected; cb.setAttribute('aria-label', pg.label);
      cb.addEventListener('click', function (e) { e.stopPropagation(); pg.selected = cb.checked; li.classList.toggle('sel', cb.checked); updatePageCount(); });
      var im = document.createElement('div'); im.className = 'im';
      var img = document.createElement('img'); img.alt = ''; im.appendChild(img);
      var cap = document.createElement('div'); cap.textContent = pg.kind === 'pdf' ? String(pg.num) : pg.name; cap.style.overflow = 'hidden'; cap.style.textOverflow = 'ellipsis'; cap.style.whiteSpace = 'nowrap';
      li.appendChild(cb); li.appendChild(im); li.appendChild(cap);
      li.addEventListener('click', function () {
        var k = results.findIndex(function (r) { return r.pg === pg; });
        if (k >= 0) selectResult(k); else if (pg.data) showPage(pg);
      });
      els.thumbs.appendChild(li);
      pg.li = li;
      makeThumb(pg).then(function (url) { img.src = url; }).catch(function () { /* ignore */ });
    });
  }
  async function makeThumb(pg) {
    if (pg.kind === 'img') { pg.thumbUrl = URL.createObjectURL(pg.file); return pg.thumbUrl; }
    var page = await pg.doc.getPage(pg.num), vp = page.getViewport({ scale: 1 });
    var s = 110 / vp.width, v2 = page.getViewport({ scale: s });
    var c = document.createElement('canvas'); c.width = Math.ceil(v2.width); c.height = Math.ceil(v2.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: v2 }).promise;
    return c.toDataURL('image/jpeg', 0.7);
  }
  function updatePageCount() {
    if (!pages.length) return;
    var s = pages.filter(function (p) { return p.selected; }).length;
    els.pageCount.textContent = t('selectedPages', { s: s, n: pages.length });
    els.toggleAll.textContent = s === pages.length ? t('deselectAll') : t('selectAll');
    els.run.disabled = !s || busy;
  }
  els.toggleAll.addEventListener('click', function () {
    var all = pages.every(function (p) { return p.selected; });
    pages.forEach(function (p) { p.selected = !all; if (p.li) { p.li.classList.toggle('sel', !all); p.li.querySelector('input').checked = !all; } });
    updatePageCount();
  });

  /* ---------- rendering sources ---------- */
  async function imageFileToCanvas(file, rot, maxPx) {
    var bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise(function (res, rej) {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () { URL.revokeObjectURL(url); res(im); }; im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('img')); };
        im.src = url;
      });
    }
    var w = bmp.width, h = bmp.height, s = Math.min(1, Math.sqrt((maxPx || 20e6) / (w * h)));
    return drawRotated(bmp, Math.round(w * s), Math.round(h * s), rot);
  }
  function drawRotated(src, w, h, rot) {
    var c = document.createElement('canvas'), sw = rot % 180 ? h : w, sh = rot % 180 ? w : h;
    c.width = sw; c.height = sh;
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sw, sh);
    ctx.translate(sw / 2, sh / 2); ctx.rotate(rot * Math.PI / 180);
    ctx.drawImage(src, -w / 2, -h / 2, w, h);
    return c;
  }
  async function renderPdfPage(pg, scale) {
    var page = await pg.doc.getPage(pg.num);
    var vp = page.getViewport({ scale: scale, rotation: (page.rotate + pg.rot) % 360 });
    var c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return c;
  }

  /* ---------- analysis ---------- */
  function analysisOpts() {
    return { detect: opt('optDetect'), joinWrapped: opt('optWrap'), lineBreaks: opt('optBreaks'), fixNumbers: true };
  }
  function check() { if (cancelFlag) throw new Error('CANCELLED'); }

  async function readPage(pg, i, total) {
    pg.data = null; pg.P = null; pg.tables = [];
    if (pg.kind === 'pdf' && opt('optPdf') !== 'ocr') {
      setStatus(t('readingPdf', { i: i, t: total }));
      var page = await pg.doc.getPage(pg.num);
      if (!pg.rot) {
        var d = await E.readPdfPage(page, 2, pdfjsLib);
        if (d.words.length >= 4 && !d.garbled) {
          pg.data = { words: d.words, segments: d.segments, width: d.width, height: d.height, isOcr: false };
          pg.view = { scale: 2, skew: 0 };
          return;
        }
      }
    }
    // OCR route
    setStatus(t('rendering', { i: i, t: total }));
    var canvas;
    if (pg.kind === 'pdf') {
      var pg1 = await pg.doc.getPage(pg.num), v1 = pg1.getViewport({ scale: 1 });
      var s = Math.min(300 / 72, Math.sqrt(14e6 / (v1.width * v1.height)));
      canvas = await renderPdfPage(pg, s);
    } else canvas = await imageFileToCanvas(pg.file, pg.rot, 24e6);
    check();
    await tick();
    var w = canvas.width, h = canvas.height;
    var id = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
    var gray = E.toGray(id.data, w, h); id = null;
    var P = E.prepareImage(gray, w, h, {});
    check();
    pg.view = { src: canvas, scale: P.scale, skew: P.skew, w: P.w, h: P.h };
    var langs = opt('optLang');
    var worker = await getWorker(langs);
    check();
    ocr.onProgress = function (p) { setStatus(t('ocr', { i: i, t: total, p: Math.round(p * 100) })); };
    setStatus(t('ocr', { i: i, t: total, p: 0 }));
    await worker.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1', user_defined_dpi: '300' });
    var res = await worker.recognize(grayToCanvas(P.ocrGray, P.w, P.h));
    ocr.onProgress = null;
    check();
    pg.data = { words: E.wordsFromTesseract(res.data), segments: P.lines, width: P.w, height: P.h, textH: P.textH, isOcr: true };
    pg.P = P;
  }

  async function refine(pg, tables, i, total) {
    if (!pg.data.isOcr || !pg.P || !tables.length) return;
    var worker = await getWorker(opt('optLang'));
    await E.refineTables(tables, pg.P, async function (img, psm) {
      check();
      await worker.setParameters({ tessedit_pageseg_mode: psm });
      var r = await worker.recognize(grayToCanvas(img.gray, img.w, img.h));
      return { text: r.data.text, conf: confOf(r.data) };
    }, { onProgress: function (a, b) { setStatus(t('refine', { i: i, t: total, a: a, b: b })); } });
  }

  function postProcess(tables) {
    var digits = opt('optDigits');
    tables.forEach(function (tb) {
      tb.cells.forEach(function (a) { if (digits && a.t) a.t = E.toAsciiDigits(a.t); });
    });
  }

  async function run() {
    if (busy) return;
    var todo = pages.filter(function (p) { return p.selected; });
    if (!todo.length) return;
    busy = true; cancelFlag = false;
    els.run.disabled = true; els.cancel.hidden = false;
    results = []; cur = -1; renderChips();
    try {
      for (var k = 0; k < todo.length; k++) {
        var pg = todo[k], i = k + 1, total = todo.length;
        setProgress(k / total);
        await readPage(pg, i, total);
        check();
        setStatus(t('analysing', { i: i, t: total }));
        await tick();
        var tables = E.analyzePage(pg.data, analysisOpts());
        await refine(pg, tables, i, total);
        postProcess(tables);
        pg.tables = tables;
        markThumb(pg);
        tables.forEach(function (tb, n) {
          results.push({ pg: pg, table: tb, label: pg.label + (tables.length > 1 ? ' · T' + (n + 1) : '') });
        });
        if (results.length && cur < 0) { els.results.hidden = false; selectResult(0); }
        else renderChips();
        dropBigData(pg, todo, k);
      }
      setProgress(null);
      els.results.hidden = !results.length && !pages.some(function (p) { return p.data; });
      if (!results.length) {
        setStatus(t('doneNone'));
        var first = todo[0];
        if (first && first.data) { els.results.hidden = false; showPage(first); renderEditor(); }
      } else setStatus(t('done', { n: results.length }));
    } catch (err) {
      setProgress(null);
      if (err && err.message === 'CANCELLED') {
        setStatus(t('cancelled'));
        if (ocr.worker) { try { await ocr.worker.terminate(); } catch (e) { /* ignore */ } ocr.worker = null; }
      } else if (err && err.message === 'OCR_LOAD') setStatus(t('errOcr'), true);
      else { console.error(err); setStatus(t('errGeneric', { msg: err && err.message ? err.message : String(err) }), true); }
    } finally {
      busy = false; els.cancel.hidden = true; updatePageCount();
      els.run.textContent = t('rerun');
    }
  }
  // keep the big OCR images only for the last few pages (memory)
  function dropBigData(pg, todo, k) {
    var withP = pages.filter(function (p) { return p.P; });
    while (withP.length > 4) { var old = withP.shift(); if (old !== viewPg) { old.P = null; if (old.view) old.view.src = null; } }
  }
  function markThumb(pg) {
    if (!pg.li) return;
    var b = pg.li.querySelector('.badge');
    if (!b) { b = document.createElement('span'); b.className = 'badge'; pg.li.appendChild(b); }
    b.textContent = String(pg.tables.length);
    b.classList.toggle('none', !pg.tables.length);
  }
  els.run.addEventListener('click', run);
  els.cancel.addEventListener('click', function () { cancelFlag = true; });

  /* ---------- results list ---------- */
  function renderChips() {
    if (!els.chips) return;
    els.resTitle.textContent = t('resTitle', { n: results.length });
    els.chips.innerHTML = '';
    results.forEach(function (r, i) {
      var b = document.createElement('div'); b.className = 'chip' + (i === cur ? ' cur' : ''); b.tabIndex = 0; b.setAttribute('role', 'button');
      var low = r.table.cells.some(function (a) { return a.t && a.conf != null && a.conf < 70; });
      if (low) { var w = document.createElement('span'); w.className = 'warn'; b.appendChild(w); }
      var s = document.createElement('span');
      s.textContent = r.area ? t('areaChip', { label: r.label }) : t('tableChip', { label: r.label, r: r.table.rows, c: r.table.cols });
      b.appendChild(s);
      var x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove');
      x.addEventListener('click', function (e) {
        e.stopPropagation();
        var pg = r.pg; pg.tables = pg.tables.filter(function (tb) { return tb !== r.table; }); markThumb(pg);
        results.splice(i, 1);
        if (cur >= results.length) cur = results.length - 1;
        if (cur >= 0) selectResult(cur); else { renderChips(); renderEditor(); drawOverlay(); }
      });
      b.appendChild(x);
      b.addEventListener('click', function () { selectResult(i); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectResult(i); } });
      els.chips.appendChild(b);
    });
  }
  function selectResult(i) {
    cur = i; sel = null; undoStack = []; updateUndo();
    renderChips();
    var r = results[i];
    if (r && r.pg !== viewPg) showPage(r.pg); else drawOverlay();
    renderEditor();
  }
  function curTable() { return results[cur] ? results[cur].table : null; }

  /* ---------- viewer ---------- */
  var view = { k: 1 };  // page px → preview canvas px
  async function showPage(pg) {
    viewPg = pg;
    pages.forEach(function (p) { if (p.li) p.li.classList.toggle('cur', p === pg); });
    els.pageLabel.textContent = pg.label;
    var W = pg.data.width, H = pg.data.height;
    var maxW = 1600, k = Math.min(1, maxW / W);
    var c = els.pv; c.width = Math.round(W * k); c.height = Math.round(H * k);
    els.ov.width = c.width; els.ov.height = c.height;
    view.k = k;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    try {
      if (pg.kind === 'pdf' && !pg.data.isOcr) {
        var page = await pg.doc.getPage(pg.num);
        var vp = page.getViewport({ scale: pg.view.scale * k });
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
      } else {
        var src = pg.view.src;
        if (!src) src = pg.kind === 'pdf' ? await renderPdfPage(pg, Math.min(300 / 72, 2.5)) : await imageFileToCanvas(pg.file, pg.rot, 24e6);
        // same transform as prepareImage: scale, then straighten by the detected skew
        var sc = pg.view.w / src.width;
        ctx.save();
        ctx.scale(k, k);
        ctx.translate(pg.view.w / 2, pg.view.h / 2);
        ctx.rotate(-pg.view.skew * Math.PI / 180);
        ctx.drawImage(src, -pg.view.w / 2, -pg.view.h / 2, src.width * sc, src.height * sc);
        ctx.restore();
      }
    } catch (e) { /* preview is best effort */ }
    drawOverlay();
  }
  function drawOverlay(hi) {
    var c = els.ov, ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    if (!viewPg) return;
    var k = view.k, tb = curTable();
    ctx.lineWidth = 1.5;
    (viewPg.tables || []).forEach(function (x) {
      if (x === tb || !x.box) return;
      ctx.setLineDash([6, 4]); ctx.strokeStyle = 'rgba(47,91,234,.55)';
      ctx.strokeRect(x.box.x0 * k, x.box.y0 * k, (x.box.x1 - x.box.x0) * k, (x.box.y1 - x.box.y0) * k);
    });
    ctx.setLineDash([]);
    if (tb && results[cur] && results[cur].pg === viewPg && tb.box) {
      ctx.fillStyle = 'rgba(47,91,234,.06)'; ctx.strokeStyle = '#2f5bea'; ctx.lineWidth = 2;
      ctx.fillRect(tb.box.x0 * k, tb.box.y0 * k, (tb.box.x1 - tb.box.x0) * k, (tb.box.y1 - tb.box.y0) * k);
      ctx.strokeRect(tb.box.x0 * k, tb.box.y0 * k, (tb.box.x1 - tb.box.x0) * k, (tb.box.y1 - tb.box.y0) * k);
      // column lines
      ctx.strokeStyle = 'rgba(47,91,234,.45)'; ctx.lineWidth = 1;
      if (tb.mode === 'lattice' && tb.xs) {
        tb.xs.forEach(function (x) { ctx.beginPath(); ctx.moveTo(x * k, tb.box.y0 * k); ctx.lineTo(x * k, tb.box.y1 * k); ctx.stroke(); });
        tb.ys.forEach(function (y) { ctx.beginPath(); ctx.moveTo(tb.box.x0 * k, y * k); ctx.lineTo(tb.box.x1 * k, y * k); ctx.stroke(); });
      } else if (tb.colBounds) {
        tb.colBounds.slice(1).forEach(function (cb) { var x = cb.a; ctx.beginPath(); ctx.moveTo(x * k, tb.box.y0 * k); ctx.lineTo(x * k, tb.box.y1 * k); ctx.stroke(); });
      }
    }
    if (hi) {
      ctx.fillStyle = 'rgba(229,72,77,.18)'; ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 2;
      ctx.fillRect(hi.x0 * k, hi.y0 * k, (hi.x1 - hi.x0) * k, (hi.y1 - hi.y0) * k);
      ctx.strokeRect(hi.x0 * k, hi.y0 * k, (hi.x1 - hi.x0) * k, (hi.y1 - hi.y0) * k);
      // scroll into view
      var vr = els.viewer, scale = els.pv.clientWidth / els.pv.width, y = hi.y0 * k * scale;
      if (y < vr.scrollTop || y > vr.scrollTop + vr.clientHeight - 40) vr.scrollTo({ top: Math.max(0, y - vr.clientHeight / 3), behavior: 'smooth' });
    }
    if (area.rect) {
      var r = area.rect;
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 2; ctx.fillStyle = 'rgba(229,72,77,.08)';
      ctx.fillRect(r.x0 * k, r.y0 * k, (r.x1 - r.x0) * k, (r.y1 - r.y0) * k);
      ctx.strokeRect(r.x0 * k, r.y0 * k, (r.x1 - r.x0) * k, (r.y1 - r.y0) * k);
      ctx.setLineDash([]);
    }
  }

  /* area selection */
  var area = { on: false, start: null, rect: null };
  $('areaBtn').addEventListener('click', function () {
    area.on = !area.on;
    this.classList.toggle('on', area.on);
    els.viewer.classList.toggle('selecting', area.on);
    els.vhint.hidden = !area.on;
  });
  function evPoint(e) {
    var r = els.ov.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * els.ov.width / view.k, y = (e.clientY - r.top) / r.height * els.ov.height / view.k;
    return { x: x, y: y };
  }
  els.ov.addEventListener('pointerdown', function (e) {
    if (!area.on || !viewPg || busy) return;
    e.preventDefault(); els.ov.setPointerCapture(e.pointerId);
    area.start = evPoint(e); area.rect = null;
  });
  els.ov.addEventListener('pointermove', function (e) {
    if (!area.start) return;
    var p = evPoint(e), s = area.start;
    area.rect = { x0: Math.min(s.x, p.x), y0: Math.min(s.y, p.y), x1: Math.max(s.x, p.x), y1: Math.max(s.y, p.y) };
    drawOverlay();
  });
  els.ov.addEventListener('pointerup', async function () {
    if (!area.start) return;
    area.start = null;
    var r = area.rect;
    if (!r) return;
    var min = (viewPg.data.textH || 12) * 2;
    if (r.x1 - r.x0 < min || r.y1 - r.y0 < min) { setStatus(t('areaSmall'), true); area.rect = null; drawOverlay(); return; }
    await extractArea(viewPg, r);
  });
  async function extractArea(pg, r) {
    busy = true;
    try {
      var o = analysisOpts(); o.detect = 'page';
      var tables = E.analyzePage(Object.assign({}, pg.data, { region: r }), o);
      if (!tables.length) { setStatus(t('areaNone'), true); return; }
      if (pg.data.isOcr && pg.P) await refine(pg, tables, 1, 1);
      postProcess(tables);
      tables.forEach(function (tb) {
        tb.box = tb.box || r;
        pg.tables.push(tb);
        results.push({ pg: pg, table: tb, label: pg.label, area: true });
      });
      markThumb(pg);
      area.on = false; $('areaBtn').classList.remove('on'); els.viewer.classList.remove('selecting'); els.vhint.hidden = true;
      area.rect = null;
      selectResult(results.length - 1);
      setStatus(t('done', { n: results.length }));
    } catch (err) {
      console.error(err); setStatus(t('errGeneric', { msg: err.message || String(err) }), true);
    } finally { busy = false; }
  }
  $('rotBtn').addEventListener('click', async function () {
    if (!viewPg || busy) return;
    var pg = viewPg;
    pg.rot = (pg.rot + 90) % 360;
    // re-read just this page
    busy = true;
    try {
      await readPage(pg, 1, 1);
      var tables = E.analyzePage(pg.data, analysisOpts());
      await refine(pg, tables, 1, 1);
      postProcess(tables);
      results = results.filter(function (r) { return r.pg !== pg; });
      pg.tables = tables;
      var at = results.length;
      tables.forEach(function (tb, n) { results.push({ pg: pg, table: tb, label: pg.label + (tables.length > 1 ? ' · T' + (n + 1) : '') }); });
      markThumb(pg);
      viewPg = null;
      if (tables.length) selectResult(at); else { cur = -1; renderChips(); await showPage(pg); renderEditor(); }
      setStatus(tables.length ? t('done', { n: results.length }) : t('doneNone'));
    } catch (err) {
      if (err && err.message === 'OCR_LOAD') setStatus(t('errOcr'), true); else { console.error(err); setStatus(t('errGeneric', { msg: err.message || String(err) }), true); }
    } finally { busy = false; }
  });

  /* ---------- editor ---------- */
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function inSel(a) {
    if (!sel) return false;
    var r0 = Math.min(sel.r0, sel.r1), r1 = Math.max(sel.r0, sel.r1), c0 = Math.min(sel.c0, sel.c1), c1 = Math.max(sel.c0, sel.c1);
    return a.r <= r1 && a.r + a.rs - 1 >= r0 && a.c <= c1 && a.c + a.cs - 1 >= c0;
  }
  function renderEditor() {
    var tb = curTable();
    els.ed.innerHTML = '';
    document.querySelectorAll('#edTools [data-op]').forEach(function (b) { if (b.dataset.op !== 'undo') b.disabled = !tb; });
    if (!tb) { var p = document.createElement('p'); p.className = 'empty'; p.textContent = results.length ? t('noTable') : t('doneNone'); els.ed.appendChild(p); return; }
    var g = E.grid(tb), header = opt('exHeader');
    var table = document.createElement('table'); table.className = 'grid';
    var thead = document.createElement('thead'), hr = document.createElement('tr');
    var corner = document.createElement('th'); corner.className = 'rh'; hr.appendChild(corner);
    for (var c = 0; c < tb.cols; c++) {
      var th = document.createElement('th'); th.textContent = colName(c); th.dataset.col = c; hr.appendChild(th);
    }
    thead.appendChild(hr); table.appendChild(thead);
    var tbody = document.createElement('tbody');
    for (var r = 0; r < tb.rows; r++) {
      var tr = document.createElement('tr'); if (header && r === 0) tr.className = 'hdr';
      var rh = document.createElement('th'); rh.className = 'rh'; rh.textContent = r + 1; rh.dataset.row = r; tr.appendChild(rh);
      for (c = 0; c < tb.cols; c++) {
        var a = g[r][c];
        if (a.r !== r || a.c !== c) continue;
        var td = document.createElement('td');
        td.contentEditable = 'true'; td.spellcheck = false;
        td.dataset.r = r; td.dataset.c = c;
        if (a.rs > 1) td.rowSpan = a.rs; if (a.cs > 1) td.colSpan = a.cs;
        td.textContent = a.t || '';
        if (a.t && a.conf != null && a.conf < 70) { td.className = 'low'; td.title = t('legendLow'); }
        if (a.t && E.parseNumber(a.t)) td.classList.add('num');
        if (a.t && a.t.length <= 16 && !/\s/.test(a.t)) td.classList.add('nw');
        if (inSel(a)) td.classList.add('sel');
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    els.ed.appendChild(table);
  }
  function cellOf(el) { var td = el && el.closest ? el.closest('td') : null; if (!td || !els.ed.contains(td)) return null; return { td: td, r: +td.dataset.r, c: +td.dataset.c }; }
  function anchorOf(x) { var tb = curTable(); return tb ? E.grid(tb)[x.r][x.c] : null; }
  function paintSel() {
    var tb = curTable(); if (!tb) return;
    els.ed.querySelectorAll('td').forEach(function (td) { var a = E.grid(tb)[+td.dataset.r][+td.dataset.c]; td.classList.toggle('sel', inSel(a)); });
  }
  var dragging = false, editSnap = null;
  els.ed.addEventListener('mousedown', function (e) {
    var th = e.target.closest('th');
    var tb = curTable(); if (!tb) return;
    if (th && th.dataset.col != null) { var c = +th.dataset.col; sel = e.shiftKey && sel ? { r0: 0, c0: sel.c0, r1: tb.rows - 1, c1: c } : { r0: 0, c0: c, r1: tb.rows - 1, c1: c }; paintSel(); e.preventDefault(); return; }
    if (th && th.dataset.row != null) { var r = +th.dataset.row; sel = e.shiftKey && sel ? { r0: sel.r0, c0: 0, r1: r, c1: tb.cols - 1 } : { r0: r, c0: 0, r1: r, c1: tb.cols - 1 }; paintSel(); e.preventDefault(); return; }
    var x = cellOf(e.target); if (!x) return;
    var a = anchorOf(x);
    if (e.shiftKey && sel) { sel.r1 = a.r + a.rs - 1; sel.c1 = a.c + a.cs - 1; paintSel(); e.preventDefault(); return; }
    sel = { r0: a.r, c0: a.c, r1: a.r + a.rs - 1, c1: a.c + a.cs - 1 }; dragging = true; paintSel();
  });
  els.ed.addEventListener('mouseover', function (e) {
    var x = cellOf(e.target);
    if (x) { var a = anchorOf(x); if (a) drawOverlay(a.box || null); }
    if (!dragging || !x || !sel) return;
    var b = anchorOf(x);
    var nr = b.r + b.rs - 1, nc = b.c + b.cs - 1;
    if (nr !== sel.r1 || nc !== sel.c1) { sel.r1 = nr; sel.c1 = nc; paintSel(); if (sel.r0 !== sel.r1 || sel.c0 !== sel.c1) { window.getSelection().removeAllRanges(); } }
  });
  document.addEventListener('mouseup', function () { dragging = false; });
  els.ed.addEventListener('focusin', function (e) {
    var x = cellOf(e.target); if (!x) return;
    editSnap = snapshot();
    var a = anchorOf(x); drawOverlay(a && a.box);
  });
  els.ed.addEventListener('input', function (e) {
    var x = cellOf(e.target); if (!x) return;
    if (editSnap) { pushUndo(editSnap); editSnap = null; }
    var a = anchorOf(x); if (!a) return;
    a.t = x.td.innerText.replace(/\n$/, '');
    if (!opt('optBreaks')) a.t = a.t.replace(/\n+/g, ' ');
    a.conf = 100; x.td.classList.remove('low');
  });
  els.ed.addEventListener('keydown', function (e) {
    var x = cellOf(e.target); if (!x) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      var tb = curTable(), a = anchorOf(x), nr = a.r + a.rs;
      if (nr < tb.rows) { var td = els.ed.querySelector('td[data-r="' + E.grid(tb)[nr][a.c].r + '"][data-c="' + E.grid(tb)[nr][a.c].c + '"]'); if (td) focusCell(td); }
    } else if (e.key === 'Tab') {
      // let the browser move focus, but select the whole text of the next cell
      setTimeout(function () { var n = cellOf(document.activeElement); if (n) focusCell(n.td); }, 0);
    }
  });
  els.ed.addEventListener('paste', function (e) {
    // paste plain text only
    var x = cellOf(e.target); if (!x) return;
    e.preventDefault();
    var text = (e.clipboardData || window.clipboardData).getData('text/plain') || '';
    document.execCommand('insertText', false, text);
  });
  function focusCell(td) {
    td.focus();
    var r = document.createRange(); r.selectNodeContents(td);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /* undo */
  function snapshot() { var tb = curTable(); return tb ? JSON.stringify({ rows: tb.rows, cols: tb.cols, cells: tb.cells.map(function (a) { return { r: a.r, c: a.c, rs: a.rs, cs: a.cs, t: a.t, conf: a.conf, box: a.box }; }) }) : null; }
  function pushUndo(s) { if (!s) return; undoStack.push(s); if (undoStack.length > 40) undoStack.shift(); updateUndo(); }
  function updateUndo() { var b = document.querySelector('#edTools [data-op="undo"]'); if (b) b.disabled = !undoStack.length; }
  function undo() {
    var tb = curTable(), s = undoStack.pop(); if (!tb || !s) return;
    var o = JSON.parse(s); tb.rows = o.rows; tb.cols = o.cols; tb.cells = o.cells; tb._g = null; E.rebuild(tb);
    updateUndo(); renderEditor(); renderChips();
  }
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !cellOf(document.activeElement) && undoStack.length && !els.results.hidden) { e.preventDefault(); undo(); }
  });

  /* toolbar */
  document.getElementById('edTools').addEventListener('click', function (e) {
    var b = e.target.closest('[data-op]'); if (!b || b.disabled) return;
    var op = b.dataset.op, tb = curTable();
    if (op === 'undo') { undo(); return; }
    if (!tb) return;
    var s = sel || (function () { var x = cellOf(document.activeElement); if (!x) return null; var a = anchorOf(x); return { r0: a.r, c0: a.c, r1: a.r, c1: a.c }; })();
    if (!s) s = { r0: tb.rows - 1, c0: tb.cols - 1, r1: tb.rows - 1, c1: tb.cols - 1 };
    var r0 = Math.min(s.r0, s.r1), r1 = Math.max(s.r0, s.r1), c0 = Math.min(s.c0, s.c1), c1 = Math.max(s.c0, s.c1);
    pushUndo(snapshot());
    var k;
    switch (op) {
      case 'rowAbove': E.insertRow(tb, r0); sel = { r0: r0, c0: 0, r1: r0, c1: tb.cols - 1 }; break;
      case 'rowBelow': E.insertRow(tb, r1 + 1); sel = { r0: r1 + 1, c0: 0, r1: r1 + 1, c1: tb.cols - 1 }; break;
      case 'colLeft': E.insertCol(tb, c0); sel = { r0: 0, c0: c0, r1: tb.rows - 1, c1: c0 }; break;
      case 'colRight': E.insertCol(tb, c1 + 1); sel = { r0: 0, c0: c1 + 1, r1: tb.rows - 1, c1: c1 + 1 }; break;
      case 'delRow': for (k = r1; k >= r0; k--) E.deleteRow(tb, k); sel = null; break;
      case 'delCol': for (k = c1; k >= c0; k--) E.deleteCol(tb, k); sel = null; break;
      case 'joinUp': if (r0 === 0) { undoStack.pop(); updateUndo(); return; } for (k = r1; k >= r0; k--) E.mergeRowUp(tb, k); sel = { r0: r0 - 1, c0: 0, r1: r0 - 1, c1: tb.cols - 1 }; break;
      case 'merge': if (r0 === r1 && c0 === c1) { undoStack.pop(); updateUndo(); return; } E.mergeCells(tb, r0, c0, r1, c1); sel = { r0: r0, c0: c0, r1: r0, c1: c0 }; break;
      case 'unmerge': E.grid(tb); (function () { var g = E.grid(tb), seen = new Set(); for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) { var a = g[r][c]; if (!seen.has(a) && (a.rs > 1 || a.cs > 1)) { seen.add(a); a.rs = 1; a.cs = 1; } } tb._g = null; E.rebuild(tb); })(); break;
    }
    renderEditor(); renderChips(); drawOverlay();
  });

  /* ---------- export helpers ---------- */
  function exportList() {
    var list = results.map(function (r, i) { var tb = r.table; tb.page = r.pg.kind === 'pdf' ? r.pg.num : i + 1; return { name: r.label + (r.area ? ' (area)' : ''), table: tb }; });
    if (opt('exJoin') && list.length > 1) {
      var joined = E.joinTables(list.map(function (x) { return x.table; }));
      return joined.map(function (tb, i) { return { name: (joined.length > 1 ? 'Table ' + (i + 1) : 'Table'), table: tb }; });
    }
    return list;
  }
  function visLen(s) {
    // approximate display width: combining marks are 0, wide (CJK) are 2
    var n = 0;
    for (var ch of String(s)) {
      if (/\p{M}/u.test(ch)) continue;
      n += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(ch) ? 2 : 1;
    }
    return n;
  }
  function colWidths(tb) {
    var g = E.grid(tb), w = new Array(tb.cols).fill(4);
    for (var r = 0; r < tb.rows; r++) for (var c = 0; c < tb.cols; c++) {
      var a = g[r][c]; if (a.r !== r || a.c !== c || a.cs > 1) continue;
      String(a.t || '').split('\n').forEach(function (l) { w[c] = Math.max(w[c], visLen(l)); });
    }
    return w;
  }
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  function safeSheetName(s, used) {
    var n = String(s).replace(/[\\\/\?\*\[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Table';
    var base = n, k = 2; while (used.has(n.toLowerCase())) { n = base.slice(0, 26) + ' ' + k++; }
    used.add(n.toLowerCase()); return n;
  }

  /* ---------- Excel ---------- */
  async function exportExcel() {
    var list = exportList(); if (!list.length) return;
    setStatus(t('building'));
    try { await loadScript(CDN.exceljs); } catch (e) { setStatus(t('errOcr'), true); return; }
    var wb = new ExcelJS.Workbook(); wb.creator = 'Work With Tools'; wb.created = new Date();
    var header = opt('exHeader'), asText = opt('exText'), used = new Set();
    var border = { style: 'thin', color: { argb: 'FFB8C1D6' } };
    function writeTable(ws, tb, startRow, title) {
      var row0 = startRow;
      if (title) {
        var tc = ws.getCell(row0, 1); tc.value = title; tc.font = { bold: true, size: 12 };
        row0++;
      }
      var g = E.grid(tb);
      for (var r = 0; r < tb.rows; r++) {
        for (var c = 0; c < tb.cols; c++) {
          var a = g[r][c], cell = ws.getCell(row0 + r, c + 1);
          cell.border = { top: border, left: border, bottom: border, right: border };
          if (a.r !== r || a.c !== c) continue;
          var txt = a.t || '', num = !asText && !(header && r === 0) ? E.parseNumber(txt) : null;
          if (num) { cell.value = num.v; cell.numFmt = num.fmt; cell.alignment = { vertical: 'top', horizontal: 'right' }; }
          else { cell.value = txt; cell.alignment = { vertical: 'top', wrapText: /\n/.test(txt) || visLen(txt) > 60 }; }
          if (header && r === 0) {
            cell.font = { bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEFC' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          }
          if (a.rs > 1 || a.cs > 1) {
            ws.mergeCells(row0 + r, c + 1, row0 + r + a.rs - 1, c + a.cs);
            if (!(header && r === 0)) cell.alignment = Object.assign({}, cell.alignment, { vertical: 'middle' });
          }
        }
      }
      return row0 + tb.rows;
    }
    function widths(ws, tbs) {
      var w = [];
      tbs.forEach(function (tb) { colWidths(tb).forEach(function (x, i) { w[i] = Math.max(w[i] || 0, x); }); });
      w.forEach(function (x, i) { ws.getColumn(i + 1).width = Math.min(60, Math.max(8, x + 2)); });
    }
    if (opt('exOne') && list.length > 1) {
      var ws = wb.addWorksheet('Tables');
      var row = 1;
      list.forEach(function (x) { row = writeTable(ws, x.table, row, x.name) + 2; });
      widths(ws, list.map(function (x) { return x.table; }));
    } else {
      list.forEach(function (x) {
        var ws2 = wb.addWorksheet(safeSheetName(x.name, used));
        writeTable(ws2, x.table, 1, null);
        widths(ws2, [x.table]);
        if (header && x.table.rows > 1) ws2.views = [{ state: 'frozen', ySplit: 1 }];
      });
    }
    var buf = await wb.xlsx.writeBuffer();
    download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), baseName + '.xlsx');
    setStatus('');
  }

  /* ---------- Word (.docx built directly with JSZip) ---------- */
  function xmlEsc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); }
  function runXml(text, bold, sz) {
    var rpr = '<w:rPr>' + (bold ? '<w:b/><w:bCs/>' : '') + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/></w:rPr>';
    return String(text).split('\n').map(function (line, i) {
      return (i ? '<w:r>' + rpr + '<w:br/></w:r>' : '') + '<w:r>' + rpr + '<w:t xml:space="preserve">' + xmlEsc(line) + '</w:t></w:r>';
    }).join('');
  }
  function tableXml(tb, header, avail) {
    var g = E.grid(tb), cw = colWidths(tb);
    var weights = cw.map(function (x) { return Math.pow(Math.max(3, Math.min(x, 60)), 0.85); });
    var tot = weights.reduce(function (s, x) { return s + x; }, 0);
    var tw = weights.map(function (x) { return Math.max(500, Math.floor(avail * x / tot)); });
    var sz = tb.cols > 9 ? 15 : tb.cols > 6 ? 17 : 20;
    var bd = '<w:top w:val="single" w:sz="4" w:color="A6AEC2"/><w:left w:val="single" w:sz="4" w:color="A6AEC2"/><w:bottom w:val="single" w:sz="4" w:color="A6AEC2"/><w:right w:val="single" w:sz="4" w:color="A6AEC2"/><w:insideH w:val="single" w:sz="4" w:color="A6AEC2"/><w:insideV w:val="single" w:sz="4" w:color="A6AEC2"/>';
    var x = '<w:tbl><w:tblPr><w:tblW w:w="' + tw.reduce(function (s, v) { return s + v; }, 0) + '" w:type="dxa"/><w:tblBorders>' + bd + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>';
    tw.forEach(function (w) { x += '<w:gridCol w:w="' + w + '"/>'; });
    x += '</w:tblGrid>';
    for (var r = 0; r < tb.rows; r++) {
      var isH = header && r === 0;
      x += '<w:tr>' + (isH ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>');
      for (var c = 0; c < tb.cols;) {
        var a = g[r][c];
        var span = a.cs, wsum = 0; for (var k = 0; k < span; k++) wsum += tw[a.c + k] || 0;
        var tcPr = '<w:tcPr><w:tcW w:w="' + wsum + '" w:type="dxa"/>' + (span > 1 ? '<w:gridSpan w:val="' + span + '"/>' : '');
        if (a.rs > 1) tcPr += a.r === r ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>';
        if (isH) tcPr += '<w:shd w:val="clear" w:color="auto" w:fill="E8EEFC"/>';
        tcPr += (a.rs > 1 || isH ? '<w:vAlign w:val="center"/>' : '') + '</w:tcPr>';
        var text = a.r === r ? (a.t || '') : '';
        var right = !isH && text && E.parseNumber(text);
        var ppr = '<w:pPr><w:spacing w:before="0" w:after="0"/>' + (isH || (a.cs > 1 && r < 2) ? '<w:jc w:val="center"/>' : right ? '<w:jc w:val="right"/>' : '') + '</w:pPr>';
        x += '<w:tc>' + tcPr + '<w:p>' + ppr + (text ? runXml(text, isH, sz) : '') + '</w:p></w:tc>';
        c = a.c + a.cs;
      }
      x += '</w:tr>';
    }
    return x + '</w:tbl>';
  }
  async function exportWord() {
    var list = exportList(); if (!list.length) return;
    setStatus(t('building'));
    try { await loadScript(CDN.jszip); } catch (e) { setStatus(t('errOcr'), true); return; }
    var header = opt('exHeader');
    var land = list.some(function (x) { return x.table.cols > 6 || colWidths(x.table).reduce(function (s, v) { return s + Math.min(v, 40); }, 0) > 95; });
    var pw = land ? 16838 : 11906, ph = land ? 11906 : 16838, mar = 900, avail = pw - 2 * mar;
    var body = '';
    list.forEach(function (x, i) {
      if (list.length > 1) body += '<w:p><w:pPr><w:pStyle w:val="Heading2"/>' + (i ? '<w:spacing w:before="360"/>' : '') + '</w:pPr>' + runXml(x.name, true, 24) + '</w:p>';
      body += tableXml(x.table, header, avail) + '<w:p/>';
    });
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="' + pw + '" w:h="' + ph + '"' + (land ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="' + mar + '" w:right="' + mar + '" w:bottom="' + mar + '" w:left="' + mar + '" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Nirmala UI"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US" w:bidi="bn-BD"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="1F4BD8"/><w:sz w:val="26"/></w:rPr></w:style>' +
      '</w:styles>';
    var zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    zip.file('word/document.xml', doc);
    zip.file('word/styles.xml', styles);
    var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + xmlEsc(baseName) + '</dc:title><dc:creator>Work With Tools</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created></cp:coreProperties>');
    var blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
    download(blob, baseName + '.docx');
    setStatus('');
  }

  /* ---------- CSV & copy ---------- */
  function matrixOf(tb) { return E.toMatrix(tb); }
  function exportCsv() {
    var tb = curTable(); if (!tb) return;
    var csv = matrixOf(tb).map(function (row) {
      return row.map(function (v) { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) || /^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',');
    }).join('\r\n');
    var r = results[cur];
    download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), baseName + (results.length > 1 ? '-' + (cur + 1) : '') + '.csv');
    void r;
  }
  async function copyTable() {
    var tb = curTable(); if (!tb) return;
    var g = E.grid(tb), m = matrixOf(tb);
    var tsv = m.map(function (row) { return row.map(function (v) { v = String(v || ''); return /[\t\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join('\t'); }).join('\n');
    var html = '<table border="1" style="border-collapse:collapse">';
    for (var r = 0; r < tb.rows; r++) {
      html += '<tr>';
      for (var c = 0; c < tb.cols; c++) {
        var a = g[r][c]; if (a.r !== r || a.c !== c) continue;
        var tag = opt('exHeader') && r === 0 ? 'th' : 'td';
        html += '<' + tag + (a.rs > 1 ? ' rowspan="' + a.rs + '"' : '') + (a.cs > 1 ? ' colspan="' + a.cs + '"' : '') + '>' + xmlEsc(a.t || '').replace(/\n/g, '<br>') + '</' + tag + '>';
      }
      html += '</tr>';
    }
    html += '</table>';
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([tsv], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
      } else await navigator.clipboard.writeText(tsv);
      toast(t('copied'));
    } catch (e) {
      var ta = document.createElement('textarea'); ta.value = tsv; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(t('copied')); } catch (e2) { /* ignore */ }
      ta.remove();
    }
  }
  function guard(fn) {
    return async function () {
      if (!results.length) return;
      try { await fn(); } catch (err) { console.error(err); setStatus(t('errGeneric', { msg: err.message || String(err) }), true); }
    };
  }
  $('xlsxBtn').addEventListener('click', guard(exportExcel));
  $('docxBtn').addEventListener('click', guard(exportWord));
  $('csvBtn').addEventListener('click', guard(exportCsv));
  $('copyBtn').addEventListener('click', guard(copyTable));
  $('exHeader').addEventListener('change', renderEditor);

  /* ---------- input: picker, drag & drop, paste ---------- */
  els.file.addEventListener('change', function () { if (els.file.files.length) loadFiles(els.file.files); els.file.value = ''; });
  ['dragenter', 'dragover'].forEach(function (ev) { els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.remove('over'); }); });
  els.drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) loadFiles(e.dataTransfer.files); });
  ['dragover', 'drop'].forEach(function (ev) { window.addEventListener(ev, function (e) { e.preventDefault(); }); });
  document.addEventListener('paste', function (e) {
    if (cellOf(e.target) || /^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) return;
    var items = (e.clipboardData && e.clipboardData.items) || [], files = [];
    for (var i = 0; i < items.length; i++) if (items[i].kind === 'file') { var f = items[i].getAsFile(); if (f) files.push(f.name && f.name !== 'image.png' ? f : new File([f], 'screenshot-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png', { type: f.type || 'image/png' })); }
    if (!files.length) return;
    e.preventDefault();
    // go through the file input so the site's free-plan check sees the file like any other upload
    try {
      var dt = new DataTransfer(); files.forEach(function (f) { dt.items.add(f); });
      els.file.files = dt.files;
      els.file.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (err) { loadFiles(files); }
  });

  applyLang();
  setStatus('');
  renderEditor();
})();
