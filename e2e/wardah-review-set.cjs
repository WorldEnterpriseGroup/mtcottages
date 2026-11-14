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

const photo = (file, caption) => {
  const abs = path.join(root, A, file);
  if (!fs.existsSync(abs)) throw new Error(`Missing review photo: ${A}${file}`);
  return { src: pathToFileURL(abs).href, caption };
};
const box = (caption) => ({ caption });

// Each question: id, file slug, home, the one-line plain question (also posted on #10),
// photos (side by side), options (lettered answers), and an optional note.
const questions = [
  { id: "B1", slug: "buck-hero", home: "Buck Cottage", question: "Which photo should open Buck's page?",
    photos: [photo("parkersburg-02/photo-49.jpg", "A · photo-49, living room (today)"),
      box("B · photo-24, front of the house. Not shown: the house number is on the siding. Only with a crop or blur."),
      box("C · Reshoot the front, with no house number in frame")],
    options: ["A · keep the living room", "B · use the front photo, cropped or blurred", "C · reshoot the front"] },
  { id: "B2", slug: "buck-porch", home: "Buck Cottage", question: "Should we add this covered porch photo to Buck's tour?",
    photos: [photo("parkersburg-02/photo-45.jpg", "photo-45, from the front door onto the porch")],
    options: ["A · add it", "B · leave it out"] },
  { id: "B3", slug: "buck-desk-room", home: "Buck Cottage", question: "Is the desk room part of the stay, and what is it?",
    photos: [photo("parkersburg-02/photo-38.jpg", "photo-38, the desk room")],
    options: ["A · yes, a second bedroom", "B · yes, a study with a daybed", "C · no, not part of the stay"] },
  { id: "B4", slug: "buck-bathrooms", home: "Buck Cottage", question: "How many bathrooms does Buck have?",
    photos: [photo("parkersburg-02/buck-bathroom.jpg", "buck-bathroom, tub and shower")],
    options: ["A · one (this one)", "B · two"] },
  { id: "B5", slug: "buck-kitchen", home: "Buck Cottage", question: "What can guests cook on in Buck's kitchen?",
    photos: [photo("parkersburg-02/buck-kitchen.jpg", "buck-kitchen")],
    options: ["A · a range with an oven (gas or electric?)", "B · a cooktop only", "C · a toaster oven and microwave only"] },
  { id: "B6", slug: "buck-facts", home: "Buck Cottage", question: "What size is the bed, is there a living-room TV, is there a washer and dryer, and where do guests park?",
    photos: [photo("parkersburg-02/buck-bedroom.jpg", "buck-bedroom"), photo("parkersburg-02/photo-49.jpg", "photo-49, living room")],
    options: ["Bed size:", "TV in the living room: yes / no", "Washer and dryer in the home: yes / no", "Parking:"] },
  { id: "V2", slug: "virginia-bathrooms", home: "Virginia Cottage", question: "Does Virginia have two bathrooms: this powder room downstairs and a full bath with a tub upstairs?",
    photos: [photo("ravenswood-02/photo-53.jpg", "photo-53, ground-floor powder room"),
      box("Upstairs bath: no photo in the portfolio. The room sketches and breaker panel point to a second bath with a tub.")],
    options: ["A · yes, two", "B · a different count (please say)"] },
  { id: "V3", slug: "virginia-kitchen", home: "Virginia Cottage", question: "Virginia has no kitchen photo we can use. Reshoot it, or keep the gap?",
    photos: [box("Not shown: every kitchen frame (photo-52, 54, 62, 107) has tools, fittings or cleaning supplies on the counters.")],
    options: ["A · reshoot the kitchen", "B · keep the gap for now"] },
  { id: "V4", slug: "virginia-sunroom", home: "Virginia Cottage", question: "Virginia has no clean sunroom photo. Reshoot it, or leave the sunroom unmentioned?",
    photos: [box("Not shown: the sunroom frames (photo-09, 48, 77) have boxes, paint cans, a vacuum and a taped pane.")],
    options: ["A · reshoot the sunroom", "B · leave it unmentioned (today)"] },
  { id: "V5", slug: "virginia-bedrooms", home: "Virginia Cottage", question: "Are both bedrooms upstairs (the middle room and the back room), and is this yellow room one of them?",
    photos: [photo("ravenswood-02/photo-116.jpg", "photo-116, yellow room with a carved chest")],
    options: ["A · yes, both upstairs", "B · other (please say which)", "Is photo-116 a bedroom? yes / no"] },
  { id: "V6", slug: "virginia-fireplace", home: "Virginia Cottage", question: "Can guests use Virginia's fireplace, or is it decorative?",
    photos: [photo("ravenswood-02/photo-117.jpg", "photo-117, fireplace room")],
    options: ["A · usable (wood or gas?)", "B · decorative only"] },
  { id: "V7", slug: "virginia-hero", home: "Virginia Cottage", question: "Keep the fireplace room as Virginia's main photo, or reshoot the front of the house?",
    photos: [photo("ravenswood-02/photo-117.jpg", "A · photo-117, fireplace room (today)"),
      box("B · Reshoot the front, with no house number in frame. No clean exterior is in the portfolio.")],
    options: ["A · keep the fireplace room", "B · reshoot the exterior"] },
  { id: "V8", slug: "virginia-reshoot", home: "Virginia Cottage", question: "If there is a reshoot, can it include the upstairs bath, both bedrooms, the kitchen and the front of the house?",
    photos: [box("No upstairs, kitchen or clean exterior photos exist yet.")],
    options: ["Upstairs bathroom", "Both bedrooms", "Kitchen", "Front of the house (no house number)"] },
  { id: "F1", slug: "frederick-ext-2", home: "Frederick Cottage", question: "Is the side photo frederick-ext-2 really Frederick? If so, may we use it cropped?",
    photos: [box("Not shown: the number painted on the porch column does not match Frederick's number.")],
    options: ["A · keep it out (today)", "B · it is Frederick: use it cropped, porch column out of frame"] },
  { id: "F2", slug: "frederick-nearby-photos", home: "Frederick Cottage", question: "Do we have the rights to any of these nearby-business photos? If so, which, and what credit?",
    grid: "three",
    photos: [
      ["frederick-nearby-shopping.png", "nearby-shopping"], ["frederick-nearby-kroger.png", "nearby-kroger"],
      ["frederick-nearby-mall.png", "nearby-mall"], ["frederick-nearby-selby.png", "nearby-selby"],
      ["frederick-nearby-hospital-2.png", "nearby-hospital-2"], ["frederick-nearby-food.webp", "nearby-food"],
      ["frederick-nearby-food-2.jpeg", "nearby-food-2"], ["frederick-nearby-food-3.jpg", "nearby-food-3"],
      ["frederick-nearby-food-4.jpg", "nearby-food-4"], ["frederick-nearby-trail.jpeg", "nearby-trail"],
      ["frederick-nearby-trail-2.jpeg", "nearby-trail-2"], ["frederick-buckeye-park-1.png", "buckeye-park-1"],
      ["frederick-buckeye-park-2.png", "buckeye-park-2"], ["frederick-buckeye-park-3.png", "buckeye-park-3"],
    ].map(([file, caption]) => photo(`marietta-01/${file}`, caption)),
    options: ["A · no rights: keep them off (today)", "B · rights for some: list which, plus the source or credit"] },
  { id: "F3", slug: "frederick-bath", home: "Frederick Cottage", question: "Does Frederick's bathroom have a tub with a shower, or a shower only?",
    photos: [photo("marietta-01/frederick-bath-1.jpg", "frederick-bath-1"), photo("marietta-01/frederick-bath-2.jpg", "frederick-bath-2")],
    options: ["A · shower only", "B · tub with a shower"] },
  { id: "Y1", slug: "yellow-interior", home: "Yellow Cottage", reviewOnly: true, question: "Yellow has no finished interior photos. Can you send some?",
    photos: [box("Not shown: the only interior frames (photo-448, photo-468) are maintenance close-ups.")],
    options: ["Kitchen", "Living room", "Bedrooms", "Bathroom"] },
  { id: "Y2", slug: "yellow-bathrooms", home: "Yellow Cottage", reviewOnly: true, question: "How many bathrooms does Yellow have, and is it a tub or a shower?",
    photos: [box("No bathroom photo yet.")], options: ["Bathrooms:", "Tub with shower / shower only"] },
  { id: "Y3", slug: "yellow-steps", home: "Yellow Cottage", reviewOnly: true, question: "How many steps are there at Yellow's entrance?",
    photos: [box("No entrance photo yet.")], options: ["Steps at the entrance:"] },
  { id: "Y4", slug: "yellow-beds", home: "Yellow Cottage", reviewOnly: true, question: "What size is each bed at Yellow, and which floor is each bedroom on?",
    photos: [box("No bedroom photo yet.")], options: ["Bedroom 1: bed size, floor", "Bedroom 2: bed size, floor"] },
  { id: "W1", slug: "walnut-second-bed", home: "Walnut Cottage", reviewOnly: true, question: "Walnut is listed as one bedroom, but a second made bed shows through this doorway. Is that room a bedroom?",
    photos: [photo("ravenswood-01/photo-125.jpg", "photo-125, second bed through the doorway")],
    options: ["A · yes, a second bedroom", "B · no (what is it?)"] },
  { id: "W2", slug: "walnut-fireplace", home: "Walnut Cottage", reviewOnly: true, question: "Can guests use Walnut's fireplace, or is it decorative?",
    photos: [photo("ravenswood-01/photo-374.jpg", "photo-374, fireplace mantel")],
    options: ["A · usable (wood or gas?)", "B · decorative only"] },
  { id: "W3", slug: "walnut-bathrooms", home: "Walnut Cottage", reviewOnly: true, question: "How many bathrooms does Walnut have, and is it a tub or a shower?",
    photos: [photo("ravenswood-01/photo-108.jpg", "photo-108, bathroom vanity")],
    options: ["Bathrooms:", "Tub with shower / shower only"] },
  { id: "W4", slug: "walnut-yard", home: "Walnut Cottage", reviewOnly: true, question: "May guests use Walnut's yard and shed?",
    photos: [photo("ravenswood-01/photo-03.jpg", "photo-03, side yard and shed")],
    options: ["Yard: yes / no", "Shed: yes / no"] },
];

const pages = [
  ["M1", "buck-overview", "Buck · Overview", "/parkersburg/buck-cottage/"],
  ["M2", "buck-tour", "Buck · Tour", "/parkersburg/buck-cottage/tour.html"],
  ["M3", "virginia-overview", "Virginia · Overview", "/ravenswood/virginia-cottage/"],
  ["M4", "virginia-tour", "Virginia · Tour", "/ravenswood/virginia-cottage/tour.html"],
  ["M5", "frederick-overview", "Frederick · Overview", "/marietta/frederick/index.html"],
  ["M6", "frederick-tour", "Frederick · Tour", "/marietta/frederick/tour.html"],
];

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
