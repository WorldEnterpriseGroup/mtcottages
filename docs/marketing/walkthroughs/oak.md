# Walkthrough brief: Oak Cottage

Issue: WorldEnterpriseGroup/mtcottages#80. Real footage only, filmed on site by Wardah or a photographer on site. No AI, stock or borrowed clips.

## Brief

- Length: 60 to 90 seconds (this plan runs 70 seconds).
- Narration: none. Captions (WebVTT) and the text description are required.
- Poster frame: the main room in daylight, taken from the opening shot.
- Capture: landscape, steady (tripod or gimbal), at least 1080p, no drone.
- Encode: H.264 MP4 at about 720p with a small file size.
- Frames to skip: any house number, street sign, mailbox or address, neighbours and their property, maintenance or construction, personal items, and anything not in the published photo set.
- Every claim spoken or captioned must match a listed or photographed fact on the tour page. Unconfirmed facts say confirm on inquiry.

## Shot list

| Order | Scene | Shot | Seconds |
|---|---|---|---|
| 1 | Opening | Wide steady shot from the front path or porch, no house number, sign or mailbox in frame | 8 |
| 2 | Porch & entrance | Slow pan of the porch & entrance: the main view, then the detail a guest asks about | 8 |
| 3 | Dining room | Slow pan of the dining room: the main view, then the detail a guest asks about | 8 |
| 4 | Kitchen | Slow pan of the kitchen: the main view, then the detail a guest asks about | 8 |
| 5 | Bedroom one | Slow pan of the bedroom one: the main view, then the detail a guest asks about | 8 |
| 6 | Bedroom two | Slow pan of the bedroom two: the main view, then the detail a guest asks about | 8 |
| 7 | Bedroom three | Slow pan of the bedroom three: the main view, then the detail a guest asks about | 8 |
| 8 | Bathroom | Slow pan of the bathroom: the main view, then the detail a guest asks about | 8 |
| 9 | Closing | Pan back through the main room; end on the poster frame | 6 |
| | | Total | 70 |

## Done when

- [ ] Footage is filmed on site and matches the shot list.
- [ ] `public/video/oak/` holds `walkthrough.mp4`, `poster.jpg` and `captions.vtt`.
- [ ] `src/data/homes/oak.ts` sets `walkthrough`; the unit tests and the walkthrough e2e pass in CI.
