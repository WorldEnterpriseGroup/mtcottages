import type { HomeMicrosite, HomePhoto } from "./types";
import { publishedLuxuryFurnishedRates } from "../site";
import { ravenswoodArea, ravenswoodDirectionsFrom, ravenswoodNearby } from "./towns";
import p27 from "../../../assets/images/cottages/ravenswood-02/photo-27.avif";
import p53 from "../../../assets/images/cottages/ravenswood-02/photo-53.avif";
import p55 from "../../../assets/images/cottages/ravenswood-02/photo-55.avif";
import p116 from "../../../assets/images/cottages/ravenswood-02/photo-116.avif";
import p117 from "../../../assets/images/cottages/ravenswood-02/photo-117.avif";

/*
 * Photo curation (visually reviewed 2026-11-13, ravenswood-02):
 * used     photo-117 fireplace + built-ins (hero), photo-55 dining room,
 *          photo-27 staircase, photo-116 windowed room, photo-53 powder room.
 * left out photo-54 kitchen (cleaning supplies, extinguisher and an open
 *          switch box on the counter: a maintenance frame) and photo-77
 *          sunroom (empty, patched outlet, vacuum in frame). Both are on the
 *          owner decision list for Wardah to reshoot or substitute.
 * The street address is not owner-approved, so this home is town-level only.
 */
const photos = {
  fireplace: {
    src: p117,
    alt: "Corner of a room with deep red walls, a white-painted brick fireplace with an open hearth, built-in white shelves beside it and a wood floor",
    caption: "A painted-brick fireplace with built-in shelves beside it.",
    focal: "center 45%",
  },
  dining: {
    src: p55,
    alt: "Dining room with pastoral-pattern wallpaper, a pine-topped farmhouse table with four spindle-back chairs, a tall double window and a hardwood floor in afternoon sun",
    caption: "The dining room, with a farmhouse table and a tall double window.",
  },
  stairs: {
    src: p27,
    alt: "Curved staircase with a dark-wood newel post, turned balusters and handrail, green stone-look treads and white risers against yellow walls",
    caption: "A curved staircase with a turned newel post rises from the yellow hall.",
  },
  windowRoom: {
    src: p116,
    alt: "Room with yellow patterned wallpaper and a chair rail, two tall double-hung windows looking onto shrubs, a carved wood chest of drawers and a wood floor",
    caption: "A sunny room with tall windows and a carved chest of drawers.",
  },
  powderRoom: {
    src: p53,
    alt: "Small powder room seen through an open paneled door, with a white vanity sink, an octagonal mirror, a three-light fixture and a white tile floor",
    caption: "A powder room with a vanity sink and an octagonal mirror.",
  },
} satisfies Record<string, HomePhoto>;

export const virginiaHome: HomeMicrosite = {
  id: "virginia",
  slug: "virginia",
  legacySlugs: ["virginia-cottage"],
  name: "Virginia Cottage",
  town: { name: "Ravenswood", state: "WV", slug: "ravenswood" },
  tagline: "A two-bedroom furnished home with a painted-brick fireplace and a curved staircase in a quiet river town.",
  summary:
    "Virginia Cottage is a furnished two-bedroom home in Ravenswood. The photos show a red-walled room with a painted-brick fireplace and built-in shelves, a curved staircase with a turned newel post, a dining room with a farmhouse table and a tall double window, a sunny room with tall windows, and a powder room. Details that are not yet confirmed are marked on this page.",
  address: ravenswoodArea,
  bedrooms: 2,
  priceGuide: publishedLuxuryFurnishedRates["2 Bedrooms"],
  hero: photos.fireplace,
  highlights: [
    {
      title: "Character you can see",
      body: "A painted-brick fireplace with built-in shelves, and a curved staircase with a turned newel post and handrail.",
      photo: photos.stairs,
    },
    {
      title: "A dining room with good light",
      body: "A farmhouse table with four chairs beside a tall double window, on a hardwood floor.",
      photo: photos.dining,
    },
    {
      title: "Bright rooms",
      body: "Tall double-hung windows let in plenty of daylight.",
      photo: photos.windowRoom,
    },
  ],
  facts: [
    { label: "Location", value: "Ravenswood, WV. The street address is shared once you inquire", status: "listed" },
    { label: "Bedrooms", value: "2", status: "listed" },
    { label: "Furnishing", value: "Furnished", status: "listed" },
    { label: "Bathrooms", value: "A powder room is photographed; the full bathroom and the official count are to be confirmed", status: "confirm" },
    { label: "Levels", value: "A staircase is photographed, so the home has more than one level; layout to be confirmed", status: "photographed" },
    { label: "Fireplace", value: "A painted-brick fireplace is photographed; whether it can be used is to be confirmed", status: "confirm" },
    { label: "Internet", value: "Fiber-optic internet is the Mt Cottages standard; confirm for this home", status: "confirm" },
    { label: "Laundry", value: "Laundry access is listed; washer and dryer in the home to be confirmed", status: "confirm" },
    { label: "Parking", value: "Off-street parking", status: "confirm" },
    { label: "Utilities", value: "Which utilities are included", status: "confirm" },
    { label: "Pets", value: "Pet policy", status: "confirm" },
    { label: "Sleeping capacity", value: "Number of guests the home sleeps", status: "confirm" },
    { label: "Square footage", value: "Size of the home", status: "confirm" },
  ],
  rooms: [
    {
      slug: "fireplace-room",
      name: "Fireplace room",
      summary: "A deep red room with a white painted-brick fireplace and built-in shelves.",
      photos: [photos.fireplace],
      notes: [
        { text: "Painted-brick fireplace with a wide mantel.", status: "photographed" },
        { text: "Built-in white shelving beside the fireplace.", status: "photographed" },
        { text: "Wood floor.", status: "photographed" },
        { text: "Whether the fireplace can be used.", status: "confirm" },
        { text: "Seating and furniture in this room.", status: "confirm" },
      ],
    },
    {
      slug: "dining",
      name: "Dining room",
      summary: "A farmhouse table with four chairs beside a tall double window.",
      photos: [photos.dining],
      notes: [
        { text: "Pine-topped farmhouse table with four spindle-back chairs.", status: "photographed" },
        { text: "Tall double window and pastoral-pattern wallpaper.", status: "photographed" },
        { text: "Hardwood floor.", status: "photographed" },
      ],
    },
    {
      slug: "stairs",
      name: "Staircase and hall",
      summary: "A curved staircase with a turned newel post rises from a yellow hall.",
      photos: [photos.stairs],
      notes: [
        { text: "Dark-wood newel post, turned balusters and handrail.", status: "photographed" },
        { text: "Which rooms are upstairs.", status: "confirm" },
      ],
    },
    {
      slug: "window-room",
      name: "Sunny room",
      summary: "A room with tall windows, a chair rail and a carved chest of drawers.",
      photos: [photos.windowRoom],
      notes: [
        { text: "Two tall double-hung windows.", status: "photographed" },
        { text: "Carved wood chest of drawers.", status: "photographed" },
        { text: "Whether this room is a bedroom.", status: "confirm" },
        { text: "Bed sizes; the bedrooms have not been photographed with beds yet.", status: "confirm" },
      ],
    },
    {
      slug: "bathrooms",
      name: "Bathrooms",
      summary: "A powder room is photographed. The full bathroom has not been photographed yet.",
      photos: [photos.powderRoom],
      notes: [
        { text: "Powder room with a vanity sink, octagonal mirror and tile floor.", status: "photographed" },
        { text: "Full bathroom with a tub or shower.", status: "confirm" },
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
        { name: "Two private bedrooms", status: "listed" },
        { name: "Bed sizes", status: "confirm" },
      ],
    },
    {
      group: "Living & dining",
      items: [
        { name: "Painted-brick fireplace with built-in shelves", status: "photographed" },
        { name: "Dining table with four chairs", status: "photographed" },
        { name: "Hardwood floors", status: "photographed" },
        { name: "Curved staircase", status: "photographed" },
        { name: "Heating and air conditioning", status: "confirm" },
      ],
    },
    {
      group: "Bathrooms",
      items: [
        { name: "Powder room", status: "photographed" },
        { name: "Full bathroom", status: "confirm" },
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
      items: [{ name: "Off-street parking", status: "confirm" }],
    },
    {
      group: "Connectivity",
      items: [
        { name: "Fiber-optic internet", status: "confirm" },
        { name: "Quiet setting", status: "listed" },
      ],
    },
    {
      group: "Support",
      items: [{ name: "Guest support", status: "listed" }],
    },
  ],
  plan: {
    note: "Illustrative concept only, not a measured plan. A staircase is photographed, so the home has more than one level. Which level each room is on, and the size of each room, are assumptions to be confirmed.",
    floors: [
      {
        name: "Main level (concept)",
        rooms: [
          { id: "fireplace", label: "Fireplace room", kind: "living", x: 0, y: 0, w: 16, h: 14 },
          { id: "hall", label: "Hall", kind: "hall", x: 16, y: 0, w: 6, h: 14 },
          { id: "stairs-main", label: "Stairs", kind: "stairs", x: 22, y: 0, w: 4, h: 14 },
          { id: "dining", label: "Dining room", kind: "dining", x: 0, y: 14, w: 14, h: 12 },
          { id: "powder", label: "Powder room", kind: "bath", x: 14, y: 14, w: 5, h: 6 },
          { id: "kitchen", label: "Kitchen", kind: "kitchen", x: 19, y: 14, w: 13, h: 12 },
        ],
      },
      {
        name: "Upper level (concept)",
        rooms: [
          { id: "bed1", label: "Bedroom", kind: "bedroom", x: 0, y: 0, w: 14, h: 13 },
          { id: "hall-up", label: "Hall", kind: "hall", x: 14, y: 0, w: 8, h: 14 },
          { id: "stairs-up", label: "Stairs", kind: "stairs", x: 22, y: 0, w: 4, h: 14 },
          { id: "bed2", label: "Bedroom 2", kind: "bedroom", x: 0, y: 13, w: 14, h: 13 },
          { id: "bath", label: "Bath", kind: "bath", x: 14, y: 14, w: 8, h: 8 },
        ],
      },
    ],
  },
  concepts: [],
  nearby: ravenswoodNearby,
  directionsFrom: ravenswoodDirectionsFrom,
};
