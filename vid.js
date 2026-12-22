// Plain videos (2026-12-22). Every moving picture is an ordinary muted looping <video>; nothing follows the scroll position.
// - The hero autoplays. Every other video has preload="none": one shared observer, a screen ahead (rootMargin 100%),
//   switches it to preload="auto", so it is buffered before the visitor arrives.
// - A second observer plays a video while it is on screen and pauses it when it leaves. play() is called only once the
//   video can play through (readyState >= 3), so it never starts on an empty buffer.
// - Motion off (the site switch, or prefers-reduced-motion by default): nothing autoplays; the posters show.
(function () {
  const html = document.documentElement;
  const vids = [...document.querySelectorAll("video.pv")];
  const off = () => html.dataset.motion === "off";
  vids.forEach((v) => { if (!v.poster && window.VPOSTER) window.VPOSTER(v); });
  const warm = (v) => { if (v.preload !== "auto") { v.preload = "auto"; if (v.readyState === 0) v.load(); } };
  const go = (v) => {
    if (off() || !v._in) return;
    if (v.readyState >= 3) { if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } }
    else { v._want = true; warm(v); }
  };
  vids.forEach((v) => v.addEventListener("canplay", () => { if (v._want) { v._want = false; go(v); } }));
  const ahead = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting && !off()) { warm(e.target); ahead.unobserve(e.target); }
  }), { rootMargin: "100% 0px" });
  const seen = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target; v._in = e.isIntersecting;
    if (v._in) go(v); else { v._want = false; if (!v.paused) v.pause(); }
  }), { threshold: 0.01 });
  vids.forEach((v) => { if (!v.autoplay) ahead.observe(v); seen.observe(v); });
  document.addEventListener("motionchange", () => {
    if (off()) vids.forEach((v) => { v._want = false; v.pause(); });
    else vids.forEach((v) => { if (v._in) go(v); else if (!v.autoplay) ahead.observe(v); });
  });
  window.PLAINVIDEO = { list: () => vids.map((v) => ({ src: (v.currentSrc || "").split("/").pop(), rs: v.readyState, paused: v.paused, t: +v.currentTime.toFixed(2) })) };
})();
