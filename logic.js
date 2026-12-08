// Pawikan Watch core logic (pure functions; runs in browser and Node).
const PW = (() => {
  const TYPES = { sighting:{l:'Sighting',s:.2}, live_stranding:{l:'Live stranding',s:.8}, dead_stranding:{l:'Dead stranding',s:.45}, entanglement_injury:{l:'Entanglement / injury',s:.9}, poaching:{l:'Suspected poaching / nest disturbance',s:1} };
  const CONDS = { critical:{l:'Unresponsive / critical',s:1}, injured:{l:'Injured',s:.75}, weak:{l:'Weak',s:.5}, unknown:{l:'Unknown',s:.5}, healthy:{l:'Apparently healthy',s:.2}, dead:{l:'Dead',s:.1} };
  const URGS = { immediate:{l:'Immediate',s:1}, hours:{l:'Within hours',s:.6}, routine:{l:'Routine',s:.2} };
  const THREATS = { ongoing:{l:'Ongoing human threat / predator',s:1}, exposure:{l:'Exposure (tide, heat, debris)',s:.6}, none:{l:'None observed',s:.1} };
  const TIERS = { 4:'Critical', 3:'High', 2:'Moderate', 1:'Low' };
  // PLACEHOLDER defaults: replace with weights/levels/thresholds validated by the DENR/Pawikan expert panel.
  const DEFAULTS = { weights:{type:.3,cond:.35,urg:.2,thr:.15}, alpha:.5, tmaxH:24, cuts:[75,50,25] };

  const levels = r => [TYPES[r.incident_type], CONDS[r.animal_condition], URGS[r.urgency], THREATS[r.threat]].map(x => x ? x.s : .5);
  const tierOf = (p, cuts) => p >= cuts[0] ? 4 : p >= cuts[1] ? 3 : p >= cuts[2] ? 2 : 1;

  function score(r, cfg, hours) {
    const w = cfg.weights, W = [w.type, w.cond, w.urg, w.thr], s = levels(r);
    const base = W.reduce((a, x, i) => a + x * s[i], 0);
    const A = 1 + cfg.alpha * Math.min(Math.max(hours, 0) / cfg.tmaxH, 1);   // waiting-time factor
    const pips = 100 * base * A / (1 + cfg.alpha);
    let tier = tierOf(pips, cfg.cuts);
    if (r.animal_condition === 'critical') tier = Math.max(tier, 3);          // floor rule (placeholder)
    const verify = r.lat == null || r.lng == null || r.animal_condition === 'unknown'; // prompts verification, never lowers score
    return { base, A, pips, tier, verify, parts: ['type','cond','urg','thr'].map((k, i) => ({ k, w: W[i], s: s[i] })) };
  }

  const hav = (a, b, c, d) => { const R = 6371, t = x => x * Math.PI / 180, dl = t(c - a), dn = t(d - b);
    const h = Math.sin(dl/2)**2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(dn/2)**2; return 2 * R * Math.asin(Math.sqrt(h)); };
  // Possible duplicates: within km & hours of each other. Returns {id: otherId}. Coordinator confirms; nothing auto-merged.
  function dups(rows, km = .5, hrs = 3) {
    const m = {};
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j]; if (a.lat == null || b.lat == null) continue;
      if (hav(a.lat, a.lng, b.lat, b.lng) <= km && Math.abs(new Date(a.reported_at) - new Date(b.reported_at)) <= hrs * 36e5) {
        const [o, n] = new Date(a.reported_at) <= new Date(b.reported_at) ? [a, b] : [b, a]; m[n.id] = o.id; }
    }
    return m;
  }

  // ---- AHP: each line = one expert's 6 judgments (type:cond, type:urg, type:thr, cond:urg, cond:thr, urg:thr); e.g. "1/2 2 2 3 3 1"
  const val = t => { t = t.trim(); if (t.includes('/')) { const [a, b] = t.split('/').map(Number); return a / b; } return Number(t); };
  const PAIRS = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  function ahp(text) {
    const ex = text.split('\n').map(l => l.trim()).filter(Boolean).map(l => l.split(/[\s,]+/).map(val));
    if (!ex.length || ex.some(e => e.length !== 6 || e.some(v => !(v > 0)))) throw new Error('Each line needs 6 positive numbers (e.g. 1/2 2 2 3 3 1).');
    const g = PAIRS.map((_, i) => Math.exp(ex.reduce((a, e) => a + Math.log(e[i]), 0) / ex.length)); // geometric mean
    const n = 4, M = Array.from({ length: n }, () => Array(n).fill(1));
    PAIRS.forEach(([i, j], k) => { M[i][j] = g[k]; M[j][i] = 1 / g[k]; });
    let w = Array(n).fill(1 / n);
    for (let it = 0; it < 200; it++) { const v = M.map(r => r.reduce((a, x, j) => a + x * w[j], 0)); const s = v.reduce((a, b) => a + b); w = v.map(x => x / s); }
    const Aw = M.map(r => r.reduce((a, x, j) => a + x * w[j], 0)), lam = Aw.reduce((a, x, i) => a + x / w[i], 0) / n;
    const ci = (lam - n) / (n - 1), cr = ci / 0.90;   // RI(n=4)=0.90
    return { weights: { type: w[0], cond: w[1], urg: w[2], thr: w[3] }, lam, ci, cr, experts: ex.length };
  }

  // ---- Evaluation helpers
  const ranks = a => { const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = Array(a.length); let i = 0;
    while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const av = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = av; i = j + 1; } return r; };
  function pearson(x, y) { const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
    let sxy = 0, sx = 0, sy = 0; for (let i = 0; i < n; i++) { sxy += (x[i]-mx)*(y[i]-my); sx += (x[i]-mx)**2; sy += (y[i]-my)**2; } return sx && sy ? sxy / Math.sqrt(sx * sy) : NaN; }
  const spearman = (x, y) => pearson(ranks(x), ranks(y));
  function wkappa(a, b, k = 4) { const n = a.length, O = Array.from({length:k}, () => Array(k).fill(0)), ra = Array(k).fill(0), rb = Array(k).fill(0);
    for (let i = 0; i < n; i++) { O[a[i]-1][b[i]-1]++; ra[a[i]-1]++; rb[b[i]-1]++; }
    let num = 0, den = 0; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const w = (i-j)**2 / (k-1)**2; num += w * O[i][j] / n; den += w * ra[i] * rb[j] / (n * n); }
    return den ? 1 - num / den : NaN; }
  function evaluate(rows, cfg) {
    const exp = rows.map(r => r.expert_tier), out = {};
    const M = {
      'PIPS': r => score(r, cfg, r.wait_hours || 0),
      'Equal weights': r => { const p = 100 * levels(r).reduce((a, b) => a + b) / 4; return { pips: p, tier: tierOf(p, cfg.cuts) }; },
      'Incident type only': r => { const p = 100 * levels(r)[0]; return { pips: p, tier: tierOf(p, cfg.cuts) }; },
      'First-come-first-served': r => ({ pips: r.wait_hours || 0, tier: null }) };
    for (const [name, f] of Object.entries(M)) {
      const res = rows.map(f), sc = res.map(x => x.pips), t = res.map(x => x.tier), o = { rho: spearman(sc, exp) };
      if (t[0] != null) { o.agree = t.filter((v, i) => v === exp[i]).length / rows.length; o.kappa = wkappa(t, exp);
        const c = exp.map((e, i) => e === 4 ? i : -1).filter(i => i >= 0); o.recall = c.length ? c.filter(i => t[i] === 4).length / c.length : NaN; }
      out[name] = o; }
    return out;
  }

  // ---- SMS format:  PW <type 1-5> <cond 0-5> <urgency 1-3> <threat 1-3> <lat,lng | -> [note]
  const SMS = { T: ['sighting','live_stranding','dead_stranding','entanglement_injury','poaching'],
    C: ['unknown','critical','injured','weak','healthy','dead'], U: ['immediate','hours','routine'], H: ['ongoing','exposure','none'] };
  function parseSMS(text) {
    const m = String(text).trim().match(/^PW\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?|-)\s*(.*)$/i);
    if (!m) return null;
    const t = SMS.T[m[1]-1], c = SMS.C[m[2]], u = SMS.U[m[3]-1], h = SMS.H[m[4]-1];
    if (!t || !c || !u || !h) return null;
    const [lat, lng] = m[5] === '-' ? [null, null] : m[5].split(',').map(Number);
    return { incident_type: t, animal_condition: c, urgency: u, threat: h, lat, lng, notes: m[6] || null };
  }
  return { TYPES, CONDS, URGS, THREATS, TIERS, DEFAULTS, score, tierOf, dups, ahp, spearman, wkappa, evaluate, parseSMS };
})();
if (typeof module !== 'undefined') module.exports = PW;
