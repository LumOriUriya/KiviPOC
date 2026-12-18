// KIVI scroll film: one continuous arrival. A pinned canvas scrubbed by scroll, one rAF loop, a 4K still at each of the three holds.
// Timeline: hold 1 (the frosted door in the snow), clip k1 (the door opens, you walk in), hold 2 (cedar room), clip k2 (push to the stove), hold 3 (water on the stones).
(function () {
  const F = window.FILM, I = window.I18N, html = document.documentElement;
  const root = document.getElementById("film"), stage = document.getElementById("stage");
  const cv = document.getElementById("frames"), ctx = cv.getContext("2d", { alpha: false });
  const stills = [...root.querySelectorAll(".still")], texts = [...root.querySelectorAll(".stxt")];
  const holdCta = document.getElementById("holdCta");
  const N = F.frames, CL = ["k1", "k2"];
  const portrait = matchMedia("(max-aspect-ratio: 1/1)");
  let kind = portrait.matches ? "m" : "d";
  // frames live in sprite atlases: 8 frames per webp (4 x 2), 16 requests per clip (GitHub Pages 503s on bursts of tiny files).
  // Atlases are fetched as compressed blobs and decoded off the main thread (createImageBitmap) only within ±2 atlases
  // of the playhead, so scrubbing never waits on a big decode and memory stays bounded.
  const PER = 8, COLS = 4, NA = Math.ceil(N / PER), FW = { d: 1920, m: 608 }, FH = 1080, WIN = 2;
  const blobs = { d: { k1: [], k2: [] }, m: { k1: [], k2: [] } };
  const bmps = { d: { k1: [], k2: [] }, m: { k1: [], k2: [] } };
  const pad = (n) => String(n).padStart(3, "0");
  const url = (k, c, a) => `film/${k}/${c}_a${String(a).padStart(2, "0")}.webp`;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

  // ---------- loading: k1 first (drives the 0-100 loader), then the stills and k2; after window.load ----------
  const ldN = document.getElementById("ldN"), ldBar = document.getElementById("ldBar"), loader = document.getElementById("loader");
  let queue = [], active = 0, gen = 0, k1Done = 0, p2kind = "", started = false;
  async function fetchAtlas(k, c, a) {
    for (let t = 0; t < 4; t++) {
      try { const r = await fetch(url(k, c, a) + (t ? "?r=" + t : ""), { cache: "force-cache" }); if (r.ok) return await r.blob(); } catch (e) {}
      await new Promise((r) => setTimeout(r, 600 * (t + 1))); // a transient 503 gets retried
    }
    return null;
  }
  function pump() {
    while (active < 3 && queue.length) {
      const q = queue.shift();
      if (blobs[q.k][q.c][q.a]) continue;
      active++;
      fetchAtlas(q.k, q.c, q.a).then((bl) => {
        active--;
        if (bl) blobs[q.k][q.c][q.a] = bl;
        if (q.c === "k1" && q.k === kind) { k1Done++; progress(); }
        want(); pump();
      });
    }
  }
  function progress() {
    const p = Math.min(100, Math.round((k1Done / NA) * 100));
    ldN.textContent = pad(p); ldBar.style.width = p + "%";
    if (p >= 100 && p2kind !== kind) {
      p2kind = kind; loader.classList.add("done");
      (window.requestIdleCallback || ((fn) => setTimeout(fn, 200)))(() => phase2(), { timeout: 1200 });
    }
  }
  function phase1() {
    if (!started) return;
    gen++; queue = []; k1Done = 0;
    const order = [0, NA - 1, ...Array.from({ length: NA }, (_, i) => i).filter((i) => i && i !== NA - 1)];
    for (const a of order) { if (blobs[kind].k1[a]) k1Done++; else queue.push({ k: kind, c: "k1", a }); }
    progress(); pump();
  }
  function phase2() {
    loadStills();
    const order = [NA - 1, ...Array.from({ length: NA - 1 }, (_, i) => i)];
    for (const a of order) if (!blobs[kind].k2[a]) queue.push({ k: kind, c: "k2", a });
    pump();
  }
  // decode the atlases within ±WIN of the playhead (plus the touching end of the other clip); release the rest
  let head = { c: "k1", f: 1 };
  function want() {
    const keep = new Set(), ac = ((head.f - 1) / PER) | 0;
    for (let a = ac - WIN; a <= ac + WIN; a++) if (a >= 0 && a < NA) keep.add(head.c + a);
    if (head.c === "k2" && ac <= WIN) keep.add("k1" + (NA - 1)); // k2 starts where k1 ended
    if (head.c === "k1" && ac >= NA - 1 - WIN) keep.add("k2" + 0);
    for (const c of ["k1", "k2"]) for (let a = 0; a < NA; a++) {
      const B = bmps[kind][c];
      if (keep.has(c + a)) {
        if (!B[a] && blobs[kind][c][a]) {
          B[a] = "busy"; const k = kind;
          createImageBitmap(blobs[k][c][a]).then((bm) => { if (bmps[k][c][a] === "busy") { bmps[k][c][a] = bm; lastKey = ""; } else bm.close(); }, () => (bmps[k][c][a] = null));
        }
      } else if (B[a]) { if (B[a] !== "busy") B[a].close(); B[a] = null; }
    }
  }

  // ---------- the 4K stills (d1 is in the HTML for LCP; d2 and d3 are set once k1 has loaded) ----------
  let stillsSet = false;
  function loadStills() {
    stillsSet = true;
    stills.forEach((p, i) => {
      if (i === 0) return;
      const n = i + 1, im = p.querySelector("img");
      im.srcset = kind === "m" ? `img/s${n}-m720.webp 720w, img/s${n}-m1215.webp 1215w` : `img/s${n}-1920.webp 1920w, img/s${n}-3840.webp 3840w`;
      im.src = kind === "m" ? `img/s${n}-m1215.webp` : `img/s${n}-1920.webp`;
      // decode now, not on first paint, so the hold still is ready the moment its hold begins
      p.dataset.ready = "0"; (im.decode ? im.decode() : Promise.resolve()).then(() => (p.dataset.ready = "1"), () => {});
    });
    placeBox();
  }

  // ---------- the picture box: 16:9 cover (desktop) or 9:16 cover (phone); stills and frames share it ----------
  let vw = 0, vh = 0, dpr = 1, box = { x: 0, y: 0, w: 1, h: 1 }, lastKey = "";
  function placeBox() {
    const ar = kind === "m" ? 9 / 16 : 16 / 9;
    const w = Math.max(vw, vh * ar), h = w / ar;
    box = { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
    stills.forEach((p) => {
      Object.assign(p.style, { left: box.x + "px", top: box.y + "px", width: box.w + "px", height: box.h + "px", right: "auto", bottom: "auto" }); // right: auto, or RTL ignores left
      p.querySelector("img").sizes = Math.round(box.w) + "px";
      p.querySelectorAll("source").forEach((s) => (s.sizes = Math.round(box.w) + "px"));
    });
  }
  function size() {
    vw = stage.clientWidth; vh = stage.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, kind === "m" ? 3 : 2);
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#0E1622"; ctx.fillRect(0, 0, cv.width, cv.height);
    lastKey = ""; placeBox(); layout();
  }
  // the frame itself if its atlas is decoded, else the nearest decoded frame (or the other clip's touching frame)
  const ready = (c, a) => { const x = bmps[kind][c][a]; return x && x !== "busy"; };
  function nearest(c, f) {
    for (let d = 0; d < N; d++) { if (f - d >= 1 && ready(c, ((f - d - 1) / PER) | 0)) return [c, f - d]; if (f + d <= N && ready(c, ((f + d - 1) / PER) | 0)) return [c, f + d]; }
    if (c === "k2" && ready("k1", NA - 1)) return ["k1", N];
    if (c === "k1" && ready("k2", 0)) return ["k2", 1];
    return null;
  }
  let drawn = "";
  function draw(c, f) {
    if (head.c !== c || (((head.f - 1) / PER) | 0) !== (((f - 1) / PER) | 0)) { head = { c, f }; want(); } else head.f = f;
    const hit = nearest(c, f); if (!hit) return;
    const [cc, ff] = hit, key = kind + cc + ff + "_" + vw + "x" + vh;
    if (key === lastKey) return;
    lastKey = key; drawn = cc + ":" + ff;
    const im = bmps[kind][cc][((ff - 1) / PER) | 0], j = (ff - 1) % PER, fw = FW[kind];
    ctx.drawImage(im, (j % COLS) * fw, ((j / COLS) | 0) * FH, fw, FH, box.x * dpr, box.y * dpr, box.w * dpr, box.h * dpr);
  }

  // ---------- timeline ----------
  let total = 1, holdPx = 1, clipPx = 1, top0 = 0;
  function layout() {
    top0 = root.getBoundingClientRect().top + window.scrollY;
    total = Math.max(1, root.offsetHeight - vh);
    holdPx = F.hold[kind] * vh; clipPx = Math.max(1, (total - 3 * holdPx) / 2);
    placeDots();
  }
  const holdStart = (k) => (k - 1) * (holdPx + clipPx);
  function locate(y) {
    let r = clamp(y, 0, total);
    for (let k = 1; k <= 3; k++) {
      if (r < holdPx || k === 3) return { hold: k, clip: 0, p: 0 };
      r -= holdPx;
      if (r < clipPx) return { hold: 0, clip: k, p: r / clipPx };
      r -= clipPx;
    }
  }

  // ---------- stage indicator: a thin line on the inline-end edge with 3 dots that jump to each hold ----------
  const dotsOl = root.querySelector(".dots ol"), railFill = document.getElementById("railFill");
  dotsOl.innerHTML = [1, 2, 3].map((k) => `<li><button type="button" data-k="${k}" aria-label="${I.t("stageN", { n: k, t: I.t("s" + k) }).replace(/"/g, "&quot;")}"></button></li>`).join("");
  const dotBtns = [...dotsOl.querySelectorAll("button")];
  function placeDots() {
    const h = dotsOl.clientHeight - 24;
    dotBtns.forEach((b, i) => { b.parentNode.style.top = 12 + ((holdStart(i + 1) + holdPx / 2) / total) * h + "px"; });
  }
  dotsOl.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    window.scrollTo({ top: top0 + holdStart(+b.dataset.k) + holdPx / 2, behavior: "smooth" });
  });

  // ---------- section colour: the page chrome goes from night blue (hold 1) to cedar (hold 3) as you enter ----------
  const NIGHT = [14, 22, 34], CEDAR = [42, 26, 16];
  let lastMix = -1;
  function chrome(y) {
    const m = Math.round(ss((y - holdPx) / Math.max(1, total - 2 * holdPx)) * 100) / 100;
    if (m === lastMix) return;
    lastMix = m;
    const c = NIGHT.map((v, i) => Math.round(v + (CEDAR[i] - v) * m));
    html.style.setProperty("--chrome", `rgb(${c.join(",")})`);
    html.style.setProperty("--mix", m);
  }

  // ---------- one rAF loop ----------
  let sy = -1, shownHold = -1, running = false;
  // ---------- the steam reveal at hold 3: a growing radial mask plus a lifting blur, driven per frame ----------
  const steamEl = root.querySelector(".stxt.steam"), reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let steamRaf = 0;
  function steam(on) {
    cancelAnimationFrame(steamRaf);
    const set = (st, sb) => { steamEl.style.setProperty("--st", st + "%"); steamEl.style.setProperty("--sb", sb + "px"); };
    if (!on) { set(0, 10); return; }
    if (reduce.matches) { set(180, 0); return; }
    const t0 = performance.now(), D = 2600;
    const ease = (x) => 1 - Math.pow(1 - x, 2);
    (function tick(now) {
      const x = clamp((now - t0) / D), e = ease(x);
      set(+(e * 180).toFixed(1), +(10 * (1 - ease(clamp((now - t0) / 2000)))).toFixed(2));
      if (x < 1) steamRaf = requestAnimationFrame(tick);
    })(t0);
  }
  function setHold(k) {
    if (k === shownHold) return;
    shownHold = k; stage.classList.toggle("moving", k === 0); if (k) stage.dataset.hold = k;
    stills.forEach((p, i) => p.classList.toggle("on", i + 1 === k));
    texts.forEach((x, i) => x.classList.toggle("on", i + 1 === k));
    steam(k === 3);
    holdCta.classList.toggle("on", k === 1);
    dotBtns.forEach((b, i) => (i + 1 === k ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
  }
  function render(y) {
    const cur = locate(y);
    let c, f;
    if (cur.hold) { c = cur.hold === 3 ? "k2" : "k1"; f = cur.hold === 1 ? 1 : N; setHold(cur.hold); }
    else { c = CL[cur.clip - 1]; f = 1 + Math.round(ss(cur.p) * (N - 1)); setHold(0); }
    draw(c, f);
    railFill.style.height = (clamp(y / total) * 100).toFixed(2) + "%";
    chrome(y);
  }
  function frame() {
    if (!running) return;
    const target = window.scrollY - top0;
    if (sy < 0) sy = target;
    sy += (target - sy) * 0.22;
    if (Math.abs(target - sy) < 0.5) sy = target;
    render(sy);
    requestAnimationFrame(frame);
  }
  function start() { if (running || html.dataset.motion === "off") return; running = true; sy = -1; requestAnimationFrame(frame); }
  function stop() { running = false; }
  new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) start(); else { stop(); chrome(clamp(window.scrollY - top0, 0, total)); } }), { rootMargin: "200px 0px" }).observe(root);

  function init() {
    if (html.dataset.motion === "off") return;
    size(); phase1();
    shownHold = -1; render(window.scrollY - top0);
  }
  let rt;
  window.addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (html.dataset.motion === "off") return;
      const k = portrait.matches ? "m" : "d";
      if (k !== kind) { kind = k; lastKey = ""; head = { c: "", f: 1 }; for (const kk of ["d", "m"]) for (const c of ["k1", "k2"]) bmps[kk][c].forEach((x, i) => { if (x && x !== "busy") x.close(); bmps[kk][c][i] = null; }); if (stillsSet) loadStills(); phase1(); }
      size(); shownHold = -1; render(window.scrollY - top0);
    }, 120);
  });
  // frames only after window.load, so the hero still (LCP) and the page come first
  function go() { started = true; if (html.dataset.motion !== "off") { layout(); phase1(); } }
  if (document.readyState === "complete") go(); else window.addEventListener("load", go);
  document.addEventListener("motionchange", () => { if (html.dataset.motion === "off") stop(); else { init(); start(); } });
  // test hook (read-only): where each hold and clip sits, for screenshots
  window.KIVI_FILM = { holds: () => [1, 2, 3].map((k) => ({ k, s: top0 + holdStart(k), len: holdPx })), clipPx: () => clipPx, drawn: () => drawn, kind: () => kind, loaded: () => p2kind === kind && blobs[kind].k2.filter(Boolean).length === NA, stillReady: (k) => k === 1 || stills[k - 1].dataset.ready === "1" };
  init();
})();
