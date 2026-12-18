// KIVI admin: Google sign-in (LumOriUriya only), edit sessions (kivi.sessions), read bookings (kivi.bookings).
(function () {
  const ADMIN_EMAIL = "lumoriuriya@gmail.com";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  if (!window.supabase) { $("loginView").hidden = false; $("loginMsg").textContent = "לא ניתן לטעון את רכיב ההתחברות. נסו לרענן."; return; }
  const sb = window.supabase.createClient(window.DB.url, window.DB.key);
  const treat = () => sb.schema(window.DB.schema).from("sessions");
  const appts = () => sb.schema(window.DB.schema).from("bookings");
  const nf = new Intl.NumberFormat("he-IL");
  const LANGS = ["he", "en", "ru", "ar"];
  let rows = [], editing = null;
  function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2400); }

  // ---------- auth (same flow as the sibling sites) ----------
  async function route() {
    const { data } = await sb.auth.getSession();
    const email = data.session?.user?.email?.toLowerCase();
    if (email && email !== ADMIN_EMAIL) { await sb.auth.signOut(); $("loginMsg").textContent = `${email} לא מורשה לניהול האתר.`; return route(); }
    $("loginView").hidden = !!email; $("appView").hidden = !email;
    if (email) loadTreat();
  }
  $("googleBtn").onclick = async () => {
    $("loginMsg").textContent = "";
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { login_hint: ADMIN_EMAIL, prompt: "select_account" } } });
    if (error) $("loginMsg").textContent = error.message;
  };
  $("logoutBtn").onclick = async () => { await sb.auth.signOut(); route(); };

  // ---------- tabs ----------
  document.querySelector(".tabs").onclick = (e) => {
    const b = e.target.closest(".tab"); if (!b) return;
    document.querySelectorAll(".tab").forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
    $("treatPane").hidden = b.dataset.tab !== "treat"; $("apptsPane").hidden = b.dataset.tab !== "appts";
    b.dataset.tab === "appts" ? loadAppts() : loadTreat();
  };

  // ---------- treatments ----------
  async function loadTreat() {
    $("treatBody").innerHTML = `<tr><td colspan="5">טוען…</td></tr>`;
    const { data, error } = await treat().select("*").order("sort");
    if (error) { $("treatNote").textContent = "הטבלה עוד לא קיימת: צריך להריץ את supabase/setup.sql ולהוסיף את kivi ל-Exposed schemas."; $("treatBody").innerHTML = ""; return; }
    rows = data; $("treatNote").textContent = `${rows.length} מפגשים. השינויים מופיעים באתר מיד.`;
    $("treatBody").innerHTML = rows.map((r) => `<tr>
      <td>${esc(r.name?.he || r.slug)}</td><td><bdi>${nf.format(r.price)}</bdi></td><td>${r.sort}</td><td>${r.available ? "כן" : "מוסתר"}</td>
      <td><button class="btn btn-line sm" type="button" data-slug="${esc(r.slug)}">עריכה<span class="sr"> ${esc(r.name?.he || r.slug)}</span></button></td></tr>`).join("");
  }
  $("treatBody").onclick = (e) => { const b = e.target.closest("button[data-slug]"); if (b) openEdit(rows.find((r) => r.slug === b.dataset.slug)); };
  function openEdit(r) {
    editing = r;
    LANGS.forEach((l) => { $("n_" + l).value = r.name?.[l] || ""; $("l_" + l).value = r.line?.[l] || ""; });
    $("f_price").value = r.price; $("f_sort").value = r.sort; $("f_available").checked = !!r.available;
    $("editMsg").textContent = ""; $("editDlg").showModal();
  }
  $("cancelBtn").onclick = () => $("editDlg").close();
  $("editForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("saveBtn"); btn.disabled = true; $("editMsg").textContent = "";
    try {
      const rec = { name: {}, line: {}, price: Math.round(+$("f_price").value || 0), sort: Math.round(+$("f_sort").value || 0), available: $("f_available").checked, updated_at: new Date().toISOString() };
      LANGS.forEach((l) => { const n = $("n_" + l).value.trim(), d = $("l_" + l).value.trim(); if (n) rec.name[l] = n; if (d) rec.line[l] = d; });
      const { error } = await treat().update(rec).eq("slug", editing.slug);
      if (error) throw error;
      $("editDlg").close(); toast("נשמר. מופיע באתר."); loadTreat();
    } catch (err) { $("editMsg").textContent = err.message || String(err); } finally { btn.disabled = false; }
  };

  // ---------- appointments (read + delete) ----------
  async function loadAppts() {
    $("apptsBody").innerHTML = `<tr><td colspan="10">טוען…</td></tr>`;
    const { data, error } = await appts().select("*").order("created_at", { ascending: false }).limit(500);
    if (error) { $("apptsNote").textContent = "לא ניתן לקרוא בקשות: " + error.message; $("apptsBody").innerHTML = ""; return; }
    $("apptsNote").textContent = data.length ? `${data.length} הזמנות, החדשות למעלה.` : "אין עדיין הזמנות.";
    $("apptsBody").innerHTML = data.map((r) => `<tr>
      <td><bdi>${new Date(r.created_at).toLocaleString("he-IL")}</bdi></td><td>${esc(r.name)}</td>
      <td><a href="mailto:${esc(r.email)}" dir="ltr">${esc(r.email)}</a></td><td>${esc(r.session || "")}</td><td><bdi>${esc(r.date || "")}</bdi></td>
      <td><bdi>${esc(r.slot || "")}</bdi></td><td>${esc(r.guests || "")}</td><td class="msgcell">${esc(r.note || "")}</td><td>${esc(r.lang || "")}</td>
      <td><button class="btn btn-danger sm" type="button" data-id="${r.id}">מחיקה<span class="sr"> של הבקשה מ${esc(r.name)}</span></button></td></tr>`).join("");
  }
  $("apptsBody").onclick = async (e) => {
    const b = e.target.closest("button[data-id]"); if (!b || !confirm("למחוק את הבקשה?")) return;
    const { error } = await appts().delete().eq("id", +b.dataset.id);
    if (error) toast(error.message); else { toast("נמחק"); loadAppts(); }
  };

  sb.auth.onAuthStateChange(() => {});
  route();
})();
