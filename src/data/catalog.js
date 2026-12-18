// Single source of truth for the static tourism catalogue.
//
// - The 3D province map (main.js) reads municipalities + tourist spots from here.
// - `npm run db:seed` turns this file into supabase/seed.sql, so the rows in
//   Supabase always match what the 3D map shows.
// - The tours / my-adventures pages read the same data back from Supabase.
//
// IDs are explicit so bookings stay attached to the right package even if the
// seed is re-run.

const pic = (folder, file) => `/pics/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`;
const vid = (folder, file) => `/vids/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`;

// ---------------------------------------------------------------------------
// Municipalities (Surigao del Norte has 20 municipalities + 1 component city)
// ---------------------------------------------------------------------------
export const MUNICIPALITIES = [
  { id: 1, name: "Surigao City", psgc: "1606724000", type: "City", area: "Mainland", description: "Provincial capital and gateway to Siargao and the Dinagat Islands." },
  { id: 2, name: "Alegria", psgc: "1606701000", type: "Municipality", area: "Mainland", description: "Northernmost mainland town on the Mindanao side, beside Lake Mainit." },
  { id: 3, name: "Bacuag", psgc: "1606702000", type: "Municipality", area: "Mainland", description: "Coastal town known for its islets, hanging bridges and long sandy beaches." },
  { id: 4, name: "Claver", psgc: "1606706000", type: "Municipality", area: "Mainland", description: "Eastern mainland town with red laterite hills and mountain viewpoints." },
  { id: 5, name: "Gigaquit", psgc: "1606711000", type: "Municipality", area: "Mainland", description: "Quiet coastal town facing the Pacific with mangroves and islets." },
  { id: 6, name: "Mainit", psgc: "1606714000", type: "Municipality", area: "Mainland", description: "Home of Lake Mainit, hot springs and Togonan Falls." },
  { id: 7, name: "Malimono", psgc: "1606715000", type: "Municipality", area: "Mainland", description: "West-coast town with dive sites along the Surigao Strait." },
  { id: 8, name: "Placer", psgc: "1606717000", type: "Municipality", area: "Mainland", description: "Mining town with quiet beaches such as Cagbuntog." },
  { id: 9, name: "San Francisco", psgc: "1606719000", type: "Municipality", area: "Mainland", description: "Also called Anao-aon; marine sanctuaries and dive spots." },
  { id: 10, name: "Sison", psgc: "1606722000", type: "Municipality", area: "Mainland", description: "Upland town along the road between Surigao City and Mainit." },
  { id: 11, name: "Tagana-an", psgc: "1606725000", type: "Municipality", area: "Mainland", description: "Coastal town with small islands off its shore." },
  { id: 12, name: "Tubod", psgc: "1606727000", type: "Municipality", area: "Mainland", description: "Inland town with Lake Mahucdam and Songkoy Spring." },
  { id: 13, name: "Burgos", psgc: "1606704000", type: "Municipality", area: "Siargao", description: "Small northern Siargao town with surf breaks and quiet coves." },
  { id: 14, name: "Dapa", psgc: "1606707000", type: "Municipality", area: "Siargao", description: "Siargao's main port town, jump-off point for Corregidor Island." },
  { id: 15, name: "Del Carmen", psgc: "1606708000", type: "Municipality", area: "Siargao", description: "Home of Sugba Lagoon and Asia's largest contiguous mangrove forest." },
  { id: 16, name: "General Luna", psgc: "1606710000", type: "Municipality", area: "Siargao", description: "Surfing capital: Cloud 9 and the Guyam-Naked-Daku island trio." },
  { id: 17, name: "Pilar", psgc: "1606716000", type: "Municipality", area: "Siargao", description: "Home of the Magpupungko tidal rock pools." },
  { id: 18, name: "San Benito", psgc: "1606718000", type: "Municipality", area: "Siargao", description: "Northwestern Siargao town with secluded beaches." },
  { id: 19, name: "San Isidro", psgc: "1606720000", type: "Municipality", area: "Siargao", description: "Northeast Siargao, home of the long Pacifico surf beach." },
  { id: 20, name: "Santa Monica", psgc: "1606721000", type: "Municipality", area: "Siargao", description: "Northern tip of Siargao with Alegria Beach and Taktak Falls." },
  { id: 21, name: "Socorro", psgc: "1606723000", type: "Municipality", area: "Bucas Grande", description: "Bucas Grande island: Sohoton Cove, caves and jellyfish lagoons." },
];

// ---------------------------------------------------------------------------
// Spot categories
// ---------------------------------------------------------------------------
export const SPOT_CATEGORIES = [
  { id: 1, name: "Beach" },
  { id: 2, name: "Cave" },
  { id: 3, name: "Waterfall" },
  { id: 4, name: "Island" },
  { id: 5, name: "Lagoon & Cove" },
  { id: 6, name: "Viewpoint" },
  { id: 7, name: "Landmark" },
  { id: 8, name: "Lake & Spring" },
];

// ---------------------------------------------------------------------------
// Tourist spots. `lat`/`lng` are approximate and place the spot's pin on the
// 3D province map (a pin that lands outside its town is snapped onto it).
// ---------------------------------------------------------------------------
export const SPOTS = [
  {
    id: 1, slug: "hagukan-cave", name: "Hagukan Cave", municipalityId: 21, categoryId: 2, lat: 9.6555, lng: 125.9958,
    description: "A shaded cavern with limestone formations and a hidden pool.",
    longDescription: "Swim through a low opening into Hagukan Cave, a glowing limestone chamber with clear turquoise water hidden inside Sohoton Cove.",
    image: pic("hagukan cave", "IMG_5807.JPG"), video: vid("hagukan cave", "03D2F7A8-60DA-4BC1-B424-B9100738EE17.mov"),
  },
  {
    id: 2, slug: "alegria-beach", name: "Alegria Beach", municipalityId: 20, categoryId: 1, lat: 10.056, lng: 126.044,
    description: "A long white-sand shoreline with calm waves and scenic views.",
    longDescription: "Relax on Alegria Beach at the northern tip of Siargao: powdery white sand, gentle surf and wide ocean views perfect for sunset walks.",
    image: pic("alegria beach", "alegria-beach.jpg"), video: vid("alegria beach", "AFC2AECF-E004-4F37-B368-4D3E030A3A0D.mov"),
  },
  {
    id: 3, slug: "corregidor-island", name: "Corregidor Island", municipalityId: 14, categoryId: 4, lat: 9.731, lng: 126.042,
    description: "Rolling green hills and panoramic island views off Dapa.",
    longDescription: "Climb the grassy hills of Corregidor Island for 360° views of Siargao's surrounding islets, then cool off at its quiet beach huts.",
    image: pic("corregidor island", "IMG_5725.JPG"), video: vid("corregidor island", "A7E31CC2-0684-40D4-B0A6-4D73D5C05B19.mov"),
  },
  {
    id: 4, slug: "red-mountain", name: "Red Mountain", municipalityId: 4, categoryId: 6, lat: 9.565, lng: 125.735,
    description: "Striking red laterite hills offering sweeping views.",
    longDescription: "Hike the red-earth ridges for expansive vistas of the eastern mainland coast and a fresh breeze at the top.",
    image: pic("red mountain", "IMG_5742.JPG"), video: vid("red mountain", "9FC4AD3C-9123-475A-97AE-44236B49869F.mov"),
  },
  {
    id: 5, slug: "sohoton-cove", name: "Sohoton Cove", municipalityId: 21, categoryId: 5, lat: 9.651, lng: 125.993,
    description: "A hidden lagoon sheltered by limestone cliffs.",
    longDescription: "Enter Sohoton Cove through a tide-dependent cave mouth and discover emerald waters, stingless jellyfish and towering limestone walls.",
    image: pic("sohoton cove", "IMG_5786.JPG"), video: vid("sohoton cove", "AQNm3-Da0XREmmpALQDJfBs5AiD8YRLzbuaotPGGHh08jRPHqJwhqMe5pTtiUls-Ov28L3vmHSlqpLzxd84GYm9o_4_W_wgEWEzCk6OUXAsxyQ.mp4"),
  },
  {
    id: 6, slug: "coconut-road", name: "Coconut Road", municipalityId: 15, categoryId: 6, lat: 9.84, lng: 126.02,
    description: "Siargao's iconic road through a sea of coconut palms.",
    longDescription: "Ride the circumferential road through endless coconut groves and stop at the viewpoint where the palms roll to the horizon.",
    image: pic("coconut road", "IMG_5736.JPG"), video: vid("coconut road", "AQNK0diYNYFekk499X7SAmQ_sHwK5_h-WMxaAKFV0wKFZyOHRPMYM-wHtNNVmDh6o_nD0b5kxB5hdJhfD0iuvEwehTjwOm-G9pb8DLc.mp4"),
  },
  {
    id: 7, slug: "lumondo-hanging-bridge", name: "Lumondo Hanging Bridge", municipalityId: 3, categoryId: 7, lat: 9.618, lng: 125.645,
    description: "A swaying wooden bridge over clear coastal water.",
    longDescription: "Cross the wooden hanging bridge and take in the sounds of the sea and the green islets all around.",
    image: pic("lumondo hanging bridge", "486421995_1121294883375720_3857992467391165299_n.jpg"), video: vid("lumondo hanging bridge", "421DE710-B395-400D-9DEF-725A71C3DE2C.mov"),
  },
  {
    id: 8, slug: "togonan-falls", name: "Togonan Falls", municipalityId: 6, categoryId: 3, lat: 9.57, lng: 125.555,
    description: "A 90-ft cascade reached by 313 steps.",
    longDescription: "Walk down 313 steps into the forest to reach Togonan Falls, with its misty curtain of water, mossy rocks and a cool pool beneath.",
    image: pic("togonan falls", "IMG_5800.JPG"), video: vid("togonan falls", "33A655CC-490B-44C9-A2E2-9D9843E0F463.mov"),
  },

  {
    id: 9, slug: "magpupungko-rock-pools", name: "Magpupungko Rock Pools", municipalityId: 17, categoryId: 1, lat: 9.872, lng: 126.105,
    description: "Natural tidal pools carved into flat rock formations.",
    longDescription: "At low tide, Magpupungko reveals crystal-clear tidal pools between giant rock formations — perfect for swimming and cliff jumping.",
    image: pic("magpupungko rock formation", "IMG_5773.JPG"), video: vid("magpupungko rock formation", "airaandmeagan_TikTokDownloader.com_c6567.mp4"),
  },
  {
    id: 10, slug: "sugba-lagoon", name: "Sugba Lagoon", municipalityId: 15, categoryId: 5, lat: 9.893, lng: 125.962,
    description: "An emerald lagoon ringed by mangroves.",
    longDescription: "Paddle a board across Sugba Lagoon's glassy green water, jump off the floating cottage diving board and explore the mangroves of Del Carmen.",
    image: "/sugba-lagoon.jpg", video: null,
  },
  {
    id: 11, slug: "guyam-island", name: "Guyam Island", municipalityId: 16, categoryId: 4, lat: 9.757, lng: 126.17,
    description: "A tiny palm-fringed islet off General Luna.",
    longDescription: "Walk around Guyam Island in five minutes — a postcard islet of coconut palms and white sand just off General Luna.",
    image: "/corregidor.jpg", video: null,
  },
  {
    id: 12, slug: "cloud-9", name: "Cloud 9 Boardwalk", municipalityId: 16, categoryId: 7, lat: 9.812, lng: 126.164,
    description: "World-famous surf break and boardwalk.",
    longDescription: "Watch surfers ride the hollow Cloud 9 barrel from the boardwalk viewing tower, or take a beginner lesson on the inside reef.",
    image: "/north-land.webp", video: null,
  },
  {
    id: 13, slug: "mapaso-hot-spring", name: "Mapaso Hot Spring", municipalityId: 6, categoryId: 8, lat: 9.537, lng: 125.525,
    description: "Naturally warm spring pools by Lake Mainit.",
    longDescription: "Soak in the naturally heated pools of Mapaso Hot Spring, a relaxing stop after a day around Lake Mainit.",
    image: null, video: null,
  },
  {
    id: 14, slug: "mabua-pebble-beach", name: "Mabua Pebble Beach", municipalityId: 1, categoryId: 1, lat: 9.784, lng: 125.552,
    description: "A shoreline of smooth grey and white pebbles.",
    longDescription: "Listen to the waves roll over millions of smooth pebbles at Mabua, Surigao City's most popular beach.",
    image: null, video: null,
  },

  { id: 15, slug: "naked-island", name: "Naked Island", municipalityId: 16, categoryId: 4, lat: 9.748, lng: 126.187, description: "A bare white sandbar in the middle of the sea.", longDescription: "A strip of pure white sand with no trees at all, surrounded by turquoise water.", image: "/secret-island.jpg", video: null },
  { id: 16, slug: "daku-island", name: "Daku Island", municipalityId: 16, categoryId: 4, lat: 9.733, lng: 126.199, description: "The largest of the three islands, with a fishing village.", longDescription: "Daku means 'big': a lunch stop with a long beach, a fishing village and snorkelling waters.", image: "/secret-island.jpg", video: null },
  { id: 17, slug: "maasin-river", name: "Maasin River", municipalityId: 16, categoryId: 6, lat: 9.77, lng: 126.12, description: "Home of the famous bent coconut tree.", longDescription: "Jump off the iconic bent palm into the calm green Maasin River.", image: "/sugba-lagoon.jpg", video: null },
  { id: 18, slug: "pacifico-beach", name: "Pacifico Beach", municipalityId: 19, categoryId: 1, lat: 9.98, lng: 126.105, description: "A long, quiet surf beach on Siargao's northeast coast.", longDescription: "Uncrowded waves and a long golden beach make Pacifico a favourite escape from General Luna.", image: "/north-land.webp", video: null },
  { id: 19, slug: "taktak-falls", name: "Taktak Falls", municipalityId: 20, categoryId: 3, lat: 10.03, lng: 126.056, description: "A multi-tiered falls in northern Siargao.", longDescription: "Cool off under the tiered cascades of Taktak Falls, a stop on the North Land Tour.", image: "/north-land.webp", video: null },
  { id: 20, slug: "tiktikan-lake", name: "Tiktikan Lake", municipalityId: 21, categoryId: 5, lat: 9.66, lng: 126.001, description: "A tranquil lake and stingless jellyfish sanctuary.", longDescription: "Swim with stingless jellyfish in the calm waters of Tiktikan Lake on Bucas Grande.", image: "/sohoton-2.jpg", video: null },
  { id: 21, slug: "lake-mainit", name: "Lake Mainit", municipalityId: 6, categoryId: 8, lat: 9.47, lng: 125.54, description: "The Philippines' deepest lake.", longDescription: "Cruise or kayak on Lake Mainit, the deepest lake in the country, shared by four towns.", image: null, video: null },
  { id: 22, slug: "lake-mahucdam", name: "Lake Mahucdam", municipalityId: 12, categoryId: 8, lat: 9.595, lng: 125.59, description: "A nature and adventure park in the hills of Tubod.", longDescription: "Ziplines, kayaks and forest trails surround this highland lake in Barangay Capayahan, Tubod.", image: null, video: null },
  { id: 23, slug: "day-asan-floating-village", name: "Day-asan Floating Village", municipalityId: 1, categoryId: 7, lat: 9.752, lng: 125.53, description: "A stilt village set in a mangrove forest.", longDescription: "Paddle through the mangrove channels of Day-asan, Surigao City's 'Little Venice' built entirely on stilts.", image: null, video: null },
  { id: 24, slug: "cagbuntog-beach", name: "Cagbuntog Beach", municipalityId: 8, categoryId: 1, lat: 9.68, lng: 125.66, description: "A quiet mainland beach in Placer.", longDescription: "A laid-back stretch of sand away from the crowds, popular with locals on weekends.", image: null, video: null },
];

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------
export const PACKAGE_CATEGORIES = [
  { id: 1, name: "Island" },
  { id: 2, name: "Adventure" },
  { id: 3, name: "Nature" },
  { id: 4, name: "Land Tour" },
  { id: 5, name: "Multi-Day" },
];

export const INCLUSIONS = [
  { id: 1, name: "Boat transfers" },
  { id: 2, name: "Tour guide" },
  { id: 3, name: "Entrance fees" },
  { id: 4, name: "Lunch" },
  { id: 5, name: "Van transfer" },
  { id: 6, name: "Refreshments" },
  { id: 7, name: "Hotel stay" },
  { id: 8, name: "Breakfast" },
  { id: 9, name: "Surfboard rental" },
  { id: 10, name: "Surf instructor" },
  { id: 11, name: "Paddleboard / kayak" },
  { id: 12, name: "Environmental fee" },
];

export const PACKAGES = [
  {
    id: 1, slug: "tri-island-corregidor", name: "Tri-Island Tour + Corregidor Island", categoryId: 1,
    shortDescription: "Siargao's iconic island-hopping trio plus a scenic stop at Corregidor Island.",
    description: "Experience Siargao's most iconic island-hopping adventure as you explore the pristine shores of Guyam Island, the sandbar of Naked Island and the crystal-clear waters of Daku Island. Cap off your journey on Corregidor Island, known for its rolling hills and panoramic views.",
    price: 1999, duration: "Full Day", minGuests: 2, maxGuests: 12, emoji: "🏝️", image: "/corregidor.jpg", accent: "#2e9e4f", accentDark: "#1a5e30",
    spots: [11, 15, 16, 3], inclusions: [1, 2, 3, 4],
  },
  {
    id: 2, slug: "tri-island-secret", name: "Tri-Island Tour + Secret Island", categoryId: 1,
    shortDescription: "The classic island-hopping route with a hidden tropical escape.",
    description: "Discover Guyam, Naked and Daku Island, then complete your escape at Secret Island, a hidden paradise during high tide away from the crowds.",
    price: 1299, duration: "Full Day", minGuests: 2, maxGuests: 15, emoji: "⛵", image: "/secret-island.jpg", accent: "#00897b", accentDark: "#00574b",
    spots: [11, 15, 16], inclusions: [1, 2, 4, 3],
  },
  {
    id: 3, slug: "south-land-sugba", name: "South Land Tour + Sugba Lagoon", categoryId: 2,
    shortDescription: "Rock pools, Sugba Lagoon and coconut-lined viewpoints.",
    description: "Swim in the natural pools of Magpupungko, paddle across Sugba Lagoon, jump off the bent palm at Maasin River and stop at the Coconut Road viewpoint.",
    price: 1799, duration: "Full Day", minGuests: 2, maxGuests: 15, emoji: "🌴", image: "/sugba-lagoon.jpg", accent: "#7b3fa0", accentDark: "#4a1a6a",
    spots: [9, 10, 17, 6], inclusions: [5, 2, 3, 4],
  },
  {
    id: 4, slug: "north-land", name: "North Land Tour", categoryId: 4,
    shortDescription: "Northern Siargao's beaches, waterfalls and viewpoints.",
    description: "Explore the less-travelled north: Alegria Beach, Pacifico Beach, Taktak Falls and countless viewpoints, with the authentic countryside atmosphere of Siargao.",
    price: 2800, duration: "Full Day", minGuests: 1, maxGuests: 2, emoji: "🛵", image: "/north-land.webp", accent: "#1976d2", accentDark: "#0d47a1",
    spots: [2, 18, 19], inclusions: [5, 2, 3, 6],
  },
  {
    id: 5, slug: "sohoton-adventure", name: "Sohoton Adventure", categoryId: 3,
    shortDescription: "Jellyfish sanctuaries and enchanting caves of Bucas Grande.",
    description: "Set sail to Sohoton Cove. Swim in the stingless jellyfish sanctuary, venture into Hagukan Cave and enjoy the waters around Tiktikan Lake.",
    price: 2499, duration: "Full Day", minGuests: 2, maxGuests: 10, emoji: "🌊", image: "/sohoton-1.webp", accent: "#2e9e4f", accentDark: "#1a5e30",
    spots: [5, 1, 20], inclusions: [1, 2, 4, 3],
  },
  {
    id: 6, slug: "sohoton-bucas-grande", name: "Sohoton Bucas Grande Tour", categoryId: 1,
    shortDescription: "Island-hopping through the best sights of Bucas Grande.",
    description: "Cruise through Sohoton Cove, explore Hagukan Cave, admire Tiktikan Lake, brave the Dragon Slide and enjoy the landscapes of Socorro.",
    price: 2499, duration: "Full Day", minGuests: 2, maxGuests: 12, emoji: "🏝️", image: "/sohoton-2.jpg", accent: "#00897b", accentDark: "#00574b",
    spots: [5, 1, 20], inclusions: [1, 2, 4, 3],
  },
  {
    id: 7, slug: "sohoton-caves", name: "Sohoton Caves Tour", categoryId: 3,
    shortDescription: "Caves, lagoons and the jellyfish sanctuary of Sohoton.",
    description: "Discover Sohoton Cove through Tiktikan Lake, the jellyfish sanctuary and the Hagukan, Bolitas, Crystal and Diving caves.",
    price: 2799, duration: "Full Day", minGuests: 2, maxGuests: 10, emoji: "🦑", image: "/sohoton-3.jpg", accent: "#558b2f", accentDark: "#33691e",
    spots: [5, 20, 1], inclusions: [1, 2, 4, 3],
  },

  // ---- new packages ----
  {
    id: 8, slug: "mainit-lake-falls", name: "Mainit Lake & Falls Escape", categoryId: 3,
    shortDescription: "Togonan Falls, Mapaso Hot Spring and a Lake Mainit cruise.",
    description: "A mainland nature day: descend the 313 steps to Togonan Falls, soak in Mapaso Hot Spring and finish with a boat ride on Lake Mainit, the deepest lake in the Philippines.",
    price: 1499, duration: "Full Day", minGuests: 2, maxGuests: 12, emoji: "💧", image: "/pics/togonan%20falls/IMG_5800.JPG", accent: "#0277bd", accentDark: "#01467a",
    spots: [8, 13, 21], inclusions: [5, 2, 3, 4],
  },
  {
    id: 9, slug: "surigao-city-tour", name: "Surigao City Heritage & Pebble Beach", categoryId: 4,
    shortDescription: "Day-asan floating village and Mabua Pebble Beach.",
    description: "Paddle through the mangrove channels of Day-asan Floating Village, then unwind on the smooth stones of Mabua Pebble Beach — the best of the provincial capital in half a day.",
    price: 999, duration: "Half Day", minGuests: 1, maxGuests: 15, emoji: "🏙️", image: "/pics/alegria%20beach/alegria-beach%20(1).jpg", accent: "#ef6c00", accentDark: "#a84400",
    spots: [23, 14], inclusions: [5, 2, 11, 6],
  },
  {
    id: 10, slug: "mainland-adventure", name: "Mainland Adventure: Bacuag, Tubod & Claver", categoryId: 2,
    shortDescription: "Hanging bridges, highland lakes and red mountains.",
    description: "Cross the Lumondo Hanging Bridge in Bacuag, zipline and kayak at Lake Mahucdam in Tubod, and hike the red laterite ridges of Claver.",
    price: 1899, duration: "Full Day", minGuests: 2, maxGuests: 10, emoji: "🌉", image: "/pics/lumondo%20hanging%20bridge/486446567_1121294790042396_809438167342701098_n.jpg", accent: "#c62828", accentDark: "#7f1414",
    spots: [7, 22, 4], inclusions: [5, 2, 3, 4],
  },
  {
    id: 11, slug: "cloud9-surf", name: "Cloud 9 Surf Lesson", categoryId: 2,
    shortDescription: "Learn to surf at the Philippines' most famous break.",
    description: "A two-hour beginner lesson with a certified instructor on the gentle inside reef at Cloud 9, board included, followed by photos from the boardwalk tower.",
    price: 1200, duration: "Half Day", minGuests: 1, maxGuests: 4, emoji: "🏄", image: "/north-land.webp", accent: "#00838f", accentDark: "#005159",
    spots: [12], inclusions: [9, 10, 12],
  },
  {
    id: 12, slug: "siargao-3d2n", name: "Siargao Explorer 3D2N", categoryId: 5,
    shortDescription: "Three days, two nights: islands, south and north of Siargao.",
    description: "Our all-in bundle: Day 1 Tri-Island hopping, Day 2 South Land Tour with Sugba Lagoon and Magpupungko, Day 3 North Land Tour with Alegria Beach. Includes two nights' hotel stay with breakfast.",
    price: 8999, duration: "3 Days / 2 Nights", minGuests: 2, maxGuests: 8, emoji: "🧳", image: "/pics/magpupungko%20rock%20formation/IMG_5773.JPG", accent: "#6a1b9a", accentDark: "#3d0f5a",
    spots: [11, 15, 16, 9, 10, 17, 6, 2, 18], inclusions: [7, 8, 1, 5, 2, 3, 4],
  },
  {
    id: 13, slug: "rock-pools-coconut", name: "Magpupungko & Coconut Road Half-Day", categoryId: 4,
    shortDescription: "Tidal rock pools and the coconut-palm viewpoint.",
    description: "Time your swim with the low tide at Magpupungko Rock Pools, then ride through the palms to the Coconut Road viewpoint for golden-hour photos.",
    price: 899, duration: "Half Day", minGuests: 1, maxGuests: 6, emoji: "🪨", image: "/pics/coconut%20road/IMG_5737.JPG", accent: "#8d6e63", accentDark: "#5d4037",
    spots: [9, 6], inclusions: [5, 2, 3],
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export const municipalityById = Object.fromEntries(MUNICIPALITIES.map((m) => [m.id, m]));
export const spotsByMunicipality = SPOTS.reduce((acc, s) => {
  (acc[s.municipalityId] ||= []).push(s);
  return acc;
}, {});
