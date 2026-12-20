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
  const PER = 8, COLS = 4, NA = Math.ceil(N / PER), FW = { d: 1920, m: 608 }, FH = 1080, CUT = false, layers = stills;
  // decode ahead: phones keep the whole clip decoded (small atlases); desktop +-4 atlases (a 7680x2160 bitmap is 66 MB)
  const WIN = () => (kind === "m" ? NA : 4);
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
      (window.requestIdleCallback || ((fn) => setTimeout(fn, 200)))(() => { phase2(); preloadLoops(); }, { timeout: 1200 });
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
    for (let a = ac - WIN(); a <= ac + WIN(); a++) if (a >= 0 && a < NA) keep.add(head.c + a);
    if (head.c === "k2" && ac <= WIN()) keep.add("k1" + (NA - 1)); // k2 starts where k1 ended
    if (head.c === "k1" && ac >= NA - 1 - WIN()) keep.add("k2" + 0);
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

  // ---------- living hold loops (2026-12-19): the scene never freezes at a hold ----------
  // film/loop/v<k>-<d|m>.mp4 is drawn on a canvas over the hold still
  // (KIVI has no cut-outs: plain mp4, CUT = false, one canvas inside each still).
  // The loop's first frame is the frame the scrub arrives on, so the still -> video crossfade shows no jump.
  // The 4K still and cut-out stay underneath as poster/fallback (no WebGL, video error, reduced motion).
  const VS = "attribute vec2 p;varying vec2 uv;void main(){uv=vec2((p.x+1.)*.5,(1.-p.y)*.25);gl_Position=vec4(p,0.,1.);}";
  const FS = "precision mediump float;uniform sampler2D t;varying vec2 uv;void main(){vec3 c=texture2D(t,uv).rgb;float a=texture2D(t,uv+vec2(0.,.5)).r;gl_FragColor=vec4(c*a,a);}";
  function glInit(cnv) {
    const gl = cnv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
    gl.clearColor(0, 0, 0, 0);
    return gl;
  }
  const loops = layers.map((l, i) => {
    const b = document.createElement("canvas"), c = document.createElement("canvas");
    b.className = "lv lvb"; c.className = "lv lvc";
    l.appendChild(b);
    return { k: i + 1, l, b, c, bx: b.getContext("2d", { alpha: false }), gl: CUT ? undefined : null, v: null, src: "", t: -1, frames: 0 };
  });
  function loopSrc(o) {
    // hold 1 (the hero) plays the whole film as one continuous video: snowy door → into the cedar room → steam on the stones, looping back
    const src = o.k === 1 ? `film/loop/hero-${kind}.mp4?v=1` : `film/loop/v${o.k}-${kind}.mp4?v=r3`;
    if (o.src === src) return;
    if (!o.v) {
      const v = (o.v = document.createElement("video"));
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
      v.addEventListener("error", () => (o.bad = true));
      if (o.k === 1) { v.dataset.hero = "1"; (window.HERO_VIDEOS = window.HERO_VIDEOS || []).push(v); }
    }
    o.src = src; o.v.src = src; o.t = -1; o.l.classList.remove("live"); o.v.load();
  }
  function paint(o) {
    const v = o.v, w = v.videoWidth, h = CUT ? v.videoHeight / 2 : v.videoHeight;
    if (!w) return;
    if (o.b.width !== w || o.b.height !== h) { o.b.width = o.c.width = w; o.b.height = o.c.height = h; }
    o.bx.drawImage(v, 0, 0, w, h, 0, 0, w, h);
    if (o.gl === undefined) o.gl = glInit(o.c);
    if (o.gl) {
      const gl = o.gl; gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (CUT) return;
    o.frames++;
    if (!o.l.classList.contains("live")) o.l.classList.add("live");
  }
  let playing = 0;
  function tickLoops(on) {
    loops.forEach((o) => {
      if (o.k === on) {
        clearTimeout(o.off);
        loopSrc(o);
        if (o.bad) return;
        if (playing !== on) { playing = on; try { o.v.currentTime = 0; } catch (e) {} o.t = -1; }
        if (o.v.paused && o.v.readyState >= 2) o.v.play().catch(() => {});
        if (o.v.readyState >= 2 && o.v.currentTime !== o.t) { o.t = o.v.currentTime; paint(o); }
      } else {
        if (o.v && !o.v.paused) o.v.pause();
        // off: drop the live canvases once the layer has faded, so the next entry starts from the still again
        if (o.l.classList.contains("live") && !o.off) o.off = setTimeout(() => { o.off = 0; if (playing !== o.k) o.l.classList.remove("live"); }, 500);
      }
    });
    if (!on) playing = 0;
  }
  // every loop loads once the first clip is in (they are small)
  function preloadLoops() { loops.forEach((o) => loopSrc(o)); }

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
  let sy = -1, shownHold = -1, running = false, lastT = 0;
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
    tickLoops(cur.hold);
    railFill.style.height = (clamp(y / total) * 100).toFixed(2) + "%";
    chrome(y);
  }
  function frame() {
    if (!running) return;
    const target = window.scrollY - top0;
    if (sy < 0) sy = target;
    // time-based glide: the playhead eases toward the scroll target at the same speed at any frame rate,
    // so a wheel notch becomes a short glide through the frames, never a jump
    const now = performance.now(), dt = Math.min(64, now - (lastT || now)); lastT = now;
    sy += (target - sy) * (1 - Math.exp(-dt / 120));
    if (Math.abs(target - sy) < 0.5) sy = target;
    render(sy);
    requestAnimationFrame(frame);
  }
  function start() { if (running || html.dataset.motion === "off") return; running = true; sy = -1; requestAnimationFrame(frame); }
  function stop() { running = false; lastT = 0; loops.forEach((o) => o.v && o.v.pause()); playing = 0; }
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
  window.KIVI_FILM = { segs: () => [1, 2, 3].map((k) => ({ t: "hold", k, s: top0 + holdStart(k), len: holdPx })), loops: () => loops.map((o) => ({ k: o.k, src: o.src, live: o.l.classList.contains("live"), t: o.v ? +o.v.currentTime.toFixed(2) : -1, paused: o.v ? o.v.paused : true, frames: o.frames })), holds: () => [1, 2, 3].map((k) => ({ k, s: top0 + holdStart(k), len: holdPx })), clipPx: () => clipPx, drawn: () => drawn, kind: () => kind, loaded: () => p2kind === kind && blobs[kind].k2.filter(Boolean).length === NA, stillReady: (k) => k === 1 || stills[k - 1].dataset.ready === "1" };
  init();
})();
