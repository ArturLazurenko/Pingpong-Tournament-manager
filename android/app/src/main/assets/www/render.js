/* Exportación a imagen PNG con Canvas (paridad con render.py) */
(function (global) {
  "use strict";

  const L = global.PPLogic;

  const BG = "#0b0b0f";
  const PANEL = "#17171d";
  const CARD = "#1d1e25";
  const LINE = "#2c2d36";
  const TEXT = "#f2f3f7";
  const MUTED = "#8c8f9c";
  const ACCENT = "#1fd1a5";
  const AMBER = "#f5b042";
  const RED = "#e0533d";
  const BLUE = "#3b86f0";
  const GOLD = "#f5be3c";
  const SILVER = "#c8cdd7";
  const BRONZE = "#d68850";
  const GREY = "#424450";

  const STAT_COLS = [
    ["PJ", "pj"], ["G", "g"], ["P", "p"], ["NP", "np"],
    ["PF", "pf"], ["PC", "pc"], ["DIF", "dif"], ["PTS", "pts"]
  ];

  const FONT_FAMILY = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

  function fontSpec(size, bold = false) {
    return `${bold ? "700" : "400"} ${size}px ${FONT_FAMILY}`;
  }

  function fit(ctx, text, fspec, maxW) {
    ctx.font = fspec;
    let s = String(text || "");
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 0 && ctx.measureText(s + "…").width > maxW) {
      s = s.slice(0, -1);
    }
    return s + "…";
  }

  function roundedPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawGlowCard(ctx, x, y, w, h, color, radius = 20, fill = CARD, ring = 2.5, glow = 0.2) {
    ctx.save();
    roundedPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();

    if (glow > 0) {
      ctx.clip();
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      const [r, g, b] = L.hexToRgb(color);
      grad.addColorStop(0, `rgba(${r},${g},${b},${glow})`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},0.02)`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();

    ctx.save();
    roundedPath(ctx, x + ring / 2, y + ring / 2, w - ring, h - ring, Math.max(4, radius - ring / 2));
    const [r, g, b] = L.hexToRgb(color);
    const borderGrad = ctx.createLinearGradient(x, y, x + w, y + h);
    borderGrad.addColorStop(0, `rgba(${r},${g},${b},0.95)`);
    borderGrad.addColorStop(0.65, `rgba(${r},${g},${b},0.28)`);
    borderGrad.addColorStop(1, `rgba(${r},${g},${b},0.20)`);
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = ring;
    ctx.stroke();
    ctx.restore();
  }

  async function preloadShieldImages(t) {
    const map = new Map();
    const tasks = [];
    for (const p of t.players) {
      if (p.shield && p.shield.startsWith("custom:")) {
        tasks.push(
          new Promise((resolve) => {
            const img = new Image();
            img.onload = () => { map.set(p.id, img); resolve(); };
            img.onerror = () => resolve();
            img.src = "data:image/png;base64," + p.shield.slice(7);
          })
        );
      }
    }
    await Promise.all(tasks);
    return map;
  }

  function drawShield(ctx, p, x, y, size, customImgs) {
    const col = p ? p.color : "#475569";
    const shield = p ? p.shield : "builtin:blank";

    ctx.save();
    ctx.translate(x, y);
    if (p && shield && shield.startsWith("custom:") && customImgs.has(p.id)) {
      const img = customImgs.get(p.id);
      const r = size / 2;
      ctx.beginPath();
      ctx.arc(r, r, r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();

      const innerR = size * 0.43;
      ctx.beginPath();
      ctx.arc(r, r, innerR, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.clip();
      ctx.drawImage(img, r - innerR, r - innerR, innerR * 2, innerR * 2);
      ctx.restore();
      return;
    }

    const name = (shield || "builtin:star").split(":").pop();
    const outer = L.shieldPolygonPoints(size, 1.0);
    const inner = L.shieldPolygonPoints(size, 0.86);

    ctx.beginPath();
    outer.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = L.darkenHex(col);
    ctx.fill();

    ctx.beginPath();
    inner.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();

    const fg = L.luminance(L.hexToRgb(col)) < 0.68 ? "#ffffff" : "#1f2937";
    const s = (v) => (v * size) / 100;
    const poly = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(s(px), s(py)) : ctx.lineTo(s(px), s(py))));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const circ = (cx, cy, r, fill) => {
      ctx.beginPath();
      ctx.arc(s(cx), s(cy), s(r), 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };

    if (name === "star") {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 27 : 11.5;
        pts.push([50 + r * Math.cos(ang), 47 + r * Math.sin(ang)]);
      }
      poly(pts, fg);
    } else if (name === "bolt") {
      poly([[56, 20], [34, 52], [48, 52], [42, 76], [66, 40], [52, 40]], fg);
    } else if (name === "ball") {
      circ(50, 46, 20, fg);
      circ(43.5, 38.5, 3.5, col);
    } else if (name === "paddle") {
      circ(49, 41, 19, fg);
      poly([[55, 58], [63, 64], [50, 80], [43, 74]], fg);
    } else if (name === "crown") {
      poly([[26, 68], [26, 32], [39, 50], [50, 28], [61, 50], [74, 32], [74, 68]], fg);
    } else if (name === "diamond") {
      poly([[50, 22], [74, 46], [50, 74], [26, 46]], fg);
    } else if (name === "heart") {
      circ(40, 40, 12, fg);
      circ(60, 40, 12, fg);
      poly([[30, 46], [70, 46], [50, 74]], fg);
    } else if (name === "target") {
      circ(50, 46, 24, fg);
      circ(50, 46, 14, col);
      circ(50, 46, 6, fg);
    }

    ctx.restore();
  }

  function createFrame(W, H, title, subtitle) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);

    roundedPath(ctx, 12, 12, W - 24, H - 24, 30);
    ctx.fillStyle = PANEL;
    ctx.fill();

    const x0 = 42, x1 = W - 42;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillStyle = TEXT;
    ctx.font = fontSpec(28, true);
    ctx.fillText(fit(ctx, title, fontSpec(28, true), x1 - x0 - 190), x0, 36);

    ctx.fillStyle = MUTED;
    ctx.font = fontSpec(14, false);
    ctx.fillText(fit(ctx, subtitle, fontSpec(14, false), x1 - x0 - 190), x0, 74);

    ctx.textAlign = "right";
    ctx.fillStyle = ACCENT;
    ctx.font = fontSpec(13, true);
    ctx.fillText("PingPong Manager", x1, 40);

    const now = new Date();
    const dstr = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
    ctx.fillStyle = MUTED;
    ctx.font = fontSpec(12, false);
    ctx.fillText(dstr, x1, 60);

    return { canvas, ctx, x0, x1 };
  }

  function standingsCanvas(t, rows, title, subtitle, customImgs) {
    const W = 940, rowh = 46, head = 104, th = 36;
    const n = Math.max(1, rows.length);
    const H = 12 + head + th + n * rowh + 58;
    const { canvas, ctx, x0, x1 } = createFrame(W, H, title, subtitle);
    const cw = 60;
    let y = 12 + head;

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = MUTED;
    ctx.font = fontSpec(12, true);
    ctx.fillText("PARTICIPANTE", x0 + 8, y + th / 2);

    ctx.textAlign = "center";
    STAT_COLS.forEach(([h], i) => {
      ctx.fillText(h, x1 - cw * (STAT_COLS.length - i) + cw / 2, y + th / 2);
    });
    y += th;

    const played = rows.some((r) => r.pj > 0);
    const medals = { 1: GOLD, 2: SILVER, 3: BRONZE };

    rows.forEach((r, i) => {
      const ry = y + i * rowh;
      const cy = ry + rowh / 2;
      const lead = played && r.pos === 1 && r.pj > 0;
      if (lead) {
        drawGlowCard(ctx, x0 - 10, ry + 2, x1 - x0 + 20, rowh - 4, ACCENT, 22, "#142e2a", 2.5, 0.30);
      } else {
        ctx.strokeStyle = LINE;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, ry + rowh - 1);
        ctx.lineTo(x1, ry + rowh - 1);
        ctx.stroke();
      }

      const medal = played && r.pj > 0 ? medals[r.pos] : null;
      ctx.textAlign = "center";
      if (medal) {
        ctx.beginPath();
        ctx.arc(x0 + 22, cy, 13, 0, Math.PI * 2);
        ctx.fillStyle = medal;
        ctx.fill();
        ctx.fillStyle = "#19191e";
        ctx.font = fontSpec(13, true);
        ctx.fillText(String(r.pos), x0 + 22, cy);
      } else {
        ctx.fillStyle = MUTED;
        ctx.font = fontSpec(14, false);
        ctx.fillText(String(r.pos), x0 + 22, cy);
      }

      drawShield(ctx, t.player(r.pid), x0 + 50, cy - 17, 34, customImgs);
      const maxw = x1 - cw * STAT_COLS.length - (x0 + 94) - 8;
      ctx.textAlign = "left";
      ctx.fillStyle = TEXT;
      ctx.font = fontSpec(17, true);
      ctx.fillText(fit(ctx, t.nick(r.pid), fontSpec(17, true), maxw), x0 + 94, cy);

      ctx.textAlign = "center";
      STAT_COLS.forEach(([, k], j) => {
        const v = r[k];
        const s = k === "dif" ? (v >= 0 ? `+${v}` : `${v}`) : String(v);
        const cx = x1 - cw * (STAT_COLS.length - j) + cw / 2;
        ctx.font = fontSpec(k === "pts" ? 17 : 15, k === "pts");
        ctx.fillStyle = k === "pts" && lead ? ACCENT : k === "pts" ? TEXT : "#c8cbd6";
        ctx.fillText(s, cx, cy);
      });
    });

    ctx.textAlign = "left";
    ctx.fillStyle = MUTED;
    ctx.font = fontSpec(12, false);
    ctx.fillText(
      `Victoria ${L.PTS_WIN} pts · Derrota presentándose ${L.PTS_LOSS} pt · No se presentó ${L.PTS_NOSHOW} · Desempate: puntos a favor (PF)`,
      x0, H - 12 - 30
    );
    return canvas;
  }

  function scoreText(m) {
    if (m.status === "played") return [`${m.s1} - ${m.s2}`, TEXT];
    if (m.status === "noshow") return ["W.O.", RED];
    return ["vs", MUTED];
  }

  function sideColor(m, num) {
    const w = L.matchWinner(m);
    if (w === num) return ACCENT;
    if (m.status === "noshow" && (m.absent === `p${num}` || m.absent === "both")) return RED;
    return TEXT;
  }

  function bracketCanvas(t, ph, customImgs) {
    const R = t.bracketRounds(ph);
    const first = ph.matches.filter((m) => m.round === 1 && !m.third).length;
    const third = t.find(ph, R, 1, true);
    const BW = 250, BH = 66, GAP = 64, UNIT = 90;
    const left = 42, head = 104;
    const top = 12 + head + 34;
    const W = Math.max(940, left * 2 + R * BW + (R - 1) * GAP);
    const H = top + first * UNIT + (third ? BH + 70 : 0) + 56;
    const { canvas, ctx } = createFrame(W, H, ph.name, `${t.name} · Llaves`);
    const ox = Math.floor((W - (R * BW + (R - 1) * GAP)) / 2);

    function drawMatch(m, x, y) {
      const st = m.status;
      const ready = m.p1 && m.p1 !== L.BYE && m.p2 && m.p2 !== L.BYE;
      const color = (st === "played" || st === "noshow") ? ACCENT : (st === "pending" && ready ? AMBER : GREY);
      drawGlowCard(ctx, x, y, BW, BH, color, 16, CARD, 2, 0.2);

      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + BH / 2);
      ctx.lineTo(x + BW - 12, y + BH / 2);
      ctx.stroke();

      const w = L.matchWinner(m);
      ctx.textBaseline = "middle";
      [["p1", 1], ["p2", 2]].forEach(([slot, num], i) => {
        const pid = m[slot];
        const cy = y + i * (BH / 2) + BH / 4;
        if (pid === L.BYE) {
          ctx.textAlign = "left";
          ctx.fillStyle = MUTED;
          ctx.font = fontSpec(11, false);
          ctx.fillText("BYE · pasa directo", x + 16, cy);
          return;
        }
        drawShield(ctx, t.player(pid), x + 12, cy - 12, 24, customImgs);
        if (!pid) {
          ctx.textAlign = "left";
          ctx.fillStyle = MUTED;
          ctx.font = fontSpec(12, false);
          ctx.fillText("Por definir", x + 44, cy);
          return;
        }
        const col = sideColor(m, num);
        ctx.textAlign = "left";
        ctx.fillStyle = col;
        ctx.font = fontSpec(14, w === num);
        ctx.fillText(fit(ctx, t.nick(pid), fontSpec(14, w === num), BW - 44 - 60), x + 44, cy);

        if (st === "played") {
          ctx.textAlign = "right";
          ctx.font = fontSpec(15, true);
          ctx.fillText(String(m[num === 1 ? "s1" : "s2"]), x + BW - 16, cy);
        } else if (st === "noshow") {
          ctx.textAlign = "right";
          ctx.font = fontSpec(12, true);
          ctx.fillText(m.absent === slot || m.absent === "both" ? "W.O." : "OK", x + BW - 16, cy);
        }
      });
    }

    for (let r = 1; r <= R; r++) {
      const x = ox + (r - 1) * (BW + GAP);
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      ctx.font = fontSpec(14, true);
      ctx.fillText(L.roundName(r, R), x + BW / 2, top - 18);

      for (const m of ph.matches.filter((q) => q.round === r && !q.third)) {
        const cy = top + (m.pos + 0.5) * UNIT * Math.pow(2, r - 1);
        drawMatch(m, x, cy - BH / 2);
        if (r < R) {
          const ny = top + (Math.floor(m.pos / 2) + 0.5) * UNIT * Math.pow(2, r);
          const mx = x + BW + GAP / 2;
          ctx.strokeStyle = "#3a3c4a";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + BW, cy);
          ctx.lineTo(mx, cy);
          ctx.lineTo(mx, ny);
          ctx.lineTo(x + BW + GAP, ny);
          ctx.stroke();
        }
      }
    }

    if (third) {
      const x = ox + (R - 1) * (BW + GAP);
      const fy = top + 0.5 * UNIT * Math.pow(2, R - 1);
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      ctx.font = fontSpec(14, true);
      ctx.fillText("3er lugar", x + BW / 2, fy + BH / 2 + 36);
      drawMatch(third, x, fy + BH / 2 + 52);
    }

    return canvas;
  }

  function matchesCanvas(t, ph, rnd, onlyPending, customImgs) {
    if (ph.type === "bracket") return bracketCanvas(t, ph, customImgs);
    let rounds = Array.from(new Set(ph.matches.map((m) => m.round))).sort((a, b) => a - b);
    if (rnd) rounds = rounds.filter((r) => r === rnd);

    const blocks = [];
    for (const r of rounds) {
      let ms = ph.matches.filter((m) => m.round === r).sort((a, b) => a.pos - b.pos);
      if (onlyPending) ms = ms.filter((m) => m.status === "pending");
      if (ms.length) blocks.push([r, ms, t.resting(ph, r)]);
    }
    if (!blocks.length) throw new Error("No hay partidos para exportar con esas opciones.");

    const anyDates = blocks.some(([, ms]) => ms.some((m) => Boolean(m.date)));
    const dateW = anyDates ? 96 : 0;
    const BW = anyDates ? 500 : 430;
    const LH = 34, HEAD = 48, GAP = 18;
    const n = blocks.length;
    const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 24 ? 3 : 4;
    const heights = blocks.map(([, ms, rs]) => HEAD + ms.length * LH + 14 + (rs.length ? LH : 0));
    const rows = [];
    for (let i = 0; i < n; i += cols) rows.push(blocks.slice(i, i + cols));
    const rowH = rows.map((rw, ri) =>
      Math.max(...rw.map((_, j) => heights[ri * cols + j]))
    );
    const innerW = cols * BW + (cols - 1) * GAP;
    const W = Math.max(940, innerW + 84);
    const head = 104;
    const H = 12 + head + rowH.reduce((a, b) => a + b, 0) + GAP * (rows.length - 1) + 58;
    let scope = n === 1 ? `Jornada ${blocks[0][0]}` : "Todas las jornadas";
    if (onlyPending) scope += " · pendientes";

    const { canvas, ctx, x0 } = createFrame(W, H, ph.name, `${t.name} · Partidos · ${scope}`);
    const ox = Math.floor((W - innerW) / 2);
    let y = 12 + head;

    ctx.textBaseline = "middle";
    rows.forEach((rw, ri) => {
      rw.forEach(([r, ms, rs], ci) => {
        const bx = ox + ci * (BW + GAP);
        const bh = heights[ri * cols + ci];
        const done = ms.filter((m) => m.status === "played" || m.status === "noshow").length;
        const color = done === ms.length ? ACCENT : AMBER;
        drawGlowCard(ctx, bx, y, BW, bh, color, 20, CARD, 2.5, 0.2);

        ctx.textAlign = "left";
        ctx.fillStyle = TEXT;
        ctx.font = fontSpec(16, true);
        ctx.fillText(`Jornada ${r}`, bx + 20, y + 24);

        ctx.textAlign = "right";
        ctx.fillStyle = color;
        ctx.font = fontSpec(12, true);
        ctx.fillText(`${done}/${ms.length}`, bx + BW - 20, y + 24);

        ms.forEach((m, i) => {
          const cy = y + HEAD + i * LH + LH / 2;
          if (i > 0) {
            ctx.strokeStyle = LINE;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx + 18, cy - LH / 2);
            ctx.lineTo(bx + BW - 18, cy - LH / 2);
            ctx.stroke();
          }
          const ds = L.shortDate(m.date);
          if (dateW && ds) {
            ctx.textAlign = "left";
            ctx.fillStyle = MUTED;
            ctx.font = fontSpec(11, false);
            ctx.fillText(ds, bx + 20, cy);
          }
          const aw = BW - 40 - dateW;
          const cx = bx + 20 + dateW + aw / 2;
          const maxn = aw / 2 - 36 - 22 - 10;
          const [sc, scol] = scoreText(m);
          ctx.textAlign = "center";
          ctx.fillStyle = scol;
          ctx.font = fontSpec(14, true);
          ctx.fillText(sc, cx, cy);

          [[1, -1], [2, 1]].forEach(([num, sgn]) => {
            const pid = m[`p${num}`];
            const sx = cx + sgn * 36 + (sgn < 0 ? -22 : 0);
            drawShield(ctx, t.player(pid), sx, cy - 11, 22, customImgs);
            const col = sideColor(m, num);
            const fspec = fontSpec(13, col === ACCENT);
            const nick = fit(ctx, t.nick(pid), fspec, maxn);
            ctx.font = fspec;
            ctx.fillStyle = col;
            if (sgn < 0) {
              ctx.textAlign = "right";
              ctx.fillText(nick, sx - 8, cy);
            } else {
              ctx.textAlign = "left";
              ctx.fillText(nick, sx + 30, cy);
            }
          });
        });

        if (rs.length) {
          const cy = y + HEAD + ms.length * LH + LH / 2;
          ctx.strokeStyle = LINE;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx + 18, cy - LH / 2);
          ctx.lineTo(bx + BW - 18, cy - LH / 2);
          ctx.stroke();

          ctx.textAlign = "left";
          ctx.fillStyle = BLUE;
          ctx.font = fontSpec(12, true);
          ctx.fillText(rs.length === 1 ? "Descansa" : "Descansan", bx + 20, cy);

          if (rs.length === 1) {
            drawShield(ctx, t.player(rs[0]), bx + 112, cy - 11, 22, customImgs);
            ctx.fillStyle = TEXT;
            ctx.font = fontSpec(13, true);
            ctx.fillText(fit(ctx, t.nick(rs[0]), fontSpec(13, true), BW - 112 - 30 - 20), bx + 142, cy);
          } else {
            ctx.fillStyle = TEXT;
            ctx.font = fontSpec(13, true);
            ctx.fillText(
              fit(ctx, rs.map((p) => t.nick(p)).join(", "), fontSpec(13, true), BW - 112 - 20),
              bx + 112, cy
            );
          }
        }
      });
      y += rowH[ri] + GAP;
    });

    ctx.textAlign = "left";
    ctx.fillStyle = MUTED;
    ctx.font = fontSpec(12, false);
    ctx.fillText("Verde = ganador · Rojo = no se presentó (W.O.) · Azul = descansa esa jornada", x0, H - 12 - 30);
    return canvas;
  }

  async function buildImageDataUrl(t, ph, content = "both", rnd = null, onlyPending = false) {
    const customImgs = await preloadShieldImages(t);
    const parts = [];
    if (content === "table" || content === "both") {
      if (ph && ph.type === "table") {
        parts.push(standingsCanvas(t, t.standings(ph), ph.name, `${t.name} · Tabla de posiciones`, customImgs));
      } else {
        parts.push(standingsCanvas(t, t.standings(null), "Tabla general", `${t.name} · Todas las fases de tabla`, customImgs));
      }
    }
    if (content === "matches" || content === "both") {
      if (!ph) throw new Error("Elige una fase para exportar sus partidos.");
      parts.push(matchesCanvas(t, ph, rnd, onlyPending, customImgs));
    }
    let finalCanvas = parts[0];
    if (parts.length > 1) {
      const W = Math.max(...parts.map((c) => c.width));
      const H = parts.reduce((sum, c) => sum + c.height, 0);
      finalCanvas = document.createElement("canvas");
      finalCanvas.width = W;
      finalCanvas.height = H;
      const ctx = finalCanvas.getContext("2d");
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, W, H);
      let y = 0;
      for (const p of parts) {
        ctx.drawImage(p, Math.floor((W - p.width) / 2), y);
        y += p.height;
      }
    }
    return {
      dataUrl: finalCanvas.toDataURL("image/png"),
      width: finalCanvas.width,
      height: finalCanvas.height
    };
  }

  global.PPRender = {
    buildImageDataUrl
  };
})(window);
