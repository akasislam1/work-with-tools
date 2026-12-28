# Work With Tools — workwithtool.com

Free image, PDF and document tools that run entirely in the browser (no uploads, no sign-up required for the free tier).

## What's in this folder

This is the complete, merged project — ready to push to GitHub and deploy on Vercel as-is.

- 120 live tools (each its own top-level folder, e.g. `/crop-photo/`, `/sign-pdf/`)
- `index.html` — homepage (search + category filter + tool grid), driven by `assets/tools.js`
- The tool cards in `index.html` are also written into the page as plain HTML, so search engines see every tool link. The script on the page draws them again from `assets/tools.js`, so visitors always see the latest list. After adding or removing tools, update this copy too
- `assets/` — shared CSS/JS, the site's logo/icons, and per-tool CSS
- `api/` — Vercel serverless functions (accounts, premium/usage limits, admin, OG-image fetch helper)
- `admin/` — the tools/ads/premium management panel (`/admin/`)
- `login/`, `signup/`, `premium/`, `about/`, `contact/`, `privacy/`, `terms/`, `404.html`
- `bn/` — Bangla pages: a list of all tools, and `/bn/age-calculator/`, `/bn/cv-maker/`, `/bn/bijoy-to-unicode/`. They use the script of the English tool; the words are in `window.WT_LANG` in each page. A new tool needs a card in `bn/index.html` too
- `window.SITE` in `assets/tools.js`: `popular` = tools at the top of the home page, `pages` = extra pages for the sitemap. `bn` on a tool = Bangla and Banglish search words
- Email: set `RESEND_API_KEY` in Vercel (`MAIL_FROM` is set, the domain `mail.workwithtool.com` is verified in Resend), redeploy, then press the test email button in `/admin/`
- `sitemap.xml`, `robots.txt` — both reference `https://www.workwithtool.com`
- `vercel.json` — clean URLs, trailing slash, security headers

## Deploying

1. Push this whole folder as the root of your GitHub repo (replace the previous `work-with-tools-step16-speed` contents with this).
2. Import/redeploy the repo in Vercel — it already has `vercel.json`, so no extra config is needed.
3. Keep the domain `workwithtool.com` pointed at the same Vercel project — every existing URL (e.g. `/crop-photo/`, `/premium/`) still works, nothing was renamed or removed.
4. The `/admin/` panel needs these Environment Variables set in Vercel (Project → Settings → Environment Variables), same as before: `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `GITHUB_TOKEN`, `GITHUB_REPO` (and optionally `GITHUB_BRANCH`). If you already had these set, nothing changes.

## What changed in this update

- **Merged in 18 new tools** that were sitting in separate folders outside the live site: background-remover, color-palette-extractor, compare-pdf, crop-pdf, extract-pages, image-to-text (OCR), invoice-maker, meta-tag-generator, mockup-maker, og-image-generator, organize-pdf, pdf-forms, pdf-to-markdown, qr-code-generator, scan-to-pdf, sign-pdf, table-extractor, utm-builder.
- Every new tool now shares the site's real top bar, footer, premium/usage gating and look — instead of each having its own hand-built header.
- New homepage categories: Image tools, PDF tools, Document tools, Marketing & SEO tools, Design & generators.
- **New logo** applied: favicon, apple-touch-icon, OG/share image, and the top-bar mark.
- **SEO**: canonical link, Open Graph tags, Twitter card and JSON-LD (WebApplication/Organization) schema on every page; `sitemap.xml` added and linked from `robots.txt`.
- Fixed a real bug found during the audit: `compare-pdf` had a leftover script line pointing at a copyright-year element that no longer exists, which would have silently broken the whole tool on load — removed.
- Removed a duplicate: there were two "sign PDF" tools; the older, simpler one was dropped in favor of the newer one that already matched the site's design system and has more features (fill forms + sign).

## Known gaps / next steps

- The newest tools (resize-photo, passport-photo, heic-to-jpg, photo-collage, blur-photo, protect-pdf, rotate-image, photo-filters, remove-exif, favicon-generator, svg-to-png, gif-maker, meme-maker, circle-crop, redact-pdf, pdf-metadata, pdf-to-text, text-to-pdf, grayscale-pdf, n-up-pdf) share `assets/photo-kit.js` and `assets/css/photo-tools.css`. The last six also use `assets/pdf-kit.js`.
- The video and audio tools (video-to-mp3, video-trimmer, video-compressor, mute-video, audio-cutter, audio-converter, screen-recorder, voice-recorder, text-to-speech) also share `assets/media-kit.js` and `assets/css/media-tools.css`. They use Mediabunny 1.66.8 (MPL-2.0) from jsDelivr, and each page has an import map that says where it is.
- The text tools (word-counter, case-converter, remove-duplicate-lines, text-compare, lorem-ipsum-generator, text-to-speech, bijoy-to-unicode, schema-generator, serp-preview, keyword-density-checker, robots-txt-generator, sitemap-generator, barcode-generator, whatsapp-link-generator, email-signature-generator, json-formatter, csv-to-json, base64-encoder-decoder, url-encoder-decoder, regex-tester, uuid-generator, hash-generator, jwt-decoder, color-converter, contrast-checker, css-gradient-generator, box-shadow-generator, age-calculator, percentage-calculator, discount-calculator, bmi-calculator, unit-converter, password-generator, qr-code-scanner, cv-maker, pomodoro-timer) share `assets/text-kit.js` and `assets/css/text-tools.css`.
- bijoy-to-unicode loads @kovapdf/bijoy-unicode (MIT) and barcode-generator loads JsBarcode (MIT) from jsDelivr. whatsapp-link-generator loads qrcode-generator (MIT) and hash-generator loads hash-wasm (MIT) from there too.
- The color tools (color-converter, contrast-checker, css-gradient-generator, box-shadow-generator) share `assets/color-kit.js` and `assets/css/color-tools.css`.
- The calculators (percentage, discount, BMI, unit) and password-generator share `assets/calc-kit.js` and `assets/css/calc-tools.css`. password-generator loads the English word list of bip39 (MIT) and qr-code-scanner loads zxing-wasm (MIT) from jsDelivr. cv-maker makes its PDF through the print window of the browser.
- The AI bot list in `robots-txt-generator/script.js` and the pixel limits in `serp-preview/script.js` were checked in December 2026. Both change over time.
- text-to-speech loads Piper voices from Hugging Face, onnxruntime-web (MIT) and espeak-ng (GPL-3.0) from jsDelivr when someone makes a sound file. The Bangla voice is based on recordings under CC BY-SA 4.0, and the page says so.
- ai-translator, ai-transcription, ai-subtitle-generator, ai-pdf-summary and youtube-title-generator share `assets/ai-kit.js` (AI companies, models, limits, the key box) and `assets/css/ai-tools.css`; `assets/sub-kit.js` reads and writes SRT and VTT. The visitor's key is kept in localStorage `sm_keys`, the same place as in stock-metadata-generator, and requests go from the browser straight to Google, Groq or Mistral. Each finished job takes one credit (`TOOL_QUOTA` in `api/acct.js`). The AI writing and marketing tools (ai-video-script, ai-ad-copy, ai-business-names, ai-review-reply, ai-meta-generator, ai-keyword-ideas, ai-faq-generator, ai-alt-text, ai-product-description, ai-grammar-checker, ai-paraphraser, ai-text-summarizer, ai-email-writer, ai-cover-letter, ai-blog-writer, ai-caption-generator) also share `assets/write-kit.js`. The length limits of Amazon, X and the other sites are in their `script.js` files and were checked in December 2026. ai-business-names asks the public .com register of Verisign (RDAP) when the visitor presses the button. When a company retires a model, change `models` in `assets/ai-kit.js`.
- The original 17 tools got an automated audit (broken links, duplicate IDs, orphaned script references, JS syntax) with one real bug found and fixed (see above); a full manual click-through in a browser before/after going live is still worth doing.
