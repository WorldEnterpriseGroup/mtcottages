// The open questions for WorldEnterpriseGroup/mtcottages#10 (note 364397), shared by the PNG
// set (e2e/wardah-review-set.cjs) and the tap-to-answer page (e2e/review/build-review-page.cjs)
// so the two can never drift apart.
//
// photos:  context images. { file, caption } is a curated photo under assets/images/cottages;
//          { caption } alone is a grey text box, used for every frame that shows a house number,
//          maintenance, tools or construction. Those frames are never rendered.
// options: the lettered answers printed on the PNG cards.
// fields:  the answer inputs on review.html. type "radio" or "checkbox"; an option with `photo`
//          or `box` renders as a tappable picture tile, otherwise as a text chip. `value` is what
//          the copied answer line says, so keep it short and self-explanatory.

const photo = (file, caption) => ({ file, caption });
const box = (caption) => ({ caption });
const NOT_SURE = { value: "Not sure", label: "Not sure" };
const choices = (...labels) => labels.map((label) => (typeof label === "string" ? { value: label, label } : label));
const radio = (name, label, options) => ({ name, label, type: "radio", options });
const yesNo = (name, label) => radio(name, label, choices("Yes", "No", NOT_SURE));

const nearby = [
  ["frederick-nearby-shopping.png", "nearby-shopping"], ["frederick-nearby-kroger.png", "nearby-kroger"],
  ["frederick-nearby-mall.png", "nearby-mall"], ["frederick-nearby-selby.png", "nearby-selby"],
  ["frederick-nearby-hospital-2.png", "nearby-hospital-2"], ["frederick-nearby-food.webp", "nearby-food"],
  ["frederick-nearby-food-2.jpeg", "nearby-food-2"], ["frederick-nearby-food-3.jpg", "nearby-food-3"],
  ["frederick-nearby-food-4.jpg", "nearby-food-4"], ["frederick-nearby-trail.jpeg", "nearby-trail"],
  ["frederick-nearby-trail-2.jpeg", "nearby-trail-2"], ["frederick-buckeye-park-1.png", "buckeye-park-1"],
  ["frederick-buckeye-park-2.png", "buckeye-park-2"], ["frederick-buckeye-park-3.png", "buckeye-park-3"],
];

const questions = [
  { id: "B1", slug: "buck-hero", home: "Buck Cottage", question: "Which photo should open Buck's page?",
    photos: [photo("parkersburg-02/photo-49.jpg", "A · photo-49, living room (today)"),
      box("B · photo-24, front of the house. Not shown: the house number is on the siding. Only with a crop or blur."),
      box("C · Reshoot the front, with no house number in frame")],
    options: ["A · keep the living room", "B · use the front photo, cropped or blurred", "C · reshoot the front"],
    fields: [radio("pick", "Opening photo", [
      { value: "photo-49", label: "photo-49 · living room (today)", photo: "parkersburg-02/photo-49.jpg" },
      { value: "photo-24 cropped", label: "photo-24 · front, cropped or blurred", box: "Not shown here: the house number is on the siding." },
      { value: "Reshoot the front", label: "Reshoot the front", box: "New front photo, with no house number in frame" },
    ])] },
  { id: "B2", slug: "buck-porch", home: "Buck Cottage", question: "Should we add this covered porch photo to Buck's tour?",
    photos: [photo("parkersburg-02/photo-45.jpg", "photo-45, from the front door onto the porch")],
    options: ["A · add it", "B · leave it out"],
    fields: [radio("pick", "Porch photo", choices({ value: "Add photo-45", label: "Add it" }, { value: "Leave out", label: "Leave it out" }))] },
  { id: "B3", slug: "buck-desk-room", home: "Buck Cottage", question: "Is the desk room part of the stay, and what is it?",
    photos: [photo("parkersburg-02/photo-38.jpg", "photo-38, the desk room")],
    options: ["A · yes, a second bedroom", "B · yes, a study with a daybed", "C · no, not part of the stay"],
    fields: [radio("room", "The desk room", choices("Second bedroom", "Study with a daybed", "Not part of the stay", NOT_SURE))] },
  { id: "B4", slug: "buck-bathrooms", home: "Buck Cottage", question: "How many bathrooms does Buck have?",
    photos: [photo("parkersburg-02/buck-bathroom.jpg", "buck-bathroom, tub and shower")],
    options: ["A · one (this one)", "B · two"],
    fields: [radio("baths", "Bathrooms", choices("One", "Two", NOT_SURE))] },
  { id: "B5", slug: "buck-kitchen", home: "Buck Cottage", question: "What can guests cook on in Buck's kitchen?",
    photos: [photo("parkersburg-02/buck-kitchen.jpg", "buck-kitchen")],
    options: ["A · a range with an oven (gas or electric?)", "B · a cooktop only", "C · a toaster oven and microwave only"],
    fields: [radio("cook", "Cooking", choices("Gas range with oven", "Electric range with oven", "Cooktop only", "Toaster oven and microwave", NOT_SURE))] },
  { id: "B6", slug: "buck-facts", home: "Buck Cottage", question: "What size is the bed, is there a living-room TV, is there a washer and dryer, and where do guests park?",
    photos: [photo("parkersburg-02/buck-bedroom.jpg", "buck-bedroom"), photo("parkersburg-02/photo-49.jpg", "photo-49, living room")],
    options: ["Bed size:", "TV in the living room: yes / no", "Washer and dryer in the home: yes / no", "Parking:"],
    fields: [radio("Bed", "Bed size", choices("King", "Queen", "Full", "Twin", NOT_SURE)), yesNo("TV", "TV in the living room"),
      yesNo("Washer-dryer", "Washer and dryer in the home"), radio("Parking", "Parking", choices("Driveway", "Street", "Garage", NOT_SURE))] },
  { id: "V2", slug: "virginia-bathrooms", home: "Virginia Cottage", question: "Does Virginia have two bathrooms: this powder room downstairs and a full bath with a tub upstairs?",
    photos: [photo("ravenswood-02/photo-53.jpg", "photo-53, ground-floor powder room"),
      box("Upstairs bath: no photo in the portfolio. The room sketches and breaker panel point to a second bath with a tub.")],
    options: ["A · yes, two", "B · a different count (please say)"],
    fields: [radio("baths", "Bathrooms", choices("Two, upstairs has a tub", "Two, upstairs has a shower only", "One", "Other (see note)", NOT_SURE))] },
  { id: "V3", slug: "virginia-kitchen", home: "Virginia Cottage", question: "Virginia has no kitchen photo we can use. Reshoot it, or keep the gap?",
    photos: [box("Not shown: every kitchen frame (photo-52, 54, 62, 107) has tools, fittings or cleaning supplies on the counters.")],
    options: ["A · reshoot the kitchen", "B · keep the gap for now"],
    fields: [radio("pick", "Kitchen", choices("Reshoot the kitchen", "Keep the gap for now"))] },
  { id: "V4", slug: "virginia-sunroom", home: "Virginia Cottage", question: "Virginia has no clean sunroom photo. Reshoot it, or leave the sunroom unmentioned?",
    photos: [box("Not shown: the sunroom frames (photo-09, 48, 77) have boxes, paint cans, a vacuum and a taped pane.")],
    options: ["A · reshoot the sunroom", "B · leave it unmentioned (today)"],
    fields: [radio("pick", "Sunroom", choices("Reshoot the sunroom", "Leave it unmentioned"))] },
  { id: "V5", slug: "virginia-bedrooms", home: "Virginia Cottage", question: "Are both bedrooms upstairs (the middle room and the back room), and is this yellow room one of them?",
    photos: [photo("ravenswood-02/photo-116.jpg", "photo-116, yellow room with a carved chest")],
    options: ["A · yes, both upstairs", "B · other (please say which)", "Is photo-116 a bedroom? yes / no"],
    fields: [radio("Bedrooms", "Where the bedrooms are", choices("Both upstairs", "One up, one down", "Other (see note)", NOT_SURE)),
      radio("photo-116", "Is photo-116 a bedroom?", choices("Yes", "No", NOT_SURE))] },
  { id: "V6", slug: "virginia-fireplace", home: "Virginia Cottage", question: "Can guests use Virginia's fireplace, or is it decorative?",
    photos: [photo("ravenswood-02/photo-117.jpg", "photo-117, fireplace room")],
    options: ["A · usable (wood or gas?)", "B · decorative only"],
    fields: [radio("fire", "Fireplace", choices("Usable, wood", "Usable, gas", "Decorative only", NOT_SURE))] },
  { id: "V7", slug: "virginia-hero", home: "Virginia Cottage", question: "Keep the fireplace room as Virginia's main photo, or reshoot the front of the house?",
    photos: [photo("ravenswood-02/photo-117.jpg", "A · photo-117, fireplace room (today)"),
      box("B · Reshoot the front, with no house number in frame. No clean exterior is in the portfolio.")],
    options: ["A · keep the fireplace room", "B · reshoot the exterior"],
    fields: [radio("pick", "Main photo", [
      { value: "photo-117", label: "photo-117 · fireplace room (today)", photo: "ravenswood-02/photo-117.jpg" },
      { value: "Reshoot the front", label: "Reshoot the front", box: "New front photo, with no house number in frame" },
    ])] },
  { id: "V8", slug: "virginia-reshoot", home: "Virginia Cottage", question: "If there is a reshoot, can it include the upstairs bath, both bedrooms, the kitchen and the front of the house?",
    photos: [box("No upstairs, kitchen or clean exterior photos exist yet.")],
    options: ["Upstairs bathroom", "Both bedrooms", "Kitchen", "Front of the house (no house number)"],
    fields: [{ name: "reshoot", label: "Include in the reshoot (pick any)", type: "checkbox",
      options: choices("Upstairs bathroom", "Both bedrooms", "Kitchen", "Front of the house", "No reshoot") }] },
  { id: "F1", slug: "frederick-ext-2", home: "Frederick Cottage", question: "Is the side photo frederick-ext-2 really Frederick? If so, may we use it cropped?",
    photos: [box("Not shown: the number painted on the porch column does not match Frederick's number.")],
    options: ["A · keep it out (today)", "B · it is Frederick: use it cropped, porch column out of frame"],
    fields: [radio("pick", "frederick-ext-2", choices("Keep it out", "It is Frederick: use it cropped", NOT_SURE))] },
  { id: "F2", slug: "frederick-nearby-photos", home: "Frederick Cottage", question: "Do we have the rights to any of these nearby-business photos? If so, which, and what credit?",
    grid: "three",
    photos: nearby.map(([file, caption]) => photo(`marietta-01/${file}`, caption)),
    options: ["A · no rights: keep them off (today)", "B · rights for some: list which, plus the source or credit"],
    fields: [radio("Rights", "Rights", choices("None: keep them off", "Some: ticked below, credit in the note", NOT_SURE)),
      { name: "Photos", label: "Photos we have the rights to (pick any)", type: "checkbox", grid: "three",
        options: nearby.map(([file, caption]) => ({ value: caption, label: caption, photo: `marietta-01/${file}` })) }] },
  { id: "F3", slug: "frederick-bath", home: "Frederick Cottage", question: "Does Frederick's bathroom have a tub with a shower, or a shower only?",
    photos: [photo("marietta-01/frederick-bath-1.jpg", "frederick-bath-1"), photo("marietta-01/frederick-bath-2.jpg", "frederick-bath-2")],
    options: ["A · shower only", "B · tub with a shower"],
    fields: [radio("bath", "Bathroom", choices("Shower only", "Tub with shower", NOT_SURE))] },
  { id: "Y1", slug: "yellow-interior", home: "Yellow Cottage", reviewOnly: true, question: "Yellow has no finished interior photos. Can you send some?",
    photos: [box("Not shown: the only interior frames (photo-448, photo-468) are maintenance close-ups.")],
    options: ["Kitchen", "Living room", "Bedrooms", "Bathroom"],
    fields: [radio("send", "Interior photos", choices("Yes, I will send them", "Not yet", "No"))] },
  { id: "Y2", slug: "yellow-bathrooms", home: "Yellow Cottage", reviewOnly: true, question: "How many bathrooms does Yellow have, and is it a tub or a shower?",
    photos: [box("No bathroom photo yet.")], options: ["Bathrooms:", "Tub with shower / shower only"],
    fields: [radio("Bathrooms", "Bathrooms", choices("1", "2", "3 or more", NOT_SURE)),
      radio("Type", "Tub or shower", choices("Tub with shower", "Shower only", "Both", NOT_SURE))] },
  { id: "Y3", slug: "yellow-steps", home: "Yellow Cottage", reviewOnly: true, question: "How many steps are there at Yellow's entrance?",
    photos: [box("No entrance photo yet.")], options: ["Steps at the entrance:"],
    fields: [radio("steps", "Steps at the entrance", choices("None (step-free)", "1 to 2", "3 to 5", "6 or more", NOT_SURE))] },
  { id: "Y4", slug: "yellow-beds", home: "Yellow Cottage", reviewOnly: true, question: "What size is each bed at Yellow, and which floor is each bedroom on?",
    photos: [box("No bedroom photo yet.")], options: ["Bedroom 1: bed size, floor", "Bedroom 2: bed size, floor"],
    fields: [radio("Bed 1", "Bedroom 1: bed", choices("King", "Queen", "Full", "Twin", NOT_SURE)),
      radio("Floor 1", "Bedroom 1: floor", choices("Ground", "Upstairs", NOT_SURE)),
      radio("Bed 2", "Bedroom 2: bed", choices("King", "Queen", "Full", "Twin", "No second bedroom", NOT_SURE)),
      radio("Floor 2", "Bedroom 2: floor", choices("Ground", "Upstairs", NOT_SURE))] },
  { id: "W1", slug: "walnut-second-bed", home: "Walnut Cottage", reviewOnly: true, question: "Walnut is listed as one bedroom, but a second made bed shows through this doorway. Is that room a bedroom?",
    photos: [photo("ravenswood-01/photo-125.jpg", "photo-125, second bed through the doorway")],
    options: ["A · yes, a second bedroom", "B · no (what is it?)"],
    fields: [radio("room", "That room", choices("Yes, a second bedroom", "No (see note)", NOT_SURE))] },
  { id: "W2", slug: "walnut-fireplace", home: "Walnut Cottage", reviewOnly: true, question: "Can guests use Walnut's fireplace, or is it decorative?",
    photos: [photo("ravenswood-01/photo-374.jpg", "photo-374, fireplace mantel")],
    options: ["A · usable (wood or gas?)", "B · decorative only"],
    fields: [radio("fire", "Fireplace", choices("Usable, wood", "Usable, gas", "Decorative only", NOT_SURE))] },
  { id: "W3", slug: "walnut-bathrooms", home: "Walnut Cottage", reviewOnly: true, question: "How many bathrooms does Walnut have, and is it a tub or a shower?",
    photos: [photo("ravenswood-01/photo-108.jpg", "photo-108, bathroom vanity")],
    options: ["Bathrooms:", "Tub with shower / shower only"],
    fields: [radio("Bathrooms", "Bathrooms", choices("1", "2", NOT_SURE)),
      radio("Type", "Tub or shower", choices("Tub with shower", "Shower only", "Both", NOT_SURE))] },
  { id: "W4", slug: "walnut-yard", home: "Walnut Cottage", reviewOnly: true, question: "May guests use Walnut's yard and shed?",
    photos: [photo("ravenswood-01/photo-03.jpg", "photo-03, side yard and shed")],
    options: ["Yard: yes / no", "Shed: yes / no"],
    fields: [yesNo("Yard", "Guests may use the yard"), yesNo("Shed", "Guests may use the shed")] },
];

// Live mobile pages: [id, slug, label, route]. The PNG job screenshots them; the review page
// embeds the first screen and asks whether the page reads right.
const pages = [
  ["M1", "buck-overview", "Buck · Overview", "/parkersburg/buck-cottage/"],
  ["M2", "buck-tour", "Buck · Tour", "/parkersburg/buck-cottage/tour.html"],
  ["M3", "virginia-overview", "Virginia · Overview", "/ravenswood/virginia-cottage/"],
  ["M4", "virginia-tour", "Virginia · Tour", "/ravenswood/virginia-cottage/tour.html"],
  ["M5", "frederick-overview", "Frederick · Overview", "/marietta/frederick/index.html"],
  ["M6", "frederick-tour", "Frederick · Tour", "/marietta/frederick/tour.html"],
];

module.exports = { questions, pages };
