# -*- coding: utf-8 -*-
"""Dibujo compartido (tarjetas con borde degradado, píldoras) y exportación a imagen PNG."""
from __future__ import annotations

import datetime as dt

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

import logic as L

# --------------------------------------------------------------------- paleta
BG = (11, 11, 15)
PANEL = (23, 23, 29)
CARD = (29, 30, 37)
CARD2 = (42, 43, 51)
LINE = (44, 45, 54)
TEXT = (242, 243, 247)
MUTED = (140, 143, 156)
ACCENT = (31, 209, 165)
AMBER = (245, 176, 66)
RED = (224, 83, 61)
BLUE = (59, 134, 240)
GOLD = (245, 190, 60)
SILVER = (200, 205, 215)
BRONZE = (214, 136, 80)
GREY = (66, 68, 80)


def hexc(rgb):
    return "#%02x%02x%02x" % tuple(rgb)


# ---------------------------------------------------------------------- fuentes
_fonts = {}


def font(size, bold=False):
    k = (size, bold)
    if k in _fonts:
        return _fonts[k]
    names = (["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf", "LiberationSans-Bold.ttf"] if bold
             else ["segoeui.ttf", "arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf"])
    f = None
    for n in names:
        try:
            f = ImageFont.truetype(n, size)
            break
        except OSError:
            continue
    if f is None:
        try:
            f = ImageFont.load_default(size)
        except TypeError:
            f = ImageFont.load_default()
    _fonts[k] = f
    return f


def _tw(d, s, f):
    return d.textlength(s, font=f)


def fit(d, s, f, maxw):
    s = str(s)
    if _tw(d, s, f) <= maxw:
        return s
    while s and _tw(d, s + "…", f) > maxw:
        s = s[:-1]
    return s + "…"


# ------------------------------------------------------ tarjetas con degradado
_cards = {}
_LUT_A = [int(255 * max(0.0, (i / 255 - 0.40) / 0.60) ** 1.15) for i in range(256)]
_LUT_FAINT = [int(i * 0.20) for i in range(256)]


def card_image(w, h, color, radius=22, fill=CARD, ring=3, glow=0.20):
    """Tarjeta redondeada con borde que se desvanece en diagonal (estilo 'glow')."""
    w, h = max(8, int(w)), max(8, int(h))
    key = (w, h, tuple(color), radius, tuple(fill), ring, glow)
    if key in _cards:
        return _cards[key]
    S = 2
    W, H = w * S, h * S
    r = min(radius * S, H // 2, W // 2)
    shape = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shape).rounded_rectangle((0, 0, W - 1, H - 1), r, fill=255)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    img.paste(Image.new("RGBA", (W, H), tuple(fill) + (255,)), (0, 0), shape)

    hor = Image.linear_gradient("L").rotate(90).resize((W, H))
    ver = ImageOps.invert(Image.linear_gradient("L").resize((W, H)))
    a = ImageChops.add(hor, ver, scale=2).point(_LUT_A)

    if glow:
        g = ImageChops.multiply(a.point([int(i * glow) for i in range(256)]), shape)
        gl = Image.new("RGBA", (W, H), tuple(color) + (255,))
        gl.putalpha(g)
        img.alpha_composite(gl)

    ringm = Image.new("L", (W, H), 0)
    ImageDraw.Draw(ringm).rounded_rectangle((0, 0, W - 1, H - 1), r, outline=255, width=ring * S)
    ring_a = ImageChops.lighter(ImageChops.multiply(ringm, a), ringm.point(_LUT_FAINT))
    col = Image.new("RGBA", (W, H), tuple(color) + (255,))
    col.putalpha(ring_a)
    img.alpha_composite(col)
    out = img.resize((w, h), Image.LANCZOS)
    if len(_cards) > 600:
        _cards.clear()
    _cards[key] = out
    return out


_pills = {}


def pill_image(w, h, fill):
    key = (int(w), int(h), tuple(fill))
    if key not in _pills:
        S = 3
        im = Image.new("RGBA", (key[0] * S, key[1] * S), (0, 0, 0, 0))
        ImageDraw.Draw(im).rounded_rectangle((0, 0, key[0] * S - 1, key[1] * S - 1), key[1] * S // 2,
                                             fill=tuple(fill) + (255,))
        _pills[key] = im.resize((key[0], key[1]), Image.LANCZOS)
    return _pills[key]


def _paste(img, sub, xy):
    img.paste(sub, (int(xy[0]), int(xy[1])), sub)


def _shield(t, pid, size):
    p = t.player(pid)
    if not p:
        return L.make_shield_image("builtin:blank", "#475569", size)
    return L.make_shield_image(p["shield"], p["color"], size)


# ------------------------------------------------------- tabla de posiciones
STAT_COLS = [("PJ", "pj"), ("G", "g"), ("P", "p"), ("NP", "np"), ("PF", "pf"), ("PC", "pc"),
             ("DIF", "dif"), ("PTS", "pts")]


def _frame(W, H, title, subtitle):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((12, 12, W - 13, H - 13), radius=30, fill=PANEL)
    x0, x1 = 12 + 30, W - 12 - 30
    d.text((x0, 38), fit(d, title, font(28, True), x1 - x0 - 190), font=font(28, True), fill=TEXT, anchor="lt")
    d.text((x0, 76), fit(d, subtitle, font(14), x1 - x0 - 190), font=font(14), fill=MUTED, anchor="lt")
    d.text((x1, 42), "PingPong Manager", font=font(13, True), fill=ACCENT, anchor="rt")
    d.text((x1, 62), dt.datetime.now().strftime("%d/%m/%Y"), font=font(12), fill=MUTED, anchor="rt")
    return img, d, x0, x1


def standings_image(t, rows, title, subtitle=""):
    W, rowh, head, th = 940, 46, 104, 36
    n = max(1, len(rows))
    H = 12 + head + th + n * rowh + 58
    img, d, x0, x1 = _frame(W, H, title, subtitle)
    cw = 60
    y = 12 + head
    d.text((x0 + 8, y + th / 2), "PARTICIPANTE", font=font(12, True), fill=MUTED, anchor="lm")
    for i, (h, _) in enumerate(STAT_COLS):
        d.text((x1 - cw * (len(STAT_COLS) - i) + cw / 2, y + th / 2), h, font=font(12, True),
               fill=MUTED, anchor="mm")
    y += th
    played = any(r["pj"] for r in rows)
    for i, r in enumerate(rows):
        ry = y + i * rowh
        cy = ry + rowh / 2
        lead = played and r["pos"] == 1 and r["pj"]
        if lead:
            _paste(img, card_image(x1 - x0 + 20, rowh - 4, ACCENT, 22, fill=(20, 46, 42), glow=0.30),
                   (x0 - 10, ry + 2))
        else:
            d.line((x0, ry + rowh - 1, x1, ry + rowh - 1), fill=LINE)
        medal = {1: GOLD, 2: SILVER, 3: BRONZE}.get(r["pos"]) if played and r["pj"] else None
        if medal:
            d.ellipse((x0 + 9, cy - 13, x0 + 35, cy + 13), fill=medal)
            d.text((x0 + 22, cy), str(r["pos"]), font=font(13, True), fill=(25, 25, 30), anchor="mm")
        else:
            d.text((x0 + 22, cy), str(r["pos"]), font=font(14), fill=MUTED, anchor="mm")
        _paste(img, _shield(t, r["pid"], 34), (x0 + 50, cy - 17))
        maxw = x1 - cw * len(STAT_COLS) - (x0 + 94) - 8
        d.text((x0 + 94, cy), fit(d, t.nick(r["pid"]), font(17, True), maxw), font=font(17, True),
               fill=TEXT, anchor="lm")
        for j, (_, k) in enumerate(STAT_COLS):
            v = r[k]
            s = f"{v:+d}" if k == "dif" else str(v)
            cx = x1 - cw * (len(STAT_COLS) - j) + cw / 2
            d.text((cx, cy), s, font=font(17 if k == "pts" else 15, k == "pts"),
                   fill=ACCENT if (k == "pts" and lead) else TEXT if k == "pts" else (200, 203, 214), anchor="mm")
    d.text((x0, H - 12 - 30), f"Victoria {L.PTS_WIN} pts · Derrota presentándose {L.PTS_LOSS} pt · "
                              f"No se presentó {L.PTS_NOSHOW} · Desempate: puntos a favor (PF)",
           font=font(12), fill=MUTED, anchor="lm")
    return img


# ------------------------------------------------------------------- partidos
def _score_text(m):
    if m["status"] == "played":
        return f"{m['s1']} - {m['s2']}", TEXT, True
    if m["status"] == "noshow":
        return "W.O.", RED, True
    return "vs", MUTED, False


def _side_color(m, num):
    w = L.match_winner(m)
    if w == num:
        return ACCENT
    if m["status"] == "noshow" and m["absent"] in (f"p{num}", "both"):
        return RED
    return TEXT


def matches_image(t, ph, rnd=None, only_pending=False):
    if ph["type"] == "bracket":
        return bracket_image(t, ph)
    rounds = sorted({m["round"] for m in ph["matches"]})
    if rnd:
        rounds = [r for r in rounds if r == rnd]
    blocks = []
    for r in rounds:
        ms = sorted((m for m in ph["matches"] if m["round"] == r), key=lambda m: m["pos"])
        if only_pending:
            ms = [m for m in ms if m["status"] == "pending"]
        if ms:
            blocks.append((r, ms, t.resting(ph, r)))
    if not blocks:
        raise ValueError("No hay partidos para exportar con esas opciones.")
    any_dates = any(m["date"] for _, ms, _rs in blocks for m in ms)
    dateW = 96 if any_dates else 0
    BW, LH, HEAD, GAP = (500 if any_dates else 430), 34, 48, 18
    n = len(blocks)
    cols = 1 if n == 1 else 2 if n <= 4 else 3 if n <= 24 else 4
    heights = [HEAD + len(ms) * LH + 14 + (LH if rs else 0) for _, ms, rs in blocks]
    rows_ = [blocks[i:i + cols] for i in range(0, n, cols)]
    row_h = [max(heights[i + j] for j in range(len(rw))) for i, rw in
             zip(range(0, n, cols), rows_)]
    inner_w = cols * BW + (cols - 1) * GAP
    W = max(940, inner_w + 84)
    head = 104
    H = 12 + head + sum(row_h) + GAP * (len(rows_) - 1) + 58
    scope = f"Jornada {blocks[0][0]}" if n == 1 else "Todas las jornadas"
    if only_pending:
        scope += " · pendientes"
    img, d, x0, x1 = _frame(W, H, ph["name"], f"{t.name} · Partidos · {scope}")
    ox = (W - inner_w) // 2
    y = 12 + head
    for ri, rw in enumerate(rows_):
        for ci, (r, ms, rs) in enumerate(rw):
            bx, bh = ox + ci * (BW + GAP), heights[ri * cols + ci]
            done = sum(1 for m in ms if m["status"] in ("played", "noshow"))
            color = ACCENT if done == len(ms) else AMBER
            _paste(img, card_image(BW, bh, color, 20, fill=CARD), (bx, y))
            d.text((bx + 20, y + 24), f"Jornada {r}", font=font(16, True), fill=TEXT, anchor="lm")
            d.text((bx + BW - 20, y + 24), f"{done}/{len(ms)}", font=font(12, True), fill=color, anchor="rm")
            for i, m in enumerate(ms):
                cy = y + HEAD + i * LH + LH / 2
                if i:
                    d.line((bx + 18, cy - LH / 2, bx + BW - 18, cy - LH / 2), fill=LINE)
                dd = L.parse_date(m["date"])
                if dateW and dd:
                    d.text((bx + 20, cy), dd.strftime("%d/%m %H:%M"), font=font(11), fill=MUTED, anchor="lm")
                aw = BW - 40 - dateW
                cx = bx + 20 + dateW + aw / 2
                maxn = aw / 2 - 36 - 22 - 10
                sc, scol, bold = _score_text(m)
                d.text((cx, cy), sc, font=font(14, True), fill=scol, anchor="mm")
                for num, sgn in ((1, -1), (2, 1)):
                    pid = m[f"p{num}"]
                    sx = cx + sgn * 36 + (-22 if sgn < 0 else 0)
                    _paste(img, _shield(t, pid, 22), (sx, cy - 11))
                    nick = fit(d, t.nick(pid), font(13, True), maxn)
                    col = _side_color(m, num)
                    f = font(13, col == ACCENT)
                    if sgn < 0:
                        d.text((sx - 8, cy), nick, font=f, fill=col, anchor="rm")
                    else:
                        d.text((sx + 22 + 8, cy), nick, font=f, fill=col, anchor="lm")
            if rs:
                cy = y + HEAD + len(ms) * LH + LH / 2
                d.line((bx + 18, cy - LH / 2, bx + BW - 18, cy - LH / 2), fill=LINE)
                d.text((bx + 20, cy), "Descansa" if len(rs) == 1 else "Descansan", font=font(12, True),
                       fill=BLUE, anchor="lm")
                if len(rs) == 1:
                    _paste(img, _shield(t, rs[0], 22), (bx + 112, cy - 11))
                    d.text((bx + 112 + 22 + 8, cy), fit(d, t.nick(rs[0]), font(13, True), BW - 112 - 22 - 8 - 20),
                           font=font(13, True), fill=TEXT, anchor="lm")
                else:
                    d.text((bx + 112, cy), fit(d, ", ".join(t.nick(p) for p in rs), font(13, True), BW - 112 - 20),
                           font=font(13, True), fill=TEXT, anchor="lm")
        y += row_h[ri] + GAP
    d.text((x0, H - 12 - 30), "Verde = ganador · Rojo = no se presentó (W.O.) · Azul = descansa esa jornada", font=font(12),
           fill=MUTED, anchor="lm")
    return img


def bracket_image(t, ph):
    R = t.bracket_rounds(ph)
    first = sum(1 for m in ph["matches"] if m["round"] == 1 and not m.get("third"))
    third = t.find(ph, R, 1, third=True)
    BW, BH, GAP, UNIT = 250, 66, 64, 90
    left, head = 42, 104
    top = 12 + head + 34
    W = max(940, left * 2 + R * BW + (R - 1) * GAP)
    H = top + first * UNIT + (BH + 70 if third else 0) + 56
    img, d, x0, x1 = _frame(W, H, ph["name"], f"{t.name} · Llaves")
    ox = (W - (R * BW + (R - 1) * GAP)) // 2

    def draw_match(m, x, y):
        st = m["status"]
        ready = m["p1"] not in (None, L.BYE) and m["p2"] not in (None, L.BYE)
        color = ACCENT if st in ("played", "noshow") else AMBER if (st == "pending" and ready) else GREY
        _paste(img, card_image(BW, BH, color, 16, fill=CARD, ring=2), (x, y))
        d.line((x + 12, y + BH / 2, x + BW - 12, y + BH / 2), fill=LINE)
        w = L.match_winner(m)
        for i, (slot, num) in enumerate((("p1", 1), ("p2", 2))):
            pid = m[slot]
            cy = y + i * BH / 2 + BH / 4
            if pid == L.BYE:
                d.text((x + 16, cy), "BYE · pasa directo", font=font(11), fill=MUTED, anchor="lm")
                continue
            _paste(img, _shield(t, pid, 24), (x + 12, cy - 12))
            if pid is None:
                d.text((x + 44, cy), "Por definir", font=font(12), fill=MUTED, anchor="lm")
                continue
            col = _side_color(m, num)
            d.text((x + 44, cy), fit(d, t.nick(pid), font(14, w == num), BW - 44 - 60),
                   font=font(14, w == num), fill=col, anchor="lm")
            if st == "played":
                d.text((x + BW - 16, cy), str(m["s1" if num == 1 else "s2"]), font=font(15, True), fill=col,
                       anchor="rm")
            elif st == "noshow":
                d.text((x + BW - 16, cy), "W.O." if m["absent"] in (slot, "both") else "OK", font=font(12, True),
                       fill=col, anchor="rm")

    for r in range(1, R + 1):
        x = ox + (r - 1) * (BW + GAP)
        d.text((x + BW / 2, top - 18), L.round_name(r, R), font=font(14, True), fill=MUTED, anchor="mm")
        for m in [q for q in ph["matches"] if q["round"] == r and not q.get("third")]:
            cy = top + (m["pos"] + 0.5) * UNIT * 2 ** (r - 1)
            draw_match(m, x, cy - BH / 2)
            if r < R:
                ny = top + ((m["pos"] // 2) + 0.5) * UNIT * 2 ** r
                mx = x + BW + GAP / 2
                d.line([(x + BW, cy), (mx, cy), (mx, ny), (x + BW + GAP, ny)], fill=(58, 60, 74), width=2)
    if third:
        x = ox + (R - 1) * (BW + GAP)
        fy = top + 0.5 * UNIT * 2 ** (R - 1)
        d.text((x + BW / 2, fy + BH / 2 + 36), "3er lugar", font=font(14, True), fill=MUTED, anchor="mm")
        draw_match(third, x, fy + BH / 2 + 52)
    return img


# ------------------------------------------------------------------ exportación
def build_image(t, ph, content="both", rnd=None, only_pending=False):
    """content: 'table' | 'matches' | 'both'."""
    parts = []
    if content in ("table", "both"):
        if ph is not None and ph["type"] == "table":
            parts.append(standings_image(t, t.standings(ph), ph["name"], f"{t.name} · Tabla de posiciones"))
        else:
            parts.append(standings_image(t, t.standings(None), "Tabla general", f"{t.name} · Todas las fases de tabla"))
    if content in ("matches", "both"):
        if ph is None:
            raise ValueError("Elige una fase para exportar sus partidos.")
        parts.append(matches_image(t, ph, rnd, only_pending))
    if len(parts) == 1:
        return parts[0]
    W = max(p.width for p in parts)
    H = sum(p.height for p in parts)
    out = Image.new("RGB", (W, H), BG)
    y = 0
    for p in parts:
        out.paste(p, ((W - p.width) // 2, y))
        y += p.height
    return out


def export_image(t, path, ph, content="both", rnd=None, only_pending=False):
    img = build_image(t, ph, content, rnd, only_pending)
    img.save(path, "PNG", optimize=True)
    return img.size
