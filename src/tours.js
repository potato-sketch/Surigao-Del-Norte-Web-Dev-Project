import {
  createBooking,
  escapeHtml as esc,
  formatPeso,
  getMunicipalitiesWithSpots,
  getMyBookings,
  getPackages,
  getPackageCategories,
  getRatingStats,
  getSession,
  isConfigured,
  signOut,
  todayPH,
} from "./api.js";

const TAX_RATE = 0.12;
const PLACEHOLDER_IMG = "/map.png";

const state = {
  packages: [],
  municipalities: [],
  categories: ["All"],
  ratingStats: {},
  view: "packages",
  activeCat: "All",
  muniId: "",
  query: "",
};

let curTour = null;
let curStep = 0;
let guests = 2;
let paying = false;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ---------------------------------------------------------------------
// Rendering helpers
// ---------------------------------------------------------------------
function starsHTML(r) {
  const n = Math.round(r);
  return [1, 2, 3, 4, 5]
    .map((i) => `<span class="px-star ${i <= n ? "on" : "off"}">${i <= n ? "★" : "☆"}</span>`)
    .join("");
}

function statsFor(id) {
  return state.ratingStats[id] || { avg: 0, count: 0 };
}

const peso = formatPeso;

function groupLabel(t) {
  return t.minGuests === t.maxGuests ? `${t.maxGuests}` : `${t.minGuests}–${t.maxGuests}`;
}

function imgTag(src, alt, extra = "") {
  return `<img src="${esc(src || PLACEHOLDER_IMG)}" alt="${esc(alt)}" loading="lazy" ${extra} onerror="this.onerror=null;this.src='${PLACEHOLDER_IMG}'"/>`;
}

function matchesQuery(text) {
  return !state.query || text.toLowerCase().includes(state.query);
}

// ---------------------------------------------------------------------
// Packages view
// ---------------------------------------------------------------------
function filteredPackages() {
  return state.packages.filter((t) => {
    if (state.activeCat !== "All" && t.category !== state.activeCat) return false;
    if (state.muniId && !t.municipalities.some((m) => String(m.id) === state.muniId)) return false;
    const haystack = [t.name, t.desc, ...t.spots.map((s) => s.name), ...t.municipalities.map((m) => m.name)].join(" ");
    return matchesQuery(haystack);
  });
}

function renderPackages() {
  const list = filteredPackages();
  $("#resultCount").textContent = ` ${list.length} QUEST${list.length !== 1 ? "S" : ""} FOUND`;

  const grid = $("#grid");
  if (!list.length) {
    grid.innerHTML = `<div class="empty-results"><div style="font-size:3rem">🌿</div>NO QUESTS FOUND<br>TRY ANOTHER SEARCH!</div>`;
    return;
  }

  grid.innerHTML = list
    .map((t, i) => {
      const stats = statsFor(t.id);
      const avgTxt = stats.count ? stats.avg.toFixed(1) : "NEW";
      const towns = t.municipalities.map((m) => m.name).join(" · ");
      return `
        <div class="card tour-card" data-tour-id="${t.id}" style="--accent:${esc(t.accent)};--dl:${i * 0.04}s" tabindex="0" role="button" aria-label="View ${esc(t.name)}">
          <div class="card-img">
            ${imgTag(t.image, t.name)}
            <div class="scanlines"></div><div class="grad"></div>
            <div class="card-cat" style="background:${esc(t.accent)};outline-color:${esc(t.accentDk)}">${esc(t.category.toUpperCase())}</div>
            <div class="card-rtg">★ ${avgTxt}</div>
            <div class="card-loc">
              <img src="/location.png" class="loc-icon" alt="" />
              ${esc(towns.toUpperCase())}
            </div>
          </div>
          <div class="card-body">
            <div class="card-name" style="color:${esc(t.accent)}">${esc(t.emoji)} ${esc(t.name)}</div>
            <p class="card-desc">${esc(t.desc)}</p>
            <div class="card-stops">${t.spots.map((s) => `<span>${esc(s.name)}</span>`).join("")}</div>
            <div class="px-stars">${starsHTML(stats.avg)}</div>
            <div class="chips">
              <div class="chip">${esc(t.duration)}</div>
              <div class="chip">${groupLabel(t)} PAX</div>
              <div class="chip">${stats.count} RATING${stats.count === 1 ? "" : "S"}</div>
            </div>
            <div class="divider-dash"></div>
            <div class="card-footer">
              <div>
                <div class="price-from">FROM</div>
                <div class="price-val">${peso(t.price)}</div>
                <div class="price-per">/PERSON</div>
              </div>
              <button type="button" class="pxbtn sm book-btn" data-tour-id="${t.id}" style="background:${esc(t.accent)};outline-color:${esc(t.accentDk)};box-shadow:3px 3px 0 ${esc(t.accentDk)};color:#fff">BOOK</button>
            </div>
          </div>
        </div>`;
    })
    .join("");
}

// ---------------------------------------------------------------------
// Tourist spots grouped by municipality
// ---------------------------------------------------------------------
function packagesVisiting(spotId) {
  return state.packages.filter((p) => p.spots.some((s) => s.id === spotId));
}

function renderSpots() {
  const sections = state.municipalities
    .filter((m) => !state.muniId || String(m.id) === state.muniId)
    .map((m) => {
      const townHit = matchesQuery(m.name);
      const spots = m.spots.filter((s) => townHit || matchesQuery(`${s.name} ${s.description} ${s.category}`));
      return { ...m, spots };
    })
    .filter((m) => m.spots.length || (!state.query && state.muniId));

  const totalSpots = sections.reduce((n, m) => n + m.spots.length, 0);
  $("#resultCount").textContent = ` ${totalSpots} SPOT${totalSpots !== 1 ? "S" : ""} IN ${sections.length} TOWN${sections.length !== 1 ? "S" : ""}`;

  const view = $("#spotsView");
  if (!sections.length) {
    view.innerHTML = `<div class="empty-results"><div style="font-size:3rem">🗺️</div>NO SPOTS FOUND<br>TRY ANOTHER SEARCH!</div>`;
    return;
  }

  view.innerHTML = sections
    .map(
      (m) => `
      <section class="muni-section">
        <header class="muni-hdr">
          <div>
            <div class="muni-name">📍 ${esc(m.name.toUpperCase())}</div>
            <div class="muni-desc">${esc(m.description || "")}</div>
          </div>
          <div class="muni-tags">
            <span class="chip">${esc(m.type.toUpperCase())}</span>
            <span class="chip">${esc(m.area.toUpperCase())}</span>
          </div>
        </header>
        ${
          m.spots.length
            ? `<div class="spot-grid">${m.spots
                .map((s) => {
                  const pkgs = packagesVisiting(s.id);
                  return `
                  <article class="spot-card">
                    <div class="spot-img">${imgTag(s.image, s.name)}<span class="spot-cat">${esc(s.category.toUpperCase())}</span></div>
                    <div class="spot-body">
                      <div class="spot-name">${esc(s.name)}</div>
                      <div class="spot-muni">${esc(m.name)}</div>
                      <p class="spot-desc">${esc(s.description)}</p>
                      ${
                        pkgs.length
                          ? `<div class="spot-pkgs">${pkgs
                              .map(
                                (p) =>
                                  `<button type="button" class="spot-pkg-btn book-btn" data-tour-id="${p.id}" style="background:${esc(p.accent)};outline-color:${esc(p.accentDk)}">${esc(p.emoji)} ${esc(p.name)} · ${peso(p.price)}</button>`,
                              )
                              .join("")}</div>`
                          : `<div class="spot-nopkg">NO PACKAGE YET — COMING SOON</div>`
                      }
                    </div>
                  </article>`;
                })
                .join("")}</div>`
            : `<div class="spot-nopkg">NO LISTED SPOTS YET</div>`
        }
      </section>`,
    )
    .join("");
}

function renderAll() {
  const isPackages = state.view === "packages";
  $("#grid").classList.toggle("hidden", !isPackages);
  $("#spotsView").classList.toggle("hidden", isPackages);
  $("#catRow").classList.toggle("hidden", !isPackages);
  if (isPackages) renderPackages();
  else renderSpots();
}

function renderCategoryButtons() {
  $("#catRow").innerHTML = state.categories
    .map(
      (c) =>
        `<button type="button" class="cat-btn ${c === state.activeCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c.toUpperCase())}</button>`,
    )
    .join("");
}

function renderMuniOptions() {
  const select = $("#muniSelect");
  const groups = {};
  for (const m of state.municipalities) (groups[m.area] ||= []).push(m);
  select.innerHTML =
    `<option value="">ALL MUNICIPALITIES</option>` +
    Object.entries(groups)
      .map(
        ([area, ms]) =>
          `<optgroup label="${esc(area)}">${ms
            .map((m) => `<option value="${m.id}">${esc(m.name)} (${m.spots.length})</option>`)
            .join("")}</optgroup>`,
      )
      .join("");
}

// ---------------------------------------------------------------------
// Booking modal
// ---------------------------------------------------------------------
function openBooking(id) {
  curTour = state.packages.find((t) => t.id === Number(id));
  if (!curTour) return;

  curStep = 0;
  guests = Math.min(curTour.maxGuests, Math.max(curTour.minGuests, 2));

  const stats = statsFor(curTour.id);
  $("#s0img").src = curTour.image || PLACEHOLDER_IMG;
  $("#s0img").alt = curTour.name;
  $("#s0name").textContent = curTour.name.toUpperCase();
  $("#s0name").style.color = curTour.accent;
  $("#s0desc").textContent = curTour.longDesc;
  $("#s0stops").innerHTML = curTour.spots
    .map((s) => `<li><strong>${esc(s.name)}</strong> <span>— ${esc(s.municipality)}</span></li>`)
    .join("");
  $("#s0stars").innerHTML = starsHTML(stats.avg);
  $("#s0rev").textContent = stats.count
    ? `${stats.avg.toFixed(1)} ★ • ${stats.count} review${stats.count > 1 ? "s" : ""}`
    : "No reviews yet";
  $("#s0dur").textContent = `⏱ ${curTour.duration}`;
  $("#s0incl").innerHTML = curTour.includes
    .map((i) => `<div class="incl-item"><div class="incl-dot"></div>${esc(i)}</div>`)
    .join("");
  $("#guestNote").textContent = `${curTour.minGuests}–${curTour.maxGuests} PAX`;
  $("#guestVal").textContent = guests;

  const dateIn = $("#dateIn");
  dateIn.min = todayPH();
  dateIn.value = "";
  for (const id of ["cardNum", "cardHolder", "cardExp", "cardCvv"]) $("#" + id).value = "";
  $("#cvNum").textContent = "•••• •••• •••• ••••";
  $("#cvHolder").textContent = "YOUR NAME";
  $("#cvExp").textContent = "MM/YY";
  hidePayError();

  const cv = $("#cardVis");
  cv.style.background = `linear-gradient(135deg,${curTour.accent},${curTour.accentDk})`;
  cv.style.outlineColor = curTour.accentDk;

  updateModal();
  openModal("bookBd");
}

function grand() {
  const sub = curTour.price * guests;
  return Math.round(sub * (1 + TAX_RATE) * 100) / 100;
}

function renderPriceBox(elId, short = false) {
  if (!curTour) return;
  const sub = curTour.price * guests;
  const tax = Math.round(sub * TAX_RATE * 100) / 100;
  const g = sub + tax;
  const date = $("#dateIn").value || "—";
  const el = $("#" + elId);
  const guestTxt = `${guests} GUEST${guests > 1 ? "S" : ""}`;

  el.innerHTML = short
    ? `<div class="pr"><span class="l">${esc(curTour.name.length > 26 ? curTour.name.slice(0, 26) + "…" : curTour.name)}</span><span class="v"></span></div>
       <div class="pr"><span class="l">${guestTxt} · ${esc(date)}</span><span class="v b" style="color:${esc(curTour.accent)}">${peso(g)}</span></div>`
    : `<div class="pr"><span class="l">${peso(curTour.price)} × ${guestTxt}</span><span class="v">${peso(sub)}</span></div>
       <div class="pr"><span class="l m">VAT (12%)</span><span class="v">${peso(tax)}</span></div>
       <div class="pr-div"></div>
       <div class="pr"><span class="l">TOTAL</span><span class="v b" style="color:${esc(curTour.accent)}">${peso(g)}</span></div>`;
}

function updateModal() {
  $$(".step").forEach((el, i) => el.classList.toggle("active", i === curStep));

  $("#bookProg").style.width = ((curStep + 1) / 4) * 100 + "%";
  $("#bookProg").style.background = `linear-gradient(90deg,${curTour.accent},#a3cc52)`;
  $("#bookHdr").style.background = curTour.accent;
  $("#bookHdr").style.borderBottomColor = curTour.accentDk;

  const confirmed = curStep === 3;
  $("#stepLbl").textContent = confirmed ? "CONFIRMED!" : `STEP ${curStep + 1}/4`;
  $("#stepTtl").textContent = ["TOUR INFO", "SCHEDULE", "PAYMENT", "CONFIRMED!"][curStep];
  $("#backBtn").classList.toggle("hidden", curStep === 0 || confirmed);
  $("#bookFtr").style.display = confirmed ? "none" : "";

  const btn = $("#ctaBtn");
  $("#ctaTxt").classList.remove("hidden");
  $("#ctaSpin").classList.add("hidden");
  btn.disabled = false;

  if (curStep === 2) {
    Object.assign(btn.style, { background: "#f0c030", outlineColor: "#7a5230", boxShadow: "4px 4px 0 #7a5230", color: "#1a2e1a" });
    $("#ctaTxt").textContent = `PAY ${peso(grand())}`;
  } else {
    Object.assign(btn.style, { background: curTour.accent, outlineColor: curTour.accentDk, boxShadow: `4px 4px 0 ${curTour.accentDk}`, color: "#fff" });
    $("#ctaTxt").textContent = curStep === 0 ? "BOOK NOW" : "NEXT";
  }

  if (curStep === 1) {
    btn.disabled = !isDateValid();
    renderPriceBox("pb1");
  }
  if (curStep === 2) renderPriceBox("pb2", true);
}

function isDateValid() {
  const v = $("#dateIn").value;
  return Boolean(v) && v >= todayPH();
}

function nextStep() {
  if (curStep === 1 && !isDateValid()) return;
  if (curStep === 2) return pay();
  if (curStep >= 3) return closeModal("bookBd");
  curStep++;
  updateModal();
}

function prevStep() {
  if (curStep > 0 && curStep < 3) {
    curStep--;
    updateModal();
  }
}

function chGuests(d) {
  if (!curTour) return;
  guests = Math.max(curTour.minGuests, Math.min(curTour.maxGuests, guests + d));
  $("#guestVal").textContent = guests;
  renderPriceBox("pb1");
}

function fmtCard(input) {
  const v = input.value.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
  input.value = v;
  $("#cvNum").textContent = v || "•••• •••• •••• ••••";
}

function fmtExp(input) {
  let v = input.value.replace(/\D/g, "").slice(0, 4);
  if (v.length >= 3) v = v.slice(0, 2) + "/" + v.slice(2);
  input.value = v;
  $("#cvExp").textContent = v || "MM/YY";
}

function validateCard() {
  const holder = $("#cardHolder").value.trim();
  const num = $("#cardNum").value.replace(/\s/g, "");
  const exp = $("#cardExp").value;
  const cvv = $("#cardCvv").value;

  if (!holder) return "Enter the cardholder name.";
  if (!/^\d{16}$/.test(num)) return "Card number must be 16 digits.";
  const m = /^(\d{2})\/(\d{2})$/.exec(exp);
  if (!m || +m[1] < 1 || +m[1] > 12) return "Expiry must be MM/YY.";
  const expEnd = new Date(2000 + +m[2], +m[1], 1); // first day of month after expiry
  if (expEnd <= new Date()) return "This card has expired.";
  if (!/^\d{3}$/.test(cvv)) return "CVV must be 3 digits.";
  return null;
}

function showPayError(msg) {
  const el = $("#payError");
  el.textContent = msg;
  el.classList.remove("hidden");
}

function hidePayError() {
  $("#payError").classList.add("hidden");
}

async function pay() {
  if (paying) return;
  const cardError = validateCard();
  if (cardError) return showPayError(cardError);
  hidePayError();

  paying = true;
  const btn = $("#ctaBtn");
  btn.disabled = true;
  $("#ctaTxt").classList.add("hidden");
  $("#ctaSpin").classList.remove("hidden");

  const date = $("#dateIn").value;
  try {
    const booking = await createBooking({ packageId: curTour.id, date, guests });

    $("#confDetail").innerHTML = `<strong>${esc(curTour.name)}</strong><br>${guests} guest${guests > 1 ? "s" : ""} · ${esc(date)}`;
    $("#confBox").innerHTML = `Your guide contacts you <strong>24 hrs before</strong> the tour. Get ready! 🌿<br><br>Head to <strong style="color:${esc(curTour.accent)}">My Quests</strong> to rate this tour after your trip.`;
    $("#refCode").textContent = booking.ref_code;
    $("#refCode").style.color = curTour.accent;

    curStep = 3;
    updateModal();
    showToast(`Payment of ${peso(booking.total_paid)} confirmed!`, `${curTour.name} · Ref: ${booking.ref_code}`);
    refreshQuestCount();
  } catch (err) {
    console.error("Booking failed:", err);
    showPayError(err.message || "Booking failed. Please try again.");
    $("#ctaTxt").classList.remove("hidden");
    $("#ctaSpin").classList.add("hidden");
    btn.disabled = false;
  } finally {
    paying = false;
  }
}

function showToast(msg, desc = "", dur = 5000) {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<div><span class="toast-icon"><img src="/success.png" alt="" class="toast-img"></span>${esc(msg)}</div>${
    desc ? `<div class="toast-desc">${esc(desc)}</div>` : ""
  }`;
  $("#toastWrap").appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 350);
  }, dur);
}

function openModal(id) {
  $("#" + id).classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeModal(id) {
  $("#" + id).classList.remove("open");
  document.body.style.overflow = "";
}

async function refreshQuestCount() {
  try {
    const bookings = await getMyBookings();
    $("#myQuestsBtn").textContent = `MY QUESTS${bookings.length ? ` (${bookings.length})` : ""}`;
  } catch {
    /* non-critical */
  }
}

// ---------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------
let pageTransitionInProgress = false;
function navigateWithTransition(url) {
  if (pageTransitionInProgress) return;
  pageTransitionInProgress = true;
  document.body.classList.add("page-exiting");
  setTimeout(() => (window.location.href = url), 420);
}

async function handleSignOut() {
  await signOut();
  navigateWithTransition("landing.html?signedout=1");
}

// ---------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------
function bindEvents() {
  $("#searchInput").addEventListener("input", (e) => {
    state.query = e.target.value.trim().toLowerCase();
    renderAll();
  });
  $("#muniSelect").addEventListener("change", (e) => {
    state.muniId = e.target.value;
    renderAll();
  });
  $("#catRow").addEventListener("click", (e) => {
    const b = e.target.closest(".cat-btn");
    if (!b) return;
    state.activeCat = b.dataset.cat;
    renderCategoryButtons();
    renderAll();
  });
  $$(".view-tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      state.view = tab.dataset.view;
      $$(".view-tab").forEach((t) => t.classList.toggle("active", t === tab));
      renderAll();
    }),
  );

  document.addEventListener("click", (e) => {
    const bookBtn = e.target.closest(".book-btn");
    if (bookBtn) return openBooking(bookBtn.dataset.tourId);
    const card = e.target.closest(".tour-card");
    if (card) openBooking(card.dataset.tourId);
  });
  document.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("tour-card")) {
      e.preventDefault();
      openBooking(e.target.dataset.tourId);
    }
    if (e.key === "Escape") closeModal("bookBd");
  });

  $("#bookBd").addEventListener("click", (e) => {
    if (e.target.id === "bookBd") closeModal("bookBd");
  });
  $("#bookCloseBtn").addEventListener("click", () => closeModal("bookBd"));
  $("#backBtn").addEventListener("click", prevStep);
  $("#ctaBtn").addEventListener("click", nextStep);
  $("#guestMinus").addEventListener("click", () => chGuests(-1));
  $("#guestPlus").addEventListener("click", () => chGuests(1));
  $("#dateIn").addEventListener("input", () => {
    if (curStep === 1) {
      $("#ctaBtn").disabled = !isDateValid();
      renderPriceBox("pb1");
    }
  });
  $("#cardNum").addEventListener("input", (e) => fmtCard(e.target));
  $("#cardExp").addEventListener("input", (e) => fmtExp(e.target));
  $("#cardCvv").addEventListener("input", (e) => (e.target.value = e.target.value.replace(/\D/g, "")));
  $("#cardHolder").addEventListener("input", (e) => ($("#cvHolder").textContent = e.target.value.toUpperCase() || "YOUR NAME"));
  $("#signOutBtn").addEventListener("click", handleSignOut);
}

// ---------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------
async function init() {
  window.musicManager?.mountControls({ defaultTrack: "lofi" });
  const musicControls = document.getElementById("sdnMusicControls");
  if (musicControls) {
    Object.assign(musicControls.style, { top: "auto", right: "auto", left: window.innerWidth <= 768 ? "10px" : "12px", bottom: "10px" });
  }

  if (!isConfigured) {
    $("#grid").innerHTML = `<div class="empty-results">DATABASE NOT CONNECTED<br><span style="font-size:.4rem">ADD YOUR SUPABASE KEYS TO .env AND RESTART THE DEV SERVER</span></div>`;
    return;
  }

  const session = await getSession();
  if (!session) {
    window.location.replace("landing.html");
    return;
  }

  bindEvents();
  $("#grid").innerHTML = `<div class="empty-results">LOADING QUESTS…</div>`;

  try {
    const [packages, categories, municipalities, ratingStats] = await Promise.all([
      getPackages(),
      getPackageCategories(),
      getMunicipalitiesWithSpots(),
      getRatingStats(),
    ]);
    Object.assign(state, { packages, municipalities, ratingStats, categories: ["All", ...categories] });
  } catch (err) {
    console.error(err);
    $("#grid").innerHTML = `<div class="empty-results">FAILED TO LOAD TOURS<br><span style="font-size:.4rem">${esc(err.message)}</span></div>`;
    return;
  }

  // Deep link from the 3D map: tours.html?town=<municipality id>
  const params = new URLSearchParams(window.location.search);
  if (params.get("town")) {
    state.muniId = params.get("town");
    state.view = "spots";
    $$(".view-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === "spots"));
  }

  renderCategoryButtons();
  renderMuniOptions();
  $("#muniSelect").value = state.muniId;
  renderAll();
  refreshQuestCount();
}

init();
