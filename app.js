// KIVI page behaviour: wording, header, motion switch, session cards + dialog, booking form.
(function () {
  const I = window.I18N, t = I.t, html = document.documentElement, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  I.apply(); I.selects();
  document.title = t("title");
  document.querySelector('meta[name="description"]').content = t("desc");

  // ---------- header: transparent over the film, solid chrome colour after it; phone menu ----------
  const hdr = $("hdr"), film = $("film"), burger = $("burger"), nav = $("nav");
  function hdrState() { hdr.classList.toggle("solid", html.dataset.motion === "off" ? window.scrollY > 40 : film.getBoundingClientRect().bottom <= 72); }
  window.addEventListener("scroll", hdrState, { passive: true }); hdrState();
  function menu(open) { burger.setAttribute("aria-expanded", String(open)); nav.classList.toggle("open", open); hdr.classList.toggle("menu-open", open); burger.setAttribute("aria-label", t(open ? "close" : "menu")); }
  burger.onclick = () => menu(burger.getAttribute("aria-expanded") !== "true");
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); burger.focus(); } });

  // ---------- motion switch (persisted; defaults to off under prefers-reduced-motion) ----------
  const mb = $("motionBtn");
  const seqCta = document.querySelector(".seq-cta");
  function motionUi() {
    mb.textContent = t(html.dataset.motion === "off" ? "motionOn" : "motionOff");
    // the text copy of the film is screen-reader only while the film runs: its link stays out of the tab order then
    if (html.dataset.motion === "off") seqCta.removeAttribute("tabindex"); else seqCta.tabIndex = -1;
  }
  mb.onclick = () => {
    html.dataset.motion = html.dataset.motion === "off" ? "on" : "off";
    try { localStorage.setItem("siteMotion", html.dataset.motion); } catch (e) {}
    motionUi(); hdrState(); document.dispatchEvent(new Event("motionchange"));
  };
  motionUi();

  // ---------- sessions ----------
  const money = new Intl.NumberFormat(I.locale, { style: "currency", currency: "ILS", maximumFractionDigits: 0 });
  let rows = window.SESSIONS.slice();
  const L = (o) => (o && (o[I.lang] || o.en)) || "";
  const price = (r) => r.unit === "from" ? t("fromP", { p: money.format(r.price) }) : money.format(r.price) + " " + t(r.unit === "pair" ? "perPair" : "perPerson");
  const PIC = { private: "s2", plunge: "s1", evening: "s3", gift: "s2" };
  function renderCards() {
    $("cards").innerHTML = rows.map((r, i) => `<li class="card c${i + 1}">
        <h3>${esc(L(r.name))}</h3>
        <p class="card-line">${esc(L(r.line))}</p>
        <p class="card-dur">${esc(L(r.duration))}</p>
        <p class="card-price"><bdi>${esc(price(r))}</bdi></p>
        <button class="card-more" type="button" data-slug="${esc(r.slug)}" aria-haspopup="dialog" aria-label="${esc(t("detailsAria", { n: L(r.name) }))}">${esc(t("details"))}</button>
      </li>`).join("");
    fillSess();
  }
  function fillSess() {
    const s = $("fSess"), v = s.value;
    s.innerHTML = rows.map((r) => `<option value="${esc(r.slug)}">${esc(L(r.name))}</option>`).join("");
    if (v) s.value = v;
  }
  renderCards();

  // live rows from kivi.sessions (public read of available rows); the data.js copy stays if the table is not there yet
  const DB = window.DB;
  fetch(`${DB.url}/rest/v1/sessions?select=*&available=eq.true&order=sort`, { headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Accept-Profile": DB.schema } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (Array.isArray(d) && d.length) { rows = d; renderCards(); } })
    .catch(() => {});

  // ---------- the dialog: aria-modal, focus trap, Esc, focus back to the card's button ----------
  const dlg = $("dlg");
  let opener = null, current = null;
  function openDlg(slug, btn) {
    const r = rows.find((x) => x.slug === slug); if (!r) return;
    current = r; opener = btn;
    $("dlgTitle").textContent = L(r.name);
    $("dlgLine").textContent = L(r.line);
    const steps = (r.included && (r.included[I.lang] || r.included.en)) || [];
    $("dlgSteps").innerHTML = steps.map((s) => `<li>${esc(s)}</li>`).join("");
    $("dlgDur").textContent = L(r.duration);
    $("dlgPrice").innerHTML = `<bdi>${esc(price(r))}</bdi>`;
    const pic = PIC[r.slug] || "s2", m = $("dlgMedia");
    m.className = "dlg-media photo p-" + pic;
    m.innerHTML = `<img src="img/${pic}-1920.webp" srcset="img/${pic}-1920.webp 1920w, img/${pic}-3840.webp 3840w" sizes="(max-width: 760px) 100vw, 480px" alt="" width="3840" height="2160" decoding="async" />`;
    dlg.showModal();
    html.classList.add("dlg-open");
    $("dlgClose").focus();
  }
  function focusables() { return [...dlg.querySelectorAll("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.disabled && el.offsetParent !== null); }
  dlg.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = focusables(); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  let afterClose = null;
  dlg.addEventListener("close", () => {
    html.classList.remove("dlg-open");
    const fn = afterClose; afterClose = null;
    if (fn) fn(); else if (opener) opener.focus();
  });
  $("dlgClose").onclick = () => dlg.close();
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // a click on the backdrop
  $("cards").addEventListener("click", (e) => { const b = e.target.closest(".card-more"); if (b) openDlg(b.dataset.slug, b); });
  $("dlgBook").onclick = () => {
    const slug = current && current.slug;
    afterClose = () => {
      if (slug) $("fSess").value = slug;
      $("book").scrollIntoView({ behavior: html.dataset.motion === "off" ? "auto" : "smooth", block: "start" });
      $("fSess").focus({ preventScroll: true });
    };
    dlg.close();
  };

  // ---------- booking form → kivi.bookings (anon insert only) ----------
  $("consentLabel").innerHTML = esc(t("fConsent")).replace("{privacy}", `<a href="privacy.html">${esc(t("privacyLink"))}</a>`);
  const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  $("fDate").min = today.toISOString().slice(0, 10);
  const form = $("form"), st = $("fStatus");
  function fieldErr(input, errId, msg) { input.setAttribute("aria-invalid", msg ? "true" : "false"); $(errId).textContent = msg || ""; return !msg; }
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    st.textContent = ""; st.className = "status";
    const nameV = $("fName").value.trim(), email = $("fEmail").value.trim();
    const ok = [
      fieldErr($("fName"), "eName", nameV ? "" : t("fReq")),
      fieldErr($("fEmail"), "eEmail", !email ? t("fReq") : /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? "" : t("fBadEmail")),
      fieldErr($("fDate"), "eDate", $("fDate").value ? "" : t("fReq")),
      fieldErr($("fConsent"), "eConsent", $("fConsent").checked ? "" : t("fNeedConsent")),
    ];
    if (ok.includes(false)) { form.querySelector('[aria-invalid="true"]').focus(); return; }
    const btn = $("fSend"); btn.disabled = true; btn.textContent = t("fSending");
    try {
      const r = await fetch(`${DB.url}/rest/v1/bookings`, {
        method: "POST",
        headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Content-Profile": DB.schema, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({
          name: nameV, email, session: $("fSess").value || null, date: $("fDate").value,
          slot: $("fSlot").value, guests: +$("fGuests").value,
          note: $("fNote").value.trim() || null, consent: true, lang: I.lang,
        }),
      });
      if (!r.ok) throw new Error(r.status);
      form.reset(); st.textContent = t("fOk"); st.classList.add("ok");
    } catch (err) {
      st.textContent = t("fErr"); st.classList.add("bad");
    } finally { btn.disabled = false; btn.textContent = t("fSend"); }
  });
})();
