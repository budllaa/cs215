/*
 * script.js
 * Page controller: loads the CSV, runs the notebook-equivalent analysis
 * (analysis.js), builds every visualization, drives the scrollytelling,
 * and animates the melodic thread.
 */
(function () {
  "use strict";

  /* =======================================================================
     Basics
     ======================================================================= */
  const C = { aj: "#ff6b5f", ae: "#61a5ff", sh: "#62d6b5", vi: "#b78cff", cream: "#f7f1e8", ink: "#10131f" };
  const PERSON = { Ajsel: C.aj, Aerith: C.ae };
  const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  const MONTHS_LONG = ["April", "May", "June", "July", "August", "September", "October", "November"];
  const reducedMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mobileMQ = window.matchMedia("(max-width: 760px)");
  const reduced = reducedMQ.matches;
  const isMobile = () => mobileMQ.matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const pct = (v, d = 1) => (v * 100).toFixed(d) + "%";
  const fmt = d3.format(",");
  const esc = s => window.escapeHtml(s);

  /* ---------- tooltip ---------- */
  const tipEl = document.getElementById("tooltip");
  const tooltip = {
    show(html, x, y, color) {
      tipEl.innerHTML = html;
      tipEl.style.setProperty("--tc", color || C.sh);
      tipEl.hidden = false;
      const r = tipEl.getBoundingClientRect();
      let left = x + 18, top = y + 18;
      if (left + r.width > window.innerWidth - 12) left = x - r.width - 18;
      if (top + r.height > window.innerHeight - 12) top = y - r.height - 18;
      tipEl.style.left = Math.max(8, left) + "px";
      tipEl.style.top = Math.max(8, top) + "px";
    },
    hide() { tipEl.hidden = true; }
  };
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest("svg")) tooltip.hide();
  });

  /* ---------- step markup: wrap each step's content so it reads as one panel ---------- */
  document.querySelectorAll(".step").forEach(step => {
    const inner = document.createElement("div");
    inner.className = "step-inner";
    while (step.firstChild) inner.appendChild(step.firstChild);
    step.appendChild(inner);
  });

  /* Horizontal space covered by a scrolly's step column (so graphics can avoid it). */
  function reserve(key, side) {
    if (isMobile()) return 0;
    const sc = document.querySelector(`[data-viz="${key}"]`);
    const s = sc && sc.dataset.side === "right" ? "right" : "left";
    if ((side || "left") !== s) return 0;
    const inner = sc.querySelector(".step-inner");
    const r = inner.getBoundingClientRect();
    return s === "left" ? r.right + 12 : window.innerWidth - r.left + 12;
  }

  const ctx = {
    tooltip, reduced, isMobile,
    dur: ms => (reduced ? 0 : ms),
    reserve: key => reserve(key, "left"),
    reserveRight: key => reserve(key, "right")
  };

  /* =======================================================================
     Hero: two refractive listening spheres
     ======================================================================= */
  const hero = document.querySelector(".hero");
  const orbWrap = document.querySelector(".hero-orbs");
  const orbs = {
    Aerith: { el: document.querySelector(".orb-aerith"), plays: 5264, color: [97, 165, 255], dots: [] },
    Ajsel: { el: document.querySelector(".orb-ajsel"), plays: 13050, color: [255, 107, 95], dots: [] }
  };
  let pointer = { x: 0, y: 0 };
  function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function seedOrbDots() {
    Object.entries(orbs).forEach(([name, o], k) => {
      const rnd = seeded(k ? 97 : 31);
      const n = Math.round(o.plays / 100); // one point = 100 meaningful plays
      o.dots = Array.from({ length: n }, () => {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.84;
        return { a, r, s: 0.6 + rnd() * 1.4, w: (rnd() - 0.5) * 0.12, z: rnd() };
      });
    });
  }
  function drawOrbs(time) {
    Object.values(orbs).forEach(o => {
      const cv = o.el.querySelector("canvas");
      const size = o.el.clientWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); }
      const g = cv.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, size, size);
      const c = size / 2, [r, gg, b] = o.color;
      for (const d of o.dots) {
        const a = d.a + (reduced ? 0 : time * d.w * 0.25);
        const x = c + Math.cos(a) * d.r * c, y = c + Math.sin(a) * d.r * c * 0.96;
        const rad = d.s * (size / 340);
        g.fillStyle = `rgba(${r},${gg},${b},${0.10 + d.z * 0.10})`;
        g.beginPath(); g.arc(x, y, rad * 3.2, 0, 6.283); g.fill();
        g.fillStyle = `rgba(255,248,240,${0.45 + d.z * 0.45})`;
        g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
      }
    });
  }
  function updateHero() {
    const vh = window.innerHeight;
    const span = hero.offsetHeight - vh;
    const hp = clamp(window.scrollY / span);
    const e = smooth(hp);
    const W = window.innerWidth;
    const d = orbs.Ajsel.el.offsetWidth;
    const sepA = lerp(-d * 0.2, -W * (isMobile() ? 0.25 : 0.24), e);
    const sepB = lerp(d * 0.1, W * (isMobile() ? 0.2 : 0.2), e);
    const px = reduced ? 0 : pointer.x * 10, py = reduced ? 0 : pointer.y * 8;
    orbs.Aerith.el.style.setProperty("--x", sepA - px + "px");
    orbs.Aerith.el.style.setProperty("--y", -py + "px");
    orbs.Ajsel.el.style.setProperty("--x", sepB + px + "px");
    orbs.Ajsel.el.style.setProperty("--y", py + "px");
    orbWrap.style.setProperty("--labels", smooth(clamp((hp - 0.3) / 0.35)));
    if (!reduced) hero.style.setProperty("--hp", e);
  }
  window.addEventListener("pointermove", e => {
    pointer.x = e.clientX / window.innerWidth - 0.5;
    pointer.y = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  /* ---------- Wrapped territories: subtle response to the pointer ---------- */
  const worlds = document.querySelector(".worlds");
  if (!reduced) {
    worlds.addEventListener("pointermove", e => {
      const r = worlds.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      worlds.querySelectorAll(".territory").forEach((t, i) => {
        const k = i ? 1 : -1;
        t.style.setProperty("--px", nx * 26 * k + "px");
        t.style.setProperty("--py", ny * 18 * k + "px");
      });
    });
  }

  /* ---------- counters, bars, and reveals ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target;
      io.unobserve(el);
      if (el.classList.contains("count")) countUp(el);
      else el.classList.add("in");
    });
  }, { threshold: 0.35 });
  function countUp(el) {
    const target = +el.dataset.count;
    if (reduced) { el.textContent = fmt(target); return; }
    const t0 = performance.now(), D = 1600;
    (function tick(now) {
      const t = clamp((now - t0) / D);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(tick);
    })(t0);
  }
  document.querySelectorAll(".count").forEach(el => { if (!reduced) el.textContent = "0"; io.observe(el); });
  document.querySelectorAll(".fair-bars").forEach(el => io.observe(el));
  document.querySelectorAll(".statement-text, .quiet-display, .limits-text p, .ending-text, .pull")
    .forEach(el => { el.classList.add("reveal"); io.observe(el); });

  /* =======================================================================
     03 Listening clocks
     ======================================================================= */
  function ListeningClocks(el, data) {
    const svg = d3.select(el).append("svg")
      .attr("role", "img").attr("aria-label", "Radial listening clocks for Aerith and Ajsel");
    const readout = document.getElementById("clock-readout");
    const people = ["Aerith", "Ajsel"];
    const maxShare = 0.105;
    let geo = null, sweep = reduced ? 24 : 0, step = -1, hoverHour = null;

    const groups = people.map(p => svg.append("g").attr("class", "clock").datum(p));
    const hourLabel = h => (h === 0 ? "Midnight" : h === 12 ? "Noon" : h < 12 ? h + " AM" : h - 12 + " PM");
    const hourRange = h => `${String(h).padStart(2, "0")}:00–${String(h).padStart(2, "0")}:59`;

    function layout() {
      const W = el.clientWidth, H = el.clientHeight;
      svg.attr("viewBox", `0 0 ${W} ${H}`);
      const left = isMobile() ? 0 : 40, right = W - ctx.reserveRight("clocks") - 10;
      const w = right - left;
      let centers, R;
      if (isMobile()) {
        R = Math.min(W * 0.25, H * 0.125);
        centers = [[W * 0.5, H * 0.2], [W * 0.5, H * 0.57]];
      } else {
        R = Math.min(w * 0.15, H * 0.3);
        centers = [[left + w * 0.25, H * 0.52], [left + w * 0.75, H * 0.52]];
      }
      geo = { W, H, R, R0: R * 0.2, centers };
      geo.r = d3.scaleLinear().domain([0, maxShare]).range([geo.R0, R]);
      groups.forEach((g, i) => drawStatic(g, i));
      update();
    }

    function drawStatic(g, i) {
      const p = g.datum(), [cx, cy] = geo.centers[i], { R, R0, r } = geo;
      g.attr("transform", `translate(${cx},${cy})`).selectAll("*").remove();
      // orbits at 2.5% steps (same scale on both clocks)
      [0.025, 0.05, 0.075, 0.1].forEach(v => {
        g.append("circle").attr("r", r(v)).attr("fill", "none")
          .attr("stroke", "rgba(247,241,232,0.13)").attr("stroke-dasharray", v === 0.05 || v === 0.1 ? null : "1 4");
        if (v === 0.05 || v === 0.1) g.append("text").attr("class", "tick-label").attr("x", 4).attr("y", -r(v) - 3).text(pct(v, 0));
      });
      g.append("circle").attr("r", R0).attr("fill", "rgba(16,19,31,0.9)").attr("stroke", "rgba(247,241,232,0.2)");
      for (let h = 0; h < 24; h++) {
        const a = (h / 24) * Math.PI * 2;
        const major = h % 6 === 0;
        g.append("line")
          .attr("x1", Math.sin(a) * (R + 8)).attr("y1", -Math.cos(a) * (R + 8))
          .attr("x2", Math.sin(a) * (R + (major ? 18 : 12))).attr("y2", -Math.cos(a) * (R + (major ? 18 : 12)))
          .attr("stroke", major ? "rgba(247,241,232,0.5)" : "rgba(247,241,232,0.2)");
        if (major) {
          g.append("text").attr("class", "tick-label")
            .attr("x", Math.sin(a) * (R + 32)).attr("y", -Math.cos(a) * (R + 32) + 3)
            .attr("text-anchor", h === 6 ? "start" : h === 18 ? "end" : "middle")
            .attr("dx", h === 6 ? -8 : h === 18 ? 8 : 0)
            .text(hourLabel(h).toUpperCase());
        }
      }
      g.append("path").attr("class", "outline").attr("fill", "none").attr("stroke", PERSON[p]).attr("stroke-opacity", 0.45).attr("stroke-width", 1);
      g.append("g").attr("class", "rays").selectAll("path").data(d3.range(24)).join("path")
        .attr("fill", PERSON[p]);
      g.append("g").attr("class", "stars").selectAll("circle").data(d3.range(24)).join("circle")
        .attr("fill", "#fff8f0");
      g.append("g").attr("class", "peak");
      g.append("text").attr("class", "clock-name").attr("text-anchor", "middle").attr("y", 4)
        .style("fill", PERSON[p]).text(p);
      g.append("line").attr("class", "hand").attr("stroke", C.cream).attr("stroke-width", 1);
      g.append("circle").attr("class", "hand-dot").attr("r", 2.5).attr("fill", C.cream);
      // hit areas (hover / tap) for each hour
      const arc = d3.arc().innerRadius(R0).outerRadius(R + 24);
      g.append("g").selectAll("path").data(d3.range(24)).join("path")
        .attr("d", h => arc({ startAngle: ((h - 0.5) / 24) * Math.PI * 2, endAngle: ((h + 0.5) / 24) * Math.PI * 2 }))
        .attr("fill", "transparent")
        .on("pointerenter pointermove pointerdown", (event, h) => {
          hoverHour = h; update();
          tooltip.show(`<h4>${hourLabel(h)}</h4><dl>
            <dt>Hour (Pacific)</dt><dd>${hourRange(h)}</dd>
            <dt>Ajsel</dt><dd style="color:${C.aj}">${pct(data.hourly.Ajsel[h])}</dd>
            <dt>Aerith</dt><dd style="color:${C.ae}">${pct(data.hourly.Aerith[h])}</dd></dl>
            <p class="tt-note">Share of each person's total listening time.</p>`, event.clientX, event.clientY, PERSON[p]);
        })
        .on("pointerleave", () => { hoverHour = null; update(); tooltip.hide(); });
    }

    function update() {
      if (!geo) return;
      const { R, R0, r } = geo;
      const hw = (Math.PI * 2 / 24) * 0.2;
      groups.forEach(g => {
        const p = g.datum(), sh = data.hourly[p];
        const f = h => clamp(sweep - h);
        const arc = d3.arc().cornerRadius(1.5);
        g.selectAll(".rays path")
          .attr("d", h => arc({ innerRadius: R0 + 2, outerRadius: Math.max(R0 + 2, R0 + (r(sh[h]) - R0) * f(h)),
            startAngle: (h / 24) * Math.PI * 2 - hw, endAngle: (h / 24) * Math.PI * 2 + hw }))
          .attr("fill-opacity", h => (hoverHour === null ? 0.78 : h === hoverHour ? 1 : 0.3));
        g.selectAll(".stars circle")
          .attr("cx", h => Math.sin((h / 24) * Math.PI * 2) * r(sh[h]))
          .attr("cy", h => -Math.cos((h / 24) * Math.PI * 2) * r(sh[h]))
          .attr("r", h => 1 + sh[h] * 26)
          .attr("opacity", h => (f(h) >= 1 ? 0.9 : 0));
        const revealed = d3.range(24).filter(h => f(h) >= 1);
        const line = d3.lineRadial().angle(h => (h / 24) * Math.PI * 2).radius(h => r(sh[h])).curve(
          revealed.length === 24 ? d3.curveCardinalClosed.tension(0.55) : d3.curveCardinal.tension(0.55));
        g.select(".outline").attr("d", revealed.length > 1 ? line(revealed) : null);
        const a = (Math.min(sweep, 23.999) / 24) * Math.PI * 2;
        const showHand = sweep > 0 && sweep < 24;
        g.select(".hand").attr("x1", 0).attr("y1", 0)
          .attr("x2", Math.sin(a) * (R + 20)).attr("y2", -Math.cos(a) * (R + 20)).style("opacity", showHand ? 0.7 : 0);
        g.select(".hand-dot").attr("cx", Math.sin(a) * (R + 20)).attr("cy", -Math.cos(a) * (R + 20)).style("opacity", showHand ? 1 : 0);
        // peak annotation
        const pk = d3.maxIndex(sh);
        const showPeak = (p === "Ajsel" && step >= 2) || (p === "Aerith" && step >= 3);
        const pg = g.select(".peak");
        pg.selectAll("*").remove();
        if (showPeak && f(pk) >= 1) {
          const ap = (pk / 24) * Math.PI * 2, rr = r(sh[pk]);
          pg.append("circle").attr("cx", Math.sin(ap) * rr).attr("cy", -Math.cos(ap) * rr).attr("r", 9)
            .attr("fill", "none").attr("stroke", PERSON[p]);
          const lx = Math.sin(ap) * (rr + 26), ly = -Math.cos(ap) * (rr + 26);
          pg.append("text").attr("class", "halo clock-peak").attr("x", lx).attr("y", ly)
            .attr("text-anchor", Math.sin(ap) >= 0 ? "start" : "end").style("fill", PERSON[p]).style("font-size", "15px")
            .text(`${hourLabel(pk)} · ${pct(sh[pk])}`);
        }
      });
      const h = Math.floor(clamp(sweep, 0, 23.99));
      readout.innerHTML = sweep > 0 && sweep < 24
        ? `<b>${hourRange(h)}</b> Pacific &nbsp; <span style="color:${C.ae}">Aerith ${pct(data.hourly.Aerith[h])}</span> &nbsp;·&nbsp; <span style="color:${C.aj}">Ajsel ${pct(data.hourly.Ajsel[h])}</span>`
        : "";
    }

    return {
      resize: layout,
      step(s) { step = s; update(); },
      progress(pos) {
        if (reduced) { sweep = 24; update(); return; }
        // step 1 = midnight–6 AM, step 2 = morning, step 3 = afternoon/evening, step 4 = the rest of the day
        const s = Math.floor(pos), lp = pos - s;
        const next = s <= 0 ? 0 : s === 1 ? 6 * lp : s === 2 ? 6 + 6 * lp : s === 3 ? 12 + 7 * lp : 19 + 5 * clamp(lp * 2.2);
        if (Math.abs(next - sweep) > 0.001) { sweep = next; update(); }
      },
      threadAnchors() {
        if (!geo) return null;
        const box = svg.node().getBoundingClientRect();
        return { centers: geo.centers.map(([x, y]) => [box.left + x, box.top + y]), R: geo.R + 58 };
      }
    };
  }

  /* =======================================================================
     04 Behavior landscape + entropy barcode
     ======================================================================= */
  function Landscape(el, data) {
    const svg = d3.select(el).append("svg").attr("role", "img")
      .attr("aria-label", "Ajsel: normalized entropy 0.72, top-10 artist share 36%. Aerith: normalized entropy 0.68, top-10 artist share 54%.");
    let arrived = reduced, pts = null;
    const people = ["Aerith", "Ajsel"];

    function draw() {
      const W = el.clientWidth, H = el.clientHeight, mob = isMobile();
      svg.attr("viewBox", `0 0 ${W} ${H}`).selectAll("*").remove();
      const M = { l: mob ? 46 : 80, r: mob ? 14 : 40, t: 30, b: mob ? 64 : 70 };
      const x = d3.scaleLinear().domain([0.6, 0.78]).range([M.l, W - M.r]);
      const y = d3.scaleLinear().domain([0.25, 0.62]).range([H - M.b, M.t]);

      svg.append("text").attr("class", "corner-word").attr("x", M.l + 10).attr("y", M.t + (mob ? 40 : 90))
        .style("font-size", mob ? "34px" : "clamp(40px, 8vw, 120px)").text("CONCENTRATION");
      svg.append("text").attr("class", "corner-word").attr("x", W - M.r - 10).attr("y", H - M.b - 18)
        .attr("text-anchor", "end").style("font-size", mob ? "34px" : "clamp(40px, 8vw, 120px)").text("EXPLORATION");

      [0.62, 0.66, 0.7, 0.74, 0.78].forEach(v => {
        svg.append("line").attr("class", "grid-line").attr("x1", x(v)).attr("x2", x(v)).attr("y1", M.t).attr("y2", H - M.b).attr("stroke-dasharray", "1 6");
        svg.append("text").attr("class", "tick-label").attr("x", x(v)).attr("y", H - M.b + 18).attr("text-anchor", "middle").text(v.toFixed(2));
      });
      [0.3, 0.4, 0.5, 0.6].forEach(v => {
        svg.append("line").attr("class", "grid-line").attr("x1", M.l).attr("x2", W - M.r).attr("y1", y(v)).attr("y2", y(v)).attr("stroke-dasharray", "1 6");
        svg.append("text").attr("class", "tick-label").attr("x", M.l - 10).attr("y", y(v) + 3).attr("text-anchor", "end").text(pct(v, 0));
      });
      svg.append("text").attr("class", "axis-label").attr("x", W - M.r).attr("y", H - M.b + 44).attr("text-anchor", "end")
        .text(mob ? "artist entropy → more even" : "normalized artist entropy → listening spread more evenly");
      svg.append("text").attr("class", "axis-label").attr("transform", `translate(${M.l - (mob ? 34 : 52)},${M.t}) rotate(-90)`)
        .attr("text-anchor", "end").text(mob ? "top-10 share ↑" : "share of time from top-10 artists ↑");
      svg.append("text").attr("class", "tick-label").attr("x", M.l).attr("y", H - M.b + 44)
        .text(mob ? "" : "axes zoomed to where our values sit");

      pts = people.map(p => ({ p, c: data.concentration[p], x: x(data.concentration[p].entropy), y: y(data.concentration[p].top10) }));
      const cx0 = (x.range()[0] + x.range()[1]) / 2, cy0 = (y.range()[0] + y.range()[1]) / 2;

      // the rope between the two fingerprints
      svg.append("line").attr("class", "rope").attr("x1", pts[0].x).attr("y1", pts[0].y).attr("x2", pts[1].x).attr("y2", pts[1].y)
        .attr("stroke", "rgba(247,241,232,0.25)").attr("stroke-dasharray", "2 5").style("opacity", arrived ? 1 : 0);

      pts.forEach((d, i) => {
        const col = PERSON[d.p];
        const g = svg.append("g").attr("class", "fp").attr("transform", `translate(${arrived ? d.x : cx0},${arrived ? d.y : cy0})`);
        // drop lines to the axes, with values
        const dl = g.append("g").attr("class", "drops").style("opacity", arrived ? 1 : 0);
        dl.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", H - M.b - d.y).attr("stroke", col).attr("stroke-opacity", 0.4).attr("stroke-dasharray", "2 3");
        dl.append("line").attr("x1", 0).attr("y1", 0).attr("x2", M.l - d.x).attr("y2", 0).attr("stroke", col).attr("stroke-opacity", 0.4).attr("stroke-dasharray", "2 3");
        dl.append("text").attr("x", 4).attr("y", H - M.b - d.y - 6).style("fill", col).style("font-size", "11px").text(d.c.entropy.toFixed(2));
        dl.append("text").attr("x", M.l - d.x + 4).attr("y", -6).style("fill", col).style("font-size", "11px").text(pct(d.c.top10, 0));
        // fingerprint rings: decorative texture centred exactly on the data point
        const rnd = seeded(i ? 11 : 5);
        const rings = mob ? 5 : 7;
        for (let k = 0; k < rings; k++) {
          const base = 12 + k * (mob ? 7 : 9), wob = 1.2 + rnd() * 2.2, ph = rnd() * 6;
          const line = d3.lineRadial().curve(d3.curveCardinalClosed)
            .angle(a => a).radius(a => base + Math.sin(a * 3 + ph) * wob + Math.sin(a * 5 + ph * 2) * wob * 0.5);
          g.append("path").attr("d", line(d3.range(0, Math.PI * 2, Math.PI / 24)))
            .attr("fill", "none").attr("stroke", col).attr("stroke-opacity", 0.55 - k * 0.06).attr("stroke-width", 0.9);
        }
        g.append("circle").attr("r", 6.5).attr("fill", col);
        g.append("text").attr("class", "halo").attr("x", i ? 24 : -24).attr("y", -(mob ? 50 : 70)).attr("text-anchor", i ? "start" : "end")
          .style("fill", col).style("font-size", "12px").style("letter-spacing", "0.25em").text(d.p.toUpperCase());
        g.append("circle").attr("r", 34).attr("fill", "transparent").style("cursor", "pointer")
          .on("pointerenter pointermove pointerdown", ev => tooltip.show(`<h4>${d.p}</h4><dl>
            <dt>Normalized entropy</dt><dd>${d.c.entropy.toFixed(3)}</dd>
            <dt>Top-10 artist share</dt><dd>${pct(d.c.top10)}</dd>
            <dt>Artists per 100 plays</dt><dd>${d.c.artistsPer100.toFixed(1)}</dd></dl>`, ev.clientX, ev.clientY, col))
          .on("pointerleave", tooltip.hide);
        d.g = g; d.dl = dl;
      });
      if (!arrived) observeArrival();
    }

    let watching = false;
    function observeArrival() {
      if (watching) return;
      watching = true;
      const ob = new IntersectionObserver(en => {
        if (!en[0].isIntersecting) return;
        ob.disconnect();
        arrived = true;
        pts.forEach((d, i) => {
          d.g.transition().delay(200 + i * 250).duration(1800).ease(d3.easeCubicInOut).attr("transform", `translate(${d.x},${d.y})`);
          d.dl.transition().delay(2100).duration(600).style("opacity", 1);
        });
        svg.select(".rope").transition().delay(2200).duration(800).style("opacity", 1);
      }, { threshold: 0.45 });
      ob.observe(el);
    }

    return {
      resize: draw,
      threadAnchors() {
        if (!pts || !arrived) return null;
        const box = svg.node().getBoundingClientRect();
        return pts.map(d => [box.left + d.x, box.top + d.y]);
      }
    };
  }

  function Barcode(el, data) {
    const svg = d3.select(el).append("svg").attr("role", "img")
      .attr("aria-label", "Artist share strips. Ajsel's top ten artists cover 36 percent of listening time; Aerith's cover 54 percent.");
    function draw() {
      const W = el.clientWidth, mob = isMobile(), rowH = mob ? 34 : 46, gap = mob ? 62 : 70;
      const H = 2 * rowH + gap + 40;
      svg.attr("viewBox", `0 0 ${W} ${H}`).attr("height", H).selectAll("*").remove();
      ["Ajsel", "Aerith"].forEach((p, row) => {
        const list = data.artistShares[p], col = PERSON[p];
        const y0 = 26 + row * (rowH + gap);
        const x = d3.scaleLinear().domain([0, 1]).range([0, W]);
        let acc = 0;
        const segs = list.map((d, i) => { const s = { ...d, rank: i + 1, x0: acc }; acc += d.share; s.x1 = acc; return s; });
        svg.append("g").selectAll("rect").data(segs).join("rect")
          .attr("x", d => x(d.x0)).attr("width", d => Math.max(0.35, x(d.x1) - x(d.x0) - (d.rank <= 10 ? 1 : 0)))
          .attr("y", y0).attr("height", rowH)
          .attr("fill", col)
          .attr("fill-opacity", d => (d.rank <= 10 ? (d.rank % 2 ? 0.95 : 0.72) : d.rank % 2 ? 0.3 : 0.2))
          .on("pointerenter pointermove pointerdown", (ev, d) => tooltip.show(`<h4>${esc(d.artist)}</h4><dl>
            <dt>Rank for ${p}</dt><dd>#${d.rank}</dd><dt>Share of ${p}'s time</dt><dd>${pct(d.share, 2)}</dd></dl>`, ev.clientX, ev.clientY, col))
          .on("pointerleave", tooltip.hide);
        const t10 = data.concentration[p].top10;
        svg.append("path").attr("d", `M0,${y0 - 6} V${y0 - 12} H${x(t10)} V${y0 - 6}`).attr("fill", "none").attr("stroke", col);
        svg.append("text").attr("x", 0).attr("y", y0 - 18).style("fill", col).style("font-size", "11px").style("letter-spacing", ".08em")
          .text(`${p.toUpperCase()} · TOP 10 ARTISTS = ${pct(t10, 0)}`);
        svg.append("text").attr("x", W).attr("y", y0 + rowH + 18).attr("text-anchor", "end").attr("class", "tick-label")
          .text(`${fmt(list.length)} artist names in all · entropy ${data.concentration[p].entropy.toFixed(2)}`);
      });
    }
    return { resize: draw };
  }

  /* =======================================================================
     05 Eras: two monthly rivers
     ======================================================================= */
  function Eras(el, data) {
    const svg = d3.select(el).append("svg").attr("role", "img")
      .attr("aria-label", "Monthly artist rivers for Ajsel and Aerith");
    const PAL = {
      Ajsel: ["#ff6b5f", "#ffb38a", "#e8455d", "#ffd3b0", "#ff8f8f", "#f2a65a"],
      Aerith: ["#61a5ff", "#a9cdff", "#3d74d6", "#8de0f0", "#8f9bff", "#cfe3ff"]
    };
    const HIGHLIGHT = { 1: ["Don Toliver", "GIVĒON", "Ariana Grande"], 3: ["greek"], 4: ["Steven Universe", "ATEEZ"] };
    let geo = null, step = -1, pos = reduced ? 99 : 0, hover = null;

    function layout() {
      const W = el.clientWidth, H = el.clientHeight, mob = isMobile();
      svg.attr("viewBox", `0 0 ${W} ${H}`).selectAll("*").remove();
      const L = (mob ? 16 : ctx.reserve("eras") + 80), R = W - (mob ? 16 : 150);
      const top = mob ? H * 0.06 : H * 0.11, bottom = mob ? H * 0.6 : H * 0.92;
      const gapY = mob ? 26 : 42;
      const rh = (bottom - top - gapY) / 2;
      const x = d3.scaleLinear().domain([0, 7]).range([L + (mob ? 6 : 20), R - (mob ? 104 : 0)]);
      geo = { W, H, x, rh, top, L, R, rivers: {} };

      // staff bar-lines at each month
      MONTHS.forEach((m, i) => {
        svg.append("line").attr("class", "month-bar").attr("x1", x(i)).attr("x2", x(i)).attr("y1", top - 18).attr("y2", bottom + 6);
        svg.append("text").attr("class", "tick-label").attr("x", x(i)).attr("y", top - 26).attr("text-anchor", "middle").text(m.toUpperCase());
      });

      ["Ajsel", "Aerith"].forEach((p, k) => {
        const yc = top + rh / 2 + k * (rh + gapY);
        const er = data.eras[p];
        // inside-out order: biggest artists towards the centre of the river
        const totals = er.artists.map(a => [a, d3.sum(er.series[a])]).sort((a, b) => b[1] - a[1]).map(d => d[0]);
        const order = [];
        totals.forEach((a, i) => (i % 2 ? order.push(a) : order.unshift(a)));
        const colorOf = a => PAL[p][er.artists.indexOf(a)];
        const scaleY = v => v * rh; // share → pixels (1.0 = full river height incl. mist)
        const bands = order.map(a => ({ a, vals: er.series[a], y0: [], y1: [] }));
        for (let i = 0; i < 8; i++) {
          const tot = d3.sum(order, a => er.series[a][i]);
          let yy = yc - scaleY(tot) / 2;
          bands.forEach(b => { b.y0[i] = yy; yy += scaleY(b.vals[i]); b.y1[i] = yy; });
        }
        const mistTop = { a: "Other", y0: d3.range(8).map(() => yc - rh / 2), y1: d3.range(8).map(i => bands[0].y0[i]) };
        const mistBot = { a: "Other", y0: d3.range(8).map(i => bands[bands.length - 1].y1[i]), y1: d3.range(8).map(() => yc + rh / 2) };
        const g = svg.append("g").attr("class", "river");
        const clipId = "river-clip-" + p;
        g.append("clipPath").attr("id", clipId).append("rect").attr("x", 0).attr("y", 0).attr("height", H).attr("width", 0);
        const body = g.append("g").attr("clip-path", `url(#${clipId})`);
        const area = d3.area().x((d, i) => x(i)).curve(d3.curveMonotoneX);
        const gp = 0.75;
        [mistTop, mistBot].forEach(m => body.append("path").attr("class", "river-band mist").datum(m)
          .attr("d", area.y0((d, i) => m.y0[i]).y1((d, i) => Math.max(m.y0[i], m.y1[i] - gp))(d3.range(8)))
          .attr("fill", PERSON[p]).attr("fill-opacity", 0.07));
        bands.forEach(b => {
          body.append("path").attr("class", "river-band").datum(b)
            .attr("d", area.y0((d, i) => Math.min(b.y0[i] + gp, (b.y0[i] + b.y1[i]) / 2)).y1((d, i) => Math.max(b.y1[i] - gp, (b.y0[i] + b.y1[i]) / 2))(d3.range(8)))
            .attr("fill", colorOf(b.a));
        });
        // direct labels: inside the band at its widest month, or at the right edge when too thin
        const outs = [];
        bands.forEach(b => {
          const i = d3.maxIndex(b.vals), th = b.y1[i] - b.y0[i];
          if (th >= 15 && !mob) {
            const anchor = i === 0 ? "start" : i === 7 ? "end" : "middle";
            body.append("text").attr("class", "river-label").attr("x", x(i) + (i === 0 ? 6 : i === 7 ? -6 : 0))
              .attr("y", (b.y0[i] + b.y1[i]) / 2 + 4).attr("text-anchor", anchor).text(b.a);
          } else outs.push({ a: b.a, y: (b.y0[7] + b.y1[7]) / 2, c: colorOf(b.a) });
        });
        outs.sort((a, b) => a.y - b.y);
        for (let i = 1; i < outs.length; i++) outs[i].y = Math.max(outs[i].y, outs[i - 1].y + 13);
        outs.forEach(o => {
          body.append("text").attr("class", "river-label out").attr("x", x(7) + 8).attr("y", o.y + 4).style("fill", o.c)
            .style("font-size", mob ? "10.5px" : null).text(o.a);
        });
        body.append("text").attr("class", "tick-label").attr("x", x(0) - 4).attr("y", yc - rh / 2 + 12).attr("text-anchor", mob ? "start" : "end")
          .attr("dx", mob ? 6 : 0).text("everyone else");
        svg.append("text").attr("class", "river-title").attr("x", mob ? L : x(0) - 14).attr("y", yc + 4)
          .attr("text-anchor", mob ? "start" : "end").attr("dy", mob ? -rh / 2 - 4 : 0).style("fill", PERSON[p])
          .text(mob ? p : p.toUpperCase());

        // hover: read off the month under the pointer
        g.selectAll(".river-band")
          .on("pointerenter pointermove pointerdown", (ev, b) => {
            const [mx] = d3.pointer(ev, svg.node());
            const i = Math.round(clamp(x.invert(mx), 0, 7));
            hover = b.a; paint();
            tooltip.show(`<h4>${esc(b.a === "Other" ? "Every other artist" : b.a)}</h4><dl>
              <dt>Month</dt><dd>${MONTHS_LONG[i]} 2026</dd>
              <dt>Share of ${p}'s month</dt><dd>${pct(er.series[b.a][i])}</dd></dl>`, ev.clientX, ev.clientY, b.a === "Other" ? "#7f8798" : colorOf(b.a));
          })
          .on("pointerleave", () => { hover = null; paint(); tooltip.hide(); });
        geo.rivers[p] = { g, clip: g.select("clipPath rect"), yc };
      });
      paint();
    }

    function paint() {
      if (!geo) return;
      const revealA = clamp(pos / 2), revealB = clamp((pos - 3) / 1.4);
      const width = rv => (rv > 0 ? geo.x(0) - 4 + (geo.x(7) - geo.x(0) + 220) * smooth(rv) : 0);
      geo.rivers.Ajsel.clip.attr("width", width(revealA));
      geo.rivers.Aerith.clip.attr("width", width(revealB));
      const hl = hover ? [hover] : HIGHLIGHT[step] || null;
      svg.selectAll(".river-band:not(.mist)").style("opacity", b => (!hl || hl.includes(b.a) ? 1 : 0.28));
    }

    return {
      resize: layout,
      step(s) { step = s; paint(); },
      progress(p) { if (!reduced) { pos = p; paint(); } },
      threadAnchors() {
        const box = el.getBoundingClientRect();
        return { top: box.top + box.height * (isMobile() ? 0.04 : 0.09), bottom: box.top + box.height * (isMobile() ? 0.62 : 0.94) };
      }
    };
  }

  /* =======================================================================
     06 Similarity through time
     ======================================================================= */
  function Similarity(el, data) {
    const svg = d3.select(el).append("svg").attr("role", "img").attr("aria-label", "Monthly cosine similarity, April to November 2026");
    const fig = el.closest(".sim-graphic");
    const series = data.monthly;
    let geo = null, step = -1, frac = reduced ? 1 : 0, full = false;
    const gGrid = svg.append("g"), gArea = svg.append("path"), gLine = svg.append("path"), gDots = svg.append("g"),
      gAnno = svg.append("g"), gDiff = svg.append("g"), gHit = svg.append("g");

    function layout() {
      const W = el.clientWidth, H = el.clientHeight, mob = isMobile();
      svg.attr("viewBox", `0 0 ${W} ${H}`);
      const L = mob ? 44 : ctx.reserve("similarity") + 70, R = W - (mob ? 20 : 90);
      const top = mob ? H * 0.2 : H * 0.36, bottom = mob ? H * 0.58 : H - 90;
      const x = d3.scalePoint().domain(d3.range(8)).range([L, R]);
      const y = d3.scaleLinear().domain([0, full ? 1 : 0.07]).range([bottom, top]);
      geo = { W, H, x, y, top, bottom, L, R };
      render(false);
    }

    function drawnPoints() {
      const { x, y } = geo, n = frac * 7, k = Math.floor(n), pts = [];
      for (let i = 0; i <= Math.min(k, 7); i++) pts.push([x(i), y(series[i].similarity)]);
      if (k < 7 && n > k) {
        const t = n - k;
        pts.push([lerp(x(k), x(k + 1), t), lerp(y(series[k].similarity), y(series[k + 1].similarity), t)]);
      }
      return pts;
    }

    function render(animate) {
      if (!geo) return;
      const { x, y, top, bottom, L, R } = geo;
      const T = animate ? ctx.dur(1100) : 0;
      y.domain([0, full ? 1 : 0.07]);
      const ticks = full ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.02, 0.04, 0.06];
      gGrid.selectAll("*").remove();
      ticks.forEach(v => {
        gGrid.append("line").attr("class", "grid-line").attr("x1", L - 10).attr("x2", R + 10).attr("y1", y(v)).attr("y2", y(v)).attr("stroke-dasharray", v ? "1 6" : null);
        gGrid.append("text").attr("class", "tick-label").attr("x", L - 16).attr("y", y(v) + 3).attr("text-anchor", "end")
          .text(v === 1 ? "1.0 identical" : full ? v.toFixed(2) : v.toFixed(2));
      });
      MONTHS.forEach((m, i) => gGrid.append("text").attr("class", "tick-label").attr("x", x(i)).attr("y", bottom + 24).attr("text-anchor", "middle").text(m.toUpperCase()));
      gGrid.append("text").attr("class", "axis-label").attr("x", L - 16).attr("y", top - 28).text("monthly cosine similarity");

      const pts = drawnPoints();
      const line = d3.line();
      const areaPts = pts.length ? [[pts[0][0], bottom], ...pts, [pts[pts.length - 1][0], bottom]] : [];
      const sel = s => (T ? s.transition().duration(T).ease(d3.easeCubicInOut) : s);
      sel(gLine).attr("d", pts.length > 1 ? line(pts) : null).attr("fill", "none").attr("stroke", C.vi).attr("stroke-width", 2.2);
      sel(gArea).attr("d", areaPts.length > 3 ? line(areaPts) + "Z" : null).attr("fill", C.vi).attr("fill-opacity", 0.08);
      const shown = series.map((d, i) => ({ ...d, i })).filter(d => d.i <= frac * 7 + 1e-6);
      sel(gDots.selectAll("circle").data(shown, d => d.i).join("circle").attr("r", 4.5).attr("fill", C.ink).attr("stroke", C.vi).attr("stroke-width", 2))
        .attr("cx", d => x(d.i)).attr("cy", d => y(d.similarity));

      gAnno.selectAll("*").remove();
      if (step >= 2 && step <= 3 && frac >= 1) {
        const hi = d3.maxIndex(series, d => d.similarity), lo = d3.minIndex(series, d => d.similarity);
        [[hi, C.sh, "most similar"], [lo, C.aj, "least similar"]].forEach(([i, c, lab]) => {
          const yy = y(series[i].similarity);
          const g = gAnno.append("g").style("opacity", 0);
          g.append("circle").attr("cx", x(i)).attr("cy", yy).attr("r", 11).attr("fill", "none").attr("stroke", c);
          g.append("line").attr("x1", x(i)).attr("x2", x(i)).attr("y1", yy - 14).attr("y2", yy - (full ? 40 : 52)).attr("stroke", c);
          g.append("text").attr("class", "halo").attr("x", x(i)).attr("y", yy - (full ? 48 : 60)).attr("text-anchor", "middle").style("fill", c).style("font-size", "11px").style("letter-spacing", ".12em")
            .text(`${lab.toUpperCase()} · ${MONTHS[i].toUpperCase()} ${series[i].similarity.toFixed(3)}`);
          g.transition().delay(T).duration(ctx.dur(500)).style("opacity", 1);
        });
      }
      gDiff.selectAll("*").remove();
      if (step >= 4 && !full) {
        series.forEach((d, i) => {
          if (!i) return;
          const up = d.change > 0, xm = (x(i - 1) + x(i)) / 2, ym = (y(series[i - 1].similarity) + y(d.similarity)) / 2;
          gDiff.append("text").attr("class", "halo").attr("x", xm).attr("y", ym + (up ? -14 : 22)).attr("text-anchor", "middle")
            .style("fill", up ? C.sh : C.aj).style("font-size", "10.5px")
            .text(`${up ? "▲ +" : "▼ −"}${Math.abs(d.change).toFixed(3)}`);
        });
      }
      gHit.selectAll("rect").data(series).join("rect")
        .attr("x", (d, i) => x(i) - (x.step() / 2)).attr("width", x.step()).attr("y", top - 40).attr("height", bottom - top + 60)
        .attr("fill", "transparent")
        .on("pointerenter pointermove pointerdown", (ev, d) => {
          const i = series.indexOf(d);
          if (i > frac * 7 + 1e-6) return;
          tooltip.show(`<h4>${MONTHS_LONG[i]} 2026</h4><dl><dt>Cosine similarity</dt><dd>${d.similarity.toFixed(4)}</dd>
            <dt>Change from previous</dt><dd>${d.change === null ? "—" : (d.change > 0 ? "+" : "−") + Math.abs(d.change).toFixed(4)}</dd></dl>`,
            ev.clientX, ev.clientY, C.vi);
        })
        .on("pointerleave", tooltip.hide);
      fig.classList.toggle("show-verdict", step >= 4);
    }

    return {
      resize: layout,
      step(s) {
        const prevFull = full;
        step = s;
        full = s === 3;
        if (s >= 2) frac = 1;
        render(prevFull !== full);
      },
      progress(pos) {
        if (reduced) return;
        const nf = clamp(pos - 1);
        const f = step >= 2 ? 1 : step <= 0 ? 0 : nf;
        if (Math.abs(f - frac) > 0.001) { frac = f; render(false); }
      },
      threadPoints() {
        if (!geo) return null;
        const box = svg.node().getBoundingClientRect();
        const pts = drawnPoints().map(([px, py]) => [box.left + px, box.top + py]);
        return pts.length ? pts : [[box.left + geo.L, box.top + geo.bottom]];
      }
    };
  }

  /* =======================================================================
     07 PCA
     ======================================================================= */
  function PCAViz(el, data) {
    const svg = d3.select(el).append("svg").attr("role", "img").attr("aria-label", "PCA map of sixteen person-months");
    const P = data.pca.points;
    let geo = null, step = -1, raf = null;
    const gHalves = svg.append("g"), gAxes = svg.append("g"), gTraj = svg.append("g"), gPts = svg.append("g"), gLab = svg.append("g");

    const FEATURE_LABEL = {
      late_night_share: "Late-night share", morning_share: "Morning share", afternoon_share: "Afternoon share",
      evening_share: "Evening share", weekend_share: "Weekend share", top10_artist_share: "Top-10 artist share",
      top10_track_share: "Top-10 track share", artist_entropy: "Artist entropy",
      unique_artists_per_100: "Artists / 100 plays", avg_play_minutes: "Avg play length"
    };

    // PC1 loadings bar list, shown inside the last step's text
    (function buildLoadings() {
      const box = document.getElementById("pca-loadings");
      const rows = data.pca.loadings.slice().sort((a, b) => Math.abs(b.PC1) - Math.abs(a.PC1));
      const max = 0.45;
      box.innerHTML = `<h4>PC1 loadings · what the axis is made of</h4>` + rows.map(r => {
        const w = (Math.abs(r.PC1) / max) * 50;
        const left = r.PC1 >= 0 ? 50 : 50 - w;
        return `<div class="row"><span>${FEATURE_LABEL[r.feature]}</span><span class="bar"><i style="left:${left}%;width:${w}%;background:${r.PC1 >= 0 ? C.aj : C.ae}"></i></span></div>`;
      }).join("") + `<p class="small" style="margin-top:.6rem">Coral bars point toward Ajsel's side, blue toward Aerith's.</p>`;
      box.removeAttribute("aria-hidden");
      const lastStep = document.querySelector('[data-viz="pca"] .step-last .step-inner');
      lastStep.appendChild(box);
    })();

    function layout() {
      const W = el.clientWidth, H = el.clientHeight, mob = isMobile();
      svg.attr("viewBox", `0 0 ${W} ${H}`);
      const L = mob ? 20 : 60, R = W - (mob ? 20 : ctx.reserveRight("pca") + 30);
      const T = mob ? H * 0.08 : H * 0.1, B = mob ? H * 0.6 : H * 0.9;
      const xd = [-4.3, 3.9], yd = [-3.1, 3.4];
      const k = Math.min((R - L) / (xd[1] - xd[0]), (B - T) / (yd[1] - yd[0]));
      const cx = (L + R) / 2 - ((xd[0] + xd[1]) / 2) * k, cy = (T + B) / 2 + ((yd[0] + yd[1]) / 2) * k;
      const x = v => cx + v * k, y = v => cy - v * k;
      geo = { W, H, x, y, k, xd, yd, L, R, T, B };
      draw(false);
    }

    function draw(animate) {
      if (!geo) return;
      const { x, y, xd, yd } = geo;
      const T = animate ? ctx.dur(900) : 0;
      const fade = (s, on) => (T ? s.transition().duration(T) : s).style("opacity", on ? 1 : 0);

      gHalves.selectAll("*").remove();
      gHalves.append("rect").attr("x", x(xd[0])).attr("y", y(yd[1])).attr("width", x(0) - x(xd[0])).attr("height", y(yd[0]) - y(yd[1])).attr("fill", C.ae).attr("fill-opacity", 0.05);
      gHalves.append("rect").attr("x", x(0)).attr("y", y(yd[1])).attr("width", x(xd[1]) - x(0)).attr("height", y(yd[0]) - y(yd[1])).attr("fill", C.aj).attr("fill-opacity", 0.05);
      gHalves.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", y(yd[1])).attr("y2", y(yd[0])).attr("stroke", C.vi).attr("stroke-dasharray", "3 5");
      gHalves.append("text").attr("x", x(0) - 12).attr("y", y(yd[1]) + 16).attr("text-anchor", "end").style("fill", C.ae).style("font-size", "11px").text("← all 8 Aerith months");
      gHalves.append("text").attr("x", x(0) + 12).attr("y", y(yd[1]) + 16).style("fill", C.aj).style("font-size", "11px").text("all 8 Ajsel months →");
      fade(gHalves, step >= 2);

      gAxes.selectAll("*").remove();
      const ax1 = gAxes.append("g").attr("class", "pc1");
      ax1.append("line").attr("x1", x(xd[0])).attr("x2", x(xd[1])).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "rgba(247,241,232,0.45)");
      [-4, -2, 2].forEach(v => ax1.append("text").attr("class", "tick-label").attr("x", x(v)).attr("y", y(0) + 16).attr("text-anchor", "middle").text(v));
      ax1.append("text").attr("class", "halo").attr("x", x(xd[1])).attr("y", y(0) - 10).attr("text-anchor", "end").style("fill", C.vi).style("font-size", "12px").style("letter-spacing", ".12em")
        .text(`PC1 · ${pct(data.pca.explained[0], 0)} OF VARIATION`);
      const ax2 = gAxes.append("g").attr("class", "pc2");
      ax2.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", y(yd[0])).attr("y2", y(yd[1])).attr("stroke", "rgba(247,241,232,0.45)");
      [-2, 2].forEach(v => ax2.append("text").attr("class", "tick-label").attr("x", x(0) + 8).attr("y", y(v) + 3).text(v));
      ax2.append("text").attr("class", "halo").attr("x", x(0) + 10).attr("y", y(yd[0]) - 8).style("fill", C.vi).style("font-size", "12px").style("letter-spacing", ".12em")
        .text(`PC2 · ${pct(data.pca.explained[1], 0)}`);
      fade(ax1, step >= 2); fade(ax2, step >= 3);

      gTraj.selectAll("*").remove();
      ["Aerith", "Ajsel"].forEach(p => {
        const ps = P.filter(d => d.listener === p);
        gTraj.append("path").attr("d", d3.line().curve(d3.curveCatmullRom)(ps.map(d => [x(d.PC1), y(d.PC2)])))
          .attr("fill", "none").attr("stroke", PERSON[p]).attr("stroke-opacity", 0.3).attr("stroke-dasharray", "2 4");
      });
      fade(gTraj, step >= 1);

      const pts = gPts.selectAll("g").data(P).join(enter => {
        const g = enter.append("g").style("cursor", "pointer");
        g.append("circle").attr("class", "glow").attr("r", 16);
        g.append("circle").attr("class", "core").attr("r", 6.5);
        return g;
      });
      pts.select(".glow").attr("fill", d => (step >= 1 ? PERSON[d.listener] : C.cream)).attr("fill-opacity", 0.12);
      pts.select(".core").attr("fill", d => (step >= 1 ? PERSON[d.listener] : C.cream)).attr("stroke", C.ink).attr("stroke-width", 1.5);
      if (!animate || !T) pts.attr("transform", d => `translate(${x(d.PC1)},${y(d.PC2)})`);
      else pts.transition().duration(T).attr("transform", d => `translate(${x(d.PC1)},${y(d.PC2)})`);
      pts.on("pointerenter pointermove pointerdown", (ev, d) => {
        if (step < 1) return;
        const i = P.indexOf(d);
        tooltip.show(`<h4>${d.listener} · ${MONTHS_LONG[data.months.indexOf(d.month)]}</h4><dl>
          <dt>PC1 / PC2</dt><dd>${d.PC1.toFixed(2)} / ${d.PC2.toFixed(2)}</dd>
          <dt>Morning</dt><dd>${pct(d.morning_share, 0)}</dd><dt>Afternoon</dt><dd>${pct(d.afternoon_share, 0)}</dd>
          <dt>Evening</dt><dd>${pct(d.evening_share, 0)}</dd><dt>Late night</dt><dd>${pct(d.late_night_share, 0)}</dd>
          <dt>Weekend</dt><dd>${pct(d.weekend_share, 0)}</dd><dt>Top-10 artists</dt><dd>${pct(d.top10_artist_share, 0)}</dd>
          <dt>Entropy</dt><dd>${d.artist_entropy.toFixed(2)}</dd><dt>Avg play</dt><dd>${d.avg_play_minutes.toFixed(2)} min</dd></dl>`,
          ev.clientX, ev.clientY, PERSON[d.listener]);
      }).on("pointerleave", tooltip.hide);

      gLab.selectAll("text").data(P).join("text").attr("class", "pca-point-label halo")
        .attr("x", d => x(d.PC1) + 10).attr("y", d => y(d.PC2) - 9)
        .style("fill", d => PERSON[d.listener]).text(d => MONTHS[data.months.indexOf(d.month)]);
      fade(gLab, step >= 1);
      floatLoop();
    }

    // In the opening "constellation" step the points drift very slightly, then settle on their true positions.
    function floatLoop() {
      if (reduced || raf || step > 0) return;
      const t0 = performance.now();
      const tick = now => {
        if (step > 0 || !geo) {
          raf = null;
          gPts.selectAll("g").transition().duration(600).attr("transform", d => `translate(${geo.x(d.PC1)},${geo.y(d.PC2)})`);
          return;
        }
        const t = (now - t0) / 1000;
        gPts.selectAll("g").attr("transform", (d, i) =>
          `translate(${geo.x(d.PC1) + Math.sin(t * 0.5 + i) * 4},${geo.y(d.PC2) + Math.cos(t * 0.4 + i * 1.7) * 4})`);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    return {
      resize: layout,
      step(s) { const prev = step; step = s; draw(prev !== -1); },
      threadPoints() {
        if (!geo) return null;
        const box = svg.node().getBoundingClientRect();
        const order = [...P.filter(d => d.listener === "Aerith"), ...P.filter(d => d.listener === "Ajsel")];
        return order.map(d => [box.left + geo.x(d.PC1), box.top + geo.y(d.PC2)]);
      },
      stepValue: () => step
    };
  }

  /* =======================================================================
     Scrollytelling controller
     ======================================================================= */
  const scrollies = [...document.querySelectorAll(".scrolly")].map(sc => ({
    el: sc, key: sc.dataset.viz, steps: [...sc.querySelectorAll(".step")], active: -1, pos: 0, viz: null
  }));
  const vizByKey = {};

  function updateScrollies() {
    const vh = window.innerHeight, line = vh * 0.58;
    scrollies.forEach(s => {
      let active = 0, lp = 0;
      s.steps.forEach((st, i) => {
        const r = st.getBoundingClientRect();
        if (r.top <= line) { active = i; lp = clamp((line - r.top) / Math.max(1, Math.min(r.height, vh))); }
      });
      const firstTop = s.steps[0].getBoundingClientRect().top;
      if (firstTop > line) { active = 0; lp = 0; }
      s.pos = active + lp;
      if (active !== s.active) {
        s.active = active;
        s.steps.forEach((st, i) => st.classList.toggle("is-active", i === active));
        if (s.viz && s.viz.step) s.viz.step(active);
      }
      if (s.viz && s.viz.progress) s.viz.progress(s.pos);
    });
  }

  /* =======================================================================
     The melodic thread
     ======================================================================= */
  const threadSvg = document.getElementById("thread");
  const threadLine = document.getElementById("thread-line");
  const threadHalo = document.getElementById("thread-halo");
  const threadGrad = document.getElementById("thread-gradient");
  const N = 220;
  const threadSections = [...document.querySelectorAll("[data-thread]")];

  /* Catmull-Rom through control points, then resample to N points evenly by arc length. */
  function spline(ctrl, samples = 14) {
    if (ctrl.length < 2) return ctrl.slice();
    const out = [];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const p0 = ctrl[i - 1] || ctrl[i], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[i + 2] || p2;
      for (let s = 0; s < samples; s++) {
        const t = s / samples, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    out.push(ctrl[ctrl.length - 1]);
    return out;
  }
  function resample(poly, n = N) {
    const d = [0];
    for (let i = 1; i < poly.length; i++) d.push(d[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
    const L = d[d.length - 1] || 1, out = [];
    let j = 0;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * L;
      while (j < d.length - 2 && d[j + 1] < t) j++;
      const seg = d[j + 1] - d[j] || 1, u = (t - d[j]) / seg;
      out.push([lerp(poly[j][0], poly[j + 1][0], u), lerp(poly[j][1], poly[j + 1][1], u)]);
    }
    return out;
  }
  const flat = (W, y) => resample([[-60, y], [W + 60, y]]);

  const SHAPES = {
    hero({ W, H, time, t }) {
      const y0 = H * (isMobile() ? 0.3 : 0.4), amp = H * 0.045 * (1 - t * 0.5);
      return { pts: d3.range(N).map(i => {
        const u = i / (N - 1), x = -60 + u * (W + 120);
        const env = Math.pow(Math.sin(Math.PI * u), 1.4);
        return [x, y0 + env * amp * (Math.sin(u * 13 + time * 0.55) * 0.75 + Math.sin(u * 29 - time * 0.8) * 0.25)];
      }), op: 0.9, w: 1.4 };
    },
    scale({ W, H, time }) {
      const y0 = H * 0.78;
      return { pts: d3.range(N).map(i => { const u = i / (N - 1); return [-60 + u * (W + 120), y0 + Math.sin(u * 9 + time * 0.4) * 5 * Math.sin(Math.PI * u)]; }), op: 0.55, w: 1.1 };
    },
    wrapped({ W, H }) {
      const ts = [...document.querySelectorAll(".territory")].map(t => t.getBoundingClientRect());
      if (ts.length < 2 || isMobile()) return { pts: flat(W, H * 0.5), op: 0, w: 1 };
      const [a, b] = ts.map(r => ({ cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2 + 16 }));
      const ctrl = [[-60, a.cy]];
      for (let k = 0; k <= 12; k++) { const th = Math.PI - (k / 12) * Math.PI; ctrl.push([a.cx + a.r * Math.cos(th), a.cy - a.r * Math.sin(th)]); }
      for (let k = 0; k <= 12; k++) { const th = Math.PI + (k / 12) * Math.PI; ctrl.push([b.cx + b.r * Math.cos(th), b.cy - b.r * Math.sin(th)]); }
      ctrl.push([W + 60, b.cy]);
      return { pts: resample(spline(ctrl)), op: 0.6, w: 1.2 };
    },
    atlas({ W, H }) {
      const p = vizByKey.atlas && vizByKey.atlas.threadPoints();
      if (!p || !p.length) return { pts: flat(W, H * 0.6), op: 0.3, w: 1 };
      return { pts: resample(spline([[-60, p[0][1] + 40], ...p, [W + 60, p[p.length - 1][1] - 40]])), op: isMobile() ? 0 : 0.32, w: 1.1, frag: 0.25 };
    },
    clocks({ W, H }) {
      const a = vizByKey.clocks && vizByKey.clocks.threadAnchors();
      if (!a || isMobile()) return { pts: flat(W, H * 0.9), op: isMobile() ? 0 : 0.3, w: 1 };
      const [c1, c2] = a.centers, R = a.R, ctrl = [[-60, c1[1] + R]];
      [c1, c2].forEach((c, ci) => {
        for (let k = 0; k <= 24; k++) { const ph = Math.PI / 2 + (k / 24) * Math.PI * 2; ctrl.push([c[0] + R * Math.cos(ph), c[1] + R * Math.sin(ph)]); }
        if (!ci) ctrl.push([(c1[0] + c2[0]) / 2, c1[1] + R]);
      });
      ctrl.push([W + 60, c2[1] + R]);
      return { pts: resample(spline(ctrl, 6)), op: 0.4, w: 1.1 };
    },
    behavior({ W, H }) {
      const p = vizByKey.landscape && vizByKey.landscape.threadAnchors();
      if (!p) return { pts: flat(W, H * 0.5), op: 0.25, w: 1 };
      const [ae, aj] = p;
      if (Math.min(ae[1], aj[1]) < -40 || Math.max(ae[1], aj[1]) > H + 40) return { pts: flat(W, H * 0.92), op: 0.2, w: 1 };
      return { pts: resample(spline([[-60, ae[1] - 30], ae, aj, [W + 60, aj[1] + 30]])), op: 0.5, w: 1.2 };
    },
    eras({ W, H }) {
      const a = vizByKey.eras && vizByKey.eras.threadAnchors();
      const top = a ? a.top : H * 0.2, bottom = a ? a.bottom : H * 0.9;
      const per = Math.floor(N / 5), pts = [];
      for (let l = 0; l < 5; l++) {
        const y = top + ((bottom - top) * l) / 4;
        for (let i = 0; i < per; i++) { const u = i / (per - 1); pts.push([l % 2 ? W + 80 - u * (W + 160) : -80 + u * (W + 160), y]); }
      }
      while (pts.length < N) pts.push(pts[pts.length - 1]);
      return { pts, op: 0.16, w: 0.8 };
    },
    similarity({ W, H }) {
      const p = vizByKey.similarity && vizByKey.similarity.threadPoints();
      if (!p) return { pts: flat(W, H * 0.8), op: 0.6, w: 1.6 };
      return { pts: resample([[-60, p[0][1]], ...p]), op: 0.95, w: 2 };
    },
    pca({ W, H, pos }) {
      const p = vizByKey.pca && vizByKey.pca.threadPoints();
      if (!p) return { pts: flat(W, H * 0.5), op: 0.5, w: 1.2 };
      const frag = clamp(pos - 0.3);
      return { pts: resample(spline([[-60, p[0][1]], ...p, [W + 60, p[p.length - 1][1]]], 10)), op: lerp(0.7, 0.45, frag), w: lerp(1.3, 2.2, frag), frag };
    },
    statement({ W, H, time }) {
      const y0 = H * 0.84;
      return { pts: d3.range(N).map(i => { const u = i / (N - 1); return [-60 + u * (W + 120), y0 + Math.sin(u * 7 + time * 0.35) * 8 * Math.sin(Math.PI * u)]; }), op: 0.75, w: 1.3 };
    },
    limits({ W, H }) { return { pts: flat(W, H * 0.94), op: 0.14, w: 0.7 }; },
    ending({ W, H, t }) {
      // the points have reconnected: one last small musical curl, then the line fades
      const y0 = H * 0.76, R = Math.min(W, H) * 0.07;
      const pts = d3.range(N).map(i => {
        const u = i / (N - 1);
        const a = 0.47, b = 0.57;
        if (u < a || u > b) return [-60 + u * (W + 120), y0];
        const v = (u - a) / (b - a);
        return [-60 + u * (W + 120) - R * Math.sin(2 * Math.PI * v), y0 - R * (1 - Math.cos(2 * Math.PI * v))];
      });
      return { pts, op: 0.8 * (1 - smooth(clamp((t - 0.45) / 0.4))), w: 1.3 };
    },
    methods({ W, H }) { return { pts: flat(W, H * 0.94), op: 0, w: 0.6 }; }
  };

  function sectionPos(key) {
    const s = scrollies.find(sc => sc.key === key);
    return s ? s.pos : 0;
  }

  function threadFrame(time) {
    const W = window.innerWidth, H = window.innerHeight, mid = H * 0.5;
    let idx = 0;
    const rects = threadSections.map(s => s.getBoundingClientRect());
    rects.forEach((r, i) => { if (r.top <= mid) idx = i; });
    const r = rects[idx];
    const t = clamp((mid - r.top) / r.height);
    const shapeFor = i => {
      const name = threadSections[i].dataset.thread;
      const ri = rects[i];
      const posKey = { atlas: "atlas", clocks: "clocks", eras: "eras", similarity: "similarity", pca: "pca" }[name];
      return SHAPES[name]({ W, H, time, t: clamp((mid - ri.top) / ri.height), pos: posKey ? sectionPos(posKey) : 0 });
    };
    let A = shapeFor(idx), B = null, w = 0;
    const zone = Math.min(H * 0.45, r.height * 0.3);
    const toBottom = r.bottom - mid, fromTop = mid - r.top;
    if (toBottom < zone && idx < threadSections.length - 1) { B = shapeFor(idx + 1); w = 0.5 * (1 - toBottom / zone); }
    else if (fromTop < zone && idx > 0) { B = shapeFor(idx - 1); w = 0.5 * (1 - fromTop / zone); }
    w = smooth(clamp(w * 2) ) * 0.5;
    const mix = (a, b) => (B ? lerp(a, b, w) : a);
    const pts = A.pts.map((p, i) => (B ? [lerp(p[0], B.pts[i][0], w), lerp(p[1], B.pts[i][1], w)] : p));
    let op = mix(A.op, B ? B.op : 0), width = mix(A.w, B ? B.w : 0), frag = mix(A.frag || 0, B ? B.frag || 0 : 0);
    if (isMobile()) op *= 0.6;
    let d = "M" + pts[0][0].toFixed(1) + "," + pts[0][1].toFixed(1);
    for (let i = 1; i < pts.length; i++) d += "L" + pts[i][0].toFixed(1) + "," + pts[i][1].toFixed(1);
    threadLine.setAttribute("d", d);
    threadHalo.setAttribute("d", d);
    threadLine.style.opacity = op.toFixed(3);
    threadHalo.style.opacity = (op * 0.09).toFixed(3);
    threadLine.style.strokeWidth = width.toFixed(2);
    threadHalo.style.strokeWidth = (width * 6).toFixed(2);
    const dash = frag > 0.01 ? `${(lerp(24, 0.01, frag)).toFixed(2)} ${(frag * 13).toFixed(2)}` : "none";
    threadLine.style.strokeDasharray = dash;
    threadHalo.style.strokeDasharray = dash;
    threadGrad.setAttribute("x2", W);
    threadGrad.setAttribute("x1", (Math.sin(time * 0.05) * W * 0.08).toFixed(1));
  }

  /* =======================================================================
     Rail + main loop
     ======================================================================= */
  const railLinks = [...document.querySelectorAll(".rail a")];
  const rail = document.querySelector(".rail");
  function updateRail() {
    const mid = window.innerHeight * 0.5;
    let current = null;
    railLinks.forEach(a => {
      const sec = document.getElementById(a.dataset.rail);
      if (sec && sec.getBoundingClientRect().top <= mid) current = a;
    });
    railLinks.forEach(a => a.classList.toggle("is-active", a === current));
    rail.classList.toggle("is-visible", window.scrollY > window.innerHeight * 0.9);
  }

  let ready = false;
  function frame(now) {
    const time = now / 1000;
    updateHero();
    if (window.scrollY < hero.offsetHeight) drawOrbs(time);
    if (ready) updateScrollies();
    updateRail();
    if (!reduced) threadFrame(time);
    requestAnimationFrame(frame);
  }

  /* =======================================================================
     Load data and build
     ======================================================================= */
  seedOrbDots();
  requestAnimationFrame(frame);

  fetch("spotify_listening_processed.csv")
    .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
    .then(text => {
      const data = WrappedAnalysis.analyze(WrappedAnalysis.parseCSV(text));
      window.__wrappedData = data;
      orbs.Ajsel.plays = data.wrapped.Ajsel.plays; orbs.Aerith.plays = data.wrapped.Aerith.plays; seedOrbDots();
      verify(data);
      bindValues(data);

      vizByKey.atlas = ArtistAtlas(document.getElementById("atlas-viz"), data, ctx);
      vizByKey.clocks = ListeningClocks(document.getElementById("clocks-viz"), data);
      vizByKey.landscape = Landscape(document.getElementById("landscape-viz"), data);
      vizByKey.barcode = Barcode(document.getElementById("barcode-viz"), data);
      vizByKey.eras = Eras(document.getElementById("eras-viz"), data);
      vizByKey.similarity = Similarity(document.getElementById("sim-viz"), data);
      vizByKey.pca = PCAViz(document.getElementById("pca-viz"), data);
      ["clocks", "landscape", "barcode", "eras", "similarity", "pca"].forEach(k => vizByKey[k].resize());
      scrollies.forEach(s => { s.viz = vizByKey[s.key]; });
      ready = true;
      updateScrollies();

      let rt = null, lastW = window.innerWidth;
      window.addEventListener("resize", () => {
        clearTimeout(rt);
        rt = setTimeout(() => {
          // ignore height-only changes from mobile browser chrome showing/hiding
          if (isMobile() && window.innerWidth === lastW) return;
          lastW = window.innerWidth;
          Object.values(vizByKey).forEach(v => v.resize && v.resize());
        }, 160);
      });
    })
    .catch(err => {
      console.error("Could not load spotify_listening_processed.csv", err);
      document.getElementById("load-error").hidden = false;
    });

  function bindValues(data) {
    const night = p => d3.sum(data.hourly[p].slice(0, 6));
    const values = {
      "night.Ajsel": pct(night("Ajsel"), 0),
      "night.Aerith": pct(night("Aerith"), 0),
      "peak.Ajsel": pct(d3.max(data.hourly.Ajsel)),
      "peak.Aerith": pct(d3.max(data.hourly.Aerith))
    };
    document.querySelectorAll("[data-bind]").forEach(el => {
      if (values[el.dataset.bind]) el.textContent = values[el.dataset.bind];
    });
  }

  /* Cross-check the computed values against the notebook's printed outputs. */
  function verify(d) {
    const checks = [
      ["rows", d.rowCount, 18314],
      ["cosine", +d.cosine.toFixed(3), 0.039],
      ["shared artists", d.sharedArtistCount, 106],
      ["shared top-20", d.sharedTop20.length, 2],
      ["Ajsel entropy", +d.concentration.Ajsel.entropy.toFixed(3), 0.721],
      ["Aerith entropy", +d.concentration.Aerith.entropy.toFixed(3), 0.679],
      ["Ajsel top10", +d.concentration.Ajsel.top10.toFixed(3), 0.364],
      ["Aerith top10", +d.concentration.Aerith.top10.toFixed(3), 0.537],
      ["July similarity", +d.monthly[3].similarity.toFixed(4), 0.0613],
      ["October similarity", +d.monthly[6].similarity.toFixed(4), 0.0038],
      ["PC1 explained", +d.pca.explained[0].toFixed(3), 0.466],
      ["PC2 explained", +d.pca.explained[1].toFixed(3), 0.229]
    ];
    const bad = checks.filter(([, a, b]) => a !== b);
    if (bad.length) console.warn("Values differ from the notebook:", bad);
    else console.info("All checked values match the notebook outputs.");
  }
})();
