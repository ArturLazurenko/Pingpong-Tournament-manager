/* Lógica de PingPong Manager (paridad 1:1 con logic.py y formato .pingpong v1) */
(function (global) {
  "use strict";

  const MAX_PLAYERS = 50;
  const PTS_WIN = 3;
  const PTS_LOSS = 1;
  const PTS_NOSHOW = 0;
  const BYE = "BYE";
  const FILE_EXT = ".pingpong";

  const PALETTE = [
    "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#06b6d4",
    "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#84cc16", "#f43f5e"
  ];
  const BUILTIN_SHIELDS = [
    "star", "bolt", "ball", "paddle", "crown", "diamond", "heart", "target"
  ];

  function newId() {
    const bytes = new Uint8Array(5);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 5; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // ------------------------------------------------------------------ fechas
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function parseDate(s) {
    if (!s) return null;
    const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/);
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    const h = Number(m[4]), mi = Number(m[5]);
    const dt = new Date(y, mo - 1, d, h, mi, 0, 0);
    if (
      dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d ||
      dt.getHours() !== h || dt.getMinutes() !== mi
    ) {
      return null;
    }
    return dt;
  }

  function fmtDate(d) {
    if (!d) return "";
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function prettyDate(s) {
    const d = parseDate(s);
    if (!d) return "Sin fecha";
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}  ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function shortDate(s) {
    const d = parseDate(s);
    if (!d) return "";
    return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function addMinutes(d, mins) {
    return new Date(d.getTime() + mins * 60000);
  }

  function addDays(d, days) {
    const copy = new Date(d.getTime());
    copy.setDate(copy.getDate() + days);
    return copy;
  }

  // ----------------------------------------------------------------- escudos
  function hexToRgb(h) {
    const clean = (h || "#3b82f6").replace(/^#/, "");
    const full = clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean.padEnd(6, "0").slice(0, 6);
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return [59, 134, 240];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function luminance(rgb) {
    return (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  }

  function darkenHex(hex, f = 0.62) {
    const [r, g, b] = hexToRgb(hex);
    return `rgb(${Math.round(r * f)}, ${Math.round(g * f)}, ${Math.round(b * f)})`;
  }

  function shieldPolygonPoints(S, scale = 1.0) {
    const pts = [[8, 8], [92, 8], [92, 48]];
    for (let i = 1; i <= 12; i++) {
      const t = i / 12;
      pts.push([
        (1 - t) ** 2 * 92 + 2 * (1 - t) * t * 88 + t * t * 50,
        (1 - t) ** 2 * 48 + 2 * (1 - t) * t * 78 + t * t * 96
      ]);
    }
    for (let i = 1; i <= 12; i++) {
      const t = i / 12;
      pts.push([
        (1 - t) ** 2 * 50 + 2 * (1 - t) * t * 12 + t * t * 8,
        (1 - t) ** 2 * 96 + 2 * (1 - t) * t * 78 + t * t * 48
      ]);
    }
    const cx = 50, cy = 52;
    return pts.map(([x, y]) => [
      ((cx + (x - cx) * scale) * S) / 100,
      ((cy + (y - cy) * scale) * S) / 100
    ]);
  }

  function shieldSvg(shield, color, size = 40) {
    const col = color || "#475569";
    if (shield && shield.startsWith("custom:")) {
      const b64 = shield.slice(7);
      const cid = "c_" + newId();
      return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" class="shield-svg" aria-hidden="true">
        <defs><clipPath id="${cid}"><circle cx="50" cy="50" r="43"/></clipPath></defs>
        <circle cx="50" cy="50" r="49" fill="${col}"/>
        <circle cx="50" cy="50" r="43" fill="#ffffff"/>
        <image href="data:image/png;base64,${b64}" x="7" y="7" width="86" height="86" clip-path="url(#${cid})" preserveAspectRatio="xMidYMid slice"/>
      </svg>`;
    }

    const name = (shield || "builtin:star").split(":").pop();
    const outer = shieldPolygonPoints(100, 1.0).map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
    const inner = shieldPolygonPoints(100, 0.86).map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
    const fg = luminance(hexToRgb(col)) < 0.68 ? "#ffffff" : "#1f2937";
    let sym = "";
    if (name === "star") {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 27 : 11.5;
        pts.push(`${(50 + r * Math.cos(ang)).toFixed(1)},${(47 + r * Math.sin(ang)).toFixed(1)}`);
      }
      sym = `<polygon points="${pts.join(" ")}" fill="${fg}"/>`;
    } else if (name === "bolt") {
      sym = `<polygon points="56,20 34,52 48,52 42,76 66,40 52,40" fill="${fg}"/>`;
    } else if (name === "ball") {
      sym = `<circle cx="50" cy="46" r="20" fill="${fg}"/><circle cx="43.5" cy="38.5" r="3.5" fill="${col}"/>`;
    } else if (name === "paddle") {
      sym = `<circle cx="49" cy="41" r="19" fill="${fg}"/><polygon points="55,58 63,64 50,80 43,74" fill="${fg}"/>`;
    } else if (name === "crown") {
      sym = `<polygon points="26,68 26,32 39,50 50,28 61,50 74,32 74,68" fill="${fg}"/>`;
    } else if (name === "diamond") {
      sym = `<polygon points="50,22 74,46 50,74 26,46" fill="${fg}"/>`;
    } else if (name === "heart") {
      sym = `<circle cx="40" cy="40" r="12" fill="${fg}"/><circle cx="60" cy="40" r="12" fill="${fg}"/><polygon points="30,46 70,46 50,74" fill="${fg}"/>`;
    } else if (name === "target") {
      sym = `<circle cx="50" cy="46" r="24" fill="${fg}"/><circle cx="50" cy="46" r="14" fill="${col}"/><circle cx="50" cy="46" r="6" fill="${fg}"/>`;
    }
    return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" class="shield-svg" aria-hidden="true">
      <polygon points="${outer}" fill="${darkenHex(col)}"/>
      <polygon points="${inner}" fill="${col}"/>
      ${sym}
    </svg>`;
  }

  // ---------------------------------------------------------------- partidos
  function mkMatch(rnd, pos, p1, p2, date = "") {
    return {
      id: newId(),
      round: rnd,
      pos,
      p1,
      p2,
      s1: null,
      s2: null,
      status: "pending",
      absent: "",
      date: date || "",
      third: false
    };
  }

  function clearMatch(m) {
    m.status = "pending";
    m.s1 = null;
    m.s2 = null;
    m.absent = "";
  }

  function matchWinner(m) {
    const st = m.status;
    if (st === "bye") return m.p2 === BYE ? 1 : 2;
    if (st === "noshow") {
      if (m.absent === "p1") return 2;
      if (m.absent === "p2") return 1;
      return null;
    }
    if (st === "played") {
      if (m.s1 > m.s2) return 1;
      if (m.s2 > m.s1) return 2;
      return 0;
    }
    return null;
  }

  function roundRobin(ids, dbl = false) {
    const arr = listCopy(ids);
    if (arr.length % 2 === 1) arr.push(null);
    const n = arr.length;
    const rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) {
        const a = arr[i];
        const b = arr[n - 1 - i];
        if (a !== null && b !== null) {
          pairs.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
        }
      }
      shuffleArray(pairs);
      rounds.push(pairs);
      const last = arr.pop();
      arr.splice(1, 0, last);
    }
    if (dbl) {
      const rev = rounds.map((rp) => rp.map(([a, b]) => [b, a]));
      rounds.push(...rev);
    }
    return rounds;
  }

  function listCopy(a) {
    return Array.prototype.slice.call(a);
  }

  function seedOrder(size) {
    let order = [1];
    while (order.length < size) {
      const m = order.length * 2 + 1;
      const next = [];
      for (const s of order) {
        next.push(s, m - s);
      }
      order = next;
    }
    return order;
  }

  function buildBracket(ids, thirdPlace = false) {
    const n = ids.length;
    if (n < 2) throw new Error("Se necesitan al menos 2 participantes.");
    let size = 1;
    while (size < n) size *= 2;
    const R = Math.round(Math.log2(size));
    const seeds = seedOrder(size).map((s) => (s <= n ? ids[s - 1] : BYE));
    const matches = [];
    for (let i = 0; i < size / 2; i++) {
      matches.push(mkMatch(1, i, seeds[2 * i], seeds[2 * i + 1]));
    }
    for (let r = 2; r <= R; r++) {
      const count = size >> r;
      for (let i = 0; i < count; i++) {
        matches.push(mkMatch(r, i, null, null));
      }
    }
    if (thirdPlace && R >= 2) {
      const m = mkMatch(R, 1, null, null);
      m.third = true;
      matches.push(m);
    }
    return { matches, R };
  }

  function roundName(r, R) {
    const diff = R - r;
    const names = {
      0: "Final",
      1: "Semifinal",
      2: "Cuartos de final",
      3: "Octavos de final"
    };
    return names[diff] || `Ronda ${r}`;
  }

  // ------------------------------------------------------------------ torneo
  class Tournament {
    constructor(name = "Nuevo torneo") {
      this.id = newId();
      this.name = name;
      this.created = fmtDate(new Date());
      this.players = [];
      this.phases = [];
    }

    toDict() {
      return {
        app: "PingPongManager",
        version: 1,
        id: this.id,
        name: this.name,
        created: this.created,
        players: this.players,
        phases: this.phases
      };
    }

    static fromDict(d, regenerateId = false) {
      if (!d || typeof d !== "object" || d.app !== "PingPongManager") {
        throw new Error("El archivo no es un torneo de PingPong Manager.");
      }
      const t = new Tournament(d.name || "Torneo");
      t.id = regenerateId ? newId() : (d.id || newId());
      t.created = d.created || t.created;
      for (const p of d.players || []) {
        const name = p.name || p.nick || "Jugador";
        t.players.push({
          id: p.id || newId(),
          name,
          nick: p.nick || name,
          color: p.color || PALETTE[0],
          shield: p.shield || "builtin:star"
        });
      }
      for (const rawPh of d.phases || []) {
        const ph = {
          id: rawPh.id || newId(),
          name: rawPh.name || "Fase",
          type: rawPh.type === "bracket" ? "bracket" : "table",
          players: Array.isArray(rawPh.players) ? rawPh.players.slice() : [],
          double: Boolean(rawPh.double),
          third_place: Boolean(rawPh.third_place),
          matches: []
        };
        for (const rawM of rawPh.matches || []) {
          ph.matches.push({
            id: rawM.id || newId(),
            round: Number(rawM.round || 1),
            pos: Number(rawM.pos || 0),
            p1: rawM.p1 !== undefined ? rawM.p1 : null,
            p2: rawM.p2 !== undefined ? rawM.p2 : null,
            s1: rawM.s1 !== undefined ? rawM.s1 : null,
            s2: rawM.s2 !== undefined ? rawM.s2 : null,
            status: rawM.status || "pending",
            absent: rawM.absent || "",
            date: rawM.date || "",
            third: Boolean(rawM.third)
          });
        }
        t.phases.push(ph);
      }
      return t;
    }

    // ---- persistencia localStorage ----------------------------------------
    save() {
      Storage.saveTournament(this);
    }

    // ---- participantes ----------------------------------------------------
    player(pid) {
      return this.players.find((p) => p.id === pid) || null;
    }

    nick(pid) {
      if (pid === BYE) return "BYE";
      const p = this.player(pid);
      return p ? (p.nick || p.name) : "Por definir";
    }

    addPlayer(name, nick, color, shield) {
      if (this.players.length >= MAX_PLAYERS) {
        throw new Error(`Máximo ${MAX_PLAYERS} participantes.`);
      }
      const cleanName = String(name || "").trim();
      if (!cleanName) throw new Error("Escribe el nombre del participante.");
      const cleanNick = String(nick || "").trim() || cleanName.split(" ")[0];
      const p = {
        id: newId(),
        name: cleanName,
        nick: cleanNick.slice(0, 18),
        color: color || PALETTE[this.players.length % PALETTE.length],
        shield: shield || "builtin:star"
      };
      this.players.push(p);
      return p;
    }

    updatePlayer(pid, name, nick, color, shield) {
      const p = this.player(pid);
      if (!p) return;
      const cleanName = String(name || "").trim();
      const cleanNick = String(nick || "").trim() || cleanName.split(" ")[0];
      p.name = cleanName;
      p.nick = cleanNick.slice(0, 18);
      p.color = color;
      p.shield = shield;
    }

    canRemovePlayer(pid) {
      return !this.phases.some((ph) =>
        ph.matches.some((m) => (m.p1 === pid || m.p2 === pid) && (m.status === "played" || m.status === "noshow"))
      );
    }

    removePlayer(pid) {
      if (!this.canRemovePlayer(pid)) {
        throw new Error("Ya tiene partidos registrados; no se puede eliminar.");
      }
      for (const ph of this.phases) {
        if (ph.type === "bracket" && ph.matches.some((m) => m.p1 === pid || m.p2 === pid)) {
          throw new Error("Está dentro de una llave. Reemplázalo editando su partido, o elimina la fase, antes de borrarlo.");
        }
      }
      for (const ph of this.phases) {
        ph.matches = ph.matches.filter((m) => m.p1 !== pid && m.p2 !== pid);
        ph.players = ph.players.filter((id) => id !== pid);
      }
      this.players = this.players.filter((p) => p.id !== pid);
    }

    // ---- fases ------------------------------------------------------------
    getPhase(phid) {
      return this.phases.find((p) => p.id === phid) || null;
    }

    _uniqueName(name, ignore = null) {
      const base = String(name || "Fase").trim() || "Fase";
      const names = new Set(this.phases.filter((p) => p !== ignore).map((p) => p.name));
      let n = 2;
      let cand = base;
      while (names.has(cand)) {
        cand = `${base} (${n})`;
        n++;
      }
      return cand;
    }

    renamePhase(ph, name) {
      ph.name = this._uniqueName(name, ph);
    }

    createPhase(name, ptype, ids, { double = false, thirdPlace = false, shuffle = true } = {}) {
      const arr = listCopy(ids);
      if (arr.length < 2) throw new Error("Se necesitan al menos 2 participantes.");
      if (shuffle) shuffleArray(arr);
      const ph = {
        id: newId(),
        name: this._uniqueName(name),
        type: ptype,
        players: listCopy(arr),
        double: Boolean(double),
        third_place: Boolean(thirdPlace),
        matches: []
      };
      if (ptype === "table") {
        roundRobin(arr, double).forEach((pairs, idx) => {
          pairs.forEach(([a, b], i) => {
            ph.matches.push(mkMatch(idx + 1, i, a, b));
          });
        });
      } else {
        const res = buildBracket(arr, thirdPlace);
        ph.matches = res.matches;
        this._resolveByes(ph);
      }
      this.phases.push(ph);
      return ph;
    }

    _resolveByes(ph) {
      for (const m of ph.matches) {
        if (m.round === 1 && (m.p1 === BYE || m.p2 === BYE)) {
          m.status = "bye";
          this._propagate(ph, m);
        }
      }
    }

    deletePhase(ph) {
      this.phases = this.phases.filter((p) => p !== ph);
    }

    topIds(source, n) {
      if (source === "all") return this.players.map((p) => p.id);
      const rows = source === "general"
        ? this.standings(null)
        : this.standings(this.getPhase(source));
      return rows.slice(0, n).map((r) => r.pid);
    }

    // ---- llaves -----------------------------------------------------------
    find(ph, r, pos, third = false) {
      return ph.matches.find((m) => m.round === r && m.pos === pos && Boolean(m.third) === Boolean(third)) || null;
    }

    bracketRounds(ph) {
      return ph.matches.reduce((mx, m) => Math.max(mx, m.round), 0);
    }

    bracketFinished(ph) {
      const R = this.bracketRounds(ph);
      const f = this.find(ph, R, 0);
      return Boolean(f && (f.status === "played" || f.status === "noshow"));
    }

    _setSlot(ph, m, slot, pid) {
      if (m[slot] !== pid) {
        m[slot] = pid;
        if (m.status !== "pending") {
          clearMatch(m);
          this._propagate(ph, m);
        }
      }
    }

    _propagate(ph, m) {
      if (ph.type !== "bracket" || m.third) return;
      const R = this.bracketRounds(ph);
      const w = matchWinner(m);
      const wid = w === 1 ? m.p1 : w === 2 ? m.p2 : null;
      let lid = w === 1 ? m.p2 : w === 2 ? m.p1 : null;
      if (lid === BYE) lid = null;
      const r = m.round, pos = m.pos;
      if (r < R) {
        const nxt = this.find(ph, r + 1, Math.floor(pos / 2));
        const slot = pos % 2 === 0 ? "p1" : "p2";
        if (nxt) this._setSlot(ph, nxt, slot, wid);
        if (r === R - 1 && ph.third_place) {
          const th = this.find(ph, R, 1, true);
          if (th) this._setSlot(ph, th, slot, lid);
        }
      }
    }

    affectsResults(ph, m) {
      if (ph.type !== "bracket" || m.third) return false;
      const R = this.bracketRounds(ph);
      if (m.round >= R) return false;
      const nxt = this.find(ph, m.round + 1, Math.floor(m.pos / 2));
      return Boolean(nxt && nxt.status !== "pending");
    }

    // ---- resultados -------------------------------------------------------
    setResult(ph, m, status, s1 = null, s2 = null, absent = "") {
      if (status === "pending") {
        clearMatch(m);
      } else {
        if (m.p1 === null || m.p1 === BYE || m.p2 === null || m.p2 === BYE) {
          throw new Error("Todavía no están definidos los dos jugadores.");
        }
        if (status === "played") {
          const n1 = Number(s1), n2 = Number(s2);
          if (s1 === "" || s2 === "" || s1 === null || s2 === null || !Number.isInteger(n1) || !Number.isInteger(n2)) {
            throw new Error("Escribe los dos marcadores como números enteros.");
          }
          if (n1 < 0 || n2 < 0) throw new Error("Los puntos no pueden ser negativos.");
          if (n1 === n2) throw new Error("En ping pong no hay empates: los marcadores deben ser distintos.");
          m.status = "played";
          m.s1 = n1;
          m.s2 = n2;
          m.absent = "";
        } else if (status === "noshow") {
          if (!["p1", "p2", "both"].includes(absent)) {
            throw new Error("Indica quién no se presentó.");
          }
          if (absent === "both" && ph.type === "bracket") {
            throw new Error("En llaves alguien tiene que avanzar: no puede faltar ambos.");
          }
          m.status = "noshow";
          m.s1 = 0;
          m.s2 = 0;
          m.absent = absent;
        }
      }
      this._propagate(ph, m);
    }

    setDate(m, date) {
      m.date = date || "";
    }

    // ---- emparejamientos intercambiables ----------------------------------
    assignPlayer(ph, m, slot, pid) {
      const old = m[slot];
      if (old === pid) return;
      let other = null;
      for (const x of ph.matches) {
        if (x === m || x.round !== m.round) continue;
        for (const s of ["p1", "p2"]) {
          if (x[s] === pid) {
            if (["played", "noshow", "bye"].includes(x.status) || Boolean(x.third) !== Boolean(m.third)) {
              throw new Error(`${this.nick(pid)} ya tiene partido jugado o BYE en esta ronda.`);
            }
            other = [x, s];
          }
        }
      }
      if (other) {
        other[0][other[1]] = old;
        clearMatch(other[0]);
      }
      m[slot] = pid;
      clearMatch(m);
    }

    _pairKey(a, b) {
      return a < b ? `${a}\0${b}` : `${b}\0${a}`;
    }

    _dupPairs(ph) {
      if (ph.type !== "table") return new Set();
      const limit = ph.double ? 2 : 1;
      const cnt = new Map();
      for (const m of ph.matches) {
        if (m.p1 && m.p2) {
          const k = this._pairKey(m.p1, m.p2);
          cnt.set(k, (cnt.get(k) || 0) + 1);
        }
      }
      const dups = new Set();
      for (const [k, v] of cnt.entries()) {
        if (v > limit) dups.add(k);
      }
      return dups;
    }

    _raiseNewDups(ph, before) {
      const after = this._dupPairs(ph);
      for (const k of after) {
        if (!before.has(k)) {
          const [a, b] = k.split("\0");
          throw new Error(
            `${this.nick(a)} vs ${this.nick(b)} ya está programado en esta fase. ` +
            "No se pueden repetir partidos entre jornadas (solo si la fase es de ida y vuelta)."
          );
        }
      }
    }

    editMatchPlayers(ph, m, p1, p2) {
      if (p1 === p2) throw new Error("Elige dos participantes distintos.");
      if (m.p1 === p1 && m.p2 === p2) return;
      const backup = deepClone(ph.matches);
      const before = this._dupPairs(ph);
      try {
        this.assignPlayer(ph, m, "p1", p1);
        this.assignPlayer(ph, m, "p2", p2);
        this._raiseNewDups(ph, before);
      } catch (e) {
        ph.matches = backup;
        throw e;
      }
    }

    addMatch(ph, rnd, p1, p2) {
      if (p1 === p2) throw new Error("Elige dos participantes distintos.");
      const before = this._dupPairs(ph);
      const pos = ph.matches.filter((x) => x.round === rnd).length;
      const dated = ph.matches.find((x) => x.round === rnd && x.date);
      const m = mkMatch(rnd, pos, p1, p2, dated ? dated.date : "");
      ph.matches.push(m);
      try {
        this._raiseNewDups(ph, before);
      } catch (e) {
        const idx = ph.matches.indexOf(m);
        if (idx >= 0) ph.matches.splice(idx, 1);
        throw e;
      }
      this._sort(ph);
      return m;
    }

    deleteMatch(ph, m) {
      if (m.status === "played" || m.status === "noshow") {
        throw new Error("Primero limpia el resultado del partido.");
      }
      ph.matches = ph.matches.filter((x) => x !== m);
    }

    _sort(ph) {
      ph.matches.sort((a, b) => (a.round - b.round) || (Number(Boolean(a.third)) - Number(Boolean(b.third))) || (a.pos - b.pos));
    }

    _renumber(ph) {
      this._sort(ph);
      const cnt = new Map();
      for (const m of ph.matches) {
        if (ph.type === "table") {
          const p = cnt.get(m.round) || 0;
          m.pos = p;
          cnt.set(m.round, p + 1);
        }
      }
    }

    resting(ph, rnd) {
      if (ph.type !== "table" || ph.players.length % 2 === 0) return [];
      const busy = new Set();
      for (const m of ph.matches) {
        if (m.round === rnd) {
          busy.add(m.p1);
          busy.add(m.p2);
        }
      }
      return ph.players.filter((pid) => !busy.has(pid));
    }

    _roundDates(ph) {
      const out = {};
      for (const m of ph.matches) {
        if (m.date && out[m.round] === undefined) {
          out[m.round] = m.date;
        }
      }
      return out;
    }

    reshuffle(ph) {
      if (ph.type === "bracket") {
        if (ph.matches.some((m) => m.status === "played" || m.status === "noshow")) {
          throw new Error("La llave ya tiene resultados; no se puede re-sortear.");
        }
        const dates = {};
        for (const m of ph.matches) {
          dates[`${m.round}:${m.pos}:${Boolean(m.third)}`] = m.date;
        }
        const ids = shuffleArray(listCopy(ph.players));
        const res = buildBracket(ids, Boolean(ph.third_place));
        for (const m of res.matches) {
          m.date = dates[`${m.round}:${m.pos}:${Boolean(m.third)}`] || "";
        }
        ph.matches = res.matches;
        this._resolveByes(ph);
        return;
      }
      this._repack(ph);
    }

    _pack(items, occ, rStart, rEnd, limitMs = 700) {
      const n = items.length;
      let best = null, bestLast = null;
      const t0 = Date.now();
      let tries = 0;
      while (true) {
        tries++;
        const rem = new Set();
        for (let i = 0; i < n; i++) rem.add(i);
        const assign = new Array(n).fill(null);
        let r = rStart;
        while (rem.size > 0 && r <= rEnd + n + 10) {
          const busy = new Set(occ[r] || []);
          const deg = {};
          for (const i of rem) {
            const it = items[i];
            deg[it.a] = (deg[it.a] || 0) + 1;
            deg[it.b] = (deg[it.b] || 0) + 1;
          }
          const cand = [];
          for (const i of rem) {
            const it = items[i];
            if (r < it.min) continue;
            const d = it.dep;
            if (d !== null && (assign[d] === null || assign[d] >= r)) continue;
            cand.push([-(deg[it.a] + deg[it.b]) - Math.random(), i]);
          }
          cand.sort((x, y) => x[0] - y[0]);
          for (const [, i] of cand) {
            const it = items[i];
            if (busy.has(it.a) || busy.has(it.b)) continue;
            busy.add(it.a);
            busy.add(it.b);
            assign[i] = r;
            rem.delete(i);
          }
          r++;
        }
        const remSorted = Array.from(rem).sort((a, b) => a - b);
        for (const i of remSorted) {
          assign[i] = r;
          r++;
        }
        const last = assign.length ? Math.max(...assign) : rStart;
        if (best === null || last < bestLast) {
          best = assign;
          bestLast = last;
        }
        if (bestLast <= rEnd || tries >= 150 || Date.now() - t0 > limitMs) {
          return best;
        }
      }
    }

    _repack(ph, newPairs = []) {
      const allm = ph.matches;
      const pending = allm.filter((m) => m.status === "pending");
      const fixed = allm.filter((m) => m.status !== "pending");
      if (!pending.length && !newPairs.length) {
        throw new Error("No hay partidos pendientes que re-sortear.");
      }
      const rEnd = allm.reduce((mx, m) => Math.max(mx, m.round), 0);
      const rStart = pending.length
        ? pending.reduce((mn, m) => Math.min(mn, m.round), Infinity)
        : rEnd + 1;

      const occ = {};
      for (const m of fixed) {
        if (!occ[m.round]) occ[m.round] = new Set();
        occ[m.round].add(m.p1);
        occ[m.round].add(m.p2);
      }

      const slots = {};
      for (const m of pending) {
        if (m.date) {
          if (!slots[m.round]) slots[m.round] = [];
          slots[m.round].push(m.date);
        }
      }
      for (const r of Object.keys(slots)) slots[r].sort();
      const rdate = this._roundDates(ph);

      const hist = new Map();
      const sortedAll = listCopy(allm).sort((a, b) => (a.round - b.round) || (a.pos - b.pos));
      for (const m of sortedAll) {
        const k = this._pairKey(m.p1, m.p2);
        if (!hist.has(k)) hist.set(k, []);
        hist.get(k).push(m);
      }

      const items = [];
      const sortedPending = listCopy(pending).sort((a, b) => (a.round - b.round) || (a.pos - b.pos));
      const objIndex = new Map();
      for (const m of sortedPending) {
        const it = { obj: m, a: m.p1, b: m.p2, depObj: null, dep: null, min: rStart };
        const h = hist.get(this._pairKey(m.p1, m.p2));
        const k = h.indexOf(m);
        if (k > 0) {
          const prev = h[k - 1];
          if (prev.status !== "pending") {
            it.min = Math.max(it.min, prev.round + 1);
          } else {
            it.depObj = prev;
          }
        }
        objIndex.set(m, items.length);
        items.push(it);
      }
      for (const it of items) {
        if (it.depObj !== null) it.dep = objIndex.get(it.depObj);
      }

      const groups = new Map();
      for (const [a, b, g] of newPairs) {
        items.push({ obj: null, a, b, depObj: null, dep: groups.has(g) ? groups.get(g) : null, min: rStart });
        groups.set(g, items.length - 1);
      }

      const assign = this._pack(items, occ, rStart, rEnd);

      const dated = Object.entries(rdate)
        .map(([r, d]) => [Number(r), parseDate(d)])
        .filter(([, d]) => d !== null)
        .sort((a, b) => a[0] - b[0]);

      let stepMs = 7 * 86400000;
      if (dated.length >= 2 && dated[dated.length - 1][1] > dated[dated.length - 2][1]) {
        const dDiff = dated[dated.length - 1][1].getTime() - dated[dated.length - 2][1].getTime();
        const rDiff = Math.max(1, dated[dated.length - 1][0] - dated[dated.length - 2][0]);
        stepMs = dDiff / rDiff;
      }

      const byRound = new Map();
      assign.forEach((r, i) => {
        if (!byRound.has(r)) byRound.set(r, []);
        byRound.get(r).push(i);
      });

      const newList = [];
      const sortedRounds = Array.from(byRound.keys()).sort((a, b) => a - b);
      for (const r of sortedRounds) {
        const idxs = byRound.get(r);
        shuffleArray(idxs);
        let sl = slots[r] ? listCopy(slots[r]) : [];
        if (!sl.length) {
          if (rdate[r]) {
            sl = [rdate[r]];
          } else if (dated.length) {
            const lastDated = dated[dated.length - 1];
            sl = [fmtDate(new Date(lastDated[1].getTime() + stepMs * (r - lastDated[0])))];
          }
        }
        idxs.forEach((i, j) => {
          let date = "";
          if (j < sl.length) {
            date = sl[j];
          } else if (sl.length) {
            const baseD = parseDate(sl[sl.length - 1]);
            if (baseD) date = fmtDate(addMinutes(baseD, 20 * (j - sl.length + 1)));
          }
          const it = items[i];
          if (it.obj !== null) {
            it.obj.round = r;
            it.obj.date = date;
            newList.push(it.obj);
          } else {
            newList.push(mkMatch(r, 0, it.a, it.b, date));
          }
        });
      }
      ph.matches = fixed.concat(newList);
      this._renumber(ph);
      const maxAssign = assign.length ? Math.max(...assign) : rEnd;
      return maxAssign > rEnd ? maxAssign - rEnd : 0;
    }

    addPlayerToPhase(ph, pid) {
      if (ph.players.includes(pid)) throw new Error("Ya está en esa fase.");
      if (ph.type === "table") {
        const others = shuffleArray(listCopy(ph.players));
        const legs = ph.double ? 2 : 1;
        const newPairs = [];
        for (const o of others) {
          const firstHome = Math.random() < 0.5;
          for (let leg = 0; leg < legs; leg++) {
            const home = (leg === 0) === firstHome;
            newPairs.push(home ? [pid, o, o] : [o, pid, o]);
          }
        }
        const extra = this._repack(ph, newPairs);
        ph.players.push(pid);
        if (extra) {
          return (
            `Se acomodaron los ${newPairs.length} partidos de ${this.nick(pid)} en las jornadas que ` +
            `quedaban y se agregaron ${extra} jornada(s) al final, porque debe jugar contra todos ` +
            "y no cabía en las restantes. Los partidos pendientes se reacomodaron; los jugados no cambian."
          );
        }
        return (
          `Se acomodaron los ${newPairs.length} partidos de ${this.nick(pid)} dentro de las ` +
          "jornadas existentes. Los partidos pendientes se reacomodaron; los jugados no cambian."
        );
      }

      const R = this.bracketRounds(ph);
      for (const m of ph.matches) {
        if (m.round === 1 && m.status === "bye") {
          const nxt = R > 1 ? this.find(ph, 2, Math.floor(m.pos / 2)) : null;
          if (nxt && nxt.status !== "pending") continue;
          const slot = m.p2 === BYE ? "p2" : "p1";
          m[slot] = pid;
          m.status = "pending";
          this._propagate(ph, m);
          ph.players.push(pid);
          return `${this.nick(pid)} ocupó un lugar libre (BYE) de la primera ronda.`;
        }
      }
      throw new Error(
        "La llave no tiene lugares libres (BYE) en la primera ronda. El participante podrá entrar en la siguiente fase."
      );
    }

    // ---- fechas -----------------------------------------------------------
    schedulePhase(ph, start, daysBetween = 7, minutesBetween = 20, tables = 1, onlyPending = true) {
      const rounds = Array.from(new Set(ph.matches.map((m) => m.round))).sort((a, b) => a - b);
      rounds.forEach((r, idx) => {
        const base = addDays(start, daysBetween * idx);
        const ms = ph.matches
          .filter((m) => m.round === r)
          .sort((a, b) => (Number(Boolean(a.third)) - Number(Boolean(b.third))) || (a.pos - b.pos));
        let k = 0;
        for (const m of ms) {
          if (m.status === "bye") continue;
          if (onlyPending && (m.status === "played" || m.status === "noshow")) continue;
          m.date = fmtDate(addMinutes(base, minutesBetween * Math.floor(k / Math.max(1, tables))));
          k++;
        }
      });
    }

    shiftDates(ph, days = 0, minutes = 0, onlyPending = true) {
      let n = 0;
      for (const m of ph.matches) {
        const d = parseDate(m.date);
        if (!d || (onlyPending && (m.status === "played" || m.status === "noshow"))) continue;
        m.date = fmtDate(addMinutes(addDays(d, days), minutes));
        n++;
      }
      return n;
    }

    progress(ph) {
      const real = ph.matches.filter((m) => m.status !== "bye");
      const done = real.filter((m) => m.status === "played" || m.status === "noshow").length;
      return [done, real.length];
    }

    // ---- tabla de posiciones ----------------------------------------------
    standings(ph = null, includeBrackets = false) {
      const phases = ph
        ? [ph]
        : this.phases.filter((p) => includeBrackets || p.type === "table");
      const ids = ph ? ph.players : this.players.map((p) => p.id);
      const rows = {};
      for (const pid of ids) {
        rows[pid] = { pid, pj: 0, g: 0, p: 0, np: 0, pf: 0, pc: 0, pts: 0 };
      }
      for (const phase of phases) {
        for (const m of phase.matches) {
          const a = m.p1, b = m.p2;
          if ((m.status !== "played" && m.status !== "noshow") || !rows[a] || !rows[b]) continue;
          const ra = rows[a], rb = rows[b];
          if (m.status === "played") {
            ra.pj++; rb.pj++;
            ra.pf += m.s1; ra.pc += m.s2;
            rb.pf += m.s2; rb.pc += m.s1;
            const [win, lose] = m.s1 > m.s2 ? [ra, rb] : [rb, ra];
            win.g++; win.pts += PTS_WIN;
            lose.p++; lose.pts += PTS_LOSS;
          } else {
            const ab = m.absent;
            if (ab === "p1" || ab === "both") { ra.np++; ra.pts += PTS_NOSHOW; }
            if (ab === "p2" || ab === "both") { rb.np++; rb.pts += PTS_NOSHOW; }
            if (ab === "p1") { rb.pj++; rb.g++; rb.pts += PTS_WIN; }
            else if (ab === "p2") { ra.pj++; ra.g++; ra.pts += PTS_WIN; }
          }
        }
      }
      const out = Object.values(rows);
      for (const r of out) r.dif = r.pf - r.pc;
      out.sort((a, b) =>
        (b.pts - a.pts) ||
        (b.pf - a.pf) ||
        (b.dif - a.dif) ||
        this.nick(a.pid).toLowerCase().localeCompare(this.nick(b.pid).toLowerCase())
      );
      out.forEach((r, idx) => { r.pos = idx + 1; });
      return out;
    }
  }

  // --------------------------------------------------- almacenamiento local
  const INDEX_KEY = "pp_tournaments_index_v1";
  const ITEM_PREFIX = "pp_tournament_v1_";

  const Storage = {
    _readIndex() {
      try {
        const raw = localStorage.getItem(INDEX_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    },
    _writeIndex(ids) {
      localStorage.setItem(INDEX_KEY, JSON.stringify(Array.from(new Set(ids))));
    },
    saveTournament(t) {
      const ids = this._readIndex();
      if (!ids.includes(t.id)) {
        ids.unshift(t.id);
        this._writeIndex(ids);
      }
      const payload = t.toDict();
      payload._modified = Date.now();
      localStorage.setItem(ITEM_PREFIX + t.id, JSON.stringify(payload));
    },
    loadTournament(tid) {
      const raw = localStorage.getItem(ITEM_PREFIX + tid);
      if (!raw) throw new Error("No se encontró el torneo guardado.");
      return Tournament.fromDict(JSON.parse(raw));
    },
    deleteTournament(tid) {
      localStorage.removeItem(ITEM_PREFIX + tid);
      const ids = this._readIndex().filter((id) => id !== tid);
      this._writeIndex(ids);
    },
    listTournaments() {
      const ids = this._readIndex();
      const items = [];
      for (const tid of ids) {
        try {
          const raw = localStorage.getItem(ITEM_PREFIX + tid);
          if (!raw) continue;
          const d = JSON.parse(raw);
          const real = [];
          for (const ph of d.phases || []) {
            for (const m of ph.matches || []) {
              if (m.status !== "bye") real.push(m);
            }
          }
          const done = real.filter((m) => m.status === "played" || m.status === "noshow").length;
          items.push({
            id: d.id || tid,
            name: d.name || "Torneo",
            players: (d.players || []).length,
            phases: (d.phases || []).length,
            done,
            total: real.length,
            modified: d._modified || 0
          });
        } catch {
          // ignora entradas corruptas
        }
      }
      items.sort((a, b) => b.modified - a.modified);
      return items;
    }
  };

  global.PPLogic = {
    MAX_PLAYERS,
    PTS_WIN,
    PTS_LOSS,
    PTS_NOSHOW,
    BYE,
    FILE_EXT,
    PALETTE,
    BUILTIN_SHIELDS,
    newId,
    parseDate,
    fmtDate,
    prettyDate,
    shortDate,
    hexToRgb,
    shieldSvg,
    shieldPolygonPoints,
    luminance,
    darkenHex,
    matchWinner,
    roundName,
    Tournament,
    Storage
  };
})(window);
