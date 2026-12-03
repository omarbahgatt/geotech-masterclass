/* Geotech course front-end: navigation, search, progress tracking, quizzes, calculators. No build step. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const KEY = "geocourse.v1.done";

  // ---------- sidebar ----------
  const mb = $(".menu-btn"), sb = $(".sidebar");
  if (mb && sb) mb.addEventListener("click", () => sb.classList.toggle("open"));

  // ---------- progress ----------
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } }
  function refreshProgress() {
    const done = load(), C = window.GEO_COURSE || { modules: [] };
    let total = 0, tdone = 0;
    for (const m of C.modules) {
      const n = m.lessons.length, k = m.lessons.filter(l => done[l.id]).length; total += n; tdone += k;
      const pct = n ? Math.round(100 * k / n) : 0;
      $$(`[data-module-bar="${m.id}"]`).forEach(e => e.style.width = pct + "%");
      $$(`[data-module-progress="${m.id}"]`).forEach(e => e.textContent = `${k}/${n} lessons`);
      $$(`.sidebar a[data-module="${m.id}"]`).forEach(e => e.parentElement.classList.toggle("done", n > 0 && k === n));
    }
    $$("[data-course-progress]").forEach(e => e.textContent = `${tdone} of ${total} lessons complete (${total ? Math.round(100 * tdone / total) : 0}%)`);
    $$("[data-course-bar]").forEach(e => e.style.width = (total ? Math.round(100 * tdone / total) : 0) + "%");
    $$(".sidebar a[data-lesson]").forEach(a => a.parentElement.classList.toggle("done", !!done[a.dataset.lesson]));
    $$("input.lesson-done").forEach(i => i.checked = !!done[i.dataset.lesson]);
  }
  $$("input.lesson-done").forEach(i => i.addEventListener("change", () => { const d = load(); if (i.checked) d[i.dataset.lesson] = Date.now(); else delete d[i.dataset.lesson]; save(d); refreshProgress(); }));
  const rp = $("#reset-progress"); if (rp) rp.addEventListener("click", () => { if (confirm("Clear all progress stored in this browser?")) { save({}); refreshProgress(); } });
  refreshProgress();

  // ---------- search ----------
  const IDX = window.GEO_SEARCH || [];
  function search(q, limit = 12) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return [];
    const res = [];
    for (const e of IDX) {
      const t = (e.t || "").toLowerCase(), x = (e.x || "").toLowerCase(); let score = 0, ok = true;
      for (const w of terms) { const a = t.indexOf(w), b = x.indexOf(w); if (a < 0 && b < 0) { ok = false; break; } score += (a >= 0 ? 10 : 0) + (a === 0 ? 5 : 0) + (b >= 0 ? 1 : 0); }
      if (ok) res.push([score + (e.k === "method" ? 2 : 0) + (e.k === "lesson" ? 3 : 0), e]);
    }
    res.sort((a, b) => b[0] - a[0]); return res.slice(0, limit).map(r => r[1]);
  }
  function snippet(x, q) {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean)[0] || ""; const i = (x || "").toLowerCase().indexOf(w);
    const s = i < 0 ? (x || "").slice(0, 140) : (i > 50 ? "…" : "") + x.slice(Math.max(0, i - 50), i + 110);
    return esc(s);
  }
  const si = $("#search"), sr = $(".search-results");
  if (si && sr) {
    let sel = -1;
    const render = () => {
      const r = search(si.value); sel = -1;
      sr.innerHTML = r.map(e => `<a href="${e.u}"><b>${esc(e.t)}</b><small>${esc(e.s || "")}</small></a>`).join("") +
        (si.value.trim() ? `<a href="search.html?q=${encodeURIComponent(si.value)}"><small>All results for “${esc(si.value)}” →</small></a>` : "");
      sr.style.display = si.value.trim() ? "block" : "none";
    };
    si.addEventListener("input", render);
    si.addEventListener("keydown", ev => {
      const items = $$("a", sr);
      if (ev.key === "ArrowDown") { sel = Math.min(items.length - 1, sel + 1); ev.preventDefault(); }
      else if (ev.key === "ArrowUp") { sel = Math.max(0, sel - 1); ev.preventDefault(); }
      else if (ev.key === "Enter") { const t = items[sel >= 0 ? sel : 0]; if (t) location.href = t.getAttribute("href"); return; }
      else if (ev.key === "Escape") { sr.style.display = "none"; return; }
      items.forEach((a, i) => a.classList.toggle("sel", i === sel));
    });
    document.addEventListener("click", ev => { if (!sr.contains(ev.target) && ev.target !== si) sr.style.display = "none"; });
    document.addEventListener("keydown", ev => { if (ev.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { ev.preventDefault(); si.focus(); } });
  }
  const sp = $("#search-page");
  if (sp) {
    const q = new URLSearchParams(location.search).get("q") || ""; const inp = $("#search-page-q"); inp.value = q;
    const run = () => { const r = search(inp.value, 200); sp.innerHTML = `<p class="muted">${r.length} result(s)</p>` + r.map(e => `<div class="card" style="margin:10px 0"><a href="${e.u}"><b>${esc(e.t)}</b></a> <span class="badge">${esc(e.k)}</span><div class="small muted">${esc(e.s || "")}</div><div class="small">${snippet(e.x, inp.value)}</div></div>`).join(""); };
    inp.addEventListener("input", run); run();
  }

  // ---------- quizzes ----------
  $$(".quiz-q").forEach(q => {
    const ans = $(".answer", q);
    $$(".opt", q).forEach(b => b.addEventListener("click", () => {
      $$(".opt", q).forEach(o => { if (o.dataset.correct === "1") o.classList.add("right"); });
      if (b.dataset.correct !== "1") b.classList.add("wrong");
      if (ans) ans.classList.add("show");
    }));
    const rv = $(".reveal", q); if (rv) rv.addEventListener("click", () => { ans.classList.toggle("show"); rv.textContent = ans.classList.contains("show") ? "Hide answer" : "Show answer"; });
  });

  // ---------- calculators ----------
  const CALC = window.GEO_CALC || {}, META = window.GEO_METHODS || {};
  function fmt(v) {
    if (v === null || v === undefined) return "—";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") {
      if (!isFinite(v)) return String(v);
      if (Number.isInteger(v) && Math.abs(v) < 1e9) return String(v);
      const a = Math.abs(v); if (a !== 0 && (a < 1e-3 || a >= 1e7)) return v.toExponential(4);
      return String(Number(v.toPrecision(5)));
    }
    if (Array.isArray(v)) return "[" + v.map(fmt).join(", ") + "]";
    if (typeof v === "object") return Object.entries(v).map(([k, x]) => `${k} = ${fmt(x)}`).join("; ");
    return String(v);
  }
  function close(a, b, rtol, atol) {
    if (Array.isArray(b)) return Array.isArray(a) && a.length === b.length && a.every((x, i) => close(x, b[i], rtol, atol));
    if (typeof b === "number" && typeof a === "number") return Math.abs(a - b) <= Math.max(rtol * Math.max(Math.abs(a), Math.abs(b)), atol);
    return a === b;
  }
  function buildCalc(box) {
    const id = box.dataset.method, meta = META[id], fn = CALC[id];
    if (!meta) return;
    if (!fn) { box.innerHTML = `<h4>Calculator</h4><p class="muted">No browser port of <code>${esc(id)}</code> yet. Run it with <code>python3 -m geotech run ${esc(id)} --json '{…}'</code>.</p>`; return; }
    let html = `<h4>🧮 Calculator <span class="mid">${esc(id)}</span></h4><form autocomplete="off">`;
    for (const f of meta.inputs) {
      const dflt = f.default === undefined ? "required" : f.default === null ? "optional" : "default " + JSON.stringify(f.default);
      const lab = `<span class="lbl">${esc(f.name)} <span class="u">[${esc(f.unit || "-")}]</span></span><span class="small muted">${esc(f.desc || "")}</span>`;
      let ctl;
      if (f.type === "bool") ctl = `<select name="${esc(f.name)}"><option value="">${esc(dflt)}</option><option>true</option><option>false</option></select>`;
      else if (f.type === "str" && f.options && f.options.length) ctl = `<select name="${esc(f.name)}"><option value="">${esc(dflt)}</option>${f.options.map(o => `<option>${esc(o)}</option>`).join("")}</select>`;
      else if (f.type === "json") ctl = `<textarea name="${esc(f.name)}" placeholder="JSON (${esc(dflt)})"></textarea>`;
      else ctl = `<input name="${esc(f.name)}" inputmode="decimal" placeholder="${esc(dflt)}">`;
      html += `<label class="${f.type === "json" ? "wide" : ""}">${lab}${ctl}</label>`;
    }
    html += `</form><div class="actions"><button class="btn small" data-act="run">Calculate</button>` +
      meta.examples.map((e, i) => `<button class="btn small ghost" data-act="ex" data-i="${i}" title="${esc(e.title)}">Load example ${i + 1}</button>`).join("") +
      `<button class="btn small ghost" data-act="clear">Clear</button></div><div class="result" aria-live="polite"></div>`;
    box.innerHTML = html;
    const form = $("form", box), out = $(".result", box); let loaded = null;
    function read() {
      const o = {}, errs = [], warns = [];
      for (const f of meta.inputs) {
        const el = form.elements[f.name], raw = el.value.trim(); if (raw === "") { if (f.default === undefined) errs.push(`missing required input '${f.name}' (${f.unit})`); continue; }
        let v;
        if (f.type === "bool") v = raw === "true";
        else if (f.type === "str") v = raw;
        else if (f.type === "json") { try { v = JSON.parse(raw); } catch (e) { errs.push(`${f.name}: invalid JSON`); continue; } }
        else { v = Number(raw); if (!isFinite(v)) { errs.push(`${f.name}: not a number`); continue; } if (f.type === "int") v = Math.round(v); }
        if (typeof v === "number") { if (f.min !== undefined && f.min !== null && v < f.min) warns.push(`${f.name}=${v} below plausible minimum ${f.min} ${f.unit}`); if (f.max !== undefined && f.max !== null && v > f.max) warns.push(`${f.name}=${v} above plausible maximum ${f.max} ${f.unit}`); }
        o[f.name] = v;
      }
      return { o, errs, warns };
    }
    function run() {
      const { o, errs, warns } = read();
      if (errs.length) { out.innerHTML = `<p class="err">${errs.map(esc).join("<br>")}</p>`; return; }
      let r; try { r = fn(o); } catch (e) { out.innerHTML = `<p class="err">Error: ${esc(e.message)}</p>`; return; }
      const ex = loaded !== null ? meta.examples[loaded] : null;
      let t = `<div class="tbl-wrap"><table><tr><th>Output</th><th>Value</th><th>Unit</th><th>Meaning</th>${ex ? "<th>Source answer</th>" : ""}</tr>`;
      for (const [k, v] of Object.entries(r)) {
        const om = meta.outputs[k] || {}; let cmp = "";
        if (ex) { if (k in ex.expected) { const ok = close(v, ex.expected[k], ex.rtol, ex.atol); cmp = `<td>${esc(fmt(ex.expected[k]))} <span class="${ok ? "ok" : "bad"}">${ok ? "✓" : "✗"}</span></td>`; } else cmp = "<td></td>"; }
        t += `<tr><td><code>${esc(k)}</code></td><td><b>${esc(fmt(v))}</b></td><td>${esc(om.unit || "")}</td><td class="small">${esc(om.desc || "")}</td>${cmp}</tr>`;
      }
      t += "</table></div>";
      if (ex) t += `<p class="small muted">Compared with ${esc(ex.cite)} (tolerance rtol = ${ex.rtol}).</p>`;
      if (warns.length) t = `<p class="warn">⚠ ${warns.map(esc).join("<br>⚠ ")}</p>` + t;
      out.innerHTML = t;
    }
    box.addEventListener("click", ev => {
      const b = ev.target.closest("button"); if (!b) return; ev.preventDefault();
      if (b.dataset.act === "run") run();
      else if (b.dataset.act === "clear") { form.reset(); loaded = null; out.innerHTML = ""; }
      else if (b.dataset.act === "ex") {
        const e = meta.examples[+b.dataset.i]; form.reset();
        for (const f of meta.inputs) { if (!(f.name in e.inputs)) continue; const v = e.inputs[f.name]; form.elements[f.name].value = (f.type === "json") ? JSON.stringify(v) : (typeof v === "number" ? String(Number(v.toPrecision(12))) : String(v)); }
        loaded = +b.dataset.i; run();
      }
    });
    form.addEventListener("input", () => { loaded = null; });
    form.addEventListener("submit", ev => { ev.preventDefault(); run(); });
  }
  $$(".calc[data-method]").forEach(buildCalc);
  $$("[data-load-example]").forEach(b => b.addEventListener("click", ev => {
    ev.preventDefault(); const [id, i] = b.dataset.loadExample.split("#"); const box = document.getElementById("calc-" + id.replace(/\./g, "-"));
    if (!box) return; const btn = box.querySelector(`button[data-act="ex"][data-i="${i}"]`); if (btn) btn.click(); box.scrollIntoView({ behavior: "smooth", block: "start" });
  }));

  // ---------- chain runner (capstone) ----------
  const cr = $("#chain-run");
  if (cr) cr.addEventListener("click", () => {
    const out = $("#chain-out"); let steps;
    try { steps = JSON.parse($("#chain-json").value); } catch (e) { out.innerHTML = `<p class="err">Invalid JSON: ${esc(e.message)}</p>`; return; }
    const ctx = {}, REF = /^\$([A-Za-z0-9_\-]+)\.([A-Za-z0-9_]+)(?:\.(\d+))?$/;
    const resolve = v => {
      if (typeof v === "string") { const m = v.match(REF); if (!m) return v; const [, s, k, i] = m; if (!(s in ctx)) throw new Error(`reference ${v}: unknown step '${s}'`); const o = ctx[s]; if (!(k in o)) throw new Error(`reference ${v}: step '${s}' has no output '${k}'`); return i !== undefined ? o[k][+i] : o[k]; }
      if (Array.isArray(v)) return v.map(resolve); if (v && typeof v === "object") { const r = {}; for (const k in v) r[k] = resolve(v[k]); return r; } return v;
    };
    let html = "";
    try {
      steps.forEach((s, i) => {
        const name = s.name || String(i), fn = CALC[s.method]; if (!fn) throw new Error(`unknown method ${s.method}`);
        const inp = resolve(s.inputs || {}), r = fn(inp); ctx[name] = ctx[String(i)] = r;
        html += `<div class="card" style="margin:8px 0"><b>Step ${esc(name)}</b> · <code>${esc(s.method)}</code><div class="small muted">inputs: ${esc(JSON.stringify(inp))}</div><div class="kv">${Object.entries(r).map(([k, v]) => `<code>${esc(k)}</code><span>${esc(fmt(v))} ${esc(((META[s.method] || {}).outputs || {})[k]?.unit || "")}</span>`).join("")}</div></div>`;
      });
    } catch (e) { html += `<p class="err">${esc(e.message)}</p>`; }
    out.innerHTML = html;
  });
})();
