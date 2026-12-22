/* Image to Text (OCR) - runs entirely in the browser (no server).
   Engine: Tesseract 5 LSTM ("best" models) via Tesseract.js, plus our own image clean-up:
   - finds the text size and rescales the image to the size the engine reads best
   - fixes dark-mode / white-on-black images
   - removes shadows and uneven light (Sauvola thresholding)
   - "Best" mode reads each image in several ways and keeps the most confident result
   - PDFs: uses the real text layer when it is good, OCRs the page when it is not (scans, broken Bijoy fonts)
   Libraries: Tesseract.js 5.1.1, PDF.js 3.11.174, JSZip 3.10.1 */

/* ---------- Translations ---------- */
const translations = {
  en: {
    title: 'Image to Text (OCR)',
    subtitle: 'Turn photos, screenshots, scanned pages and PDFs into editable text. Strong Bangla + English support and 35+ more languages. Everything runs in your browser; nothing is uploaded.',
    langs: 'Languages in the image (up to 3)',
    addLang: '+ Add language',
    maxLangs: 'You can pick up to 3 languages',
    accuracy: 'Accuracy',
    accBest: 'Best (slower)',
    accFast: 'Fast',
    layout: 'Page layout',
    psmAuto: 'Automatic',
    psmColumn: 'One column (book, article)',
    psmBlock: 'One block of text',
    psmSparse: 'Scattered text (photos, signs, slides)',
    psmLine: 'One line of text',
    output: 'Text output',
    outLines: 'Keep line breaks',
    outPara: 'Join lines into paragraphs',
    outLayout: 'Keep layout (tables, spacing)',
    dropTitle: 'Drop images or PDFs here, or click to choose',
    dropHint: 'JPG, PNG, WEBP, BMP, GIF or PDF. Several files at once. You can also paste a screenshot with Ctrl+V.',
    run: 'Extract text',
    rerun: 'Re-scan with new settings',
    stop: 'Stop',
    clearAll: 'Clear all',
    pdfText: 'Use the PDF\'s own text when it is good (faster, exact)',
    empty: 'No files yet. Add an image, a screenshot or a PDF to start.',
    rotL: 'Rotate left', rotR: 'Rotate right',
    scanArea: 'Scan selected area',
    clearArea: 'Use whole image',
    showLow: 'Mark words to double-check',
    areaHint: 'Tip: drag on the image to read only part of it. Words with a yellow box are the ones the OCR was least sure about.',
    copy: 'Copy', copied: 'Copied!',
    dlTxt: 'Download .txt',
    dlDocx: 'Download Word (.docx)',
    allFiles: 'All files together',
    sPending: 'Waiting', sWorking: 'Reading…', sError: 'Failed', sPdf: 'PDF text',
    sConf: '{n}% sure', sNone: 'No text found',
    page: 'page {n}',
    loadingEngine: 'Starting the OCR engine…',
    loadingLang: 'Downloading language data (first time only, then it is saved)… {p}%',
    preparing: 'Cleaning up the image ({i}/{t})…',
    reading: 'Reading text ({i}/{t})… {p}%',
    readingPass: 'Reading text ({i}/{t}), try {k}… {p}%',
    checking: 'Double-checking doubtful words ({i}/{t})… {n}/{m}',
    openingPdf: 'Opening PDF…',
    done: 'Done. {n} file(s) read.',
    doneOne: 'Done.',
    doneNone: 'Finished, but no text was found. This tool reads writing in a picture, so choose an image that has words in it. If yours does, try another language or drag a box around the words.',
    doneSome: 'Finished. Text was found in {n} of {m} files. The others have no writing that could be read.',
    stopped: 'Stopped.',
    metaWords: 'Words', metaChars: 'Characters', metaConf: 'Accuracy estimate', metaSrc: 'Source', metaTime: 'Time',
    srcOcr: 'OCR', srcPdf: 'PDF text layer',
    noText: 'No text was found. Try another page layout, a different language, or drag a box around the text.',
    errPassword: '"{f}" is password-protected. Unlock it first, then try again.',
    errPdf: '"{f}" is not a valid PDF or it is damaged.',
    errType: '"{f}" is not a supported file. Use JPG, PNG, WEBP, BMP, GIF or PDF.',
    errImage: 'This image could not be opened. If it is HEIC (iPhone), save it as JPG first.',
    errNet: 'Could not download the OCR language data. Check your internet connection and try again.',
    errGeneric: 'Something went wrong while reading this file. Try again, or try the Fast mode.',
    faqH: 'Questions',
    faq1q: 'Are my files uploaded?',
    faq1a: 'No. The OCR engine runs inside your browser. Your images and PDFs never leave your device, so it is safe for ID cards, receipts and private documents.',
    faq2q: 'How do I get the best result?',
    faq2a: 'Pick the right languages (only the ones in the image), keep "Best" accuracy on, and make sure the photo is in focus. For a photo with text in many places (a sign, a slide, a product), choose "Scattered text". To read just one part, drag a box around it.',
    faq3q: 'Does it work with Bangla?',
    faq3a: 'Yes. Bangla and English are on by default and can be read together in one image. Old PDFs typed with Bijoy/SutonnyMJ fonts usually have a broken text layer; this tool detects that and reads the page with OCR instead.',
    faq4q: 'Why is the first run slower?',
    faq4a: 'The first time you use a language, its data (a few MB) is downloaded. Your browser keeps it, so later runs start quickly, even offline.',
    lang: 'বাংলা'
  },
  bn: {
    title: 'ছবি থেকে লেখা (OCR)',
    subtitle: 'ছবি, স্ক্রিনশট, স্ক্যান করা পেজ আর PDF থেকে এডিট করার মতো লেখা বের করুন। বাংলা + ইংরেজি খুব ভালো পড়ে, সাথে আরও ৩৫টির বেশি ভাষা। সবকিছু আপনার ব্রাউজারেই হয়, কিছুই আপলোড হয় না।',
    langs: 'ছবির ভাষা (সর্বোচ্চ ৩টি)',
    addLang: '+ ভাষা যোগ করুন',
    maxLangs: 'সর্বোচ্চ ৩টি ভাষা বাছাই করা যাবে',
    accuracy: 'নির্ভুলতা',
    accBest: 'সেরা (একটু ধীর)',
    accFast: 'দ্রুত',
    layout: 'পেজের ধরন',
    psmAuto: 'স্বয়ংক্রিয়',
    psmColumn: 'এক কলাম (বই, আর্টিকেল)',
    psmBlock: 'এক ব্লক লেখা',
    psmSparse: 'ছড়ানো লেখা (ছবি, সাইনবোর্ড, স্লাইড)',
    psmLine: 'এক লাইনের লেখা',
    output: 'লেখার ফরম্যাট',
    outLines: 'লাইন যেমন আছে তেমন',
    outPara: 'লাইন জুড়ে প্যারাগ্রাফ',
    outLayout: 'লেআউট ঠিক রাখুন (টেবিল, ফাঁকা জায়গা)',
    dropTitle: 'ছবি বা PDF এখানে ছেড়ে দিন, বা ক্লিক করে বাছাই করুন',
    dropHint: 'JPG, PNG, WEBP, BMP, GIF বা PDF। একসাথে কয়েকটি ফাইল দেওয়া যাবে। Ctrl+V দিয়ে স্ক্রিনশটও পেস্ট করতে পারেন।',
    run: 'লেখা বের করুন',
    rerun: 'নতুন সেটিংসে আবার পড়ুন',
    stop: 'থামান',
    clearAll: 'সব মুছুন',
    pdfText: 'PDF-এর নিজের লেখা ভালো থাকলে সেটাই নিন (দ্রুত, হুবহু)',
    empty: 'এখনও কোনো ফাইল নেই। শুরু করতে ছবি, স্ক্রিনশট বা PDF দিন।',
    rotL: 'বামে ঘোরান', rotR: 'ডানে ঘোরান',
    scanArea: 'বাছাই করা অংশ পড়ুন',
    clearArea: 'পুরো ছবি পড়ুন',
    showLow: 'যাচাই করার মতো শব্দ দেখান',
    areaHint: 'টিপ: ছবির উপর টেনে একটা অংশ বাছাই করলে শুধু সেই অংশ পড়া হবে। হলুদ বক্সের শব্দগুলো নিয়ে OCR সবচেয়ে কম নিশ্চিত ছিল।',
    copy: 'কপি', copied: 'কপি হয়েছে!',
    dlTxt: '.txt ডাউনলোড',
    dlDocx: 'Word (.docx) ডাউনলোড',
    allFiles: 'সব ফাইল একসাথে',
    sPending: 'অপেক্ষায়', sWorking: 'পড়ছে…', sError: 'ব্যর্থ', sPdf: 'PDF লেখা',
    sConf: '{n}% নিশ্চিত', sNone: 'লেখা পাওয়া যায়নি',
    page: 'পেজ {n}',
    loadingEngine: 'OCR ইঞ্জিন চালু হচ্ছে…',
    loadingLang: 'ভাষার ডেটা ডাউনলোড হচ্ছে (শুধু প্রথমবার, পরে সেভ থাকে)… {p}%',
    preparing: 'ছবি পরিষ্কার করা হচ্ছে ({i}/{t})…',
    reading: 'লেখা পড়া হচ্ছে ({i}/{t})… {p}%',
    readingPass: 'লেখা পড়া হচ্ছে ({i}/{t}), চেষ্টা {k}… {p}%',
    checking: 'সন্দেহজনক শব্দগুলো আবার যাচাই হচ্ছে ({i}/{t})… {n}/{m}',
    openingPdf: 'PDF খোলা হচ্ছে…',
    done: 'শেষ। {n}টি ফাইল পড়া হয়েছে।',
    doneOne: 'শেষ।',
    doneNone: 'কাজ শেষ, কিন্তু কোনো লেখা পাওয়া যায়নি। এই টুল ছবির ভেতরের লেখা পড়ে, তাই লেখা আছে এমন ছবি দিন। ছবিতে লেখা থাকলে অন্য ভাষা দিয়ে দেখুন, অথবা লেখার চারপাশে একটা বক্স টানুন।',
    doneSome: 'কাজ শেষ। {m}টির মধ্যে {n}টি ফাইলে লেখা পাওয়া গেছে। বাকিগুলোতে পড়ার মতো লেখা নেই।',
    stopped: 'থামানো হয়েছে।',
    metaWords: 'শব্দ', metaChars: 'অক্ষর', metaConf: 'নির্ভুলতার অনুমান', metaSrc: 'উৎস', metaTime: 'সময়',
    srcOcr: 'OCR', srcPdf: 'PDF-এর লেখা',
    noText: 'কোনো লেখা পাওয়া যায়নি। অন্য পেজের ধরন বা ভাষা দিয়ে চেষ্টা করুন, অথবা লেখার চারপাশে একটা বক্স টানুন।',
    errPassword: '"{f}" পাসওয়ার্ড দিয়ে সুরক্ষিত। আগে আনলক করে আবার চেষ্টা করুন।',
    errPdf: '"{f}" ঠিকমতো PDF নয় অথবা নষ্ট।',
    errType: '"{f}" এই টুলে চলে না। JPG, PNG, WEBP, BMP, GIF বা PDF দিন।',
    errImage: 'ছবিটি খোলা যাচ্ছে না। HEIC (iPhone) হলে আগে JPG করে নিন।',
    errNet: 'OCR ভাষার ডেটা ডাউনলোড করা যায়নি। ইন্টারনেট কানেকশন দেখে আবার চেষ্টা করুন।',
    errGeneric: 'এই ফাইলটি পড়তে সমস্যা হয়েছে। আবার চেষ্টা করুন, অথবা দ্রুত মোড দিয়ে দেখুন।',
    faqH: 'প্রশ্নোত্তর',
    faq1q: 'আমার ফাইল কি আপলোড হয়?',
    faq1a: 'না। OCR ইঞ্জিন আপনার ব্রাউজারের ভেতরেই চলে। ছবি বা PDF আপনার ডিভাইস থেকে বের হয় না, তাই আইডি কার্ড, রসিদ বা ব্যক্তিগত কাগজের জন্যও নিরাপদ।',
    faq2q: 'সবচেয়ে ভালো ফল কীভাবে পাব?',
    faq2a: 'ঠিক ভাষাগুলো বাছাই করুন (শুধু যেগুলো ছবিতে আছে), "সেরা" নির্ভুলতা চালু রাখুন, আর ছবি যেন ঝাপসা না হয়। সাইনবোর্ড, স্লাইড বা প্রোডাক্টের ছবিতে "ছড়ানো লেখা" বাছাই করুন। শুধু একটা অংশ পড়তে চাইলে তার চারপাশে বক্স টানুন।',
    faq3q: 'বাংলা কি পড়ে?',
    faq3a: 'হ্যাঁ। বাংলা আর ইংরেজি শুরু থেকেই চালু থাকে, একই ছবিতে দুটো একসাথে পড়ে। বিজয়/SutonnyMJ ফন্টে টাইপ করা পুরোনো PDF-এর লেখা সাধারণত ভাঙা থাকে; এই টুল সেটা ধরে ফেলে আর পেজটা OCR দিয়ে পড়ে।',
    faq4q: 'প্রথমবার ধীর কেন?',
    faq4a: 'কোনো ভাষা প্রথমবার ব্যবহার করলে তার ডেটা (কয়েক MB) ডাউনলোড হয়। ব্রাউজার সেটা রেখে দেয়, তাই পরের বার দ্রুত চালু হয়, এমনকি অফলাইনেও।',
    lang: 'English'
  }
};

/* Languages offered (Tesseract codes). Data comes from the official tessdata "best" models. */
const LANGS = [
  ['eng', 'English'], ['ben', 'বাংলা (Bangla)'], ['hin', 'हिन्दी (Hindi)'], ['ara', 'العربية (Arabic)'],
  ['urd', 'اردو (Urdu)'], ['fas', 'فارسی (Persian)'], ['nep', 'नेपाली (Nepali)'], ['asm', 'অসমীয়া (Assamese)'],
  ['mar', 'मराठी (Marathi)'], ['guj', 'ગુજરાતી (Gujarati)'], ['pan', 'ਪੰਜਾਬੀ (Punjabi)'], ['tam', 'தமிழ் (Tamil)'],
  ['tel', 'తెలుగు (Telugu)'], ['kan', 'ಕನ್ನಡ (Kannada)'], ['mal', 'മലയാളം (Malayalam)'], ['sin', 'සිංහල (Sinhala)'],
  ['mya', 'မြန်မာ (Burmese)'], ['tha', 'ไทย (Thai)'], ['khm', 'ខ្មែរ (Khmer)'], ['vie', 'Tiếng Việt (Vietnamese)'],
  ['ind', 'Bahasa Indonesia'], ['msa', 'Bahasa Melayu (Malay)'], ['tgl', 'Tagalog'], ['chi_sim', '简体中文 (Chinese, Simplified)'],
  ['chi_tra', '繁體中文 (Chinese, Traditional)'], ['jpn', '日本語 (Japanese)'], ['kor', '한국어 (Korean)'],
  ['spa', 'Español (Spanish)'], ['fra', 'Français (French)'], ['deu', 'Deutsch (German)'], ['ita', 'Italiano (Italian)'],
  ['por', 'Português (Portuguese)'], ['nld', 'Nederlands (Dutch)'], ['swe', 'Svenska (Swedish)'], ['pol', 'Polski (Polish)'],
  ['ces', 'Čeština (Czech)'], ['ron', 'Română (Romanian)'], ['hun', 'Magyar (Hungarian)'], ['tur', 'Türkçe (Turkish)'],
  ['ell', 'Ελληνικά (Greek)'], ['rus', 'Русский (Russian)'], ['ukr', 'Українська (Ukrainian)'], ['heb', 'עברית (Hebrew)']
];
const LANG_NAME = Object.fromEntries(LANGS);
const MAX_LANGS = 3;

/* ---------- Library paths (pinned versions) ---------- */
const PATHS = Object.assign({
  workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
  corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'
  // langPath is left to Tesseract.js: it loads each language from @tesseract.js-data/<lang>/4.0.0_best_int
}, window.WT_OCR_PATHS || {});
const PDFJS_VERSION = '3.11.174';
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    PATHS.pdfWorker || ('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VERSION + '/pdf.worker.min.js');
}

/* ---------- Tunables ---------- */
const MAX_SRC_PX = 24e6;   // largest source image we keep in memory
const MAX_OCR_PX = 10e6;   // largest image handed to the engine (mobile browsers fail above ~16.7M canvas pixels)
const PDF_DPI = 300;       // render scanned PDF pages at print quality
let TARGET_H = (window.WT_OCR_PATHS && window.WT_OCR_PATHS.targetH) || 32;       // the engine reads best when a typical character blob is ~30px tall
const PAD = 24;            // white border around the text (helps the engine with text near the edges)
const LOW_CONF = 70;       // words below this confidence get a yellow "check me" box
const PREVIEW_MAX = 2200;  // preview canvas long side

/* ---------- Elements and state ---------- */
const $ = (id) => document.getElementById(id);
const els = {
  drop: $('drop'), file: $('file'), list: $('list'), empty: $('empty'), work: $('work'),
  status: $('status'), bar: $('bar'), fill: $('barFill'),
  run: $('run'), stop: $('stop'), clear: $('clear'), pdfText: $('pdfText'),
  langs: $('langs'), accuracy: $('accuracy'), psm: $('psm'), outMode: $('outMode'),
  preview: $('preview'), overlay: $('overlay'), stage: $('stage'),
  rotL: $('rotL'), rotR: $('rotR'), scanArea: $('scanArea'), clearArea: $('clearArea'), showLow: $('showLow'),
  out: $('out'), meta: $('meta'), copy: $('copy'), dlTxt: $('dlTxt'), dlDocx: $('dlDocx'), allFiles: $('allFiles'),
  langBtn: $('langBtn')
};

let lang = 'en';
if (!translations[lang]) lang = 'en';

const items = [];          // one entry per image or PDF page
let selId = null;
let nextId = 1;
let running = false;
let stopFlag = false;
let worker = null, workerKey = '';
let progressHook = null;   // receives Tesseract logger messages while a job runs
let statusState = null;
let dragRect = null;       // live selection while dragging (source pixels)
const srcCache = new Map(); // id -> {canvas, key}; kept small to save memory

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
};
let selLangs = store.get('wt-ocr-langs', ['eng', 'ben']).filter((c) => LANG_NAME[c]).slice(0, MAX_LANGS);
if (!selLangs.length) selLangs = ['eng'];
['accuracy', 'psm', 'outMode'].forEach((k) => { const v = store.get('wt-ocr-' + k, null); if (v && [...els[k].options].some((o) => o.value === v)) els[k].value = v; });

const tick = () => new Promise((r) => setTimeout(r, 0));
/* Stop button: every engine call is raced against this, because a terminated engine never answers. */
let stopReject = null, stopPromise = null;
function armStop() { stopPromise = new Promise((_, rej) => { stopReject = rej; }); stopPromise.catch(() => {}); }
const guard = (p) => (stopPromise ? Promise.race([p, stopPromise]) : p);

/* ---------- i18n ---------- */
function t(key, vars = {}) {
  let s = translations[lang][key] || translations.en[key] || key;
  for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
function setStatus(key, vars, isError) {
  statusState = key ? { key, vars, isError } : null;
  els.status.textContent = key ? t(key, vars) : '';
  els.status.classList.toggle('error', !!isError);
  els.status.classList.toggle('notice', key === 'doneNone' || key === 'doneSome');
}
function setProgress(pct) {
  els.bar.classList.toggle('on', pct !== null);
  if (pct !== null) {
    els.fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    els.bar.setAttribute('aria-valuenow', Math.round(pct));
  }
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  els.langBtn.textContent = t('lang');
  if (statusState) setStatus(statusState.key, statusState.vars, statusState.isError);
  renderLangs(); renderList(); updateButtons(); showSelected();
}
els.langBtn.addEventListener('click', () => { lang = lang === 'bn' ? 'en' : 'bn'; applyLang(); });

/* ---------- Language picker ---------- */
function renderLangs() {
  els.langs.textContent = '';
  selLangs.forEach((code) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = LANG_NAME[code];
    if (selLangs.length > 1) {
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + LANG_NAME[code]);
      x.addEventListener('click', () => { selLangs = selLangs.filter((c) => c !== code); langsChanged(); });
      chip.appendChild(x);
    }
    els.langs.appendChild(chip);
  });
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', t('addLang'));
  const full = selLangs.length >= MAX_LANGS;
  sel.disabled = full;
  if (full) sel.title = t('maxLangs');
  sel.appendChild(new Option(full ? t('maxLangs') : t('addLang'), ''));
  LANGS.filter(([c]) => !selLangs.includes(c)).forEach(([c, n]) => sel.appendChild(new Option(n, c)));
  sel.addEventListener('change', () => { if (sel.value) { selLangs.push(sel.value); langsChanged(); } });
  els.langs.appendChild(sel);
}
function langsChanged() { store.set('wt-ocr-langs', selLangs); renderLangs(); markStale(); if (!running) dropSingles(selLangs); }

function markStale() {
  items.forEach((it) => { if (it.status === 'done' && it.source === 'ocr') it.stale = true; });
  updateButtons();
}
els.accuracy.addEventListener('change', () => { store.set('wt-ocr-accuracy', els.accuracy.value); markStale(); });
els.psm.addEventListener('change', () => { store.set('wt-ocr-psm', els.psm.value); markStale(); });
els.outMode.addEventListener('change', () => {
  store.set('wt-ocr-outMode', els.outMode.value);
  items.forEach((it) => { if (it.ocr) { it.text = formatText(it.ocr); it.edited = false; } }); // no need to re-read
  showSelected();
});
els.pdfText.addEventListener('change', () => { items.forEach((it) => { if (it.kind === 'pdf' && it.status === 'done') it.stale = true; }); updateButtons(); });

/* ---------- Adding files ---------- */
const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const isImage = (f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|gif|tiff?|avif|heic|heif)$/i.test(f.name);

async function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const before = items.length;
  for (const f of files) {
    if (isPdf(f)) await addPdf(f);
    else if (isImage(f)) items.push(newItem({ kind: 'image', file: f, name: f.name || 'pasted-image.png' }));
    else setStatus('errType', { f: f.name }, true);
  }
  if (items.length > before) {
    selId = items[before].id;
    renderList(); showSelected(); updateButtons();
    makeThumbs();
    run();
  }
}
function newItem(o) {
  return Object.assign({ id: nextId++, rot: 0, rect: null, status: 'pending', stale: false, text: '', ocr: null, conf: null, source: null, ms: 0 }, o);
}
async function addPdf(f) {
  setStatus('openingPdf');
  try {
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    const base = f.name.replace(/\.pdf$/i, '');
    for (let n = 1; n <= doc.numPages; n++) {
      items.push(newItem({ kind: 'pdf', doc, page: n, pages: doc.numPages, file: f, name: doc.numPages > 1 ? base + ' · ' + n : base, base }));
    }
    setStatus(null);
  } catch (e) {
    console.error(e);
    setStatus(e && e.name === 'PasswordException' ? 'errPassword' : 'errPdf', { f: f.name }, true);
  }
}

/* ---------- File strip ---------- */
function statusText(it) {
  if (it.status === 'working') return [t('sWorking'), ''];
  if (it.status === 'error') return [t('sError'), 'err'];
  if (it.status === 'done') {
    if (it.source === 'pdf') return [t('sPdf'), 'ok'];
    if (it.empty) return [t('sNone'), 'warn'];
    return [t('sConf', { n: Math.round(it.conf || 0) }), it.conf >= 85 ? 'ok' : it.conf >= 65 ? 'warn' : 'err'];
  }
  return [t('sPending'), ''];
}
function renderList() {
  els.empty.hidden = items.length > 0;
  els.work.hidden = items.length === 0;
  const keep = new Map([...els.list.children].map((li) => [+li.dataset.id, li]));
  els.list.textContent = '';
  items.forEach((it) => {
    let li = keep.get(it.id);
    if (!li) {
      li = document.createElement('li');
      li.className = 'item'; li.dataset.id = it.id; li.tabIndex = 0;
      li.innerHTML = '<div class="th"></div><div class="nm"></div><div class="st"></div><button class="x" type="button" aria-label="Remove">×</button>';
      li.addEventListener('click', (e) => {
        if (e.target.classList.contains('x')) { removeItem(it.id); return; }
        selId = it.id; renderList(); showSelected();
      });
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selId = it.id; renderList(); showSelected(); } });
    }
    li.classList.toggle('sel', it.id === selId);
    li.querySelector('.nm').textContent = it.name; li.title = it.name;
    const [txt, cls] = statusText(it);
    const st = li.querySelector('.st'); st.textContent = txt; st.className = 'st ' + cls;
    li.querySelector('.x').disabled = running;
    if (it.thumb && !li.querySelector('.th').firstChild) li.querySelector('.th').appendChild(it.thumb);
    els.list.appendChild(li);
  });
}
function removeItem(id) {
  if (running) return;
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) return;
  const [it] = items.splice(i, 1);
  if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
  srcCache.delete(id);
  if (selId === id) selId = items[Math.min(i, items.length - 1)] ? items[Math.min(i, items.length - 1)].id : null;
  renderList(); showSelected(); updateButtons();
}
let thumbBusy = false;
async function makeThumbs() {
  if (thumbBusy) return;
  thumbBusy = true;
  try {
    for (const it of items) {
      if (it.thumb) continue;
      if (it.kind === 'image') {
        const img = new Image(); it.thumbUrl = URL.createObjectURL(it.file); img.src = it.thumbUrl; img.alt = '';
        it.thumb = img;
      } else {
        try {
          const page = await it.doc.getPage(it.page);
          const vp0 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: 100 / vp0.width });
          const c = makeCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          page.cleanup();
          it.thumb = c;
        } catch (e) { it.thumb = document.createElement('span'); }
      }
      renderList();
      await tick();
    }
  } finally { thumbBusy = false; }
}

/* ---------- Upload: picker, drag & drop, paste ---------- */
els.file.addEventListener('change', () => { const f = Array.from(els.file.files || []); els.file.value = ''; addFiles(f); });
['dragenter', 'dragover'].forEach((ev) => els.drop.addEventListener(ev, (e) => { e.preventDefault(); els.drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => els.drop.addEventListener(ev, (e) => { e.preventDefault(); els.drop.classList.remove('over'); }));
els.drop.addEventListener('drop', (e) => addFiles(e.dataTransfer && e.dataTransfer.files));
['dragover', 'drop'].forEach((ev) => window.addEventListener(ev, (e) => e.preventDefault()));
document.addEventListener('paste', (e) => {
  const cd = e.clipboardData; if (!cd) return;
  const files = [];
  for (const item of cd.items || []) if (item.kind === 'file') { const f = item.getAsFile(); if (f && (isImage(f) || isPdf(f))) files.push(f); }
  if (!files.length) return; // plain text paste: leave it alone
  e.preventDefault();
  // Hand pasted files to the same file input so the site's free-plan check sees them, exactly like a normal pick.
  try {
    const dt = new DataTransfer();
    files.forEach((f, i) => dt.items.add(f.name && f.name !== 'image.png' ? f : new File([f], 'pasted-' + Date.now() + '-' + i + '.png', { type: f.type || 'image/png' })));
    els.file.files = dt.files;
    els.file.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (err) { addFiles(files); }
});

/* ---------- Image helpers ---------- */
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function ctx2d(c) { return c.getContext('2d', { willReadFrequently: true }); }

async function decodeImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* fall back to <img> */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

/* Full-resolution source canvas for an item (rotation applied). Cached for the last few items. */
async function getSource(it) {
  const key = it.rot;
  const hit = srcCache.get(it.id);
  if (hit && hit.key === key) return hit.canvas;
  let c;
  if (it.kind === 'image') {
    const img = await decodeImage(it.file);
    let w = img.width, h = img.height;
    const s = Math.min(1, Math.sqrt(MAX_SRC_PX / (w * h)));
    w = Math.round(w * s); h = Math.round(h * s);
    const rot = ((it.rot % 360) + 360) % 360;
    c = makeCanvas(rot % 180 ? h : w, rot % 180 ? w : h);
    const x = ctx2d(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); // transparent PNGs: text on white
    x.imageSmoothingQuality = 'high';
    x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180);
    x.drawImage(img, -w / 2, -h / 2, w, h);
    if (img.close) img.close();
  } else {
    const page = await it.doc.getPage(it.page);
    const rotation = (page.rotate + it.rot + 360) % 360;
    const vp1 = page.getViewport({ scale: 1, rotation });
    const scale = Math.min(PDF_DPI / 72, Math.sqrt(MAX_SRC_PX / (vp1.width * vp1.height)));
    const vp = page.getViewport({ scale, rotation });
    c = makeCanvas(Math.floor(vp.width), Math.floor(vp.height));
    const x = ctx2d(c); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: x, viewport: vp }).promise;
    page.cleanup();
  }
  srcCache.set(it.id, { canvas: c, key });
  if (srcCache.size > 3) { // forget the oldest one that is not on screen
    const old = [...srcCache.keys()].find((k) => k !== selId && k !== it.id);
    if (old != null) srcCache.delete(old);
  }
  it.srcW = c.width; it.srcH = c.height;
  return c;
}

/* Draw `src` (or the part `r`) scaled by `s` onto a new white canvas, with good-quality resampling. */
function scaleDraw(src, r, s, pad) {
  let cur = src, cx = r.x, cy = r.y, cw = r.w, ch = r.h;
  // big reductions in halving steps (keeps thin strokes)
  while (s < 0.5 && cw * s * 2 >= 1) {
    const half = makeCanvas(cw / 2, ch / 2), hx = half.getContext('2d');
    hx.imageSmoothingQuality = 'high'; hx.drawImage(cur, cx, cy, cw, ch, 0, 0, half.width, half.height);
    cur = half; cx = 0; cy = 0; cw = half.width; ch = half.height; s *= 2;
  }
  const out = makeCanvas(cw * s + pad * 2, ch * s + pad * 2), ox = ctx2d(out);
  ox.fillStyle = '#fff'; ox.fillRect(0, 0, out.width, out.height);
  ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
  ox.drawImage(cur, cx, cy, cw, ch, pad, pad, out.width - pad * 2, out.height - pad * 2);
  return out;
}
function grayOf(c) {
  const { width: w, height: h } = c;
  const d = ctx2d(c).getImageData(0, 0, w, h).data;
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  return g;
}
function grayToCanvas(g, w, h) {
  const c = makeCanvas(w, h), x = ctx2d(c), im = x.createImageData(w, h), d = im.data;
  for (let i = 0, j = 0; i < g.length; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = g[i]; d[j + 3] = 255; }
  x.putImageData(im, 0, 0);
  return c;
}
function histogram(g) { const hist = new Uint32Array(256); for (let i = 0; i < g.length; i++) hist[g[i]]++; return hist; }
function percentile(hist, total, p) { const target = total * p; let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; } return 255; }

/* Sauvola adaptive threshold, O(n) time and O(width) extra memory (sliding column sums). */
function sauvola(g, w, h, win, k) {
  const r = win >> 1, R = 128;
  const out = new Uint8ClampedArray(w * h);
  const colS = new Float64Array(w), colQ = new Float64Array(w);
  const preS = new Float64Array(w + 1), preQ = new Float64Array(w + 1);
  const addRow = (y, sign) => { const o = y * w; for (let x = 0; x < w; x++) { const v = g[o + x]; colS[x] += sign * v; colQ[x] += sign * v * v; } };
  for (let y = 0; y <= Math.min(r, h - 1); y++) addRow(y, 1);
  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - r), y2 = Math.min(h - 1, y + r), rows = y2 - y1 + 1;
    for (let x = 0; x < w; x++) { preS[x + 1] = preS[x] + colS[x]; preQ[x + 1] = preQ[x] + colQ[x]; }
    const o = y * w;
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - r), x2 = Math.min(w - 1, x + r), n = (x2 - x1 + 1) * rows;
      const m = (preS[x2 + 1] - preS[x1]) / n;
      const v = Math.max(0, (preQ[x2 + 1] - preQ[x1]) / n - m * m);
      const T = m * (1 + k * (Math.sqrt(v) / R - 1));
      out[o + x] = g[o + x] > T ? 255 : 0;
    }
    if (y + r + 1 < h) addRow(y + r + 1, 1);
    if (y - r >= 0) addRow(y - r, -1);
  }
  return out;
}

/* Typical height of the character blobs (connected dark components), in pixels of `g`. */
function blobHeight(bin, w, h) {
  const lab = new Uint8Array(w * h), stack = new Int32Array(w * h);
  const heights = [];
  for (let start = 0; start < bin.length; start++) {
    if (bin[start] || lab[start]) continue;
    let sp = 0, minX = w, maxX = 0, minY = h, maxY = 0, area = 0;
    stack[sp++] = start; lab[start] = 1;
    while (sp) {
      const p = stack[--sp], y = (p / w) | 0, x = p - y * w;
      area++;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (x > 0 && !bin[p - 1] && !lab[p - 1]) { lab[p - 1] = 1; stack[sp++] = p - 1; }
      if (x < w - 1 && !bin[p + 1] && !lab[p + 1]) { lab[p + 1] = 1; stack[sp++] = p + 1; }
      if (y > 0 && !bin[p - w] && !lab[p - w]) { lab[p - w] = 1; stack[sp++] = p - w; }
      if (y < h - 1 && !bin[p + w] && !lab[p + w]) { lab[p + w] = 1; stack[sp++] = p + w; }
    }
    const bw = maxX - minX + 1, bh = maxY - minY + 1;
    if (area >= 6 && bh >= 3 && bh <= h * 0.25 && bw <= w * 0.5 && bw / bh < 12 && bh / bw < 8 && area / (bw * bh) > 0.08) heights.push(bh);
  }
  if (heights.length < 8) return null;
  heights.sort((a, b) => a - b);
  // median of the middle part (ignores dots, commas and big blobs)
  return heights[Math.floor(heights.length * 0.55)];
}

/* Look at the image once (small copy): text size, dark background, uneven light. */
function analyse(src, r) {
  const d = Math.min(1, Math.sqrt(1.2e6 / (r.w * r.h)));
  const small = scaleDraw(src, r, d, 0);
  const w = small.width, h = small.height;
  const g = grayOf(small);
  const hist = histogram(g);
  const invert = percentile(hist, g.length, 0.5) < 110; // mostly dark → light text on dark background
  if (invert) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
  // uneven light: spread of the background brightness across a 12x12 grid
  const G = 12, bg = [];
  for (let by = 0; by < G; by++) for (let bx = 0; bx < G; bx++) {
    const x0 = Math.floor(bx * w / G), x1 = Math.floor((bx + 1) * w / G), y0 = Math.floor(by * h / G), y1 = Math.floor((by + 1) * h / G);
    const hb = new Uint32Array(256); let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { hb[g[y * w + x]]++; n++; }
    if (n) bg.push(percentile(hb, n, 0.9));
  }
  bg.sort((a, b) => a - b);
  const uneven = bg.length ? bg[Math.floor(bg.length * 0.9)] - bg[Math.floor(bg.length * 0.1)] : 0;
  const win = Math.max(15, (Math.round(Math.min(w, h) / 25) | 1));
  const bin = sauvola(g, w, h, win, 0.25);
  const bh = blobHeight(bin, w, h);
  return { invert, uneven, textH: bh ? bh / d : null };
}

/* Build one image version for the engine at a given text size. kind: 'gray' (cleaned greyscale) or 'bin' (Sauvola black & white). */
function cropRect(src, rect) {
  return rect ? { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.max(4, Math.round(rect.w)), h: Math.max(4, Math.round(rect.h)) } : { x: 0, y: 0, w: src.width, h: src.height };
}
function scaleFor(r, a, target) {
  let s = a.textH ? target / a.textH : (Math.max(r.w, r.h) < 1600 ? 2400 / Math.max(r.w, r.h) : 1);
  s = Math.max(0.35, Math.min(4, s));
  return Math.min(s, Math.sqrt(MAX_OCR_PX / (r.w * r.h)));
}
function prepare(src, r, a, s, kinds) {
  const big = scaleDraw(src, r, s, PAD);
  const w = big.width, h = big.height;
  const g = grayOf(big);
  if (a.invert) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
  // contrast stretch (1% .. 99%)
  const hist = histogram(g), lo = percentile(hist, g.length, 0.01), hi = percentile(hist, g.length, 0.99);
  if (hi - lo > 10 && (lo > 0 || hi < 255)) { const f = 255 / (hi - lo); for (let i = 0; i < g.length; i++) g[i] = (g[i] - lo) * f; }
  const win = Math.min(151, Math.max(21, Math.round((a.textH || 30) * s * 2.2) | 1));
  const map = { s, ox: r.x, oy: r.y };
  return kinds.map((kind) => ({
    kind, map,
    canvas: kind === 'bin' ? grayToCanvas(sauvola(g, w, h, win, 0.2), w, h) : grayToCanvas(g, w, h)
  }));
}

/* ---------- OCR engine ---------- */
// Tesseract.createWorker never settles when a language file cannot be downloaded; it only calls errorHandler.
function startEngine(langs, opts) {
  return new Promise((resolve, reject) => {
    Tesseract.createWorker(langs, 1, Object.assign({}, opts, { errorHandler: (e) => { console.error(e); reject(e); } })) // 1 = LSTM engine only (most accurate)
      .then(resolve, reject);
  });
}
async function getWorker() {
  const key = selLangs.join('+');
  if (worker && workerKey === key) return worker;
  if (worker) { try { await worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
  setStatus('loadingEngine');
  const opts = {
    workerPath: PATHS.workerPath, corePath: PATHS.corePath,
    logger: (m) => { if (progressHook) progressHook(m); }
  };
  if (PATHS.langPath) opts.langPath = PATHS.langPath;
  progressHook = (m) => {
    if (m.status === 'loading language traineddata') { setStatus('loadingLang', { p: Math.round((m.progress || 0) * 100) }); setProgress((m.progress || 0) * 100); }
  };
  try {
    worker = await guard(startEngine(key, opts));
  } catch (e) {
    worker = null; workerKey = '';
    if (stopFlag) throw e;
    const err = new Error('net'); err.code = 'net'; throw err;
  }
  workerKey = key;
  return worker;
}

async function ocrPass(canvas, psm) {
  await guard(worker.setParameters({
    tessedit_pageseg_mode: String(psm),
    preserve_interword_spaces: '1',
    user_defined_dpi: '300'
  }));
  const { data } = await guard(worker.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true, hocr: false, tsv: false }));
  return data;
}

const JUNK = /^[^\p{L}\p{N}]+$/u;
function wordsOf(data) {
  const out = [];
  (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => (l.words || []).forEach((wd) => out.push(wd)))));
  return out;
}
/* Icons beside text (logos) are read as short scraps such as "=)". Drop a doubtful 2-3 character piece only when it
   is far taller than the clearly read words on its line. Single letters stay: they can be large first letters. */
function dropIconScraps(data) {
  const tall = (wd) => wd.bbox.y1 - wd.bbox.y0;
  (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => {
    const sure = (l.words || []).filter((wd) => wd.confidence >= 75 && /[\p{L}\p{N}]{3}/u.test(wd.text));
    if (!sure.length) return;
    const max = Math.max(...sure.map(tall)) * 1.8;
    l.words = l.words.filter((wd) => {
      const txt = (wd.text || '').trim(), n = [...txt].length;
      return !(wd.confidence < LOW_CONF && n <= 3 && (n > 1 || JUNK.test(txt)) && tall(wd) > max);
    });
  })));
}
function scoreOf(data) {
  let chars = 0, confSum = 0, score = 0;
  wordsOf(data).forEach((wd) => {
    const L = [...(wd.text || '').trim()].length;
    if (!L || (wd.confidence < 35 && JUNK.test(wd.text))) return;
    chars += L; confSum += wd.confidence * L; score += L * Math.max(0, wd.confidence - 45) / 55;
  });
  return { score, conf: chars ? confSum / chars : 0, chars };
}

/* Turn the engine's result into our own compact structure (positions mapped back to the source image). */
function toResult(data, m) {
  const map = (v, o) => (v - PAD) / m.s + o;
  const paras = [], words = [];
  (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => {
    const lines = [];
    (p.lines || []).forEach((l) => {
      const keep = (l.words || []).filter((wd) => (wd.text || '').trim() && !(wd.confidence < 35 && JUNK.test(wd.text)));
      if (!keep.length) return;
      keep.forEach((wd) => words.push({ c: wd.confidence, x0: map(wd.bbox.x0, m.ox), y0: map(wd.bbox.y0, m.oy), x1: map(wd.bbox.x1, m.ox), y1: map(wd.bbox.y1, m.oy) }));
      lines.push(keep.map((wd) => wd.text.trim()).join(' '));
    });
    if (lines.length) paras.push(lines);
  }));
  return { paras, words, raw: data.text || '' };
}

function cleanText(s) {
  return s.normalize('NFC')
    .replace(/([\u0980-\u09FF])[ \t]?[|।](?=[ \t]|$)/gm, '$1।') // Bangla full stop (dari) is often read as "|"

    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\s*\n/, '')
    .trimEnd();
}
function joinLines(lines) {
  let out = '';
  lines.forEach((ln) => {
    if (!out) { out = ln; return; }
    if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(ln)) out = out.slice(0, -1) + ln; // re-join hyphenated words
    else out += ' ' + ln;
  });
  return out;
}
function formatText(r) {
  const mode = els.outMode.value;
  if (mode === 'layout') return cleanText(r.raw.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n'));
  if (mode === 'para') return cleanText(r.paras.map(joinLines).join('\n\n'));
  return cleanText(r.paras.map((p) => p.join('\n')).join('\n\n'));
}

/* ---------- PDF text layer ---------- */
// Bijoy/SutonnyMJ and other legacy fonts give Latin "garbage" in the text layer; such pages are OCR'd instead.
const LEGACY = /[†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ]/g;
async function pdfTextLayer(it) {
  const page = await it.doc.getPage(it.page);
  const tc = await page.getTextContent();
  let s = '';
  tc.items.forEach((x) => { if (typeof x.str === 'string') { s += x.str; if (x.hasEOL) s += '\n'; } });
  const visible = s.replace(/\s/g, '');
  if (visible.length < 25) return null;                                     // scanned page (no real text)
  const bad = (visible.match(/[�-]/g) || []).length;       // unknown glyphs / private-use
  const legacy = (visible.match(LEGACY) || []).length;
  if (bad / visible.length > 0.02) return null;
  if (legacy / visible.length > 0.03 && !/[ঀ-৿]/.test(visible)) return null; // broken Bangla font encoding
  return cleanText(s);
}

/* ---------- Running ---------- */
function updateButtons() {
  const todo = items.filter((it) => it.status !== 'done' || it.stale);
  const anyStale = items.some((it) => it.stale);
  els.run.textContent = anyStale ? t('rerun') : t('run');
  els.run.disabled = running || !todo.length;
  els.stop.hidden = !running;
  els.clear.disabled = running || !items.length;
  const it = cur();
  els.rotL.disabled = els.rotR.disabled = running || !it;
  els.scanArea.hidden = !(it && it.rect); els.clearArea.hidden = !(it && it.rect);
  els.scanArea.disabled = els.clearArea.disabled = running;
  const has = items.some((x) => x.text);
  els.copy.disabled = els.dlTxt.disabled = els.dlDocx.disabled = !has;
}
const cur = () => items.find((x) => x.id === selId) || null;

async function run(onlyId) {
  if (running) return;
  const queue = items.filter((it) => (onlyId ? it.id === onlyId : (it.status !== 'done' || it.stale)));
  if (!queue.length) return;
  running = true; stopFlag = false; armStop();
  updateButtons(); renderList();
  let ok = 0, found = 0;
  try {
    for (let i = 0; i < queue.length && !stopFlag; i++) {
      const it = queue[i];
      if (!items.includes(it)) continue;
      it.status = 'working'; renderList();
      const t0 = performance.now();
      try {
        await processItem(it, i, queue.length);
        it.ms = performance.now() - t0;
        it.status = 'done'; it.stale = false; it.edited = false; ok++; if (!it.empty) found++;
      } catch (e) {
        if (stopFlag) { it.status = it.ocr ? 'done' : 'pending'; break; }
        console.error(e);
        it.status = 'error';
        it.error = e && e.code === 'net' ? 'errNet' : e && e.code === 'img' ? 'errImage' : 'errGeneric';
        if (e && e.code === 'net') { setStatus('errNet', null, true); break; }
      }
      renderList();
      if (it.id === selId) showSelected();
      await tick();
    }
  } finally {
    running = false; progressHook = null;
    setProgress(null);
    if (stopFlag) setStatus('stopped');
    else if (!(statusState && statusState.isError)) {
      if (ok && !found) setStatus('doneNone');
      else if (found < ok) setStatus('doneSome', { n: found, m: ok });
      else setStatus(queue.length > 1 ? 'done' : 'doneOne', { n: ok });
    }
    renderList(); updateButtons(); showSelected();
  }
}

/* Second opinion for doubtful words (only when 2+ languages are picked):
   mixed-language pages sometimes read a short Bangla word as English letters or the other way round.
   Each doubtful word is cut out and read again by each language on its own; the most confident reading wins. */
const singleWorkers = new Map(); // lang -> Promise<worker>
function getSingle(code) {
  if (!singleWorkers.has(code)) {
    const opts = { workerPath: PATHS.workerPath, corePath: PATHS.corePath };
    if (PATHS.langPath) opts.langPath = PATHS.langPath;
    const p = startEngine(code, opts).then(async (w) => { await w.setParameters({ tessedit_pageseg_mode: '7' }); return w; });
    p.catch(() => singleWorkers.delete(code));
    singleWorkers.set(code, p);
  }
  return singleWorkers.get(code);
}
async function dropSingles(keep) {
  for (const [code, p] of [...singleWorkers]) {
    if (keep && keep.includes(code)) continue;
    singleWorkers.delete(code);
    try { (await p).terminate(); } catch (e) { /* ignore */ }
  }
}
const scriptOf = (txt) => {
  const bn = (txt.match(/[\u0980-\u09FF]/g) || []).length, la = (txt.match(/[A-Za-z]/g) || []).length;
  const other = (txt.match(/\p{L}/gu) || []).length - bn - la;
  const m = Math.max(bn, la, other);
  return !m ? '' : m === bn ? 'bn' : m === la ? 'latin' : 'other';
};
async function recheckWords(data, img, onStep) {
  if (selLangs.length < 2) return 0;
  // the main script of each line (without its doubtful words) tells us what a doubtful word most likely is
  const lineOf = new Map();
  (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => {
    const sure = (l.words || []).filter((x) => x.confidence >= 75).map((x) => x.text).join(' ');
    (l.words || []).forEach((x) => lineOf.set(x, scriptOf(sure)));
  })));
  const doubtful = wordsOf(data).filter((wd) => wd.confidence < 75 && (wd.text || '').trim() && !JUNK.test(wd.text))
    .sort((a, b) => a.confidence - b.confidence).slice(0, 80);
  if (!doubtful.length) return 0;
  const src = img.canvas, M = 12;
  let fixed = 0;
  for (let n = 0; n < doubtful.length; n++) {
    if (stopFlag) throw new Error('stopped');
    onStep(n, doubtful.length);
    const wd = doubtful[n], b = wd.bbox, h = b.y1 - b.y0;
    const px = Math.round(h * 0.15), py = Math.round(h * 0.45);
    const x0 = Math.max(0, b.x0 - px), y0 = Math.max(0, b.y0 - py), x1 = Math.min(src.width, b.x1 + px), y1 = Math.min(src.height, b.y1 + py);
    if (x1 - x0 < 4 || y1 - y0 < 4) continue;
    const c = makeCanvas(x1 - x0 + M * 2, y1 - y0 + M * 2), cx = c.getContext('2d');
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
    cx.drawImage(src, x0, y0, x1 - x0, y1 - y0, M, M, x1 - x0, y1 - y0);
    const lo = b.x0 - x0 + M, hi = b.x1 - x0 + M; // the word's own span inside the cut-out
    const alts = [];
    for (const code of selLangs) {
      const w = await guard(getSingle(code));
      const r = (await guard(w.recognize(c, {}, { text: true, blocks: true, hocr: false, tsv: false }))).data;
      // keep only what lies on the word itself (not bits of the neighbours that fell into the cut-out)
      const ws = wordsOf(r).filter((x) => (x.text || '').trim() && (x.bbox.x0 + x.bbox.x1) / 2 >= lo && (x.bbox.x0 + x.bbox.x1) / 2 <= hi);
      if (!ws.length) continue;
      alts.push({ text: ws.map((x) => x.text.trim()).join(' '), conf: ws.reduce((s2, x) => s2 + x.confidence, 0) / ws.length });
    }
    alts.sort((a, b2) => b2.conf - a.conf);
    const orig = wd.text.trim(), lineScript = lineOf.get(wd) || '';
    let pick = alts[0] && alts[0].conf > wd.confidence + 10 && alts[0].conf >= 60 ? alts[0] : null;
    // short word in the wrong script for its line (e.g. "হয়" read as "J"): trust the reading in the line's script
    if (!pick && [...orig].length <= 3 && lineScript && scriptOf(orig) !== lineScript) {
      pick = alts.find((a) => scriptOf(a.text) === lineScript) || null;
    }
    if (PATHS.debug) (window.__ocrDbg = window.__ocrDbg || []).push([orig, Math.round(wd.confidence), lineScript, alts.map((a) => a.text + ':' + Math.round(a.conf)).join(' | '), pick && pick.text]);
    if (pick) {
      if (pick.text !== orig) { wd.text = pick.text; fixed++; }
      wd.confidence = Math.max(pick.conf, wd.confidence); // a second reading that agrees also counts as "checked"
    }
  }
  return fixed;
}

function rotated(img, deg) {
  const s = img.canvas, c = makeCanvas(deg % 180 ? s.height : s.width, deg % 180 ? s.width : s.height), x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2); x.rotate(deg * Math.PI / 180); x.drawImage(s, -s.width / 2, -s.height / 2);
  return { kind: img.kind, map: img.map, canvas: c };
}
async function processItem(it, i, total) {
  const base = (i / total) * 100, span = 100 / total;
  setProgress(base);
  if (it.kind === 'pdf' && els.pdfText.checked && !it.rect) {
    const txt = await pdfTextLayer(it);
    if (txt) { it.text = txt; it.ocr = null; it.source = 'pdf'; it.conf = 100; it.pass = 'pdf'; it.empty = false; return; }
  }
  setStatus('preparing', { i: i + 1, t: total });
  await tick();
  let src;
  try { src = await getSource(it); } catch (e) { const err = new Error('img'); err.code = 'img'; throw err; }
  const r = cropRect(src, it.rect);
  const a = analyse(src, r);
  await getWorker();
  const bestMode = els.accuracy.value === 'best';
  const psm = +els.psm.value;
  const expect = bestMode ? 3 : 1; // for the progress bar only
  let best = null, k = 0;
  const attempt = async (img, mode) => {
    if (stopFlag) throw new Error('stopped');
    const n = ++k;
    progressHook = (msg) => {
      if (msg.status === 'recognizing text') {
        setStatus(bestMode ? 'readingPass' : 'reading', { i: i + 1, t: total, k: n, p: Math.round((msg.progress || 0) * 100) });
        setProgress(base + span * Math.min(0.97, (n - 1 + (msg.progress || 0)) / Math.max(expect, n)));
      }
    };
    const data = await ocrPass(img.canvas, mode);
    const sc = scoreOf(data);
    if (!best || sc.score > best.sc.score) best = { data, sc, img, psm: mode };
  };

  // 1) the main read: at the size the engine likes best
  const s1 = scaleFor(r, a, TARGET_H);
  const kinds = bestMode ? ['gray', 'bin'] : [a.uneven > 40 ? 'bin' : 'gray'];
  for (const img of prepare(src, r, a, s1, kinds)) { await attempt(img, psm); await tick(); }

  if (bestMode && best.sc.conf < 90) {
    // 2) not sure enough: read the winning version again a bit larger (helps small or thin text a lot)
    const s2 = scaleFor(r, a, TARGET_H * 1.35);
    if (s2 > s1 * 1.12) { const [img] = prepare(src, r, a, s2, [best.img.kind]); await attempt(img, psm); }
    // 3) still weak on an "automatic" page: try "scattered text" mode (photos, signs, slides)
    if (psm === 3 && best.sc.conf < 70) await attempt(best.img, 11);
  }

  // 4) very weak result: the photo may be sideways or upside down. Try the other 3 turns and, if one is clearly
  //    better, turn the image for good and read it again properly.
  if (best.sc.conf < 60 && !it.autoTurned && !it.rect) {
    let turn = null;
    for (const deg of [90, 270, 180]) {
      const before = best;
      await attempt(rotated(best.img, deg), psm === 11 ? 11 : 3);
      if (best !== before && best.sc.conf > before.sc.conf + 15) { turn = deg; break; }
      best = before;
    }
    if (turn !== null) {
      it.autoTurned = true;
      it.rot = (it.rot + turn) % 360; srcCache.delete(it.id); previewFor = null;
      return processItem(it, i, total);
    }
  }
  if (bestMode && best.sc.conf < 97) {
    const fixed = await recheckWords(best.data, best.img, (n, m) => {
      setStatus('checking', { i: i + 1, t: total, n: n + 1, m });
      setProgress(base + span * (0.9 + 0.09 * n / m));
    });
    if (fixed) best.sc = scoreOf(best.data);
  }
  dropIconScraps(best.data);
  best.sc = scoreOf(best.data);
  it.ocr = toResult(best.data, best.img.map);
  it.conf = best.sc.conf;
  it.pass = best.img.kind + '/psm' + best.psm + ' s=' + best.img.map.s.toFixed(2) + ' h=' + Math.round(a.textH || 0) + ' passes=' + k;
  it.source = 'ocr';
  it.text = formatText(it.ocr);
  it.empty = !it.text.trim(); // no writing in the picture
  if (it.empty) it.conf = 0;
}

els.run.addEventListener('click', () => run());
els.stop.addEventListener('click', async () => {
  stopFlag = true;
  if (stopReject) stopReject(new Error('stopped'));
  if (worker) { const w = worker; worker = null; workerKey = ''; try { await w.terminate(); } catch (e) { /* ignore */ } }
  dropSingles();
});
els.clear.addEventListener('click', () => {
  if (running) return;
  items.forEach((it) => { if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl); });
  items.length = 0; srcCache.clear(); selId = null;
  setStatus(null); renderList(); showSelected(); updateButtons();
});

/* ---------- Preview, selection box, "check me" boxes ---------- */
let previewFor = null; // `${id}:${rot}` currently drawn
async function showSelected() {
  const it = cur();
  updateButtons();
  showText();
  if (!it) { previewFor = null; return; }
  const key = it.id + ':' + it.rot;
  if (previewFor !== key) {
    previewFor = key;
    try {
      const src = await getSource(it);
      if (previewFor !== key) return;
      const s = Math.min(1, PREVIEW_MAX / Math.max(src.width, src.height));
      const p = els.preview;
      p.width = Math.round(src.width * s); p.height = Math.round(src.height * s);
      const x = p.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, p.width, p.height);
    } catch (e) { previewFor = null; return; }
  }
  drawOverlay();
}
function overlayScale() {
  const it = cur(); if (!it || !it.srcW) return null;
  const r = els.preview.getBoundingClientRect();
  return { k: r.width / it.srcW, w: r.width, h: r.height };
}
function drawOverlay() {
  const it = cur(), o = els.overlay;
  const sc = overlayScale();
  if (!sc) { o.width = o.width; return; }
  const dpr = window.devicePixelRatio || 1;
  o.width = Math.round(sc.w * dpr); o.height = Math.round(sc.h * dpr);
  const x = o.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const k = sc.k;
  if (els.showLow.checked && it.source === 'ocr' && it.ocr && !it.stale) {
    x.lineWidth = 1.5;
    it.ocr.words.forEach((wd) => {
      if (wd.c >= LOW_CONF) return;
      x.fillStyle = wd.c < 50 ? 'rgba(229,72,77,.22)' : 'rgba(245,165,36,.28)';
      x.strokeStyle = wd.c < 50 ? '#e5484d' : '#f5a524';
      x.fillRect(wd.x0 * k, wd.y0 * k, (wd.x1 - wd.x0) * k, (wd.y1 - wd.y0) * k);
      x.strokeRect(wd.x0 * k, wd.y0 * k, (wd.x1 - wd.x0) * k, (wd.y1 - wd.y0) * k);
    });
  }
  const r = dragRect || it.rect;
  if (r) {
    x.fillStyle = 'rgba(12,26,58,.45)';
    x.beginPath(); x.rect(0, 0, sc.w, sc.h); x.rect(r.x * k, r.y * k, r.w * k, r.h * k); x.fill('evenodd');
    x.strokeStyle = '#2f5bea'; x.lineWidth = 2; x.setLineDash([6, 4]); x.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k); x.setLineDash([]);
  }
}
window.addEventListener('resize', drawOverlay);
els.showLow.addEventListener('change', drawOverlay);

let dragStart = null;
function toSrc(e) {
  const sc = overlayScale(); const b = els.overlay.getBoundingClientRect();
  const it = cur();
  return { x: Math.max(0, Math.min(it.srcW, (e.clientX - b.left) / sc.k)), y: Math.max(0, Math.min(it.srcH, (e.clientY - b.top) / sc.k)) };
}
els.overlay.addEventListener('pointerdown', (e) => {
  if (running || !cur() || !overlayScale()) return;
  dragStart = toSrc(e); dragRect = null;
  els.overlay.setPointerCapture(e.pointerId);
});
els.overlay.addEventListener('pointermove', (e) => {
  if (!dragStart) return;
  const p = toSrc(e);
  dragRect = { x: Math.min(p.x, dragStart.x), y: Math.min(p.y, dragStart.y), w: Math.abs(p.x - dragStart.x), h: Math.abs(p.y - dragStart.y) };
  drawOverlay();
});
els.overlay.addEventListener('pointerup', () => {
  if (!dragStart) return;
  const it = cur(), sc = overlayScale();
  if (it && dragRect && dragRect.w * sc.k > 8 && dragRect.h * sc.k > 8) { it.rect = dragRect; }
  dragStart = null; dragRect = null;
  updateButtons(); drawOverlay();
});
els.scanArea.addEventListener('click', () => { const it = cur(); if (it) { it.stale = true; run(it.id); } });
els.clearArea.addEventListener('click', () => { const it = cur(); if (it) { it.rect = null; it.stale = true; updateButtons(); drawOverlay(); run(it.id); } });
function rotate(d) {
  const it = cur(); if (!it || running) return;
  it.rot = (it.rot + d + 360) % 360; it.rect = null; it.autoTurned = true; it.ocr = null; it.text = ''; it.status = 'pending'; it.stale = false;
  srcCache.delete(it.id);
  renderList(); showSelected();
  run(it.id);
}
els.rotL.addEventListener('click', () => rotate(-90));
els.rotR.addEventListener('click', () => rotate(90));

/* ---------- Text panel ---------- */
function combinedText() {
  const done = items.filter((x) => x.text);
  if (done.length === 1) return done[0].text;
  return done.map((x) => '----- ' + x.name + ' -----\n\n' + x.text).join('\n\n\n');
}
function showText() {
  const it = cur();
  const all = els.allFiles.checked;
  els.out.readOnly = all;
  if (all) els.out.value = combinedText();
  else if (it) {
    if (document.activeElement !== els.out || running) els.out.value = it.text || '';
    if (it.status === 'done' && !it.text) els.out.placeholder = t('noText');
    else els.out.placeholder = it.status === 'error' ? t(it.error || 'errGeneric') : '';
  } else els.out.value = '';
  renderMeta(all ? null : it);
}
function renderMeta(it) {
  els.meta.textContent = '';
  const add = (label, val, cls) => { const s = document.createElement('span'); s.append(label + ': '); const b = document.createElement('b'); b.textContent = val; if (cls) b.className = 'conf ' + cls; s.appendChild(b); els.meta.appendChild(s); };
  const text = it ? it.text : els.out.value;
  if (!text) return;
  add(t('metaWords'), (text.match(/\S+/g) || []).length);
  add(t('metaChars'), [...text.replace(/\s/g, '')].length);
  if (it && it.status === 'done') {
    if (it.source === 'ocr') add(t('metaConf'), Math.round(it.conf) + '%', it.conf >= 85 ? 'ok' : it.conf >= 65 ? 'warn' : 'err');
    add(t('metaSrc'), it.source === 'pdf' ? t('srcPdf') : t('srcOcr'));
    if (it.ms) add(t('metaTime'), (it.ms / 1000).toFixed(1) + 's');
  }
}
els.out.addEventListener('input', () => { const it = cur(); if (it && !els.allFiles.checked) { it.text = els.out.value; it.edited = true; renderMeta(it); } });
els.allFiles.addEventListener('change', showText);

function outText() { return els.allFiles.checked ? combinedText() : (cur() ? cur().text : ''); }
function outName() {
  const it = cur();
  if (els.allFiles.checked || !it) return 'ocr-text';
  const b = it.kind === 'pdf' ? (it.base + (it.pages > 1 ? '-page-' + it.page : '')) : it.name.replace(/\.[^.]+$/, '');
  return (b || 'ocr-text').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'ocr-text';
}
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
els.copy.addEventListener('click', async () => {
  const txt = outText();
  try { await navigator.clipboard.writeText(txt); } catch (e) { els.out.select(); document.execCommand('copy'); }
  els.copy.textContent = t('copied'); setTimeout(() => { els.copy.textContent = t('copy'); }, 1500);
});
els.dlTxt.addEventListener('click', () => {
  // BOM so older Windows Notepad shows Bangla and other scripts correctly
  download(new Blob(['﻿' + outText().replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }), outName() + '.txt');
});
els.dlDocx.addEventListener('click', async () => { download(await makeDocx(outText()), outName() + '.docx'); });

/* Minimal, valid Word file (no extra library besides JSZip). Fonts chosen so Bangla/Indic/Arabic show correctly. */
async function makeDocx(text) {
  const esc = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rtl = /[֐-ࣿ]/;
  const rPr = '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Nirmala UI"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>';
  const body = text.split('\n').map((line) => {
    const pPr = '<w:pPr><w:spacing w:after="80"/>' + (rtl.test(line) ? '<w:bidi/>' : '') + '</w:pPr>';
    return '<w:p>' + pPr + (line ? '<w:r>' + rPr + '<w:t xml:space="preserve">' + esc(line) + '</w:t></w:r>' : '') + '</w:p>';
  }).join('');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/* ---------- Init ---------- */
applyLang();
