// ⚡ LeonidaTracker — Hub Speedrun & Quêtes : Générateur de Session (15m-2h), Quêtes Quotidiennes,
// Calculateur de Cash potentiel, Carnet de notes, Effets sonores Synthwave, Confettis 🎉 & Raccourcis (?).
window.LeonidaHub = (() => {
  const NOTES_KEY = 'leonida-notebook-v1';
  const QUEST_KEY = 'leonida-quests-v1';
  const STREAK_KEY = 'leonida-streak-v1';

  let sessionMin = 30;
  let sessionMood = 'mix'; // 'mix' | 'collectibles' | 'action' | 'trophies'

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // ---- Effet sonore Synthwave optionnel (Web Audio API, 0 fichier) ----
  function playChime(kind = 'ok') {
    try {
      if (window.LeonidaSettings && !window.LeonidaSettings.get('timerSound')) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = kind === 'win' ? [523.25, 659.25, 783.99, 1046.5] : [660, 880];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const t0 = ctx.currentTime + i * 0.07;
        g.gain.setValueAtTime(0.09, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t0); osc.stop(t0 + 0.23);
      });
    } catch (_) {}
  }

  // ---- Confettis Vice City Canvas ----
  function launchConfetti() {
    if (window.LeonidaSettings?.get('reducedMotion')) return;
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:500;';
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d');
    const colors = ['#ff5f87', '#ff9a5a', '#38e8ff', '#22c55e', '#fbbf24', '#a78bfa'];
    const parts = Array.from({ length: 85 }, () => ({
      x: Math.random() * cv.width,
      y: -20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 6,
      vy: 3 + Math.random() * 5.5,
      s: 5 + Math.random() * 6,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.25,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    let frames = 0;
    const tick = () => {
      frames++;
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.08; p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.65);
        ctx.restore();
      });
      if (frames < 110) requestAnimationFrame(tick);
      else cv.remove();
    };
    requestAnimationFrame(tick);
  }

  // ---- Streak & Daily Quests ----
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadQuestState() {
    try { return JSON.parse(localStorage.getItem(QUEST_KEY) || '{}'); } catch (_) { return {}; }
  }
  function saveQuestState(st) {
    try { localStorage.setItem(QUEST_KEY, JSON.stringify(st)); } catch (_) {}
  }

  function touchStreak() {
    try {
      const tk = todayKey();
      const st = JSON.parse(localStorage.getItem(STREAK_KEY) || '{"days":0,"last":""}');
      if (st.last !== tk) {
        const y = new Date(); y.setDate(y.getDate() - 1);
        const yk = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
        st.days = st.last === yk ? (st.days + 1) : 1;
        st.last = tk;
        localStorage.setItem(STREAK_KEY, JSON.stringify(st));
      }
      return st.days;
    } catch (_) { return 1; }
  }

  function getDailyQuests(report) {
    const lines = report.checklist?.lines || [];
    const byKey = Object.fromEntries(lines.map(l => [l.key, l]));
    const quests = [];
    if (byKey.cardsets && !byKey.cardsets.done) {
      quests.push({ id: 'q-cards', icon: '🃏', title: 'Ramasser 10 cartes d’un set rapide (ex. Flamingos / B.A.M.)', reward: '+Progression 15/18 sets', mapCat: 'cards' });
    }
    if (byKey.stunts && !byKey.stunts.done) {
      quests.push({ id: 'q-stunts', icon: '🔥', title: 'Réussir 5 sauts uniques ou vols sous les ponts', reward: '+5 / 300 cascades', mapCat: 'stunt-jumps' });
    }
    if (byKey.gangs && !byKey.gangs.done) {
      quests.push({ id: 'q-gangs', icon: '🏴', title: 'Nettoyer 2 opérations de gangs non terminées', reward: '+Cash & 100 %', mapCat: 'operations' });
    }
    if (byKey.flamingos_or_playlists_1 && !byKey.flamingos_or_playlists_1.done) {
      quests.push({ id: 'q-flam', icon: '🦩', title: 'Casser 5 flamants de cocaïne (bec blanc à pointe noire)', reward: 'Jusqu’à $8 000 chez Tyrone', mapCat: 'flamingos' });
    }
    quests.push({ id: 'q-waink', icon: '📱', title: 'Scanner 5 nouveaux véhicules (WAiNK) + 3 animaux aux jumelles', reward: 'Évite 20 h de farm post-histoire', tab: 'collectibles' });
    return quests.slice(0, 4);
  }

  // ---- Smart Session Generator (15m / 30m / 1h / 2h) ----
  function generateSessionPlan(report, mins, mood) {
    const lines = (report.checklist?.lines || []).filter(l => !l.done);
    const chTodo = [];
    for (const cat of (report.challenges?.categories || [])) {
      for (const c of (cat.challenges || [])) {
        if (!c.done) chTodo.push({ ...c, catFr: cat.labelFr || cat.label });
      }
    }
    const trTodo = (report.trophies?.trophies || []).filter(t => t.state !== 'done');

    const tasks = [];
    const add = (item) => { if (tasks.length < (mins <= 15 ? 2 : (mins <= 30 ? 3 : (mins <= 60 ? 5 : 7)))) tasks.push(item); };

    const collectKeys = ['cardsets', 'flamingos_or_playlists_1', 'waink', 'underwater', 'kenton', 'magazines', 'meditation'];
    const actionKeys = ['gangs', 'bankjobs', 'paydayloans', 'smashngrabs', 'stickups', 'vaults', 'stunts', 'shootingranges', 'drones', 'races'];

    if (mood === 'collectibles' || mood === 'mix') {
      const cLines = lines.filter(l => collectKeys.includes(l.key)).sort((a, b) => (b.percent || 0) - (a.percent || 0));
      for (const l of cLines.slice(0, mood === 'collectibles' ? 5 : 2)) {
        const rem = l.of != null ? Math.max(0, l.of - (l.value || 0)) : '?';
        add({
          icon: '🗺️',
          title: `${l.labelFr} (${l.value ?? 0}/${l.of ?? '?'})`,
          sub: `Il en reste ${rem} • Utilise la Carte + Tournée optimisée (touche R)`,
          time: Math.min(mins, 20) + ' min',
          action: { type: 'map', cat: l.key === 'cardsets' ? 'cards' : (l.key === 'flamingos_or_playlists_1' ? 'flamingos' : (l.key === 'underwater' ? 'underwater' : 'meditations')) },
        });
      }
    }

    if (mood === 'action' || mood === 'mix') {
      const aLines = lines.filter(l => actionKeys.includes(l.key)).sort((a, b) => (b.percent || 0) - (a.percent || 0));
      for (const l of aLines.slice(0, mood === 'action' ? 5 : 2)) {
        add({
          icon: '🔥',
          title: `${l.labelFr} (${Math.round(l.percent || 0)} %)`,
          sub: `Gros rendement 100 % • Poids ${l.weight} %`,
          time: '15-25 min',
          action: l.key === 'stunts' ? { type: 'map', cat: 'stunt-jumps' } : (l.key === 'gangs' ? { type: 'map', cat: 'operations' } : { type: 'tab', tab: 'crime' }),
        });
      }
    }

    if (mood === 'trophies' || mood === 'mix') {
      for (const t of trTodo.slice(0, mood === 'trophies' ? 5 : 2)) {
        add({
          icon: '🏆',
          title: `Trophée : ${t.name}`,
          sub: t.reqFr || t.req || '',
          time: '10-20 min',
          action: { type: 'tab', tab: 'trophies' },
        });
      }
    }

    // Fill with easiest unfinished challenges
    for (const c of chTodo.slice(0, 3)) {
      add({
        icon: '🎯',
        title: `Défi : ${c.titleFr || c.title}`,
        sub: `${c.catFr} — ${c.objectiveFr || ''}`,
        time: '10-15 min',
        action: { type: 'tab', tab: 'challenges' },
      });
    }
    return tasks;
  }

  // ---- Potential Cash Calculator ----
  function computeCashPotential(report) {
    const lines = Object.fromEntries((report.checklist?.lines || []).map(l => [l.key, l]));
    const flamLeft = Math.max(0, 125 - Number(lines.flamingos_or_playlists_1?.value || 0));
    const banksLeft = Math.max(0, (lines.bankjobs?.of || 10) - Number(lines.bankjobs?.value || 0));
    const vaultsLeft = Math.max(0, (lines.vaults?.of || 15) - Number(lines.vaults?.value || 0));
    const cardsLeft = Math.max(0, 480 - (report.cardSets || []).reduce((a, s) => a + s.found, 0));

    const tyroneEst = flamLeft * 2000;   // avg ~2.5 half-bricks x $800 at Tyrone
    const banksEst = banksLeft * 45000;
    const vaultsEst = vaultsLeft * 12000;
    const cardsEst = cardsLeft * 180;
    return {
      current: Number(report.meta?.totalMoney || 0),
      tyroneEst, flamLeft,
      banksEst, banksLeft,
      vaultsEst, vaultsLeft,
      cardsEst, cardsLeft,
      totalPotential: tyroneEst + banksEst + vaultsEst + cardsEst,
    };
  }

  // ---- Notebook ----
  function loadNotes() {
    try { return JSON.parse(localStorage.getItem(NOTES_KEY) || '[]'); } catch (_) { return []; }
  }
  function saveNotes(arr) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify(arr.slice(0, 60))); } catch (_) {}
  }

  // ---- Keyboard Shortcuts Modal (?) ----
  function openShortcutsModal() {
    if (document.getElementById('shortcuts-overlay')) return;
    const ov = document.createElement('div');
    ov.id = 'shortcuts-overlay';
    ov.className = 'cmd-overlay';
    const rows = [
      ['Ctrl + K', 'Recherche globale partout (défis, trophées, lieux, animaux, armes…)'],
      ['Alt + H', 'Ouvrir / fermer le Mini-HUD Compagnon PS5'],
      ['?', 'Afficher cette fenêtre de raccourcis clavier'],
      ['F (sur la Carte)', 'Basculer la Carte en plein écran'],
      ['N (sur la Carte)', 'Voler vers le point non fait le plus proche de ton perso'],
      ['R (sur la Carte)', 'Tracer / effacer la tournée optimisée (10 étapes)'],
      ['M (sur la Carte)', 'Activer / désactiver l’outil Règle (mesurer distance voiture/hélico)'],
      ['+ / - / 0 (Carte)', 'Zoomer, dézoomer, ou réinitialiser la vue complète de Leonida'],
      ['Clic droit (Carte)', 'Poser un repère personnalisé jaune 📌'],
      ['Échap', 'Fermer les modales / popups / plein écran'],
    ];
    ov.innerHTML = `
      <div class="card cmd-modal" style="width:620px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div style="font-size:17px;font-weight:900;">⌨️ Raccourcis Clavier Pro — LeonidaTracker</div>
          <button class="btn" id="sc-close">✕ Fermer</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${rows.map(([k, d]) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 10px;border-radius:9px;background:var(--card-2);">
              <span style="font-size:13px;">${esc(d)}</span>
              <code style="background:var(--bg);border:1px solid var(--border-strong);padding:3px 9px;border-radius:7px;font-weight:800;color:var(--cyan);white-space:nowrap;">${esc(k)}</code>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#sc-close').onclick = () => ov.remove();
  }

  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === '?' && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      openShortcutsModal();
    }
  });

  function renderView(report) {
    const streak = touchStreak();
    const tk = todayKey();
    const qState = loadQuestState();
    const doneToday = new Set(qState[tk] || []);
    const quests = getDailyQuests(report);
    const plan = generateSessionPlan(report, sessionMin, sessionMood);
    const cash = computeCashPotential(report);
    const notes = loadNotes();

    return `
      <div class="sec-title">
        <span>⚡ Speedrun & Session Hub</span>
        <span class="badge b-done" style="font-size:12px;">🔥 Série active : ${streak} jour${streak > 1 ? 's' : ''}</span>
      </div>

      <!-- Générateur de session -->
      <div class="card" style="margin-bottom:16px;background:linear-gradient(135deg, rgba(255,95,135,0.12), rgba(56,232,255,0.08) 60%, var(--card));">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <div style="font-size:17px;font-weight:900;">🎯 Générateur de Session sur-mesure</div>
            <div style="font-size:12.5px;color:var(--muted);">Choisis ton temps de jeu et ton humeur : LeonidaTracker construit le plan le plus rentable pour ta sauvegarde.</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${[15, 30, 60, 120].map(m => `<button class="pill ${sessionMin === m ? 'active' : ''}" data-hub-min="${m}">${m < 60 ? m + ' min' : (m / 60) + ' h'}</button>`).join('')}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
          ${[
            ['mix', '⚖️ Mix optimal 100 %'],
            ['collectibles', '🗺️ Farm Collectibles'],
            ['action', '🔥 Action / Gangs / Cascades'],
            ['trophies', '🏆 Chasse aux Trophées'],
          ].map(([id, lbl]) => `<button class="pill ${sessionMood === id ? 'active' : ''}" data-hub-mood="${id}">${lbl}</button>`).join('')}
        </div>
        <div class="item-list">
          ${plan.map((t, i) => `
            <div class="item-pill">
              <div>
                <div><b>${i + 1}. ${t.icon} ${esc(t.title)}</b> <span class="badge b-info" style="font-size:10px;margin-left:4px;">${esc(t.time)}</span></div>
                <div class="item-desc">${esc(t.sub)}</div>
              </div>
              <button class="btn btn-primary" data-hub-act="${i}" style="padding:6px 11px;font-size:12px;">🚀 Y aller</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;margin-bottom:16px;">
        <!-- Quêtes quotidiennes -->
        <div class="card">
          <div style="font-weight:800;font-size:15px;margin-bottom:8px;">🏅 Quêtes du jour (${doneToday.size}/${quests.length})</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${quests.map(q => {
              const isD = doneToday.has(q.id);
              return `
                <div class="item-pill ${isD ? 'done' : ''}" style="padding:10px;">
                  <div>
                    <div><b>${q.icon} ${esc(q.title)}</b></div>
                    <div class="item-desc">${esc(q.reward)}</div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    ${q.mapCat ? `<button class="btn" data-openmap="${esc(q.mapCat)}" style="padding:4px 8px;font-size:11px;">📍</button>` : ''}
                    <button class="btn ${isD ? '' : 'btn-primary'}" data-hub-quest="${esc(q.id)}" style="padding:5px 10px;font-size:11.5px;">${isD ? '✅ Fait' : 'Valider'}</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Calculateur de Cash potentiel -->
        <div class="card">
          <div style="font-weight:800;font-size:15px;margin-bottom:8px;">💰 Simulateur de Fortune restante</div>
          <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px;">Ce que tu peux encore encaisser facilement sur ta sauvegarde :</div>
          <div style="display:flex;flex-direction:column;gap:7px;font-size:13px;">
            <div class="item-pill"><span>🦩 ${cash.flamLeft} flamants restants (vendus à Tyrone)</span><b style="color:#22c55e;">+$${cash.tyroneEst.toLocaleString('fr-FR')}</b></div>
            <div class="item-pill"><span>🏦 ${cash.banksLeft} braquages de banques restants</span><b style="color:#22c55e;">+$${cash.banksEst.toLocaleString('fr-FR')}</b></div>
            <div class="item-pill"><span>🔐 ${cash.vaultsLeft} coffres-forts restants</span><b style="color:#22c55e;">+$${cash.vaultsEst.toLocaleString('fr-FR')}</b></div>
            <div class="item-pill"><span>🃏 ${cash.cardsLeft} cartes (revente Hamlet Pawn)</span><b style="color:#22c55e;">+$${cash.cardsEst.toLocaleString('fr-FR')}</b></div>
            <div class="tip-box" style="margin-top:4px;border-color:#22c55e;background:rgba(34,197,94,0.12);color:#dcfce7;display:flex;justify-content:space-between;">
              <b>💎 Potentiel estimé total :</b>
              <b>+$${cash.totalPotential.toLocaleString('fr-FR')}</b>
            </div>
          </div>
        </div>
      </div>

      <!-- Carnet de Bord Leonida -->
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <div style="font-weight:800;font-size:15px;">📝 Carnet de Bord Leonida (${notes.length} notes locales)</div>
          <div style="display:flex;gap:6px;">
            <button class="btn" id="hub-export-notes" style="padding:5px 10px;font-size:12px;">⬇️ Exporter .txt</button>
            <button class="btn" id="hub-open-shortcuts" style="padding:5px 10px;font-size:12px;">⌨️ Raccourcis (?)</button>
          </div>
        </div>
        <form id="hub-note-form" style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <select id="hub-note-tag" style="padding:7px 10px;border-radius:8px;">
            <option value="🎯 Objectif">🎯 Objectif</option>
            <option value="💡 Astuce">💡 Astuce</option>
            <option value="📍 Lieu">📍 Lieu</option>
            <option value="⚠️ Rappel">⚠️ Rappel</option>
          </select>
          <input type="text" id="hub-note-input" placeholder="Note rapide (ex. Retourner au Starlet Motel, acheter sniper, finir set Flamingos…)" style="flex:1;min-width:220px;" />
          <button type="submit" class="btn btn-primary">➕ Ajouter</button>
        </form>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${notes.length ? notes.map((n, idx) => `
            <div class="item-pill">
              <div>
                <span class="badge b-info" style="font-size:10px;margin-right:6px;">${esc(n.tag)}</span>
                <span>${esc(n.text)}</span>
                <span style="font-size:11px;color:var(--muted);margin-left:8px;">(${esc(n.at)})</span>
              </div>
              <button class="btn" data-del-note="${idx}" style="padding:3px 8px;font-size:11px;">🗑️</button>
            </div>
          `).join('') : '<div style="font-size:12.5px;color:var(--muted);">Aucune note pour le moment — note tes objectifs pour ta prochaine session PS5 !</div>'}
        </div>
      </div>
    `;
  }

  function bind(report, rerender) {
    const plan = generateSessionPlan(report, sessionMin, sessionMood);
    document.querySelectorAll('[data-hub-min]').forEach(b => {
      b.onclick = () => { sessionMin = Number(b.dataset.hubMin); rerender(); };
    });
    document.querySelectorAll('[data-hub-mood]').forEach(b => {
      b.onclick = () => { sessionMood = b.dataset.hubMood; rerender(); };
    });
    document.querySelectorAll('[data-hub-act]').forEach(b => {
      b.onclick = () => {
        const it = plan[Number(b.dataset.hubAct)];
        if (!it?.action) return;
        if (it.action.type === 'map') {
          window.LeonidaMap?.focusCategory?.(it.action.cat);
          window.LeonidaGoTab?.('map');
        } else if (it.action.type === 'tab') {
          window.LeonidaGoTab?.(it.action.tab);
        }
      };
    });
    document.querySelectorAll('[data-hub-quest]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.hubQuest;
        const tk = todayKey();
        const st = loadQuestState();
        const set = new Set(st[tk] || []);
        if (set.has(id)) set.delete(id);
        else {
          set.add(id);
          playChime('win');
          launchConfetti();
          window.GTA6Tools?.toast?.('🎉 Quête du jour validée !');
        }
        st[tk] = [...set];
        saveQuestState(st);
        rerender();
      };
    });

    const form = document.getElementById('hub-note-form');
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        const inp = document.getElementById('hub-note-input');
        const tag = document.getElementById('hub-note-tag')?.value || '🎯 Objectif';
        const txt = (inp?.value || '').trim();
        if (!txt) return;
        const arr = loadNotes();
        arr.unshift({ tag, text: txt, at: new Date().toLocaleDateString('fr-FR') });
        saveNotes(arr);
        playChime('ok');
        rerender();
      };
    }
    document.querySelectorAll('[data-del-note]').forEach(b => {
      b.onclick = () => {
        const arr = loadNotes();
        arr.splice(Number(b.dataset.delNote), 1);
        saveNotes(arr);
        rerender();
      };
    });
    const expBtn = document.getElementById('hub-export-notes');
    if (expBtn) expBtn.onclick = () => {
      const txt = loadNotes().map(n => `[${n.at}] ${n.tag} : ${n.text}`).join('\n');
      const blob = new Blob([txt || 'Aucune note.'], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'carnet-leonida.txt';
      a.click();
    };
    const scBtn = document.getElementById('hub-open-shortcuts');
    if (scBtn) scBtn.onclick = openShortcutsModal;
  }

  return { renderView, bind, playChime, launchConfetti, openShortcutsModal };
})();
