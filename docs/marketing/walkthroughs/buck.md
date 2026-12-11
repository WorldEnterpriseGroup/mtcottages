# Walkthrough brief: Buck Cottage

Issue: WorldEnterpriseGroup/mtcottages#80. Real footage only, filmed on site by Wardah or a photographer on site. No AI, stock or borrowed clips.

## Brief

- Length: 60 to 90 seconds (this plan runs 68 seconds).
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
| 2 | Exterior | Slow pan of the exterior: the main view, then the detail a guest asks about | 6 |
| 3 | Living room | Slow pan of the living room: the main view, then the detail a guest asks about | 6 |
| 4 | Bedroom | Slow pan of the bedroom: the main view, then the detail a guest asks about | 6 |
| 5 | Desk room | Slow pan of the desk room: the main view, then the detail a guest asks about | 6 |
| 6 | Kitchen | Slow pan of the kitchen: the main view, then the detail a guest asks about | 6 |
| 7 | Workspace | Slow pan of the workspace: the main view, then the detail a guest asks about | 6 |
| 8 | Laundry | Slow pan of the laundry: the main view, then the detail a guest asks about | 6 |
| 9 | Bathroom | Slow pan of the bathroom: the main view, then the detail a guest asks about | 6 |
| 10 | Covered porch | Slow pan of the covered porch: the main view, then the detail a guest asks about | 6 |
| 11 | Closing | Pan back through the main room; end on the poster frame | 6 |
| | | Total | 68 |

## Done when

- [ ] Footage is filmed on site and matches the shot list.
- [ ] `public/video/buck/` holds `walkthrough.mp4`, `poster.jpg` and `captions.vtt`.
- [ ] `src/data/homes/buck.ts` sets `walkthrough`; the unit tests and the walkthrough e2e pass in CI.
