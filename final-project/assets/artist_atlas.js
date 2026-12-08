/*
 * artist_atlas.js
 * The Artist Atlas (notebook cell 15), drawn as a navigable map with D3.
 *   x  = affinity = (Ajsel share − Aerith share) / (Ajsel share + Aerith share)
 *        −1 = only Aerith, 0 = equal shares, +1 = only Ajsel
 *   y  = weighted month centre of the artist's listening (April bottom, November top)
 *   r  = combined share ((Ajsel share + Aerith share) / 2), area-scaled
 * Territory boundaries at ±0.35 are the notebook's definitions.
 */
(function () {
  "use strict";

  const COLORS = { Aerith: "#61a5ff", Shared: "#62d6b5", Ajsel: "#ff6b5f" };
  const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  const MONTHS_LONG = ["April", "May", "June", "July", "August", "September", "October", "November"];
  const ROUTE = ["greek", "bruno mars", "lizzy mcalpine", "ariana grande", "drake"];
  const pct = v => (v * 100).toFixed(v >= 0.1 ? 1 : 2) + "%";

  function ArtistAtlas(el, data, ctx) {
    const nodes = data.atlas.map((d, i) => Object.assign({ rank: i }, d));
    const byKey = new Map(nodes.map(n => [n.key, n]));
    let W = 0, H = 0, M = null, step = -1, filter = "all", focusIdx = -1, delaunay = null, version = 0;

    const svg = d3.select(el).append("svg")
      .attr("class", "atlas-svg")
      .attr("tabindex", 0)
      .attr("aria-label", "Artist Atlas. Use arrow keys to move between artists.");

    const defs = svg.append("defs");
    ["Aerith", "Shared", "Ajsel"].forEach(t => {
      const g = defs.append("radialGradient").attr("id", "bub-" + t).attr("cx", "36%").attr("cy", "30%").attr("r", "75%");
      g.append("stop").attr("offset", "0").attr("stop-color", "#fff").attr("stop-opacity", 0.55);
      g.append("stop").attr("offset", "0.35").attr("stop-color", COLORS[t]).attr("stop-opacity", 0.75);
      g.append("stop").attr("offset", "1").attr("stop-color", COLORS[t]).attr("stop-opacity", 0.38);
    });
    const bandGrad = (id, c, dir) => {
      const g = defs.append("linearGradient").attr("id", id).attr("x1", dir > 0 ? 1 : 0).attr("x2", dir > 0 ? 0 : 1);
      g.append("stop").attr("offset", 0).attr("stop-color", c).attr("stop-opacity", 0.16);
      g.append("stop").attr("offset", 1).attr("stop-color", c).attr("stop-opacity", 0.02);
    };
    bandGrad("band-Aerith", COLORS.Aerith, -1);
    bandGrad("band-Ajsel", COLORS.Ajsel, 1);
    {
      const g = defs.append("linearGradient").attr("id", "band-Shared");
      g.append("stop").attr("offset", 0).attr("stop-color", COLORS.Shared).attr("stop-opacity", 0.03);
      g.append("stop").attr("offset", 0.5).attr("stop-color", COLORS.Shared).attr("stop-opacity", 0.11);
      g.append("stop").attr("offset", 1).attr("stop-color", COLORS.Shared).attr("stop-opacity", 0.03);
    }
    const clips = {};
    ["Aerith", "Shared", "Ajsel"].forEach(t => {
      clips[t] = defs.append("clipPath").attr("id", "clip-" + t).append("rect");
    });

    const gBands = svg.append("g");
    const gContours = svg.append("g").attr("aria-hidden", "true");
    const gGrid = svg.append("g").attr("aria-hidden", "true");
    const gGauge = svg.append("g").attr("aria-hidden", "true").style("opacity", 0);
    const gLinks = svg.append("g").attr("aria-hidden", "true");
    const gBubbles = svg.append("g");
    const gLabels = svg.append("g").attr("aria-hidden", "true");
    const gCross = svg.append("g").attr("class", "crosshair").style("display", "none");

    const bands = ["Aerith", "Shared", "Ajsel"].map(t => ({ t }));
    const bandRect = gBands.selectAll("rect").data(bands).join("rect")
      .attr("fill", d => `url(#band-${d.t})`).style("opacity", 0);
    const bandLabel = gBands.selectAll("text").data(bands).join("text")
      .attr("class", "band-label").attr("text-anchor", "middle")
      .style("fill", d => COLORS[d.t]).style("opacity", 0)
      .text(d => d.t === "Shared" ? "Shared" : d.t + " territory");
    const bandEdges = gBands.selectAll("line").data([-0.35, 0.35]).join("line")
      .attr("stroke", "rgba(247,241,232,0.22)").attr("stroke-dasharray", "1 5").style("opacity", 0);

    const contourGroups = ["Aerith", "Shared", "Ajsel"].map(t =>
      gContours.append("g").attr("clip-path", `url(#clip-${t})`).attr("data-t", t).style("opacity", 0));

    const circles = gBubbles.selectAll("circle").data(nodes, d => d.key).join("circle")
      .attr("class", "bubble")
      .attr("fill", d => `url(#bub-${d.territory})`)
      .attr("stroke", d => COLORS[d.territory])
      .attr("stroke-width", 1)
      .attr("r", 0);

    const crossV = gCross.append("line"), crossH = gCross.append("line");
    const crossText = gCross.append("text").attr("class", "halo");

    /* ---------- layout ---------- */
    function labelSet() {
      const n = ctx.isMobile() ? 5 : 15;
      return new Set(nodes.filter((d, i) => i < n || d.top20Both).map(d => d.key));
    }

    function layout(animate) {
      const rect = el.getBoundingClientRect();
      W = rect.width; H = rect.height;
      const mobile = ctx.isMobile();
      const reserve = step >= 8 || mobile ? 0 : ctx.reserve("atlas");
      M = {
        top: mobile ? 64 : 92,
        bottom: mobile ? 76 : 84,
        left: reserve + (mobile ? 34 : 70),
        right: mobile ? 16 : 70
      };
      const x = d3.scaleLinear().domain([-1.1, 1.1]).range([M.left, W - M.right]);
      const y = d3.scaleLinear().domain([-0.35, 7.35]).range([H - M.bottom, M.top]);
      const maxR = Math.max(13, Math.min(46, Math.min(W - M.left - M.right, H) / 16));
      const r = d3.scaleSqrt().domain([0, d3.max(nodes, d => d.combined)]).range([1.6, maxR]);
      Object.assign(api, { x, y, r });

      nodes.forEach(n => {
        n.r = r(n.combined);
        n.tx = x(n.affinity); n.ty = y(n.timeCenter);
        n.x = n.tx; n.y = n.ty;
      });
      // Gentle collision relaxation so bubbles do not hide each other; strong pull keeps them near true positions.
      const sim = d3.forceSimulation(nodes)
        .force("x", d3.forceX(d => d.tx).strength(0.55))
        .force("y", d3.forceY(d => d.ty).strength(0.55))
        .force("collide", d3.forceCollide(d => d.r + 1.1).iterations(3))
        .stop();
      for (let i = 0; i < 240; i++) sim.tick();
      nodes.forEach(n => {
        n.x = Math.max(M.left - 18 + n.r, Math.min(W - M.right + 18 - n.r, n.x));
        n.y = Math.max(M.top + n.r * 0.4, Math.min(H - M.bottom - n.r * 0.4, n.y));
      });
      delaunay = d3.Delaunay.from(nodes, d => d.x, d => d.y);

      const t = animate ? svg.transition().duration(ctx.dur(950)).ease(d3.easeCubicInOut) : null;
      const tr = sel => (t ? sel.transition(t) : sel);

      const bx = { Aerith: [-1.1, -0.35], Shared: [-0.35, 0.35], Ajsel: [0.35, 1.1] };
      tr(bandRect).attr("x", d => x(bx[d.t][0])).attr("width", d => x(bx[d.t][1]) - x(bx[d.t][0]))
        .attr("y", M.top - 40).attr("height", H - M.top - M.bottom + 64);
      tr(bandLabel).attr("x", d => (x(bx[d.t][0]) + x(bx[d.t][1])) / 2).attr("y", M.top - 54)
        .style("font-size", mobile ? "9px" : null).style("letter-spacing", mobile ? "0.14em" : null);
      tr(bandEdges).attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", M.top - 40).attr("y2", H - M.bottom + 24);
      ["Aerith", "Shared", "Ajsel"].forEach(k => {
        clips[k].attr("x", x(bx[k][0])).attr("width", x(bx[k][1]) - x(bx[k][0])).attr("y", 0).attr("height", H);
      });

      drawContours();
      drawGrid(x, y);
      drawGauge(x);

      tr(circles).attr("cx", d => d.x).attr("cy", d => d.y);
      if (step >= 4) tr(circles).attr("r", d => d.r);
      drawLabels(t);
      drawLinks();
      version++;
    }

    function drawContours() {
      contourGroups.forEach(g => g.selectAll("*").remove());
      if (ctx.isMobile()) return;
      const density = d3.contourDensity()
        .x(d => d.x).y(d => d.y).weight(d => d.combined)
        .size([W, H]).bandwidth(Math.max(26, W / 44)).thresholds(11)(nodes);
      const path = d3.geoPath();
      contourGroups.forEach(g => {
        const c = COLORS[g.attr("data-t")];
        g.selectAll("path").data(density).join("path")
          .attr("d", path).attr("fill", "none").attr("stroke", c)
          .attr("stroke-width", (d, i) => (i % 3 === 0 ? 0.9 : 0.5))
          .attr("stroke-opacity", (d, i) => 0.12 + 0.025 * i);
      });
    }

    function drawGrid(x, y) {
      gGrid.selectAll("*").remove();
      const mobile = ctx.isMobile();
      MONTHS.forEach((m, i) => {
        gGrid.append("line").attr("class", "grid-line")
          .attr("x1", M.left - 14).attr("x2", W - M.right + 10).attr("y1", y(i)).attr("y2", y(i))
          .attr("stroke-dasharray", "1 6");
        gGrid.append("text").attr("class", "tick-label").attr("x", M.left - 22).attr("y", y(i) + 3)
          .attr("text-anchor", "end").text(mobile ? m[0] : m.toUpperCase());
      });
      [-1, -0.5, 0, 0.5, 1].forEach(v => {
        gGrid.append("line").attr("class", "grid-line").attr("x1", x(v)).attr("x2", x(v))
          .attr("y1", H - M.bottom + 14).attr("y2", H - M.bottom + 20).style("stroke", "rgba(247,241,232,0.35)");
        gGrid.append("text").attr("class", "tick-label").attr("x", x(v)).attr("y", H - M.bottom + 34)
          .attr("text-anchor", "middle").text(v === 0 ? "0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1));
      });
      gGrid.append("text").attr("class", "axis-label").attr("x", x(0)).attr("y", H - M.bottom + 58)
        .attr("text-anchor", "middle")
        .text(mobile ? "← more Aerith · more Ajsel →" : "← more characteristic of Aerith  ·  shared  ·  more characteristic of Ajsel →");
      if (!mobile) {
        gGrid.append("text").attr("class", "axis-label")
          .attr("transform", `translate(${M.left - 52},${(M.top + H - M.bottom) / 2}) rotate(-90)`)
          .attr("text-anchor", "middle").text("when most active  ·  later ↑");
        gGrid.append("text").attr("class", "tick-label").attr("x", M.left - 22).attr("y", H - M.bottom + 58)
          .attr("text-anchor", "end").text("N = 90");
      }
    }

    function drawGauge(x) {
      gGauge.selectAll("*").remove();
      const x0 = x(-0.6), x1 = x(0.6), yy = M.top + 4;
      const g = d3.scaleLinear().domain([0, 1]).range([x0, x1]);
      gGauge.append("rect").attr("x", x0 - 16).attr("y", yy - 22).attr("width", x1 - x0 + 32).attr("height", 64)
        .attr("fill", "rgba(16,19,31,0.86)");
      gGauge.append("line").attr("x1", x0).attr("x2", x1).attr("y1", yy).attr("y2", yy).attr("stroke", "rgba(247,241,232,0.4)");
      [0, 0.25, 0.5, 0.75, 1].forEach(v => gGauge.append("line").attr("x1", g(v)).attr("x2", g(v))
        .attr("y1", yy - 4).attr("y2", yy + 4).attr("stroke", "rgba(247,241,232,0.4)"));
      gGauge.append("text").attr("class", "tick-label").attr("x", x0).attr("y", yy + 22).text("0 · nothing in common");
      gGauge.append("text").attr("class", "tick-label").attr("x", x1).attr("y", yy + 22).attr("text-anchor", "end").text("1 · identical");
      gGauge.append("circle").attr("cx", g(data.cosine)).attr("cy", yy).attr("r", 5).attr("fill", "#b78cff");
      gGauge.append("text").attr("x", g(data.cosine) + 10).attr("y", yy - 8).style("fill", "#b78cff").style("font-size", "12px")
        .text("we are here: " + data.cosine.toFixed(3));
    }

    function drawLabels(t) {
      const set = labelSet();
      const show = step >= 4;
      const sel = gLabels.selectAll("text").data(nodes.filter(d => set.has(d.key)), d => d.key)
        .join("text")
        .attr("class", d => "bubble-label halo" + (d.rank < 5 ? " major" : ""))
        .attr("text-anchor", "middle")
        .text(d => d.artist);
      (t ? sel.transition(t) : sel)
        .attr("x", d => d.x).attr("y", d => d.y - d.r - 6)
        .style("opacity", d => (show && passes(d) ? (dimmed(d) ? 0.25 : 1) : 0));
    }

    function drawLinks() {
      gLinks.selectAll("*").remove();
      if (step !== 7) return;
      const a = byKey.get("ariana grande"), b = byKey.get("lizzy mcalpine");
      if (!a || !b) return;
      const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - 70;
      const p = gLinks.append("path").attr("d", `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`)
        .attr("fill", "none").attr("stroke", "#62d6b5").attr("stroke-width", 1.2).attr("stroke-dasharray", "3 4");
      gLinks.append("text").attr("x", mx).attr("y", my + 28).attr("text-anchor", "middle").attr("class", "halo")
        .style("fill", "#62d6b5").style("font-size", "11px").text("in both top-20 lists");
      [a, b].forEach(n => gLinks.append("circle").attr("class", "pulse-ring").attr("cx", n.x).attr("cy", n.y)
        .attr("r", n.r).style("--r0", n.r + "px"));
      if (!ctx.reduced) {
        const L = p.node().getTotalLength();
        p.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L)
          .transition().duration(1200).attr("stroke-dashoffset", 0)
          .on("end", () => p.attr("stroke-dasharray", "3 4"));
      }
    }

    /* ---------- state ---------- */
    function passes(d) { return filter === "all" || d.territory === filter; }
    function dimmed(d) {
      if (step === 5) return true;
      if (step === 6) return !d.shared;
      if (step === 7) return !d.top20Both;
      return false;
    }
    function bubbleOpacity(d) {
      if (step < 4) return 0;
      if (!passes(d)) return 0.07;
      if (step === 5) return 0.3;
      return dimmed(d) ? 0.14 : 0.92;
    }

    function applyStep(s, fromScroll) {
      const prev = step;
      step = s;
      const t = svg.transition().duration(ctx.dur(700));
      bandRect.transition(t).style("opacity", d =>
        (d.t === "Aerith" && s >= 1) || (d.t === "Ajsel" && s >= 2) || (d.t === "Shared" && s >= 3) ? 1 : 0);
      bandLabel.transition(t).style("opacity", d =>
        (d.t === "Aerith" && s >= 1) || (d.t === "Ajsel" && s >= 2) || (d.t === "Shared" && s >= 3) ? 1 : 0);
      bandEdges.transition(t).style("opacity", s >= 3 ? 1 : 0);
      contourGroups.forEach(g => {
        const k = g.attr("data-t");
        const on = (k === "Aerith" && s >= 1) || (k === "Ajsel" && s >= 2) || (k === "Shared" && s >= 3);
        g.transition(t).style("opacity", on ? (s >= 4 ? 0.55 : 1) : 0);
      });
      gGauge.transition(t).style("opacity", s === 5 ? 1 : 0);

      const entering = prev < 4 && s >= 4;
      circles.attr("stroke-width", d => (s === 6 && d.shared) || (s === 7 && d.top20Both) ? 2 : 1)
        .attr("stroke", d => (s === 6 && d.shared) ? COLORS.Shared : COLORS[d.territory]);
      circles.transition().duration(ctx.dur(entering ? 900 : 600))
        .delay(d => (entering && !ctx.reduced ? Math.min(d.rank, 60) * 18 : 0))
        .attr("r", d => (s >= 4 ? d.r : 0))
        .style("opacity", bubbleOpacity);

      el.closest(".scrolly-graphic").classList.toggle("is-free", s >= 8);
      const needsRelayout = (prev >= 8) !== (s >= 8) && !ctx.isMobile();
      if (needsRelayout) layout(prev !== -1);
      else { drawLabels(t); drawLinks(); }
    }

    /* ---------- interaction ---------- */
    function showNode(n, clientX, clientY) {
      circles.attr("stroke-opacity", d => (d === n ? 1 : 0.8)).attr("stroke-width", d => (d === n ? 2.5 : 1));
      const html = `<h4>${escapeHtml(n.artist)}</h4><dl>
        <dt>Ajsel share</dt><dd>${pct(n.ajsel)}</dd>
        <dt>Aerith share</dt><dd>${pct(n.aerith)}</dd>
        <dt>Affinity</dt><dd>${n.affinity >= 0 ? "+" : "−"}${Math.abs(n.affinity).toFixed(2)}</dd>
        <dt>Territory</dt><dd>${n.territory === "Shared" ? "Shared middle" : n.territory}</dd>
        <dt>Centre of activity</dt><dd>${MONTHS_LONG[Math.round(n.timeCenter)]}</dd>
      </dl>${n.top20Both ? '<p class="tt-note">In both of our top-20 artist lists.</p>' : ""}`;
      ctx.tooltip.show(html, clientX, clientY, COLORS[n.territory]);
    }
    function clearHover() {
      circles.attr("stroke-opacity", 1).attr("stroke-width", d => (step === 6 && d.shared) || (step === 7 && d.top20Both) ? 2 : 1);
      ctx.tooltip.hide();
      gCross.style("display", "none");
    }
    function onPointer(event) {
      if (step < 4 || !delaunay) return;
      const [mx, my] = d3.pointer(event, svg.node());
      const i = delaunay.find(mx, my);
      const n = nodes[i];
      // cartographic crosshair: reads off the map coordinates under the cursor
      if (mx > M.left && mx < W - M.right && my > M.top - 20 && my < H - M.bottom && event.pointerType !== "touch") {
        const aff = api.x.invert(mx), mon = Math.round(Math.max(0, Math.min(7, api.y.invert(my))));
        gCross.style("display", null);
        crossV.attr("x1", mx).attr("x2", mx).attr("y1", M.top - 30).attr("y2", H - M.bottom + 10);
        crossH.attr("x1", M.left - 14).attr("x2", W - M.right).attr("y1", my).attr("y2", my);
        crossText.attr("x", mx + 8).attr("y", H - M.bottom + 4)
          .text(`${aff >= 0 ? "+" : "−"}${Math.abs(Math.max(-1, Math.min(1, aff))).toFixed(2)} · ${MONTHS[mon]}`);
      } else gCross.style("display", "none");
      if (n && Math.hypot(n.x - mx, n.y - my) < n.r + 14 && passes(n)) {
        focusIdx = i;
        showNode(n, event.clientX, event.clientY);
      } else {
        circles.attr("stroke-width", d => (step === 6 && d.shared) || (step === 7 && d.top20Both) ? 2 : 1);
        ctx.tooltip.hide();
      }
    }
    svg.on("pointermove", onPointer).on("pointerdown", onPointer).on("pointerleave", clearHover);

    const keyOrder = () => nodes.filter(passes).slice().sort((a, b) => a.x - b.x);
    svg.on("keydown", event => {
      const list = keyOrder();
      if (!list.length || step < 4) return;
      let k = list.indexOf(nodes[focusIdx]);
      if (["ArrowRight", "ArrowDown"].includes(event.key)) k = (k + 1) % list.length;
      else if (["ArrowLeft", "ArrowUp"].includes(event.key)) k = (k - 1 + list.length) % list.length;
      else if (event.key === "Escape") { clearHover(); return; }
      else return;
      event.preventDefault();
      const n = list[k];
      focusIdx = nodes.indexOf(n);
      const box = svg.node().getBoundingClientRect();
      showNode(n, box.left + n.x, box.top + n.y);
    });
    svg.on("blur", clearHover);

    d3.select(el.closest(".scrolly-graphic")).selectAll(".atlas-filters button").on("click", function () {
      filter = this.dataset.filter;
      d3.select(this.parentNode).selectAll("button").attr("aria-pressed", function () { return String(this.dataset.filter === filter); });
      circles.transition().duration(ctx.dur(400)).style("opacity", bubbleOpacity);
      drawLabels(svg.transition().duration(ctx.dur(400)));
      ctx.tooltip.hide();
    });

    const api = {
      step(s) { if (s !== step) applyStep(s); },
      resize() { layout(false); },
      version: () => version,
      // Screen positions of a few anchor artists, used to route the melodic thread across the map.
      threadPoints() {
        if (!M) return null;
        const box = svg.node().getBoundingClientRect();
        return ROUTE.map(k => byKey.get(k)).filter(Boolean).map(n => [box.left + n.x, box.top + n.y]);
      }
    };
    layout(false);
    return api;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  window.ArtistAtlas = ArtistAtlas;
  window.escapeHtml = escapeHtml;
})();
