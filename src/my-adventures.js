import {
  cancelBooking as cancelBookingRequest,
  escapeHtml as esc,
  formatPeso,
  getMyBookings,
  getPackages,
  getRatingStats,
  getSession,
  isConfigured,
  isFinished,
  saveRating,
  signOut,
} from "./api.js";

const STAR_LABELS = ["", "Poor", "Okay", "Good", "Great", "Amazing!"];
const PLACEHOLDER_IMG = "/map.png";

let packagesById = {};
let bookings = [];
let ratingStats = {};
let activeFilter = "all";
let ratingBookingId = null;
let selectedStars = 0;

const $ = (id) => document.getElementById(id);

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

async function load() {
  const [list, stats] = await Promise.all([getMyBookings(), getRatingStats()]);
  bookings = list.map((b) => ({ ...b, finished: isFinished(b.date) }));
  ratingStats = stats;
}

function render() {
  const content = $("content");
  const statsEl = $("stats");
  const tabsEl = $("filterTabs");

  const ongoing = bookings.filter((b) => !b.finished);
  const finished = bookings.filter((b) => b.finished);
  const rated = bookings.filter((b) => b.rating);

  if (bookings.length) {
    const avgOverall = rated.length
      ? (rated.reduce((a, b) => a + b.rating.stars, 0) / rated.length).toFixed(1)
      : "0.0";
    statsEl.innerHTML = [
      { lbl: "TOTAL BOOKED", val: bookings.length, col: "var(--ink)" },
      { lbl: "ONGOING", val: ongoing.length, col: "var(--green)" },
      { lbl: "FINISHED", val: finished.length, col: "var(--brown)" },
      { lbl: "MY AVG RATING", val: avgOverall, col: "var(--yellow)" },
      { lbl: "RATED", val: `${rated.length}/${finished.length}`, col: "var(--yellow)" },
    ]
      .map((s) => `<div class="stat"><div class="stat-lbl">${s.lbl}</div><div class="stat-val" style="color:${s.col}">${s.val}</div></div>`)
      .join("");

    const tabs = [
      { key: "all", lbl: "ALL QUESTS", cnt: bookings.length, cls: "active-all" },
      { key: "ongoing", lbl: "ONGOING", cnt: ongoing.length, cls: "active-ongoing" },
      { key: "finished", lbl: "FINISHED", cnt: finished.length, cls: "active-finished" },
    ];
    tabsEl.innerHTML = tabs
      .map((t) => `<button type="button" class="filter-tab ${activeFilter === t.key ? t.cls : ""}" onclick="setFilter('${t.key}')">${t.lbl} (${t.cnt})</button>`)
      .join("");
  } else {
    statsEl.innerHTML = "";
    tabsEl.innerHTML = "";
  }

  if (!bookings.length) {
    content.innerHTML = `
      <div class="empty-state">
        <div class="empty-emoji"><img src="/island.png" alt="Map" class="empty-icon"></div>
        <div class="empty-text">NO ADVENTURES YET!<br><span style="font-size:.42rem">BOOK A TOUR TO GET STARTED</span></div>
        <a href="tours.html" class="explore-link">EXPLORE TOURS</a>
      </div>`;
    return;
  }

  const displayed = activeFilter === "ongoing" ? ongoing : activeFilter === "finished" ? finished : bookings;
  if (!displayed.length) {
    const msg =
      activeFilter === "ongoing"
        ? '🌿<br>NO ONGOING TOURS<br><span style="font-size:.4rem">ALL DONE FOR NOW!</span>'
        : '🏆<br>NO FINISHED TOURS YET<br><span style="font-size:.4rem">YOUR ADVENTURES AWAIT!</span>';
    content.innerHTML = `<div class="empty-state"><div class="empty-emoji"></div><div class="empty-text">${msg}</div></div>`;
    return;
  }

  content.innerHTML = `<div class="grid">${displayed.map(cardHTML).join("")}</div>`;
}

function cardHTML(b, i) {
  const t = packagesById[b.packageId];
  if (!t) return "";

  const r = b.rating;
  const tourRating = ratingStats[t.id];
  const tourRatingLabel = tourRating?.count ? `${tourRating.avg.toFixed(1)} ★ (${tourRating.count})` : "NO RATING YET";
  const towns = t.municipalities.map((m) => m.name).join(" · ");

  let ratingHTML;
  if (b.finished && r) {
    ratingHTML = `<div class="rating-box" style="outline:2px solid ${esc(t.accent)};box-shadow:2px 2px 0 ${esc(t.accentDk)};background:var(--ground)">
      <div class="rtg-header">
        <div class="rtg-stars" style="color:${esc(t.accent)}">YOUR RATING: ${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</div>
        <div class="rtg-date">${esc(formatDate(r.ratedAt))}</div>
      </div>
      ${r.comment ? `<div class="rtg-comment">"${esc(r.comment)}"</div>` : ""}
      <button type="button" class="pxbtn sm" style="align-self:flex-start;background:var(--ground);outline-color:var(--blt);box-shadow:2px 2px 0 var(--blt);color:var(--dim);margin-top:4px" onclick="openRating(${b.bookingId})">EDIT RATING</button>
    </div>`;
  } else if (b.finished) {
    ratingHTML = `<div class="no-rating-box">
      <div class="no-rtg-lbl">★ NO RATING YET</div>
      <p class="no-rtg-p">How was your adventure? Share your experience!</p>
      <button type="button" class="pxbtn sm" style="align-self:flex-start;background:var(--yellow);outline-color:var(--brown);box-shadow:3px 3px 0 var(--brown);color:var(--ink)" onclick="openRating(${b.bookingId})">RATE THIS TOUR</button>
    </div>`;
  } else {
    ratingHTML = `<div class="upcoming-box">
      <div class="upcoming-lbl">🌿 UPCOMING ADVENTURE</div>
      <p class="upcoming-p">Get ready! Your guide will contact you 24 hours before your tour date.</p>
      <div class="upcoming-note">RATING AVAILABLE AFTER TOUR</div>
      <button type="button" class="pxbtn sm" style="align-self:flex-start;background:#c95d4f;outline-color:#7f2e26;box-shadow:3px 3px 0 #7f2e26;color:#fff;margin-top:6px" onclick="cancelBooking(${b.bookingId})">CANCEL BOOKING</button>
    </div>`;
  }

  return `<div class="adv-card" style="--dl:${i * 0.06}s">
    <div class="card-img">
      <img src="${esc(t.image || PLACEHOLDER_IMG)}" alt="${esc(t.name)}" loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'" style="filter:${b.finished ? "saturate(1.1)" : "saturate(1.3) brightness(1.05)"}"/>
      <div class="scanlines"></div><div class="grad"></div>
      <div class="ref-badge">${esc(b.refCode)}</div>
      <div class="card-name-overlay">
        <div class="ov-name">${esc(t.name)}</div>
        <div class="ov-loc">📍 ${esc(towns.toUpperCase())}</div>
      </div>
    </div>
    <div class="card-body">
      <div class="chips">
        <div class="chip">📅 ${esc(formatDate(b.date))}</div>
        <div class="chip">👥 ${b.guests} GUEST${b.guests > 1 ? "S" : ""}</div>
        <div class="chip">⏱ ${esc(t.duration)}</div>
      </div>
      <div class="paid-row">
        <span class="paid-lbl">TOTAL PAID</span>
        <span class="paid-val">${formatPeso(b.totalPaid)}</span>
      </div>
      <div class="avg-rating-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:10px 12px;margin-top:8px;border:2px solid ${esc(t.accent)};background:rgba(255,255,255,.35);font-family:var(--px);font-size:.42rem;letter-spacing:.05em">
        <span style="color:var(--dim)">AVG RATING</span>
        <span style="color:${esc(t.accent)}">${tourRatingLabel}</span>
      </div>
      <div class="divider-dash"></div>
      ${ratingHTML}
    </div>
  </div>`;
}

function setFilter(f) {
  activeFilter = f;
  render();
}

async function cancelBooking(bookingId) {
  if (!window.confirm("Cancel this booking? This will permanently remove it from your adventure list.")) return;
  try {
    await cancelBookingRequest(bookingId);
    await load();
    render();
  } catch (err) {
    alert(err.message || "Unable to cancel this booking right now.");
  }
}

function openRating(bookingId) {
  const booking = bookings.find((b) => b.bookingId === Number(bookingId));
  if (!booking) return alert("Booking not found.");
  const t = packagesById[booking.packageId];
  if (!t) return alert("Tour not found.");

  ratingBookingId = booking.bookingId;
  selectedStars = booking.rating?.stars || 0;

  $("rateTourName").textContent = `${t.emoji} ${t.name}`;
  $("rateHdr").style.background = t.accent;
  $("rateHdr").style.borderBottomColor = t.accentDk;
  $("rateComment").value = booking.rating?.comment || "";
  $("rateForm").classList.remove("hidden");
  $("rateDone").classList.add("hidden");
  buildStars();
  $("rateBd").classList.add("open");
  document.body.style.overflow = "hidden";
}

function styleSubmit(enabled) {
  const btn = $("submitRtgBtn");
  btn.disabled = !enabled;
  Object.assign(
    btn.style,
    enabled
      ? { background: "var(--yellow)", outlineColor: "var(--brown)", boxShadow: "4px 4px 0 var(--brown)", color: "var(--ink)" }
      : { background: "var(--sand)", outlineColor: "var(--blt)", boxShadow: "2px 2px 0 rgba(0,0,0,.15)", color: "var(--dim)" },
  );
}

function buildStars() {
  $("starPicker").innerHTML = [1, 2, 3, 4, 5]
    .map((s) => `<button class="star-btn ${s <= selectedStars ? "on" : ""}" onclick="pickStar(${s})" type="button" aria-label="${s} star${s > 1 ? "s" : ""}">⭐</button>`)
    .join("");
  updateStarLbl();
  styleSubmit(Boolean(selectedStars));
}

function pickStar(s) {
  selectedStars = s;
  document.querySelectorAll(".star-btn").forEach((b, i) => b.classList.toggle("on", i < s));
  updateStarLbl();
  styleSubmit(true);
}

function updateStarLbl() {
  const lbl = $("starLbl");
  lbl.textContent = STAR_LABELS[selectedStars] || "TAP TO RATE";
  lbl.style.color = selectedStars ? "var(--green)" : "var(--dim)";
}

async function submitRating() {
  if (!selectedStars || !ratingBookingId) return;
  const existed = Boolean(bookings.find((b) => b.bookingId === ratingBookingId)?.rating);
  styleSubmit(false);
  try {
    await saveRating(ratingBookingId, selectedStars, $("rateComment").value.trim());
    $("rateForm").classList.add("hidden");
    $("rateDone").classList.remove("hidden");
    $("doneText").textContent = existed ? "RATING UPDATED!" : "RATING SAVED!";
    await load();
    setTimeout(() => {
      closeRating();
      render();
    }, 1500);
  } catch (err) {
    console.error(err);
    alert(err.message || "Could not save rating.");
    styleSubmit(true);
  }
}

function closeRating() {
  $("rateBd").classList.remove("open");
  document.body.style.overflow = "";
}

function handleBd(e) {
  if (e.target === $("rateBd")) closeRating();
}

async function handleSignOut() {
  await signOut();
  window.location.replace("landing.html?signedout=1");
}

// Inline onclick="" handlers in my-adventures.html / generated cards.
Object.assign(window, { setFilter, cancelBooking, openRating, pickStar, submitRating, closeRating, handleBd, signOut: handleSignOut });

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeRating();
});

async function init() {
  window.musicManager?.mountControls({ defaultTrack: "lofi" });
  const musicControls = $("sdnMusicControls");
  if (musicControls) {
    Object.assign(musicControls.style, { top: "auto", right: "auto", left: window.innerWidth <= 768 ? "10px" : "12px", bottom: "10px" });
  }

  if (!isConfigured) {
    $("content").innerHTML = `<div class="empty-state"><div class="empty-text">DATABASE NOT CONNECTED<br><span style="font-size:.4rem">ADD YOUR SUPABASE KEYS TO .env</span></div></div>`;
    return;
  }
  if (!(await getSession())) {
    window.location.replace("landing.html");
    return;
  }

  $("content").innerHTML = `<div class="empty-state"><div class="empty-text">LOADING…</div></div>`;
  try {
    const packages = await getPackages();
    packagesById = Object.fromEntries(packages.map((p) => [p.id, p]));
    await load();
    render();
  } catch (err) {
    console.error(err);
    $("content").innerHTML = `<div class="empty-state"><div class="empty-text">FAILED TO LOAD<br><span style="font-size:.4rem">${esc(err.message)}</span></div></div>`;
  }
}

init();
