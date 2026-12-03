/* Masterclass front-end: lecture player (chapters, speed, captions, next episode), watch progress,
   "continue where you left off", trailer modal. Data: window.GEO_VIDEOS (assets/data/videos-data.js). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const V = window.GEO_VIDEOS || {};
  const WKEY = "geocourse.v1.watch", LKEY = "geocourse.v1.last", SKEY = "geocourse.v1.speed";
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const mmss = t => { t = Math.max(0, Math.round(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };

  // ---------- watch progress on landing / anywhere ----------
  function refreshWatch() {
    const w = get(WKEY, {});
    $$("[data-watch]").forEach(el => {
      const id = el.dataset.watch, v = V[id]; if (!v) return;
      const pct = Math.min(100, Math.round(100 * (w[id] || 0) / v.duration));
      const bar = el.querySelector("i"); if (bar) bar.style.width = pct + "%";
      const lbl = document.querySelector(`[data-watch-label="${id}"]`); if (lbl) lbl.textContent = pct >= 95 ? "Watched" : pct ? `${pct}% watched` : "Not started";
    });
  }
  refreshWatch();

  // ---------- continue where you left off ----------
  const cc = $(".continue-card");
  if (cc) {
    const last = get(LKEY, null);
    if (last && last.url) {
      const v = V[last.video] || {};
      cc.querySelector("a.btn").href = last.url + (last.t > 5 ? `#t=${Math.floor(last.t)}` : "");
      cc.querySelector(".t b").textContent = last.title || "Your last episode";
      cc.querySelector(".t span").textContent = last.t > 5 ? `Resume at ${mmss(last.t)}${v.duration ? " of " + mmss(v.duration) : ""}` : "Pick up where you stopped";
      if (v.poster) cc.querySelector("img").src = v.poster;
      cc.classList.add("show");
      const start = $("#start-btn"); if (start) { start.textContent = "▶ Continue watching"; start.href = cc.querySelector("a.btn").href; }
    }
  }

  // ---------- trailer modal ----------
  const modal = $("#trailer-modal");
  if (modal) {
    const mv = modal.querySelector("video");
    $$("[data-open-trailer]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); modal.classList.add("open"); mv.currentTime = 0; mv.play().catch(() => { }); }));
    const close = () => { modal.classList.remove("open"); mv.pause(); };
    modal.querySelector(".x").addEventListener("click", close);
    modal.addEventListener("click", e => { if (e.target === modal) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  }

  // ---------- lecture player ----------
  const wrap = $(".player-wrap");
  if (!wrap) return;
  const id = wrap.dataset.video, meta = V[id] || {}, video = wrap.querySelector("video");
  if (!video) return;
  const lis = $$(".chapters li", wrap);
  const speed = $(".speed", wrap);
  const sp = get(SKEY, 1);
  if (speed) { speed.value = String(sp); video.playbackRate = sp; video.addEventListener("loadedmetadata", () => { video.playbackRate = Number(speed.value); });
    speed.addEventListener("change", () => { video.playbackRate = Number(speed.value); put(SKEY, Number(speed.value)); }); }
  const ccBtn = $(".cc-toggle", wrap);
  function ccState() { const tr = video.textTracks && Array.from(video.textTracks).find(t => t.kind === "captions" || t.kind === "subtitles"); return tr; }
  if (ccBtn) ccBtn.addEventListener("click", () => { const tr = ccState(); if (!tr) return; tr.mode = tr.mode === "showing" ? "hidden" : "showing"; ccBtn.textContent = tr.mode === "showing" ? "CC on" : "CC off"; });
  lis.forEach(li => li.addEventListener("click", e => {
    if (e.target.tagName === "A") return;
    video.currentTime = Number(li.dataset.t); video.play().catch(() => { });
  }));
  // resume: #t=123 or stored position
  const w = get(WKEY, {}), last = get(LKEY, {});
  const mt = location.hash.match(/^#t=(\d+)/);
  const resumeAt = mt ? Number(mt[1]) : (last.video === id && last.t > 5 && last.t < (meta.duration || 1e9) - 10 ? last.t : 0);
  if (resumeAt) video.addEventListener("loadedmetadata", () => { video.currentTime = resumeAt; }, { once: true });
  const title = document.title.replace(/ · Geotechnical Engineering Masterclass$/, "");
  put(LKEY, Object.assign({}, last.video === id ? last : {}, { url: location.pathname.split("/").pop(), title, video: id, ts: Date.now(), t: resumeAt || (last.video === id ? last.t : 0) }));
  let lastSave = 0;
  const wb = $(".watchbar i", wrap.parentElement), wl = $(".watchbar span", wrap.parentElement);
  function paint() {
    const W = get(WKEY, {}), mx = W[id] || 0, pct = meta.duration ? Math.min(100, Math.round(100 * mx / meta.duration)) : 0;
    if (wb) wb.style.width = pct + "%"; if (wl) wl.textContent = pct >= 95 ? "Episode watched" : `${pct}% watched`;
    lis.forEach(li => li.classList.toggle("seen", Number(li.dataset.t) <= mx));
  }
  paint();
  video.addEventListener("timeupdate", () => {
    const t = video.currentTime;
    let cur = null; lis.forEach(li => { if (Number(li.dataset.t) <= t + 0.2) cur = li; }); lis.forEach(li => li.classList.toggle("on", li === cur));
    if (Date.now() - lastSave > 2000) {
      lastSave = Date.now();
      const W = get(WKEY, {}); W[id] = Math.max(W[id] || 0, t); put(WKEY, W);
      put(LKEY, { url: location.pathname.split("/").pop(), title, video: id, ts: Date.now(), t });
      paint();
    }
  });
  const end = $(".endcard", wrap);
  video.addEventListener("ended", () => {
    const W = get(WKEY, {}); W[id] = meta.duration || video.duration; put(WKEY, W); paint();
    put(LKEY, { url: (end && end.dataset.next) || location.pathname.split("/").pop(), title: (end && end.dataset.nextTitle) || title, video: (end && end.dataset.nextVideo) || id, ts: Date.now(), t: 0 });
    if (end) end.classList.add("show");
  });
  video.addEventListener("play", () => { if (end) end.classList.remove("show"); });
  document.addEventListener("keydown", e => {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) return;
    if (e.key === "k") { video.paused ? video.play().catch(() => { }) : video.pause(); }
    if (e.key === "j") video.currentTime -= 10; if (e.key === "l") video.currentTime += 10;
  });
})();
