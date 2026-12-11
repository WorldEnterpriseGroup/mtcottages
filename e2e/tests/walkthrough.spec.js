// Walkthrough video guard (WorldEnterpriseGroup/mtcottages#80): any player on a
// microsite tour page is lazy, captioned and has a poster. Pages with no footage pass.
const { test, expect } = require("@playwright/test");

const microsites = [
  "/parkersburg/broad-cottage/tour.html",
  "/parkersburg/buck-cottage/tour.html",
  "/parkersburg/oak-cottage/tour.html",
  "/ravenswood/virginia-cottage/tour.html",
  "/ravenswood/henrietta-cottage/tour.html",
  "/marietta/frederick/tour.html",
];

for (const path of microsites) {
  test("walkthrough player on " + path + " is lazy, captioned and has a poster", async ({ page }) => {
    await page.goto(path);
    const videos = page.locator("video");
    const count = await videos.count();
    for (let i = 0; i < count; i += 1) {
      const video = videos.nth(i);
      await expect(video).toHaveAttribute("preload", "none");
      await expect(video).toHaveAttribute("poster", /\.(jpe?g|png|webp|avif)$/);
      await expect(video.locator("track[kind='captions']")).toHaveCount(1);
      await expect(video).not.toHaveAttribute("autoplay", /.*/);
    }
  });
}
