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
  function motionUi() {
    mb.textContent = t(html.dataset.motion === "off" ? "motionOn" : "motionOff");
  }
  mb.onclick = () => {
    html.dataset.motion = html.dataset.motion === "off" ? "on" : "off";
    try { localStorage.setItem("siteMotion", html.dataset.motion); } catch (e) {}
    motionUi(); hdrState(); document.dispatchEvent(new Event("motionchange"));
  };
  motionUi();

  // ---------- the film chapters (plain videos, vid.js plays them): stage rail, chrome colour, steam headline ----------
  (function () {
    const dots = $("dots"), railFill = $("railFill"), holds = [...film.querySelectorAll(".hold")];
    const ol = dots.querySelector("ol");
    ol.innerHTML = holds.map((h) => { const k = h.dataset.k; return `<li><button type="button" data-k="${k}" aria-label="${esc(t("stageN", { n: k, t: t("s" + k) }))}"></button></li>`; }).join("");
    const btns = [...ol.querySelectorAll("button")];
    const clamp = (v) => Math.min(1, Math.max(0, v));
    // each dot sits on the rail where its chapter's middle sits in the film; the rail fills with the scroll through the film
    function place() {
      const H = film.offsetHeight, h = ol.clientHeight - 24;
      btns.forEach((b, i) => (b.parentNode.style.top = 12 + ((holds[i].offsetTop + holds[i].offsetHeight / 2) / H) * h + "px"));
    }
    function fill() {
      const r = film.getBoundingClientRect();
      railFill.style.height = (clamp((innerHeight / 2 - r.top) / r.height) * 100).toFixed(1) + "%";
    }
    place(); fill();
    addEventListener("resize", place); addEventListener("scroll", fill, { passive: true });
    ol.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $("ch" + b.dataset.k).scrollIntoView({ behavior: html.dataset.motion === "off" ? "auto" : "smooth", block: "start" });
    });
    new IntersectionObserver((es) => es.forEach((e) => dots.classList.toggle("on", e.isIntersecting)), { rootMargin: "-45% 0px -45% 0px" }).observe(film);
    // the steam reveal: a growing radial mask plus a lifting blur, once each time hold 3 arrives
    const steamEl = film.querySelector(".ch-t.steam");
    let raf = 0;
    function steam() {
      cancelAnimationFrame(raf);
      const set = (st, sb) => { steamEl.style.setProperty("--st", st + "%"); steamEl.style.setProperty("--sb", sb + "px"); };
      if (html.dataset.motion === "off") { set(180, 0); return; }
      const t0 = performance.now(), D = 2600, ease = (x) => 1 - Math.pow(1 - x, 2);
      (function tick(now) {
        const x = clamp((now - t0) / D);
        set(+(ease(x) * 180).toFixed(1), +(10 * (1 - ease(clamp((now - t0) / 2000)))).toFixed(2));
        if (x < 1) raf = requestAnimationFrame(tick);
      })(t0);
    }
    const NIGHT = "#0E1622", CEDAR = "#2A1A10";
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const k = e.target.dataset.k;
      btns.forEach((b) => (b.dataset.k === k ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
      html.style.setProperty("--chrome", k === "1" ? NIGHT : CEDAR);
      if (k === "3") steam();
    }), { rootMargin: "-40% 0px -40% 0px" });
    holds.forEach((h) => io.observe(h));
    // above the film (top of page) the chrome is night; after it, it stays cedar
  })();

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
