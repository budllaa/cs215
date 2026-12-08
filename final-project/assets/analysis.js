/*
 * analysis.js
 * Re-implements the notebook calculations in plain JavaScript so every
 * visualization on the page is computed from spotify_listening_processed.csv.
 * Each function mirrors a specific notebook cell (noted in comments).
 * Works in the browser (window.WrappedAnalysis) and in Node (module.exports)
 * so the numbers can be checked against the notebook outputs.
 */
(function (root) {
  "use strict";

  const LISTENERS = ["Ajsel", "Aerith"];

  /* ---------- CSV parsing (RFC 4180, handles quoted commas) ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], field = "", i = 0, inQuotes = false;
    const n = text.length;
    while (i < n) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') { inQuotes = true; i++; continue; }
      if (c === ",") { row.push(field); field = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += c; i++;
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    const header = rows.shift();
    return rows
      .filter(r => r.length === header.length)
      .map(r => {
        const o = {};
        header.forEach((h, k) => { o[h] = r[k]; });
        return {
          listener: o.listener,
          month: o.month,
          hour: +o.hour,
          weekday: o.weekday,
          is_weekend: o.is_weekend === "True",
          artistName: o.artistName,
          trackName: o.trackName,
          minutes: +o.minutes
        };
      });
  }

  /* Notebook cell 8: normalize_text (NFKD, strip combining marks, casefold, collapse spaces) */
  function normalizeText(value) {
    let v = String(value).normalize("NFKD").replace(/\p{M}/gu, "");
    v = v.toLowerCase().replace(/ß/g, "ss").trim();
    return v.replace(/\s+/g, " ");
  }

  /* ---------- small helpers ---------- */
  function sumBy(rows, keyFn) {
    const m = new Map();
    for (const r of rows) {
      const k = keyFn(r);
      m.set(k, (m.get(k) || 0) + r.minutes);
    }
    return m;
  }
  const total = rows => rows.reduce((s, r) => s + r.minutes, 0);
  const sortedDesc = m => [...m.entries()].sort((a, b) => b[1] - a[1]);
  function normEntropy(minutesMap) {
    const vals = [...minutesMap.values()];
    const t = vals.reduce((a, b) => a + b, 0);
    let h = 0;
    for (const v of vals) { const p = v / t; if (p > 0) h -= p * Math.log(p); }
    return h / Math.log(vals.length);
  }
  function cosine(mapA, mapB) {
    const ta = [...mapA.values()].reduce((a, b) => a + b, 0);
    const tb = [...mapB.values()].reduce((a, b) => a + b, 0);
    let dot = 0, na = 0, nb = 0;
    for (const [k, v] of mapA) {
      const pa = v / ta; na += pa * pa;
      if (mapB.has(k)) dot += pa * (mapB.get(k) / tb);
    }
    for (const v of mapB.values()) { const pb = v / tb; nb += pb * pb; }
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
  }

  /* ---------- PCA: standardize, covariance, Jacobi eigen-decomposition ---------- */
  function jacobiEigen(A) {
    const n = A.length;
    const a = A.map(r => r.slice());
    const v = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
    for (let sweep = 0; sweep < 100; sweep++) {
      let off = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
      if (off < 1e-20) break;
      for (let p = 0; p < n; p++) {
        for (let q = p + 1; q < n; q++) {
          if (Math.abs(a[p][q]) < 1e-15) continue;
          const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
          const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
          const c = 1 / Math.sqrt(t * t + 1), s = t * c;
          for (let k = 0; k < n; k++) {
            const akp = a[k][p], akq = a[k][q];
            a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq;
          }
          for (let k = 0; k < n; k++) {
            const apk = a[p][k], aqk = a[q][k];
            a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk;
          }
          for (let k = 0; k < n; k++) {
            const vkp = v[k][p], vkq = v[k][q];
            v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq;
          }
        }
      }
    }
    const values = a.map((r, i) => r[i]);
    const vectors = values.map((_, j) => v.map(r => r[j]));
    const order = values.map((_, i) => i).sort((i, j) => values[j] - values[i]);
    return { values: order.map(i => values[i]), vectors: order.map(i => vectors[i]) };
  }

  function pca(matrix, featureNames) {
    const n = matrix.length, d = matrix[0].length;
    const mean = Array(d).fill(0), sd = Array(d).fill(0);
    for (const r of matrix) r.forEach((x, j) => { mean[j] += x / n; });
    for (const r of matrix) r.forEach((x, j) => { sd[j] += (x - mean[j]) ** 2 / n; });
    sd.forEach((x, j) => { sd[j] = Math.sqrt(x); });            // StandardScaler uses ddof=0
    const Z = matrix.map(r => r.map((x, j) => (x - mean[j]) / sd[j]));
    const C = Array.from({ length: d }, () => Array(d).fill(0));
    for (const r of Z) for (let i = 0; i < d; i++) for (let j = 0; j < d; j++) C[i][j] += r[i] * r[j] / (n - 1);
    const { values, vectors } = jacobiEigen(C);
    const totalVar = values.reduce((a, b) => a + b, 0);
    // Component signs are arbitrary. Orient them to match the notebook's printed
    // loadings (late-night share positive on PC1, top-10 artist share positive on PC2).
    const comps = vectors.slice(0, 2).map(v => v.slice());
    const fixSign = (comp, name) => {
      const idx = featureNames.indexOf(name);
      if (comp[idx] < 0) for (let k = 0; k < comp.length; k++) comp[k] = -comp[k];
    };
    fixSign(comps[0], "late_night_share");
    fixSign(comps[1], "top10_artist_share");
    const coords = Z.map(r => comps.map(c => c.reduce((s, w, j) => s + w * r[j], 0)));
    return {
      explained: values.slice(0, 2).map(v => v / totalVar),
      loadings: featureNames.map((f, j) => ({ feature: f, PC1: comps[0][j], PC2: comps[1][j] })),
      coords
    };
  }

  /* ---------- main analysis ---------- */
  function analyze(rows) {
    for (const r of rows) {
      r.artist_key = normalizeText(r.artistName);
      r.track_key = normalizeText(r.artistName + " | " + r.trackName);
    }
    const months = [...new Set(rows.map(r => r.month))].sort();
    const byListener = Object.fromEntries(LISTENERS.map(l => [l, rows.filter(r => r.listener === l)]));
    const out = { months, rowCount: rows.length };

    /* Cells 8 & 10: listener summary + "our own Wrapped" */
    out.wrapped = {};
    for (const l of LISTENERS) {
      const g = byListener[l];
      const artistMin = sortedDesc(sumBy(g, r => r.artistName));
      const trackMin = sortedDesc(sumBy(g, r => r.trackName + "\u0000" + r.artistName));
      const hourMin = sumBy(g, r => r.hour);
      const monthMin = sortedDesc(sumBy(g, r => r.month));
      const [tt, ta] = trackMin[0][0].split("\u0000");
      out.wrapped[l] = {
        hours: total(g) / 60,
        plays: g.length,
        uniqueArtists: new Set(g.map(r => r.artist_key)).size,
        uniqueTracks: new Set(g.map(r => r.track_key)).size,
        topArtist: artistMin[0][0],
        topTrack: tt,
        topTrackArtist: ta,
        peakHour: sortedDesc(hourMin)[0][0],
        biggestMonth: monthMin[0][0]
      };
    }
    out.uniqueArtistsCombined = new Set(rows.map(r => r.artist_key)).size;
    out.uniqueTracksCombined = new Set(rows.map(r => r.track_key)).size;

    /* Cell 13: overall cosine similarity, shared artists, shared top-20 */
    const prof = {};
    for (const l of LISTENERS) prof[l] = sumBy(byListener[l], r => r.artist_key);
    out.cosine = cosine(prof.Ajsel, prof.Aerith);
    const shared = [...prof.Ajsel.keys()].filter(k => prof.Aerith.has(k));
    out.sharedArtistCount = shared.length;
    const tA = total(byListener.Ajsel), tB = total(byListener.Aerith);
    out.weightedOverlap = [...new Set([...prof.Ajsel.keys(), ...prof.Aerith.keys()])]
      .reduce((s, k) => s + Math.min((prof.Ajsel.get(k) || 0) / tA, (prof.Aerith.get(k) || 0) / tB), 0);
    const top20 = l => new Set(sortedDesc(prof[l]).slice(0, 20).map(e => e[0]));
    const t20a = top20("Ajsel"), t20b = top20("Aerith");
    out.sharedTop20 = [...t20a].filter(k => t20b.has(k)).sort();

    /* Cell 15: Artist Atlas table (top 90 by combined share) */
    const displayName = new Map();
    {
      const best = new Map();
      for (const [k, v] of sumBy(rows, r => r.artist_key + "\u0000" + r.artistName)) {
        const [key, name] = k.split("\u0000");
        if (!best.has(key) || v > best.get(key)[1]) best.set(key, [name, v]);
      }
      for (const [k, [name]] of best) displayName.set(k, name);
    }
    const monthIndex = Object.fromEntries(months.map((m, i) => [m, i]));
    const tc = new Map();
    for (const r of rows) {
      const e = tc.get(r.artist_key) || [0, 0];
      e[0] += r.minutes * monthIndex[r.month]; e[1] += r.minutes;
      tc.set(r.artist_key, e);
    }
    const monthlyByArtist = new Map();
    for (const r of rows) {
      if (!monthlyByArtist.has(r.artist_key)) monthlyByArtist.set(r.artist_key, months.map(() => 0));
      monthlyByArtist.get(r.artist_key)[monthIndex[r.month]] += r.minutes;
    }
    const allKeys = [...new Set(rows.map(r => r.artist_key))];
    const t20sets = { Ajsel: t20a, Aerith: t20b };
    const atlasAll = allKeys.map(k => {
      const aj = (prof.Ajsel.get(k) || 0) / tA, ae = (prof.Aerith.get(k) || 0) / tB;
      const affinity = (aj - ae) / (aj + ae + 1e-12);
      const [ws, tm] = tc.get(k);
      return {
        key: k,
        artist: displayName.get(k),
        ajsel: aj,
        aerith: ae,
        affinity,
        combined: (aj + ae) / 2,
        timeCenter: ws / tm,
        monthly: monthlyByArtist.get(k),
        shared: aj > 0 && ae > 0,
        top20Both: t20sets.Ajsel.has(k) && t20sets.Aerith.has(k),
        territory: affinity < -0.35 ? "Aerith" : affinity > 0.35 ? "Ajsel" : "Shared"
      };
    }).sort((a, b) => b.combined - a.combined);
    out.atlas = atlasAll.slice(0, 90);
    out.atlasSharedShown = out.atlas.filter(d => d.shared).length;

    /* Cell 18: hourly listening shares */
    out.hourly = {};
    for (const l of LISTENERS) {
      const hm = sumBy(byListener[l], r => r.hour);
      const t = total(byListener[l]);
      out.hourly[l] = Array.from({ length: 24 }, (_, h) => (hm.get(h) || 0) / t);
    }

    /* Cell 23: entropy + concentration */
    out.concentration = {};
    out.artistShares = {};
    for (const l of LISTENERS) {
      const g = byListener[l];
      const am = sortedDesc(sumBy(g, r => r.artistName));
      const t = total(g);
      out.concentration[l] = {
        entropy: normEntropy(sumBy(g, r => r.artist_key)),
        top10: am.slice(0, 10).reduce((s, e) => s + e[1], 0) / t,
        artistsPer100: 100 * new Set(g.map(r => r.artist_key)).size / g.length
      };
      out.artistShares[l] = am.map(([artist, m]) => ({ artist, share: m / t }));
    }

    /* Cell 27: monthly shares of each person's six largest artists + Other */
    out.eras = {};
    for (const l of LISTENERS) {
      const g = byListener[l];
      const top = sortedDesc(sumBy(g, r => r.artistName)).slice(0, 6).map(e => e[0]);
      const series = {};
      for (const a of [...top, "Other"]) series[a] = months.map(() => 0);
      const monthTot = months.map(() => 0);
      for (const r of g) {
        const grp = top.includes(r.artistName) ? r.artistName : "Other";
        series[grp][monthIndex[r.month]] += r.minutes;
        monthTot[monthIndex[r.month]] += r.minutes;
      }
      for (const a in series) series[a] = series[a].map((v, i) => v / monthTot[i]);
      out.eras[l] = { artists: top, series };
    }

    /* Cells 32-33: monthly cosine similarity + .diff() */
    out.monthly = months.map((m, i) => {
      const pa = sumBy(byListener.Ajsel.filter(r => r.month === m), r => r.artist_key);
      const pb = sumBy(byListener.Aerith.filter(r => r.month === m), r => r.artist_key);
      return { month: m, similarity: cosine(pa, pb) };
    });
    out.monthly.forEach((d, i) => { d.change = i ? d.similarity - out.monthly[i - 1].similarity : null; });

    /* Cells 37-38: person-month behavioral features and PCA */
    const FEATURES = [
      "late_night_share", "morning_share", "afternoon_share", "evening_share", "weekend_share",
      "top10_artist_share", "top10_track_share", "artist_entropy", "unique_artists_per_100", "avg_play_minutes"
    ];
    const feats = [];
    for (const l of LISTENERS) {
      for (const m of months) {
        const g = byListener[l].filter(r => r.month === m);
        const t = total(g);
        const am = sortedDesc(sumBy(g, r => r.artist_key));
        const tm = sortedDesc(sumBy(g, r => r.track_key));
        const ts = (a, b) => g.filter(r => r.hour >= a && r.hour < b).reduce((s, r) => s + r.minutes, 0) / t;
        feats.push({
          listener: l, month: m,
          late_night_share: ts(0, 6),
          morning_share: ts(6, 12),
          afternoon_share: ts(12, 18),
          evening_share: ts(18, 24),
          weekend_share: g.filter(r => r.is_weekend).reduce((s, r) => s + r.minutes, 0) / t,
          top10_artist_share: am.slice(0, 10).reduce((s, e) => s + e[1], 0) / t,
          top10_track_share: tm.slice(0, 10).reduce((s, e) => s + e[1], 0) / t,
          artist_entropy: normEntropy(new Map(am)),
          unique_artists_per_100: 100 * am.length / g.length,
          avg_play_minutes: t / g.length
        });
      }
    }
    // The notebook's groupby orders listeners alphabetically (Aerith, Ajsel); PCA is order-independent.
    const p = pca(feats.map(f => FEATURES.map(k => f[k])), FEATURES);
    feats.forEach((f, i) => { f.PC1 = p.coords[i][0]; f.PC2 = p.coords[i][1]; });
    out.pca = { features: FEATURES, points: feats, explained: p.explained, loadings: p.loadings };

    return out;
  }

  const api = { parseCSV, analyze, normalizeText, LISTENERS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WrappedAnalysis = api;
})(typeof window !== "undefined" ? window : globalThis);
