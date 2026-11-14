import type { HomeMicrosite } from "./types";
import { parkersburgArea, parkersburgDirectionsFrom, parkersburgNearby } from "./towns";
import p145 from "../../../assets/images/cottages/parkersburg-03/photo-145.avif";
import p07 from "../../../assets/images/cottages/parkersburg-03/photo-07.avif";

/*
 * Photo curation (2026-11-13, parkersburg-03): the portfolio has four curated
 * frames for this home and only the two exteriors are published. photo-468
 * (bathroom light fixture: empty bulb socket, worn trim) and photo-448
 * (kitchen backsplash close-up with a tarnished outlet plate and stained
 * grout) are maintenance close-ups, which the curation rules exclude. The
 * other files under parkersburg-03/unique are hallway, outlet and
 * street-corner details rated "skip" for guest use. The interior rooms are
 * listed with "confirm on inquiry" notes and no picture, and the gap is on the
 * owner decision list for Wardah.
 */
const ph = (src: HomeMicrosite["hero"]["src"], alt: string, caption: string, focal?: string) => ({ src, alt, caption, ...(focal ? { focal } : {}) });

const photos = {
  hero: ph(p145, "Two-storey house with pale yellow siding, a steep gabled roof, tall double-hung windows, and a covered porch with a white railing, seen across a lawn under a blue sky", "Yellow Cottage, with its pale yellow siding and covered porch.", "center 45%"),
  street: ph(p07, "Pale yellow two-storey house with two covered porches set up a sloped lawn from a quiet residential street, with a large shade tree in front", "The house sits up a sloped lawn on a quiet, tree-lined street.", "70% 40%"),
};

export const yellowHome: HomeMicrosite = {
  id: "yellow",
  slug: "yellow",
  legacySlugs: ["yellow-cottage"],
  name: "Yellow Cottage",
  town: { name: "Parkersburg", state: "WV", slug: "parkersburg" },
  tagline: "A two-bedroom furnished home in a pale yellow house with a covered porch, on a quiet Parkersburg street.",
  summary:
    "Yellow Cottage is a furnished two-bedroom home in Parkersburg. The published photos show the outside: a pale yellow house with a steep gabled roof and a covered porch, set up a sloped lawn on a quiet residential street. Interior photos are not published yet, so ask us and we will share what we have. Every detail that is not yet confirmed is marked on this page. It is set up for stays of a month or longer.",
  address: parkersburgArea,
  bedrooms: 2,
  priceGuide: "$2,295/month",
  hero: photos.hero,
  highlights: [
    { title: "A covered porch", body: "A roofed porch with a white railing sits at the front of the house, a spot for a chair outside.", photo: photos.hero },
    { title: "A quiet residential street", body: "The house sits up a grassy slope from a tree-lined Parkersburg street, with neighbouring homes nearby.", photo: photos.street },
    { title: "Two bedrooms and a full kitchen", body: "Listed as a furnished two-bedroom home with a full kitchen. Ask us for interior photos before you decide." },
  ],
  facts: [
    { label: "Location", value: "Parkersburg, WV. The street address is shared once you inquire.", status: "listed" },
    { label: "Bedrooms", value: "2", status: "listed" },
    { label: "Bathrooms", value: "One bathroom in the property record; not yet photographed", status: "confirm" },
    { label: "Furnishing", value: "Furnished rooms", status: "listed" },
    { label: "Internet", value: "Fiber-optic internet", status: "listed" },
    { label: "Setting", value: "Quiet setting", status: "listed" },
    { label: "Floors", value: "The house is two storeys with two porches; which floor and entrance the cottage uses is to be confirmed", status: "confirm" },
    { label: "Entrance", value: "Covered porch with a white railing", status: "photographed" },
    { label: "Laundry", value: "Washer and dryer", status: "confirm" },
    { label: "Parking", value: "Off-street parking", status: "confirm" },
    { label: "Utilities", value: "What is included in the monthly rate", status: "confirm" },
    { label: "Sleeps", value: "Number of guests", status: "confirm" },
    { label: "Pets", value: "Pet policy", status: "confirm" },
  ],
  rooms: [
    {
      slug: "exterior",
      name: "Exterior & porch",
      summary: "A pale yellow two-storey house with a gabled roof and covered porches, up a sloped lawn from the street.",
      photos: [photos.hero, photos.street],
      notes: [
        { text: "Pale yellow siding, white trim, and tall double-hung windows.", status: "photographed" },
        { text: "Covered porch with a white railing; a second covered porch is on the other side of the house.", status: "photographed" },
        { text: "Lawn slopes down to the sidewalk, with a large shade tree in front.", status: "photographed" },
        { text: "Porch is listed as a feature of the home.", status: "listed" },
        { text: "Which porch and door belong to the cottage, the step count, and any step-free entrance.", status: "confirm" },
      ],
    },
    {
      slug: "kitchen",
      name: "Kitchen",
      summary: "Listed as a full kitchen. Not yet photographed for the site.",
      photos: [],
      notes: [
        { text: "Full kitchen.", status: "listed" },
        { text: "Range, refrigerator, microwave, dishwasher, cookware, and dishes.", status: "confirm" },
      ],
    },
    {
      slug: "living",
      name: "Living room",
      summary: "Not yet photographed. Ask us for current photos of the living space.",
      photos: [],
      notes: [{ text: "Living room furniture and layout.", status: "confirm" }],
    },
    {
      slug: "bedrooms",
      name: "Bedrooms",
      summary: "Two furnished bedrooms are listed. They are not yet photographed.",
      photos: [],
      notes: [
        { text: "Two private bedrooms.", status: "listed" },
        { text: "Bed sizes and furniture in each bedroom.", status: "confirm" },
      ],
    },
    {
      slug: "bathroom",
      name: "Bathroom",
      summary: "Not yet photographed. The property record lists one bathroom.",
      photos: [],
      notes: [{ text: "Number of bathrooms, and whether there is a tub or a shower.", status: "confirm" }],
    },
  ],
  amenities: [
    {
      group: "Kitchen",
      items: [
        { name: "Full kitchen", status: "listed" },
        { name: "Range and refrigerator", status: "confirm" },
        { name: "Cookware and dishes", status: "confirm" },
      ],
    },
    {
      group: "Sleeping",
      items: [
        { name: "Private bedrooms", status: "listed" },
        { name: "Towels and linens provided", status: "confirm" },
      ],
    },
    {
      group: "Living",
      items: [
        { name: "Furnished rooms", status: "listed" },
        { name: "Living room or sitting area", status: "confirm" },
      ],
    },
    {
      group: "Laundry & utilities",
      items: [
        { name: "Laundry access", status: "listed" },
        { name: "Washer and dryer in the home", status: "confirm" },
        { name: "Utilities included", status: "confirm" },
      ],
    },
    {
      group: "Outdoors",
      items: [
        { name: "Covered porch", status: "listed" },
        { name: "Lawn and shade tree", status: "photographed" },
        { name: "Off-street parking", status: "confirm" },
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
          { id: "porch", label: "Covered porch", kind: "porch", x: 0, y: 0, w: 20, h: 6 },
          { id: "living", label: "Living room", kind: "living", x: 0, y: 6, w: 12, h: 12 },
          { id: "kitchen", label: "Kitchen", kind: "kitchen", x: 12, y: 6, w: 10, h: 12 },
          { id: "bath", label: "Bathroom", kind: "bath", x: 22, y: 6, w: 6, h: 8 },
          { id: "bed1", label: "Bedroom one", kind: "bedroom", x: 0, y: 18, w: 11, h: 11 },
          { id: "hall", label: "Hall", kind: "hall", x: 11, y: 18, w: 4, h: 11 },
          { id: "bed2", label: "Bedroom two", kind: "bedroom", x: 15, y: 18, w: 11, h: 11 },
        ],
      },
    ],
    note: "Illustrative concept only, not a measured plan. Only the outside and porch are photographed. The kitchen, bedrooms, bathroom and living room come from the listing, and their arrangement, sizes and floor are guesses until confirmed. The house is two storeys with two porches, so the cottage may occupy one part of it.",
  },
  concepts: [],
  nearby: parkersburgNearby,
  directionsFrom: parkersburgDirectionsFrom,
};
