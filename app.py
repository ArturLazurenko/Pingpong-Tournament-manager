# -*- coding: utf-8 -*-
"""PingPong Manager - administrador de torneos de ping pong."""
import datetime as dt
import tkinter as tk
import tkinter.font as tkfont
from tkinter import filedialog, messagebox, colorchooser

import customtkinter as ctk
from PIL import ImageTk

import logic as L
import render as R

# ------------------------------------------------------------------ estilo
BG = R.hexc(R.BG)
PANEL = R.hexc(R.PANEL)
CARD = R.hexc(R.CARD)
CARD2 = R.hexc(R.CARD2)
HOVER = "#3a3b45"
LINE = R.hexc(R.LINE)
TEXT = R.hexc(R.TEXT)
MUTED = R.hexc(R.MUTED)
ACCENT = R.hexc(R.ACCENT)
ACCENT_H = "#3be0b9"
SEL = "#13a384"
AMBER = R.hexc(R.AMBER)
RED = R.hexc(R.RED)
BLUE = R.hexc(R.BLUE)
GOOD = ACCENT
BAD = RED
WARN = AMBER
DARKTXT = "#04201a"
FONT = "Segoe UI"
GLOWS = [R.ACCENT, R.AMBER, R.RED, R.BLUE]

ctk.set_appearance_mode("dark")
ctk.set_default_color_theme("dark-blue")


def font(size=13, weight="normal"):
    return ctk.CTkFont(family=FONT, size=size, weight=weight)


def btn(master, text, cmd, kind="primary", width=None, height=36, **kw):
    colors = {"primary": (ACCENT, ACCENT_H, DARKTXT), "ghost": (CARD2, HOVER, TEXT),
              "danger": ("#4a1f1f", "#7f1d1d", "#ffb4a8"), "soft": (CARD, CARD2, TEXT)}
    fg, hv, tc = colors[kind]
    if width:
        kw["width"] = width
    return ctk.CTkButton(master, text=text, command=cmd, fg_color=fg, hover_color=hv, text_color=tc,
                         corner_radius=height // 2, font=font(13, "bold"), height=height, **kw)


def label(master, text, size=13, weight="normal", color=TEXT, **kw):
    return ctk.CTkLabel(master, text=text, font=font(size, weight), text_color=color, **kw)


def entry(master, **kw):
    kw.setdefault("height", 38)
    return ctk.CTkEntry(master, fg_color=CARD2, border_width=0, corner_radius=14, text_color=TEXT, **kw)


def menu(master, values, width=240, command=None, **kw):
    return ctk.CTkOptionMenu(master, values=values, width=width, command=command, fg_color=CARD2,
                             button_color=CARD2, button_hover_color=HOVER, dropdown_fg_color=CARD,
                             dropdown_hover_color=CARD2, text_color=TEXT, corner_radius=16, height=36,
                             font=font(13, "bold"), **kw)


def check(master, text, **kw):
    return ctk.CTkCheckBox(master, text=text, fg_color=ACCENT, hover_color=ACCENT_H, checkmark_color=DARKTXT,
                           border_color=HOVER, text_color=TEXT, **kw)


def seg(master, values, command=None, color=SEL):
    return ctk.CTkSegmentedButton(master, values=values, command=command, selected_color=color,
                                  selected_hover_color=color, unselected_color=CARD2,
                                  unselected_hover_color=HOVER, text_color="#ffffff", corner_radius=16,
                                  height=36, font=font(12, "bold"))


# -------------------------------------------------------- imágenes / medidas
_img_cache = {}
_fm = {}
PLACEHOLDER = {"shield": "builtin:blank", "color": "#475569"}


def _p(player):
    return player if player else PLACEHOLDER


def ctk_shield(player, size=36):
    player = _p(player)
    key = ("c", player["shield"], player["color"], size)
    if key not in _img_cache:
        im = L.make_shield_image(player["shield"], player["color"], size * 2)
        _img_cache[key] = ctk.CTkImage(light_image=im, dark_image=im, size=(size, size))
    return _img_cache[key]


def tk_shield(player, size=22):
    player = _p(player)
    key = ("t", player["shield"], player["color"], size)
    if key not in _img_cache:
        _img_cache[key] = ImageTk.PhotoImage(L.make_shield_image(player["shield"], player["color"], size))
    return _img_cache[key]


def trunc(s, size, bold, maxw):
    key = (size, bold)
    if key not in _fm:
        _fm[key] = tkfont.Font(family=FONT, size=size, weight="bold" if bold else "normal")
    f = _fm[key]
    s = str(s)
    if f.measure(s) <= maxw:
        return s
    while s and f.measure(s + "…") > maxw:
        s = s[:-1]
    return s + "…"


def rgb_of(hexcolor):
    return L.hex_to_rgb(hexcolor)


class CardCanvas(tk.Canvas):
    """Tarjeta redondeada con borde degradado, dibujada sobre un Canvas."""

    def __init__(self, master, height, color, draw, radius=22, fill=R.CARD, bg=PANEL):
        super().__init__(master, height=height, width=10, bg=bg, highlightthickness=0, bd=0)
        self.h, self.color, self.draw_fn, self.radius, self.fill = height, color, draw, radius, fill
        self._cw = 0
        self._refs = []
        self.bind("<Configure>", self._on_cfg)

    def _on_cfg(self, e):
        if abs(e.width - self._cw) < 2:
            return
        self._cw = e.width
        self.redraw()

    def redraw(self):
        self.delete("all")
        self._refs = []
        w = self._cw
        im = ImageTk.PhotoImage(R.card_image(w, self.h, self.color, self.radius, self.fill))
        self._refs.append(im)
        self.create_image(0, 0, image=im, anchor="nw")
        self.draw_fn(self, w, self.h)

    def pill(self, x, y, w, h, text, fill, fg, cmd, size=10):
        tag = f"pill{len(self._refs)}"
        im = ImageTk.PhotoImage(R.pill_image(w, h, rgb_of(fill)))
        self._refs.append(im)
        self.create_image(x, y, image=im, anchor="nw", tags=(tag,))
        self.create_text(x + w / 2, y + h / 2, text=text, fill=fg, font=(FONT, size, "bold"), tags=(tag,))
        if cmd:
            self.tag_bind(tag, "<Button-1>", lambda e: cmd())
            self.tag_bind(tag, "<Enter>", lambda e: self.configure(cursor="hand2"))
            self.tag_bind(tag, "<Leave>", lambda e: self.configure(cursor=""))


# ---------------------------------------------------------------- diálogos base
class Modal(ctk.CTkToplevel):
    def __init__(self, master, title, w=480, h=520):
        super().__init__(master)
        self.title(title)
        root = master.winfo_toplevel()
        x = root.winfo_x() + max(0, (root.winfo_width() - w) // 2)
        y = root.winfo_y() + max(0, (root.winfo_height() - h) // 2)
        self.geometry(f"{w}x{h}+{x}+{y}")
        self.configure(fg_color=PANEL)
        self.transient(root)
        self.after(200, self._grab)

    def _grab(self):
        try:
            self.grab_set()
            self.focus_force()
        except tk.TclError:
            pass

    def row(self, text):
        f = ctk.CTkFrame(self, fg_color="transparent")
        f.pack(fill="x", padx=26, pady=(12, 0))
        label(f, text, 12, "bold", MUTED).pack(anchor="w")
        return f


class DateField(ctk.CTkFrame):
    def __init__(self, master, value=""):
        super().__init__(master, fg_color="transparent")
        self.d = entry(self, width=118, placeholder_text="AAAA-MM-DD", height=34)
        self.tm = entry(self, width=74, placeholder_text="HH:MM", height=34)
        self.d.pack(side="left")
        self.tm.pack(side="left", padx=(6, 0))
        btn(self, "−1d", lambda: self._shift(-1), "ghost", 46, 30).pack(side="left", padx=(8, 2))
        btn(self, "+1d", lambda: self._shift(1), "ghost", 46, 30).pack(side="left")
        self.set(value)

    def set(self, value):
        self.d.delete(0, "end")
        self.tm.delete(0, "end")
        d = L.parse_date(value)
        if d:
            self.d.insert(0, d.strftime("%Y-%m-%d"))
            self.tm.insert(0, d.strftime("%H:%M"))

    def get(self):
        ds, ts = self.d.get().strip(), self.tm.get().strip() or "00:00"
        if not ds:
            return ""
        v = L.parse_date(f"{ds} {ts}")
        if not v:
            raise ValueError("Fecha u hora no válidas. Usa AAAA-MM-DD y HH:MM (ej. 2026-12-15 18:30).")
        return L.fmt_date(v)

    def _shift(self, days):
        try:
            cur = L.parse_date(self.get())
        except ValueError:
            return
        if cur is None:
            cur = dt.datetime.now().replace(minute=0, second=0, microsecond=0)
        self.set(L.fmt_date(cur + dt.timedelta(days=days)))


# ------------------------------------------------------------- participantes
class PlayerDialog(Modal):
    def __init__(self, master, player, on_save, n_existing=0):
        super().__init__(master, "Participante" if player else "Nuevo participante", 500, 660)
        self.on_save = on_save
        self.color = player["color"] if player else L.PALETTE[n_existing % len(L.PALETTE)]
        self.shield = player["shield"] if player else "builtin:star"

        label(self, "Datos del participante", 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        f = self.row("Nombre completo")
        self.name = entry(f, placeholder_text="Ej. Juan Pérez")
        self.name.pack(fill="x", pady=(4, 0))
        f = self.row("Apodo (es el que se muestra en tablas y llaves)")
        self.nick = entry(f, placeholder_text="Ej. El Rayo")
        self.nick.pack(fill="x", pady=(4, 0))
        if player:
            self.name.insert(0, player["name"])
            self.nick.insert(0, player["nick"])

        f = self.row("Color")
        cr = ctk.CTkFrame(f, fg_color="transparent")
        cr.pack(fill="x", pady=(4, 0))
        self.color_btn = ctk.CTkButton(cr, text="Elegir color…", width=150, height=36, corner_radius=18,
                                       command=self._pick_color, fg_color=self.color, hover=False,
                                       text_color="#ffffff", font=font(13, "bold"))
        self.color_btn.pack(side="left")
        self.hex_lbl = label(cr, self.color, 12, color=MUTED)
        self.hex_lbl.pack(side="left", padx=10)

        f = self.row("Escudo")
        self.grid_f = ctk.CTkFrame(f, fg_color="transparent")
        self.grid_f.pack(fill="x", pady=(4, 0))
        up = ctk.CTkFrame(f, fg_color="transparent")
        up.pack(fill="x", pady=(8, 0))
        btn(up, "⇪  Subir imagen…", self._upload, "ghost", height=34).pack(side="left")
        self.custom_lbl = label(up, "", 12, color=MUTED)
        self.custom_lbl.pack(side="left", padx=10)
        self._draw_shields()

        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(side="bottom", fill="x", padx=26, pady=20)
        btn(bar, "Guardar", self._save, width=130).pack(side="right")
        btn(bar, "Cancelar", self.destroy, "ghost", 110).pack(side="right", padx=8)

    def _draw_shields(self):
        for w in self.grid_f.winfo_children():
            w.destroy()
        keys = [f"builtin:{k}" for k in L.BUILTIN_SHIELDS]
        if self.shield.startswith("custom:"):
            keys = [self.shield] + keys
            self.custom_lbl.configure(text="Imagen personalizada seleccionada")
        else:
            self.custom_lbl.configure(text="")
        for i, k in enumerate(keys):
            sel = (k == self.shield)
            b = ctk.CTkButton(self.grid_f, text="", image=ctk_shield({"shield": k, "color": self.color}, 46),
                              width=60, height=60, fg_color=CARD2 if sel else CARD, hover_color=CARD2,
                              corner_radius=16, border_width=2 if sel else 0, border_color=ACCENT,
                              command=lambda kk=k: self._select(kk))
            b.grid(row=i // 5, column=i % 5, padx=4, pady=4)

    def _select(self, k):
        self.shield = k
        self._draw_shields()

    def _pick_color(self):
        c = colorchooser.askcolor(color=self.color, parent=self, title="Color del participante")[1]
        if c:
            self.color = c
            self.color_btn.configure(fg_color=c)
            self.hex_lbl.configure(text=c)
            self._draw_shields()

    def _upload(self):
        path = filedialog.askopenfilename(parent=self, title="Imagen del escudo",
                                          filetypes=[("Imágenes", "*.png *.jpg *.jpeg *.gif *.bmp *.webp")])
        if not path:
            return
        try:
            self.shield = L.encode_image_file(path)
        except Exception as e:
            messagebox.showerror("Imagen no válida", f"No se pudo leer la imagen.\n{e}", parent=self)
            return
        self._draw_shields()

    def _save(self):
        name = self.name.get().strip()
        if not name:
            messagebox.showwarning("Falta el nombre", "Escribe el nombre del participante.", parent=self)
            return
        self.on_save(name, self.nick.get().strip()[:18], self.color, self.shield)
        self.destroy()


class BulkDialog(Modal):
    def __init__(self, master, free, on_save):
        super().__init__(master, "Añadir varios", 480, 500)
        self.on_save = on_save
        label(self, "Añadir varios participantes", 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        label(self, f"Uno por línea. Formato:  Nombre, Apodo  (el apodo es opcional).\n"
                    f"Se asignan colores y escudos automáticamente. Espacios libres: {free}.",
              12, color=MUTED, justify="left").pack(anchor="w", padx=26, pady=(4, 8))
        self.box = ctk.CTkTextbox(self, height=270, fg_color=CARD2, corner_radius=16)
        self.box.pack(fill="both", expand=True, padx=26)
        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(fill="x", padx=26, pady=16)
        btn(bar, "Añadir", self._save, width=120).pack(side="right")
        btn(bar, "Cancelar", self.destroy, "ghost", 110).pack(side="right", padx=8)

    def _save(self):
        lines = [ln.strip() for ln in self.box.get("1.0", "end").splitlines() if ln.strip()]
        self.on_save(lines)
        self.destroy()


# ------------------------------------------------------------------- fases
class PhaseDialog(Modal):
    def __init__(self, master, t, on_done):
        super().__init__(master, "Nueva fase", 580, 720)
        self.t, self.on_done = t, on_done
        label(self, "Nueva fase", 22, "bold").pack(anchor="w", padx=26, pady=(20, 0))

        f = self.row("Nombre")
        self.name = entry(f)
        self.name.pack(fill="x", pady=(4, 0))
        self.name.insert(0, f"Fase {len(t.phases) + 1}")

        f = self.row("Formato")
        self.type = seg(f, ["Tabla (todos contra todos)", "Llaves (eliminación)"], self._type_changed)
        self.type.pack(fill="x", pady=(4, 0))
        self.type.set("Tabla (todos contra todos)")

        f = self.row("¿Quiénes juegan?")
        self.sources = [("Todos los participantes", "all"), ("Mejores N de la tabla general", "general")]
        for ph in t.phases:
            if ph["type"] == "table":
                self.sources.append((f"Mejores N de «{ph['name']}»", ph["id"]))
        sr = ctk.CTkFrame(f, fg_color="transparent")
        sr.pack(fill="x", pady=(4, 0))
        self.src = menu(sr, [s[0] for s in self.sources], width=310)
        self.src.pack(side="left")
        label(sr, "N =", 12, color=MUTED).pack(side="left", padx=(12, 4))
        self.n = entry(sr, width=60, height=34)
        self.n.pack(side="left")
        self.n.insert(0, str(min(8, max(2, len(t.players)))))

        opts = ctk.CTkFrame(self, fg_color="transparent")
        opts.pack(fill="x", padx=26, pady=(14, 0))
        self.shuffle = check(opts, "Sorteo aleatorio (si lo desmarcas se respeta el orden por clasificación)")
        self.shuffle.pack(anchor="w")
        self.shuffle.select()
        self.double = check(opts, "Ida y vuelta (cada pareja juega dos veces)")
        self.double.pack(anchor="w", pady=(8, 0))
        self.third = check(opts, "Incluir partido por el 3er lugar")

        f = self.row("Fechas")
        self.auto = check(f, "Generar fechas automáticamente")
        self.auto.pack(anchor="w", pady=(4, 6))
        self.auto.select()
        self.start = DateField(f, L.fmt_date((dt.datetime.now() + dt.timedelta(days=1)).replace(
            hour=18, minute=0, second=0, microsecond=0)))
        self.start.pack(anchor="w")
        g = ctk.CTkFrame(f, fg_color="transparent")
        g.pack(anchor="w", pady=(8, 0))
        self.days = self._small(g, "Días entre jornadas", "7", 0)
        self.mins = self._small(g, "Min entre partidos", "20", 1)
        self.tables = self._small(g, "Mesas a la vez", "1", 2)

        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(side="bottom", fill="x", padx=26, pady=18)
        btn(bar, "Crear fase", self._create, width=130).pack(side="right")
        btn(bar, "Cancelar", self.destroy, "ghost", 110).pack(side="right", padx=8)
        self._type_changed(self.type.get())

    def _small(self, parent, text, val, col):
        label(parent, text, 11, color=MUTED).grid(row=0, column=col, sticky="w", padx=(0, 12))
        e = entry(parent, width=120, height=34)
        e.grid(row=1, column=col, padx=(0, 12))
        e.insert(0, val)
        return e

    def _type_changed(self, v):
        if v.startswith("Tabla"):
            self.third.pack_forget()
            self.double.pack(anchor="w", pady=(8, 0))
        else:
            self.double.pack_forget()
            self.third.pack(anchor="w", pady=(8, 0))

    def _create(self):
        t = self.t
        try:
            ptype = "table" if self.type.get().startswith("Tabla") else "bracket"
            src = next(v for k, v in self.sources if k == self.src.get())
            if src == "all":
                ids = [p["id"] for p in t.players]
            else:
                n = int(self.n.get())
                if n < 2:
                    raise ValueError("N debe ser al menos 2.")
                ids = t.top_ids(src, n)
            ph = t.create_phase(self.name.get(), ptype, ids, double=bool(self.double.get()),
                                third_place=bool(self.third.get()), shuffle=bool(self.shuffle.get()))
            if self.auto.get():
                start = L.parse_date(self.start.get())
                if start:
                    t.schedule_phase(ph, start, int(self.days.get() or 7), int(self.mins.get() or 20),
                                     int(self.tables.get() or 1))
        except (ValueError, StopIteration) as e:
            messagebox.showwarning("No se pudo crear la fase", str(e), parent=self)
            return
        self.on_done(ph)
        self.destroy()


class PhaseSettingsDialog(Modal):
    def __init__(self, master, t, ph, on_done):
        super().__init__(master, "Ajustes de la fase", 500, 400)
        self.t, self.ph, self.on_done = t, ph, on_done
        label(self, "Ajustes de la fase", 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        f = self.row("Nombre")
        self.name = entry(f)
        self.name.pack(fill="x", pady=(4, 0))
        self.name.insert(0, ph["name"])
        f = self.row("Meter a un participante existente en esta fase")
        outside = [p for p in t.players if p["id"] not in ph["players"]]
        self.map = {f"{p['nick']} ({p['name']})": p["id"] for p in outside}
        r = ctk.CTkFrame(f, fg_color="transparent")
        r.pack(fill="x", pady=(4, 0))
        self.pick = menu(r, list(self.map) or ["(todos ya están)"], width=290)
        self.pick.pack(side="left")
        btn(r, "Meter", self._join, "ghost", 80).pack(side="left", padx=8)
        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(side="bottom", fill="x", padx=26, pady=18)
        btn(bar, "Guardar nombre", self._save, width=150).pack(side="right")
        btn(bar, "Cerrar", self.destroy, "ghost", 100).pack(side="right", padx=8)

    def _join(self):
        pid = self.map.get(self.pick.get())
        if not pid:
            return
        try:
            msg = self.t.add_player_to_phase(self.ph, pid)
        except ValueError as e:
            messagebox.showinfo("No se pudo", str(e), parent=self)
            return
        messagebox.showinfo("Listo", msg, parent=self)
        self.on_done()
        self.destroy()

    def _save(self):
        self.t.rename_phase(self.ph, self.name.get())
        self.on_done()
        self.destroy()


class DatesDialog(Modal):
    def __init__(self, master, t, ph, on_done):
        super().__init__(master, "Fechas de la fase", 540, 580)
        self.t, self.ph, self.on_done = t, ph, on_done
        label(self, f"Fechas · {ph['name']}", 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        label(self, "Para cambiar la fecha de un solo partido, abre el partido con «Editar».",
              12, color=MUTED).pack(anchor="w", padx=26)

        label(self, "Generar fechas automáticamente", 14, "bold").pack(anchor="w", padx=26, pady=(18, 0))
        f = self.row("Inicio")
        first = next((m["date"] for m in ph["matches"] if m["date"]), "")
        self.start = DateField(f, first or L.fmt_date((dt.datetime.now() + dt.timedelta(days=1)).replace(
            hour=18, minute=0, second=0, microsecond=0)))
        self.start.pack(anchor="w", pady=(4, 0))
        g = ctk.CTkFrame(self, fg_color="transparent")
        g.pack(anchor="w", padx=26, pady=(10, 0))
        self.days = self._small(g, "Días entre jornadas", "7", 0)
        self.mins = self._small(g, "Min entre partidos", "20", 1)
        self.tables = self._small(g, "Mesas a la vez", "1", 2)
        self.only = check(self, "Solo partidos pendientes")
        self.only.pack(anchor="w", padx=26, pady=(10, 0))
        self.only.select()
        btn(self, "Aplicar fechas", self._apply, width=160).pack(anchor="w", padx=26, pady=(10, 0))

        label(self, "Desplazar todas las fechas pendientes", 14, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        r = ctk.CTkFrame(self, fg_color="transparent")
        r.pack(anchor="w", padx=26, pady=(6, 0))
        self.shift = entry(r, width=70, height=34)
        self.shift.pack(side="left")
        self.shift.insert(0, "1")
        label(r, "días (negativo para adelantar)", 12, color=MUTED).pack(side="left", padx=8)
        btn(r, "Desplazar", self._shift, "ghost", 100).pack(side="left", padx=8)

    def _small(self, parent, text, val, col):
        label(parent, text, 11, color=MUTED).grid(row=0, column=col, sticky="w", padx=(0, 12))
        e = entry(parent, width=120, height=34)
        e.grid(row=1, column=col, padx=(0, 12))
        e.insert(0, val)
        return e

    def _apply(self):
        try:
            start = L.parse_date(self.start.get())
            if not start:
                raise ValueError("Elige una fecha de inicio.")
            self.t.schedule_phase(self.ph, start, int(self.days.get() or 7), int(self.mins.get() or 20),
                                  int(self.tables.get() or 1), only_pending=bool(self.only.get()))
        except ValueError as e:
            messagebox.showwarning("Revisa los datos", str(e), parent=self)
            return
        self.on_done()
        self.destroy()

    def _shift(self):
        try:
            n = self.t.shift_dates(self.ph, days=int(self.shift.get()))
        except ValueError:
            messagebox.showwarning("Revisa los datos", "Escribe un número entero de días.", parent=self)
            return
        messagebox.showinfo("Listo", f"Se movieron {n} partidos.", parent=self)
        self.on_done()
        self.destroy()


# ------------------------------------------------------------------ partidos
class MatchDialog(Modal):
    def __init__(self, master, t, ph, m, on_done):
        super().__init__(master, "Partido", 560, 660)
        self.t, self.ph, self.on_done, self.mid = t, ph, on_done, m["id"]
        bracket = ph["type"] == "bracket"
        title = (L.round_name(m["round"], t.bracket_rounds(ph)) if not m.get("third") else "Partido por el 3er lugar") \
            if bracket else f"Jornada {m['round']}"
        label(self, title, 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        label(self, ph["name"], 12, color=MUTED).pack(anchor="w", padx=26)

        self.editable = (not bracket) or (m["round"] == 1 and m["status"] != "bye")
        self.map = {}
        for pid in ph["players"]:
            p = t.player(pid)
            if p:
                lab = p["nick"] if p["nick"] == p["name"] else f"{p['nick']} ({p['name']})"
                while lab in self.map:
                    lab += "·"
                self.map[lab] = pid
        self.rev = {v: k for k, v in self.map.items()}

        f = self.row("Jugador 1 (cambiarlo intercambia con quien tenga ese lugar en la jornada)" if self.editable
                     else "Jugador 1")
        self.v1 = menu(f, list(self.map) or ["—"], width=470)
        self.v1.pack(anchor="w", pady=(4, 0))
        f = self.row("Jugador 2")
        self.v2 = menu(f, list(self.map) or ["—"], width=470)
        self.v2.pack(anchor="w", pady=(4, 0))
        self.v1.set(self.rev.get(m["p1"], t.nick(m["p1"])))
        self.v2.set(self.rev.get(m["p2"], t.nick(m["p2"])))
        if not self.editable:
            self.v1.configure(state="disabled")
            self.v2.configure(state="disabled")

        f = self.row("Resultado")
        self.status = seg(f, ["Pendiente", "Jugado", "No se presentó"], self._status_changed)
        self.status.pack(fill="x", pady=(4, 0))

        self.box = ctk.CTkFrame(self, fg_color=CARD, corner_radius=18)
        self.box.pack(fill="x", padx=26, pady=(12, 0))
        self.score_f = ctk.CTkFrame(self.box, fg_color="transparent")
        label(self.score_f, "Puntos del partido (para el desempate cuentan los puntos a favor)", 12,
              color=MUTED).grid(row=0, column=0, columnspan=3, sticky="w", padx=16, pady=(12, 4))
        self.s1 = entry(self.score_f, width=96, height=44, font=font(20, "bold"), justify="center")
        self.s2 = entry(self.score_f, width=96, height=44, font=font(20, "bold"), justify="center")
        self.s1.grid(row=1, column=0, padx=(16, 6), pady=(0, 14))
        label(self.score_f, "—", 20, "bold").grid(row=1, column=1)
        self.s2.grid(row=1, column=2, padx=(6, 16), pady=(0, 14))
        self.abs_f = ctk.CTkFrame(self.box, fg_color="transparent")
        label(self.abs_f, "¿Quién no se presentó?  (el que sí llegó gana 3 pts; el ausente 0)", 12,
              color=MUTED).pack(anchor="w", padx=16, pady=(12, 4))
        vals = ["Jugador 1", "Jugador 2"] + ([] if bracket else ["Ambos"])
        self.absent = seg(self.abs_f, vals, color="#b4412f")
        self.absent.pack(fill="x", padx=16, pady=(0, 14))

        f = self.row("Fecha y hora")
        self.date = DateField(f, m["date"])
        self.date.pack(anchor="w", pady=(4, 0))

        if m["status"] == "played":
            self.status.set("Jugado")
            self.s1.insert(0, str(m["s1"]))
            self.s2.insert(0, str(m["s2"]))
        elif m["status"] == "noshow":
            self.status.set("No se presentó")
            self.absent.set({"p1": "Jugador 1", "p2": "Jugador 2", "both": "Ambos"}[m["absent"]])
        else:
            self.status.set("Pendiente")
        self._status_changed(self.status.get())

        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(side="bottom", fill="x", padx=26, pady=18)
        btn(bar, "Guardar", self._save, width=120).pack(side="right")
        btn(bar, "Cancelar", self.destroy, "ghost", 100).pack(side="right", padx=8)
        if not bracket and m["status"] == "pending":
            btn(bar, "Eliminar partido", self._delete, "danger", 150).pack(side="left")

    def _match(self):
        return next(x for x in self.ph["matches"] if x["id"] == self.mid)

    def _status_changed(self, v):
        self.score_f.pack_forget()
        self.abs_f.pack_forget()
        if v == "Jugado":
            self.score_f.pack(fill="x")
        elif v == "No se presentó":
            self.abs_f.pack(fill="x")

    def _delete(self):
        if messagebox.askyesno("Eliminar partido", "¿Eliminar este partido de la fase?", parent=self):
            self.t.delete_match(self.ph, self._match())
            self.on_done()
            self.destroy()

    def _save(self):
        t, ph = self.t, self.ph
        m = self._match()
        try:
            date = self.date.get()
            status = self.status.get()
            new = "played" if status == "Jugado" else "noshow" if status == "No se presentó" else "pending"
            if m["status"] != "pending" and t.affects_results(ph, m):
                if not messagebox.askyesno("Cambiar resultado",
                                           "Este partido ya avanzó a la siguiente ronda. Si cambias el ganador "
                                           "se borrarán los resultados que dependan de él.\n\n¿Continuar?",
                                           parent=self):
                    return
            if self.editable:
                p1, p2 = self.map.get(self.v1.get()), self.map.get(self.v2.get())
                if p1 and p2 and (p1, p2) != (m["p1"], m["p2"]):
                    t.edit_match_players(ph, m, p1, p2)
                    m = self._match()
            absent = {"Jugador 1": "p1", "Jugador 2": "p2", "Ambos": "both"}.get(self.absent.get(), "")
            t.set_result(ph, m, new, self.s1.get().strip(), self.s2.get().strip(), absent)
            t.set_date(m, date)
        except ValueError as e:
            messagebox.showwarning("Revisa el partido", str(e), parent=self)
            self.on_done()
            return
        self.on_done()
        self.destroy()


class AddMatchDialog(Modal):
    def __init__(self, master, t, ph, rnd, on_done):
        super().__init__(master, "Añadir partido", 500, 360)
        self.t, self.ph, self.rnd, self.on_done = t, ph, rnd, on_done
        label(self, f"Nuevo partido · Jornada {rnd}", 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        self.map = {t.nick(pid): pid for pid in ph["players"]}
        for i, key in enumerate(("Jugador 1", "Jugador 2")):
            f = self.row(key)
            om = menu(f, list(self.map), width=440)
            om.pack(anchor="w", pady=(4, 0))
            setattr(self, f"v{i + 1}", om)
        vals = list(self.map)
        if len(vals) > 1:
            self.v2.set(vals[1])
        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(side="bottom", fill="x", padx=26, pady=18)
        btn(bar, "Añadir", self._save, width=110).pack(side="right")
        btn(bar, "Cancelar", self.destroy, "ghost", 100).pack(side="right", padx=8)

    def _save(self):
        try:
            self.t.add_match(self.ph, self.rnd, self.map[self.v1.get()], self.map[self.v2.get()])
        except ValueError as e:
            messagebox.showwarning("Revisa los datos", str(e), parent=self)
            return
        self.on_done()
        self.destroy()


class ExportImageDialog(Modal):
    """Exporta la tabla y/o los partidos como una imagen PNG compacta."""
    GENERAL = "Tabla general"

    def __init__(self, master, t, phase_name=None, content="Tabla + partidos", rnd=None):
        super().__init__(master, "Exportar imagen", 520, 500)
        self.t = t
        label(self, "Exportar como imagen", 22, "bold").pack(anchor="w", padx=26, pady=(22, 0))
        label(self, "Genera un PNG compacto, listo para compartir.", 12, color=MUTED).pack(anchor="w", padx=26)

        self.phases = {p["name"]: p for p in t.phases}
        f = self.row("Fase")
        self.phase = menu(f, [self.GENERAL] + list(self.phases), width=468, command=self._phase_changed)
        self.phase.pack(anchor="w", pady=(4, 0))
        f = self.row("Contenido")
        self.content = seg(f, ["Tabla", "Partidos", "Tabla + partidos"])
        self.content.pack(fill="x", pady=(4, 0))
        self.content.set(content)
        f = self.row("Partidos incluidos")
        self.rounds = menu(f, ["Todas las jornadas"], width=468)
        self.rounds.pack(anchor="w", pady=(4, 0))
        self.pending = check(self, "Solo partidos pendientes")
        self.pending.pack(anchor="w", padx=26, pady=(12, 0))

        start = phase_name if phase_name in self.phases or phase_name == self.GENERAL else None
        if start is None:
            start = t.phases[0]["name"] if t.phases else self.GENERAL
        self.phase.set(start)
        self._phase_changed(start)
        if rnd and start in self.phases and self.phases[start]["type"] == "table":
            self.rounds.set(f"Jornada {rnd}")

        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(side="bottom", fill="x", padx=26, pady=20)
        btn(bar, "🖼  Guardar PNG", self._export, width=160).pack(side="right")
        btn(bar, "Cancelar", self.destroy, "ghost", 100).pack(side="right", padx=8)

    def _phase_changed(self, name):
        ph = self.phases.get(name)
        if ph and ph["type"] == "table":
            rs = sorted({m["round"] for m in ph["matches"]})
            self.rounds.configure(values=["Todas las jornadas"] + [f"Jornada {r}" for r in rs], state="normal")
            self.rounds.set("Todas las jornadas")
        else:
            self.rounds.configure(values=["Todas las jornadas"], state="disabled")
            self.rounds.set("Todas las jornadas")

    def _export(self):
        ph = self.phases.get(self.phase.get())
        c = {"Tabla": "table", "Partidos": "matches", "Tabla + partidos": "both"}[self.content.get()]
        rv = self.rounds.get()
        rnd = int(rv.split()[-1]) if rv.startswith("Jornada") else None
        if ph is None and c != "table":
            messagebox.showwarning("Elige una fase", "Para exportar partidos elige una fase en lugar de "
                                   "«Tabla general».", parent=self)
            return
        name = (ph["name"] if ph else "tabla general")
        path = filedialog.asksaveasfilename(parent=self, defaultextension=".png",
                                            initialfile=f"{self.t.name} - {name}.png",
                                            filetypes=[("Imagen PNG", "*.png")])
        if not path:
            return
        try:
            w, h = R.export_image(self.t, path, ph, c, rnd, bool(self.pending.get()))
        except ValueError as e:
            messagebox.showinfo("Nada que exportar", str(e), parent=self)
            return
        except OSError as e:
            messagebox.showerror("Error", str(e), parent=self)
            return
        messagebox.showinfo("Imagen guardada", f"Se guardó la imagen ({w}×{h} px):\n{path}", parent=self)
        self.destroy()


# --------------------------------------------------------------------- pestañas
class PlayersTab(ctk.CTkFrame):
    COLS = 3

    def __init__(self, master, view):
        super().__init__(master, fg_color="transparent")
        self.view, self.t = view, view.t
        top = ctk.CTkFrame(self, fg_color="transparent")
        top.pack(fill="x", pady=(4, 8))
        self.count = label(top, "", 20, "bold")
        self.count.pack(side="left")
        btn(top, "＋ Añadir varios", self.bulk, "ghost").pack(side="right", padx=(8, 0))
        btn(top, "＋ Añadir participante", self.add).pack(side="right")
        self.box = ctk.CTkScrollableFrame(self, fg_color="transparent")
        self.box.pack(fill="both", expand=True)
        for c in range(self.COLS):
            self.box.grid_columnconfigure(c, weight=1, uniform="pc")

    def refresh(self):
        t = self.t
        self.count.configure(text=f"Participantes  {len(t.players)}/{L.MAX_PLAYERS}")
        for w in self.box.winfo_children():
            w.destroy()
        if not t.players:
            label(self.box, "Aún no hay participantes.\nAñade el primero con el botón verde.",
                  14, color=MUTED, justify="center").grid(row=0, column=0, columnspan=self.COLS, pady=60)
            return
        for i, p in enumerate(t.players):
            cv = CardCanvas(self.box, 138, rgb_of(p["color"]), self._drawer(p, i))
            cv.grid(row=i // self.COLS, column=i % self.COLS, padx=8, pady=8, sticky="ew")

    def _drawer(self, p, idx):
        def draw(cv, w, h):
            cv.create_image(22, 22, image=tk_shield(p, 58), anchor="nw")
            cv.create_text(94, 38, text=trunc(p["nick"], 15, True, w - 94 - 50), anchor="w", fill=TEXT,
                           font=(FONT, 15, "bold"))
            cv.create_text(94, 62, text=trunc(p["name"], 10, False, w - 94 - 24), anchor="w", fill=MUTED,
                           font=(FONT, 10))
            cv.create_oval(w - 36, 28, w - 22, 42, fill=p["color"], outline=p["color"])
            cv.pill(22, h - 44, 84, 28, "✎ Editar", R.hexc(R.CARD2), TEXT, lambda: self.edit(p))
            cv.pill(114, h - 44, 84, 28, "✕ Quitar", "#4a1f1f", "#ffb4a8", lambda: self.remove(p))
        return draw

    def add(self):
        if len(self.t.players) >= L.MAX_PLAYERS:
            messagebox.showinfo("Límite alcanzado", f"El máximo es {L.MAX_PLAYERS} participantes.")
            return
        PlayerDialog(self.winfo_toplevel(), None, self._on_add, len(self.t.players))

    def _on_add(self, name, nick, color, shield):
        p = self.t.add_player(name, nick, color, shield)
        self.view.changed()
        self.view.offer_phase_join([p])

    def bulk(self):
        free = L.MAX_PLAYERS - len(self.t.players)
        if free <= 0:
            messagebox.showinfo("Límite alcanzado", f"El máximo es {L.MAX_PLAYERS} participantes.")
            return
        BulkDialog(self.winfo_toplevel(), free, self._on_bulk)

    def _on_bulk(self, lines):
        added = []
        for ln in lines:
            if len(self.t.players) >= L.MAX_PLAYERS:
                messagebox.showinfo("Límite alcanzado", f"Solo se añadieron los primeros; el máximo es {L.MAX_PLAYERS}.")
                break
            name, _, nick = ln.partition(",")
            i = len(self.t.players)
            added.append(self.t.add_player(name.strip(), nick.strip(), L.PALETTE[i % len(L.PALETTE)],
                                           f"builtin:{L.BUILTIN_SHIELDS[i % len(L.BUILTIN_SHIELDS)]}"))
        self.view.changed()
        if added:
            self.view.offer_phase_join(added)

    def edit(self, p):
        def save(name, nick, color, shield):
            self.t.update_player(p["id"], name, nick, color, shield)
            self.view.changed()
        PlayerDialog(self.winfo_toplevel(), p, save)

    def remove(self, p):
        if not messagebox.askyesno("Eliminar participante", f"¿Eliminar a «{p['nick']}»?"):
            return
        try:
            self.t.remove_player(p["id"])
        except ValueError as e:
            messagebox.showwarning("No se puede eliminar", str(e))
            return
        self.view.changed()


class PhasesTab(ctk.CTkFrame):
    def __init__(self, master, view):
        super().__init__(master, fg_color="transparent")
        self.view, self.t = view, view.t
        self.phase_id, self.round = None, 1
        self._imgs = []
        bar = ctk.CTkFrame(self, fg_color="transparent")
        bar.pack(fill="x", pady=(4, 4))
        self.menu = menu(bar, ["—"], width=230, command=self._pick)
        self.menu.pack(side="left")
        btn(bar, "🗑", self.delete_phase, "danger", 42).pack(side="right", padx=(6, 0))
        btn(bar, "🖼 Imagen", self.export_img, "ghost").pack(side="right", padx=4)
        btn(bar, "🎲 Re-sortear", self.reshuffle, "ghost").pack(side="right", padx=4)
        btn(bar, "📅 Fechas", self.dates, "ghost").pack(side="right", padx=4)
        btn(bar, "⚙ Ajustes", self.settings, "ghost").pack(side="right", padx=4)
        btn(bar, "＋ Nueva fase", self.new_phase).pack(side="right", padx=4)
        prog = ctk.CTkFrame(self, fg_color="transparent")
        prog.pack(fill="x", pady=(6, 8))
        self.info = label(prog, "", 12, color=MUTED)
        self.info.pack(side="left")
        self.bar = ctk.CTkProgressBar(prog, height=8, fg_color=CARD2, progress_color=ACCENT, corner_radius=4)
        self.bar.pack(side="left", fill="x", expand=True, padx=14)
        self.bar.set(0)
        self.body = ctk.CTkFrame(self, fg_color="transparent")
        self.body.pack(fill="both", expand=True)

    @property
    def ph(self):
        return self.t.get_phase(self.phase_id)

    def _pick(self, name):
        for p in self.t.phases:
            if p["name"] == name:
                self.phase_id = p["id"]
                self.round = self._first_pending_round()
        self.refresh()

    def _first_pending_round(self):
        ph = self.ph
        if not ph:
            return 1
        pend = [m["round"] for m in ph["matches"] if m["status"] == "pending"]
        return min(pend) if pend else min((m["round"] for m in ph["matches"]), default=1)

    def select(self, phid):
        self.phase_id = phid
        self.round = self._first_pending_round()

    def refresh(self):
        for w in self.body.winfo_children():
            w.destroy()
        t = self.t
        if not t.phases:
            self.phase_id = None
            self.menu.configure(values=["Sin fases"])
            self.menu.set("Sin fases")
            self.info.configure(text="")
            self.bar.set(0)
            box = ctk.CTkFrame(self.body, fg_color="transparent")
            box.pack(expand=True)
            label(box, "🏓", 56).pack(pady=(60, 4))
            label(box, "Este torneo todavía no tiene fases", 18, "bold").pack()
            label(box, "Crea una fase de tabla (todos contra todos) o de llaves (eliminación).\n"
                       "Puedes encadenar varias: por ejemplo una tabla y luego llaves con los mejores 8.",
                  13, color=MUTED, justify="center").pack(pady=8)
            btn(box, "＋ Crear la primera fase", self.new_phase, height=42).pack(pady=8)
            return
        if not self.ph:
            self.select(t.phases[0]["id"])
        names = [p["name"] for p in t.phases]
        self.menu.configure(values=names)
        self.menu.set(self.ph["name"])
        done, total = t.progress(self.ph)
        kind = "Tabla" if self.ph["type"] == "table" else "Llaves"
        self.info.configure(text=f"{kind} · {len(self.ph['players'])} jugadores · {done}/{total} partidos")
        self.bar.set(done / total if total else 0)
        if self.ph["type"] == "table":
            self._render_table()
        else:
            self._render_bracket()

    # ---- acciones
    def new_phase(self):
        if len(self.t.players) < 2:
            messagebox.showinfo("Faltan participantes", "Añade al menos 2 participantes primero.")
            return

        def done(ph):
            self.select(ph["id"])
            self.view.changed()
        PhaseDialog(self.winfo_toplevel(), self.t, done)

    def settings(self):
        if self.ph:
            PhaseSettingsDialog(self.winfo_toplevel(), self.t, self.ph, self.view.changed)

    def dates(self):
        if self.ph:
            DatesDialog(self.winfo_toplevel(), self.t, self.ph, self.view.changed)

    def export_img(self):
        if self.ph:
            self.view.open_export(self.ph["name"], "Partidos", self.round if self.ph["type"] == "table" else None)

    def reshuffle(self):
        ph = self.ph
        if not ph:
            return
        txt = ("Se mezclarán los partidos pendientes entre las jornadas (los jugados no cambian)."
               if ph["type"] == "table" else "Se volverá a sortear toda la llave.")
        if not messagebox.askyesno("Re-sortear", txt + "\n\n¿Continuar?"):
            return
        try:
            self.t.reshuffle(ph)
        except ValueError as e:
            messagebox.showinfo("No se pudo", str(e))
            return
        self.round = self._first_pending_round()
        self.view.changed()

    def delete_phase(self):
        ph = self.ph
        if ph and messagebox.askyesno("Eliminar fase", f"¿Eliminar «{ph['name']}» y todos sus partidos?"):
            self.t.delete_phase(ph)
            self.phase_id = None
            self.view.changed()

    def edit_match(self, m):
        MatchDialog(self.winfo_toplevel(), self.t, self.ph, m, self.view.changed)

    # ---- tabla: jornadas con tarjetas
    def _render_table(self):
        ph, t = self.ph, self.t
        rounds = sorted({m["round"] for m in ph["matches"]})
        if not rounds:
            label(self.body, "Sin partidos en esta fase.", 14, color=MUTED).pack(pady=40)
            return
        if self.round not in rounds:
            self.round = rounds[0]
        nav = ctk.CTkFrame(self.body, fg_color="transparent")
        nav.pack(fill="x", pady=(0, 6))
        idx = rounds.index(self.round)
        btn(nav, "◀", lambda: self._go(rounds, idx - 1), "ghost", 42).pack(side="left")
        om = menu(nav, [f"Jornada {r}" for r in rounds], width=160,
                  command=lambda v: self._set_round(int(v.split()[-1])))
        om.set(f"Jornada {self.round}")
        om.pack(side="left", padx=6)
        btn(nav, "▶", lambda: self._go(rounds, idx + 1), "ghost", 42).pack(side="left")
        btn(nav, "＋ Partido", lambda: AddMatchDialog(self.winfo_toplevel(), t, ph, self.round,
                                                         self.view.changed), "ghost").pack(side="right")
        lst = ctk.CTkScrollableFrame(self.body, fg_color="transparent")
        lst.pack(fill="both", expand=True)
        lst.grid_columnconfigure(0, weight=1)
        for i, m in enumerate(sorted((x for x in ph["matches"] if x["round"] == self.round),
                                     key=lambda x: x["pos"])):
            col = {"pending": R.AMBER, "played": R.ACCENT, "noshow": R.RED}.get(m["status"], R.GREY)
            cv = CardCanvas(lst, 88, col, self._match_drawer(m), radius=24)
            cv.grid(row=i, column=0, padx=6, pady=6, sticky="ew")
        rest = t.resting(ph, self.round)
        if rest:
            n_m = sum(1 for x in ph["matches"] if x["round"] == self.round)
            cv = CardCanvas(lst, 70, R.BLUE, self._rest_drawer(rest), radius=24)
            cv.grid(row=n_m, column=0, padx=6, pady=6, sticky="ew")

    def _rest_drawer(self, rest):
        t = self.t

        def draw(cv, w, h):
            cv.create_text(26, h / 2, text="Descansa esta jornada" if len(rest) == 1 else "Descansan esta jornada",
                           anchor="w", fill=BLUE, font=(FONT, 11, "bold"))
            x = 250
            if len(rest) == 1:
                cv.create_image(x, h / 2 - 17, image=tk_shield(t.player(rest[0]), 34), anchor="nw")
                cv.create_text(x + 34 + 12, h / 2, text=trunc(t.nick(rest[0]), 13, True, w - x - 70),
                               anchor="w", fill=TEXT, font=(FONT, 13, "bold"))
            else:
                cv.create_text(x, h / 2, text=trunc(", ".join(t.nick(p) for p in rest), 13, True, w - x - 24),
                               anchor="w", fill=TEXT, font=(FONT, 13, "bold"))
        return draw

    def _go(self, rounds, i):
        if 0 <= i < len(rounds):
            self.round = rounds[i]
            self.refresh()

    def _set_round(self, r):
        self.round = r
        self.refresh()

    def _match_drawer(self, m):
        t = self.t

        def draw(cv, w, h):
            cx = w / 2
            st = m["status"]
            win = L.match_winner(m)
            chip, col = {"pending": ("Pendiente", AMBER), "played": ("Jugado", ACCENT),
                         "noshow": ("No se presentó", RED)}.get(st, ("", MUTED))
            cv.create_text(26, 32, text=L.pretty_date(m["date"]), anchor="w", fill=MUTED, font=(FONT, 10))
            cv.create_oval(26, 51, 34, 59, fill=col, outline=col)
            cv.create_text(42, 55, text=chip, anchor="w", fill=col, font=(FONT, 10, "bold"))
            maxn = max(40, cx - 108 - 190)
            for num, sgn in ((1, -1), (2, 1)):
                pid = m[f"p{num}"]
                sx = cx + sgn * 62 - (34 if sgn < 0 else 0)
                cv.create_image(sx, h / 2 - 17, image=tk_shield(t.player(pid), 34), anchor="nw")
                color = ACCENT if win == num else (RED if st == "noshow" and m["absent"] in (f"p{num}", "both")
                                                    else TEXT)
                nick = trunc(t.nick(pid), 13, True, maxn)
                if sgn < 0:
                    cv.create_text(sx - 12, h / 2, text=nick, anchor="e", fill=color, font=(FONT, 13, "bold"))
                else:
                    cv.create_text(sx + 34 + 12, h / 2, text=nick, anchor="w", fill=color, font=(FONT, 13, "bold"))
            if st == "played":
                sc, scol = f"{m['s1']} – {m['s2']}", TEXT
            elif st == "noshow":
                sc, scol = "W.O.", RED
            else:
                sc, scol = "vs", MUTED
            cv.create_text(cx, h / 2, text=sc, fill=scol, font=(FONT, 17, "bold"))
            cv.pill(w - 24 - 92, h / 2 - 15, 92, 30, "✎ Editar", R.hexc(R.CARD2), TEXT, lambda: self.edit_match(m))
        return draw

    # ---- llaves: lienzo
    def _render_bracket(self):
        ph, t = self.ph, self.t
        Rn = t.bracket_rounds(ph)
        frame = ctk.CTkFrame(self.body, fg_color=CARD, corner_radius=22)
        frame.pack(fill="both", expand=True)
        frame.grid_rowconfigure(0, weight=1)
        frame.grid_columnconfigure(0, weight=1)
        cv = tk.Canvas(frame, bg=CARD, highlightthickness=0)
        vs = ctk.CTkScrollbar(frame, orientation="vertical", command=cv.yview)
        hs = ctk.CTkScrollbar(frame, orientation="horizontal", command=cv.xview)
        cv.configure(xscrollcommand=hs.set, yscrollcommand=vs.set)
        cv.grid(row=0, column=0, sticky="nsew", padx=6, pady=6)
        vs.grid(row=0, column=1, sticky="ns")
        hs.grid(row=1, column=0, sticky="ew")
        self._imgs = []

        BW, BH, GAP, UNIT, TOP, LEFT = 230, 64, 64, 88, 56, 28
        for r in range(1, Rn + 1):
            x = LEFT + (r - 1) * (BW + GAP)
            cv.create_text(x + BW / 2, 26, text=L.round_name(r, Rn), fill=MUTED, font=(FONT, 12, "bold"))
            for m in [q for q in ph["matches"] if q["round"] == r and not q.get("third")]:
                cy = TOP + (m["pos"] + 0.5) * UNIT * 2 ** (r - 1)
                self._draw_match(cv, m, x, cy - BH / 2, BW, BH)
                if r < Rn:
                    ny = TOP + ((m["pos"] // 2) + 0.5) * UNIT * 2 ** r
                    mx = x + BW + GAP / 2
                    cv.create_line(x + BW, cy, mx, cy, mx, ny, x + BW + GAP, ny, fill="#3a3c4a", width=2)
        th = t.find(ph, Rn, 1, third=True)
        if th:
            x = LEFT + (Rn - 1) * (BW + GAP)
            fy = TOP + 0.5 * UNIT * 2 ** (Rn - 1)
            cv.create_text(x + BW / 2, fy + BH + 42, text="3er lugar", fill=MUTED, font=(FONT, 12, "bold"))
            self._draw_match(cv, th, x, fy + BH + 58, BW, BH)
        bb = cv.bbox("all")
        if bb:
            cv.configure(scrollregion=(0, 0, bb[2] + 30, bb[3] + 30))

        def wheel(e):
            if e.state & 0x1:
                cv.xview_scroll(-1 * (e.delta // 120), "units")
            else:
                cv.yview_scroll(-1 * (e.delta // 120), "units")
        cv.bind("<MouseWheel>", wheel)
        cv.bind("<Button-4>", lambda e: cv.yview_scroll(-1, "units"))
        cv.bind("<Button-5>", lambda e: cv.yview_scroll(1, "units"))

    def _draw_match(self, cv, m, x, y, BW, BH):
        t = self.t
        st = m["status"]
        w = L.match_winner(m)
        tag = f"m{m['id']}"
        ready = m["p1"] not in (None, L.BYE) and m["p2"] not in (None, L.BYE)
        color = R.ACCENT if st in ("played", "noshow") else R.AMBER if (st == "pending" and ready) else R.GREY
        im = ImageTk.PhotoImage(R.card_image(BW, BH, color, 16, fill=(36, 37, 45), ring=2))
        self._imgs.append(im)
        cv.create_image(x, y, image=im, anchor="nw", tags=(tag,))
        cv.create_line(x + 12, y + BH / 2, x + BW - 12, y + BH / 2, fill="#32333f", tags=(tag,))
        for i, (slot, num) in enumerate((("p1", 1), ("p2", 2))):
            pid = m[slot]
            ry = y + i * BH / 2 + BH / 4
            if pid == L.BYE:
                cv.create_text(x + 16, ry, text="BYE (pasa directo)", anchor="w", fill=MUTED,
                               font=(FONT, 10, "italic"), tags=(tag,))
                continue
            cv.create_image(x + 12, ry - 11, image=tk_shield(t.player(pid), 22), anchor="nw", tags=(tag,))
            if pid is None:
                cv.create_text(x + 44, ry, text="Por definir", anchor="w", fill=MUTED,
                               font=(FONT, 11, "italic"), tags=(tag,))
                continue
            color_t = ACCENT if w == num else (RED if st == "noshow" and m["absent"] in (slot, "both") else TEXT)
            cv.create_text(x + 44, ry, text=trunc(t.nick(pid), 12, w == num, BW - 44 - 56), anchor="w",
                           fill=color_t, font=(FONT, 12, "bold" if w == num else "normal"), tags=(tag,))
            if st == "played":
                cv.create_text(x + BW - 14, ry, text=str(m["s1" if num == 1 else "s2"]), anchor="e",
                               fill=color_t, font=(FONT, 13, "bold"), tags=(tag,))
            elif st == "noshow":
                cv.create_text(x + BW - 14, ry, text="W.O." if m["absent"] in (slot, "both") else "✔",
                               anchor="e", fill=color_t, font=(FONT, 11, "bold"), tags=(tag,))
        if m["date"] and st == "pending":
            cv.create_text(x + BW, y - 9, text=L.pretty_date(m["date"]), anchor="e", fill=MUTED,
                           font=(FONT, 9), tags=(tag,))
        if st != "bye":
            cv.tag_bind(tag, "<Button-1>", lambda e, mm=m: self.edit_match(mm))
            cv.tag_bind(tag, "<Enter>", lambda e: cv.configure(cursor="hand2"))
            cv.tag_bind(tag, "<Leave>", lambda e: cv.configure(cursor=""))


class StandingsTab(ctk.CTkFrame):
    COLS = R.STAT_COLS
    RH = 58
    CW = 62

    def __init__(self, master, view):
        super().__init__(master, fg_color="transparent")
        self.view, self.t = view, view.t
        self.choice = "General"
        self.rows = []
        self._refs = []
        top = ctk.CTkFrame(self, fg_color="transparent")
        top.pack(fill="x", pady=(4, 6))
        label(top, "Tabla de posiciones", 20, "bold").pack(side="left")
        self.menu = menu(top, ["General"], width=220, command=self._pick)
        self.menu.pack(side="left", padx=14)
        btn(top, "🖼 Imagen", self.export_img, "ghost").pack(side="right", padx=(8, 0))
        self.incl = ctk.CTkSwitch(top, text="Incluir llaves en la general", progress_color=ACCENT,
                                  text_color=MUTED, command=self.refresh)
        self.incl.pack(side="right", padx=8)
        label(self, "Victoria 3 pts · Derrota presentándose 1 pt · No se presentó 0 pts · "
                    "Desempate: puntos a favor (PF), luego diferencia.", 12, color=MUTED).pack(anchor="w")

        wrap = ctk.CTkFrame(self, fg_color=CARD, corner_radius=22)
        wrap.pack(fill="both", expand=True, pady=(10, 0))
        self.hdr = tk.Canvas(wrap, height=38, bg=CARD, highlightthickness=0)
        self.hdr.pack(fill="x", padx=(14, 14), pady=(10, 0))
        inner = ctk.CTkFrame(wrap, fg_color="transparent")
        inner.pack(fill="both", expand=True, padx=(14, 6), pady=(0, 10))
        self.cv = tk.Canvas(inner, bg=CARD, highlightthickness=0)
        sb = ctk.CTkScrollbar(inner, command=self.cv.yview)
        self.cv.configure(yscrollcommand=sb.set)
        self.cv.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        self.cv.bind("<Configure>", lambda e: self.redraw())
        self.cv.bind("<MouseWheel>", lambda e: self.cv.yview_scroll(-1 * (e.delta // 120), "units"))
        self.cv.bind("<Button-4>", lambda e: self.cv.yview_scroll(-1, "units"))
        self.cv.bind("<Button-5>", lambda e: self.cv.yview_scroll(1, "units"))

    def _pick(self, v):
        self.choice = v
        self.refresh()

    def export_img(self):
        self.view.open_export(ExportImageDialog.GENERAL if self.choice == "General" else self.choice, "Tabla")

    def refresh(self):
        t = self.t
        tables = [p for p in t.phases if p["type"] == "table"]
        names = ["General"] + [p["name"] for p in tables]
        self.menu.configure(values=names)
        if self.choice not in names:
            self.choice = "General"
        self.menu.set(self.choice)
        if self.choice == "General":
            self.rows = t.standings(None, include_brackets=bool(self.incl.get()))
        else:
            self.rows = t.standings(next(p for p in tables if p["name"] == self.choice))
        self.redraw()

    def redraw(self):
        cv, t = self.cv, self.t
        w = cv.winfo_width()
        if w < 80:
            return
        cv.delete("all")
        self.hdr.delete("all")
        self._refs = []
        CW, RH = self.CW, self.RH
        n = len(self.COLS)
        self.hdr.create_text(22, 19, text="PARTICIPANTE", anchor="w", fill=MUTED, font=(FONT, 9, "bold"))
        for j, (h, _) in enumerate(self.COLS):
            self.hdr.create_text(w - 14 - CW * (n - j) + CW / 2, 19, text=h, fill=MUTED, font=(FONT, 9, "bold"))
        rows = self.rows
        if not rows:
            cv.create_text(w / 2, 80, text="Aún no hay participantes.", fill=MUTED, font=(FONT, 13))
            return
        played = any(r["pj"] for r in rows)
        medals = {1: R.GOLD, 2: R.SILVER, 3: R.BRONZE}
        for i, r in enumerate(rows):
            y = i * RH
            cy = y + RH / 2
            lead = played and r["pos"] == 1 and r["pj"]
            if lead:
                im = ImageTk.PhotoImage(R.card_image(w - 4, RH - 6, R.ACCENT, 26, fill=(20, 46, 42), glow=0.32))
                self._refs.append(im)
                cv.create_image(2, y + 3, image=im, anchor="nw")
            else:
                cv.create_line(14, y + RH - 1, w - 14, y + RH - 1, fill=LINE)
            medal = medals.get(r["pos"]) if played and r["pj"] else None
            if medal:
                cv.create_oval(22, cy - 14, 50, cy + 14, fill=R.hexc(medal), outline="")
                cv.create_text(36, cy, text=str(r["pos"]), fill="#19191e", font=(FONT, 11, "bold"))
            else:
                cv.create_text(36, cy, text=str(r["pos"]), fill=MUTED, font=(FONT, 12))
            cv.create_image(66, cy - 18, image=tk_shield(t.player(r["pid"]), 36), anchor="nw")
            cv.create_text(112, cy, text=trunc(t.nick(r["pid"]), 14, True, w - 112 - CW * n - 20), anchor="w",
                           fill=TEXT, font=(FONT, 14, "bold"))
            for j, (_, k) in enumerate(self.COLS):
                v = r[k]
                s = f"{v:+d}" if k == "dif" else str(v)
                cx = w - 14 - CW * (n - j) + CW / 2
                if k == "pts":
                    cv.create_text(cx, cy, text=s, fill=ACCENT if lead else TEXT, font=(FONT, 15, "bold"))
                else:
                    cv.create_text(cx, cy, text=s, fill="#c8cbd6", font=(FONT, 12))
        cv.configure(scrollregion=(0, 0, w, len(rows) * RH + 6))


# ----------------------------------------------------------------- vista torneo
class TournamentView(ctk.CTkFrame):
    TABS = [("players", "👥  Participantes"), ("phases", "🏓  Fases y partidos"), ("table", "🏆  Tabla de posiciones")]

    def __init__(self, master, app, t):
        super().__init__(master, fg_color=BG)
        self.app, self.t = app, t
        head = ctk.CTkFrame(self, fg_color="transparent")
        head.pack(fill="x", padx=30, pady=(22, 8))
        btn(head, "←", app.show_home, "ghost", 44, 40).pack(side="left")
        self.title = label(head, t.name, 28, "bold")
        self.title.pack(side="left", padx=18)
        btn(head, "✎", self.rename, "ghost", 40, 36).pack(side="left")
        btn(head, "⇧  Exportar torneo", self.export, "ghost", 160, 40).pack(side="right")
        btn(head, "🖼  Exportar imagen", lambda: self.open_export(), "primary", 170, 40).pack(side="right", padx=8)

        panel = ctk.CTkFrame(self, fg_color=PANEL, corner_radius=32)
        panel.pack(fill="both", expand=True, padx=26, pady=(4, 24))
        nav = ctk.CTkFrame(panel, fg_color="transparent")
        nav.pack(fill="x", padx=24, pady=(20, 8))
        self.nav_btns = {}
        for key, text in self.TABS:
            b = ctk.CTkButton(nav, text=text, height=38, corner_radius=19, font=font(13, "bold"),
                              command=lambda k=key: self.show(k))
            b.pack(side="left", padx=(0, 8))
            self.nav_btns[key] = b
        stage = ctk.CTkFrame(panel, fg_color="transparent")
        stage.pack(fill="both", expand=True, padx=20, pady=(0, 18))
        self.tabs = {"players": PlayersTab(stage, self), "phases": PhasesTab(stage, self),
                     "table": StandingsTab(stage, self)}
        self.current = None
        self.show("players")
        self.refresh_all()

    def show(self, key):
        if self.current:
            self.tabs[self.current].pack_forget()
        self.current = key
        self.tabs[key].pack(fill="both", expand=True)
        for k, b in self.nav_btns.items():
            on = (k == key)
            b.configure(fg_color=ACCENT if on else CARD2, hover_color=ACCENT_H if on else HOVER,
                        text_color=DARKTXT if on else TEXT)
        if hasattr(self, "tabs"):
            self.tabs[key].refresh()

    def changed(self):
        self.t.save()
        self.refresh_all()

    def refresh_all(self):
        for tb in self.tabs.values():
            tb.refresh()

    def rename(self):
        d = ctk.CTkInputDialog(text="Nombre del torneo:", title="Renombrar torneo")
        v = d.get_input()
        if v and v.strip():
            self.t.name = v.strip()
            self.title.configure(text=self.t.name)
            self.t.save()

    def export(self):
        path = filedialog.asksaveasfilename(defaultextension=L.FILE_EXT, initialfile=f"{self.t.name}{L.FILE_EXT}",
                                            filetypes=[("Torneo PingPong", f"*{L.FILE_EXT}")])
        if path:
            try:
                self.t.export_to(path)
                messagebox.showinfo("Exportado", f"Torneo guardado en:\n{path}")
            except OSError as e:
                messagebox.showerror("Error", str(e))

    def open_export(self, phase_name=None, content="Tabla + partidos", rnd=None):
        if not self.t.players:
            messagebox.showinfo("Nada que exportar", "Añade participantes primero.")
            return
        if phase_name is None:
            ph = self.tabs["phases"].ph
            phase_name = ph["name"] if ph else ExportImageDialog.GENERAL
        ExportImageDialog(self.winfo_toplevel(), self.t, phase_name, content, rnd)

    def offer_phase_join(self, players):
        """Participante(s) nuevo(s) a mitad de torneo: ofrece meterlos en fases en curso."""
        t = self.t
        for ph in t.phases:
            if ph["type"] == "table":
                if not any(m["status"] == "pending" for m in ph["matches"]):
                    continue
            elif t.bracket_finished(ph):
                continue
            names = ", ".join(p["nick"] for p in players)
            extra = ("Se acomodarán sus partidos contra todos dentro de las jornadas que quedan "
                     "(los pendientes se reacomodan; los jugados no cambian)." if ph["type"] == "table"
                     else "Ocupará un lugar libre (BYE) si lo hay.")
            if not messagebox.askyesno("Participante nuevo", f"¿Meter a {names} en la fase «{ph['name']}»?\n{extra}"):
                continue
            for p in players:
                try:
                    messagebox.showinfo("Participante agregado", t.add_player_to_phase(ph, p["id"]))
                except ValueError as e:
                    messagebox.showinfo("No se pudo", str(e))
                    break
        self.changed()


# ------------------------------------------------------------------- inicio
class HomeView(ctk.CTkFrame):
    COLS = 3

    def __init__(self, master, app):
        super().__init__(master, fg_color=BG)
        self.app = app
        head = ctk.CTkFrame(self, fg_color="transparent")
        head.pack(fill="x", padx=34, pady=(26, 0))
        label(head, "🏓  Mis torneos", 30, "bold").pack(side="left")
        btn(head, "⇩  Importar torneo", app.import_tournament, "ghost", 170, 40).pack(side="right", padx=(8, 0))
        btn(head, "＋  Nuevo torneo", app.new_tournament, "primary", 160, 40).pack(side="right")
        label(self, "Todo se guarda solo. Usa Exportar para compartir un torneo en un archivo.",
              13, color=MUTED).pack(anchor="w", padx=38, pady=(2, 10))
        panel = ctk.CTkFrame(self, fg_color=PANEL, corner_radius=32)
        panel.pack(fill="both", expand=True, padx=26, pady=(0, 24))
        self.scroll = ctk.CTkScrollableFrame(panel, fg_color="transparent")
        self.scroll.pack(fill="both", expand=True, padx=14, pady=14)
        for c in range(self.COLS):
            self.scroll.grid_columnconfigure(c, weight=1, uniform="hc")
        self.refresh()

    def refresh(self):
        for w in self.scroll.winfo_children():
            w.destroy()
        items = L.list_tournaments()
        if not items:
            box = ctk.CTkFrame(self.scroll, fg_color="transparent")
            box.grid(row=0, column=0, columnspan=self.COLS, pady=90)
            label(box, "Todavía no hay torneos", 20, "bold").pack()
            label(box, "Crea uno nuevo o importa un archivo .pingpong", 13, color=MUTED).pack(pady=6)
            return
        for i, info in enumerate(items):
            cv = CardCanvas(self.scroll, 196, GLOWS[i % len(GLOWS)], self._drawer(info, GLOWS[i % len(GLOWS)]),
                            radius=26)
            cv.grid(row=i // self.COLS, column=i % self.COLS, padx=10, pady=10, sticky="ew")

    def _drawer(self, info, rgb):
        hexc = R.hexc(rgb)
        pct = (info["done"] / info["total"]) if info.get("total") else 0

        def draw(cv, w, h):
            cv.create_text(26, 36, text=trunc(info["name"], 16, True, w - 52), anchor="w", fill=TEXT,
                           font=(FONT, 16, "bold"))
            cv.create_text(26, 62, text=f"{info['players']} participantes · {info['phases']} fases",
                           anchor="w", fill=MUTED, font=(FONT, 10))
            cv.create_text(26, 98, text="Progreso", anchor="w", fill=TEXT, font=(FONT, 10, "bold"))
            cv.create_text(w - 26, 98, text=f"{int(pct * 100)}%", anchor="e", fill=TEXT, font=(FONT, 10, "bold"))
            x1, x2, y = 30, w - 30, 120
            cv.create_line(x1, y, x2, y, width=8, capstyle="round", fill="#34353f")
            if pct > 0:
                cv.create_line(x1, y, x1 + (x2 - x1) * pct, y, width=8, capstyle="round", fill=hexc)
            cv.pill(22, h - 50, 84, 32, "Abrir", hexc, DARKTXT, lambda: self.app.open_tournament(info["id"]), 11)
            cv.pill(w - 22 - 40, h - 50, 40, 32, "🗑", "#4a1f1f", "#ffb4a8", lambda: self.app.delete_tournament(info))
            cv.pill(w - 22 - 40 - 8 - 40, h - 50, 40, 32, "⇧", R.hexc(R.CARD2), TEXT,
                    lambda: self.app.export_tournament(info))
        return draw


# --------------------------------------------------------------------- app
class App(ctk.CTk):
    def __init__(self):
        super().__init__()
        self.title("PingPong Manager")
        self.geometry("1280x820")
        self.minsize(1060, 680)
        self.configure(fg_color=BG)
        self.view = None
        self.show_home()

    def _swap(self, view):
        if self.view is not None:
            self.view.destroy()
        self.view = view
        view.pack(fill="both", expand=True)

    def show_home(self):
        self._swap(HomeView(self, self))

    def open_tournament(self, tid):
        try:
            t = L.Tournament.load(tid)
        except Exception as e:
            messagebox.showerror("No se pudo abrir", str(e))
            return
        self._swap(TournamentView(self, self, t))

    def new_tournament(self):
        d = ctk.CTkInputDialog(text="Nombre del torneo:", title="Nuevo torneo")
        name = d.get_input()
        if name and name.strip():
            t = L.Tournament(name.strip())
            t.save()
            self._swap(TournamentView(self, self, t))

    def import_tournament(self):
        path = filedialog.askopenfilename(title="Importar torneo",
                                          filetypes=[("Torneo PingPong", f"*{L.FILE_EXT} *.json"), ("Todos", "*.*")])
        if not path:
            return
        try:
            t = L.Tournament.import_file(path)
        except Exception as e:
            messagebox.showerror("Archivo no válido", f"No se pudo importar el torneo.\n{e}")
            return
        t.save()
        self._swap(TournamentView(self, self, t))

    def export_tournament(self, info):
        try:
            t = L.Tournament.load(info["id"])
        except Exception as e:
            messagebox.showerror("Error", str(e))
            return
        path = filedialog.asksaveasfilename(defaultextension=L.FILE_EXT, initialfile=f"{t.name}{L.FILE_EXT}",
                                            filetypes=[("Torneo PingPong", f"*{L.FILE_EXT}")])
        if path:
            t.export_to(path)
            messagebox.showinfo("Exportado", f"Torneo guardado en:\n{path}")

    def delete_tournament(self, info):
        if messagebox.askyesno("Eliminar torneo", f"¿Eliminar «{info['name']}» definitivamente?\n"
                                                  "Puedes exportarlo antes para conservar una copia."):
            L.Tournament.delete(info["id"])
            self.view.refresh()


if __name__ == "__main__":
    App().mainloop()
