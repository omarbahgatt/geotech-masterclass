/* Geotech course calculators: line-by-line JavaScript port of geotech/methods/*.py
   (/workspace/geotech-kb). Each function takes one object of named inputs (SI units as in the
   method spec) and returns the same output keys as the Python function. Python `None` <-> JS null.
   Verified against every worked example by verify/verify_calcs.js. */
(function (root) {
  "use strict";
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, tan = Math.tan, atan = Math.atan, asin = Math.asin,
    sqrt = Math.sqrt, exp = Math.exp, ln = Math.log, log10 = Math.log10, abs = Math.abs, floor = Math.floor;
  const rad = d => d * PI / 180, deg = r => r * 180 / PI;
  const G_W = 9.81, TSF = 95.76, PA_DAS = 100.0;
  const nil = v => v === undefined || v === null;
  const dflt = (v, d) => (v === undefined ? d : v);
  const truthy = v => !(v === undefined || v === null || v === 0 || v === false || v === "" || (Array.isArray(v) && v.length === 0));
  const sum = a => a.reduce((s, x) => s + x, 0);
  const pyRound = x => { const f = floor(x), d = x - f; if (d > 0.5) return f + 1; if (d < 0.5) return f; return (f % 2 === 0) ? f : f + 1; };
  const pick = (o, k) => o[k];
  const M = {};

  // ---------------- 07 bearing capacity ----------------
  const TERZ_NG = [0.00, 0.01, 0.04, 0.06, 0.10, 0.14, 0.20, 0.27, 0.35, 0.44, 0.56, 0.69, 0.85, 1.04, 1.26, 1.52, 1.82, 2.18, 2.59, 3.07, 3.64,
    4.31, 5.09, 6.00, 7.08, 8.34, 9.84, 11.60, 13.70, 16.18, 19.13, 22.65, 26.87, 31.94, 38.04, 45.41, 54.36, 65.27, 78.61, 95.03, 116.31,
    140.51, 171.99, 211.56, 261.60, 325.34, 407.11, 512.84, 650.67, 831.99, 1072.80];
  function interp(tbl, phi) { const i = floor(phi), f = phi - i; if (i >= tbl.length - 1) return tbl[tbl.length - 1]; return tbl[i] * (1 - f) + tbl[i + 1] * f; }
  function factors(phi_deg) {
    const p = rad(phi_deg);
    const Nq_r = exp(PI * tan(p)) * tan(rad(45 + phi_deg / 2)) ** 2;
    const Nc_r = phi_deg > 0 ? (Nq_r - 1) / tan(p) : PI + 2;
    const Nq_t = exp(2 * (3 * PI / 4 - p / 2) * tan(p)) / (2 * cos(rad(45 + phi_deg / 2)) ** 2);
    const Nc_t = phi_deg > 0 ? (Nq_t - 1) / tan(p) : 1.5 * PI + 1;
    return { Nc: Nc_r, Nq: Nq_r, Ng_vesic: 2 * (Nq_r + 1) * tan(p), Ng_meyerhof: (Nq_r - 1) * tan(1.4 * p),
      Ng_hansen: 1.5 * (Nq_r - 1) * tan(p), Nc_terzaghi: Nc_t, Nq_terzaghi: Nq_t, Ng_terzaghi: interp(TERZ_NG, phi_deg) };
  }
  M["bc.bearing_capacity_factors"] = o => factors(o.phi_deg);
  M["bc.terzaghi"] = o => {
    let { c, phi_deg, gamma, B_m } = o; const Df_m = dflt(o.Df_m, 0), shape = dflt(o.shape, "strip"), FS = dflt(o.FS, 3), local_shear = dflt(o.local_shear, false);
    let q = dflt(o.q, null);
    if (local_shear) { c = 2 / 3 * c; phi_deg = deg(atan(2 / 3 * tan(rad(phi_deg)))); }
    const f = factors(phi_deg), Nc = f.Nc_terzaghi, Nq = f.Nq_terzaghi, Ng = f.Ng_terzaghi;
    q = nil(q) ? gamma * Df_m : q;
    const sh = { strip: [1.0, 0.5], square: [1.3, 0.4], circular: [1.3, 0.3] }[shape];
    if (!sh) throw new Error("shape must be strip, square or circular");
    const qu = sh[0] * c * Nc + q * Nq + sh[1] * gamma * B_m * Ng;
    return { Nc, Nq, Ng, qu, q_all: qu / FS };
  };
  M["bc.meyerhof_general"] = o => {
    const { c, phi_deg, gamma, B_m } = o; const L_m = dflt(o.L_m, null), Df_m = dflt(o.Df_m, 0), eB_m = dflt(o.eB_m, 0), eL_m = dflt(o.eL_m, 0),
      beta_deg = dflt(o.beta_deg, 0), FS = dflt(o.FS, 3); let q = dflt(o.q, null);
    const f = factors(phi_deg), Nc = f.Nc, Nq = f.Nq, Ng = f.Ng_meyerhof;
    let Bp = B_m - 2 * eB_m; let Lp = nil(L_m) ? null : L_m - 2 * eL_m;
    if (Lp !== null && Lp < Bp) { const t = Bp; Bp = Lp; Lp = t; }
    const BL = Lp === null ? 0 : Bp / Lp;
    const Kp = tan(rad(45 + phi_deg / 2)) ** 2;
    const lcs = 1 + 0.2 * Kp * BL;
    const lqs = phi_deg >= 10 ? 1 + 0.1 * Kp * BL : 1.0;
    const lcd = 1 + 0.2 * sqrt(Kp) * Df_m / Bp;
    const lqd = phi_deg >= 10 ? 1 + 0.1 * sqrt(Kp) * Df_m / Bp : 1.0;
    const lci = (1 - beta_deg / 90) ** 2;
    const lgi = phi_deg > 0 ? (1 - beta_deg / phi_deg) ** 2 : 1.0;
    q = nil(q) ? gamma * Df_m : q;
    const qu = c * lcs * lcd * lci * Nc + q * lqs * lqd * lci * Nq + 0.5 * gamma * Bp * lqs * lqd * lgi * Ng;
    const area = Bp * (Lp !== null ? Lp : 1.0);
    return { Nc, Nq, Ng, factors: { cs: lcs, qs: lqs, gs: lqs, cd: lcd, qd: lqd, gd: lqd, ci: lci, qi: lci, gi: lgi },
      B_eff: Bp, L_eff: Lp, qu, q_all: qu / FS, Qu_kN: qu * area, Q_all_kN: qu / FS * area };
  };
  M["bc.vesic_general"] = o => {
    const { c, phi_deg, gamma, B_m } = o; const L_m = dflt(o.L_m, null), Df_m = dflt(o.Df_m, 0), beta_deg = dflt(o.beta_deg, 0), FS = dflt(o.FS, 3);
    let q = dflt(o.q, null);
    const f = factors(phi_deg), Nc = f.Nc, Nq = f.Nq, Ng = f.Ng_vesic;
    const BL = nil(L_m) ? 0 : B_m / L_m; const p = rad(phi_deg);
    const Fcs = 1 + BL * Nq / Nc, Fqs = 1 + BL * tan(p), Fgs = 1 - 0.4 * BL;
    const k = Df_m / B_m <= 1 ? Df_m / B_m : atan(Df_m / B_m);
    let Fqd, Fcd;
    if (phi_deg > 0) { Fqd = 1 + 2 * tan(p) * (1 - sin(p)) ** 2 * k; Fcd = Fqd - (1 - Fqd) / (Nc * tan(p)); }
    else { Fqd = 1.0; Fcd = 1 + 0.4 * k; }
    const Fci = (1 - beta_deg / 90) ** 2, Fqi = Fci;
    const Fgi = phi_deg > 0 ? (1 - beta_deg / phi_deg) ** 2 : 1.0;
    q = nil(q) ? gamma * Df_m : q;
    const qu = c * Nc * Fcs * Fcd * Fci + q * Nq * Fqs * Fqd * Fqi + 0.5 * gamma * B_m * Ng * Fgs * Fgi;
    const area = B_m * (truthy(L_m) ? L_m : 1.0);
    return { qu, q_all: qu / FS, Q_all_kN: qu / FS * area,
      factors: { Fcs, Fqs, Fgs, Fcd, Fqd, Fgd: 1.0, Fci, Fqi, Fgi, Nc, Nq, Ng } };
  };
  M["bc.water_table_adjustment"] = o => {
    const { Df_m, B_m, dw_m, gamma, gamma_sat } = o; const gamma_w = dflt(o.gamma_w, G_W);
    const gp = gamma_sat - gamma_w;
    if (dw_m <= Df_m) return { q: dw_m * gamma + (Df_m - dw_m) * gp, gamma_eff: gp, case: "I" };
    const d = dw_m - Df_m;
    if (d <= B_m) return { q: gamma * Df_m, gamma_eff: gp + d / B_m * (gamma - gp), case: "II" };
    return { q: gamma * Df_m, gamma_eff: gamma, case: "III" };
  };
  M["bc.plate_load_extrapolation"] = o => {
    const { soil, B_plate_m, B_footing_m } = o; const qu_plate = dflt(o.qu_plate, null), S_plate = dflt(o.S_plate, null);
    let qu, S;
    if (soil === "sand") {
      qu = nil(qu_plate) ? null : qu_plate * B_footing_m / B_plate_m;
      S = nil(S_plate) ? null : S_plate * (2 * B_footing_m / (B_footing_m + B_plate_m)) ** 2;
    } else { qu = qu_plate; S = nil(S_plate) ? null : S_plate * B_footing_m / B_plate_m; }
    return { qu_footing: qu, S_footing: S };
  };
  M["bc.undrained_skempton"] = o => {
    const { su, B_m, Df_m, gamma } = o; const L_m = dflt(o.L_m, null), FS = dflt(o.FS, 3);
    const sc = 1 + 0.2 * (truthy(L_m) ? B_m / L_m : 0);
    const dc = 1 + 0.4 * Math.min(Df_m / B_m, 1);
    const qu = (PI + 2) * su * sc * dc + gamma * Df_m;
    const qn = (qu - gamma * Df_m) / FS;
    return { qu, q_net_all: qn, q_all: qn + gamma * Df_m };
  };

  // ---------------- 05 consolidation & settlement ----------------
  function steinbrenner(mp, n) {
    const r1 = sqrt(mp * mp + 1), r2 = sqrt(mp * mp + n * n), r3 = sqrt(mp * mp + n * n + 1);
    const A0 = mp * ln((1 + r1) * r2 / (mp * (1 + r3)));
    const A1 = ln((mp + r1) * sqrt(1 + n * n) / (mp + r3));
    const A2 = mp / (n * r3);
    return [(A0 + A1) / PI, n / (2 * PI) * atan(A2)];
  }
  M["settle.elastic_steinbrenner"] = o => {
    const { q, B_m, L_m, H_m, Es } = o; const mu = dflt(o.mu, 0.3), If = dflt(o.If, 1.0), location = dflt(o.location, "center"), rigid = dflt(o.rigid, false);
    let alpha, Bp;
    if (location === "center") { alpha = 4; Bp = B_m / 2; } else { alpha = 1; Bp = B_m; }
    const [F1, F2] = steinbrenner(L_m / B_m, H_m / Bp);
    const Is = F1 + (1 - 2 * mu) / (1 - mu) * F2;
    const Se = q * alpha * Bp * (1 - mu ** 2) / Es * Is * If;
    return { F1, F2, Is, Se_m: Se * (rigid ? 0.93 : 1.0) };
  };
  M["settle.primary_consolidation"] = o => {
    const { H_m, e0, Cc, sigma0_eff, d_sigma } = o; const Cs = dflt(o.Cs, null), sigma_c_eff = dflt(o.sigma_c_eff, null);
    const s1 = sigma0_eff + d_sigma;
    if (nil(sigma_c_eff) || sigma_c_eff <= sigma0_eff)
      return { Sc_m: Cc * H_m / (1 + e0) * log10(s1 / sigma0_eff), case: "NC", OCR: nil(sigma_c_eff) ? 1.0 : sigma_c_eff / sigma0_eff };
    if (nil(Cs)) throw new Error("Cs required for overconsolidated clay");
    if (s1 <= sigma_c_eff) return { Sc_m: Cs * H_m / (1 + e0) * log10(s1 / sigma0_eff), case: "OC-below", OCR: sigma_c_eff / sigma0_eff };
    const S = Cs * H_m / (1 + e0) * log10(sigma_c_eff / sigma0_eff) + Cc * H_m / (1 + e0) * log10(s1 / sigma_c_eff);
    return { Sc_m: S, case: "OC-crossing", OCR: sigma_c_eff / sigma0_eff };
  };
  M["settle.compression_index_correlations"] = o => {
    const { LL } = o; const wn = dflt(o.wn, null); const cc = 0.009 * (LL - 10);
    return { Cc_TP: cc, Cc_remoulded: 0.007 * (LL - 10), Cc_organic: nil(wn) ? null : 0.0115 * wn, Cs_range: [cc / 10, cc / 5] };
  };
  M["settle.secondary_compression"] = o => {
    const { C_alpha, e_p, H, t1, t2 } = o; const c = C_alpha / (1 + e_p);
    return { C_alpha_prime: c, Ss: c * H * log10(t2 / t1) };
  };
  function U_from_T(Tv, terms = 200) {
    let s = 0.0;
    for (let m = 0; m < terms; m++) { const Mm = PI / 2 * (2 * m + 1); s += 2 / Mm ** 2 * exp(-Mm * Mm * Tv); }
    return 1 - s;
  }
  function T_from_U(U) {
    let lo = 1e-8, hi = 10.0;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (U_from_T(mid) < U) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  M["consol.degree_of_consolidation"] = o => {
    const { cv, H_dr } = o; const t = dflt(o.t, null), U = dflt(o.U, null);
    if (!nil(t)) { const Tv = cv * t / H_dr ** 2; return { Tv, U: U_from_T(Tv), t }; }
    if (nil(U)) throw new Error("give t or U");
    const Tv = T_from_U(U); return { Tv, U, t: Tv * H_dr ** 2 / cv };
  };
  M["consol.cv_from_test"] = o => {
    const { H_dr } = o; const t50 = dflt(o.t50, null), t90 = dflt(o.t90, null);
    return { cv_t50: nil(t50) ? null : 0.197 * H_dr ** 2 / t50, cv_t90: nil(t90) ? null : 0.848 * H_dr ** 2 / t90 };
  };
  M["consol.precompression_surcharge"] = o => {
    const { sigma0_eff, d_sigma_p, cv, t, H_dr } = o;
    const Tv = cv * t / H_dr ** 2, U = U_from_T(Tv), a = d_sigma_p / sigma0_eff;
    const rhs = 10 ** (log10(1 + a) / U); const ratio = (rhs - 1) / a - 1;
    return { Tv, U, d_sigma_f: ratio * d_sigma_p, ratio };
  };
  M["consol.wick_drain_time"] = o => {
    const { s_m, pattern, h_mm, b_mm, Ch, k, qw, L_m, z_m, U } = o;
    const Dw = s_m / (pattern === "square" ? 0.88 : 0.95);
    const dw = 2 * (h_mm + b_mm) / PI / 1000; const r = dw / Dw;
    const F = 1 / (1 - r * r) * (ln(Dw / dw) - 0.75 + 0.25 * r * r) + PI * z_m * (2 * L_m - z_m) * k / qw;
    const t = Dw ** 2 / (8 * Ch) * F * ln(1 / (1 - U));
    return { Dw_m: Dw, dw_m: dw, t_s: t, t_days: t / 86400 };
  };
  M["settle.hough_granular"] = o => {
    const d = o.layers.map(L => L.H / L.C_prime * log10((L.sigma0_eff + L.d_sigma) / L.sigma0_eff));
    return { dH_layers_m: d, total_m: sum(d) };
  };
  M["settle.schmertmann_cpt"] = o => {
    const { q_net, sigma_zo_eff, sigma_zp_eff, B_m, layers } = o; const axisymmetric = dflt(o.axisymmetric, true), t_years = dflt(o.t_years, 0.1);
    const Izp = 0.5 + 0.1 * sqrt(q_net / sigma_zp_eff);
    let I0, zp, zmax, Ef;
    if (axisymmetric) { I0 = 0.1; zp = B_m / 2; zmax = 2 * B_m; Ef = 2.5; } else { I0 = 0.2; zp = B_m; zmax = 4 * B_m; Ef = 3.5; }
    const Iz = z => (z <= zp ? I0 + (Izp - I0) * z / zp : Math.max(0.0, Izp * (zmax - z) / (zmax - zp)));
    const s = sum(layers.map(L => Iz(L.z) / (Ef * L.qc) * L.dz));
    const cD = Math.max(0.5, 1 - 0.5 * sigma_zo_eff / q_net);
    const ct = 1 + 0.2 * log10(t_years / 0.1);
    return { Izp, cD, ct, rho_m: cD * ct * q_net * s };
  };

  // ---------------- 08 piles ----------------
  M["pile.point_sand_meyerhof"] = o => {
    const { Ap_m2, q_eff, Nq_star, phi_deg } = o; const N60 = dflt(o.N60, null), L_m = dflt(o.L_m, null), D_m = dflt(o.D_m, null), pa = dflt(o.pa, 100.0);
    const qs = Ap_m2 * q_eff * Nq_star, ql = Ap_m2 * 0.5 * pa * Nq_star * tan(rad(phi_deg));
    const r = { Qp_strength_kN: qs, Qp_limit_kN: ql, Qp_kN: Math.min(qs, ql), Qp_spt_kN: null, Qp_spt_limit_kN: null, Qp_spt_governing_kN: null };
    if (!nil(N60)) { const a = Ap_m2 * 0.4 * pa * N60 * L_m / D_m, b = Ap_m2 * 4 * pa * N60; Object.assign(r, { Qp_spt_kN: a, Qp_spt_limit_kN: b, Qp_spt_governing_kN: Math.min(a, b) }); }
    return r;
  };
  M["pile.skin_friction_sand"] = o => {
    const { perimeter_m, L_m, D_m, gamma_eff, K, delta_deg } = o; const critical_ratio = dflt(o.critical_ratio, 15);
    const Lc = critical_ratio * D_m, t = tan(rad(delta_deg));
    const Qs = L_m <= Lc ? perimeter_m * K * t * gamma_eff * L_m ** 2 / 2 : perimeter_m * K * t * gamma_eff * (Lc ** 2 / 2 + Lc * (L_m - Lc));
    return { Qs_kN: Qs, Lc_m: Lc };
  };
  M["pile.clay_alpha_lambda"] = o => {
    const { cu, Ap_m2, perimeter_m, L_m } = o; const alpha = dflt(o.alpha, null), lam = dflt(o.lam, null), sigma_eff_mean = dflt(o.sigma_eff_mean, null), FS = dflt(o.FS, 3);
    const Qp = 9 * cu * Ap_m2;
    const r = { Qp_kN: Qp, Qs_alpha_kN: null, Qall_alpha_kN: null, Qs_lambda_kN: null, Qall_lambda_kN: null };
    if (!nil(alpha)) { const Qs = alpha * cu * perimeter_m * L_m; Object.assign(r, { Qs_alpha_kN: Qs, Qall_alpha_kN: (Qp + Qs) / FS }); }
    if (!nil(lam)) { const Qs = perimeter_m * L_m * lam * (sigma_eff_mean + 2 * cu); Object.assign(r, { Qs_lambda_kN: Qs, Qall_lambda_kN: (Qp + Qs) / FS }); }
    return r;
  };
  M["pile.beta_method"] = o => {
    const betas = []; let Q = 0.0;
    for (const L of o.layers) { const p = rad(L.phi_cs_deg); const b = (1 - sin(p)) * tan(p) * dflt(L.OCR, 1) ** 0.5; betas.push(b); Q += b * L.sigma_mean_eff * o.perimeter_m * L.dL; }
    return { beta: betas, Qf_kN: Q };
  };
  M["pile.negative_skin_friction"] = o => {
    const Q_ult = dflt(o.Q_ult_resisting_kN, null), FS = dflt(o.FS, 2.0);
    const Qn = sum(o.layers.map(L => L.beta * L.sigma_mean_eff * o.perimeter_m * L.dL));
    return { Qn_kN: Qn, Q_all_kN: nil(Q_ult) ? null : Q_ult / FS - Qn };
  };
  M["pile.elastic_settlement_vesic"] = o => {
    const { Qwp_kN, Qws_kN, xi, L_m, D_m, Ap_m2, perimeter_m, Ep, Es } = o; const mu = dflt(o.mu, 0.3), Iwp = dflt(o.Iwp, 0.85);
    const s1 = (Qwp_kN + xi * Qws_kN) * L_m / (Ap_m2 * Ep);
    const s2 = Qwp_kN / Ap_m2 * D_m / Es * (1 - mu ** 2) * Iwp;
    const Iws = 2 + 0.35 * sqrt(L_m / D_m);
    const s3 = Qws_kN / (perimeter_m * L_m) * D_m / Es * (1 - mu ** 2) * Iws;
    return { Se1_m: s1, Se2_m: s2, Se3_m: s3, Se_m: s1 + s2 + s3 };
  };
  M["pile.group_capacity_clay"] = o => {
    const { n1, n2, s_m, D_m, L_m, Qu_single_kN, cu_side, cu_base } = o; const Nc_star = dflt(o.Nc_star, 9.0);
    const Lg = (n1 - 1) * s_m + D_m, Bg = (n2 - 1) * s_m + D_m;
    const q1 = n1 * n2 * Qu_single_kN, q2 = Lg * Bg * cu_base * Nc_star + 2 * (Lg + Bg) * cu_side * L_m;
    const th = deg(atan(D_m / s_m));
    const eta = 1 - th * ((n1 - 1) * n2 + (n2 - 1) * n1) / (90 * n1 * n2);
    return { Qg_individual_kN: q1, Qg_block_kN: q2, Qg_kN: Math.min(q1, q2), eta_converse_labarre: eta };
  };

  // ---------------- 16 design codes ----------------
  M["codes.aashto_load_combination"] = o => {
    const eta = dflt(o.eta, 1.0), terms = {};
    for (const k of Object.keys(o.loads)) terms[k] = dflt(o.factors[k], 0.0) * o.loads[k];
    return { Q: eta * sum(Object.values(terms)), terms };
  };
  M["codes.eccentric_footing_effective_area"] = o => {
    const { P, M_B, M_L, B, L } = o; const eB = M_B / P, eL = M_L / P, Bp = B - 2 * eB, Lp = L - 2 * eL;
    return { eB, eL, B_eff: Bp, L_eff: Lp, A_eff: Bp * Lp, q_applied: P / (Bp * Lp), within_middle_third: eB <= B / 6 && eL <= L / 6 };
  };
  M["codes.lrfd_resistance_check"] = o => {
    const q_ult = dflt(o.q_ult, null), phi_b = dflt(o.phi_b, null), q_applied = dflt(o.q_applied, null), Pv = dflt(o.Pv, null), tan_delta = dflt(o.tan_delta, null),
      phi_tau = dflt(o.phi_tau, 0.8), Q_ep = dflt(o.Q_ep, 0.0), phi_ep = dflt(o.phi_ep, 0.5), V = dflt(o.V, null);
    const r = { q_R: null, bearing_ok: null, Q_R: null, sliding_ok: null };
    if (!nil(q_ult)) { r.q_R = phi_b * q_ult; r.bearing_ok = nil(q_applied) ? null : r.q_R >= q_applied; }
    if (!nil(Pv)) { r.Q_R = phi_tau * Pv * tan_delta + phi_ep * Q_ep; r.sliding_ok = nil(V) ? null : r.Q_R >= V; }
    return r;
  };
  M["codes.building_damage_category"] = o => {
    const { crack_width_mm } = o; const delta_m = dflt(o.delta_m, null), L_m = dflt(o.L_m, null);
    const cats = [[0.1, 0, "Hairline cracks < ~0.1 mm, negligible; no action"], [1, 1, "Fine cracks easily treated by normal decoration"], [5, 2, "Cracks easily filled; some external repointing"],
      [15, 3, "Cracks need opening up and patching by a mason; doors/windows stick"], [25, 4, "Extensive damage; breaking-out and replacing wall sections"], [1e9, 5, "Structural damage; major repair, partial or complete rebuilding"]];
    const c = cats.find(x => crack_width_mm <= x[0]);
    const res = { category: c[1], description: c[2], angular_distortion: null, distortion_limits_exceeded: [] };
    if (!nil(delta_m)) {
      const b = delta_m / L_m; res.angular_distortion = b;
      const lim = [[1 / 750, "Machinery sensitive to movement"], [1 / 600, "Danger to frames with diagonals"], [1 / 500, "Safe limit for no cracking of buildings"],
        [1 / 300, "First cracking of panel walls / difficulties with overhead cranes"], [1 / 250, "Tilting of high rigid buildings visible"], [1 / 150, "Considerable cracking; danger of structural damage"]];
      res.distortion_limits_exceeded = lim.filter(([v]) => b >= v - 1e-12).map(([, n]) => n);
    }
    return res;
  };

  // ---------------- 15 difficult ground ----------------
  M["difficult.clay_shrinkage_desiccation"] = o => {
    const { pk_kPa, mv_m2_per_MN } = o; const rho_s = dflt(o.rho_s, 2.75), wo = dflt(o.wo, null), depth_m = dflt(o.depth_m, null), Sf = dflt(o.Sf, 4.0);
    const dV = 2 * pk_kPa * mv_m2_per_MN / 1000;
    const wd = nil(wo) ? null : (rho_s * wo - dV) / (rho_s + dV * rho_s);
    return { dV, wd, dw: nil(wo) ? null : wo - wd, movement_m: nil(depth_m) ? null : dV * depth_m / Sf };
  };

  // ---------------- 09 earth pressure ----------------
  M["ep.at_rest"] = o => {
    const { phi_deg } = o; const OCR = dflt(o.OCR, 1.0), gamma = dflt(o.gamma, null), H_m = dflt(o.H_m, null);
    const s = sin(rad(phi_deg)); const K0 = (1 - s) * OCR ** s;
    return { K0, P0_kN_per_m: nil(gamma) ? null : 0.5 * K0 * gamma * H_m ** 2 };
  };
  M["ep.rankine"] = o => {
    const { phi_deg, c, gamma, H_m } = o; const q = dflt(o.q, 0.0);
    const Ka = tan(rad(45 - phi_deg / 2)) ** 2, Kp = tan(rad(45 + phi_deg / 2)) ** 2;
    const sa = Ka * (gamma * H_m + q) - 2 * c * sqrt(Ka);
    const z0 = Math.max(0.0, 2 * c / (gamma * sqrt(Ka)) - q / gamma);
    const Pa = 0.5 * Ka * gamma * H_m ** 2 + Ka * q * H_m - 2 * c * sqrt(Ka) * H_m;
    const Pac = z0 > 0 ? 0.5 * (H_m - z0) * sa : Pa;
    const Pp = 0.5 * Kp * gamma * H_m ** 2 + Kp * q * H_m + 2 * c * sqrt(Kp) * H_m;
    return { Ka, Kp, z0_m: z0, sigma_a_base: sa, Pa_no_crack: Pa, Pa_cracked: Pac, Pp };
  };
  function coulomb_ka(phi, delta, theta, alpha, psi = 0.0) {
    const num = cos(rad(phi - theta - psi)) ** 2;
    const root = sqrt(sin(rad(delta + phi)) * sin(rad(phi - alpha - psi)) / (cos(rad(delta + theta + psi)) * cos(rad(theta - alpha))));
    return num / (cos(rad(psi)) * cos(rad(theta)) ** 2 * cos(rad(delta + theta + psi)) * (1 + root) ** 2);
  }
  M["ep.coulomb_active"] = o => {
    const Ka = coulomb_ka(o.phi_deg, o.delta_deg, o.theta_deg, o.alpha_deg);
    return { Ka, Pa_kN_per_m: 0.5 * Ka * o.gamma * o.H_m ** 2 };
  };
  M["ep.mononobe_okabe"] = o => {
    const { phi_deg, delta_deg, theta_deg, alpha_deg, gamma, H_m, kh } = o; const kv = dflt(o.kv, 0.0);
    const psi = deg(atan(kh / (1 - kv)));
    const Kae = coulomb_ka(phi_deg, delta_deg, theta_deg, alpha_deg, psi);
    const Pae = 0.5 * gamma * H_m ** 2 * (1 - kv) * Kae;
    const Pa = 0.5 * gamma * H_m ** 2 * coulomb_ka(phi_deg, delta_deg, theta_deg, alpha_deg);
    const dP = Pae - Pa;
    return { Kae, Pae_kN_per_m: Pae, Pa_kN_per_m: Pa, dPae_kN_per_m: dP, zbar_m: (Pa * H_m / 3 + dP * 0.6 * H_m) / Pae };
  };
  M["ep.retaining_wall_stability"] = o => {
    const { weights, Ph_kN, Ph_arm_m, B_m, phi2_deg } = o; const c2 = dflt(o.c2, 0.0), k1 = dflt(o.k1, 2 / 3), k2 = dflt(o.k2, 2 / 3), Pp_kN = dflt(o.Pp_kN, 0.0);
    const V = sum(weights.map(w => w[0])), MR = sum(weights.map(w => w[0] * w[1])), MO = Ph_kN * Ph_arm_m;
    const fs_sl = (V * tan(rad(k1 * phi2_deg)) + B_m * k2 * c2 + Pp_kN) / Ph_kN;
    const e = B_m / 2 - (MR - MO) / V;
    return { FS_overturning: MR / MO, FS_sliding: fs_sl, e_m: e, q_toe: V / B_m * (1 + 6 * e / B_m), q_heel: V / B_m * (1 - 6 * e / B_m) };
  };
  M["ep.braced_cut_peck"] = o => {
    const { soil, gamma, H_m, strut_depths_m, s_m } = o; const phi_deg = dflt(o.phi_deg, null), c = dflt(o.c, null), stiff_factor = dflt(o.stiff_factor, 0.3);
    let pm, p;
    if (soil === "sand") { pm = 0.65 * gamma * H_m * tan(rad(45 - phi_deg / 2)) ** 2; p = z => pm; }
    else if (soil === "soft_clay") { pm = Math.max(gamma * H_m * (1 - 4 * c / (gamma * H_m)), 0.3 * gamma * H_m); p = z => pm * Math.min(1.0, z / (0.25 * H_m)); }
    else if (soil === "stiff_clay") { pm = stiff_factor * gamma * H_m; p = z => pm * Math.min(1.0, z / (0.25 * H_m), (H_m - z) / (0.25 * H_m)); }
    else throw new Error("soil must be sand, soft_clay or stiff_clay");
    const z = strut_depths_m.slice(), n = z.length, R = new Array(n).fill(0.0);
    function seg(a, b, i, j) {
      const N = 2000, h = (b - a) / N; let F = 0, Mo = 0;
      for (let k = 0; k < N; k++) { const zz = a + (k + 0.5) * h, f = p(zz) * h; F += f; Mo += f * (zz - z[i]); }
      const Rj = Mo / (z[j] - z[i]); R[j] += Rj; R[i] += F - Rj;
    }
    if (n === 1) { let s = 0; for (let k = 0; k < 2000; k++) s += p(H_m * (k + 0.5) / 2000) * H_m / 2000; R[0] = s; }
    else { const bounds = [0.0].concat(z.slice(1, -1), [H_m]); for (let k = 0; k < n - 1; k++) seg(bounds[k], bounds[k + 1], k, k + 1); }
    return { p_max_kPa: pm, strut_loads_kN: R.map(x => x * s_m) };
  };
  M["ep.cantilever_sheet_pile_sand"] = o => {
    const { Ho, Kax, Kpx } = o; const FSp = dflt(o.FSp, 2.0), increase = dflt(o.increase, 1.2);
    const ratio = (Kpx / (FSp * Kax)) ** (1 / 3); const d0 = Ho / (ratio - 1);
    return { do_m: d0, d_m: increase * d0 };
  };


  // ---------------- 09 earth pressure (second-pass additions: earth_pressure_ext.py) ----------------
  function coulomb_kp(phi, delta, theta, alpha, psi = 0.0) {
    const num = cos(rad(phi + theta - psi)) ** 2;
    const root = sqrt(sin(rad(phi + delta)) * sin(rad(phi + alpha - psi)) / (cos(rad(delta - theta + psi)) * cos(rad(alpha - theta))));
    return num / (cos(rad(psi)) * cos(rad(theta)) ** 2 * cos(rad(delta - theta + psi)) * (1 - root) ** 2);
  }
  M["ep.mononobe_okabe_passive"] = o => {
    const { phi_deg, delta_deg, gamma, H_m, kh } = o; const theta_deg = dflt(o.theta_deg, 0.0), alpha_deg = dflt(o.alpha_deg, 0.0), kv = dflt(o.kv, 0.0);
    const b = deg(atan(kh / (1 - kv)));
    const Kp = coulomb_kp(phi_deg, delta_deg, theta_deg, alpha_deg), Kpe = coulomb_kp(phi_deg, delta_deg, theta_deg, alpha_deg, b);
    const Pp = 0.5 * gamma * H_m ** 2 * Kp, Ppe = 0.5 * gamma * H_m ** 2 * (1 - kv) * Kpe;
    return { Kp, Kpe, Pp_kN_per_m: Pp, Ppe_kN_per_m: Ppe, dPpe_kN_per_m: Ppe - Pp };
  };
  M["ep.coulomb_trial_wedge"] = o => {
    const { gamma, H, phi_deg, delta_deg } = o; const beta_deg = dflt(o.beta_deg, 90.0), i_deg = dflt(o.i_deg, 0.0), step_deg = dflt(o.step_deg, 0.1);
    let best = [-1e30, null], th = Math.max(phi_deg, i_deg) + step_deg;
    while (th < 180 - beta_deg + 90 && th < beta_deg + 90) {
      if (th <= i_deg || th >= 180) break;
      const W = gamma * H ** 2 / (2 * sin(rad(beta_deg)) ** 2) * sin(rad(beta_deg + th)) * sin(rad(beta_deg + i_deg)) / sin(rad(th - i_deg));
      const P = W * sin(rad(th - phi_deg)) / sin(rad(180 - beta_deg - th + phi_deg + delta_deg));
      if (P > best[0]) best = [P, th];
      th += step_deg;
      if (th > beta_deg) break;
    }
    const w = 90 - beta_deg; const Ka = coulomb_ka(phi_deg, delta_deg, w, i_deg);
    return { Pa_max: best[0], theta_crit_deg: best[1], Ka, Pa_coulomb: 0.5 * gamma * H ** 2 * Ka };
  };
  M["ep.surcharge_wall_pressure"] = o => {
    const { load_type, H, Q, x, z_list } = o; const x2 = dflt(o.x2, null); const m = x / H;
    function s(z) {
      if (z <= 0) return 0.0; const n = z / H;
      if (load_type === "point") return (m <= 0.4 ? 0.28 * n ** 2 / (0.16 + n ** 2) ** 3 : 1.77 * m ** 2 * n ** 2 / (m ** 2 + n ** 2) ** 3) * Q / H ** 2;
      if (load_type === "line") return (m <= 0.4 ? 0.2 * n / (0.16 + n ** 2) ** 2 : 1.28 * m ** 2 * n / (m ** 2 + n ** 2) ** 2) * Q / H;
      if (load_type === "strip") {
        if (nil(x2)) throw new Error("strip load needs x2");
        const b = atan(x2 / z) - atan(x / z), a = atan(x / z) + b / 2;
        return 2 * Q / PI * (b - sin(b) * cos(2 * a));
      }
      throw new Error("load_type must be point, line or strip");
    }
    const N = 2000, h = H / N; let F = 0, Mo = 0;
    for (let k = 0; k <= N; k++) { const z = k * h, wgt = (k === 0 || k === N) ? 1 : (k % 2 ? 4 : 2); F += wgt * s(z); Mo += wgt * s(z) * z; }
    F *= h / 3; Mo *= h / 3;
    return { sigma_h: z_list.map(s), resultant: F, z_resultant: truthy(F) ? Mo / F : 0.0 };
  };

  // ---------------- 11 ground improvement ----------------
  M["gi.sand_cone_field_density"] = o => {
    const { rho_sand, M_cone, M_before, M_after, M_soil, w_pct } = o; const gdm = dflt(o.gamma_d_max, null);
    const V = (M_before - M_after - M_cone) / rho_sand; const g = M_soil * 9.81 / V / 1000, gd = g / (1 + w_pct / 100);
    return { V_hole_m3: V, gamma_kN_m3: g, gamma_d_kN_m3: gd, R_pct: nil(gdm) ? null : 100 * gd / gdm };
  };
  M["gi.vibroflotation_suitability"] = o => {
    const { D10, D20, D50 } = o; const sn = 1.7 * sqrt(3 / D50 ** 2 + 1 / D20 ** 2 + 1 / D10 ** 2);
    const rating = sn <= 10 ? "Excellent" : sn <= 20 ? "Good" : sn <= 30 ? "Fair" : sn <= 50 ? "Poor" : "Unsuitable";
    return { SN: sn, rating };
  };

  // ---------------- 02 index properties ----------------
  M["index.phase_relations_from_mass_volume"] = o => {
    const { V_m3, M_kg, w, Gs } = o; const rho_w = dflt(o.rho_w, 1000.0);
    const rho = M_kg / V_m3, rho_d = rho / (1 + w), e = Gs * rho_w / rho_d - 1, Ms = M_kg / (1 + w);
    return { rho, rho_d, e, n: e / (1 + e), S: w * Gs / e, Vw_m3: w * Ms / rho_w };
  };
  M["index.densities_from_porosity"] = o => {
    const { n, Gs, w } = o; const V_m3 = dflt(o.V_m3, 1.0), rho_w = dflt(o.rho_w, 1000.0);
    const rho = Gs * rho_w * (1 - n) * (1 + w), rho_sat = ((1 - n) * Gs + n) * rho_w;
    return { rho, rho_sat, water_to_saturate_kg: (rho_sat - rho) * V_m3 };
  };
  M["index.relative_density"] = o => {
    const { e_max, e_min } = o; let e = dflt(o.e, null); const gamma = dflt(o.gamma, null), w = dflt(o.w, 0.0), Gs = dflt(o.Gs, 2.65), gamma_w = dflt(o.gamma_w, G_W);
    if (nil(e)) { if (nil(gamma)) throw new Error("give e or gamma"); e = Gs * gamma_w * (1 + w) / gamma - 1; }
    const Dr = (e_max - e) / (e_max - e_min), pct = Dr * 100;
    const description = pct < 15 ? "very loose" : pct < 50 ? "loose" : pct < 70 ? "medium" : pct < 85 ? "dense" : "very dense";
    return { e, Dr, description };
  };
  M["index.shrinkage_limit"] = o => {
    const { M1_g, M2_g, Vi_cm3, Vf_cm3 } = o; const rho_w = dflt(o.rho_w, 1.0);
    return { SL_pct: (M1_g - M2_g) / M2_g * 100 - (Vi_cm3 - Vf_cm3) * rho_w / M2_g * 100 };
  };
  M["index.consistency_indices"] = o => {
    const { LL, PL, w } = o; const cf = dflt(o.clay_fraction_pct, null);
    const PI_ = LL - PL; const A = truthy(cf) ? PI_ / cf : null;
    const cls = A === null ? null : (A < 0.75 ? "inactive" : A <= 1.25 ? "normal" : "active");
    return { PI: PI_, LI: (w - PL) / PI_, CI: (LL - w) / PI_, activity: A, activity_class: cls };
  };
  M["index.gradation_coefficients"] = o => {
    const { D10_mm, D30_mm, D60_mm } = o; const Cu = D60_mm / D10_mm, Cc = D30_mm ** 2 / (D60_mm * D10_mm);
    return { Cu, Cc, well_graded_gravel: Cu >= 4 && 1 <= Cc && Cc <= 3, well_graded_sand: Cu >= 6 && 1 <= Cc && Cc <= 3 };
  };
  M["index.psd_interpolate"] = o => {
    const { sizes_mm, percent_finer, x } = o;
    const pts = sizes_mm.map((d, i) => [d, percent_finer[i]]).sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
    for (let i = 0; i < pts.length - 1; i++) {
      const [d1, p1] = pts[i], [d2, p2] = pts[i + 1];
      if (Math.min(p1, p2) <= x && x <= Math.max(p1, p2) && p2 !== p1) {
        if (d1 <= 0) return { D_mm: x === p2 ? d2 : null };
        const ld = log10(d1) + (x - p1) / (p2 - p1) * (log10(d2) - log10(d1));
        return { D_mm: 10 ** ld };
      }
    }
    throw new Error("x outside data range");
  };
  const a_line = LL => 0.73 * (LL - 20);
  M["index.uscs_classify"] = o => {
    const { F200, F4 } = o; const LL = dflt(o.LL, null), PL = dflt(o.PL, null), Cu = dflt(o.Cu, null), Cc = dflt(o.Cc, null), organic = dflt(o.organic, false);
    const PI_ = (nil(LL) || nil(PL)) ? null : LL - PL;
    function fine_symbol() {
      if (nil(LL) || nil(PL) || PI_ <= 0) return ((truthy(LL) ? LL : 0) < 50) ? "ML" : "MH";
      if (organic) return LL < 50 ? "OL" : "OH";
      if (LL < 50) {
        if (PI_ > 7 && PI_ >= a_line(LL)) return "CL";
        if (4 <= PI_ && PI_ <= 7 && PI_ >= a_line(LL)) return "CL-ML";
        return "ML";
      }
      return PI_ >= a_line(LL) ? "CH" : "MH";
    }
    if (F200 >= 50) {
      const s = fine_symbol();
      const names = { CL: "Lean clay", CH: "Fat clay", ML: "Silt", MH: "Elastic silt", "CL-ML": "Silty clay", OL: "Organic soil", OH: "Organic soil" };
      return { symbol: s, name: names[s], PI: PI_ };
    }
    const coarse = 100 - F200, gravel = 100 - F4, sand = coarse - gravel;
    const G = gravel > coarse / 2; const p = G ? "G" : "S"; const other = G ? sand : gravel;
    const plas = () => ((PI_ === null || PI_ < 4 || PI_ < a_line(LL)) ? "M" : "C");
    const wp = () => { if (nil(Cu) || nil(Cc)) return "P"; const ok = (G ? Cu >= 4 : Cu >= 6) && 1 <= Cc && Cc <= 3; return ok ? "W" : "P"; };
    let s;
    if (F200 < 5) s = p + wp(); else if (F200 > 12) s = p + plas(); else s = p + wp() + "-" + p + plas();
    const base = { G: "gravel", S: "sand" }[p];
    const parts = s.split("-"); const second = parts[parts.length - 1][1];
    const adj = { W: "Well-graded ", P: "Poorly graded ", M: "Silty ", C: "Clayey " }[F200 > 12 ? second : s[1]];
    let name = adj + base;
    if (other >= 15) name += " with " + (G ? "sand" : "gravel");
    return { symbol: s, name, PI: PI_ };
  };
  M["index.aashto_classify"] = o => {
    const { F10, F40, F200, LL, PI: PIx } = o; let g = null;
    if (F200 <= 35) {
      if (F10 <= 50 && F40 <= 30 && F200 <= 15 && PIx <= 6) g = "A-1-a";
      else if (F40 <= 50 && F200 <= 25 && PIx <= 6) g = "A-1-b";
      else if (F40 >= 51 && F200 <= 10 && PIx === 0) g = "A-3";
      else { const hiLL = LL >= 41, hiPI = PIx >= 11; g = hiLL ? (hiPI ? "A-2-7" : "A-2-5") : (hiPI ? "A-2-6" : "A-2-4"); }
    } else {
      const hiLL = LL >= 41, hiPI = PIx >= 11;
      if (!hiPI) g = hiLL ? "A-5" : "A-4"; else if (!hiLL) g = "A-6"; else g = PIx <= LL - 30 ? "A-7-5" : "A-7-6";
    }
    let GI;
    if (["A-1-a", "A-1-b", "A-3", "A-2-4", "A-2-5"].includes(g)) GI = 0.0;
    else if (["A-2-6", "A-2-7"].includes(g)) GI = 0.01 * (F200 - 15) * (PIx - 10);
    else GI = (F200 - 35) * (0.2 + 0.005 * (LL - 40)) + 0.01 * (F200 - 15) * (PIx - 10);
    GI = Math.max(0, pyRound(GI));
    return { group: g, GI, label: `${g}(${GI})` };
  };
  M["index.proctor_curve"] = o => {
    const { mold_volume, moist_weights, water_contents } = o; const Gs = dflt(o.Gs, 2.7), gamma_w = dflt(o.gamma_w, G_W), S = dflt(o.S, 1.0);
    const g = moist_weights.map(W => W / mold_volume);
    const gd = g.map((gi, k) => gi / (1 + water_contents[k]));
    let i = 0; for (let k = 1; k < gd.length; k++) if (gd[k] > gd[i]) i = k;
    let wopt, gmax;
    if (0 < i && i < gd.length - 1) {
      const [x1, x2, x3] = water_contents.slice(i - 1, i + 2), [y1, y2, y3] = gd.slice(i - 1, i + 2);
      const den = (x1 - x2) * (x1 - x3) * (x2 - x3);
      const a = (x3 * (y2 - y1) + x2 * (y1 - y3) + x1 * (y3 - y2)) / den;
      const b = (x3 ** 2 * (y1 - y2) + x2 ** 2 * (y3 - y1) + x1 ** 2 * (y2 - y3)) / den;
      const c = (x2 * x3 * (x2 - x3) * y1 + x3 * x1 * (x3 - x1) * y2 + x1 * x2 * (x1 - x2) * y3) / den;
      wopt = -b / (2 * a); gmax = a * wopt ** 2 + b * wopt + c;
    } else { wopt = water_contents[i]; gmax = gd[i]; }
    const gS = water_contents.map(w => Gs * gamma_w / (1 + w * Gs / S));
    return { gamma: g, gamma_d: gd, gamma_d_max: gmax, w_opt: wopt, gamma_d_S: gS };
  };
  M["index.modified_proctor_empirical"] = o => {
    const { Gs, LL, R4 } = o;
    const rho = (4804574 * Gs - 195.55 * LL ** 2 + 156971 * R4 ** 0.5 - 9527830) ** 0.5;
    const lnw = 1.195e-4 * LL ** 2 - 1.964 * Gs - 6.617e-5 * R4 + 7.651;
    return { rho_d_max: rho, w_opt_pct: exp(lnw) };
  };
  M["index.relative_compaction"] = o => {
    const { W_soil, w, gamma_d_max } = o; let V_hole = dflt(o.V_hole, null); const W_sand = dflt(o.W_sand, null), gamma_sand = dflt(o.gamma_sand, null);
    if (nil(V_hole)) V_hole = W_sand / gamma_sand;
    const gd = W_soil / (1 + w) / V_hole;
    return { gamma_d_field: gd, R: gd / gamma_d_max };
  };

  // ---------------- 14 numerical ----------------
  M["fem.elastic_D_matrix"] = o => {
    const { E, nu } = o; const plane_strain = dflt(o.plane_strain, false);
    const f = E / ((1 + nu) * (1 - 2 * nu)), a = f * (1 - nu), b = f * nu, g = f * (1 - 2 * nu) / 2;
    const D = plane_strain ? [[a, b, b, 0], [b, a, b, 0], [b, b, a, 0], [0, 0, 0, g]]
      : [[a, b, b, 0, 0, 0], [b, a, b, 0, 0, 0], [b, b, a, 0, 0, 0], [0, 0, 0, g, 0, 0], [0, 0, 0, 0, g, 0], [0, 0, 0, 0, 0, g]];
    const G = E / (2 * (1 + nu));
    return { D, K: E / (3 * (1 - 2 * nu)), G, Eu: 3 * G };
  };
  function inv(s1, s2, s3) {
    const p = (s1 + s2 + s3) / 3;
    const J = sqrt(((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2) / 6);
    const th = s1 === s3 ? 0.0 : deg(atan((2 * (s2 - s3) / (s1 - s3) - 1) / sqrt(3)));
    return [p, J, th];
  }
  M["fem.stress_invariants"] = o => { const [p, J, th] = inv(o.s1, o.s2, o.s3); return { p, J, theta_deg: th, q: sqrt(3) * J }; };
  M["fem.mohr_coulomb_yield"] = o => {
    const { s1, s2, s3, phi_deg } = o; const c = dflt(o.c, 0.0);
    const [p, J, th] = inv(s1, s2, s3); const sp = sin(rad(phi_deg)), t = rad(th);
    const g = sp / (cos(t) + sin(t) * sp / sqrt(3));
    const cc = truthy(c) ? c / tan(rad(phi_deg)) : 0.0;
    const F = J - (cc + p) * g;
    return { F, g_theta: g, state: abs(F) < 1e-6 * Math.max(1, J) ? "yield" : (F < 0 ? "elastic" : "inadmissible") };
  };
  M["fem.modified_cam_clay_yield"] = o => {
    const { p, J, p0, MJ } = o; const F = (J / (p * MJ)) ** 2 - (p0 / p - 1);
    return { F, state: abs(F) < 1e-9 ? "yield" : (F < 0 ? "elastic" : "inadmissible") };
  };

  // ---------------- 12 rock ----------------
  function band(v, edges, ratings) { for (let i = 0; i < Math.min(edges.length, ratings.length); i++) if (v >= edges[i]) return ratings[i]; return ratings[ratings.length - 1]; }
  M["rock.rmr89"] = o => {
    const { RQD_pct, spacing_m, condition_rating, groundwater_rating } = o; const UCS = dflt(o.UCS_MPa, null), Is50 = dflt(o.Is50_MPa, null), orientation_adj = dflt(o.orientation_adj, 0.0);
    const rs = !nil(UCS) ? band(UCS, [250, 100, 50, 25, 5, 1, -1], [15, 10, 7, 4, 2, 1, 0]) : band(Is50, [10, 4, 2, 1, -1], [15, 10, 7, 4, 0]);
    const rq = band(RQD_pct, [90, 75, 50, 25, -1], [20, 17, 13, 8, 3]);
    const rsp = band(spacing_m, [2, 0.6, 0.2, 0.06, -1], [20, 15, 10, 8, 5]);
    const R = rs + rq + rsp + condition_rating + groundwater_rating + orientation_adj;
    const cls = [[81, "I", "Very good rock", "20 yr for 15 m span", ">400", ">45"], [61, "II", "Good rock", "1 yr for 10 m span", "300-400", "35-45"],
      [41, "III", "Fair rock", "1 wk for 5 m span", "200-300", "25-35"], [21, "IV", "Poor rock", "10 h for 2.5 m span", "100-200", "15-25"], [-999, "V", "Very poor rock", "30 min for 1 m span", "<100", "<15"]];
    const c = cls.find(x => R >= x[0]);
    return { ratings: { strength: rs, RQD: rq, spacing: rsp, condition: condition_rating, groundwater: groundwater_rating, orientation: orientation_adj },
      RMR: R, class: c[1], description: c[2], stand_up_time: c[3], cohesion_kPa: c[4], friction_deg: c[5] };
  };
  M["rock.q_system"] = o => {
    const { RQD_pct, Jn, Jr, Ja, Jw, SRF } = o; const UCS_MPa = dflt(o.UCS_MPa, 100.0), span_m = dflt(o.span_m, null), ESR = dflt(o.ESR, 1.0);
    const rqd = Math.max(RQD_pct, 10); const Q = rqd / Jn * Jr / Ja * Jw / SRF;
    const bands = [[400, "Exceptionally good"], [100, "Extremely good"], [40, "Very good"], [10, "Good"], [4, "Fair"], [1, "Poor"], [0.1, "Very poor"], [0.01, "Extremely poor"], [0, "Exceptionally poor"]];
    const d = bands.find(([v]) => Q >= v)[1];
    return { Q, description: d, Qc: Q * UCS_MPa / 100, CC_MPa: rqd / Jn / SRF * UCS_MPa / 100, FC_deg: deg(atan(Jr / Ja * Jw)), De: nil(span_m) ? null : span_m / ESR };
  };
  M["rock.point_load_to_ucs"] = o => {
    let Is50 = dflt(o.Is50_MPa, null); const P_kN = dflt(o.P_kN, null), De_mm = dflt(o.De_mm, 50.0), k = dflt(o.k, 20.0);
    if (nil(Is50)) { const Is = P_kN * 1000 / De_mm ** 2; Is50 = (De_mm / 50) ** 0.45 * Is; }
    const cl = band(Is50, [10, 3, 1, 0.3, 0.1, -1], ["Extremely high", "Very high", "High", "Medium", "Low", "Very low"]);
    return { Is50_MPa: Is50, UCS_MPa: k * Is50, strength_class: cl };
  };
  M["rock.hoek_brown"] = o => {
    const { sigma3_MPa, sigma_ci_MPa, mb, s } = o; const a = dflt(o.a, 0.5);
    return { sigma1_MPa: sigma3_MPa + sigma_ci_MPa * (mb * sigma3_MPa / sigma_ci_MPa + s) ** a };
  };

  // ---------------- 04 seepage ----------------
  M["seep.constant_head_test"] = o => ({ k_cm_s: o.Q * o.L / (o.A * o.h * o.t) });
  M["seep.falling_head_test"] = o => ({ k: o.a * o.L / (o.A * o.t) * ln(o.h1 / o.h2) });
  M["seep.absolute_permeability"] = o => ({ K_cm2: o.k * o.eta / dflt(o.gamma_w, 1.0) });
  M["seep.empirical_k"] = o => {
    const D10 = dflt(o.D10_mm, null), ch = dflt(o.c_hazen, 1.0), k1 = dflt(o.k1, null), e1 = dflt(o.e1, null), e2 = dflt(o.e2, null);
    const f = e => e ** 3 / (1 + e);
    return { k_hazen_cm_s: nil(D10) ? null : ch * D10 ** 2, k2_cm_s: nil(k1) ? null : k1 * f(e2) / f(e1) };
  };
  M["seep.layered_k"] = o => {
    const { H, k } = o; const n = Math.min(H.length, k.length);
    let a = 0, b = 0; for (let i = 0; i < n; i++) { a += H[i] * k[i]; b += H[i] / k[i]; }
    const kH = a / sum(H), kV = sum(H) / b;
    return { kH, kV, ratio: kH / kV };
  };
  M["seep.flow_net"] = o => {
    const { kx, kz, H1, H2, Nf, Nd } = o; const n_drops = dflt(o.n_drops, null);
    const H = H1 - H2, dH = H / Nd;
    return { q: sqrt(kx * kz) * H * Nf / Nd, dH, heads: nil(n_drops) ? null : n_drops.map(n => H1 - n * dH) };
  };
  M["seep.casagrande_earth_dam"] = o => {
    const { alpha_deg, beta_deg, B, H, Hd, k } = o; const a = rad(alpha_deg), b = rad(beta_deg);
    const d = 0.3 * H / tan(b) + (Hd - H) / tan(b) + B + Hd / tan(a);
    const L = d / cos(a) - sqrt(d ** 2 / cos(a) ** 2 - H ** 2 / sin(a) ** 2);
    return { d, L, q: k * L * tan(a) * sin(a) };
  };
  M["seep.heave_and_seepage_force"] = o => {
    const gamma_w = dflt(o.gamma_w, 9.81), i = dflt(o.i, null), ge = dflt(o.gamma_eff, null), D = dflt(o.D, null), Co = dflt(o.Co, null), dH = dflt(o.dH, null);
    return { seepage_force_per_volume: nil(i) ? null : i * gamma_w, i_cr: nil(ge) ? null : ge / gamma_w, FS_heave: nil(D) ? null : D * ge / (Co * gamma_w * dH) };
  };
  M["seep.pumping_test"] = o => {
    const { q, r1, r2, h1, h2 } = o; const H = dflt(o.H, null); const lg = log10(r1 / r2);
    return { k_unconfined_m_s: 2.303 * q * lg / (PI * (h1 ** 2 - h2 ** 2)), k_confined_m_s: nil(H) ? null : q * lg / (2.727 * H * (h1 - h2)) };
  };

  // ---------------- 13 seismic ----------------
  M["seismic.liquefaction_screening"] = o => {
    const { D50_mm, saturated } = o; const Dr = dflt(o.Dr_pct, null), fines = dflt(o.fines_pct, null);
    const g = (0.07 <= D50_mm && D50_mm <= 0.6) ? "most susceptible" : (0.02 <= D50_mm && D50_mm <= 2.0) ? "potentially susceptible" : "outside range";
    const notes = [];
    if (!nil(fines) && fines > 35) notes.push("High fines content reduces tendency to liquefy (Charles p176).");
    const loose = nil(Dr) || Dr < 50;
    const sus = g !== "outside range" && !!saturated && loose;
    if (sus) notes.push("Carry out detailed liquefaction assessment (GEC6 p116 -> FHWA GEC 3).");
    return { grading: g, susceptible: sus, notes };
  };


  // ---------------- 13 seismic (second-pass additions) ----------------
  M["seismic.csr_seed_idriss"] = o => {
    const { amax_g, sigma_v, sigma_v_eff, z_m } = o; let rd;
    if (z_m <= 9.15) rd = 1.0 - 0.00765 * z_m; else if (z_m <= 23) rd = 1.174 - 0.0267 * z_m;
    else throw new Error("rd expressions (Eq 9.35) valid only to 23 m");
    return { rd, CSR: 0.65 * amax_g * sigma_v / sigma_v_eff * rd };
  };
  function crr_spt_clean(n1cs) { if (n1cs >= 30) return Infinity; return 1 / (34 - n1cs) + n1cs / 135 + 50 / (10 * n1cs + 45) ** 2 - 1 / 200; }
  M["seismic.liquefaction_spt"] = o => {
    const { N_m, sigma_v_eff, FC_pct, CSR } = o; const CE = dflt(o.CE, 1.0), CB = dflt(o.CB, 1.0), CR = dflt(o.CR, 1.0), CS = dflt(o.CS, 1.0), MSF = dflt(o.MSF, 1.0), CRR75 = dflt(o.CRR75, null);
    const CN = Math.min(2.2 / (1.2 + sigma_v_eff / 101.3), 1.7); const n160 = N_m * CN * CE * CB * CR * CS;
    let a, b;
    if (FC_pct <= 5) { a = 0.0; b = 1.0; } else if (FC_pct < 35) { a = exp(1.76 - 190 / FC_pct ** 2); b = 0.99 + FC_pct ** 1.5 / 1000; } else { a = 5.0; b = 1.2; }
    const n1cs = a + b * n160; const crr = !nil(CRR75) ? CRR75 : crr_spt_clean(n1cs);
    return { CN, N1_60: n160, alpha: a, beta: b, N1_60cs: n1cs, CRR75: crr, FS: crr / CSR * MSF };
  };
  M["seismic.liquefaction_cpt"] = o => {
    const { qc_kPa, fs_kPa, sigma_v, sigma_v_eff, CSR } = o; const MSF = dflt(o.MSF, 1.0); const pa = 101.3, notes = [];
    const F = fs_kPa / (qc_kPa - sigma_v) * 100;
    const ic = n => { const Q = (qc_kPa - sigma_v) / pa * (pa / sigma_v_eff) ** n; return sqrt((3.47 - log10(Q)) ** 2 + (1.22 + log10(F)) ** 2); };
    let n = 1.0, I = ic(n);
    if (I > 2.6) notes.push("Ic>2.6 with n=1: clayey, likely non-liquefiable; sample and test (Chinese criteria).");
    else { n = 0.5; I = ic(n); if (I > 2.6) { n = 0.7; I = ic(n); notes.push("Very silty / possibly plastic: n=0.7; sample and test."); } }
    if (I >= 2.4) notes.push("Ic>=2.4: NCEER recommends sampling and testing.");
    const qc1n = (pa / sigma_v_eff) ** n * qc_kPa / pa;
    const Kc = I <= 1.64 ? 1.0 : -0.403 * I ** 4 + 5.581 * I ** 3 - 21.63 * I ** 2 + 33.75 * I - 17.88;
    const qcs = Kc * qc1n; let crr;
    if (qcs < 50) crr = 0.833 * qcs / 1000 + 0.05; else if (qcs < 160) crr = 93 * (qcs / 1000) ** 3 + 0.08;
    else { crr = Infinity; notes.push("(qc1N)cs>=160: outside Eq 9.44 (dense, non-liquefiable)."); }
    return { n, Ic: I, qc1N: qc1n, Kc, qc1N_cs: qcs, CRR75: crr, FS: crr / CSR * MSF, notes };
  };
  M["seismic.chinese_criteria"] = o => {
    const c = { clay_lt_15pct: o.clay_lt5um_pct < 15, LL_lt_35: o.LL_pct < 35, "w_gt_0.9LL": o.w_pct > 0.9 * o.LL_pct };
    return { potentially_liquefiable: Object.values(c).every(Boolean), checks: c };
  };
  M["seismic.pseudostatic_planar_slope"] = o => {
    const { H_m, beta_deg, theta_deg, gamma, c, phi_deg, kh } = o; const kv = dflt(o.kv, 0.0); const t = rad(theta_deg);
    const W = 0.5 * gamma * H_m ** 2 * (1 / tan(t) - 1 / tan(rad(beta_deg))); const L = H_m / sin(t);
    const R = c * L + ((W - kv * W) * cos(t) - kh * W * sin(t)) * tan(rad(phi_deg));
    const D = (W - kv * W) * sin(t) + kh * W * cos(t);
    return { W_kN_per_m: W, L_m: L, FS: R / D };
  };
  M["seismic.pseudostatic_circular_undrained"] = o => {
    const { c, R_m, alpha_deg, W_kN_per_m, L1_m, L2_m, kh } = o; const kv = dflt(o.kv, 0.0);
    return { FS: c * R_m * rad(alpha_deg) * R_m / ((W_kN_per_m - kv * W_kN_per_m) * L1_m + kh * W_kN_per_m * L2_m) };
  };
  M["seismic.newmark_sliding_block"] = o => {
    const { phi_deg, beta_deg, vmax_cm_s, amax_g } = o; const ky = dflt(o.ky, null);
    const k = !nil(ky) ? ky : tan(rad(phi_deg - beta_deg));
    return { ky: k, u_max_cm: vmax_cm_s ** 2 / (2 * k * 981) * amax_g / k };
  };
  M["seismic.makdisi_seed"] = o => {
    const { vs_cm_s, H_cm, amax_cm_s2, chart_ratio_s } = o; const w = 2.404 * vs_cm_s / H_cm, T0 = 2 * PI / w;
    return { omega1: w, T0_s: T0, U_cm: chart_ratio_s * amax_cm_s2 * T0 };
  };

  // ---------------- 06 shear strength ----------------
  M["shear.mohr_coulomb_fit"] = o => {
    const { normal, shear } = o; const area = dflt(o.area_m2, null), fcz = dflt(o.force_cohesion_zero, false);
    const k = truthy(area) ? 1.0 / (1000 * area) : 1.0;
    const s = normal.map(x => x * k), t = shear.map(y => y * k); const n = Math.min(s.length, t.length);
    let slope, c;
    if (fcz) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += s[i] * t[i]; } for (const x of s) b += x * x; slope = a / b; c = 0.0; }
    else {
      const ms = sum(s) / s.length, mt = sum(t) / s.length; let a = 0, b = 0;
      for (let i = 0; i < n; i++) a += (s[i] - ms) * (t[i] - mt); for (const x of s) b += (x - ms) ** 2;
      slope = a / b; c = mt - slope * ms;
    }
    return { c, phi_deg: deg(atan(slope)), sigma: s, tau: t };
  };
  M["shear.triaxial_phi_from_circle"] = o => {
    const { sigma3, deviator_f } = o; const u_f = dflt(o.u_f, 0.0); const s1 = sigma3 + deviator_f;
    const pt = deg(asin(deviator_f / (s1 + sigma3))), pe = deg(asin(deviator_f / (s1 + sigma3 - 2 * u_f)));
    return { phi_total_deg: pt, phi_eff_deg: pe, theta_deg: 45 + pe / 2 };
  };
  M["shear.mohr_coulomb_sigma1_at_failure"] = o => {
    const { sigma3, phi_deg } = o; const c = dflt(o.c, 0.0); const t = tan(rad(45 + phi_deg / 2));
    const s1 = sigma3 * t * t + 2 * c * t; return { sigma1: s1, deviator: s1 - sigma3 };
  };
  M["shear.pq_envelope"] = o => { const p = rad(o.phi_deg), c = dflt(o.c, 0.0); return { alpha_deg: deg(atan(sin(p))), m: c * cos(p) }; };
  M["shear.skempton_pore_pressure"] = o => ({ du: dflt(o.B, 1.0) * (o.d_sigma3 + o.A * (o.d_sigma1 - o.d_sigma3)) });
  M["shear.undrained_from_uc"] = o => {
    const { qu } = o; const qr = dflt(o.qu_remoulded, null);
    const bands = [[25, "Very soft"], [80, "Soft to medium"], [150, "Stiff"], [400, "Very stiff"], [1e12, "Hard"]];
    const cons = bands.find(([lim]) => qu < lim)[1];
    return { cu: qu / 2, sensitivity: !truthy(qr) ? null : qu / qr, consistency: cons };
  };
  M["shear.csm_undrained_strength"] = o => {
    const { phi_cs_deg, Lambda, Ro, p0_eff } = o; const s = sin(rad(phi_cs_deg)); const Mc = 6 * s / (3 - s);
    const r = Mc / 2 * (Ro / 2) ** Lambda; return { Mc, su: r * p0_eff, su_ratio: r };
  };

  // ---------------- 01 site investigation ----------------
  M["si.spt_n60"] = o => ({ N60: o.N * dflt(o.eta_H, 60) * dflt(o.eta_B, 1.0) * dflt(o.eta_S, 1.0) * dflt(o.eta_R, 1.0) / 60 });
  M["si.spt_overburden_correction"] = o => {
    const pa = dflt(o.pa, TSF), CN_max = dflt(o.CN_max, 2.0); const CN = Math.min(CN_max, (pa / o.sigma_v_eff) ** 0.5);
    return { CN, N1_60: CN * o.N60 };
  };
  M["si.spt_friction_angle"] = o => {
    const { N60, sigma_v_eff } = o; const pa = dflt(o.pa, PA_DAS), N1_60 = dflt(o.N1_60, null);
    const phi = deg(atan((N60 / (12.2 + 20.3 * sigma_v_eff / pa)) ** 0.34));
    const peck = nil(N1_60) ? null : 27.1 + 0.3 * N1_60 - 0.00054 * N1_60 ** 2;
    return { phi_schmertmann_deg: phi, phi_peck_deg: peck };
  };
  M["si.spt_clay_consistency"] = o => {
    const { N60 } = o; const pa = dflt(o.pa, PA_DAS);
    const table = [[2, "Very soft", [0, 25]], [8, "Soft to medium", [25, 80]], [15, "Stiff", [80, 150]], [30, "Very stiff", [150, 400]], [1e9, "Hard", [400, null]]];
    let name, rng; for (const [lim, nm, rg] of table) { name = nm; rng = rg; if (N60 < lim) break; }
    return { qu_kPa: 0.58 * N60 ** 0.72 * pa, consistency: name, qu_range_table_kPa: rng.slice() };
  };
  M["si.sampler_area_ratio"] = o => { const a = (o.Do ** 2 - o.Di ** 2) / o.Di ** 2 * 100; return { Ar_pct: a, undisturbed: a <= 10 }; };
  M["si.vane_shear"] = o => {
    const { T_kNm, d_m, h_m } = o; const PIx = dflt(o.PI, null);
    const cu = T_kNm / (PI * (d_m ** 2 * h_m / 2 + d_m ** 3 / 6));
    const lam = nil(PIx) ? null : 1.7 - 0.54 * log10(PIx);
    return { cu_vane_kPa: cu, lambda: lam, cu_design_kPa: lam === null ? null : lam * cu };
  };
  M["si.cpt_correlations"] = o => {
    const { qc_kPa } = o; const sv = dflt(o.sigma_v_kPa, 0.0), sve = dflt(o.sigma_v_eff_kPa, null), fs = dflt(o.fs_kPa, null), NK = dflt(o.NK, 18.3),
      D50 = dflt(o.D50_mm, null), pa = dflt(o.pa, PA_DAS);
    let phi = null; if (truthy(sve)) phi = deg(atan(0.1 + 0.38 * log10(qc_kPa / sve)));
    const n60 = nil(D50) ? null : (qc_kPa / pa) / (7.6429 * D50 ** 0.26);
    return { cu_kPa: (qc_kPa - sv) / NK, phi_deg: phi, Es_2qc_kPa: 2 * qc_kPa, N60_est: n60, Rf_pct: nil(fs) ? null : fs / qc_kPa * 100 };
  };
  M["si.core_recovery_rqd"] = o => {
    const { run_length_m, piece_lengths_m } = o; const rec = sum(piece_lengths_m) / run_length_m;
    const rqd = sum(piece_lengths_m.filter(p => p >= 0.1)) / run_length_m * 100;
    const q = rqd < 25 ? "Very poor" : rqd < 50 ? "Poor" : rqd < 75 ? "Fair" : rqd < 90 ? "Good" : "Excellent";
    return { recovery: rec, RQD_pct: rqd, quality: q };
  };
  M["si.seismic_refraction_two_layer"] = o => ({ Z1_m: o.xc / 2 * sqrt((o.v2 - o.v1) / (o.v2 + o.v1)) });
  M["si.boring_plan"] = o => {
    const stories = dflt(o.stories, 1), heavy = dflt(o.heavy, false), project = dflt(o.project, "multistory"), L = dflt(o.site_length_m, null);
    const zb = (heavy ? 6 : 3) * stories ** 0.7;
    const sp = { "one-story": [25, 30], multistory: [15, 25], highway: [250, 300], earth_dam: [25, 50], subdivision: [60, 100] }[project];
    if (!sp) throw new Error("unknown project type");
    const n = nil(L) ? null : Math.ceil(L / sp[1]) + 1;
    return { zb_m: zb, spacing_m: sp.slice(), n_borings_min: n };
  };

  // ---------------- 10 slope stability ----------------
  M["slope.infinite_slope"] = o => {
    const { phi_deg, gamma, gamma_sat, z_m, beta_deg } = o; const c = dflt(o.c, 0.0), m = dflt(o.m, 0.0), FS_target = dflt(o.FS_target, 1.0), gamma_w = dflt(o.gamma_w, 9.81);
    const b = rad(beta_deg), t = tan(rad(phi_deg)), gs = gamma_sat - gamma_w;
    const num = c + (gamma * (1 - m) + gs * m) * z_m * cos(b) ** 2 * t;
    const den = (gamma * (1 - m) + gamma_sat * m) * z_m * sin(b) * cos(b);
    return { FS: num / den, beta_safe_dry_deg: deg(atan(t / FS_target)), beta_safe_seepage_deg: deg(atan(gs / gamma_sat * t / FS_target)) };
  };
  M["slope.culmann"] = o => {
    const { gamma, c, phi_deg, beta_deg } = o; const FS = dflt(o.FS, 1.0);
    const cd = c / FS, pd = deg(atan(tan(rad(phi_deg)) / FS));
    const H = 4 * cd / gamma * sin(rad(beta_deg)) * cos(rad(pd)) / (1 - cos(rad(beta_deg - pd)));
    return { H, phi_d_deg: pd };
  };
  M["slope.taylor_chart"] = o => {
    const { gamma, c } = o; const m = dflt(o.m, null), H = dflt(o.H, null), trials = dflt(o.trials, null), phi_deg = dflt(o.phi_deg, null);
    const res = { Hcr: nil(m) ? null : c / (gamma * m), trial_results: null, FS_converged: null };
    if (truthy(trials)) {
      const tr = [];
      for (const [fsp, Ns] of trials) { const pd = deg(atan(tan(rad(phi_deg)) / fsp)); tr.push([fsp, pd, Ns, c / (Ns * gamma * H)]); }
      res.trial_results = tr;
      if (tr.length === 1) res.FS_converged = tr[0][3];
      else {
        const d = tr.map(t => t[3] - t[0]);
        for (let i = 0; i < tr.length - 1; i++) {
          if (d[i] === 0 || d[i] * d[i + 1] <= 0) { const f = d[i] === d[i + 1] ? 0 : d[i] / (d[i] - d[i + 1]); res.FS_converged = tr[i][0] + f * (tr[i + 1][0] - tr[i][0]); break; }
        }
      }
    }
    return res;
  };
  const slicesOf = S => S.map(s => [s.W, rad(s.alpha_deg), dflt(s.dL, null), dflt(s.b, null), dflt(s.u, 0.0), dflt(s.ru, null)]);
  M["slope.ordinary_method_of_slices"] = o => {
    const t = tan(rad(o.phi_deg)); let R = 0, D = 0, SC = 0;
    for (const [W, a, dL, , u] of slicesOf(o.slices)) { R += o.c * dL + (W * cos(a) - u * dL) * t; D += W * sin(a); SC += W * cos(a); }
    return { FS: R / D, sum_W_sin: D, sum_W_cos: SC };
  };
  M["slope.bishop_simplified"] = o => {
    const { slices, phi_deg } = o; const c = dflt(o.c, 0.0), su = dflt(o.su, null), FS0 = dflt(o.FS0, 1.0);
    const t = tan(rad(phi_deg)), S = slicesOf(slices); let FS = FS0; const D = sum(S.map(([W, a]) => W * sin(a)));
    let it;
    for (it = 1; it < 200; it++) {
      let num = 0.0;
      for (const [W, a, , b, u, ru] of S) { const uterm = ru !== null ? W * ru : u * b; num += (c * b + (W - uterm) * t) / (cos(a) + sin(a) * t / FS); }
      const nw = num / D;
      if (abs(nw - FS) < 1e-5) { FS = nw; break; }
      FS = nw;
    }
    if (it === 200) it = 199;
    const tsa = nil(su) ? null : sum(S.map(([W, a, , b]) => su * b / cos(a))) / D;
    return { FS, FS_tsa: tsa, iterations: it };
  };
  M["slope.bishop_morgenstern_chart"] = o => ({ FS: o.m_prime - o.n_prime * o.ru });
  M["slope.janbu_chart"] = o => {
    const { Ncf, c_values, weights, Pd } = o; let a = 0; const n = Math.min(c_values.length, weights.length);
    for (let i = 0; i < n; i++) a += c_values[i] * weights[i];
    const cav = a / sum(weights); return { c_av: cav, FS: Ncf * cav / Pd };
  };
  M["slope.sliding_block"] = o => ({ FS: (o.c * o.L + dflt(o.W, 0.0) * tan(rad(dflt(o.phi_deg, 0.0))) + o.Pp) / o.Pa });

  // ---------------- 03 stresses ----------------
  M["stress.effective_stress_profile"] = o => {
    const { layers, z_w, depths } = o; const gamma_w = dflt(o.gamma_w, G_W), surcharge = dflt(o.surcharge, 0.0);
    const sv = [], uu = [], se = [];
    for (const z of depths) {
      let s = surcharge, top = 0.0;
      for (const L of layers) {
        const bot = top + L.thickness; if (z <= top) break;
        const seg_top = top, seg_bot = Math.min(bot, z);
        const dry = Math.max(0.0, Math.min(seg_bot, z_w) - seg_top), wet = (seg_bot - seg_top) - dry;
        const g = L.gamma !== undefined ? L.gamma : L.gamma_sat, gs = L.gamma_sat !== undefined ? L.gamma_sat : L.gamma;
        s += dry * g + wet * gs; top = bot;
      }
      const u = gamma_w * Math.max(0.0, z - z_w); sv.push(s); uu.push(u); se.push(s - u);
    }
    return { sigma_v: sv, u: uu, sigma_v_eff: se };
  };
  M["stress.excavation_heave_artesian"] = o => ({ H_max: o.H_clay - dflt(o.FS, 1.0) * o.h_w * dflt(o.gamma_w, G_W) / o.gamma_sat });
  M["stress.mohr_circle"] = o => {
    const { sigma_x, sigma_y, tau_xy } = o; const theta = dflt(o.theta_deg, 0.0);
    const c = (sigma_x + sigma_y) / 2, r = Math.hypot((sigma_y - sigma_x) / 2, tau_xy), t = rad(theta);
    const sn = c + (sigma_y - sigma_x) / 2 * cos(2 * t) + tau_xy * sin(2 * t), tn = (sigma_y - sigma_x) / 2 * sin(2 * t) - tau_xy * cos(2 * t);
    return { sigma_1: c + r, sigma_3: c - r, tau_max: r, sigma_n: sn, tau_n: tn };
  };
  M["stress.boussinesq_point_load"] = o => {
    const I1 = 3 / (2 * PI) * (1 / ((o.r_m / o.z_m) ** 2 + 1)) ** 2.5; return { I1, delta_sigma_z: o.P_kN / o.z_m ** 2 * I1 };
  };
  M["stress.line_load"] = o => ({ delta_sigma_z: 2 * o.q_kN_per_m * o.z_m ** 3 / (PI * (o.x_m ** 2 + o.z_m ** 2) ** 2) });
  M["stress.strip_load"] = o => {
    const { q, B_m, x_m, z_m } = o; const b = B_m / 2;
    const a1 = Math.atan2(x_m + b, z_m), a2 = Math.atan2(x_m - b, z_m), beta = a1 - a2, delta = a2;
    const r = (beta + sin(beta) * cos(beta + 2 * delta)) / PI; return { delta_sigma_z: q * r, ratio: r };
  };
  M["stress.circular_load"] = o => {
    const { q, R_m, z_m } = o; const r_m = dflt(o.r_m, 0.0), n = dflt(o.n, 200);
    if (r_m === 0) return { delta_sigma_z: q * (1 - (1 / ((R_m / z_m) ** 2 + 1)) ** 1.5) };
    let s = 0.0; const dr = R_m / n, dt = 2 * PI / (2 * n);
    for (let i = 0; i < n; i++) { const rr = (i + 0.5) * dr;
      for (let j = 0; j < 2 * n; j++) { const t = (j + 0.5) * dt, dx = rr * cos(t) - r_m, dy = rr * sin(t), rho2 = dx * dx + dy * dy + z_m * z_m;
        s += 3 * z_m ** 3 / (2 * PI * rho2 ** 2.5) * rr * dr * dt; } }
    return { delta_sigma_z: q * s };
  };
  function I3(m, n) {
    const m2 = m * m, n2 = n * n, a = 2 * m * n * sqrt(m2 + n2 + 1), d = m2 + n2 + 1;
    const t1 = a / (d + m2 * n2) * (m2 + n2 + 2) / d, den = d - m2 * n2;
    const t2 = den > 0 ? atan(a / den) : den < 0 ? PI + atan(a / den) : PI / 2;
    return (t1 + t2) / (4 * PI);
  }
  M["stress.rectangle_corner"] = o => { const I = I3(o.B_m / o.z_m, o.L_m / o.z_m); return { I3: I, delta_sigma_z: o.q * I }; };
  M["stress.embankment_osterberg"] = o => {
    const { qo, B1_m, B2_m, z_m } = o; const a2 = atan(B1_m / z_m), a1 = atan((B1_m + B2_m) / z_m) - a2;
    const I = ((B1_m + B2_m) / B2_m * (a1 + a2) - B1_m / B2_m * a2) / PI; return { I2: I, delta_sigma_z: qo * I };
  };
  M["stress.two_to_one"] = o => ({ delta_sigma_z: o.q * o.B_m * o.L_m / ((o.B_m + o.z_m) * (o.L_m + o.z_m)) });


  // ================= third-pass additions (deep_foundations_ext, difficult_ground_ext, dynamics_ext,
  // ground_improvement_ext, rock_ext, offshore) =================
  M["pile.hiley_formula"] = o => { const { eta_h, W, h, s, C, Wp, Cr } = o; const R = Wp / W; return { Qu: eta_h * W * h / (s + C / 2) * (1 + Cr ** 2 * R) / (1 + R), R }; };
  M["pile.enr_formula"] = o => {
    const { W, h_cm, s_cm } = o; const hammer = dflt(o.hammer, "drop"), a_cm2 = dflt(o.a_cm2, 0.0), p_kg_cm2 = dflt(o.p_kg_cm2, 0.0), C_cm = dflt(o.C_cm, null);
    const C = !nil(C_cm) ? C_cm : (hammer === "drop" ? 2.5 : 0.25);
    const En = hammer === "double" ? (W + a_cm2 * p_kg_cm2) * h_cm : W * h_cm;
    return { Qa_kg: En / (6 * (s_cm + C)), C_cm: C };
  };
  M["pile.uplift_capacity"] = o => {
    const { soil, L, d } = o; const alpha = dflt(o.alpha, null), cu = dflt(o.cu, null), q_avg = dflt(o.q_avg, null), Ks = dflt(o.Ks, null), delta_deg = dflt(o.delta_deg, null), Fs = dflt(o.Fs, 3.0);
    const As = PI * d * L; let P;
    if (soil === "clay") P = alpha * cu * As; else if (soil === "sand") P = 2 / 3 * q_avg * Ks * tan(rad(delta_deg)) * As; else throw new Error("soil must be clay or sand");
    return { As, P_ul_net: P, P_allow: P / Fs };
  };
  M["pile.drilled_pier_clay"] = o => {
    const { cu_kPa, L_m, d_m, alpha } = o; const db_m = dflt(o.db_m, null), excl = dflt(o.excl_bottom_m, null), Fs = dflt(o.Fs, 2.5);
    const db = truthy(db_m) ? db_m : d_m, ex = nil(excl) ? d_m : excl;
    const qb = 9 * cu_kPa, Qb = PI * db ** 2 / 4 * qb, Le = L_m - (1.5 + ex), Qf = alpha * cu_kPa * PI * d_m * Le;
    return { qb_kPa: qb, Qb_kN: Qb, L_eff_m: Le, Qf_kN: Qf, Qu_kN: Qb + Qf, Qa_kN: (Qb + Qf) / Fs };
  };
  M["pile.layered_static_capacity"] = o => {
    const { B_m, layers, toe } = o; const p = PI * B_m, At = PI * B_m ** 2 / 4;
    const fs = layers.map(L => ("alpha" in L) ? L.alpha * L.su : L.beta * L.sigma_v);
    let Qs = 0; for (let i = 0; i < Math.min(fs.length, layers.length); i++) Qs += fs[i] * p * layers[i].L;
    let qt = ("cu" in toe) ? 9 * toe.cu : toe.Nt * toe.sigma_t;
    if (!nil(toe.q_limit)) qt = Math.min(qt, toe.q_limit);
    return { perimeter_m: p, At_m2: At, fs_kPa: fs, Qs_kN: Qs, qt_kPa: qt, Qt_kN: qt * At, Qu_kN: Qs + qt * At };
  };
  M["pile.ec7_load_test_resistance"] = o => {
    const { Rcm_list, xi1, xi2, gamma_t } = o; const m = sum(Rcm_list) / Rcm_list.length, mn = Math.min(...Rcm_list), k = Math.min(m / xi1, mn / xi2);
    return { Rcm_mean: m, Rcm_min: mn, Rck: k, Rcd: k / gamma_t };
  };
  M["pile.group_block_capacity_clay"] = o => {
    const { n, Qu_single_kN, B1_m, B2_m, layers, cu_toe_kPa, s_over_b } = o; const cap = dflt(o.cap_in_contact, false);
    const L = sum(layers.map(x => x[0])), Bw = Math.min(B1_m, B2_m), Bl = Math.max(B1_m, B2_m);
    const Nc = Math.min(5 * (1 + L / (5 * Bw)) * (1 + Bw / (5 * Bl)), 9.0);
    const Qb = sum(layers.map(([h, c]) => 2 * (B1_m + B2_m) * h * c)) + B1_m * B2_m * cu_toe_kPa * Nc;
    const nQu = n * Qu_single_kN, eb = Qb / nQu, cu_min = Math.min(...layers.map(x => x[1]));
    const er = (cu_min < 95 && !cap) ? (s_over_b <= 3 ? 0.7 : s_over_b >= 6 ? 1.0 : 0.4 + 0.1 * s_over_b) : 1.0;
    const eg = Math.min(eb, er, 1.0);
    return { nQu_kN: nQu, Nc, Qu_block_kN: Qb, eta_block: eb, eta_rule: er, eta_g: eg, Qu_group_kN: eg * nQu };
  };
  M["pile.group_settlement_clay_2to1"] = o => {
    const { Q_kN, B_m, Lg_m, layers } = o; const dps = [], Ss = [];
    for (const [H, z, p0, Cc, e0] of layers) { const dp = Q_kN / ((B_m + z) * (Lg_m + z)); dps.push(dp); Ss.push(Cc * H / (1 + e0) * log10((p0 + dp) / p0)); }
    return { dp_kPa: dps, S_layers_m: Ss, S_total_m: sum(Ss) };
  };
  M["pile.broms_lateral_clay_long"] = o => {
    const { cu_kPa, d_m, My_kNm } = o; const e_m = dflt(o.e_m, 0.0);
    const a = 0.5 / (9 * cu_kPa * d_m), b = e_m + 1.5 * d_m, Hu = (-b + sqrt(b * b + 4 * a * My_kNm)) / (2 * a);
    return { Hu_kN: Hu, f_m: Hu / (9 * cu_kPa * d_m) };
  };
  M["difficult.collapse_potential"] = o => {
    const de_c = dflt(o.de_c, null), e0 = dflt(o.e0, null), r_ = dflt(o.dH_over_H, null);
    const cp = 100 * (!nil(de_c) ? de_c / (1 + e0) : r_);
    const sev = cp <= 1 ? "no problem" : cp <= 5 ? "moderate trouble" : cp <= 10 ? "trouble" : cp <= 20 ? "severe trouble" : "very severe trouble";
    return { Cp_pct: cp, severity: sev };
  };
  M["difficult.collapse_settlement"] = o => { const { e0, de_n, de_c, Hc } = o; const a = de_n / (1 + e0) * Hc, b = de_c / (1 + e0) * Hc; return { S_load: a, S_collapse: b, S_total: a + b }; };
  const trap = pts => { let t = 0; for (let i = 0; i < pts.length - 1; i++) { const [z1, s1] = pts[i], [z2, s2] = pts[i + 1]; t += (z2 - z1) * (s1 + s2) / 2; } return t; };
  const interpPts = (pts, d) => { for (let i = 0; i < pts.length - 1; i++) { const [z1, s1] = pts[i], [z2, s2] = pts[i + 1]; if (z1 <= d && d <= z2) return z2 > z1 ? s1 + (s2 - s1) * (d - z1) / (z2 - z1) : s1; } return pts[pts.length - 1][1]; };
  M["difficult.swell_navy_undercut"] = o => {
    const allow = dflt(o.allowable_swell, null); const pts = o.profile.map(([z, s]) => [Number(z), Number(s) / 100]);
    const tot = trap(pts); let u = null;
    if (!nil(allow)) {
      const rem = d => trap([[d, interpPts(pts, d)]].concat(pts.filter(p => p[0] > d)));
      let lo = pts[0][0], hi = pts[pts.length - 1][0];
      if (rem(lo) <= allow) u = 0.0;
      else { for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (rem(mid) > allow) lo = mid; else hi = mid; } u = (lo + hi) / 2; }
    }
    return { total_swell: tot, undercut_depth: u };
  };
  M["difficult.swell_van_der_merwe"] = o => {
    const PE = { "very high": 1.0, high: 0.5, medium: 0.25, low: 0.0 }; let D0 = 0.0; const F = [], S = [];
    for (const [t, rating] of o.layers) { const Dm = D0 + t / 2, f = 10 ** (-Dm / 20); F.push(f); const pe = PE[String(rating).toLowerCase()]; if (pe === undefined) throw new Error("unknown rating " + rating); S.push(pe * t * f); D0 += t; }
    return { F, S_layers_in: S, S_total_in: sum(S) };
  };
  M["seismic.machine_foundation_vertical_lysmer"] = o => {
    const { r0, W_lb, G_psi, nu, gamma_soil_pcf, Q0_lb, f_op_rpm } = o; const z_allow_in = dflt(o.z_allow_in, 0.002);
    const kz = 4 * G_psi * r0 / (1 - nu), Bz = (1 - nu) / 4 * W_lb / (gamma_soil_pcf * (r0 / 12) ** 3), Dz = 0.425 / sqrt(Bz);
    const fn = sqrt(kz * 386.0 / W_lb) / (2 * PI), rr = f_op_rpm / 60 / fn, Mf = 1 / sqrt((1 - rr ** 2) ** 2 + (2 * Dz * rr) ** 2);
    return { r0_req_in: (1 - nu) * Q0_lb / (4 * G_psi * z_allow_in), kz_lb_in: kz, Bz, Dz, fn_cps: fn, freq_ratio: rr, M: Mf, Az_in: Mf * Q0_lb / kz };
  };
  M["gi.field_density_core_cutter"] = o => {
    const { V_cm3, M_wet_g, M_dry_g, Gs } = o; const gamma_w = dflt(o.gamma_w, 9.81);
    const gt = M_wet_g / V_cm3 * gamma_w, w = (M_wet_g - M_dry_g) / M_dry_g, gd = gt / (1 + w), e = Gs * gamma_w / gd - 1;
    return { gamma_t: gt, w, gamma_d: gd, e, S: w * Gs / e };
  };
  M["gi.dry_density_from_w_S"] = o => { const { w, S, Gs } = o; const rho_w = dflt(o.rho_w, 1.0); const e = w * Gs / S, rd = Gs * rho_w / (1 + e); return { e, rho_d: rd, gamma_d: rd * 9.81 }; };
  M["gi.borrow_pit_earthwork"] = o => {
    const { V_compacted_m3, rho_compacted, w_compacted, rho_borrow, w_borrow } = o; const Ms = rho_compacted * V_compacted_m3 / (1 + w_compacted);
    return { Ms_Mg: Ms, V_borrow_m3: Ms * (1 + w_borrow) / rho_borrow, water_add_Mg: Ms * (w_compacted - w_borrow) };
  };
  M["gi.wick_drain_equivalent_diameter"] = o => {
    const { b_mm, t_mm } = o; const n_d = dflt(o.n_d, 0.9), n_sand = dflt(o.n_sand, 0.3); const dv = sqrt(4 * n_d * b_mm * t_mm / PI);
    return { d_circ_mm: 2 * (b_mm + t_mm) / PI, d_void_mm: dv, d_sand_mm: dv / sqrt(n_sand) };
  };
  M["gi.wick_drain_time_simplified"] = o => {
    const { d_m, ch_m2_per_min, U_list } = o; const D_m = dflt(o.D_m, null), spacing_m = dflt(o.spacing_m, null), pattern = dflt(o.pattern, "triangular");
    const D = !nil(D_m) ? D_m : spacing_m * (pattern === "triangular" ? 1.05 : 1.13);
    const base = D ** 2 / (8 * ch_m2_per_min) * (ln(D / d_m) - 0.75);
    return { D_m: D, t_days: U_list.map(U => base * ln(1 / (1 - U)) / 1440) };
  };
  M["gi.geotextile_filter_design"] = o => {
    const { D10_mm, D60_mm, D85_mm, fines_pct, k_soil_cm_s } = o; const critical = dflt(o.critical, true), geotextile = dflt(o.geotextile, "nonwoven");
    const Cu = D60_mm / D10_mm; const B = (Cu <= 2 || Cu >= 8) ? 1.0 : Cu <= 4 ? 0.5 * Cu : 8 / Cu;
    const psi = fines_pct < 15 ? 0.5 : fines_pct <= 50 ? 0.2 : 0.1;
    const surv = geotextile === "nonwoven" ? { grab: 700, sewn_seam: 630, tear: 250, puncture: 1375 } : { grab: 1100, sewn_seam: 990, tear: 400, puncture: 2200 };
    return { Cu, B, AOS_max_mm: B * D85_mm, k_geotextile_min_cm_s: (critical ? 10 : 1) * k_soil_cm_s, permittivity_min_per_s: psi, survivability_N: surv, grab_N: surv.grab, puncture_N: surv.puncture };
  };
  function hb_params(GSI, mi, D = 0.0, switch1997 = false) {
    const mb = mi * exp((GSI - 100) / (28 - 14 * D)); let s, a;
    if (switch1997) { s = GSI > 25 ? exp((GSI - 100) / 9) : 0.0; a = GSI > 25 ? 0.5 : 0.65 - GSI / 200; }
    else { s = exp((GSI - 100) / (9 - 3 * D)); a = 0.5 + (exp(-GSI / 15) - exp(-20 / 3)) / 6; }
    return [mb, s, a];
  }
  M["rock.plane_failure_hoek_bray"] = o => {
    const { H, psi_f_deg, psi_p_deg, gamma_r, c, phi_deg } = o; const tension_crack = dflt(o.tension_crack, true), z = dflt(o.z, null), zw = dflt(o.zw, 0.0), Hw = dflt(o.Hw, 0.0),
      alpha = dflt(o.alpha, 0.0), T = dflt(o.T, 0.0), theta_deg = dflt(o.theta_deg, 0.0), gamma_w = dflt(o.gamma_w, 0.01);
    const pf = rad(psi_f_deg), pp = rad(psi_p_deg), ph = rad(phi_deg), th = rad(theta_deg), cotf = 1 / tan(pf), cotp = 1 / tan(pp);
    const bmax = H * (cotp - cotf); let zc, b, A, W, U, V;
    if (tension_crack) {
      zc = nil(z) ? H * (1 - sqrt(cotf * tan(pp))) : z; b = H * (sqrt(cotf * cotp) - cotf); A = (H - zc) / sin(pp);
      W = gamma_r * H ** 2 / 2 * ((1 - (zc / H) ** 2) * cotp - cotf); U = 0.5 * gamma_w * zw * A; V = 0.5 * gamma_w * zw ** 2;
    } else { zc = 0.0; b = 0.0; A = H / sin(pp); W = gamma_r * H ** 2 / 2 * (cotp - cotf); U = gamma_w * Hw ** 2 / (4 * sin(pp)); V = 0.0; }
    const num = c * A + (W * (cos(pp) - alpha * sin(pp)) - U - V * sin(pp) + T * cos(th)) * tan(ph);
    const den = W * (sin(pp) + alpha * cos(pp)) + V * cos(pp) - T * sin(th);
    return { z: zc, b, b_max: bmax, A, W, U, V, F: num / den };
  };
  M["rock.hb2002_parameters"] = o => {
    const { sigma_ci_MPa: sci, GSI, mi } = o; const D = dflt(o.D, 0.0), application = dflt(o.application, "tunnel"), gam = dflt(o.gamma_MN_m3, 0.027), H_m = dflt(o.H_m, 100.0), Ei = dflt(o.Ei_MPa, null);
    const [mb, s, a] = hb_params(GSI, mi, D);
    const sc = sci * s ** a, st = -s * sci / mb;
    const scm = sci * (mb + 4 * s - a * (mb - 8 * s)) * (mb / 4 + s) ** (a - 1) / (2 * (1 + a) * (2 + a));
    const [k, ex] = application === "tunnel" ? [0.47, -0.94] : [0.72, -0.91];
    const s3max = scm * k * (scm / (gam * H_m)) ** ex, s3n = s3max / sci;
    const q = 6 * a * mb * (s + mb * s3n) ** (a - 1);
    const phi = deg(asin(q / (2 * (1 + a) * (2 + a) + q)));
    const c = sci * ((1 + 2 * a) * s + (1 - a) * mb * s3n) * (s + mb * s3n) ** (a - 1) / ((1 + a) * (2 + a) * sqrt(1 + q / ((1 + a) * (2 + a))));
    const Erm = nil(Ei) ? 100000 * (1 - D / 2) / (1 + exp((75 + 25 * D - GSI) / 11)) : Ei * (0.02 + (1 - D / 2) / (1 + exp((60 + 15 * D - GSI) / 11)));
    return { mb, s, a, sigma_c_MPa: sc, sigma_t_MPa: st, sigma_cm_MPa: scm, sigma3max_MPa: s3max, phi_deg: phi, c_MPa: c, Erm_MPa: Erm };
  };
  M["rock.tunnel_weak_rock_duncan_fama"] = o => {
    const { sigma_ci_MPa: sci, mi, GSI, ro_m, po_MPa } = o; const pi_MPa = dflt(o.pi_MPa, 0.0), nu = dflt(o.nu, 0.3);
    const [mb, s, a] = hb_params(GSI, mi, 0.0, true);
    const s3 = [1e-10]; for (let i = 1; i < 8; i++) s3.push(i * sci / 28);
    const s1 = s3.map(x => x + sci * (mb * x / sci + s) ** a);
    const n = 8, S3 = sum(s3), S1 = sum(s1); let S31 = 0, S33 = 0; for (let i = 0; i < 8; i++) { S31 += s3[i] * s1[i]; S33 += s3[i] * s3[i]; }
    const k = (S31 - S3 * S1 / n) / (S33 - S3 ** 2 / n), phi = deg(asin((k - 1) / (k + 1))), scm = S1 / n - k * S3 / n;
    const coh = scm * (1 - sin(rad(phi))) / (2 * cos(rad(phi)));
    const E = 1000 * 10 ** ((GSI - 10) / 40) * (sci > 100 ? 1 : sqrt(sci / 100));
    const pcr = (2 * po_MPa - scm) / (k + 1); let rp, ui;
    if (pi_MPa < pcr) {
      rp = ro_m * (2 * (po_MPa * (k - 1) + scm) / ((1 + k) * ((k - 1) * pi_MPa + scm))) ** (1 / (k - 1));
      ui = ro_m * (1 + nu) / E * (2 * (1 - nu) * (po_MPa - pcr) * (rp / ro_m) ** 2 - (1 - 2 * nu) * (po_MPa - pi_MPa));
    } else { rp = ro_m; ui = ro_m * (1 + nu) * (po_MPa - pi_MPa) / E; }
    return { mb, s, a, k, phi_deg: phi, coh_MPa: coh, sigma_cm_MPa: scm, E_MPa: E, pcr_MPa: pcr, rp_m: rp, ui_m: ui, strain_pct_fit: 0.2 * (scm / po_MPa) ** -2 };
  };
  M["rock.barton_bandis_joint"] = o => {
    const { sigma_n_MPa, phi_r_deg, JRC0, JCS0_MPa } = o; const L0 = dflt(o.L0_m, 0.1), Ln_m = dflt(o.Ln_m, null); const Ln = nil(Ln_m) ? L0 : Ln_m;
    const JRC = JRC0 * (Ln / L0) ** (-0.02 * JRC0), JCS = JCS0_MPa * (Ln / L0) ** (-0.03 * JRC0);
    const ang = phi_r_deg + JRC * log10(JCS / sigma_n_MPa), tau = sigma_n_MPa * tan(rad(ang));
    const d = tan(rad(ang)) - PI * JRC / (180 * ln(10)) * (tan(rad(ang)) ** 2 + 1);
    return { JRC, JCS_MPa: JCS, sigma_n_min_MPa: 10 ** (log10(JCS) - (70 - phi_r_deg) / JRC), tau_MPa: tau, phi_i_deg: deg(atan(d)), c_i_MPa: tau - sigma_n_MPa * d };
  };
  M["offshore.tbar_ball_strength"] = o => {
    const { q_kPa } = o; const N = dflt(o.N, 10.5), qr = dflt(o.q_remoulded_kPa, null); const res = { su_kPa: q_kPa / N, su_rem_kPa: null, sensitivity: null };
    if (truthy(qr)) { res.su_rem_kPa = qr / N; res.sensitivity = q_kPa / qr; }
    return res;
  };
  M["offshore.api_clay_pile"] = o => {
    const { su_kPa, sv0_kPa, thick_m, D_m, su_tip_kPa } = o; const plugged = dflt(o.plugged, true), t_m = dflt(o.t_m, 0.05);
    const al = []; let Qs = 0.0; const n = Math.min(su_kPa.length, sv0_kPa.length, thick_m.length);
    for (let i = 0; i < n; i++) { const su = su_kPa[i], psi = su / sv0_kPa[i]; const a = Math.min(1.0, 0.5 * psi ** (psi <= 1 ? -0.5 : -0.25)); al.push(a); Qs += a * su * PI * D_m * thick_m[i]; }
    const Ab = plugged ? PI * D_m ** 2 / 4 : PI * (D_m ** 2 - (D_m - 2 * t_m) ** 2) / 4; const Qb = 9 * su_tip_kPa * Ab;
    return { alpha: al, Qs_kN: Qs, Qb_kN: Qb, Q_kN: Qs + Qb };
  };
  const API_SAND = { medium_dense_sand_silt: [0.29, 67, 12, 3], medium_dense_sand: [0.37, 81, 20, 5], dense_sand_silt: [0.37, 81, 20, 5],
    dense_sand: [0.46, 96, 40, 10], very_dense_sand_silt: [0.46, 96, 40, 10], very_dense_sand: [0.56, 115, 50, 12] };
  M["offshore.api_sand_pile"] = o => {
    const { soil, L_m, gamma_eff, D_m } = o; const closed = dflt(o.closed_ended, false), n = dflt(o.n, 200);
    if (!API_SAND[soil]) throw new Error("unknown soil class " + soil);
    let [beta, tlim, Nq, qlim] = API_SAND[soil]; beta *= closed ? 1.25 : 1.0;
    const dz = L_m / n; let Qs = 0; for (let i = 0; i < n; i++) Qs += Math.min(beta * gamma_eff * (i + 0.5) * dz, tlim) * PI * D_m * dz;
    const qb = Math.min(Nq * gamma_eff * L_m, qlim * 1000), Qb = qb * PI * D_m ** 2 / 4;
    return { beta, tau_lim_kPa: tlim, Qs_kN: Qs, qb_kPa: qb, Qb_kN: Qb, Q_kN: Qs + Qb };
  };
  M["offshore.sand_plug_capacity"] = o => {
    const { gamma_eff, D_m, h_plug_m } = o; const beta = dflt(o.beta, 0.14); const A = 4 * beta * h_plug_m / D_m;
    return { A, q_plug_kPa: gamma_eff * D_m / (4 * beta) * (exp(A) - 1) };
  };
  M["offshore.skirt_penetration_clay"] = o => {
    const { D_m, t_m, z_m, su_avg_kPa, su_tip_kPa, gamma_eff, alpha, W_sub_kN } = o; const Nc_plug = dflt(o.Nc_plug, 9.0);
    const Di = D_m - 2 * t_m, As = PI * (D_m + Di) * z_m, Asi = PI * Di * z_m, Atip = PI * (D_m ** 2 - Di ** 2) / 4, Ai = PI * Di ** 2 / 4;
    const Q = As * alpha * su_avg_kPa + Atip * (7.5 * su_tip_kPa + gamma_eff * z_m);
    const dreq = Math.max(0.0, (Q - W_sub_kN) / Ai), dall = (Nc_plug * su_tip_kPa * Ai + Asi * alpha * su_avg_kPa) / Ai;
    return { Q_kN: Q, du_req_kPa: dreq, du_allow_kPa: dall, ratio: dreq / dall };
  };
  M["offshore.pipe_embedment_undrained"] = o => {
    const { D_m, su_kPa, gamma_eff, w_m } = o; const a = dflt(o.a, 6.0), b = dflt(o.b, 0.25), fb = dflt(o.fb, 1.5);
    const wD = Math.min(w_m / D_m, 0.5), th = Math.acos(1 - 2 * wD), As = D_m ** 2 / 4 * (th - sin(th) * cos(th));
    return { V_kN_per_m: D_m * su_kPa * (a * (w_m / D_m) ** b) + fb * As * gamma_eff, As_m2: As };
  };
  M["offshore.pipe_soil_friction_low_stress"] = o => {
    const pa = dflt(o.pa_kPa, 100.0); const mu = 0.25 - 0.3 * log10(o.sigma_n_kPa / pa); return { mu, delta_deg: deg(atan(mu)) };
  };

  // ---------------- extension pass 4 (offshore_ext, tpm_ext, seismic_ext, slope_ext, walls_ext, rock_support) ----------------
  const interpX = (x, xs, ys) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    for (let i = 1; i < xs.length; i++) if (x <= xs[i]) { const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); }
    return null;
  };
  const logInterp = (x, xs, ys) => exp(interpX(x, xs, ys.map(v => ln(v))));
  const NC_TABLE = [[0.0, 6.0], [0.1, 6.3], [0.25, 6.6], [0.5, 7.1], [1.0, 7.7], [2.5, 9.0]];
  const NG_TABLE = [[20, 2.42, 9.61], [25, 6.07, 18.4], [30, 15.5, 37.2], [35, 41.9, 80.8], [40, 124.0, 193.0], [45, 418.0, 521.0]];
  M["offshore.spudcan_clay"] = o => {
    const { D_m, w_m, su_kPa, gamma_eff, sum_kPa } = o; const k = dflt(o.k_kPa_per_m, 0.0), Vsp = dflt(o.V_spudcan_m3, null);
    const A = PI * D_m ** 2 / 4;
    const Nc = interpX(w_m / D_m, NC_TABLE.map(a => a[0]), NC_TABLE.map(a => a[1]));
    const Vs = (su_kPa * Nc + gamma_eff * w_m) * A;
    const S = (sum_kPa / (gamma_eff * D_m)) ** (1 - k / gamma_eff);
    const hcav = Math.max(D_m * (S ** 0.55 - S / 4), 0.0);
    const Ncd = Math.min(10 * (1 + 0.065 * w_m / D_m), 11.3);
    const Vol = nil(Vsp) ? A * w_m : Vsp;
    const Vd = su_kPa * Ncd * A + gamma_eff * Vol;
    const mech = w_m <= hcav ? "shallow" : "deep";
    return { A_m2: A, Nc, V_shallow_kN: Vs, h_cavity_m: hcav, Ncd, V_deep_kN: Vd, mechanism: mech, V_kN: mech === "shallow" ? Vs : Vd };
  };
  M["offshore.spudcan_sand"] = o => {
    const { D_m, phi_deg, gamma_eff } = o; const xs = NG_TABLE.map(a => a[0]);
    const Ng = logInterp(phi_deg, xs, NG_TABLE.map(a => a[1])), Nq = logInterp(phi_deg, xs, NG_TABLE.map(a => a[2]));
    return { N_gamma: Ng, N_q: Nq, V_kN: gamma_eff * Ng * PI * D_m ** 3 / 8 };
  };
  M["offshore.spudcan_punch_through"] = o => {
    const { D_m, Hs_m, gamma_s, su_kPa, Nc } = o; const q0 = dflt(o.q0_kPa, 0.0), Kst = dflt(o.Ks_tanphi, null), ta = dflt(o.tan_alpha, 0.2), p0i = dflt(o.p0_kPa, null);
    const kt = nil(Kst) ? 3 * su_kPa / (gamma_s * D_m) : Kst;
    const qp = Nc * su_kPa + 2 * Hs_m / D_m * (gamma_s * Hs_m + 2 * q0) * kt + q0;
    const p0 = nil(p0i) ? gamma_s * Hs_m + q0 : p0i;
    const qa = (1 + 2 * Hs_m / D_m * ta) ** 2 * (Nc * su_kPa + p0);
    const A = PI * D_m ** 2 / 4;
    return { Ks_tanphi: kt, q_peak_punching_kPa: qp, q_peak_projected_kPa: qa, V_peak_punching_kN: qp * A, V_peak_projected_kN: qa * A };
  };
  M["offshore.vhm_envelope"] = o => {
    const { V, H, M: Mm, Vult, Hult, Mult } = o; const iface = dflt(o.interface, "zero_tension"), hs_m = dflt(o.hs_m, 0.0);
    const v = V / Vult, h = H / Hult, m = Mm / Mult;
    const res = { v, h, m, h_star: null, m_star: null };
    if (iface === "zero_tension") {
      if (v >= 1 || v <= 0) { res.f = Infinity; res.inside = false; return res; }
      const hs = v <= 0.5 ? 1.0 : 4 * (v - v * v), ms = 4 * (v - v * v);
      const f = (h / hs) ** 2 + (m / ms) ** 2;
      Object.assign(res, { h_star: hs, m_star: ms, f, inside: f <= 1 + 1e-12 }); return res;
    }
    const Ms = Mm - hs_m * H; let f;
    if (iface === "full_tension_circular") {
      const ratio = truthy(Mm) ? (H * Ms / (Hult * Mm)) : 0.0;
      f = v ** 2 + ((Ms / Mult) * (1 - 0.3 * ratio)) ** 2 + abs(h) ** 3 - 1;
    } else if (iface === "full_tension_strip") {
      f = abs(v) ** 2.5 - (1 - h) ** (1 / 3) * (1 - Ms / Mult) + 0.5 * (Ms / Mult) * h ** 5;
    } else throw new Error("interface must be zero_tension, full_tension_circular or full_tension_strip");
    Object.assign(res, { f, inside: f <= 1e-12 }); return res;
  };
  M["offshore.cojoined_footing_moment"] = o => {
    const { B_m, s_m, su_kPa } = o;
    const mp = (2 + PI) * B_m ** 2 * su_kPa * (1 + s_m / B_m), ms = 0.69 * (2 * B_m + s_m) ** 2 * su_kPa;
    return { M_pushpull_kNm_per_m: mp, M_scoop_kNm_per_m: ms, M_ult_kNm_per_m: Math.min(mp, ms), mechanism: ms < mp ? "scoop" : "push-pull" };
  };
  M["pile.py_soft_clay_matlock"] = o => {
    const { su_kPa, gamma_eff, D_m, z_m } = o; const eps50 = dflt(o.eps50, 0.01), J = dflt(o.J, 0.5), cyclic = dflt(o.cyclic, false);
    const rs = truthy(o.y_over_y50) ? o.y_over_y50 : [0.25, 0.5, 1, 2, 4, 8, 15];
    const pu = Math.min((3 + gamma_eff * z_m / su_kPa + J * z_m / D_m) * su_kPa * D_m, 9 * su_kPa * D_m);
    const y50 = 2.5 * eps50 * D_m, xr = 6 * su_kPa * D_m / (gamma_eff * D_m + J * su_kPa);
    const ratios = [];
    for (const r_ of rs) {
      let pr = Math.min(0.5 * r_ ** (1 / 3), 1.0);
      if (cyclic) {
        if (r_ <= 3) pr = Math.min(pr, 0.72);
        else if (z_m >= xr) pr = 0.72;
        else { const end = 0.72 * z_m / xr; pr = 0.72 + (end - 0.72) * Math.min((r_ - 3) / 12, 1.0); }
      }
      ratios.push(pr);
    }
    return { pu_kN_per_m: pu, y50_m: y50, x_r_m: xr, y_m: rs.map(r_ => r_ * y50), p_over_pu: ratios, p_kN_per_m: ratios.map(x => x * pu) };
  };
  M["pile.py_api_sand"] = o => {
    const { phi_deg, gamma_eff, D_m, z_m, C1, C2, C3, nk_kPa_per_m, y_m } = o; const cyclic = dflt(o.cyclic, false);
    const A = cyclic ? 0.9 : Math.max(3.0 - 0.8 * z_m / D_m, 0.9);
    const Pf = Math.min((C1 * z_m + C2 * D_m) * gamma_eff * z_m, C3 * D_m * gamma_eff * z_m);
    return { A, Pf_kN_per_m: Pf, P_kN_per_m: y_m.map(y => Pf > 0 ? A * Pf * Math.tanh(nk_kPa_per_m * z_m * y / (A * Pf)) : 0.0) };
  };
  // tpm_ext
  const CA_CC = { granular: [0.02, "Granular soils including rockfill"], shale: [0.03, "Shale and mudstone"], inorganic: [0.04, "Inorganic clays and silts"],
    organic: [0.05, "Organic clays and silts"], peat: [0.06, "Peat and muskeg"] };
  M["settle.secondary_mesri_ca_cc"] = o => {
    const { Cc, e0, L0_m, t_over_tp } = o; const material = dflt(o.material, "inorganic"), ratio = dflt(o.ratio, null);
    const [rt, name] = !nil(ratio) ? [ratio, "user ratio"] : CA_CC[material];
    const Ca = rt * Cc;
    return { Ca_over_Cc: rt, C_alpha: Ca, S_m: Ca / (1 + e0) * L0_m * log10(t_over_tp), material_name: name };
  };
  M["shear.mobilized_su_mesri"] = o => {
    const { sigma_p_kPa } = o; const organic = dflt(o.organic, false), suFV = dflt(o.su_FV_kPa, null), mub = dflt(o.mu_bjerrum, null), svo = dflt(o.sigma_vo_kPa, null);
    const s1 = (organic ? 0.26 : 0.22) * sigma_p_kPa;
    let sv = null;
    if (!nil(suFV) && !nil(mub)) sv = mub * suFV * (organic ? 0.85 : 1.0);
    let mus = null, sslope = null;
    if (!nil(svo)) { mus = svo / sigma_p_kPa; if (!nil(suFV)) sslope = mus * suFV; }
    return { su_mob_from_sigma_p_kPa: s1, su_mob_vane_kPa: sv, mu_s: mus, su_mob_slope_kPa: sslope };
  };
  // seismic_ext
  M["seismic.pseudostatic_ordinary_slices"] = o => {
    const { slices, c, phi_deg, kh, R_m } = o; const bl = dflt(o.base_lengths_m, null);
    const t = tan(rad(phi_deg)); const res = [], drv = [];
    slices.forEach((s, i) => {
      const a = rad(s.alpha_deg), l = truthy(bl) ? bl[i] : s.B / cos(a);
      res.push(c * l + s.W * cos(a) * t); drv.push(s.W * sin(a) + kh * s.W * s.L / R_m);
    });
    return { resisting: res, driving: drv, sum_resisting: sum(res), sum_driving: sum(drv), FS: sum(res) / sum(drv) };
  };
  M["seismic.ec8_inertia_forces"] = o => {
    const { W_kN_per_m, ag_over_g, S } = o; const avg = dflt(o.avg_over_ag, 0.9), topo = dflt(o.topo_factor, 1.0);
    const c = dflt(o.c_kPa, null), R = dflt(o.R_m, null), arc = dflt(o.arc_rad, null), L1 = dflt(o.L1_m, null), L2 = dflt(o.L2_m, null);
    const FH = 0.5 * ag_over_g * S * W_kN_per_m * topo, FV = (avg > 0.6 ? 0.5 : 0.33) * FH;
    const res = { F_H_kN_per_m: FH, F_V_kN_per_m: FV, E_d_kNm: null, R_d_kNm: null, check_ok: null };
    if (!nil(c)) {
      const Ed = Math.max((W_kN_per_m - FV) * L1, (W_kN_per_m + FV) * L1) + FH * L2, Rd = c * R * arc * R;
      Object.assign(res, { E_d_kNm: Ed, R_d_kNm: Rd, check_ok: Ed <= Rd });
    }
    return res;
  };
  M["seismic.site_period_1d"] = o => {
    const { h_m, Vs_m_s } = o; const H = sum(h_m); const tt = sum(h_m.map((h, i) => h / Vs_m_s[i]));
    let vs30 = null;
    if (H >= 30) {
      let rem = 30.0, t30 = 0.0;
      for (let i = 0; i < h_m.length; i++) { const d = Math.min(h_m[i], rem); t30 += d / Vs_m_s[i]; rem -= d; if (rem <= 0) break; }
      vs30 = 30 / t30;
    }
    const T0 = 4 * tt;
    return { H_m: H, Vs_avg_m_s: H / tt, Vs30_m_s: vs30, T0_s: T0, f0_Hz: 1 / T0 };
  };
  // slope_ext: Spencer / Morgenstern-Price (general limit equilibrium)
  const gleSlices = slices => {
    const S = []; let x = 0.0;
    for (const s of slices) {
      const W = s.W, a = rad(s.alpha_deg), b = s.b; let u = s.u;
      if (nil(u)) u = dflt(s.ru, 0.0) * W / b;
      S.push([W, a, b, b / cos(a), u, x, x + b]); x += b;
    }
    return [S, x];
  };
  const gleMarch = (S, c, t, F, lam, fx) => {
    let E = 0.0; const Ns = [];
    for (const [W, a, b, beta, u, xl, xr] of S) {
      const XL = lam * fx(xl) * E, fR = fx(xr), k = c * beta - u * beta * t;
      const a11 = cos(a) + t * sin(a) / F, a12 = -lam * fR, b1 = W - XL - k * sin(a) / F;
      const a21 = -sin(a) + t * cos(a) / F, a22 = -1.0, b2 = -E - k * cos(a) / F;
      const det = a11 * a22 - a12 * a21;
      const N = (b1 * a22 - a12 * b2) / det; E = (a11 * b2 - a21 * b1) / det;
      Ns.push(N);
    }
    return [Ns, E];
  };
  const gle = (slices, c, phi_deg, fname) => {
    const [S, L] = gleSlices(slices); const t = tan(rad(phi_deg));
    const fx = fname === "spencer" ? (x => 1.0) : (x => sin(PI * x / L));
    const D = sum(S.map(s => s[0] * sin(s[1])));
    const res = (F, lam) => {
      const [Ns, En] = gleMarch(S, c, t, F, lam, fx);
      const Sm = sum(S.map((s, i) => (c * s[3] + (Ns[i] - s[4] * s[3]) * t) / F));
      return [En, Sm - D];
    };
    let F = 1.0;
    for (let k = 0; k < 200; k++) {
      const [Ns] = gleMarch(S, c, t, F, 0.0, fx);
      const Fn = sum(S.map((s, i) => c * s[3] + (Ns[i] - s[4] * s[3]) * t)) / D;
      if (abs(Fn - F) < 1e-10) break;
      F = Fn;
    }
    const Fb = F; let lam = 0.0, it = 0;
    for (let k = 1; k < 100; k++) {
      it = k;
      const [r1, r2] = res(F, lam);
      if (abs(r1) + abs(r2) < 1e-8 * Math.max(1.0, D)) break;
      const h = 1e-6; const [a1, a2] = res(F + h, lam), [b1_, b2_] = res(F, lam + h);
      const J = [[(a1 - r1) / h, (b1_ - r1) / h], [(a2 - r2) / h, (b2_ - r2) / h]];
      const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
      const dF = (-r1 * J[1][1] + r2 * J[0][1]) / det, dl = (-J[0][0] * r2 + J[1][0] * r1) / det;
      F += Math.max(Math.min(dF, 0.5), -0.5); lam += Math.max(Math.min(dl, 0.5), -0.5);
    }
    const [Ns, En] = gleMarch(S, c, t, F, lam, fx);
    return { FS: F, lambda: lam, FS_lambda0_moment: Fb, iterations: it, E_residual: En, N_base: Ns };
  };
  M["slope.spencer"] = o => gle(o.slices, dflt(o.c, 0.0), o.phi_deg, "spencer");
  M["slope.morgenstern_price"] = o => gle(o.slices, dflt(o.c, 0.0), o.phi_deg, "mp");
  // walls_ext
  const kaR = phi => tan(rad(45 - phi / 2)) ** 2;
  const round1 = x => pyRound(x * 10) / 10;
  M["ep.soil_nail_preliminary"] = o => {
    const { H, gamma, c, phi_deg, qu_kPa, DDH_m, L_over_H, tmax_s } = o;
    const SH = dflt(o.SH_m, 1.5), SV = dflt(o.SV_m, 1.5), FSP = dflt(o.FSP, 2.0), FSG = dflt(o.FSG, 1.35), incl = dflt(o.nail_incl_deg, 15.0);
    const Lm = dflt(o.L_m, null), cbi = dflt(o.cb, null), pbi = dflt(o.phib_deg, null), SuI = dflt(o.Su_kPa, null), Nc = dflt(o.Nc, 5.14), Be = dflt(o.Be_m, null);
    const mu = qu_kPa * DDH_m / (FSP * gamma * SH * SV), cs = c / (gamma * H);
    const C2 = Math.max(-4.0 * cs + 1.09, 0.85), C3 = Math.max(0.52 * FSG + 0.30, 1.0);
    const Lc = L_over_H * H, L = !nil(Lm) ? Lm : Math.ceil(Lc * 2) / 2;
    const Tmax = tmax_s * gamma * H * SH * SV;
    const B = round1(L * cos(rad(incl)));
    const Ka = kaR(phi_deg), zc = 2 * c / (gamma * sqrt(Ka));
    const Pa = 0.5 * (gamma * H * Ka - 2 * c * sqrt(Ka)) * (H - zc);
    const W = gamma * H * B;
    const cb_ = nil(cbi) ? c : cbi, pb = nil(pbi) ? phi_deg : pbi;
    const FSs = (cb_ * B + W * tan(rad(pb))) / Pa;
    const Su = nil(SuI) ? c + gamma * H * tan(rad(phi_deg)) : SuI;
    const Bp = nil(Be) ? null : Be / sqrt(2);
    const FSh = Su * Nc / (H * (gamma - (Bp === null ? 0 : Su / Bp)));
    return { mu, c_star: cs, C2, C3L: C3, L_chart_m: Lc, Tmax_kN: Tmax, B_m: B, Ka, z_c_m: zc, Pa_kN_per_m: Pa, W_kN_per_m: W, FS_slide: FSs, Su_kPa: Su, FS_heave: FSh };
  };
  M["ep.mse_geosynthetic_internal"] = o => {
    const { H, gamma, phi_deg, Tult_kN_per_m, RF, delta_deg, z_m } = o; const q = dflt(o.q_kPa, 0.0), FS = dflt(o.FS, 1.5), ca = dflt(o.ca_kPa, 0.0), LeMin = dflt(o.Le_min_m, 1.0);
    const Ta = Tult_kN_per_m / RF.reduce((a, b) => a * b, 1), Ka = kaR(phi_deg), td = tan(rad(delta_deg)), kr = tan(rad(45 - phi_deg / 2));
    const Sv = [], Le = [], LNR = [], Lc = [], L0 = [];
    for (const z of z_m) {
      const sh = Ka * (gamma * z + q); Sv.push(Ta / (FS * sh));
      const res = ca + gamma * z * td; const le = Ta / (2 * res); Le.push(le);
      const lnr = (H - z) * kr; LNR.push(lnr); Lc.push(lnr + Math.max(le, LeMin)); L0.push(Ta / (4 * res));
    }
    return { T_allow_kN_per_m: Ta, Ka, Sv_max_m: Sv, Le_m: Le, L_NR_m: LNR, L_cal_m: Lc, L0_m: L0 };
  };
  M["ep.mse_geosynthetic_external"] = o => {
    const { H, gamma, phi_deg, zone_lengths_m, zone_heights_m, ca_kPa, delta2_deg, c2_kPa, gamma2, Nc, Ngamma } = o; const q = dflt(o.q_kPa, 0.0);
    const Ka = kaR(phi_deg), p = rad(phi_deg);
    const Pa = 0.5 * (Ka * q + Ka * gamma * H + Ka * q) * H;
    const MO = Pa * cos(p) * H / 3;
    let MR = 0.0, prev = 0.0;
    zone_lengths_m.forEach((L, i) => { const h = zone_heights_m[i]; MR += (L - prev) * h * gamma * (prev + L) / 2; prev = L; });
    const Lmax = zone_lengths_m[zone_lengths_m.length - 1], B = zone_lengths_m[0];
    MR += Pa * sin(p) * Lmax + q * Lmax * Lmax / 2;
    const sv = gamma * H + q + Pa * sin(p) / B;
    const FSs = (ca_kPa + sv * tan(rad(delta2_deg))) * B / (Pa * cos(p));
    const qu = c2_kPa * Nc + 0.5 * gamma2 * B * Ngamma;
    return { Ka, Pa_kN_per_m: Pa, M_O: MO, M_R: MR, FS_OT: MR / MO, sigma_v_kPa: sv, FS_sliding: FSs, q_ult_kPa: qu, FS_bearing: qu / sv };
  };
  M["ep.mse_metal_strip_wall"] = o => {
    const { H, gamma, phi_deg, delta_deg, b_m, t_m, s_m, h_m, fy_kPa, L_bottom_m, L_top_m, delta_base_deg } = o;
    const FSs = dflt(o.FS_steel, 1.67), FSp = dflt(o.FS_pullout, 1.5), zf = dflt(o.z_first_m, null), Kin = dflt(o.Ka, null);
    const K = nil(Kin) ? kaR(phi_deg) : Kin;
    const c = gamma * K * s_m * h_m;
    const Le = FSp * c / (2 * gamma * b_m * tan(rad(delta_deg)));
    const z0 = nil(zf) ? h_m / 2 : zf; const zs = []; let z = z0;
    while (z < H) { zs.push(Number(z.toFixed(6))); z += h_m; }
    const Ts = zs.map(zz => c * zz);
    const Pa = 0.5 * gamma * H ** 2 * K, Ta = fy_kPa / FSs * b_m * t_m, kr = tan(rad(45 - phi_deg / 2));
    const W = (L_bottom_m + L_top_m) / 2 * gamma * H, FR = W * tan(rad(delta_base_deg)), d = L_top_m - L_bottom_m;
    const MR = gamma * H * (L_bottom_m ** 2 / 2 + d / 2 * (L_bottom_m + d / 3)), MO = Pa * H / 3;
    return { Ka: K, T_per_z: c, Le_m: Le, z_m: zs, T_kN: Ts, sum_T_kN_per_m: sum(Ts), Pa_kN_per_m: Pa, T_max_kN: Math.max(...Ts), Ta_kN: Ta,
      L_m: zs.map(zz => (H - zz) * kr + Le), F_R_kN: FR, FS_sliding: FR / Pa, M_R: MR, M_O: MO, FS_OT: MR / MO };
  };
  M["ep.cellular_cofferdam_tva"] = o => {
    const { W_coeffs, f_base, P_kN, Pp_kN, M_O, Pw_kN, b_m, H_m, Hc_m, gamma_avg, phi_deg, Ka, Hw_dd_m } = o;
    const f_steel = dflt(o.f_steel, 0.4), FS = dflt(o.FS, 1.25), f_il = dflt(o.f_interlock, 0.3), gw = dflt(o.gamma_w, 1.0);
    const [a1, a2] = W_coeffs; const W = b => a1 * b + a2 * b * b;
    const solve = (fn, target) => { let lo = 0.01, hi = 200.0; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (fn(mid) < target) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    const bs = solve(b => (f_base * W(b) + Pp_kN) / P_kN, FS), bo = solve(b => W(b) * b / 6, FS * M_O), bf = FS * M_O / (f_steel * Pw_kN);
    const c2 = cos(rad(phi_deg)) ** 2, Kb = c2 / (2 - c2);
    const Sr = 0.5 * gamma_avg * H_m ** 2 * Kb * tan(rad(phi_deg)), Fc = 3 / 8 * gamma_avg * H_m * Hc_m * Ka * f_il;
    const V = 1.5 * M_O / b_m, Hp = 0.75 * Hc_m, pa = gamma_avg * Hp * Ka + gw * Hw_dd_m;
    return { b_sliding_m: bs, b_overturning_m: bo, b_steel_fill_m: bf, W_b: W(b_m), Ka_bar: Kb, S_r: Sr, F_c: Fc, V, FS_shear: (Sr + Fc) / V, H_prime_m: Hp, p_a: pa, T_per_r: pa };
  };
  // rock_support
  const normalUp = (dip, dd) => { const d = rad(dip), a = rad(dd); return [sin(d) * sin(a), sin(d) * cos(a), cos(d)]; };
  const cross3 = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot3 = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  M["rock.wedge_intersection_kinematics"] = o => {
    const { dipA_deg, dipdirA_deg, dipB_deg, dipdirB_deg, phi_deg, face_dip_deg, face_dipdir_deg } = o;
    const nA = normalUp(dipA_deg, dipdirA_deg), nB = normalUp(dipB_deg, dipdirB_deg);
    let i = cross3(nA, nB); const L = sqrt(dot3(i, i)); i = i.map(x => x / L);
    if (i[2] > 0) i = i.map(x => -x);
    const plunge = deg(asin(-i[2])); const trend = ((deg(Math.atan2(i[0], i[1])) % 360) + 360) % 360;
    const app = deg(atan(tan(rad(face_dip_deg)) * cos(rad(face_dipdir_deg - trend))));
    const feasible = app > plunge && plunge > phi_deg;
    const g = [0.0, 0.0, -1.0], gi = dot3(g, i), gp = [0, 1, 2].map(k => g[k] - gi * i[k]), rhs = gp.map(x => -x);
    const a11 = dot3(nA, nA), a12 = dot3(nA, nB), a22 = dot3(nB, nB), b1 = dot3(nA, rhs), b2 = dot3(nB, rhs);
    const det = a11 * a22 - a12 * a12; const NA = (b1 * a22 - b2 * a12) / det, NB = (a11 * b2 - a12 * b1) / det;
    const s = sin(rad(plunge)), c = cos(rad(plunge)); let K, FS, mode;
    if (NA >= 0 && NB >= 0) { K = (NA + NB) / c; FS = (NA + NB) * tan(rad(phi_deg)) / s; mode = "sliding on both planes (along intersection)"; }
    else { K = null; FS = null; mode = "contact lost on one plane - analyse as plane sliding on " + (NA < 0 ? "B" : "A"); }
    return { plunge_i_deg: plunge, trend_i_deg: trend, apparent_face_dip_deg: app, kinematically_feasible: feasible, NA_over_W: NA, NB_over_W: NB, wedge_factor_K: K, FS_friction: FS, mode };
  };
  M["rock.roof_wedge_support"] = o => {
    const { W_t, T_bolt_t } = o; const FSt = dflt(o.FS_target, 1.5), nb = dflt(o.n_bolts, null), st = dflt(o.shotcrete_t_m, 0.0), stau = dflt(o.shotcrete_tau_t_m2, 0.0), per = dflt(o.perimeter_m, 0.0);
    const nreq = Math.ceil(FSt * W_t / T_bolt_t - 1e-9); const n = nil(nb) ? nreq : nb; const sc = stau * st * per;
    return { n_required: nreq, FS_bolts: n * T_bolt_t / W_t, shotcrete_capacity_t: sc, FS_with_shotcrete: (n * T_bolt_t + sc) / W_t };
  };
  const SUPPORT = { 1: ["Wide flange rib 305 mm, 97 kg/m", 19.9, 1.23, "set"], 2: ["Wide flange rib 203 mm, 67 kg/m", 13.2, 1.3, "set"], 3: ["Wide flange rib 150 mm, 32 kg/m", 7.0, 1.4, "set"],
    4: ["I section rib 254 mm, 82 kg/m", 17.6, 1.29, "set"], 5: ["I section rib 203 mm, 52 kg/m", 11.1, 1.33, "set"], 6: ["TH section rib 138 mm, 38 kg/m", 15.5, 1.24, "set"],
    7: ["TH section rib 108 mm, 21 kg/m", 8.8, 1.27, "set"], 8: ["3 bar lattice girder", 8.6, 1.03, "set"], 9: ["4 bar lattice girder", 18.3, 1.02, "set"],
    10: ["34 mm rockbolt", 0.354, 0, "bolt"], 11: ["25 mm rockbolt", 0.267, 0, "bolt"], 12: ["19 mm rockbolt", 0.184, 0, "bolt"], 13: ["17 mm rockbolt", 0.10, 0, "bolt"],
    14: ["SS39 Split set", 0.05, 0, "bolt"], 15: ["EXX Swellex", 0.11, 0, "bolt"], 16: ["20 mm rebar", 0.17, 0, "bolt"], 17: ["22 mm fibreglass", 0.26, 0, "bolt"],
    18: ["Plain cable", 0.15, 0, "bolt"], 19: ["Birdcage cable", 0.30, 0, "bolt"],
    20: ["Concrete lining 1 m, 35 MPa, 28 d", 57.8, 0.92, "lining"], 21: ["Concrete/shotcrete 300 mm, 35 MPa, 28 d", 19.1, 0.92, "lining"], 22: ["Concrete/shotcrete 150 mm, 35 MPa, 28 d", 10.6, 0.97, "lining"],
    23: ["Concrete/shotcrete 100 mm, 35 MPa, 28 d", 7.3, 0.98, "lining"], 24: ["Shotcrete 50 mm, 35 MPa, 28 d", 3.8, 0.99, "lining"], 25: ["Shotcrete 50 mm, 11 MPa, 3 d", 1.1, 0.97, "lining"],
    26: ["Shotcrete 50 mm, 6 MPa, 0.5 d", 0.6, 1.0, "lining"] };
  M["rock.support_capacity_hoek"] = o => {
    const { curve, D_m } = o; const s = dflt(o.s_m, 1.0); const [name, a, b, kind] = SUPPORT[Math.trunc(curve)];
    const p = kind === "set" ? a * D_m ** (-b) / s : (kind === "bolt" ? a / s ** 2 : a * D_m ** (-b));
    return { support: name, p_max_MPa: p };
  };
  M["rock.tunnel_strain_support_hoek"] = o => {
    const { po_MPa, ro_m } = o; let scm = dflt(o.sigma_cm_MPa, null); const pi_ = dflt(o.pi_MPa, 0.0), c = dflt(o.c_MPa, null), phi = dflt(o.phi_deg, null), tgt = dflt(o.target_strain_pct, null);
    if (nil(scm)) scm = 2 * c * cos(rad(phi)) / (1 - sin(rad(phi)));
    const R = scm / po_MPa; const eps = pr => (0.2 - 0.25 * pr) * R ** (2.4 * pr - 2);
    const pr = pi_ / po_MPa; const e = eps(pr), rp = ro_m * (1.25 - 0.625 * pr) * R ** (pr - 0.57);
    let preq = null;
    if (!nil(tgt)) {
      let lo = 0.0, hi = 0.8;
      if (eps(lo) <= tgt) preq = 0.0;
      else { for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (eps(mid) > tgt) lo = mid; else hi = mid; } preq = (lo + hi) / 2 * po_MPa; }
    }
    return { sigma_cm_MPa: scm, strain_pct: e, ui_m: e / 100 * ro_m, rp_m: rp, pi_required_MPa: preq };
  };
  const GROUT = [[0.32, 78, 3.05, 1, 24, 25], [0.41, 54, 2.14, 1, 20, 19], [0.52, 38, 1.67, 1, 17, 14]];
  M["rock.cable_grout_properties"] = o => {
    const { wc_ratio } = o; const s3 = dflt(o.sigma3_MPa, 0.0); const xs = GROUT.map(g => g[0]);
    const w = Math.min(Math.max(wc_ratio, xs[0]), xs[xs.length - 1]); const vals = [];
    for (let k = 1; k < 6; k++) {
      const ys = GROUT.map(g => g[k]);
      for (let j = 1; j < 3; j++) if (w <= xs[j]) { const t = (w - xs[j - 1]) / (xs[j] - xs[j - 1]); vals.push(ys[j - 1] + t * (ys[j] - ys[j - 1])); break; }
    }
    const [sc, m, s, ph, c] = vals; const s1 = s3 + sc * sqrt(m * s3 / sc + s);
    const note = wc_ratio < 0.30 ? "<0.30 avoid (encapsulated voids)" : wc_ratio <= 0.35 ? "0.30-0.35 grout-tube method, pumped" :
      wc_ratio <= 0.40 ? "0.35-0.40 ideal range" : "0.4-0.5 flows readily; strength and stiffness drop markedly above 0.5";
    return { sigma_c_MPa: sc, m, s, phi_deg: ph, c_MPa: c, sigma1_MPa: s1, handling_note: note };
  };
  const FT = 3.28084;
  M["rock.rhrs_score"] = o => {
    const { slope_height_m, avr_percent, sight_distance_percent, roadway_width_m, ditch_rating, geology_rating, friction_rating, climate_rating, history_rating } = o;
    const bsz = dflt(o.block_size_m, null), vol = dflt(o.volume_m3, null), rnd = dflt(o.round_scores, false);
    const sc = x => { const v = Math.min(3 ** x, 100.0); return rnd ? pyRound(v) : v; };
    const hs = sc(slope_height_m * FT / 25), av = sc(avr_percent / 25), sd = sc((120 - sight_distance_percent) / 20), rw = sc((52 - roadway_width_m * FT) / 8);
    const bs = !nil(bsz) ? sc(bsz * FT) : sc(vol * FT ** 3 / 3);
    const tot = hs + av + sd + rw + bs + ditch_rating + geology_rating + friction_rating + climate_rating + history_rating;
    const pr = tot < 300 ? "very low priority (<300)" : (tot > 500 ? "urgent remedial action (>500)" : "intermediate (300-500)");
    return { height_score: hs, avr_score: av, sight_score: sd, width_score: rw, block_score: bs, total: tot, priority: pr };
  };
  M["rock.rockfall_event_tree"] = o => {
    const f = truthy(o.split) ? o.split : [0.5, 1 / 3, 1 / 6]; const p = o.p_initiating * o.p_rockfall * o.p_vehicle * o.p_significant;
    return { p_fatal_event: p, p_one_or_more: p, p_two_or_more: p * (f[1] + f[2]), p_three_or_more: p * f[2] };
  };
  M["rock.rockfall_impact_energy"] = o => {
    const { mass_kg, velocity_m_s, fence_capacity_kJ } = o; const E = 0.5 * mass_kg * velocity_m_s ** 2 / 1000;
    return { E_kJ: E, v_limit_m_s: sqrt(2 * fence_capacity_kJ * 1000 / mass_kg), mass_limit_kg: 2 * fence_capacity_kJ * 1000 / velocity_m_s ** 2, fence_ok: E <= fence_capacity_kJ };
  };

  root.GEO_CALC = M;
  root.GEO_UTIL = { factors, U_from_T, T_from_U };
  if (typeof module !== "undefined" && module.exports) module.exports = { M, factors };
})(typeof window !== "undefined" ? window : globalThis);
