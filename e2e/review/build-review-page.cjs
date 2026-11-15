// Builds report/review.html for WorldEnterpriseGroup/mtcottages#10 (CEO note 369549, Atlas notes
// 369553/369556, reviewer change 369565). One self-contained page Suzanne Conejos answers by
// tapping. Every image is embedded as a resized data: URI, a CSP forbids any network request,
// and the page works with JavaScript off: native radio/checkbox inputs, a visible "How to answer"
// line, and a read-only answer box people can select and copy by hand.
//
// Run after e2e/wardah-review-set.cjs, which writes the live-page screenshots this page embeds.
// Needs `sharp` from the root node_modules (an Astro dependency): run `npm ci` at the repo root.
const fs = require("node:fs");
const path = require("node:path");
const { questions, pages } = require("./questions.cjs");

const root = path.resolve(__dirname, "..", "..");
const assets = path.join(root, "assets", "images", "cottages");
const shots = process.env.REPORT_DIR || path.join(root, "report", "wardah");
const outFile = process.env.REVIEW_HTML || path.join(root, "report", "review.html");
const base = (process.env.BASE_URL || "https://mtcottages.com").replace(/\/$/, "");
const REVIEWER = "Suzanne Conejos";

let sharp;
try {
  sharp = require(require.resolve("sharp", { paths: [root] }));
} catch (error) {
  throw new Error(`sharp is not installed at the repo root; run \`npm ci\` there first (${error.message})`);
}

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const uriCache = new Map();
async function dataUri(abs, width) {
  const key = `${abs}@${width}`;
  if (uriCache.has(key)) return uriCache.get(key);
  if (!fs.existsSync(abs)) throw new Error(`Missing review image: ${path.relative(root, abs)}`);
  let jpeg;
  try {
    jpeg = await sharp(abs).rotate().resize({ width, withoutEnlargement: true }).jpeg({ quality: 64, mozjpeg: true }).toBuffer();
  } catch (error) {
    throw new Error(`Could not resize ${path.relative(root, abs)}: ${error.message}`);
  }
  const uri = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  uriCache.set(key, uri);
  return uri;
}
const photoUri = (file, width = 720) => dataUri(path.join(assets, file), width);

const hasTiles = (field) => field.options.some((o) => o.photo || o.box);

async function renderOption(q, field, option) {
  const input = `<input type="${field.type}" name="${esc(`${q.id}.${field.name}`)}" value="${esc(option.value)}">`;
  if (option.photo) {
    const width = field.grid === "three" ? 360 : 560;
    return `<label class="tile">${input}<img src="${await photoUri(option.photo, width)}" alt="${esc(option.label)}"><span class="cap">${esc(option.label)}</span></label>`;
  }
  if (option.box) {
    return `<label class="tile">${input}<span class="boxed">${esc(option.box)}</span><span class="cap">${esc(option.label)}</span></label>`;
  }
  return `<label class="chip">${input}<span>${esc(option.label)}</span></label>`;
}

async function renderField(q, field) {
  const options = [];
  for (const option of field.options) options.push(await renderOption(q, field, option));
  const layout = hasTiles(field) ? `tiles ${field.grid === "three" ? "three" : "two"}` : "chips";
  return `<fieldset data-field="${esc(field.name)}"><legend>${esc(field.label)}</legend><div class="${layout}">${options.join("")}</div></fieldset>`;
}

async function renderContext(photos) {
  const figures = [];
  for (const p of photos) {
    figures.push(p.file
      ? `<figure><img src="${await photoUri(p.file)}" alt="${esc(p.caption)}"><figcaption>${esc(p.caption)}</figcaption></figure>`
      : `<figure><div class="boxed">${esc(p.caption)}</div></figure>`);
  }
  return `<div class="context ${photos.length === 1 ? "one" : "two"}">${figures.join("")}</div>`;
}

function cardShell(q, body) {
  const tag = q.reviewOnly ? `<p class="review-only">Review only, not published</p>` : "";
  return `<section class="card" id="q-${esc(q.id)}" data-id="${esc(q.id)}">
<div class="top"><span class="id">${esc(q.id)}</span><span class="home">${esc(q.home)}</span></div>${tag}
<h2>${esc(q.question)}</h2>${body}
<label class="note">Note (optional)<textarea class="note-input" name="${esc(q.id)}.note" rows="2"></textarea></label>
</section>`;
}

async function renderQuestion(q) {
  const tiles = q.fields.some(hasTiles);
  const fields = [];
  for (const field of q.fields) fields.push(await renderField(q, field));
  return cardShell(q, `${tiles ? "" : await renderContext(q.photos)}${fields.join("")}`);
}

async function renderPage([id, slug, label, route]) {
  const shot = path.join(shots, `${id}-${slug}.png`);
  const q = { id, home: label.split(" · ")[0] + " Cottage", question: `${label}: does the live page read right on a phone?`,
    fields: [{ name: "pick", label: "This page", type: "radio",
      options: [{ value: "Looks right", label: "Looks right" }, { value: "Needs changes (see note)", label: "Needs changes (say what in the note)" }] }] };
  const fields = await renderField(q, q.fields[0]);
  const figure = `<div class="context one"><figure class="shot"><img src="${await dataUri(shot, 540)}" alt="${esc(`${label}, live page on a phone`)}"><figcaption>${esc(`${base}${route}`)} (first screen)</figcaption></figure></div>`;
  return { q, html: cardShell(q, figure + fields) };
}

// Plain-text answer template: what the read-only box shows when scripts are off.
function templateLine(q) {
  const parts = q.fields.map((f) => {
    const values = f.options.map((o) => o.value).join(" / ");
    return q.fields.length > 1 ? `${f.name}=${values}` : values;
  });
  return `${q.id}: ${parts.join("; ")}`;
}

const css = `
:root{--ink:#1d1d1b;--muted:#55524c;--paper:#f6f3ee;--card:#fff;--line:#d8d3ca;--brand:#1d3b2a;--pick:#e3efe6;--warn:#7a4b00}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.45 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif}
main{max-width:640px;margin:0 auto;padding:16px 16px 48px}
h1{font-size:24px;line-height:1.25;margin:4px 0 4px}
.for{margin:0 0 12px;color:var(--muted)}
.how{background:#fff7e0;border:2px solid #d9a400;border-radius:10px;padding:10px 12px;margin:0 0 12px;font-weight:600}
.how code{font:inherit;background:#fff;border-radius:4px;padding:0 4px}
.who{display:block;font-weight:600;margin:0 0 6px}
.who input{display:block;width:100%;font:inherit;padding:10px 12px;margin-top:4px;border:1px solid var(--line);border-radius:8px;background:#fff}
.progress{position:sticky;top:0;z-index:2;background:var(--brand);color:#fff;font-weight:700;padding:8px 12px;border-radius:8px;margin:10px 0 14px}
.noscript{background:#fde8e8;border:1px solid #c44;border-radius:8px;padding:10px 12px;margin:0 0 12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;margin:0 0 14px}
.card.answered{border-color:var(--brand);box-shadow:inset 4px 0 0 var(--brand)}
.top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.id{background:var(--brand);color:#fff;font-weight:800;font-size:20px;line-height:1;padding:6px 10px;border-radius:7px}
.home{font-size:14px;font-weight:600;color:var(--muted);text-align:right}
.review-only{display:inline-block;margin:8px 0 0;background:var(--warn);color:#fff;font-size:13px;font-weight:700;padding:3px 8px;border-radius:5px}
h2{font-size:18px;line-height:1.3;margin:10px 0}
.context{display:grid;gap:8px;margin:0 0 10px}
.context.two{grid-template-columns:1fr 1fr}
figure{margin:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:#fff}
figure img{display:block;width:100%;height:auto}
.context.two figure img{aspect-ratio:4/3;object-fit:cover}
figure.shot img{max-height:520px;object-fit:cover;object-position:top}
figcaption{padding:5px 8px;font-size:13px;color:var(--muted);overflow-wrap:anywhere}
.boxed{display:flex;align-items:center;justify-content:center;min-height:96px;padding:10px;text-align:center;background:#e6e1d8;color:#33312d;font-size:14px}
fieldset{border:0;padding:0;margin:10px 0 0;min-width:0}
legend{font-weight:700;font-size:15px;padding:0;margin:0 0 6px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{display:flex;align-items:center;gap:8px;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:22px;background:#fff;cursor:pointer}
.tiles{display:grid;gap:8px}
.tiles.two{grid-template-columns:1fr 1fr}
.tiles.three{grid-template-columns:1fr 1fr 1fr;gap:6px}
.tile{position:relative;display:flex;flex-direction:column;border:2px solid var(--line);border-radius:10px;overflow:hidden;background:#fff;cursor:pointer}
.tile img,.tile .boxed{width:100%;aspect-ratio:4/3;object-fit:cover}
.tile .boxed{min-height:0;font-size:13px}
.tile input{position:absolute;top:6px;left:6px;width:24px;height:24px;margin:0}
.tiles.three .tile input{width:20px;height:20px}
.cap{padding:5px 7px;font-size:13px;line-height:1.3;overflow-wrap:anywhere}
.tiles.three .cap{font-size:11px;padding:4px 5px}
input[type=radio],input[type=checkbox]{accent-color:var(--brand);width:20px;height:20px;flex:none}
.chip:has(input:checked),.tile:has(input:checked){border-color:var(--brand);background:var(--pick);box-shadow:0 0 0 2px var(--brand)}
.note{display:block;margin-top:10px;font-size:14px;color:var(--muted)}
.note textarea{display:block;width:100%;margin-top:4px;font:inherit;font-size:16px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;resize:vertical}
.send{background:#fff;border:2px solid var(--brand);border-radius:12px;padding:12px;margin-top:18px}
.send h2{margin-top:0}
.buttons{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 10px}
button{font:inherit;font-weight:700;min-height:48px;padding:10px 16px;border-radius:24px;border:2px solid var(--brand);background:var(--brand);color:#fff;cursor:pointer}
button.secondary{background:#fff;color:var(--brand)}
.status{min-height:1.4em;font-weight:600;margin:0 0 8px}
.warning{background:#fff4d6;border:1px solid #c98a00;border-radius:8px;padding:10px 12px;margin:0 0 12px;font-weight:600}
.answers-label{display:block;font-size:14px;color:var(--muted)}
#answers{display:block;width:100%;min-height:220px;margin-top:6px;font:14px/1.45 ui-monospace,Menlo,Consolas,monospace;padding:10px;border:1px solid var(--line);border-radius:8px;background:#fbfaf7;white-space:pre-wrap;user-select:text;-webkit-user-select:text}
.fine{font-size:13px;color:var(--muted)}
`;

// Inline page script: progress count, live answer text, localStorage, copy, save filled copy.
// ES5-level syntax on purpose so older iPad Safari runs it.
const script = String.raw`
(function () {
  "use strict";
  var html = document.documentElement;
  var form = document.getElementById("review");
  var cards = [].slice.call(document.querySelectorAll(".card[data-id]"));
  var box = document.getElementById("answers");
  var progress = document.getElementById("progress");
  var status = document.getElementById("status");
  var storageKey = "mtcottages-review-10:" + (html.getAttribute("data-copy-id") || "original");

  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  function cardLine(card) {
    var sets = [].slice.call(card.querySelectorAll("fieldset[data-field]"));
    var parts = [];
    sets.forEach(function (fs) {
      var values = [].slice.call(fs.querySelectorAll("input:checked")).map(function (i) { return i.value; });
      if (!values.length) return;
      parts.push(sets.length > 1 ? fs.getAttribute("data-field") + "=" + values.join(", ") : values.join(", "));
    });
    var noteEl = card.querySelector("textarea.note-input");
    var note = noteEl ? noteEl.value.replace(/\s+/g, " ").trim() : "";
    if (!parts.length && !note) return null;
    return card.getAttribute("data-id") + ": " + (parts.length ? parts.join("; ") : "(no choice)") + (note ? " | note: " + note : "");
  }

  function refresh() {
    var name = form.elements.reviewer.value.replace(/\s+/g, " ").trim();
    var lines = ["Mt Cottages photo review (#10)" + (name ? " · " + name : "")];
    var count = 0;
    cards.forEach(function (card) {
      var line = cardLine(card);
      card.classList.toggle("answered", !!line);
      if (line) { lines.push(line); count += 1; }
    });
    box.value = lines.join("\n");
    progress.textContent = count + " of " + cards.length + " answered";
    return { text: box.value, count: count };
  }

  function snapshot() {
    var state = { v: 1, updatedAt: Date.now(), checked: [], text: {} };
    each(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === "radio" || el.type === "checkbox") {
        if (el.checked) state.checked.push(el.name + "\u0001" + el.value);
      } else if (el.type === "text" || el.tagName === "TEXTAREA") {
        state.text[el.name] = el.value;
      }
    });
    return state;
  }

  function apply(state) {
    var picked = {};
    state.checked.forEach(function (key) { picked[key] = true; });
    each(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === "radio" || el.type === "checkbox") el.checked = !!picked[el.name + "\u0001" + el.value];
      else if (Object.prototype.hasOwnProperty.call(state.text, el.name)) el.value = state.text[el.name];
    });
  }

  // Answers are kept in localStorage and, as a fallback, in the page address (#a=...), which
  // survives a reload even where storage is blocked (some in-app browsers and private tabs).
  var hashPrefix = "#a=";
  var storageOk = (function () {
    try {
      var probe = storageKey + ":probe";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return true;
    } catch (error) {
      if (window.console) console.warn("This browser blocks storage; answers are kept in the page address:", error);
      return false;
    }
  })();

  function store() {
    var json = JSON.stringify(snapshot());
    if (storageOk) {
      try {
        window.localStorage.setItem(storageKey, json);
      } catch (error) {
        storageOk = false;
        warnNoStorage();
        if (window.console) console.warn("Answers could not be kept in this browser:", error);
      }
    }
    try {
      if (window.history && history.replaceState) history.replaceState(null, "", hashPrefix + encodeURIComponent(json));
    } catch (error) {
      if (window.console) console.warn("Answers could not be kept in the page address:", error);
    }
  }

  function parseState(raw, source) {
    if (!raw) return null;
    try {
      var state = JSON.parse(raw);
      return state && state.v === 1 && state.checked && state.text ? state : null;
    } catch (error) {
      if (window.console) console.warn("Ignoring unreadable saved answers from " + source + ":", error);
      return null;
    }
  }

  function restore() {
    var fromStorage = null;
    var fromHash = null;
    if (storageOk) {
      try {
        fromStorage = parseState(window.localStorage.getItem(storageKey), "storage");
      } catch (error) {
        if (window.console) console.warn("Saved answers could not be read:", error);
      }
    }
    if (location.hash.indexOf(hashPrefix) === 0) {
      try {
        fromHash = parseState(decodeURIComponent(location.hash.slice(hashPrefix.length)), "the page address");
      } catch (error) {
        if (window.console) console.warn("Ignoring a malformed page address:", error);
      }
    }
    var state = fromStorage;
    if (fromHash && (!state || (fromHash.updatedAt || 0) > (state.updatedAt || 0))) state = fromHash;
    if (state) apply(state);
  }

  function warnNoStorage() {
    var warning = document.getElementById("storage-warning");
    if (warning) warning.hidden = false;
  }

  function legacyCopy() {
    try {
      box.focus();
      box.select();
      box.setSelectionRange(0, box.value.length);
      return document.execCommand("copy");
    } catch (error) {
      if (window.console) console.warn("Copy command failed:", error);
      return false;
    }
  }

  function copyAnswers() {
    var result = refresh();
    function done(ok) {
      if (ok) {
        status.textContent = result.count === 1 ? "Copied 1 answer. Paste it into the Tao Precision chat." : "Copied " + result.count + " answers. Paste them into the Tao Precision chat.";
      } else {
        box.focus();
        box.select();
        status.textContent = "Copy is blocked here. The answers below are selected: press and hold, then Copy.";
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(result.text).then(function () { done(true); }, function (error) {
        if (window.console) console.warn("Clipboard refused, trying the copy command:", error);
        done(legacyCopy());
      });
    } else {
      done(legacyCopy());
    }
  }

  function fileName() {
    var who = form.elements.reviewer.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "reviewer";
    return "mt-cottages-review-" + who + "-" + new Date().toISOString().slice(0, 10) + ".html";
  }

  function saveFilledCopy() {
    refresh();
    each(form.elements, function (el) {
      if (el.type === "radio" || el.type === "checkbox") {
        if (el.checked) el.setAttribute("checked", ""); else el.removeAttribute("checked");
      } else if (el.type === "text") {
        el.setAttribute("value", el.value);
      } else if (el.tagName === "TEXTAREA") {
        el.textContent = el.value;
      }
    });
    var ownId = html.getAttribute("data-copy-id") || "original";
    status.textContent = "";
    // The saved file gets its own storage key, so it reopens with exactly these answers.
    html.setAttribute("data-copy-id", "copy-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
    html.setAttribute("data-saved-at", new Date().toISOString());
    var source = "<!doctype html>\n" + html.outerHTML;
    html.setAttribute("data-copy-id", ownId);
    var name = fileName();
    try {
      var url = URL.createObjectURL(new Blob([source], { type: "text/html" }));
      var link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      status.textContent = "Saved " + name + ". Attach it in the chat, or use Copy my answers.";
    } catch (error) {
      if (window.console) console.warn("Saving a filled copy failed:", error);
      status.textContent = "Saving is blocked here. Use Copy my answers instead.";
    }
  }

  restore();
  // A saved copy may carry the warning shown when it was saved; recheck it in this browser.
  document.getElementById("storage-warning").hidden = storageOk;
  html.setAttribute("data-js", "on");
  each(document.querySelectorAll("[data-needs-js]"), function (el) { el.hidden = false; });
  form.addEventListener("change", function () { refresh(); store(); });
  form.addEventListener("input", function () { refresh(); store(); });
  form.addEventListener("submit", function (event) { event.preventDefault(); });
  document.getElementById("copy").addEventListener("click", copyAnswers);
  document.getElementById("save").addEventListener("click", saveFilledCopy);
  refresh();
})();
`;

async function main() {
  const cards = [];
  const all = [];
  for (const q of questions) {
    cards.push(await renderQuestion(q));
    all.push(q);
  }
  for (const page of pages) {
    const { q, html } = await renderPage(page);
    cards.push(html);
    all.push(q);
  }
  const template = ["Mt Cottages photo review (#10) · name:", ...all.map(templateLine)].join("\n");
  const total = all.length;

  const doc = `<!doctype html>
<html lang="en" data-copy-id="original">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<title>Mt Cottages photo review for ${esc(REVIEWER)}</title>
<style>${css}</style>
</head>
<body>
<main>
<form id="review" autocomplete="off" action="#" onsubmit="return false">
<h1>Mt Cottages photo review</h1>
<p class="for">For ${esc(REVIEWER)} · ${total} questions about Buck, Virginia and Frederick, plus review-only questions on Yellow and Walnut. Internal, not for the site.</p>
<p class="how">How to answer: tap your choices below, then press Copy my answers and paste them into the Tao Precision chat. You can also just reply in the chat with ID + choice, e.g. <code>B1: photo-49</code>.</p>
<noscript><p class="noscript">Scripts are off in this viewer, so nothing is counted or saved. You can still tap choices. To send them, copy the answer list at the bottom and fill it in, or reply in the chat with ID + choice.</p></noscript>
<label class="who">Your name<input type="text" name="reviewer" value="${esc(REVIEWER)}" autocomplete="name"></label>
<p class="progress" id="progress" aria-live="polite">${total} questions</p>
<p class="warning" id="storage-warning" role="alert" hidden>This browser may not keep your answers if you close the page. Use Copy my answers or Save filled copy before you leave.</p>
${cards.join("\n")}
<section class="send" aria-labelledby="send-title">
<h2 id="send-title">Send your answers</h2>
<div class="buttons">
<button type="button" id="copy" data-needs-js hidden>Copy my answers</button>
<button type="button" id="save" class="secondary" data-needs-js hidden>Save filled copy</button>
</div>
<p class="status" id="status" role="status"></p>
<label class="answers-label" for="answers">Your answers as text. If Copy doesn't work, press and hold in the box, choose Select All, then Copy.</label>
<textarea id="answers" readonly rows="12" spellcheck="false">${esc(template)}</textarea>
<p class="fine">Photos that show a house number, maintenance or tools are never shown; they appear as grey boxes. Yellow and Walnut questions are review only and are not published.</p>
</section>
</form>
</main>
<script>${script}</script>
</body>
</html>
`;
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, doc);
  const external = doc.match(/\b(?:src|href)="(?!data:|#)[^"]+"/g);
  if (external) throw new Error(`review.html must not load anything external: ${external.slice(0, 5).join(", ")}`);
  console.log(`Wrote ${path.relative(root, outFile)}: ${total} cards, ${(doc.length / 1048576).toFixed(2)} MB`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
