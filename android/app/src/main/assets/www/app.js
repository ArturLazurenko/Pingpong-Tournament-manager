/* Interfaz móvil de PingPong Manager (paridad con app.py) */
(function () {
  "use strict";

  const L = window.PPLogic;
  const R = window.PPRender;

  const GLOWS = ["#1fd1a5", "#f5b042", "#e0533d", "#3b86f0"];

  const appEl = document.getElementById("app");
  const modalRoot = document.getElementById("modal-root");
  const toastRoot = document.getElementById("toast-root");
  const importTournamentInput = document.getElementById("file-import-tournament");
  const importShieldInput = document.getElementById("file-import-shield");

  const state = {
    view: "home", // 'home' | 'tournament'
    tournament: null,
    tab: "players", // 'players' | 'phases' | 'table'
    phaseId: null,
    round: 1,
    bracketZoom: 1,
    standingsChoice: "General",
    includeBrackets: false,
    modalStack: []
  };

  // --------------------------------------------------------------- utilidades
  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function glowStyle(hex) {
    const [r, g, b] = L.hexToRgb(hex);
    return `--glow:${hex};--glow-soft:rgba(${r},${g},${b},0.14);`;
  }

  function toast(msg, isError = false) {
    const el = document.createElement("div");
    el.className = "toast" + (isError ? " error" : "");
    el.textContent = msg;
    toastRoot.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
  }

  function hasBridge() {
    return typeof window.AndroidBridge === "object" && window.AndroidBridge !== null;
  }

  function downloadOrSaveText(filename, text, mimeType) {
    if (hasBridge()) {
      try {
        const res = window.AndroidBridge.saveTextFile(filename, text, mimeType);
        toast(res || `Archivo guardado: ${filename}`);
        return;
      } catch (e) {
        toast("No se pudo guardar en Descargas: " + e.message, true);
        return;
      }
    }
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Descargado: ${filename}`);
  }

  function saveImagePng(filename, dataUrl) {
    const base64 = dataUrl.split(",")[1];
    if (hasBridge()) {
      try {
        const res = window.AndroidBridge.saveBase64Image(filename, base64);
        toast(res || `Imagen guardada en Galería: ${filename}`);
        return;
      } catch (e) {
        toast("No se pudo guardar la imagen: " + e.message, true);
        return;
      }
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(`Imagen descargada: ${filename}`);
  }

  function shareFile(filename, base64OrText, mimeType, isBase64) {
    if (hasBridge()) {
      try {
        if (isBase64) {
          window.AndroidBridge.shareBase64File(filename, base64OrText, mimeType);
        } else {
          window.AndroidBridge.shareTextFile(filename, base64OrText, mimeType);
        }
        return;
      } catch (e) {
        toast("No se pudo compartir: " + e.message, true);
        return;
      }
    }
    if (isBase64) {
      saveImagePng(filename, "data:" + mimeType + ";base64," + base64OrText);
    } else {
      downloadOrSaveText(filename, base64OrText, mimeType);
    }
  }

  function encodeImageFile(file, maxSide = 160) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Imagen no válida."));
        img.onload = () => {
          const m = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - m) / 2);
          const sy = Math.floor((img.height - m) / 2);
          const cv = document.createElement("canvas");
          cv.width = maxSide;
          cv.height = maxSide;
          const ctx = cv.getContext("2d");
          ctx.drawImage(img, sx, sy, m, m, 0, 0, maxSide, maxSide);
          const b64 = cv.toDataURL("image/png").split(",")[1];
          resolve("custom:" + b64);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ------------------------------------------------------------------ modales
  function openModal({ title, bodyHtml, footerHtml, onMount, onClose }) {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div class="modal-title">${esc(title)}</div>
          <button class="btn btn-ghost btn-sm btn-icon" data-close aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml !== undefined ? `<div class="modal-foot">${footerHtml}</div>` : ""}
      </div>
    `;

    const close = (fromCancel = true) => {
      const idx = state.modalStack.indexOf(entry);
      if (idx >= 0) state.modalStack.splice(idx, 1);
      backdrop.remove();
      if (fromCancel && onClose) onClose();
    };
    const entry = { close: () => close(true) };
    state.modalStack.push(entry);

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close(true);
    });
    backdrop.querySelector("[data-close]").addEventListener("click", () => close(true));
    modalRoot.appendChild(backdrop);

    if (onMount) onMount(backdrop, () => close(false));
    return () => close(false);
  }

  function showConfirm(title, message, confirmText = "Continuar", danger = false) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (val, closeFn) => {
        if (settled) return;
        settled = true;
        if (closeFn) closeFn();
        resolve(val);
      };
      openModal({
        title,
        bodyHtml: `<p style="margin:12px 0;white-space:pre-line;color:var(--text)">${esc(message)}</p>`,
        footerHtml: `
          <button class="btn btn-ghost" data-cancel>Cancelar</button>
          <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-ok>${esc(confirmText)}</button>
        `,
        onMount(el, closeFn) {
          el.querySelector("[data-cancel]").onclick = () => done(false, closeFn);
          el.querySelector("[data-ok]").onclick = () => done(true, closeFn);
        },
        onClose() {
          done(false, null);
        }
      });
    });
  }

  function showAlert(title, message) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (closeFn) => {
        if (settled) return;
        settled = true;
        if (closeFn) closeFn();
        resolve();
      };
      openModal({
        title,
        bodyHtml: `<p style="margin:12px 0;white-space:pre-line;color:var(--text)">${esc(message)}</p>`,
        footerHtml: `<button class="btn btn-primary" data-ok>Entendido</button>`,
        onMount(el, closeFn) {
          el.querySelector("[data-ok]").onclick = () => done(closeFn);
        },
        onClose() {
          done(null);
        }
      });
    });
  }

  function showPrompt(title, labelText, initialValue = "", placeholder = "") {
    return new Promise((resolve) => {
      let settled = false;
      const done = (val, closeFn) => {
        if (settled) return;
        settled = true;
        if (closeFn) closeFn();
        resolve(val);
      };
      openModal({
        title,
        bodyHtml: `
          <div class="field-group">
            <label class="field-label">${esc(labelText)}</label>
            <input id="prompt-input" class="input" type="text" value="${esc(initialValue)}" placeholder="${esc(placeholder)}" />
          </div>
        `,
        footerHtml: `
          <button class="btn btn-ghost" data-cancel>Cancelar</button>
          <button class="btn btn-primary" data-ok>Guardar</button>
        `,
        onMount(el, closeFn) {
          const inp = el.querySelector("#prompt-input");
          setTimeout(() => inp.focus(), 60);
          const submit = () => done(inp.value.trim() || null, closeFn);
          el.querySelector("[data-ok]").onclick = submit;
          el.querySelector("[data-cancel]").onclick = () => done(null, closeFn);
          inp.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
        },
        onClose() {
          done(null, null);
        }
      });
    });
  }

  // Botón Atrás de Android
  window.handleAndroidBack = function () {
    if (state.modalStack.length > 0) {
      state.modalStack[state.modalStack.length - 1].close();
      return true;
    }
    if (state.view === "tournament") {
      showHome();
      return true;
    }
    return false;
  };

  // ------------------------------------------------------------- navegación
  function showHome() {
    state.view = "home";
    state.tournament = null;
    state.phaseId = null;
    render();
  }

  function openTournament(t) {
    state.view = "tournament";
    state.tournament = t;
    state.tab = "players";
    state.phaseId = t.phases.length ? t.phases[0].id : null;
    state.round = firstPendingRound(t.getPhase(state.phaseId));
    state.standingsChoice = "General";
    render();
  }

  function changed() {
    if (state.tournament) state.tournament.save();
    render();
  }

  function currentPhase() {
    return state.tournament ? state.tournament.getPhase(state.phaseId) : null;
  }

  function firstPendingRound(ph) {
    if (!ph || !ph.matches.length) return 1;
    const pend = ph.matches.filter((m) => m.status === "pending").map((m) => m.round);
    if (pend.length) return Math.min(...pend);
    return Math.min(...ph.matches.map((m) => m.round));
  }

  // ------------------------------------------------------------------ render
  function render() {
    if (state.view === "home") {
      renderHome();
    } else {
      renderTournament();
    }
  }

  function renderHome() {
    const items = L.Storage.listTournaments();
    let cardsHtml = "";
    if (!items.length) {
      cardsHtml = `
        <div class="empty-state">
          <div class="emoji">🏓</div>
          <h3>Todavía no hay torneos</h3>
          <p>Crea uno nuevo o importa un archivo .pingpong de la versión de PC o celular.</p>
        </div>
      `;
    } else {
      cardsHtml = `<div class="cards-stack">` + items.map((info, i) => {
        const glow = GLOWS[i % GLOWS.length];
        const pct = info.total ? Math.round((info.done / info.total) * 100) : 0;
        return `
          <div class="glow-card" style="${glowStyle(glow)}">
            <div class="t-card-title">${esc(info.name)}</div>
            <div class="t-card-meta">${info.players} participantes · ${info.phases} fases</div>
            <div class="progress-row">
              <span>Progreso</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%;background:${glow}"></div>
            </div>
            <div class="t-card-actions">
              <button class="btn btn-primary btn-grow" style="background:${glow}" data-open="${esc(info.id)}">Abrir</button>
              <button class="btn btn-ghost btn-icon" data-export="${esc(info.id)}" title="Exportar .pingpong">⇧</button>
              <button class="btn btn-danger btn-icon" data-del="${esc(info.id)}" title="Eliminar">🗑</button>
            </div>
          </div>
        `;
      }).join("") + `</div>`;
    }

    appEl.innerHTML = `
      <header class="topbar">
        <div class="topbar-title">🏓 Mis torneos</div>
      </header>
      <div class="topbar-sub">Todo se guarda automáticamente. Exporta para compartir en .pingpong.</div>
      <div class="action-strip">
        <button id="btn-new-t" class="btn btn-primary btn-grow">＋ Nuevo torneo</button>
        <button id="btn-imp-t" class="btn btn-ghost">⇩ Importar</button>
      </div>
      <main class="main-panel">
        <div class="scroll-area">${cardsHtml}</div>
      </main>
    `;

    appEl.querySelector("#btn-new-t").onclick = async () => {
      const name = await showPrompt("Nuevo torneo", "Nombre del torneo", "", "Ej. Torneo Viernes");
      if (name) {
        const t = new L.Tournament(name);
        t.save();
        openTournament(t);
      }
    };

    appEl.querySelector("#btn-imp-t").onclick = () => {
      if (hasBridge() && typeof window.AndroidBridge.pickTournamentFile === "function") {
        window.AndroidBridge.pickTournamentFile();
        return;
      }
      importTournamentInput.value = "";
      importTournamentInput.click();
    };

    appEl.querySelectorAll("[data-open]").forEach((btn) => {
      btn.onclick = () => {
        try {
          openTournament(L.Storage.loadTournament(btn.dataset.open));
        } catch (e) {
          showAlert("No se pudo abrir", e.message);
        }
      };
    });

    appEl.querySelectorAll("[data-export]").forEach((btn) => {
      btn.onclick = () => {
        try {
          const t = L.Storage.loadTournament(btn.dataset.export);
          exportTournamentModal(t);
        } catch (e) {
          showAlert("Error", e.message);
        }
      };
    });

    appEl.querySelectorAll("[data-del]").forEach((btn) => {
      btn.onclick = async () => {
        const item = items.find((x) => x.id === btn.dataset.del);
        if (!item) return;
        const ok = await showConfirm(
          "Eliminar torneo",
          `¿Eliminar «${item.name}» definitivamente?\nPuedes exportarlo antes para conservar una copia.`,
          "Eliminar",
          true
        );
        if (ok) {
          L.Storage.deleteTournament(item.id);
          render();
        }
      };
    });
  }

  function importTournamentText(text) {
    try {
      const clean = String(text || "").replace(/^\uFEFF/, "").trim();
      const data = JSON.parse(clean);
      const t = L.Tournament.fromDict(data, true);
      t.save();
      while (state.modalStack.length > 0) {
        state.modalStack[state.modalStack.length - 1].close();
      }
      toast(`Torneo «${t.name}» importado.`);
      openTournament(t);
    } catch (err) {
      showAlert("Archivo no válido", "No se pudo importar el torneo.\n" + err.message);
    }
  }

  window.onAndroidPendingImport = function () {
    if (!hasBridge()) return;
    if (typeof window.AndroidBridge.consumePendingImportError === "function") {
      const err = window.AndroidBridge.consumePendingImportError();
      if (err) {
        showAlert("No se pudo importar", err);
        return;
      }
    }
    if (typeof window.AndroidBridge.consumePendingImport === "function") {
      const text = window.AndroidBridge.consumePendingImport();
      if (text !== null && text !== undefined && text !== "") {
        importTournamentText(text);
      }
    }
  };

  importTournamentInput.onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      importTournamentText(text);
    } catch (err) {
      showAlert("Archivo no válido", "No se pudo importar el torneo.\n" + err.message);
    }
  };

  function exportTournamentModal(t) {
    const json = JSON.stringify(t.toDict(), null, 1);
    const fname = `${t.name}${L.FILE_EXT}`;
    if (!hasBridge()) {
      downloadOrSaveText(fname, json, "application/json");
      return;
    }
    openModal({
      title: "Exportar torneo",
      bodyHtml: `<p style="margin:12px 0;color:var(--muted)">Archivo compatible con la versión de PC (.exe) y Android.</p>`,
      footerHtml: `
        <button class="btn btn-ghost" data-share>Compartir</button>
        <button class="btn btn-primary" data-save>Guardar en Descargas</button>
      `,
      onMount(el, closeFn) {
        el.querySelector("[data-save]").onclick = () => {
          downloadOrSaveText(fname, json, "application/octet-stream");
          closeFn();
        };
        el.querySelector("[data-share]").onclick = () => {
          shareFile(fname, json, "application/octet-stream", false);
          closeFn();
        };
      }
    });
  }

  // -------------------------------------------------------- vista torneo
  function renderTournament() {
    const t = state.tournament;
    appEl.innerHTML = `
      <header class="topbar">
        <button id="btn-back-home" class="btn btn-ghost btn-sm btn-icon" aria-label="Volver">←</button>
        <div class="topbar-title">${esc(t.name)}</div>
        <button id="btn-rename-t" class="btn btn-ghost btn-sm btn-icon" aria-label="Renombrar">✎</button>
        <button id="btn-exp-img" class="btn btn-primary btn-sm" aria-label="Exportar imagen">🖼 PNG</button>
        <button id="btn-exp-t" class="btn btn-ghost btn-sm btn-icon" aria-label="Exportar archivo">⇧</button>
      </header>
      <main class="main-panel with-nav">
        <div id="tab-stage" class="scroll-area"></div>
      </main>
      <nav class="bottom-nav">
        <button class="nav-btn ${state.tab === "players" ? "active" : ""}" data-tab="players">
          <span class="nav-ico">👥</span>
          <span>Participantes</span>
        </button>
        <button class="nav-btn ${state.tab === "phases" ? "active" : ""}" data-tab="phases">
          <span class="nav-ico">🏓</span>
          <span>Fases</span>
        </button>
        <button class="nav-btn ${state.tab === "table" ? "active" : ""}" data-tab="table">
          <span class="nav-ico">🏆</span>
          <span>Tabla</span>
        </button>
      </nav>
    `;

    appEl.querySelector("#btn-back-home").onclick = showHome;
    appEl.querySelector("#btn-rename-t").onclick = async () => {
      const name = await showPrompt("Renombrar torneo", "Nombre del torneo", t.name);
      if (name) {
        t.name = name;
        changed();
      }
    };
    appEl.querySelector("#btn-exp-t").onclick = () => exportTournamentModal(t);
    appEl.querySelector("#btn-exp-img").onclick = () => {
      if (!t.players.length) {
        showAlert("Nada que exportar", "Añade participantes primero.");
        return;
      }
      const ph = currentPhase();
      openExportImageDialog(ph ? ph.name : "Tabla general", "Tabla + partidos", ph && ph.type === "table" ? state.round : null);
    };

    appEl.querySelectorAll("[data-tab]").forEach((b) => {
      b.onclick = () => {
        state.tab = b.dataset.tab;
        render();
      };
    });

    const stage = appEl.querySelector("#tab-stage");
    if (state.tab === "players") renderPlayersTab(stage);
    else if (state.tab === "phases") renderPhasesTab(stage);
    else renderStandingsTab(stage);
  }

  // ------------------------------------------------------ tab participantes
  function renderPlayersTab(stage) {
    const t = state.tournament;
    let content = "";
    if (!t.players.length) {
      content = `
        <div class="empty-state">
          <div class="emoji">👥</div>
          <h3>Aún no hay participantes</h3>
          <p>Añade el primero con el botón verde o importa varios de una vez.</p>
        </div>
      `;
    } else {
      content = `<div class="cards-stack">` + t.players.map((p) => `
        <div class="glow-card" style="${glowStyle(p.color)}">
          <div class="player-card-top">
            ${L.shieldSvg(p.shield, p.color, 52)}
            <div class="player-info">
              <div class="player-nick">${esc(p.nick)}</div>
              <div class="player-name">${esc(p.name)}</div>
            </div>
            <div class="color-dot" style="background:${esc(p.color)}"></div>
          </div>
          <div class="player-card-actions">
            <button class="btn btn-ghost btn-sm btn-grow" data-edit-p="${esc(p.id)}">✎ Editar</button>
            <button class="btn btn-danger btn-sm btn-grow" data-del-p="${esc(p.id)}">✕ Quitar</button>
          </div>
        </div>
      `).join("") + `</div>`;
    }

    stage.innerHTML = `
      <div class="tab-head">
        <div class="tab-title">Participantes ${t.players.length}/${L.MAX_PLAYERS}</div>
        <div class="tab-actions">
          <button id="btn-bulk-p" class="btn btn-ghost btn-sm">＋ Varios</button>
          <button id="btn-add-p" class="btn btn-primary btn-sm">＋ Añadir</button>
        </div>
      </div>
      ${content}
    `;

    stage.querySelector("#btn-add-p").onclick = () => {
      if (t.players.length >= L.MAX_PLAYERS) {
        showAlert("Límite alcanzado", `El máximo es ${L.MAX_PLAYERS} participantes.`);
        return;
      }
      openPlayerDialog(null, async (name, nick, color, shield) => {
        const p = t.addPlayer(name, nick, color, shield);
        changed();
        await offerPhaseJoin([p]);
      });
    };

    stage.querySelector("#btn-bulk-p").onclick = () => {
      const free = L.MAX_PLAYERS - t.players.length;
      if (free <= 0) {
        showAlert("Límite alcanzado", `El máximo es ${L.MAX_PLAYERS} participantes.`);
        return;
      }
      openBulkDialog(free, async (lines) => {
        const added = [];
        for (const ln of lines) {
          if (t.players.length >= L.MAX_PLAYERS) {
            await showAlert("Límite alcanzado", `Solo se añadieron los primeros; el máximo es ${L.MAX_PLAYERS}.`);
            break;
          }
          const idx = ln.indexOf(",");
          const name = (idx >= 0 ? ln.slice(0, idx) : ln).trim();
          const nick = (idx >= 0 ? ln.slice(idx + 1) : "").trim();
          if (!name) continue;
          const i = t.players.length;
          added.push(t.addPlayer(
            name,
            nick,
            L.PALETTE[i % L.PALETTE.length],
            `builtin:${L.BUILTIN_SHIELDS[i % L.BUILTIN_SHIELDS.length]}`
          ));
        }
        changed();
        if (added.length) await offerPhaseJoin(added);
      });
    };

    stage.querySelectorAll("[data-edit-p]").forEach((b) => {
      b.onclick = () => {
        const p = t.player(b.dataset.editP);
        if (!p) return;
        openPlayerDialog(p, (name, nick, color, shield) => {
          t.updatePlayer(p.id, name, nick, color, shield);
          changed();
        });
      };
    });

    stage.querySelectorAll("[data-del-p]").forEach((b) => {
      b.onclick = async () => {
        const p = t.player(b.dataset.delP);
        if (!p) return;
        const ok = await showConfirm("Eliminar participante", `¿Eliminar a «${p.nick}»?`, "Eliminar", true);
        if (!ok) return;
        try {
          t.removePlayer(p.id);
          changed();
        } catch (e) {
          showAlert("No se puede eliminar", e.message);
        }
      };
    });
  }

  async function offerPhaseJoin(players) {
    const t = state.tournament;
    for (const ph of t.phases) {
      if (ph.type === "table") {
        if (!ph.matches.some((m) => m.status === "pending")) continue;
      } else if (t.bracketFinished(ph)) {
        continue;
      }
      const names = players.map((p) => p.nick).join(", ");
      const extra = ph.type === "table"
        ? "Se acomodarán sus partidos contra todos dentro de las jornadas que quedan (los pendientes se reacomodan; los jugados no cambian)."
        : "Ocupará un lugar libre (BYE) si lo hay.";
      const ok = await showConfirm("Participante nuevo", `¿Meter a ${names} en la fase «${ph.name}»?\n${extra}`, "Meter");
      if (!ok) continue;
      for (const p of players) {
        try {
          const msg = t.addPlayerToPhase(ph, p.id);
          await showAlert("Participante agregado", msg);
        } catch (e) {
          await showAlert("No se pudo", e.message);
          break;
        }
      }
    }
    changed();
  }

  function openPlayerDialog(player, onSave) {
    const t = state.tournament;
    let color = player ? player.color : L.PALETTE[t.players.length % L.PALETTE.length];
    let shield = player ? player.shield : "builtin:star";

    openModal({
      title: player ? "Editar participante" : "Nuevo participante",
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">Nombre completo</label>
          <input id="pl-name" class="input" type="text" placeholder="Ej. Juan Pérez" value="${esc(player ? player.name : "")}" />
        </div>
        <div class="field-group">
          <label class="field-label">Apodo (se muestra en tablas y llaves)</label>
          <input id="pl-nick" class="input" type="text" maxlength="18" placeholder="Ej. El Rayo" value="${esc(player ? player.nick : "")}" />
        </div>
        <div class="field-group">
          <label class="field-label">Color</label>
          <div class="swatches" id="pl-swatches">
            ${L.PALETTE.map((c) => `<button type="button" class="swatch ${c === color ? "active" : ""}" data-col="${c}" style="background:${c}"></button>`).join("")}
            <input id="pl-color-custom" type="color" value="${esc(color)}" style="width:36px;height:30px;border:none;background:none;padding:0;cursor:pointer" />
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">Escudo</label>
          <div class="shield-grid" id="pl-shields"></div>
          <div style="margin-top:8px;display:flex;align-items:center;gap:10px">
            <button type="button" id="pl-upload" class="btn btn-ghost btn-sm">⇪ Subir imagen…</button>
            <span id="pl-custom-lbl" style="font-size:12px;color:var(--muted)"></span>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-ghost" data-cancel>Cancelar</button>
        <button class="btn btn-primary" data-save>Guardar</button>
      `,
      onMount(el, closeFn) {
        const grid = el.querySelector("#pl-shields");
        const customLbl = el.querySelector("#pl-custom-lbl");
        const colorInp = el.querySelector("#pl-color-custom");

        const drawShields = () => {
          const keys = L.BUILTIN_SHIELDS.map((k) => `builtin:${k}`);
          if (shield.startsWith("custom:")) {
            keys.unshift(shield);
            customLbl.textContent = "Imagen personalizada";
          } else {
            customLbl.textContent = "";
          }
          grid.innerHTML = keys.map((k, idx) => `
            <button type="button" class="shield-opt ${k === shield ? "active" : ""}" data-sh-idx="${idx}">
              ${L.shieldSvg(k, color, 40)}
            </button>
          `).join("");
          grid.querySelectorAll("[data-sh-idx]").forEach((btn) => {
            btn.onclick = () => {
              shield = keys[Number(btn.dataset.shIdx)];
              drawShields();
            };
          });
        };

        const setColor = (c) => {
          color = c;
          colorInp.value = c;
          el.querySelectorAll(".swatch").forEach((sw) => {
            sw.classList.toggle("active", sw.dataset.col.toLowerCase() === c.toLowerCase());
          });
          drawShields();
        };

        el.querySelectorAll(".swatch").forEach((sw) => {
          sw.onclick = () => setColor(sw.dataset.col);
        });
        colorInp.oninput = (e) => setColor(e.target.value);

        el.querySelector("#pl-upload").onclick = () => {
          importShieldInput.value = "";
          importShieldInput.onchange = async (ev) => {
            const file = ev.target.files && ev.target.files[0];
            if (!file) return;
            try {
              shield = await encodeImageFile(file);
              drawShields();
            } catch (err) {
              showAlert("Imagen no válida", err.message);
            }
          };
          importShieldInput.click();
        };

        el.querySelector("[data-cancel]").onclick = closeFn;
        el.querySelector("[data-save]").onclick = () => {
          const name = el.querySelector("#pl-name").value.trim();
          const nick = el.querySelector("#pl-nick").value.trim().slice(0, 18);
          if (!name) {
            showAlert("Falta el nombre", "Escribe el nombre del participante.");
            return;
          }
          closeFn();
          onSave(name, nick, color, shield);
        };
        drawShields();
      }
    });
  }

  function openBulkDialog(free, onSave) {
    openModal({
      title: "Añadir varios",
      bodyHtml: `
        <p style="margin:10px 0 6px;font-size:12.5px;color:var(--muted)">
          Uno por línea. Formato: <b>Nombre, Apodo</b> (el apodo es opcional).<br/>
          Espacios libres: ${free}.
        </p>
        <textarea id="bulk-box" class="textarea" placeholder="Juan Pérez, El Rayo&#10;Ana López&#10;Carlos Ruiz, Carlitos"></textarea>
      `,
      footerHtml: `
        <button class="btn btn-ghost" data-cancel>Cancelar</button>
        <button class="btn btn-primary" data-save>Añadir</button>
      `,
      onMount(el, closeFn) {
        el.querySelector("[data-cancel]").onclick = closeFn;
        el.querySelector("[data-save]").onclick = () => {
          const lines = el.querySelector("#bulk-box").value
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
          closeFn();
          onSave(lines);
        };
      }
    });
  }

  // ------------------------------------------------------------- tab fases
  function renderPhasesTab(stage) {
    const t = state.tournament;
    if (!t.phases.length) {
      state.phaseId = null;
      stage.innerHTML = `
        <div class="empty-state">
          <div class="emoji">🏓</div>
          <h3>Este torneo todavía no tiene fases</h3>
          <p>Crea una fase de tabla (todos contra todos) o de llaves (eliminación). Puedes encadenar varias.</p>
          <button id="btn-first-ph" class="btn btn-primary">＋ Crear la primera fase</button>
        </div>
      `;
      stage.querySelector("#btn-first-ph").onclick = () => openNewPhaseDialog();
      return;
    }

    if (!currentPhase()) {
      state.phaseId = t.phases[0].id;
      state.round = firstPendingRound(currentPhase());
    }
    const ph = currentPhase();
    const [done, total] = t.progress(ph);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const kind = ph.type === "table" ? "Tabla" : "Llaves";

    stage.innerHTML = `
      <div class="phase-toolbar">
        <div class="phase-select-row">
          <select id="ph-select" class="select" style="flex:1">
            ${t.phases.map((p) => `<option value="${esc(p.id)}" ${p.id === ph.id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
          </select>
          <button id="btn-new-ph" class="btn btn-primary btn-sm">＋ Fase</button>
        </div>
        <div class="h-scroll-chips">
          <button id="btn-ph-settings" class="btn btn-ghost btn-sm">⚙ Ajustes</button>
          <button id="btn-ph-dates" class="btn btn-ghost btn-sm">📅 Fechas</button>
          <button id="btn-ph-reshuffle" class="btn btn-ghost btn-sm">🎲 Re-sortear</button>
          <button id="btn-ph-img" class="btn btn-ghost btn-sm">🖼 Imagen</button>
          <button id="btn-ph-del" class="btn btn-danger btn-sm">🗑 Eliminar</button>
        </div>
      </div>

      <div class="phase-meta-bar">
        <span class="phase-meta-text">${kind} · ${ph.players.length} jug. · ${done}/${total}</span>
        <div class="progress-track" style="flex:1">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div id="phase-body"></div>
    `;

    stage.querySelector("#ph-select").onchange = (e) => {
      state.phaseId = e.target.value;
      state.round = firstPendingRound(currentPhase());
      render();
    };
    stage.querySelector("#btn-new-ph").onclick = () => openNewPhaseDialog();
    stage.querySelector("#btn-ph-settings").onclick = () => openPhaseSettingsDialog(ph);
    stage.querySelector("#btn-ph-dates").onclick = () => openDatesDialog(ph);
    stage.querySelector("#btn-ph-img").onclick = () =>
      openExportImageDialog(ph.name, "Partidos", ph.type === "table" ? state.round : null);

    stage.querySelector("#btn-ph-reshuffle").onclick = async () => {
      const txt = ph.type === "table"
        ? "Se mezclarán los partidos pendientes entre las jornadas (los jugados no cambian)."
        : "Se volverá a sortear toda la llave.";
      if (!(await showConfirm("Re-sortear", txt + "\n\n¿Continuar?"))) return;
      try {
        t.reshuffle(ph);
        state.round = firstPendingRound(ph);
        changed();
      } catch (e) {
        showAlert("No se pudo", e.message);
      }
    };

    stage.querySelector("#btn-ph-del").onclick = async () => {
      if (await showConfirm("Eliminar fase", `¿Eliminar «${ph.name}» y todos sus partidos?`, "Eliminar", true)) {
        t.deletePhase(ph);
        state.phaseId = null;
        changed();
      }
    };

    const body = stage.querySelector("#phase-body");
    if (ph.type === "table") renderTablePhase(body, ph);
    else renderBracketPhase(body, ph);
  }

  function renderTablePhase(body, ph) {
    const t = state.tournament;
    const rounds = Array.from(new Set(ph.matches.map((m) => m.round))).sort((a, b) => a - b);
    if (!rounds.length) {
      body.innerHTML = `<div class="empty-state"><p>Sin partidos en esta fase.</p></div>`;
      return;
    }
    if (!rounds.includes(state.round)) state.round = rounds[0];
    const idx = rounds.indexOf(state.round);
    const ms = ph.matches.filter((m) => m.round === state.round).sort((a, b) => a.pos - b.pos);
    const rest = t.resting(ph, state.round);

    const cardsHtml = ms.map((m) => {
      const st = m.status;
      const win = L.matchWinner(m);
      const col = st === "played" ? "#1fd1a5" : st === "noshow" ? "#e0533d" : "#f5b042";
      const chip = st === "played" ? "Jugado" : st === "noshow" ? "No se presentó" : "Pendiente";
      const sc = st === "played" ? `${m.s1} – ${m.s2}` : st === "noshow" ? "W.O." : "vs";
      const scCol = st === "noshow" ? "var(--red)" : st === "played" ? "var(--text)" : "var(--muted)";

      const sideColor = (num) => {
        if (win === num) return "var(--accent)";
        if (st === "noshow" && (m.absent === `p${num}` || m.absent === "both")) return "var(--red)";
        return "var(--text)";
      };

      return `
        <div class="glow-card match-card" style="${glowStyle(col)}" data-match-id="${esc(m.id)}">
          <div class="match-card-top">
            <span class="match-date">${esc(L.prettyDate(m.date))}</span>
            <span class="status-chip" style="color:${col}">
              <span class="status-dot" style="background:${col}"></span>${chip}
            </span>
          </div>
          <div class="match-vs-row">
            <div class="match-side">
              ${L.shieldSvg(t.player(m.p1)?.shield, t.player(m.p1)?.color, 30)}
              <span class="match-nick" style="color:${sideColor(1)}">${esc(t.nick(m.p1))}</span>
            </div>
            <div class="match-score" style="color:${scCol}">${sc}</div>
            <div class="match-side right">
              ${L.shieldSvg(t.player(m.p2)?.shield, t.player(m.p2)?.color, 30)}
              <span class="match-nick" style="color:${sideColor(2)}">${esc(t.nick(m.p2))}</span>
            </div>
          </div>
        </div>
      `;
    }).join("");

    let restHtml = "";
    if (rest.length) {
      const restContent = rest.length === 1
        ? `${L.shieldSvg(t.player(rest[0])?.shield, t.player(rest[0])?.color, 28)}<span>${esc(t.nick(rest[0]))}</span>`
        : `<span>${esc(rest.map((id) => t.nick(id)).join(", "))}</span>`;
      restHtml = `
        <div class="glow-card rest-card" style="${glowStyle("#3b86f0")}">
          <span class="rest-badge">${rest.length === 1 ? "Descansa" : "Descansan"}</span>
          <div class="rest-names">${restContent}</div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="round-nav">
        <button id="rnd-prev" class="btn btn-ghost btn-sm btn-icon" ${idx <= 0 ? "disabled style='opacity:0.45'" : ""}>◀</button>
        <select id="rnd-select" class="select" style="flex:1">
          ${rounds.map((r) => `<option value="${r}" ${r === state.round ? "selected" : ""}>Jornada ${r}</option>`).join("")}
        </select>
        <button id="rnd-next" class="btn btn-ghost btn-sm btn-icon" ${idx >= rounds.length - 1 ? "disabled style='opacity:0.45'" : ""}>▶</button>
        <button id="rnd-add-m" class="btn btn-ghost btn-sm">＋ Partido</button>
      </div>
      <div class="cards-stack">${cardsHtml}${restHtml}</div>
    `;

    body.querySelector("#rnd-prev").onclick = () => {
      if (idx > 0) { state.round = rounds[idx - 1]; render(); }
    };
    body.querySelector("#rnd-next").onclick = () => {
      if (idx < rounds.length - 1) { state.round = rounds[idx + 1]; render(); }
    };
    body.querySelector("#rnd-select").onchange = (e) => {
      state.round = Number(e.target.value);
      render();
    };
    body.querySelector("#rnd-add-m").onclick = () => openAddMatchDialog(ph, state.round);
    body.querySelectorAll("[data-match-id]").forEach((card) => {
      card.onclick = () => {
        const m = ph.matches.find((x) => x.id === card.dataset.matchId);
        if (m) openMatchDialog(ph, m);
      };
    });
  }

  function renderBracketPhase(body, ph) {
    const t = state.tournament;
    const Rn = t.bracketRounds(ph);
    const BW = 216, BH = 64, GAP = 44, UNIT = 84, TOP = 42, LEFT = 18;
    const firstCount = ph.matches.filter((m) => m.round === 1 && !m.third).length;
    const th = t.find(ph, Rn, 1, true);

    const totalW = LEFT * 2 + Rn * BW + (Rn - 1) * GAP;
    const totalH = TOP + firstCount * UNIT + (th ? BH + 68 : 24);

    let linesSvg = "";
    let itemsHtml = "";

    const renderMatchBox = (m, x, y) => {
      const st = m.status;
      const w = L.matchWinner(m);
      const ready = m.p1 && m.p1 !== L.BYE && m.p2 && m.p2 !== L.BYE;
      const cls = (st === "played" || st === "noshow") ? "done" : (st === "pending" && ready ? "ready" : "");

      const dateTag = m.date && st === "pending"
        ? `<div class="bracket-date-tag" style="left:${x}px;top:${y - 14}px;width:${BW}px;text-align:right">${esc(L.prettyDate(m.date))}</div>`
        : "";

      const slotsHtml = [["p1", 1], ["p2", 2]].map(([slot, num]) => {
        const pid = m[slot];
        if (pid === L.BYE) {
          return `<div class="bracket-slot" style="color:var(--muted);font-style:italic">BYE (pasa directo)</div>`;
        }
        if (!pid) {
          return `<div class="bracket-slot">${L.shieldSvg("builtin:blank", "#475569", 20)}<span class="bracket-slot-name" style="color:var(--muted);font-style:italic">Por definir</span></div>`;
        }
        const col = w === num ? "var(--accent)" : (st === "noshow" && (m.absent === slot || m.absent === "both") ? "var(--red)" : "var(--text)");
        let rightTxt = "";
        if (st === "played") rightTxt = String(m[num === 1 ? "s1" : "s2"]);
        else if (st === "noshow") rightTxt = (m.absent === slot || m.absent === "both") ? "W.O." : "✔";
        return `
          <div class="bracket-slot" style="color:${col};font-weight:${w === num ? "800" : "600"}">
            ${L.shieldSvg(t.player(pid)?.shield, t.player(pid)?.color, 20)}
            <span class="bracket-slot-name">${esc(t.nick(pid))}</span>
            ${rightTxt ? `<span class="bracket-slot-score">${rightTxt}</span>` : ""}
          </div>
        `;
      }).join("");

      return `
        ${dateTag}
        <div class="bracket-match ${cls}" data-bm-id="${esc(m.id)}" style="left:${x}px;top:${y}px;width:${BW}px;height:${BH}px">
          ${slotsHtml}
        </div>
      `;
    };

    for (let r = 1; r <= Rn; r++) {
      const x = LEFT + (r - 1) * (BW + GAP);
      itemsHtml += `<div class="bracket-round-lbl" style="left:${x}px;top:14px;width:${BW}px">${esc(L.roundName(r, Rn))}</div>`;
      for (const m of ph.matches.filter((q) => q.round === r && !q.third)) {
        const cy = TOP + (m.pos + 0.5) * UNIT * Math.pow(2, r - 1);
        itemsHtml += renderMatchBox(m, x, cy - BH / 2);
        if (r < Rn) {
          const ny = TOP + (Math.floor(m.pos / 2) + 0.5) * UNIT * Math.pow(2, r);
          const mx = x + BW + GAP / 2;
          linesSvg += `<path d="M ${x + BW} ${cy} L ${mx} ${cy} L ${mx} ${ny} L ${x + BW + GAP} ${ny}" fill="none" stroke="#3a3c4a" stroke-width="2"/>`;
        }
      }
    }

    if (th) {
      const x = LEFT + (Rn - 1) * (BW + GAP);
      const fy = TOP + 0.5 * UNIT * Math.pow(2, Rn - 1);
      itemsHtml += `<div class="bracket-round-lbl" style="left:${x}px;top:${fy + BH / 2 + 24}px;width:${BW}px">3er lugar</div>`;
      itemsHtml += renderMatchBox(th, x, fy + BH / 2 + 44);
    }

    const z = state.bracketZoom;
    body.innerHTML = `
      <div class="bracket-controls">
        <span style="font-size:12px;color:var(--muted)">Toca un partido para editar</span>
        <div style="display:flex;gap:6px;align-items:center">
          <button id="z-out" class="btn btn-ghost btn-sm btn-icon">−</button>
          <span style="font-size:12px;font-weight:700;min-width:38px;text-align:center">${Math.round(z * 100)}%</span>
          <button id="z-in" class="btn btn-ghost btn-sm btn-icon">＋</button>
        </div>
      </div>
      <div class="bracket-viewport">
        <div style="width:${Math.ceil(totalW * z)}px;height:${Math.ceil(totalH * z)}px;position:relative">
          <div class="bracket-stage" style="width:${totalW}px;height:${totalH}px;transform:scale(${z})">
            <svg width="${totalW}" height="${totalH}" style="position:absolute;inset:0;pointer-events:none">${linesSvg}</svg>
            ${itemsHtml}
          </div>
        </div>
      </div>
    `;

    body.querySelector("#z-out").onclick = () => {
      state.bracketZoom = Math.max(0.55, +(state.bracketZoom - 0.15).toFixed(2));
      render();
    };
    body.querySelector("#z-in").onclick = () => {
      state.bracketZoom = Math.min(1.3, +(state.bracketZoom + 0.15).toFixed(2));
      render();
    };
    body.querySelectorAll("[data-bm-id]").forEach((el) => {
      el.onclick = () => {
        const m = ph.matches.find((x) => x.id === el.dataset.bmId);
        if (m && m.status !== "bye") openMatchDialog(ph, m);
      };
    });
  }

  // --------------------------------------------------------- diálogos fases
  function openNewPhaseDialog() {
    const t = state.tournament;
    if (t.players.length < 2) {
      showAlert("Faltan participantes", "Añade al menos 2 participantes primero.");
      return;
    }

    const sources = [
      ["Todos los participantes", "all"],
      ["Mejores N de la tabla general", "general"],
      ...t.phases.filter((p) => p.type === "table").map((p) => [`Mejores N de «${p.name}»`, p.id])
    ];
    let ptype = "table";
    const defStart = L.fmtDate(new Date(new Date().setHours(18, 0, 0, 0) + 86400000));
    const [defD, defT] = defStart.split(" ");

    openModal({
      title: "Nueva fase",
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">Nombre</label>
          <input id="np-name" class="input" type="text" value="Fase ${t.phases.length + 1}" />
        </div>
        <div class="field-group">
          <label class="field-label">Formato</label>
          <div class="segmented" id="np-type">
            <button type="button" class="seg-btn active" data-t="table">Tabla (todos)</button>
            <button type="button" class="seg-btn" data-t="bracket">Llaves (elim.)</button>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">¿Quiénes juegan?</label>
          <div style="display:flex;gap:8px;align-items:center">
            <select id="np-src" class="select" style="flex:1">
              ${sources.map(([lbl, val]) => `<option value="${esc(val)}">${esc(lbl)}</option>`).join("")}
            </select>
            <input id="np-n" class="input hidden" type="number" min="2" value="${Math.min(8, Math.max(2, t.players.length))}" style="width:74px;text-align:center" />
          </div>
        </div>
        <label class="check-row"><input id="np-shuffle" type="checkbox" checked /> <span>Sorteo aleatorio (desmarcar = orden por clasificación)</span></label>
        <label class="check-row" id="np-double-row"><input id="np-double" type="checkbox" /> <span>Ida y vuelta (cada pareja juega dos veces)</span></label>
        <label class="check-row hidden" id="np-third-row"><input id="np-third" type="checkbox" /> <span>Incluir partido por el 3er lugar</span></label>

        <div class="field-group">
          <label class="check-row" style="margin-top:0"><input id="np-auto" type="checkbox" checked /> <span>Generar fechas automáticamente</span></label>
          <div id="np-dates-box" style="margin-top:8px">
            <div class="grid-2">
              <div><label class="field-label">Fecha inicio</label><input id="np-date" class="input" type="date" value="${defD}" /></div>
              <div><label class="field-label">Hora inicio</label><input id="np-time" class="input" type="time" value="${defT}" /></div>
            </div>
            <div class="grid-3" style="margin-top:8px">
              <div><label class="field-label">Días/jornada</label><input id="np-days" class="input" type="number" value="7" /></div>
              <div><label class="field-label">Min/partido</label><input id="np-mins" class="input" type="number" value="20" /></div>
              <div><label class="field-label">Mesas</label><input id="np-tables" class="input" type="number" value="1" min="1" /></div>
            </div>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-ghost" data-cancel>Cancelar</button>
        <button class="btn btn-primary" data-create>Crear fase</button>
      `,
      onMount(el, closeFn) {
        const dblRow = el.querySelector("#np-double-row");
        const thirdRow = el.querySelector("#np-third-row");
        const srcSel = el.querySelector("#np-src");
        const nInp = el.querySelector("#np-n");
        const autoChk = el.querySelector("#np-auto");
        const datesBox = el.querySelector("#np-dates-box");

        el.querySelectorAll("#np-type .seg-btn").forEach((b) => {
          b.onclick = () => {
            ptype = b.dataset.t;
            el.querySelectorAll("#np-type .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
            dblRow.classList.toggle("hidden", ptype !== "table");
            thirdRow.classList.toggle("hidden", ptype !== "bracket");
          };
        });

        srcSel.onchange = () => nInp.classList.toggle("hidden", srcSel.value === "all");
        autoChk.onchange = () => datesBox.classList.toggle("hidden", !autoChk.checked);
        el.querySelector("[data-cancel]").onclick = closeFn;
        el.querySelector("[data-create]").onclick = () => {
          try {
            const src = srcSel.value;
            let ids;
            if (src === "all") {
              ids = t.players.map((p) => p.id);
            } else {
              const n = parseInt(nInp.value, 10);
              if (Number.isNaN(n) || n < 2) throw new Error("N debe ser al menos 2.");
              ids = t.topIds(src, n);
            }
            const ph = t.createPhase(el.querySelector("#np-name").value, ptype, ids, {
              double: el.querySelector("#np-double").checked,
              thirdPlace: el.querySelector("#np-third").checked,
              shuffle: el.querySelector("#np-shuffle").checked
            });
            if (autoChk.checked) {
              const ds = el.querySelector("#np-date").value;
              const ts = el.querySelector("#np-time").value || "18:00";
              const start = L.parseDate(`${ds} ${ts}`);
              if (start) {
                t.schedulePhase(
                  ph,
                  start,
                  parseInt(el.querySelector("#np-days").value || "7", 10),
                  parseInt(el.querySelector("#np-mins").value || "20", 10),
                  parseInt(el.querySelector("#np-tables").value || "1", 10)
                );
              }
            }
            state.phaseId = ph.id;
            state.round = firstPendingRound(ph);
            closeFn();
            changed();
          } catch (err) {
            showAlert("No se pudo crear la fase", err.message);
          }
        };
      }
    });
  }

  function openPhaseSettingsDialog(ph) {
    const t = state.tournament;
    const outside = t.players.filter((p) => !ph.players.includes(p.id));
    openModal({
      title: "Ajustes de la fase",
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">Nombre de la fase</label>
          <input id="ps-name" class="input" type="text" value="${esc(ph.name)}" />
        </div>
        <div class="field-group">
          <label class="field-label">Meter a un participante existente en esta fase</label>
          <div style="display:flex;gap:8px">
            <select id="ps-join" class="select" style="flex:1" ${outside.length ? "" : "disabled"}>
              ${outside.length
                ? outside.map((p) => `<option value="${esc(p.id)}">${esc(p.nick)} (${esc(p.name)})</option>`).join("")
                : `<option value="">(todos ya están)</option>`}
            </select>
            <button type="button" id="ps-join-btn" class="btn btn-ghost" ${outside.length ? "" : "disabled"}>Meter</button>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-ghost" data-cancel>Cerrar</button>
        <button class="btn btn-primary" data-save>Guardar nombre</button>
      `,
      onMount(el, closeFn) {
        el.querySelector("[data-cancel]").onclick = closeFn;
        el.querySelector("[data-save]").onclick = () => {
          t.renamePhase(ph, el.querySelector("#ps-name").value);
          closeFn();
          changed();
        };
        el.querySelector("#ps-join-btn").onclick = async () => {
          const pid = el.querySelector("#ps-join").value;
          if (!pid) return;
          try {
            const msg = t.addPlayerToPhase(ph, pid);
            closeFn();
            changed();
            await showAlert("Listo", msg);
          } catch (e) {
            showAlert("No se pudo", e.message);
          }
        };
      }
    });
  }

  function openDatesDialog(ph) {
    const t = state.tournament;
    const first = (ph.matches.find((m) => m.date) || {}).date ||
      L.fmtDate(new Date(new Date().setHours(18, 0, 0, 0) + 86400000));
    const [d0, t0] = first.split(" ");

    openModal({
      title: `Fechas · ${ph.name}`,
      bodyHtml: `
        <p style="margin:10px 0 0;font-size:12px;color:var(--muted)">Para cambiar un solo partido, tócalo directamente.</p>
        <div class="field-group">
          <label class="field-label">Generar fechas automáticamente</label>
          <div class="grid-2">
            <div><label class="field-label">Fecha inicio</label><input id="dt-d" class="input" type="date" value="${esc(d0)}" /></div>
            <div><label class="field-label">Hora inicio</label><input id="dt-t" class="input" type="time" value="${esc(t0 || "18:00")}" /></div>
          </div>
          <div class="grid-3" style="margin-top:8px">
            <div><label class="field-label">Días/jornada</label><input id="dt-days" class="input" type="number" value="7" /></div>
            <div><label class="field-label">Min/partido</label><input id="dt-mins" class="input" type="number" value="20" /></div>
            <div><label class="field-label">Mesas</label><input id="dt-tables" class="input" type="number" value="1" min="1" /></div>
          </div>
          <label class="check-row"><input id="dt-only" type="checkbox" checked /> <span>Solo partidos pendientes</span></label>
          <button type="button" id="dt-apply" class="btn btn-primary" style="margin-top:10px;width:100%">Aplicar fechas</button>
        </div>

        <div class="field-group" style="padding-top:10px;border-top:1px solid var(--line)">
          <label class="field-label">Desplazar todas las fechas pendientes (días)</label>
          <div style="display:flex;gap:8px;align-items:center">
            <input id="dt-shift" class="input" type="number" value="1" style="width:90px;text-align:center" />
            <span style="font-size:12px;color:var(--muted);flex:1">Negativo para adelantar</span>
            <button type="button" id="dt-shift-btn" class="btn btn-ghost">Desplazar</button>
          </div>
        </div>
      `,
      footerHtml: `<button class="btn btn-ghost" data-close-btn>Cerrar</button>`,
      onMount(el, closeFn) {
        el.querySelector("[data-close-btn]").onclick = closeFn;
        el.querySelector("#dt-apply").onclick = () => {
          const ds = el.querySelector("#dt-d").value;
          const ts = el.querySelector("#dt-t").value || "18:00";
          const start = L.parseDate(`${ds} ${ts}`);
          if (!start) {
            showAlert("Revisa los datos", "Elige una fecha y hora de inicio válidas.");
            return;
          }
          t.schedulePhase(
            ph,
            start,
            parseInt(el.querySelector("#dt-days").value || "7", 10),
            parseInt(el.querySelector("#dt-mins").value || "20", 10),
            parseInt(el.querySelector("#dt-tables").value || "1", 10),
            el.querySelector("#dt-only").checked
          );
          closeFn();
          changed();
        };
        el.querySelector("#dt-shift-btn").onclick = async () => {
          const days = parseInt(el.querySelector("#dt-shift").value, 10);
          if (Number.isNaN(days)) {
            showAlert("Revisa los datos", "Escribe un número entero de días.");
            return;
          }
          const n = t.shiftDates(ph, days);
          closeFn();
          changed();
          await showAlert("Listo", `Se movieron ${n} partidos.`);
        };
      }
    });
  }

  function openAddMatchDialog(ph, rnd) {
    const t = state.tournament;
    const opts = ph.players.map((pid) => `<option value="${esc(pid)}">${esc(t.nick(pid))}</option>`).join("");
    openModal({
      title: `Nuevo partido · Jornada ${rnd}`,
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">Jugador 1</label>
          <select id="am-p1" class="select">${opts}</select>
        </div>
        <div class="field-group">
          <label class="field-label">Jugador 2</label>
          <select id="am-p2" class="select">${opts}</select>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-ghost" data-cancel>Cancelar</button>
        <button class="btn btn-primary" data-save>Añadir</button>
      `,
      onMount(el, closeFn) {
        const s2 = el.querySelector("#am-p2");
        if (ph.players.length > 1) s2.selectedIndex = 1;
        el.querySelector("[data-cancel]").onclick = closeFn;
        el.querySelector("[data-save]").onclick = () => {
          try {
            t.addMatch(ph, rnd, el.querySelector("#am-p1").value, s2.value);
            closeFn();
            changed();
          } catch (e) {
            showAlert("Revisa los datos", e.message);
          }
        };
      }
    });
  }

  function openMatchDialog(ph, m) {
    const t = state.tournament;
    const bracket = ph.type === "bracket";
    const title = bracket
      ? (m.third ? "Partido por el 3er lugar" : L.roundName(m.round, t.bracketRounds(ph)))
      : `Jornada ${m.round}`;
    const editable = (!bracket) || (m.round === 1 && m.status !== "bye");

    const playerOpts = (selectedId) => {
      const list = ph.players.map((pid) => {
        const p = t.player(pid);
        if (!p) return "";
        const lab = p.nick === p.name ? p.nick : `${p.nick} (${p.name})`;
        return `<option value="${esc(pid)}" ${pid === selectedId ? "selected" : ""}>${esc(lab)}</option>`;
      }).join("");
      if (!selectedId || !ph.players.includes(selectedId)) {
        return `<option value="${esc(selectedId || "")}" selected>${esc(t.nick(selectedId))}</option>` + list;
      }
      return list;
    };

    let status = m.status === "played" ? "played" : m.status === "noshow" ? "noshow" : "pending";
    let absent = m.absent || "p1";
    const [dPart, tPart] = (m.date || "").split(" ");

    openModal({
      title: `${title} · ${ph.name}`,
      bodyHtml: `
        <div class="field-group">
          <label class="field-label">${editable ? "Jugador 1 (cambia e intercambia lugar en la jornada)" : "Jugador 1"}</label>
          <select id="md-p1" class="select" ${editable ? "" : "disabled"}>${playerOpts(m.p1)}</select>
        </div>
        <div class="field-group">
          <label class="field-label">Jugador 2</label>
          <select id="md-p2" class="select" ${editable ? "" : "disabled"}>${playerOpts(m.p2)}</select>
        </div>

        <div class="field-group">
          <label class="field-label">Resultado</label>
          <div class="segmented" id="md-status">
            <button type="button" class="seg-btn ${status === "pending" ? "active" : ""}" data-st="pending">Pendiente</button>
            <button type="button" class="seg-btn ${status === "played" ? "active" : ""}" data-st="played">Jugado</button>
            <button type="button" class="seg-btn ${status === "noshow" ? "active" : ""}" data-st="noshow">No presentó</button>
          </div>
        </div>

        <div id="md-score-box" class="score-box ${status === "played" ? "" : "hidden"}">
          <div style="font-size:12px;color:var(--muted);text-align:center">Puntos del partido (cuentan para desempate PF)</div>
          <div class="score-inputs">
            <input id="md-s1" class="input score-input" type="number" min="0" inputmode="numeric" value="${m.s1 !== null && m.s1 !== undefined ? m.s1 : ""}" />
            <span style="font-size:20px;font-weight:800">—</span>
            <input id="md-s2" class="input score-input" type="number" min="0" inputmode="numeric" value="${m.s2 !== null && m.s2 !== undefined ? m.s2 : ""}" />
          </div>
        </div>

        <div id="md-abs-box" class="score-box ${status === "noshow" ? "" : "hidden"}">
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">¿Quién no se presentó? (el presente gana 3 pts)</div>
          <div class="segmented" id="md-absent">
            <button type="button" class="seg-btn danger-seg ${absent === "p1" ? "active" : ""}" data-ab="p1">Jugador 1</button>
            <button type="button" class="seg-btn danger-seg ${absent === "p2" ? "active" : ""}" data-ab="p2">Jugador 2</button>
            ${bracket ? "" : `<button type="button" class="seg-btn danger-seg ${absent === "both" ? "active" : ""}" data-ab="both">Ambos</button>`}
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Fecha y hora (opcional)</label>
          <div class="grid-2">
            <input id="md-date" class="input" type="date" value="${esc(dPart || "")}" />
            <input id="md-time" class="input" type="time" value="${esc(tPart || "")}" />
          </div>
          <div style="display:flex;gap:6px;margin-top:6px">
            <button type="button" id="md-d-minus" class="btn btn-ghost btn-sm">−1d</button>
            <button type="button" id="md-d-plus" class="btn btn-ghost btn-sm">+1d</button>
            <button type="button" id="md-d-clear" class="btn btn-ghost btn-sm">Limpiar fecha</button>
          </div>
        </div>
      `,
      footerHtml: `
        ${!bracket && m.status === "pending" ? `<button class="btn btn-danger btn-sm left-slot" data-del>Eliminar</button>` : ""}
        <button class="btn btn-ghost" data-cancel>Cancelar</button>
        <button class="btn btn-primary" data-save>Guardar</button>
      `,
      onMount(el, closeFn) {
        const scoreBox = el.querySelector("#md-score-box");
        const absBox = el.querySelector("#md-abs-box");
        const dInp = el.querySelector("#md-date");
        const tInp = el.querySelector("#md-time");

        el.querySelectorAll("#md-status .seg-btn").forEach((b) => {
          b.onclick = () => {
            status = b.dataset.st;
            el.querySelectorAll("#md-status .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
            scoreBox.classList.toggle("hidden", status !== "played");
            absBox.classList.toggle("hidden", status !== "noshow");
          };
        });

        el.querySelectorAll("#md-absent .seg-btn").forEach((b) => {
          b.onclick = () => {
            absent = b.dataset.ab;
            el.querySelectorAll("#md-absent .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
          };
        });

        const shiftDay = (delta) => {
          let cur = dInp.value ? L.parseDate(`${dInp.value} ${tInp.value || "18:00"}`) : null;
          if (!cur) {
            cur = new Date();
            cur.setMinutes(0, 0, 0);
          }
          cur.setDate(cur.getDate() + delta);
          const [nd, nt] = L.fmtDate(cur).split(" ");
          dInp.value = nd;
          tInp.value = nt;
        };
        el.querySelector("#md-d-minus").onclick = () => shiftDay(-1);
        el.querySelector("#md-d-plus").onclick = () => shiftDay(1);
        el.querySelector("#md-d-clear").onclick = () => { dInp.value = ""; tInp.value = ""; };

        const delBtn = el.querySelector("[data-del]");
        if (delBtn) {
          delBtn.onclick = async () => {
            if (await showConfirm("Eliminar partido", "¿Eliminar este partido de la fase?", "Eliminar", true)) {
              t.deleteMatch(ph, m);
              closeFn();
              changed();
            }
          };
        }

        el.querySelector("[data-cancel]").onclick = closeFn;
        el.querySelector("[data-save]").onclick = async () => {
          try {
            let dateStr = "";
            if (dInp.value) {
              const v = L.parseDate(`${dInp.value} ${tInp.value || "00:00"}`);
              if (!v) throw new Error("Fecha u hora no válidas.");
              dateStr = L.fmtDate(v);
            }
            if (m.status !== "pending" && t.affectsResults(ph, m)) {
              const ok = await showConfirm(
                "Cambiar resultado",
                "Este partido ya avanzó a la siguiente ronda. Si cambias el ganador se borrarán los resultados que dependan de él.\n\n¿Continuar?"
              );
              if (!ok) return;
            }
            if (editable) {
              const p1 = el.querySelector("#md-p1").value;
              const p2 = el.querySelector("#md-p2").value;
              if (p1 && p2 && (p1 !== m.p1 || p2 !== m.p2)) {
                t.editMatchPlayers(ph, m, p1, p2);
              }
            }
            t.setResult(
              ph,
              m,
              status,
              el.querySelector("#md-s1").value.trim(),
              el.querySelector("#md-s2").value.trim(),
              absent
            );
            t.setDate(m, dateStr);
            closeFn();
            changed();
          } catch (e) {
            await showAlert("Revisa el partido", e.message);
            changed();
          }
        };
      }
    });
  }

  // ------------------------------------------------------------- tab tabla
  function renderStandingsTab(stage) {
    const t = state.tournament;
    const tables = t.phases.filter((p) => p.type === "table");
    const names = ["General", ...tables.map((p) => p.name)];
    if (!names.includes(state.standingsChoice)) state.standingsChoice = "General";

    const rows = state.standingsChoice === "General"
      ? t.standings(null, state.includeBrackets)
      : t.standings(tables.find((p) => p.name === state.standingsChoice));

    const played = rows.some((r) => r.pj > 0);
    const bodyRows = rows.length
      ? rows.map((r) => {
          const lead = played && r.pos === 1 && r.pj > 0;
          const badgeCls = played && r.pj > 0 && r.pos <= 3 ? `pos-${r.pos}` : "";
          const difStr = r.dif >= 0 ? `+${r.dif}` : `${r.dif}`;
          return `
            <tr class="${lead ? "lead-row" : ""}">
              <td class="col-player">
                <div class="st-player-cell">
                  <span class="pos-badge ${badgeCls}">${r.pos}</span>
                  ${L.shieldSvg(t.player(r.pid)?.shield, t.player(r.pid)?.color, 26)}
                  <span class="st-nick">${esc(t.nick(r.pid))}</span>
                </div>
              </td>
              <td>${r.pj}</td>
              <td>${r.g}</td>
              <td>${r.p}</td>
              <td>${r.np}</td>
              <td>${r.pf}</td>
              <td>${r.pc}</td>
              <td>${difStr}</td>
              <td class="st-pts">${r.pts}</td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="9" style="padding:28px;color:var(--muted)">Aún no hay participantes.</td></tr>`;

    stage.innerHTML = `
      <div class="tab-head">
        <div class="tab-title">Tabla de posiciones</div>
        <button id="btn-st-img" class="btn btn-ghost btn-sm">🖼 Imagen</button>
      </div>
      <div class="standings-controls">
        <select id="st-select" class="select">
          ${names.map((n) => `<option value="${esc(n)}" ${n === state.standingsChoice ? "selected" : ""}>${esc(n)}</option>`).join("")}
        </select>
        ${state.standingsChoice === "General"
          ? `<label class="check-row" style="margin-top:2px"><input id="st-incl" type="checkbox" ${state.includeBrackets ? "checked" : ""} /> <span>Incluir llaves en la tabla general</span></label>`
          : ""}
      </div>
      <div class="standings-legend">
        Victoria 3 pts · Derrota 1 pt · W.O. 0 pts · Desempate: PF, DIF
      </div>
      <div class="table-wrap">
        <table class="standings-table">
          <thead>
            <tr>
              <th class="col-player">PARTICIPANTE</th>
              <th>PJ</th><th>G</th><th>P</th><th>NP</th><th>PF</th><th>PC</th><th>DIF</th><th>PTS</th>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    `;

    stage.querySelector("#st-select").onchange = (e) => {
      state.standingsChoice = e.target.value;
      render();
    };
    const incl = stage.querySelector("#st-incl");
    if (incl) {
      incl.onchange = (e) => {
        state.includeBrackets = e.target.checked;
        render();
      };
    }
    stage.querySelector("#btn-st-img").onclick = () => {
      openExportImageDialog(
        state.standingsChoice === "General" ? "Tabla general" : state.standingsChoice,
        "Tabla"
      );
    };
  }

  // ------------------------------------------------------- exportar imagen
  function openExportImageDialog(phaseName = "Tabla general", content = "Tabla + partidos", rnd = null) {
    const t = state.tournament;
    const GENERAL = "Tabla general";
    const phaseMap = new Map(t.phases.map((p) => [p.name, p]));
    let selectedPhase = (phaseMap.has(phaseName) || phaseName === GENERAL)
      ? phaseName
      : (t.phases.length ? t.phases[0].name : GENERAL);
    let selectedContent = content;

    openModal({
      title: "Exportar como imagen PNG",
      bodyHtml: `
        <p style="margin:10px 0 0;font-size:12px;color:var(--muted)">Genera un PNG compacto listo para compartir por WhatsApp o redes.</p>
        <div class="field-group">
          <label class="field-label">Fase</label>
          <select id="ex-phase" class="select">
            <option value="${GENERAL}">${GENERAL}</option>
            ${t.phases.map((p) => `<option value="${esc(p.name)}" ${p.name === selectedPhase ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field-group">
          <label class="field-label">Contenido</label>
          <div class="segmented" id="ex-content">
            <button type="button" class="seg-btn ${selectedContent === "Tabla" ? "active" : ""}" data-c="Tabla">Tabla</button>
            <button type="button" class="seg-btn ${selectedContent === "Partidos" ? "active" : ""}" data-c="Partidos">Partidos</button>
            <button type="button" class="seg-btn ${selectedContent === "Tabla + partidos" ? "active" : ""}" data-c="Tabla + partidos">Ambos</button>
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">Partidos incluidos</label>
          <select id="ex-rounds" class="select"></select>
        </div>
        <label class="check-row"><input id="ex-pending" type="checkbox" /> <span>Solo partidos pendientes</span></label>
        <img id="ex-preview" class="preview-img hidden" alt="Vista previa" />
      `,
      footerHtml: `
        <button class="btn btn-ghost left-slot" id="ex-prev-btn">Vista previa</button>
        ${hasBridge() ? `<button class="btn btn-ghost" id="ex-share-btn">Compartir</button>` : ""}
        <button class="btn btn-primary" id="ex-save-btn">🖼 Guardar</button>
      `,
      onMount(el, closeFn) {
        const phSel = el.querySelector("#ex-phase");
        const rndSel = el.querySelector("#ex-rounds");
        const pendChk = el.querySelector("#ex-pending");
        const prevImg = el.querySelector("#ex-preview");

        const syncRounds = (initRnd = null) => {
          const ph = phaseMap.get(phSel.value);
          if (ph && ph.type === "table") {
            const rs = Array.from(new Set(ph.matches.map((m) => m.round))).sort((a, b) => a - b);
            rndSel.disabled = false;
            rndSel.innerHTML = `<option value="">Todas las jornadas</option>` +
              rs.map((r) => `<option value="${r}" ${initRnd === r ? "selected" : ""}>Jornada ${r}</option>`).join("");
          } else {
            rndSel.disabled = true;
            rndSel.innerHTML = `<option value="">Todas las jornadas</option>`;
          }
        };

        phSel.onchange = () => syncRounds();
        el.querySelectorAll("#ex-content .seg-btn").forEach((b) => {
          b.onclick = () => {
            selectedContent = b.dataset.c;
            el.querySelectorAll("#ex-content .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
          };
        });
        syncRounds(rnd);

        const generate = async () => {
          const ph = phaseMap.get(phSel.value) || null;
          const cmap = { "Tabla": "table", "Partidos": "matches", "Tabla + partidos": "both" };
          const c = cmap[selectedContent];
          if (!ph && c !== "table") {
            throw new Error("Para exportar partidos elige una fase en lugar de «Tabla general».");
          }
          const rVal = rndSel.value ? parseInt(rndSel.value, 10) : null;
          const res = await R.buildImageDataUrl(t, ph, c, rVal, pendChk.checked);
          const fname = `${t.name} - ${ph ? ph.name : "tabla general"}.png`;
          return { ...res, fname };
        };

        el.querySelector("#ex-prev-btn").onclick = async () => {
          try {
            const { dataUrl } = await generate();
            prevImg.src = dataUrl;
            prevImg.classList.remove("hidden");
          } catch (e) {
            showAlert("Nada que exportar", e.message);
          }
        };

        const shareBtn = el.querySelector("#ex-share-btn");
        if (shareBtn) {
          shareBtn.onclick = async () => {
            try {
              const { dataUrl, fname } = await generate();
              shareFile(fname, dataUrl.split(",")[1], "image/png", true);
              closeFn();
            } catch (e) {
              showAlert("Nada que exportar", e.message);
            }
          };
        }

        el.querySelector("#ex-save-btn").onclick = async () => {
          try {
            const { dataUrl, fname } = await generate();
            saveImagePng(fname, dataUrl);
            closeFn();
          } catch (e) {
            showAlert("Nada que exportar", e.message);
          }
        };
      }
    });
  }

  // Arrancar
  render();
  window.onAndroidPendingImport();
})();
