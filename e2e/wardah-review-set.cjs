// Builds the labelled review set for WorldEnterpriseGroup/mtcottages#10 (report branch only).
// One phone-width PNG per open question from #10 note 364397, with its question ID in the
// corner, plus mobile screenshots of the live Overview and Tour pages for Buck, Virginia and
// Frederick. Frames that show a house number, maintenance, tools or construction are never
// rendered: those options appear as a grey text box instead of the photo.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium, devices } = require("@playwright/test");

const root = path.resolve(__dirname, "..");
const out = process.env.REPORT_DIR || path.join(root, "report", "wardah");
const base = (process.env.BASE_URL || "https://mtcottages.com").replace(/\/$/, "");
const A = "assets/images/cottages/";

const resolvePhoto = (p) => {
  if (!p.file) return p;
  const abs = path.join(root, A, p.file);
  if (!fs.existsSync(abs)) throw new Error(`Missing review photo: ${A}${p.file}`);
  return { src: pathToFileURL(abs).href, caption: p.caption };
};
// Shared with review.html (e2e/review/questions.cjs) so the two never drift apart.
const shared = require("./review/questions.cjs");
const questions = shared.questions.map((q) => ({ ...q, photos: q.photos.map(resolvePhoto) }));
const pages = shared.pages;

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const css = `
  *{box-sizing:border-box}
  body{margin:0;background:#f6f3ee;color:#1d1d1b;font:16px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
  .card{position:relative;padding:60px 16px 18px}
  .id{position:absolute;top:10px;left:10px;background:#1d3b2a;color:#fff;font-weight:800;font-size:24px;line-height:1;padding:8px 12px;border-radius:8px}
  .home{position:absolute;top:18px;right:14px;font-size:14px;font-weight:600;color:#4a4a45}
  h1{font-size:20px;line-height:1.3;margin:0 0 12px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .grid.one{grid-template-columns:1fr}
  .grid.three{grid-template-columns:1fr 1fr 1fr;gap:6px}
  figure{margin:0;background:#fff;border:1px solid #d8d3ca;border-radius:8px;overflow:hidden}
  figure img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}
  .boxed{aspect-ratio:4/3;display:flex;align-items:center;justify-content:center;padding:10px;text-align:center;background:#e6e1d8;color:#33312d;font-size:14px}
  .grid.one .boxed{aspect-ratio:auto;min-height:120px}
  figcaption{padding:6px 8px;font-size:13px;line-height:1.3}
  .grid.three figcaption{font-size:11px;padding:4px 5px}
  ul{list-style:none;padding:0;margin:14px 0 0}
  li{background:#fff;border:1px solid #d8d3ca;border-radius:8px;padding:9px 11px;margin:6px 0;font-size:16px}
  .foot{margin-top:12px;font-size:12px;color:#5d5a54}
  .review{display:inline-block;margin-bottom:10px;background:#7a4b00;color:#fff;font-size:12px;font-weight:700;padding:3px 8px;border-radius:5px}
`;

function cardHtml(q) {
  const layout = q.grid || (q.photos.length === 1 ? "one" : "two");
  const figures = q.photos.map((p) => p.src
    ? `<figure><img src="${esc(p.src)}" alt=""><figcaption>${esc(p.caption)}</figcaption></figure>`
    : `<figure><div class="boxed">${esc(p.caption)}</div></figure>`).join("");
  const review = q.reviewOnly ? `<span class="review">Review only: nothing about ${esc(q.home)} goes live</span>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${css}</style></head><body>
<div class="card"><div class="id">${esc(q.id)}</div><div class="home">${esc(q.home)}</div>
${review}<h1>${esc(q.question)}</h1><div class="grid ${layout}">${figures}</div>
<ul>${q.options.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>
<div class="foot">Mt Cottages photo review · GitLab #10 · reply with ${esc(q.id)} and your answer</div></div></body></html>`;
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const index = [];
  const browser = await chromium.launch();
  try {
    const cards = await browser.newContext({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2 });
    const card = await cards.newPage();
    for (const q of questions) {
      const html = path.join(out, `${q.id}-${q.slug}.html`);
      fs.writeFileSync(html, cardHtml(q));
      await card.goto(pathToFileURL(html).href, { waitUntil: "load" });
      const broken = await card.evaluate(() => [...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src));
      if (broken.length) throw new Error(`${q.id}: images failed to load: ${broken.join(", ")}`);
      const png = `${q.id}-${q.slug}.png`;
      await card.locator(".card").screenshot({ path: path.join(out, png) });
      fs.unlinkSync(html);
      index.push(`${png}\t${q.question}`);
    }
    await cards.close();

    const phone = await browser.newContext({ ...devices["iPhone 13"], reducedMotion: "reduce" });
    const page = await phone.newPage();
    for (const [id, slug, label, route] of pages) {
      const response = await page.goto(`${base}${route}`, { waitUntil: "networkidle", timeout: 60_000 });
      if (!response || !response.ok()) throw new Error(`${id}: ${route} returned ${response ? response.status() : "no response"}`);
      await page.evaluate(async () => {
        document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
        for (let y = 0; y < document.body.scrollHeight; y += 500) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 120));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(1500);
      await page.evaluate((text) => {
        const badge = document.createElement("div");
        badge.textContent = text;
        Object.assign(badge.style, { position: "absolute", top: "8px", left: "8px", zIndex: "2147483647", background: "#1d3b2a",
          color: "#fff", font: "800 16px/1 system-ui,sans-serif", padding: "7px 10px", borderRadius: "7px" });
        document.body.append(badge);
      }, `${id} · ${label}`);
      const top = `${id}-${slug}.png`;
      const full = `${id}-${slug}-full.png`;
      await page.screenshot({ path: path.join(out, top) });
      await page.screenshot({ path: path.join(out, full), fullPage: true });
      index.push(`${top}\t${label}, live mobile page, first screen (${base}${route})`);
      index.push(`${full}\t${label}, live mobile page, whole page`);
    }
    await phone.close();
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(out, "INDEX.txt"), `${index.join("\n")}\n`);
  console.log(`Wrote ${index.length} PNGs to ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
