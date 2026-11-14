import type { HomeMicrosite } from "./types";
import { publishedLuxuryFurnishedRates } from "../site";
import { ravenswoodArea, ravenswoodDirectionsFrom, ravenswoodNearby } from "./towns";
import p297 from "../../../assets/images/cottages/ravenswood-01/photo-297.avif";
import p125 from "../../../assets/images/cottages/ravenswood-01/photo-125.avif";
import p374 from "../../../assets/images/cottages/ravenswood-01/photo-374.avif";
import p165 from "../../../assets/images/cottages/ravenswood-01/photo-165.avif";
import p108 from "../../../assets/images/cottages/ravenswood-01/photo-108.avif";
import p03 from "../../../assets/images/cottages/ravenswood-01/photo-03.avif";

// Photo curation (visually reviewed 2026-11-13, assets/images/cottages/ravenswood-01):
// used 297, 125, 374, 165, 108, 03. Excluded: photo-01 (front porch roof in
// visible disrepair), photo-263 (dim bathroom ceiling only), photo-292
// (cluttered cooktop corner), unique/…-img-270 (staircase with power tools on
// the floor). Walnut's street address is not approved, so the location is
// town-level only (Ravenswood centre, no pin, no house number).
const ph = (src: HomeMicrosite["hero"]["src"], alt: string, caption: string, focal?: string) => ({ src, alt, caption, ...(focal ? { focal } : {}) });

const photos = {
  bedroom: ph(
    p297,
    "Walnut Cottage bedroom with a dark cherry dresser and mirror reflecting a four-poster bed, tall windows with orange damask curtains over white sheers, and wood floors",
    "A cherry dresser between tall curtained windows.",
    "62% 50%",
  ),
  dresser: ph(
    p125,
    "Bedroom with a carved pine dresser and framed mirror, a turned four-poster bedpost, a wall of gold-and-green damask wallpaper, and a doorway through to another room with a made bed in red bedding",
    "A carved dresser, a four-poster bed, and a second furnished room through the doorway.",
  ),
  fireplace: ph(
    p374,
    "Oak fireplace mantel with an overmantel mirror and side shelves, a glazed brick-tile surround and hearth, a gas heater in the firebox, and a paneled oak door beside it",
    "An original oak mantel with a tiled surround and hearth.",
    "50% 60%",
  ),
  reading: ph(
    p165,
    "Sitting corner with a green recliner and striped cushion, tall windows with cream pleated curtains, oak trim, and wood floors",
    "A recliner by the tall front windows.",
    "60% 55%",
  ),
  bath: ph(
    p108,
    "Bathroom with a carved wood-framed mirror cabinet and light, marble-look wall panels, a glass shelf, and a window onto greenery; the mirror reflects a shower with sliding glass doors",
    "Mirror cabinet and window, with the glass-door shower reflected.",
  ),
  yard: ph(
    p03,
    "Side yard with a dogwood tree in autumn colour, a lawn, a chain-link fence, a metal shed and tall evergreens beyond, beside the white siding of the house",
    "The side yard, with a dogwood tree and a fenced lawn.",
    "30% 55%",
  ),
};

export const walnutHome: HomeMicrosite = {
  id: "walnut",
  slug: "walnut",
  legacySlugs: ["walnut-cottage"],
  name: "Walnut Cottage",
  town: { name: "Ravenswood", state: "WV", slug: "ravenswood" },
  tagline: "A furnished one-bedroom home in Ravenswood with an original oak mantel, four-poster furniture, and tall curtained windows.",
  summary:
    "Walnut Cottage is a furnished one-bedroom home in Ravenswood, a quiet Ohio River town in Jackson County. The photos show classic details: an oak fireplace mantel with a tiled hearth, a carved dresser and four-poster bed, tall windows with full-length curtains, wood floors, a bathroom with a glass-door shower, and a side yard with a dogwood tree. It is set up for stays of a month or longer.",
  address: ravenswoodArea,
  bedrooms: 1,
  priceGuide: publishedLuxuryFurnishedRates["1 Bedroom"],
  hero: photos.bedroom,
  highlights: [
    { title: "Original oak mantel", body: "An oak fireplace mantel with an overmantel mirror, side shelves, and a glazed tile surround and hearth.", photo: photos.fireplace },
    { title: "Classic bedroom furniture", body: "A four-poster bed and carved wood dressers with mirrors, set against wallpaper and wood floors.", photo: photos.dresser },
    { title: "A yard with a dogwood", body: "A side lawn shaded by a dogwood tree, with a fenced area and tall evergreens along the back.", photo: photos.yard },
  ],
  facts: [
    { label: "Town", value: "Ravenswood, WV. The street address is shared once you inquire.", status: "listed" },
    { label: "Bedrooms", value: "1", status: "listed" },
    { label: "Sleeping layout", value: "Photos show more than one furnished bed; which rooms are bedrooms is to be confirmed", status: "confirm" },
    { label: "Bathrooms", value: "A bathroom with a glass-door shower is photographed; total count to be confirmed", status: "confirm" },
    { label: "Furnishing", value: "Furnished one-bedroom layout", status: "listed" },
    { label: "Internet", value: "Fiber-optic internet", status: "listed" },
    { label: "Setting", value: "Quiet, peaceful setting", status: "listed" },
    { label: "Floors", value: "Wood floors throughout the photographed rooms", status: "photographed" },
    { label: "Fireplace", value: "A gas heater sits in the firebox; whether it is in service is to be confirmed", status: "confirm" },
    { label: "Laundry", value: "Laundry access is listed; whether it is in the home is to be confirmed", status: "confirm" },
    { label: "Parking", value: "Parking arrangement", status: "confirm" },
    { label: "Utilities", value: "What is included in the monthly rate", status: "confirm" },
    { label: "Sleeps", value: "Number of guests", status: "confirm" },
    { label: "Pets", value: "Pet policy", status: "confirm" },
  ],
  rooms: [
    {
      slug: "bedroom",
      name: "Bedroom",
      summary: "A cherry dresser between tall windows with orange damask curtains, and a four-poster bed.",
      photos: [photos.bedroom, photos.dresser],
      notes: [
        { text: "Dark cherry dresser with a mirror and a tall standing mirror, between two curtained windows.", status: "photographed" },
        { text: "Four-poster bed, carved pine dresser, and a wall of gold-and-green damask wallpaper.", status: "photographed" },
        { text: "A doorway opens to another room with a made bed in red bedding, though the home is listed as one bedroom.", status: "photographed" },
        { text: "Which rooms are bedrooms, and the bed sizes.", status: "confirm" },
      ],
    },
    {
      slug: "living",
      name: "Sitting room",
      summary: "An oak fireplace mantel with a tiled hearth, and a recliner by the tall windows.",
      photos: [photos.fireplace, photos.reading],
      notes: [
        { text: "Oak mantel with an overmantel mirror, side shelves, and a glazed tile surround and hearth.", status: "photographed" },
        { text: "Green recliner with a footrest beside tall windows with pleated curtains.", status: "photographed" },
        { text: "Classic living details are part of the listing.", status: "listed" },
        { text: "Sofa, TV, and whether the gas heater in the firebox is in service.", status: "confirm" },
      ],
    },
    {
      slug: "kitchen",
      name: "Kitchen",
      summary: "Listed as a full kitchen. A current kitchen photo is still to come.",
      photos: [],
      notes: [
        { text: "Full kitchen.", status: "listed" },
        { text: "Appliances, cookware, and dishes supplied.", status: "confirm" },
      ],
    },
    {
      slug: "bathroom",
      name: "Bathroom",
      summary: "A wood-framed mirror cabinet, a window onto greenery, and a shower with sliding glass doors.",
      photos: [photos.bath],
      notes: [
        { text: "Mirror cabinet with a built-in light, a glass shelf, and marble-look wall panels.", status: "photographed" },
        { text: "Shower stall with sliding glass doors, seen in the mirror.", status: "photographed" },
        { text: "Whether there is more than one bathroom.", status: "confirm" },
      ],
    },
    {
      slug: "yard",
      name: "Yard",
      summary: "A side lawn with a dogwood tree, a chain-link fence, and a shed.",
      photos: [photos.yard],
      notes: [
        { text: "Side lawn with a dogwood tree, a fenced area, and a metal shed.", status: "photographed" },
        { text: "Whether guests can use the yard and the shed.", status: "confirm" },
        { text: "No clean front-of-house photo is published yet.", status: "confirm" },
      ],
    },
  ],
  amenities: [
    {
      group: "Kitchen",
      items: [
        { name: "Full kitchen", status: "listed" },
        { name: "Cookware and dishes", status: "confirm" },
      ],
    },
    {
      group: "Sleeping",
      items: [
        { name: "Furnished one-bedroom layout", status: "listed" },
        { name: "Four-poster bed and wood dressers with mirrors", status: "photographed" },
        { name: "Towels and linens provided", status: "confirm" },
      ],
    },
    {
      group: "Living",
      items: [
        { name: "Classic living details", status: "listed" },
        { name: "Oak fireplace mantel with tiled hearth", status: "photographed" },
        { name: "Recliner by the window", status: "photographed" },
        { name: "Storage", status: "listed" },
      ],
    },
    {
      group: "Bathroom",
      items: [
        { name: "Shower with sliding glass doors", status: "photographed" },
        { name: "Mirror cabinet with light", status: "photographed" },
      ],
    },
    {
      group: "Laundry & utilities",
      items: [
        { name: "Laundry access", status: "listed" },
        { name: "Utilities included", status: "confirm" },
      ],
    },
    {
      group: "Outdoors",
      items: [
        { name: "Side yard with a dogwood tree", status: "photographed" },
        { name: "Parking", status: "confirm" },
      ],
    },
    {
      group: "Connectivity",
      items: [{ name: "Fiber-optic internet", status: "listed" }],
    },
    {
      group: "Support",
      items: [
        { name: "Guest support", status: "listed" },
        { name: "Quiet setting", status: "listed" },
      ],
    },
  ],
  plan: {
    floors: [
      {
        name: "Illustrative layout",
        rooms: [
          { id: "living", label: "Sitting room", kind: "living", x: 0, y: 0, w: 16, h: 14 },
          { id: "kitchen", label: "Kitchen", kind: "kitchen", x: 16, y: 0, w: 12, h: 10 },
          { id: "bath", label: "Bathroom", kind: "bath", x: 16, y: 10, w: 12, h: 6 },
          { id: "bed", label: "Bedroom", kind: "bedroom", x: 0, y: 14, w: 16, h: 14 },
          { id: "room2", label: "Second room (to confirm)", kind: "other", x: 16, y: 16, w: 12, h: 12 },
        ],
      },
    ],
    note: "Illustrative concept only, not a measured plan. It uses the rooms shown in the photos plus the listed kitchen; sizes, arrangement, and the number of floors are guesses until confirmed. Only the doorway from the bedroom to another furnished room is taken from a photo.",
  },
  concepts: [],
  nearby: ravenswoodNearby,
  directionsFrom: ravenswoodDirectionsFrom,
};
