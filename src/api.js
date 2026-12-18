// All database access goes through this file (Supabase JS client).
import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && anonKey);

export const supabase = isConfigured
  ? createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

function requireClient() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env, fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then restart `npm run dev`.",
    );
  }
  return supabase;
}

function unwrap({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

// ---------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------
export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signUp({ fullName, email, password }) {
  const { data, error } = await requireClient().auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) throw new Error(error.message);
  // When "Confirm email" is on in Supabase, no session is returned yet.
  return { needsConfirmation: !data.session };
}

export async function signIn({ email, password }) {
  const { data, error } = await requireClient().auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return data.session;
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

export async function getProfile() {
  const session = await getSession();
  if (!session) return null;
  const { data } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("user_id", session.user.id)
    .maybeSingle();
  return { id: session.user.id, email: session.user.email, fullName: data?.full_name ?? "" };
}

// ---------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------
const PACKAGE_SELECT = `
  package_id, slug, name, short_description, description, price_per_person,
  duration_label, min_guests, max_guests, emoji, image_url, accent_color, accent_color_dark,
  package_categories ( name ),
  package_spots ( stop_order, tourist_spots ( spot_id, name, municipalities ( municipality_id, name ) ) ),
  package_inclusions ( inclusions ( name ) )
`;

function mapPackage(row) {
  const stops = [...(row.package_spots || [])]
    .sort((a, b) => a.stop_order - b.stop_order)
    .map((ps) => ps.tourist_spots)
    .filter(Boolean);
  const municipalities = [];
  for (const s of stops) {
    const m = s.municipalities;
    if (m && !municipalities.some((x) => x.id === m.municipality_id)) {
      municipalities.push({ id: m.municipality_id, name: m.name });
    }
  }
  return {
    id: row.package_id,
    slug: row.slug,
    name: row.name,
    desc: row.short_description,
    longDesc: row.description,
    price: Number(row.price_per_person),
    duration: row.duration_label,
    minGuests: row.min_guests,
    maxGuests: row.max_guests,
    emoji: row.emoji || "🌿",
    image: row.image_url,
    accent: row.accent_color,
    accentDk: row.accent_color_dark,
    category: row.package_categories?.name ?? "",
    spots: stops.map((s) => ({ id: s.spot_id, name: s.name, municipality: s.municipalities?.name ?? "" })),
    municipalities,
    includes: (row.package_inclusions || []).map((pi) => pi.inclusions?.name).filter(Boolean),
  };
}

export async function getPackages() {
  const rows = unwrap(
    await requireClient().from("tour_packages").select(PACKAGE_SELECT).eq("is_active", true).order("package_id"),
  );
  return rows.map(mapPackage);
}

export async function getPackageCategories() {
  return unwrap(await requireClient().from("package_categories").select("name").order("package_category_id")).map(
    (r) => r.name,
  );
}

export async function getMunicipalitiesWithSpots() {
  const rows = unwrap(
    await requireClient()
      .from("municipalities")
      .select(
        "municipality_id, name, lgu_type, island_group, description, tourist_spots ( spot_id, name, description, image_url, spot_categories ( name ) )",
      )
      .order("municipality_id"),
  );
  return rows.map((m) => ({
    id: m.municipality_id,
    name: m.name,
    type: m.lgu_type,
    area: m.island_group,
    description: m.description,
    spots: (m.tourist_spots || [])
      .sort((a, b) => a.spot_id - b.spot_id)
      .map((s) => ({
        id: s.spot_id,
        name: s.name,
        description: s.description,
        image: s.image_url,
        category: s.spot_categories?.name ?? "",
      })),
  }));
}

/** { [packageId]: { avg, count } } across all customers. */
export async function getRatingStats() {
  const rows = unwrap(await requireClient().from("package_rating_stats").select("*"));
  return Object.fromEntries(
    rows.map((r) => [r.package_id, { avg: Number(r.avg_stars), count: r.rating_count }]),
  );
}

// ---------------------------------------------------------------------
// Bookings & ratings (RLS limits these to the signed-in user)
// ---------------------------------------------------------------------
export async function getMyBookings() {
  const rows = unwrap(
    await requireClient()
      .from("bookings")
      .select("booking_id, package_id, tour_date, num_guests, total_paid, ref_code, booked_at, ratings ( stars, review, rated_at )")
      .order("booked_at", { ascending: false }),
  );
  return rows.map((b) => {
    const r = Array.isArray(b.ratings) ? b.ratings[0] : b.ratings;
    return {
      bookingId: b.booking_id,
      packageId: b.package_id,
      date: b.tour_date,
      guests: b.num_guests,
      totalPaid: Number(b.total_paid),
      refCode: b.ref_code,
      bookedAt: b.booked_at,
      rating: r ? { stars: r.stars, comment: r.review || "", ratedAt: r.rated_at } : null,
    };
  });
}

/** Price, owner and ref code are set by the database trigger. */
export async function createBooking({ packageId, date, guests }) {
  const session = await getSession();
  if (!session) throw new Error("Please sign in again to book.");
  return unwrap(
    await requireClient()
      .from("bookings")
      .insert({ package_id: packageId, tour_date: date, num_guests: guests, user_id: session.user.id })
      .select("booking_id, ref_code, total_paid")
      .single(),
  );
}

export async function cancelBooking(bookingId) {
  const rows = unwrap(
    await requireClient().from("bookings").delete().eq("booking_id", bookingId).select("booking_id"),
  );
  if (!rows.length) throw new Error("This booking can no longer be cancelled.");
}

export async function saveRating(bookingId, stars, comment) {
  unwrap(
    await requireClient()
      .from("ratings")
      .upsert({ booking_id: bookingId, stars, review: comment || null }, { onConflict: "booking_id" }),
  );
}

// ---------------------------------------------------------------------
// Small shared helpers
// ---------------------------------------------------------------------
/** ₱1,999 or ₱1,798.20 */
export function formatPeso(n) {
  const v = Number(n) || 0;
  const cents = Math.round(v * 100) % 100 !== 0;
  return `₱${v.toLocaleString("en-PH", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })}`;
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Today's date in the Philippines as YYYY-MM-DD (tours run on PH time). */
export function todayPH() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

export function isFinished(dateStr) {
  return Boolean(dateStr) && dateStr < todayPH();
}
