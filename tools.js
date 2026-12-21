// Outils Pro Platine : Palette Ctrl+K universelle, Chronomètre défis (avec bip Web Audio),
// Todo de session, Backup global JSON & Résumé partageable (sans aucun ID privé).

window.TrackerTools = (() => {
  const TODO_KEY = 'gta6-tracker-todo-v1';
  const TROPHY_KEY = 'gta6-tracker-trophies-v1';
  const MAP_CHECK_KEY = 'gta6-tracker-map-checked-v1';

  const PRESETS = [
    { label: '🚁 Survol 41 héliports (10 min)', sec: 600 },
    { label: '🏃 Waning Sands Run (13 min)', sec: 780 },
    { label: '🏊 Tequesta Swim / Chasse (15 min)', sec: 900 },
    { label: '🔫 Braquages 5 comtés / Saut train (20 min)', sec: 1200 },
    { label: '🚲 Southwind Cycle (22 min)', sec: 1320 },
    { label: '🚗 Carjacking / Golf Rookie (30 min)', sec: 1800 },
  ];

  const T = {
    remaining: 600,
    total: 600,
    label: 'Chrono défis GTA VI',
    running: false,
    interval: null,
    warned60: false,
    todos: [],
    modalOpen: false,
    timerOpen: false,
    paletteResults: [],
  };

  try {
    const saved = JSON.parse(localStorage.getItem(TODO_KEY) || '[]');
    if (Array.isArray(saved)) T.todos = saved;
  } catch (_) {}

  function saveTodos() {
    try { localStorage.setItem(TODO_KEY, JSON.stringify(T.todos)); } catch (_) {}
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function beep(freq = 880, dur = 0.22) {
    try {
      if (window.LeonidaSettings && !window.LeonidaSettings.get('timerSound')) return;
      const vol = window.LeonidaSettings ? (Number(window.LeonidaSettings.get('timerVolume') || 70) / 100) * 0.2 : 0.14;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(Math.max(0.01, vol), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (_) {}
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function toast(msg) {
    let el = document.getElementById('sg-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sg-toast';
      el.className = 'sg-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  // ---- Chronomètre défis ----
  function tickTimer() {
    if (!T.running) return;
    T.remaining = Math.max(0, T.remaining - 1);
    if (T.remaining === 60 && !T.warned60) {
      T.warned60 = true;
      beep(660, 0.25);
      toast('⏱️ Plus qu’une minute au chrono !');
    }
    if (T.remaining <= 0) {
      T.running = false;
      clearInterval(T.interval);
      beep(880, 0.35);
      setTimeout(() => beep(1100, 0.4), 260);
      toast('⏰ Temps écoulé pour : ' + T.label);
    }
    renderTimerWidget();
  }

  function startPreset(sec, label) {
    T.total = sec;
    T.remaining = sec;
    T.label = label;
    T.warned60 = false;
    T.running = true;
    clearInterval(T.interval);
    T.interval = setInterval(tickTimer, 1000);
    T.timerOpen = true;
    renderTimerWidget();
  }

  function renderTimerWidget() {
    const topBtn = document.getElementById('timer-top-btn');
    if (topBtn) {
      topBtn.textContent = T.running ? `⏱️ ${fmtTime(T.remaining)}` : '⏱️ Chrono';
    }
    let panel = document.getElementById('timer-float');
    if (!T.timerOpen) {
      if (panel) panel.remove();
      return;
    }
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'timer-float';
      panel.className = 'timer-float card';
      document.body.appendChild(panel);
    }
    const pct = T.total > 0 ? Math.max(0, Math.min(100, (T.remaining / T.total) * 100)) : 0;
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <span style="font-weight:800;font-size:13px;">⏱️ Chrono Défis GTA VI</span>
        <button class="btn" id="tm-close" style="padding:3px 8px;font-size:11px;">✕</button>
      </div>
      <div style="font-size:11px;color:var(--muted);margin-top:3px;">${esc(T.label)}</div>
      <div style="font-size:34px;font-weight:900;text-align:center;margin:8px 0;letter-spacing:1px;color:${T.remaining <= 60 ? '#fda4af' : 'var(--cyan)'};">${fmtTime(T.remaining)}</div>
      <div class="bar" style="margin-bottom:10px;"><div class="bar-fill" style="width:${pct}%"></div></div>
      <div style="display:flex;gap:6px;margin-bottom:10px;">
        <button class="btn btn-primary" id="tm-toggle" style="flex:1;">${T.running ? '⏸️ Pause' : '▶️ Démarrer'}</button>
        <button class="btn" id="tm-reset">↺ Reset</button>
      </div>
      <div style="font-size:11px;color:var(--muted);margin-bottom:5px;font-weight:700;">Préréglages officiels :</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        ${PRESETS.map((p, i) => `<button class="map-hit-btn" data-tm-preset="${i}" style="justify-content:space-between;"><span>${esc(p.label)}</span></button>`).join('')}
      </div>
    `;
    document.getElementById('tm-close').onclick = () => { T.timerOpen = false; renderTimerWidget(); };
    document.getElementById('tm-toggle').onclick = () => {
      T.running = !T.running;
      clearInterval(T.interval);
      if (T.running) T.interval = setInterval(tickTimer, 1000);
      renderTimerWidget();
    };
    document.getElementById('tm-reset').onclick = () => {
      T.running = false;
      clearInterval(T.interval);
      T.remaining = T.total;
      T.warned60 = false;
      renderTimerWidget();
    };
    panel.querySelectorAll('[data-tm-preset]').forEach(btn => {
      const p = PRESETS[Number(btn.dataset.tmPreset)];
      btn.onclick = () => startPreset(p.sec, p.label);
    });
  }

  function toggleTimer() {
    T.timerOpen = !T.timerOpen;
    renderTimerWidget();
  }

  // ---- Todo du jour ----
  function renderTodoBlock() {
    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <span style="font-weight:800;font-size:14px;">📝 Ma Todo de session (${T.todos.filter(x => !x.done).length} restantes)</span>
          <div style="display:flex;gap:6px;">
            <button class="btn" id="tool-backup-all" style="padding:5px 10px;font-size:11px;">💾 Backup complet</button>
            <button class="btn" id="tool-restore-all" style="padding:5px 10px;font-size:11px;">📂 Restaurer</button>
            <input type="file" id="tool-restore-file" accept=".json" style="display:none;" />
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:10px;">
          <input type="text" id="todo-new-input" placeholder="Ajouter un objectif perso (ex. Finir les 3 derniers stands de tir…)" style="flex:1;padding:8px 10px;border-radius:9px;border:1px solid var(--border-strong);background:var(--card-2);color:var(--text);font-size:13px;" />
          <button class="btn btn-primary" id="todo-add-btn">＋ Ajouter</button>
        </div>
        ${T.todos.length ? `
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${T.todos.map((item, idx) => `
              <div class="item-pill ${item.done ? 'done' : ''}" style="align-items:center;">
                <label style="display:flex;align-items:center;gap:8px;flex:1;cursor:pointer;">
                  <input type="checkbox" data-todo-toggle="${idx}" ${item.done ? 'checked' : ''} />
                  <span style="${item.done ? 'text-decoration:line-through;color:var(--muted);' : ''}">${esc(item.text)}</span>
                </label>
                <button class="btn" data-todo-del="${idx}" style="padding:3px 8px;font-size:11px;">🗑️</button>
              </div>
            `).join('')}
          </div>
        ` : '<div style="font-size:12px;color:var(--muted);">Aucun objectif perso épinglé pour le moment.</div>'}
      </div>
    `;
  }

  function bindTodoBlock(rerender) {
    const addBtn = document.getElementById('todo-add-btn');
    const inp = document.getElementById('todo-new-input');
    const doAdd = () => {
      const txt = (inp?.value || '').trim();
      if (!txt) return;
      T.todos.unshift({ text: txt, done: false });
      saveTodos();
      rerender();
    };
    if (addBtn) addBtn.onclick = doAdd;
    if (inp) inp.onkeydown = (e) => { if (e.key === 'Enter') doAdd(); };
    document.querySelectorAll('[data-todo-toggle]').forEach(cb => {
      cb.onchange = () => {
        const i = Number(cb.dataset.todoToggle);
        if (T.todos[i]) { T.todos[i].done = cb.checked; saveTodos(); rerender(); }
      };
    });
    document.querySelectorAll('[data-todo-del]').forEach(btn => {
      btn.onclick = () => {
        T.todos.splice(Number(btn.dataset.todoDel), 1);
        saveTodos();
        rerender();
      };
    });
    const expBtn = document.getElementById('tool-backup-all');
    if (expBtn) {
      expBtn.onclick = () => {
        const payload = {
          version: 1,
          exportedAt: new Date().toISOString(),
          mapChecked: JSON.parse(localStorage.getItem(MAP_CHECK_KEY) || '[]'),
          trophiesChecked: JSON.parse(localStorage.getItem(TROPHY_KEY) || '[]'),
          todos: T.todos,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'gta6-tracker-backup-complet.json';
        a.click();
        toast('💾 Backup complet téléchargé !');
      };
    }
    const impBtn = document.getElementById('tool-restore-all');
    const impFile = document.getElementById('tool-restore-file');
    if (impBtn && impFile) {
      impBtn.onclick = () => impFile.click();
      impFile.onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const data = JSON.parse(await f.text());
          if (Array.isArray(data.mapChecked)) localStorage.setItem(MAP_CHECK_KEY, JSON.stringify(data.mapChecked));
          if (Array.isArray(data.trophiesChecked)) localStorage.setItem(TROPHY_KEY, JSON.stringify(data.trophiesChecked));
          if (Array.isArray(data.todos)) { T.todos = data.todos; saveTodos(); }
          toast('✅ Backup restauré ! Rechargement…');
          setTimeout(() => location.reload(), 600);
        } catch (_) {
          toast('❌ Fichier de backup invalide.');
        }
      };
    }
  }

  // ---- Résumé partageable (zéro ID privé) ----
  function copySummary(report, manualTrophiesSet) {
    if (!report) return;
    const m = report.meta || {};
    const pct = Number(m.overallStored || 0).toFixed(2).replace('.', ',');
    const trs = report.trophies?.trophies || [];
    const trDone = trs.filter(t => t.state === 'done' || manualTrophiesSet.has(t.id)).length;
    const ch = report.challenges || {};
    const st = report.stunts || {};
    const gg = report.gangs?.checklist || {};
    const txt = [
      `🌴 GTA VI — Suivi 100 % & Platine`,
      `• Complétion : ${pct} % (${m.completeLines}/${m.totalLines} catégories)`,
      `• Trophées Platine : ${trDone} / ${trs.length}`,
      `• Défis : ${ch.done ?? 0} / ${ch.of ?? 80} (70 requis)`,
      `• Opérations de gangs : ${gg.value ?? 0} / ${gg.of ?? 39}`,
      `• Cascades uniques : ${st.uniqueTotal ?? 0} / 300`,
    ].join('\n');
    navigator.clipboard?.writeText(txt).then(
      () => toast('📋 Résumé copié dans le presse-papiers !'),
      () => toast('Résumé prêt (copie bloquée par le navigateur).')
    );
  }

  // ---- Palette de recherche universelle (Ctrl+K) ----
  function buildGlobalHits(q, report) {
    if (!q || !report) return [];
    const low = q.toLowerCase();
    const out = [];

    // 1. Checklist 100%
    for (const l of (report.checklist?.lines || [])) {
      if (`${l.labelFr} ${l.label}`.toLowerCase().includes(low)) {
        out.push({ kind: '🎯 Checklist 100 %', title: l.labelFr, sub: `${Math.round(l.percent || 0)}% • Poids ${l.weight}%`, action: { tab: 'checklist', search: l.labelFr } });
      }
    }
    // 2. Défis
    for (const cat of (report.challenges?.categories || [])) {
      for (const c of (cat.challenges || [])) {
        if (`${c.titleFr || ''} ${c.title || ''} ${c.objectiveFr || ''} ${c.tipFr || ''}`.toLowerCase().includes(low)) {
          out.push({ kind: '🏆 Défi', title: `${cat.labelFr || cat.label} #${c.n} — ${c.titleFr || c.title}`, sub: c.done ? '✅ Fait' : (c.objectiveFr || '❌ À faire'), action: { tab: 'challenges', search: c.titleFr || c.title, filter: 'all' } });
        }
      }
    }
    // 3. Trophées (multilingue : cherche FR/EN/ES/DE/IT/PT/TR)
    for (const t of (report.trophies?.trophies || [])) {
      const allN = Object.values(t.names || {}).join(' ');
      if (`${t.name} ${t.nameFr || ''} ${t.nameEn || ''} ${allN} ${t.reqFr || ''} ${t.reqEn || ''} ${t.tipFr || ''} ${t.tipEn || ''}`.toLowerCase().includes(low)) {
        const disp = window.LeonidaI18n?.trophyName ? window.LeonidaI18n.trophyName(t) : (t.nameFr || t.name);
        const req = window.LeonidaI18n?.trophyReq ? window.LeonidaI18n.trophyReq(t) : (t.reqFr || t.req);
        out.push({ kind: '🏅 Trophée', title: disp, sub: req, action: { tab: 'trophies', search: disp, filter: 'all' } });
      }
    }
    // 4. Missions annexes
    for (const sm of (report.sidemissions?.tasks || [])) {
      if (sm.title && sm.title.toLowerCase().includes(low)) {
        out.push({ kind: '📋 Mission', title: sm.title, sub: `Statut : ${sm.state} • Chap. ${sm.chapter || '?'}`, action: { tab: 'missions', search: sm.title } });
      }
    }
    // 5. Véhicules possédés
    for (const v of (report.garage?.vehicles || [])) {
      if ((v.label || '').toLowerCase().includes(low)) {
        out.push({ kind: '🏎️ Mon Garage', title: v.label, sub: v.plate ? `Plaque ${v.plate}` : (v.owner || 'Commun'), action: { tab: 'profile', search: v.label } });
      }
    }
    // 6. Compendiums (animaux, armes, véhicules)
    for (const g of (report.compendium || [])) {
      for (const e of (g.entries || [])) {
        if ((e.label || '').toLowerCase().includes(low)) {
          out.push({ kind: `🐾 ${g.labelFr}`, title: e.label, sub: e.discovered ? '✅ Découvert' : '❌ Manquant', action: { tab: 'collectibles', compGroup: g.group, search: e.label, filter: 'all' } });
          if (out.length > 35) break;
        }
      }
    }
    // 6b. 62 Codes de triche PS5
    for (const ch of (report.cheats?.items || [])) {
      if (`${ch.name || ''} ${ch.effect || ''} ${ch.condition || ''}`.toLowerCase().includes(low)) {
        out.push({ kind: '🎮 Cheat Code', title: ch.name, sub: `${ch.unlocked ? '✅ Débloqué' : '🔒 ' + (ch.condition || '')}`, action: { tab: 'cheats' } });
      }
    }
    // 6c. 101 Missions de l'histoire
    for (const sm of (report.world?.story?.missions || [])) {
      if (`${sm.title || ''} ${sm.bio || ''}`.toLowerCase().includes(low)) {
        out.push({ kind: '📖 Histoire', title: `#${sm.order} ${sm.title}`, sub: `Chapitre ${sm.chapter} • ${sm.done ? '✅ Terminée' : '🔒 À faire'}`, action: { tab: 'world' } });
      }
    }
    // 6d. 52 Quartiers & régions (Brouillard)
    for (const rg of (report.world?.fog?.namedRegions || [])) {
      if (String(rg.name || '').toLowerCase().includes(low)) {
        out.push({ kind: '🌫️ Quartier', title: rg.name, sub: rg.visited ? '✅ Visité au sol' : (rg.revealed ? '👁️ Survolé uniquement' : '🌫️ Encore dans le brouillard'), action: { tab: 'world' } });
      }
    }
    // 6e. 25 Stations Radio
    for (const rd of (report.world?.radio?.stations || [])) {
      if (String(rd.name || '').toLowerCase().includes(low)) {
        out.push({ kind: '📻 Radio', title: rd.name, sub: rd.locked ? `🔒 ${rd.locked} bloc(s) verrouillé(s)` : '✅ Complète', action: { tab: 'world' } });
      }
    }
    // 7. Lieux officiels de la carte (si déjà chargée)
    const mapIdx = window.LeonidaMap?.getSearchIndex?.() || [];
    let mapHits = 0;
    for (const mp of mapIdx) {
      if (mp.titleLow.includes(low)) {
        out.push({ kind: `🗺️ ${mp.catName}`, title: mp.title, sub: `Voler sur la carte (X ${Math.round(mp.x)}, Y ${Math.round(mp.y)})`, action: { mapPlace: mp } });
        if (++mapHits >= 10) break;
      }
    }
    return out.slice(0, 30);
  }

  function openPalette(getReport, onNavigate) {
    if (T.modalOpen) return;
    T.modalOpen = true;
    // Warm map places in background so Ctrl+K also searches all 4,000+ map locations
    window.LeonidaMap?.ensureLoaded?.().catch(() => {});

    const ov = document.createElement('div');
    ov.id = 'cmd-overlay';
    ov.className = 'cmd-overlay';
    ov.innerHTML = `
      <div class="cmd-modal card">
        <div style="display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--border);padding-bottom:10px;">
          <span style="font-size:18px;">🔎</span>
          <input type="search" id="cmd-input" placeholder="Chercher partout : défi, trophée, mission, animal, véhicule, lieu sur la carte…" style="flex:1;border:none;background:transparent;font-size:15px;padding:4px;" autofocus />
          <button class="btn" id="cmd-close" style="padding:4px 9px;font-size:12px;">Échap</button>
        </div>
        <div id="cmd-list" class="cmd-list">
          <div style="padding:18px;text-align:center;color:var(--muted);font-size:13px;">Tape au moins 2 lettres (ex. <i>Fleeca</i>, <i>alligator</i>, <i>Kolt</i>, <i>sniper</i>, <i>WAiNK</i>…)</div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    const close = () => { T.modalOpen = false; ov.remove(); };
    ov.onclick = (e) => { if (e.target === ov) close(); };
    document.getElementById('cmd-close').onclick = close;

    const inp = document.getElementById('cmd-input');
    const listEl = document.getElementById('cmd-list');
    inp.focus();

    inp.oninput = () => {
      const q = inp.value.trim();
      if (q.length < 2) {
        listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px;">Tape au moins 2 lettres…</div>';
        return;
      }
      const hits = buildGlobalHits(q, getReport());
      T.paletteResults = hits;
      if (!hits.length) {
        listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px;">Aucun résultat trouvé.</div>';
        return;
      }
      listEl.innerHTML = hits.map((h, i) => `
        <button class="cmd-item" data-cmd-idx="${i}">
          <span class="badge b-info" style="min-width:125px;justify-content:center;">${esc(h.kind)}</span>
          <div style="flex:1;text-align:left;min-width:0;">
            <div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(h.title)}</div>
            <div style="font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(h.sub)}</div>
          </div>
          <span style="color:var(--muted);font-size:12px;">↵</span>
        </button>
      `).join('');
      listEl.querySelectorAll('[data-cmd-idx]').forEach(btn => {
        btn.onclick = () => {
          const item = T.paletteResults[Number(btn.dataset.cmdIdx)];
          close();
          if (item) onNavigate(item.action);
        };
      });
    };

    inp.onkeydown = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'Enter' && T.paletteResults.length) {
        const first = T.paletteResults[0];
        close();
        onNavigate(first.action);
      }
    };
  }

  // ---- Export / Import backup complet (avec options) ----
  function exportBackup() {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      mapChecked: JSON.parse(localStorage.getItem(MAP_CHECK_KEY) || '[]'),
      trophiesChecked: JSON.parse(localStorage.getItem(TROPHY_KEY) || '[]'),
      todos: T.todos,
      settings: JSON.parse(localStorage.getItem('leonida-settings-v1') || '{}'),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'leonidatracker-backup-complet.json';
    a.click();
    toast('💾 Backup complet téléchargé !');
  }

  function importBackup() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json,.json';
    inp.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (Array.isArray(data.mapChecked)) localStorage.setItem(MAP_CHECK_KEY, JSON.stringify(data.mapChecked));
        if (Array.isArray(data.trophiesChecked)) localStorage.setItem(TROPHY_KEY, JSON.stringify(data.trophiesChecked));
        if (Array.isArray(data.todos)) { T.todos = data.todos; saveTodos(); }
        if (data.settings && typeof data.settings === 'object') localStorage.setItem('leonida-settings-v1', JSON.stringify(data.settings));
        toast('✅ Backup restauré ! Rechargement…');
        setTimeout(() => location.reload(), 600);
      } catch (_) {
        toast('❌ Fichier de backup invalide.');
      }
    };
    inp.click();
  }

  // ---- Importation d'une sauvegarde déchiffrée (memory.dat / SARC*) ----
  async function uploadSaveFile(file) {
    if (!file) return;
    toast('📥 Vérification et import de ' + file.name + '…');
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      const b64 = btoa(bin);
      const res = await fetch('/api/saves/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, dataBase64: b64 }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast('❌ ' + (data.error || 'Import refusé'));
        return;
      }
      toast(`✅ Sauvegarde importée (${String(data.overall).replace('.', ',')} %) !`);
      if (typeof window.reloadTrackerSaves === 'function') window.reloadTrackerSaves(true);
    } catch (e) {
      toast('❌ Erreur import : ' + e.message);
    }
  }

  function promptImportSave() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.onchange = (e) => {
      const f = e.target.files?.[0];
      if (f) uploadSaveFile(f);
    };
    inp.click();
  }

  // Global drag & drop of decrypted saves anywhere in the window
  window.addEventListener('DOMContentLoaded', () => {
    let dragDepth = 0;
    let dropEl = null;
    const ensureDrop = () => {
      if (dropEl) return dropEl;
      dropEl = document.createElement('div');
      dropEl.className = 'drop-overlay';
      dropEl.innerHTML = `<div class="drop-box"><div style="font-size:38px;">📥</div><div style="font-size:20px;font-weight:800;margin-top:8px;">Dépose ta sauvegarde GTA VI déchiffrée ici</div><div style="font-size:13px;color:var(--muted);margin-top:4px;">Fichier <code>memory.dat</code> ou <code>SARC*</code> (100 % lecture locale)</div></div>`;
      document.body.appendChild(dropEl);
      return dropEl;
    };
    window.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth++;
      ensureDrop().classList.add('show');
    });
    window.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
    });
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0 && dropEl) dropEl.classList.remove('show');
    });
    window.addEventListener('drop', (e) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragDepth = 0;
      if (dropEl) dropEl.classList.remove('show');
      const f = e.dataTransfer.files[0];
      if (f) uploadSaveFile(f);
    });
  });

  // ---- Carte visuelle de progression PNG (Vice City, 0 ID privé) ----
  function renderProgressCanvas(report, manualTrophiesSet) {
    const cv = document.createElement('canvas');
    cv.width = 1200;
    cv.height = 630;
    const ctx = cv.getContext('2d');

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 1200, 630);
    bg.addColorStop(0, '#090b12');
    bg.addColorStop(0.55, '#13172a');
    bg.addColorStop(1, '#1a1026');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);

    // Glows
    const g1 = ctx.createRadialGradient(180, 100, 20, 180, 100, 420);
    g1.addColorStop(0, 'rgba(255, 95, 135, 0.28)');
    g1.addColorStop(1, 'rgba(255, 95, 135, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, 1200, 630);

    const g2 = ctx.createRadialGradient(1040, 520, 20, 1040, 520, 440);
    g2.addColorStop(0, 'rgba(56, 232, 255, 0.24)');
    g2.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, 1200, 630);

    // Top accent bar
    const topBar = ctx.createLinearGradient(0, 0, 1200, 0);
    topBar.addColorStop(0, '#ff5f87');
    topBar.addColorStop(0.5, '#ff9a5a');
    topBar.addColorStop(1, '#38e8ff');
    ctx.fillStyle = topBar;
    ctx.fillRect(0, 0, 1200, 8);

    // Logo badge
    ctx.fillStyle = topBar;
    ctx.beginPath();
    ctx.roundRect(58, 52, 68, 68, 16);
    ctx.fill();
    ctx.fillStyle = '#0b0e18';
    ctx.font = '900 34px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VI', 92, 88);

    // Title
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eef2ff';
    ctx.font = '900 40px Segoe UI, sans-serif';
    ctx.fillText('LEONIDATRACKER', 146, 76);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 20px Segoe UI, sans-serif';
    ctx.fillText('GRAND THEFT AUTO VI  •  SUIVI 100 % & PLATINE (PS5)', 146, 110);

    const m = report.meta || {};
    const pct = Math.max(0, Math.min(100, Number(m.overallStored || 0)));
    const trs = report.trophies?.trophies || [];
    const trDone = trs.filter(t => t.state === 'done' || manualTrophiesSet.has(t.id)).length;
    const ch = report.challenges || {};
    const st = report.stunts || {};
    const gg = report.gangs?.checklist || {};
    const money = Number(m.totalMoney || 0);

    // Big Circular Ring
    const cx = 240, cy = 360, rad = 148;
    ctx.lineWidth = 24;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();

    const ringGrad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    ringGrad.addColorStop(0, '#ff5f87');
    ringGrad.addColorStop(0.55, '#ff9a5a');
    ringGrad.addColorStop(1, '#38e8ff');
    ctx.strokeStyle = ringGrad;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (pct / 100)));
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef2ff';
    ctx.font = '900 58px Segoe UI, sans-serif';
    ctx.fillText(pct.toFixed(2).replace('.', ',') + ' %', cx, cy - 8);
    ctx.fillStyle = '#38e8ff';
    ctx.font = '700 20px Segoe UI, sans-serif';
    ctx.fillText(`${m.completeLines || 0} / ${m.totalLines || 35} CATÉGORIES`, cx, cy + 44);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 17px Segoe UI, sans-serif';
    ctx.fillText(`Chapitre ${m.chapter ?? '?'}`, cx, cy + 74);

    // Stat cards (2x3 grid on right)
    const cards = [
      { k: '🏆 TROPHÉES PLATINE', v: `${trDone} / ${trs.length || 55}`, c: '#fbbf24' },
      { k: '🎯 DÉFIS (70 REQUIS)', v: `${ch.done ?? 0} / ${ch.of ?? 80}`, c: '#ff5f87' },
      { k: '🏴 OPÉRATIONS DE GANGS', v: `${gg.value ?? 0} / ${gg.of ?? 39}`, c: '#38e8ff' },
      { k: '🔥 CASCADES UNIQUES', v: `${st.uniqueTotal ?? 0} / 300`, c: '#ff9a5a' },
      { k: '💰 FORTUNE TOTALE', v: '$' + money.toLocaleString('fr-FR'), c: '#22c55e' },
      { k: '🔒 MODE SAUVEGARDE', v: '100 % Lecture seule', c: '#a78bfa' },
    ];

    cards.forEach((it, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 470 + col * 345;
      const y = 175 + row * 126;
      ctx.fillStyle = 'rgba(18, 22, 37, 0.88)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, 320, 106, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = it.c;
      ctx.fillRect(x, y + 16, 6, 74);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px Segoe UI, sans-serif';
      ctx.fillText(it.k, x + 24, y + 36);
      ctx.fillStyle = '#eef2ff';
      ctx.font = '900 30px Segoe UI, sans-serif';
      ctx.fillText(it.v, x + 24, y + 74);
    });

    // Footer
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = '600 16px Segoe UI, sans-serif';
    ctx.fillText('Généré localement par LeonidaTracker • Aucune donnée privée incluse', 58, 592);
    ctx.textAlign = 'right';
    ctx.fillText(new Date().toLocaleDateString('fr-FR'), 1142, 592);

    return cv;
  }

  function openShareCard() {
    const report = window.LeonidaGetReport?.();
    const manual = window.LeonidaGetManualTrophies?.() || new Set();
    if (!report) {
      toast('Charge d’abord une sauvegarde pour générer ta carte PNG.');
      return;
    }
    const cv = renderProgressCanvas(report, manual);
    const dataUrl = cv.toDataURL('image/png');
    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.innerHTML = `
      <div class="card cmd-modal" style="width:760px;max-height:88vh;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div style="font-size:17px;font-weight:800;">📸 Carte de progression partageable (0 donnée privée)</div>
          <button class="btn" id="png-close">✕ Fermer</button>
        </div>
        <img src="${dataUrl}" alt="Carte LeonidaTracker" style="width:100%;border-radius:12px;border:1px solid var(--border-strong);" />
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;justify-content:flex-end;">
          <button class="btn" id="png-copy-txt">📝 Copier texte Discord</button>
          <button class="btn" id="png-copy-img">📋 Copier l'image</button>
          <button class="btn btn-primary" id="png-dl">⬇️ Télécharger PNG</button>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#png-close').onclick = () => ov.remove();
    ov.querySelector('#png-copy-txt').onclick = () => copySummary(report, manual);
    ov.querySelector('#png-dl').onclick = () => {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `leonidatracker-${Number(report.meta?.overallStored || 0).toFixed(1)}pct.png`;
      a.click();
      toast('📸 Carte PNG téléchargée !');
    };
    ov.querySelector('#png-copy-img').onclick = async () => {
      try {
        const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast('📋 Image copiée ! Colle-la directement sur Discord / WhatsApp.');
      } catch (_) {
        toast('Utilise le bouton Télécharger PNG sur ce navigateur.');
      }
    };
  }

  // ---- Comparateur de 2 sauvegardes ----
  function openComparator() {
    const saves = window.LeonidaGetSaves?.() || [];
    if (saves.length < 2) {
      toast('Il faut au moins 2 sauvegardes déchiffrées pour comparer.');
      return;
    }
    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    const optsHtml = saves.map((s, i) => {
      const tag = (i === 0 || s.isLatest || s.statusTag === 'NEW') ? '🆕 NEW' : '🕰️ ANCIEN';
      const pct = s.overall != null ? ` (${String(s.overall).replace('.', ',')} %)` : '';
      return `<option value="${i}">${tag} — ${esc(s.subtitle || s.slot)}${pct} — ${esc(s.savedAtLocal || s.mtimeIso)}</option>`;
    }).join('');

    ov.innerHTML = `
      <div class="card cmd-modal" style="width:780px;max-height:85vh;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div style="font-size:17px;font-weight:800;">⚖️ Comparateur de 2 sauvegardes</div>
          <button class="btn" id="cmp-close">✕ Fermer</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end;margin-bottom:12px;">
          <div>
            <div style="font-size:11px;color:var(--muted);margin-bottom:4px;">Sauvegarde AVANT (ancienne)</div>
            <select id="cmp-a" style="width:100%;">${optsHtml}</select>
          </div>
          <div>
            <div style="font-size:11px;color:var(--muted);margin-bottom:4px;">Sauvegarde APRÈS (récente)</div>
            <select id="cmp-b" style="width:100%;">${optsHtml}</select>
          </div>
          <button class="btn btn-primary" id="cmp-run">Comparer</button>
        </div>
        <div id="cmp-body" style="overflow-y:auto;max-height:56vh;"></div>
      </div>
    `;
    document.body.appendChild(ov);
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#cmp-close').onclick = () => ov.remove();

    const selA = ov.querySelector('#cmp-a');
    const selB = ov.querySelector('#cmp-b');
    selA.value = '1';
    selB.value = '0';

    const run = async () => {
      const body = ov.querySelector('#cmp-body');
      body.innerHTML = '<div class="loading">Comparaison des deux sauvegardes…</div>';
      try {
        const res = await fetch(`/api/compare?a=${encodeURIComponent(selA.value)}&b=${encodeURIComponent(selB.value)}`);
        const d = await res.json();
        if (!res.ok) { body.innerHTML = `<div class="tip-box">${esc(d.error)}</div>`; return; }
        const dp = (d.deltaOverall >= 0 ? '+' : '') + String(d.deltaOverall).replace('.', ',') + ' %';
        const dm = (d.deltaMoney >= 0 ? '+$' : '-$') + Math.abs(d.deltaMoney).toLocaleString('fr-FR');
        body.innerHTML = `
          <div class="grid-3" style="margin-bottom:12px;">
            <div class="row-card"><div class="row-orig">Progression 100 %</div><div style="font-size:22px;font-weight:900;color:${d.deltaOverall >= 0 ? '#22c55e' : '#f43f5e'};">${dp}</div><div class="row-orig">${d.fromOverall} % → ${d.toOverall} %</div></div>
            <div class="row-card"><div class="row-orig">Variation Argent</div><div style="font-size:22px;font-weight:900;color:var(--cyan);">${dm}</div><div class="row-orig">Nouveaux défis : ${d.newChallenges.length} • Trophées : ${d.newTrophies.length}</div></div>
            <div class="row-card"><div class="row-orig">Lignes modifiées</div><div style="font-size:22px;font-weight:900;color:var(--pink);">${d.changedLines.length}</div><div class="row-orig">Missions annexes validées : ${d.newSideMissions.length}</div></div>
          </div>
          ${d.newChallenges.length ? `<div class="card" style="margin-bottom:10px;"><b>🎯 Nouveaux défis terminés (${d.newChallenges.length}) :</b><div style="margin-top:6px;font-size:13px;">${d.newChallenges.map(x => '✅ ' + esc(x)).join('<br/>')}</div></div>` : ''}
          ${d.newTrophies.length ? `<div class="card" style="margin-bottom:10px;"><b>🏆 Nouveaux trophées détectés (${d.newTrophies.length}) :</b><div style="margin-top:6px;font-size:13px;">${d.newTrophies.map(x => '🏆 ' + esc(x)).join('<br/>')}</div></div>` : ''}
          ${d.newSideMissions.length ? `<div class="card" style="margin-bottom:10px;"><b>🧩 Nouvelles missions annexes (${d.newSideMissions.length}) :</b><div style="margin-top:6px;font-size:13px;">${d.newSideMissions.map(x => '✅ ' + esc(x)).join('<br/>')}</div></div>` : ''}
          ${d.changedLines.length ? `
            <div class="card">
              <b>📊 Détail des catégories 100 % qui ont bougé :</b>
              <div class="item-list" style="margin-top:8px;">
                ${d.changedLines.map(l => `
                  <div class="item-pill ${l.newlyDone ? 'done' : ''}">
                    <div><b>${esc(l.labelFr)}</b> ${l.newlyDone ? '<span class="badge b-done">NOUVEAU 100 %</span>' : ''}</div>
                    <div style="font-weight:700;color:var(--cyan);">${esc(l.fromValue ?? '—')} → ${esc(l.toValue ?? '—')}${l.of != null ? ' / ' + l.of : ''}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : '<div class="tip-box">Aucune différence détectée entre ces deux sauvegardes.</div>'}
        `;
      } catch (e) {
        body.innerHTML = `<div class="tip-box">Erreur : ${esc(e.message)}</div>`;
      }
    };
    ov.querySelector('#cmp-run').onclick = run;
    run();
  }

  return {
    toggleTimer, startPreset, renderTodoBlock, bindTodoBlock,
    copySummary, openPalette, toast,
    exportBackup, importBackup, promptImportSave, uploadSaveFile,
    openShareCard, openComparator,
  };
})();
window.GTA6Tools = window.TrackerTools;
