# -*- coding: utf-8 -*-
"""Lógica del gestor de torneos de ping pong (sin interfaz gráfica)."""
from __future__ import annotations

import base64
import copy
import datetime as dt
import io
import json
import math
import os
import random
import time
import uuid
from pathlib import Path

from PIL import Image, ImageDraw

# ----------------------------------------------------------------- constantes
MAX_PLAYERS = 50
PTS_WIN, PTS_LOSS, PTS_NOSHOW = 3, 1, 0
DATE_FMT = "%Y-%m-%d %H:%M"
BYE = "BYE"
FILE_EXT = ".pingpong"
STORE_DIR = Path.home() / "PingPongManager" / "torneos"

PALETTE = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#06b6d4",
           "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#84cc16", "#f43f5e"]
BUILTIN_SHIELDS = ["star", "bolt", "ball", "paddle", "crown", "diamond", "heart", "target"]


def new_id() -> str:
    return uuid.uuid4().hex[:10]


# ---------------------------------------------------------------------- fechas
def parse_date(s):
    if not s:
        return None
    try:
        return dt.datetime.strptime(str(s).strip(), DATE_FMT)
    except ValueError:
        return None


def fmt_date(d) -> str:
    return d.strftime(DATE_FMT) if d else ""


def pretty_date(s) -> str:
    d = parse_date(s)
    return d.strftime("%d/%m/%Y  %H:%M") if d else "Sin fecha"


# --------------------------------------------------------------------- escudos
_cache: dict = {}


def hex_to_rgb(h):
    h = (h or "#3b82f6").lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _luminance(rgb):
    r, g, b = rgb
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255


def _darken(rgb, f=0.62):
    return tuple(int(c * f) for c in rgb)


def _shield_polygon(S, scale=1.0):
    pts = [(8, 8), (92, 8), (92, 48)]
    for i in range(1, 13):
        t = i / 12
        pts.append(((1 - t) ** 2 * 92 + 2 * (1 - t) * t * 88 + t * t * 50,
                    (1 - t) ** 2 * 48 + 2 * (1 - t) * t * 78 + t * t * 96))
    for i in range(1, 13):
        t = i / 12
        pts.append(((1 - t) ** 2 * 50 + 2 * (1 - t) * t * 12 + t * t * 8,
                    (1 - t) ** 2 * 96 + 2 * (1 - t) * t * 78 + t * t * 48))
    cx, cy = 50, 52
    return [((cx + (x - cx) * scale) * S / 100, (cy + (y - cy) * scale) * S / 100) for x, y in pts]


def _symbol(d, key, S, fg, bg):
    def P(pts):
        return [(x * S / 100, y * S / 100) for x, y in pts]

    if key == "star":
        pts = []
        for i in range(10):
            ang = -math.pi / 2 + i * math.pi / 5
            r = 27 if i % 2 == 0 else 11.5
            pts.append((50 + r * math.cos(ang), 47 + r * math.sin(ang)))
        d.polygon(P(pts), fill=fg)
    elif key == "bolt":
        d.polygon(P([(56, 20), (34, 52), (48, 52), (42, 76), (66, 40), (52, 40)]), fill=fg)
    elif key == "ball":
        d.ellipse(P([(30, 26), (70, 66)]), fill=fg)
        d.ellipse(P([(40, 35), (47, 42)]), fill=bg)
    elif key == "paddle":
        d.ellipse(P([(30, 22), (68, 60)]), fill=fg)
        d.polygon(P([(55, 58), (63, 64), (50, 80), (43, 74)]), fill=fg)
    elif key == "crown":
        d.polygon(P([(26, 68), (26, 32), (39, 50), (50, 28), (61, 50), (74, 32), (74, 68)]), fill=fg)
    elif key == "diamond":
        d.polygon(P([(50, 22), (74, 46), (50, 74), (26, 46)]), fill=fg)
    elif key == "heart":
        d.ellipse(P([(28, 28), (52, 52)]), fill=fg)
        d.ellipse(P([(48, 28), (72, 52)]), fill=fg)
        d.polygon(P([(30, 46), (70, 46), (50, 74)]), fill=fg)
    elif key == "target":
        d.ellipse(P([(26, 22), (74, 70)]), fill=fg)
        d.ellipse(P([(36, 32), (64, 60)]), fill=bg)
        d.ellipse(P([(44, 40), (56, 52)]), fill=fg)


def make_shield_image(shield: str, color: str, size: int = 64) -> Image.Image:
    """Devuelve una imagen RGBA del escudo (predefinido o personalizado)."""
    key = (shield, color, size)
    if key in _cache:
        return _cache[key]
    S = size * 4
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rgb = hex_to_rgb(color)
    d = ImageDraw.Draw(img)
    if shield and shield.startswith("custom:"):
        try:
            src = Image.open(io.BytesIO(base64.b64decode(shield[7:]))).convert("RGBA")
            d.ellipse((0, 0, S - 1, S - 1), fill=rgb + (255,))
            inner = int(S * 0.86)
            off = (S - inner) // 2
            src = src.resize((inner, inner), Image.LANCZOS)
            white = Image.new("RGBA", src.size, (255, 255, 255, 255))
            white.alpha_composite(src)
            mask = Image.new("L", (inner, inner), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, inner - 1, inner - 1), fill=255)
            img.paste(white, (off, off), mask)
        except Exception:
            d.ellipse((0, 0, S - 1, S - 1), fill=rgb + (255,))
    else:
        name = (shield or "builtin:star").split(":", 1)[-1]
        d.polygon(_shield_polygon(S, 1.0), fill=_darken(rgb) + (255,))
        d.polygon(_shield_polygon(S, 0.86), fill=rgb + (255,))
        fg = (255, 255, 255, 255) if _luminance(rgb) < 0.68 else (31, 41, 55, 255)
        if name != "blank":
            _symbol(d, name, S, fg, rgb + (255,))
    out = img.resize((size, size), Image.LANCZOS)
    _cache[key] = out
    return out


def encode_image_file(path: str, max_side: int = 160) -> str:
    """Lee una imagen del disco y la devuelve como 'custom:<base64 png>'."""
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    m = min(w, h)
    left, top = (w - m) // 2, (h - m) // 2
    im = im.crop((left, top, left + m, top + m)).resize((max_side, max_side), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return "custom:" + base64.b64encode(buf.getvalue()).decode("ascii")


# --------------------------------------------------------------------- partidos
def _mk(rnd, pos, p1, p2, date=""):
    return {"id": new_id(), "round": rnd, "pos": pos, "p1": p1, "p2": p2,
            "s1": None, "s2": None, "status": "pending", "absent": "",
            "date": date, "third": False}


def _clear(m):
    m.update(status="pending", s1=None, s2=None, absent="")


def match_winner(m):
    """1 / 2 = gana jugador 1 / 2; 0 = empate; None = sin ganador definido."""
    st = m["status"]
    if st == "bye":
        return 1 if m["p2"] == BYE else 2
    if st == "noshow":
        return {"p1": 2, "p2": 1}.get(m["absent"])
    if st == "played":
        if m["s1"] > m["s2"]:
            return 1
        if m["s2"] > m["s1"]:
            return 2
        return 0
    return None


def round_robin(ids, double=False):
    """Todos contra todos (método del círculo). Devuelve lista de jornadas."""
    arr = list(ids)
    if len(arr) % 2:
        arr.append(None)
    n = len(arr)
    rounds = []
    for r in range(n - 1):
        pairs = []
        for i in range(n // 2):
            a, b = arr[i], arr[n - 1 - i]
            if a is not None and b is not None:
                pairs.append((a, b) if (r + i) % 2 == 0 else (b, a))
        random.shuffle(pairs)
        rounds.append(pairs)
        arr = [arr[0]] + [arr[-1]] + arr[1:-1]
    if double:
        rounds += [[(b, a) for a, b in rp] for rp in rounds]
    return rounds


def seed_order(size):
    order = [1]
    while len(order) < size:
        m = len(order) * 2 + 1
        order = [x for s in order for x in (s, m - s)]
    return order


def build_bracket(ids, third_place=False):
    n = len(ids)
    if n < 2:
        raise ValueError("Se necesitan al menos 2 participantes")
    size = 1
    while size < n:
        size *= 2
    R = int(math.log2(size))
    seeds = [ids[s - 1] if s <= n else BYE for s in seed_order(size)]
    matches = [_mk(1, i, seeds[2 * i], seeds[2 * i + 1]) for i in range(size // 2)]
    for r in range(2, R + 1):
        for i in range(size >> r):
            matches.append(_mk(r, i, None, None))
    if third_place and R >= 2:
        m = _mk(R, 1, None, None)
        m["third"] = True
        matches.append(m)
    return matches, R


def round_name(r, R):
    return {0: "Final", 1: "Semifinal", 2: "Cuartos de final", 3: "Octavos de final"}.get(R - r, f"Ronda {r}")


# ---------------------------------------------------------------------- torneo
class Tournament:
    def __init__(self, name="Nuevo torneo"):
        self.id = new_id()
        self.name = name
        self.created = dt.datetime.now().strftime(DATE_FMT)
        self.players: list = []
        self.phases: list = []

    # ---- persistencia -------------------------------------------------------
    def to_dict(self):
        return {"app": "PingPongManager", "version": 1, "id": self.id, "name": self.name,
                "created": self.created, "players": self.players, "phases": self.phases}

    @classmethod
    def from_dict(cls, d, regenerate_id=False):
        if not isinstance(d, dict) or d.get("app") != "PingPongManager":
            raise ValueError("El archivo no es un torneo de PingPong Manager.")
        t = cls(d.get("name") or "Torneo")
        t.id = new_id() if regenerate_id else (d.get("id") or new_id())
        t.created = d.get("created") or t.created
        for p in d.get("players", []):
            name = p.get("name") or p.get("nick") or "Jugador"
            t.players.append({"id": p.get("id") or new_id(), "name": name,
                              "nick": p.get("nick") or name, "color": p.get("color") or PALETTE[0],
                              "shield": p.get("shield") or "builtin:star"})
        for ph in d.get("phases", []):
            ph.setdefault("id", new_id())
            ph.setdefault("name", "Fase")
            ph.setdefault("type", "table")
            ph.setdefault("players", [])
            ph.setdefault("matches", [])
            for m in ph["matches"]:
                m.setdefault("id", new_id())
                m.setdefault("status", "pending")
                m.setdefault("absent", "")
                m.setdefault("date", "")
                m.setdefault("third", False)
                m.setdefault("s1", None)
                m.setdefault("s2", None)
            t.phases.append(ph)
        return t

    def save(self):
        STORE_DIR.mkdir(parents=True, exist_ok=True)
        path = STORE_DIR / f"{self.id}.json"
        tmp = path.with_suffix(".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.to_dict(), f, ensure_ascii=False)
        os.replace(tmp, path)

    @classmethod
    def load(cls, tid):
        with open(STORE_DIR / f"{tid}.json", "r", encoding="utf-8") as f:
            return cls.from_dict(json.load(f))

    @staticmethod
    def delete(tid):
        try:
            (STORE_DIR / f"{tid}.json").unlink()
        except FileNotFoundError:
            pass

    def export_to(self, path):
        with open(path, "w", encoding="utf-8") as f:
            json.dump(self.to_dict(), f, ensure_ascii=False, indent=1)

    @classmethod
    def import_file(cls, path):
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return cls.from_dict(data, regenerate_id=True)

    # ---- participantes -------------------------------------------------------
    def player(self, pid):
        return next((p for p in self.players if p["id"] == pid), None)

    def nick(self, pid):
        if pid == BYE:
            return "BYE"
        p = self.player(pid)
        return (p["nick"] or p["name"]) if p else "Por definir"

    def add_player(self, name, nick, color, shield):
        if len(self.players) >= MAX_PLAYERS:
            raise ValueError(f"Máximo {MAX_PLAYERS} participantes.")
        name = name.strip()
        p = {"id": new_id(), "name": name, "nick": (nick or "").strip() or name.split(" ")[0],
             "color": color, "shield": shield}
        self.players.append(p)
        return p

    def update_player(self, pid, name, nick, color, shield):
        p = self.player(pid)
        p.update(name=name.strip(), nick=(nick or "").strip() or name.strip().split(" ")[0],
                 color=color, shield=shield)

    def can_remove_player(self, pid):
        return not any(pid in (m["p1"], m["p2"]) and m["status"] in ("played", "noshow")
                       for ph in self.phases for m in ph["matches"])

    def remove_player(self, pid):
        if not self.can_remove_player(pid):
            raise ValueError("Ya tiene partidos registrados; no se puede eliminar.")
        for ph in self.phases:
            if ph["type"] == "bracket" and any(pid in (m["p1"], m["p2"]) for m in ph["matches"]):
                raise ValueError("Está dentro de una llave. Reemplázalo editando su partido, "
                                 "o elimina la fase, antes de borrarlo.")
        for ph in self.phases:
            ph["matches"] = [m for m in ph["matches"] if pid not in (m["p1"], m["p2"])]
            if pid in ph["players"]:
                ph["players"].remove(pid)
        self.players = [p for p in self.players if p["id"] != pid]

    # ---- fases ---------------------------------------------------------------
    def get_phase(self, phid):
        return next((p for p in self.phases if p["id"] == phid), None)

    def _unique_name(self, name, ignore=None):
        base = (name or "Fase").strip() or "Fase"
        names = {p["name"] for p in self.phases if p is not ignore}
        n, cand = 2, base
        while cand in names:
            cand = f"{base} ({n})"
            n += 1
        return cand

    def rename_phase(self, ph, name):
        ph["name"] = self._unique_name(name, ignore=ph)

    def create_phase(self, name, ptype, ids, double=False, third_place=False, shuffle=True):
        ids = list(ids)
        if len(ids) < 2:
            raise ValueError("Se necesitan al menos 2 participantes.")
        if shuffle:
            random.shuffle(ids)
        ph = {"id": new_id(), "name": self._unique_name(name), "type": ptype,
              "players": list(ids), "double": bool(double),
              "third_place": bool(third_place), "matches": []}
        if ptype == "table":
            for r, pairs in enumerate(round_robin(ids, double), 1):
                for i, (a, b) in enumerate(pairs):
                    ph["matches"].append(_mk(r, i, a, b))
        else:
            ph["matches"], _ = build_bracket(ids, third_place)
            self._resolve_byes(ph)
        self.phases.append(ph)
        return ph

    def _resolve_byes(self, ph):
        for m in ph["matches"]:
            if m["round"] == 1 and BYE in (m["p1"], m["p2"]):
                m["status"] = "bye"
                self._propagate(ph, m)

    def delete_phase(self, ph):
        self.phases = [p for p in self.phases if p is not ph]

    def top_ids(self, source, n):
        if source == "all":
            return [p["id"] for p in self.players]
        if source == "general":
            rows = self.standings(None)
        else:
            rows = self.standings(self.get_phase(source))
        return [r["pid"] for r in rows[:n]]

    # ---- llaves --------------------------------------------------------------
    def find(self, ph, r, pos, third=False):
        for m in ph["matches"]:
            if m["round"] == r and m["pos"] == pos and bool(m.get("third")) == third:
                return m
        return None

    def bracket_rounds(self, ph):
        return max((m["round"] for m in ph["matches"]), default=0)

    def bracket_finished(self, ph):
        R = self.bracket_rounds(ph)
        f = self.find(ph, R, 0)
        return bool(f and f["status"] in ("played", "noshow"))

    def _set_slot(self, ph, m, slot, pid):
        if m[slot] != pid:
            m[slot] = pid
            if m["status"] != "pending":
                _clear(m)
                self._propagate(ph, m)

    def _propagate(self, ph, m):
        if ph["type"] != "bracket" or m.get("third"):
            return
        R = self.bracket_rounds(ph)
        w = match_winner(m)
        wid = m["p1"] if w == 1 else m["p2"] if w == 2 else None
        lid = m["p2"] if w == 1 else m["p1"] if w == 2 else None
        if lid == BYE:
            lid = None
        r, pos = m["round"], m["pos"]
        if r < R:
            nxt = self.find(ph, r + 1, pos // 2)
            slot = "p1" if pos % 2 == 0 else "p2"
            if nxt:
                self._set_slot(ph, nxt, slot, wid)
            if r == R - 1 and ph.get("third_place"):
                th = self.find(ph, R, 1, third=True)
                if th:
                    self._set_slot(ph, th, slot, lid)

    def affects_results(self, ph, m):
        """True si cambiar este partido borraría resultados de rondas posteriores."""
        if ph["type"] != "bracket" or m.get("third"):
            return False
        R = self.bracket_rounds(ph)
        if m["round"] >= R:
            return False
        nxt = self.find(ph, m["round"] + 1, m["pos"] // 2)
        return bool(nxt and nxt["status"] != "pending")

    # ---- resultados ----------------------------------------------------------
    def set_result(self, ph, m, status, s1=None, s2=None, absent=""):
        if status == "pending":
            _clear(m)
        else:
            if m["p1"] in (None, BYE) or m["p2"] in (None, BYE):
                raise ValueError("Todavía no están definidos los dos jugadores.")
            if status == "played":
                try:
                    s1, s2 = int(s1), int(s2)
                except (TypeError, ValueError):
                    raise ValueError("Escribe los dos marcadores como números enteros.")
                if s1 < 0 or s2 < 0:
                    raise ValueError("Los puntos no pueden ser negativos.")
                if s1 == s2:
                    raise ValueError("En ping pong no hay empates: los marcadores deben ser distintos.")
                m.update(status="played", s1=s1, s2=s2, absent="")
            elif status == "noshow":
                if absent not in ("p1", "p2", "both"):
                    raise ValueError("Indica quién no se presentó.")
                if absent == "both" and ph["type"] == "bracket":
                    raise ValueError("En llaves alguien tiene que avanzar: no puede faltar ambos.")
                m.update(status="noshow", s1=0, s2=0, absent=absent)
        self._propagate(ph, m)

    def set_date(self, m, date):
        m["date"] = date or ""

    # ---- emparejamientos intercambiables ------------------------------------
    def assign_player(self, ph, m, slot, pid):
        old = m[slot]
        if old == pid:
            return
        other = None
        for x in ph["matches"]:
            if x is m or x["round"] != m["round"]:
                continue
            for s in ("p1", "p2"):
                if x[s] == pid:
                    if x["status"] in ("played", "noshow", "bye") or x.get("third") != m.get("third"):
                        raise ValueError(f"{self.nick(pid)} ya tiene partido jugado o BYE en esta ronda.")
                    other = (x, s)
        if other:
            other[0][other[1]] = old
            _clear(other[0])
        m[slot] = pid
        _clear(m)

    def edit_match_players(self, ph, m, p1, p2):
        if p1 == p2:
            raise ValueError("Elige dos participantes distintos.")
        if (m["p1"], m["p2"]) == (p1, p2):
            return
        backup = copy.deepcopy(ph["matches"])
        before = self._dup_pairs(ph)
        try:
            self.assign_player(ph, m, "p1", p1)
            self.assign_player(ph, m, "p2", p2)
            self._raise_new_dups(ph, before)
        except ValueError:
            ph["matches"][:] = backup
            raise

    def _dup_pairs(self, ph):
        """Parejas que juegan más veces de las permitidas (1; 2 si es ida y vuelta)."""
        if ph["type"] != "table":
            return set()
        limit = 2 if ph.get("double") else 1
        cnt = {}
        for m in ph["matches"]:
            if m["p1"] and m["p2"]:
                k = frozenset((m["p1"], m["p2"]))
                cnt[k] = cnt.get(k, 0) + 1
        return {k for k, v in cnt.items() if v > limit}

    def _raise_new_dups(self, ph, before):
        new = self._dup_pairs(ph) - before
        if new:
            a, b = tuple(next(iter(new)))
            raise ValueError(f"{self.nick(a)} vs {self.nick(b)} ya está programado en esta fase. "
                             "No se pueden repetir partidos entre jornadas "
                             "(solo si la fase es de ida y vuelta).")

    def add_match(self, ph, rnd, p1, p2):
        if p1 == p2:
            raise ValueError("Elige dos participantes distintos.")
        before = self._dup_pairs(ph)
        pos = sum(1 for x in ph["matches"] if x["round"] == rnd)
        date = next((x["date"] for x in ph["matches"] if x["round"] == rnd and x["date"]), "")
        m = _mk(rnd, pos, p1, p2, date)
        ph["matches"].append(m)
        try:
            self._raise_new_dups(ph, before)
        except ValueError:
            ph["matches"].remove(m)
            raise
        self._sort(ph)
        return m

    def delete_match(self, ph, m):
        if m["status"] in ("played", "noshow"):
            raise ValueError("Primero limpia el resultado del partido.")
        ph["matches"] = [x for x in ph["matches"] if x is not m]

    def _sort(self, ph):
        ph["matches"].sort(key=lambda x: (x["round"], bool(x.get("third")), x["pos"]))

    def _renumber(self, ph):
        self._sort(ph)
        cnt = {}
        for m in ph["matches"]:
            if ph["type"] == "table":
                m["pos"] = cnt.get(m["round"], 0)
                cnt[m["round"]] = m["pos"] + 1

    def resting(self, ph, rnd):
        """Participantes que no juegan en la jornada (solo si la fase de tabla tiene número impar)."""
        if ph["type"] != "table" or len(ph["players"]) % 2 == 0:
            return []
        busy = set()
        for m in ph["matches"]:
            if m["round"] == rnd:
                busy.update([m["p1"], m["p2"]])
        return [pid for pid in ph["players"] if pid not in busy]

    def _round_dates(self, ph):
        out = {}
        for m in ph["matches"]:
            if m["date"] and m["round"] not in out:
                out[m["round"]] = m["date"]
        return out

    def reshuffle(self, ph):
        """Re-sortea los partidos pendientes (tabla) o toda la llave si no hay resultados."""
        if ph["type"] == "bracket":
            if any(m["status"] in ("played", "noshow") for m in ph["matches"]):
                raise ValueError("La llave ya tiene resultados; no se puede re-sortear.")
            dates = {(m["round"], m["pos"], bool(m.get("third"))): m["date"] for m in ph["matches"]}
            ids = list(ph["players"])
            random.shuffle(ids)
            matches, _ = build_bracket(ids, ph.get("third_place", False))
            for m in matches:
                m["date"] = dates.get((m["round"], m["pos"], bool(m.get("third"))), "")
            ph["matches"] = matches
            self._resolve_byes(ph)
            return
        self._repack(ph)

    # ---- reacomodo de partidos pendientes dentro de las jornadas ------------------
    def _pack(self, items, occ, r_start, r_end, limit_s=0.7):
        """Reparte los partidos en jornadas (nadie juega dos veces en la misma).
        Busca usar solo jornadas existentes (<= r_end); si no alcanza, agrega las mínimas."""
        n = len(items)
        best, best_last = None, None
        t0, tries = time.time(), 0
        while True:
            tries += 1
            rem = set(range(n))
            assign = [None] * n
            r = r_start
            while rem and r <= r_end + n + 10:
                busy = set(occ.get(r, ()))
                deg = {}
                for i in rem:
                    it = items[i]
                    deg[it["a"]] = deg.get(it["a"], 0) + 1
                    deg[it["b"]] = deg.get(it["b"], 0) + 1
                cand = []
                for i in rem:
                    it = items[i]
                    if r < it["min"]:
                        continue
                    d = it["dep"]
                    if d is not None and (assign[d] is None or assign[d] >= r):
                        continue
                    cand.append((-(deg[it["a"]] + deg[it["b"]]) - random.random(), i))
                cand.sort()
                for _, i in cand:
                    it = items[i]
                    if it["a"] in busy or it["b"] in busy:
                        continue
                    busy.update((it["a"], it["b"]))
                    assign[i] = r
                    rem.discard(i)
                r += 1
            for i in sorted(rem):          # respaldo: uno por jornada nueva
                assign[i] = r
                r += 1
            last = max(assign) if assign else r_start
            if best is None or last < best_last:
                best, best_last = assign, last
            if best_last <= r_end or tries >= 150 or time.time() - t0 > limit_s:
                return best

    def _repack(self, ph, new_pairs=()):
        """Re-acomoda los partidos pendientes (y los nuevos de new_pairs=[(a, b, grupo)])
        dentro de las jornadas que quedan. Los partidos jugados no se tocan."""
        allm = ph["matches"]
        pending = [m for m in allm if m["status"] == "pending"]
        fixed = [m for m in allm if m["status"] != "pending"]
        if not pending and not new_pairs:
            raise ValueError("No hay partidos pendientes que re-sortear.")
        r_end = max((m["round"] for m in allm), default=0)
        r_start = min((m["round"] for m in pending), default=r_end + 1)
        occ = {}
        for m in fixed:
            occ.setdefault(m["round"], set()).update([m["p1"], m["p2"]])
        slots = {}
        for m in pending:
            if m["date"]:
                slots.setdefault(m["round"], []).append(m["date"])
        for r in slots:
            slots[r].sort()
        rdate = self._round_dates(ph)

        hist = {}
        for m in sorted(allm, key=lambda x: (x["round"], x["pos"])):
            hist.setdefault(frozenset((m["p1"], m["p2"])), []).append(m)
        items = []
        for m in sorted(pending, key=lambda x: (x["round"], x["pos"])):
            it = {"obj": m, "a": m["p1"], "b": m["p2"], "dep": None, "min": r_start}
            h = hist[frozenset((m["p1"], m["p2"]))]
            k = next(i for i, x in enumerate(h) if x is m)
            if k > 0:
                prev = h[k - 1]
                if prev["status"] != "pending":
                    it["min"] = max(it["min"], prev["round"] + 1)
                else:
                    it["dep"] = prev
            items.append(it)
        index_of = {id(it["obj"]): i for i, it in enumerate(items)}
        for it in items:
            if it["dep"] is not None:
                it["dep"] = index_of[id(it["dep"])]
        groups = {}
        for a, b, g in new_pairs:
            items.append({"obj": None, "a": a, "b": b, "dep": groups.get(g), "min": r_start})
            groups[g] = len(items) - 1

        assign = self._pack(items, occ, r_start, r_end)

        # fechas: se reutilizan los horarios de cada jornada; las jornadas extra continúan el calendario
        dated = sorted((r, parse_date(d)) for r, d in rdate.items() if parse_date(d))
        step = dt.timedelta(days=7)
        if len(dated) >= 2 and dated[-1][1] > dated[-2][1]:
            step = (dated[-1][1] - dated[-2][1]) / max(1, dated[-1][0] - dated[-2][0])
        by_round = {}
        for i, r in enumerate(assign):
            by_round.setdefault(r, []).append(i)
        new_list = []
        for r in sorted(by_round):
            idxs = by_round[r]
            random.shuffle(idxs)
            sl = list(slots.get(r, []))
            if not sl:
                if r in rdate:
                    sl = [rdate[r]]
                elif dated:
                    sl = [fmt_date(dated[-1][1] + step * (r - dated[-1][0]))]
            for j, i in enumerate(idxs):
                if j < len(sl):
                    date = sl[j]
                elif sl:
                    date = fmt_date(parse_date(sl[-1]) + dt.timedelta(minutes=20 * (j - len(sl) + 1)))
                else:
                    date = ""
                it = items[i]
                if it["obj"] is not None:
                    m = it["obj"]
                    m["round"], m["date"] = r, date
                else:
                    m = _mk(r, 0, it["a"], it["b"], date)
                new_list.append(m)
        ph["matches"] = fixed + new_list
        self._renumber(ph)
        return max(assign) - r_end if assign and max(assign) > r_end else 0

    def add_player_to_phase(self, ph, pid):
        """Mete a un participante a una fase en curso. Devuelve un mensaje."""
        if pid in ph["players"]:
            raise ValueError("Ya está en esa fase.")
        if ph["type"] == "table":
            others = list(ph["players"])
            random.shuffle(others)
            legs = 2 if ph.get("double") else 1
            new_pairs = []
            for o in others:
                first_home = random.random() < 0.5
                for leg in range(legs):
                    home = (leg == 0) == first_home
                    new_pairs.append(((pid, o) if home else (o, pid)) + (o,))
            extra = self._repack(ph, new_pairs)
            ph["players"].append(pid)
            if extra:
                msg = (f"Se acomodaron los {len(new_pairs)} partidos de {self.nick(pid)} en las jornadas que "
                       f"quedaban y se agregaron {extra} jornada(s) al final, porque debe jugar contra todos "
                       "y no cabía en las restantes. Los partidos pendientes se reacomodaron; los jugados no cambian.")
            else:
                msg = (f"Se acomodaron los {len(new_pairs)} partidos de {self.nick(pid)} dentro de las "
                       "jornadas existentes. Los partidos pendientes se reacomodaron; los jugados no cambian.")
            return msg
        R = self.bracket_rounds(ph)
        for m in ph["matches"]:
            if m["round"] == 1 and m["status"] == "bye":
                nxt = self.find(ph, 2, m["pos"] // 2) if R > 1 else None
                if nxt and nxt["status"] != "pending":
                    continue
                slot = "p2" if m["p2"] == BYE else "p1"
                m[slot] = pid
                m["status"] = "pending"
                self._propagate(ph, m)
                ph["players"].append(pid)
                return f"{self.nick(pid)} ocupó un lugar libre (BYE) de la primera ronda."
        raise ValueError("La llave no tiene lugares libres (BYE) en la primera ronda. "
                         "El participante podrá entrar en la siguiente fase.")

    # ---- fechas ----------------------------------------------------------------
    def schedule_phase(self, ph, start, days_between=7, minutes_between=20, tables=1, only_pending=True):
        rounds = sorted({m["round"] for m in ph["matches"]})
        for idx, r in enumerate(rounds):
            base = start + dt.timedelta(days=days_between * idx)
            ms = sorted((m for m in ph["matches"] if m["round"] == r),
                        key=lambda m: (bool(m.get("third")), m["pos"]))
            k = 0
            for m in ms:
                if m["status"] == "bye":
                    continue
                if only_pending and m["status"] in ("played", "noshow"):
                    continue
                m["date"] = fmt_date(base + dt.timedelta(minutes=minutes_between * (k // max(1, tables))))
                k += 1

    def shift_dates(self, ph, days=0, minutes=0, only_pending=True):
        n = 0
        for m in ph["matches"]:
            d = parse_date(m["date"])
            if not d or (only_pending and m["status"] in ("played", "noshow")):
                continue
            m["date"] = fmt_date(d + dt.timedelta(days=days, minutes=minutes))
            n += 1
        return n

    def progress(self, ph):
        real = [m for m in ph["matches"] if m["status"] != "bye"]
        done = sum(1 for m in real if m["status"] in ("played", "noshow"))
        return done, len(real)

    # ---- tabla de posiciones -----------------------------------------------------
    def standings(self, ph=None, include_brackets=False):
        if ph:
            phases, ids = [ph], ph["players"]
        else:
            phases = [p for p in self.phases if include_brackets or p["type"] == "table"]
            ids = [p["id"] for p in self.players]
        rows = {pid: {"pid": pid, "pj": 0, "g": 0, "p": 0, "np": 0, "pf": 0, "pc": 0, "pts": 0}
                for pid in ids}
        for phase in phases:
            for m in phase["matches"]:
                a, b = m["p1"], m["p2"]
                if m["status"] not in ("played", "noshow") or a not in rows or b not in rows:
                    continue
                ra, rb = rows[a], rows[b]
                if m["status"] == "played":
                    ra["pj"] += 1
                    rb["pj"] += 1
                    ra["pf"] += m["s1"]
                    ra["pc"] += m["s2"]
                    rb["pf"] += m["s2"]
                    rb["pc"] += m["s1"]
                    win, lose = (ra, rb) if m["s1"] > m["s2"] else (rb, ra)
                    win["g"] += 1
                    win["pts"] += PTS_WIN
                    lose["p"] += 1
                    lose["pts"] += PTS_LOSS
                else:
                    ab = m["absent"]
                    if ab in ("p1", "both"):
                        ra["np"] += 1
                        ra["pts"] += PTS_NOSHOW
                    if ab in ("p2", "both"):
                        rb["np"] += 1
                        rb["pts"] += PTS_NOSHOW
                    if ab == "p1":
                        rb["pj"] += 1
                        rb["g"] += 1
                        rb["pts"] += PTS_WIN
                    elif ab == "p2":
                        ra["pj"] += 1
                        ra["g"] += 1
                        ra["pts"] += PTS_WIN
        out = list(rows.values())
        for r in out:
            r["dif"] = r["pf"] - r["pc"]
        # Puntos -> desempate por puntos a favor -> diferencia -> alfabético
        out.sort(key=lambda r: (-r["pts"], -r["pf"], -r["dif"], self.nick(r["pid"]).lower()))
        for i, r in enumerate(out, 1):
            r["pos"] = i
        return out


def list_tournaments():
    items = []
    if STORE_DIR.exists():
        for f in STORE_DIR.glob("*.json"):
            try:
                with open(f, "r", encoding="utf-8") as fh:
                    d = json.load(fh)
                real = [m for ph in d.get("phases", []) for m in ph.get("matches", [])
                        if m.get("status") != "bye"]
                done = sum(1 for m in real if m.get("status") in ("played", "noshow"))
                items.append({"id": d.get("id") or f.stem, "name": d.get("name", "Torneo"),
                              "players": len(d.get("players", [])), "phases": len(d.get("phases", [])),
                              "done": done, "total": len(real), "modified": f.stat().st_mtime})
            except Exception:
                continue
    items.sort(key=lambda x: -x["modified"])
    return items
