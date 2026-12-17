// LeonidaTracker v3.0.0 — Suite Pro :
// 1) Mode Duel / Comparer avec un pote (Export/Import JSON ou Code Discord sans donnée privée)
// 2) Frise chronologique de la route vers le Platine (toutes tes saves historiques)
// 3) Générateur de Session rentable (30 min / 1 h / 2 h) avec liens Carte & GPS
// 4) Popup « Résumé de session » + son discret automatique après chaque transfert PS5

window.LeonidaV3 = (() => {
  const PSEUDO_KEY = 'leonida-duel-pseudo-v1';
  const FRIEND_KEY = 'leonida-duel-friend-v1';
  const SESSION_CHK_KEY = 'leonida-session-checked-v1';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmtPct = (n) => (n == null ? '0,00 %' : Number(n).toFixed(2).replace('.', ',') + ' %');
  const fmtMoney = (n) => (n == null ? '—' : '$' + Math.abs(Math.round(Number(n))).toLocaleString('fr-FR'));
  const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('fr-FR'));

  // Subtle Vice-City WebAudio celebration chime (0 external audio files)
  function playSyncChime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
      const now = ac.currentTime;
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.0001, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.34);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.36);
      });
    } catch (_) {}
  }

  function encodeDuelCode(card) {
    // Compact Discord-friendly string (only essential stats + trophy bitmask -> short code!)
    const mini = {
      v: 1,
      p: card.pseudo || 'Joueur',
      d: card.exportedAt || '',
      o: card.overall || 0,
      cl: card.completeLines || 0,
      td: card.trophiesDone || 0,
      tu: card.trophiesUnlocked || [],
      ch: card.challengesDone || 0,
      st: card.stuntsDone || 0,
      gn: card.gangsCleared || 0,
      fg: card.fogPercent || 0,
      mo: card.totalMoney || 0,
    };
    const json = JSON.stringify(mini);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return 'LEONIDA1:' + btoa(bin);
  }

  function decodeDuelCode(raw) {
    const txt = String(raw || '').trim();
    if (!txt) throw new Error('Colle un code LEONIDA1:... ou importe un fichier .json.');
    if (txt.startsWith('{')) {
      const obj = JSON.parse(txt);
      if (obj.schema !== 'leonida-friend/1' && obj.overall == null) throw new Error('Fichier de profil Leonida invalide.');
      return obj;
    }
    const clean = txt.replace(/\s+/g, '');
    if (!clean.startsWith('LEONIDA1:')) throw new Error('Code invalide (doit commencer par LEONIDA1: ou être un fichier .json).');
    const bin = atob(clean.slice('LEONIDA1:'.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const m = JSON.parse(new TextDecoder().decode(bytes));
    return {
      schema: 'leonida-friend/1',
      pseudo: m.p || 'Ton pote',
      exportedAt: m.d || '',
      overall: Number(m.o || 0),
      completeLines: Number(m.cl || 0),
      totalLines: 35,
      trophiesDone: Number(m.td || (m.tu || []).length || 0),
      trophiesTotal: 55,
      trophiesUnlocked: Array.isArray(m.tu) ? m.tu : [],
      challengesDone: Number(m.ch || 0),
      stuntsDone: Number(m.st || 0),
      gangsCleared: Number(m.gn || 0),
      fogPercent: Number(m.fg || 0),
      totalMoney: Number(m.mo || 0),
      checklist: {},
    };
  }

  // =========================================================================
  // 1. MODE DUEL / COMPARER AVEC UN POTE
  // =========================================================================
  async function openDuelModal() {
    const rep = window.LeonidaGetReport?.();
    if (!rep) {
      window.GTA6Tools?.toast?.('Charge d’abord une sauvegarde pour ouvrir le mode Duel.');
      return;
    }
    const idx = window.LeonidaGetSaveIndex?.() ?? 0;
    const savedPseudo = localStorage.getItem(PSEUDO_KEY) || 'Moi';
    let friendCard = null;
    try { friendCard = JSON.parse(localStorage.getItem(FRIEND_KEY) || 'null'); } catch (_) {}

    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.style.paddingTop = '3vh';
    ov.innerHTML = `
      <div class="card cmd-modal" style="width:860px;max-width:96vw;max-height:90vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
          <div>
            <div style="font-size:19px;font-weight:900;">⚔️ Duel Leonida — Comparer avec un pote</div>
            <div style="font-size:12px;color:var(--muted);">100 % privé : aucune donnée PSN, IP ni fichier de save — uniquement tes scores & trophées.</div>
          </div>
          <button class="btn" id="duel-close">✕ Fermer</button>
        </div>

        <div class="grid-2" style="margin-bottom:14px;">
          <div class="row-card" style="border-color:rgba(56,232,255,0.4);">
            <div style="font-weight:800;font-size:14px;margin-bottom:6px;">📤 1. Partage ta fiche à ton pote</div>
            <div style="display:flex;gap:6px;margin-bottom:8px;">
              <input type="text" id="duel-pseudo" value="${esc(savedPseudo)}" maxlength="24" placeholder="Ton pseudo (ex. Sinan)" style="flex:1;padding:7px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:13px;" />
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="duel-copy-code" style="flex:1;font-size:12.5px;">📋 Copier mon Code Discord</button>
              <button class="btn" id="duel-dl-json" style="font-size:12.5px;">⬇️ Fichier .json</button>
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:6px;">Envoie le code sur Discord/WhatsApp — ton pote n’a qu’à le coller à droite !</div>
          </div>

          <div class="row-card" style="border-color:rgba(255,95,135,0.4);">
            <div style="font-weight:800;font-size:14px;margin-bottom:6px;">📥 2. Importer la fiche de ton pote</div>
            <div style="display:flex;gap:6px;margin-bottom:8px;">
              <input type="text" id="duel-paste-input" placeholder="Colle ici son code LEONIDA1:... ici" style="flex:1;padding:7px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text);font-size:12.5px;" />
              <button class="btn btn-primary" id="duel-apply-code" style="font-size:12.5px;">⚔️ Lancer</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <button class="btn" id="duel-upload-btn" style="font-size:12px;">📂 Importer un fichier .json</button>
              <input type="file" id="duel-file-inp" accept=".json,application/json" style="display:none;" />
              ${friendCard ? `<button class="btn" id="duel-clear-friend" style="font-size:11.5px;color:#fda4af;">🗑️ Effacer ${esc(friendCard.pseudo)}</button>` : ''}
            </div>
          </div>
        </div>

        <div id="duel-board"></div>
      </div>
    `;
    document.body.appendChild(ov);
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#duel-close').onclick = () => ov.remove();

    let myCard = null;
    const fetchMyCard = async () => {
      const pseudo = (ov.querySelector('#duel-pseudo')?.value || 'Moi').trim() || 'Moi';
      try { localStorage.setItem(PSEUDO_KEY, pseudo); } catch (_) {}
      const r = await fetch(`/api/friend-card?index=${encodeURIComponent(idx)}&name=${encodeURIComponent(pseudo)}`);
      myCard = await r.json();
      return myCard;
    };

    const renderBoard = () => {
      const host = ov.querySelector('#duel-board');
      if (!myCard) { host.innerHTML = '<div class="loading">Préparation de ta fiche…</div>'; return; }
      if (!friendCard) {
        host.innerHTML = `
          <div class="tip-box" style="text-align:center;padding:18px;">
            <b>🏆 Ta fiche est prête : ${fmtPct(myCard.overall)} • ${myCard.trophiesDone}/${myCard.trophiesTotal} trophées !</b><br/>
            <span style="color:var(--muted);font-size:12.5px;">Copie ton <b>Code Discord</b> ci-dessus pour l’envoyer à ton pote, et colle le sien à droite pour démarrer le duel !</span>
          </div>
        `;
        return;
      }

      const meWin = myCard.overall >= friendCard.overall;
      const diffPct = (myCard.overall - friendCard.overall).toFixed(2).replace('.', ',');
      const allTrophies = (rep.trophies?.trophies || []);
      const nameById = Object.fromEntries(allTrophies.map(t => [t.id, t.name]));
      const myTr = new Set(myCard.trophiesUnlocked || []);
      const frTr = new Set(friendCard.trophiesUnlocked || []);
      const onlyMe = [...myTr].filter(id => !frTr.has(id)).map(id => nameById[id] || id);
      const onlyFriend = [...frTr].filter(id => !myTr.has(id)).map(id => nameById[id] || id);
      const both = [...myTr].filter(id => frTr.has(id)).length;

      const metricRow = (label, a, b, fmt = fmtNum) => {
        const winA = Number(a || 0) > Number(b || 0);
        const winB = Number(b || 0) > Number(a || 0);
        return `
          <div class="item-pill" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;">
            <div style="text-align:left;font-weight:800;color:${winA ? '#86efac' : 'var(--text)'};">${winA ? '👑 ' : ''}${esc(fmt(a))}</div>
            <div style="font-size:12px;color:var(--muted);text-align:center;">${esc(label)}</div>
            <div style="text-align:right;font-weight:800;color:${winB ? '#fda4af' : 'var(--text)'};">${esc(fmt(b))}${winB ? ' 👑' : ''}</div>
          </div>
        `;
      };

      host.innerHTML = `
        <div class="card" style="margin-bottom:12px;background:linear-gradient(135deg,rgba(56,232,255,0.12),rgba(255,95,135,0.12));border-color:var(--border-strong);">
          <div style="display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;text-align:center;">
            <div>
              <div style="font-size:15px;font-weight:900;color:var(--cyan);">${meWin ? '👑 ' : ''}${esc(myCard.pseudo)}</div>
              <div style="font-size:28px;font-weight:900;">${fmtPct(myCard.overall)}</div>
              <div style="font-size:12px;color:var(--muted);">🏆 ${myCard.trophiesDone} / 55 trophées</div>
            </div>
            <div>
              <div style="font-size:22px;font-weight:900;">VS</div>
              <div class="badge ${myCard.overall >= friendCard.overall ? 'b-done' : 'b-todo'}" style="margin-top:4px;">${myCard.overall >= friendCard.overall ? '+' : ''}${diffPct} %</div>
            </div>
            <div>
              <div style="font-size:15px;font-weight:900;color:var(--pink);">${!meWin ? '👑 ' : ''}${esc(friendCard.pseudo)}</div>
              <div style="font-size:28px;font-weight:900;">${fmtPct(friendCard.overall)}</div>
              <div style="font-size:12px;color:var(--muted);">🏆 ${friendCard.trophiesDone} / 55 trophées ${friendCard.exportedAt ? '• ' + esc(friendCard.exportedAt) : ''}</div>
            </div>
          </div>
        </div>

        <div class="item-list" style="margin-bottom:12px;">
          ${metricRow('🎯 Complétion 100 %', myCard.overall, friendCard.overall, fmtPct)}
          ${metricRow('🏅 Trophées obtenus', myCard.trophiesDone, friendCard.trophiesDone, v => `${v} / 55`)}
          ${metricRow('✅ Catégories 100 % finies', myCard.completeLines, friendCard.completeLines, v => `${v} / 35`)}
          ${metricRow('🏆 Défis terminés', myCard.challengesDone, friendCard.challengesDone, v => `${v} / 80`)}
          ${metricRow('🚀 Cascades uniques', myCard.stuntsDone, friendCard.stuntsDone, v => `${v} / 300`)}
          ${metricRow('🔫 Opérations de gangs', myCard.gangsCleared, friendCard.gangsCleared, v => `${v} / 39`)}
          ${metricRow('🗺️ Carte dévoilée', myCard.fogPercent, friendCard.fogPercent, v => `${Number(v || 0).toFixed(1).replace('.', ',')} %`)}
          ${metricRow('💰 Fortune totale', myCard.totalMoney, friendCard.totalMoney, fmtMoney)}
        </div>

        <div class="grid-2">
          <div class="row-card" style="border-left:3px solid #22c55e;">
            <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">🔥 Trophées que TU as et pas ${esc(friendCard.pseudo)} (${onlyMe.length})</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px;">
              ${onlyMe.length ? onlyMe.map(n => `<span class="badge b-done">✅ ${esc(n)}</span>`).join('') : '<span style="font-size:12px;color:var(--muted);">Aucun avantage exclusif pour l’instant.</span>'}
            </div>
          </div>
          <div class="row-card" style="border-left:3px solid #f43f5e;">
            <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">🎯 Trophées que ${esc(friendCard.pseudo)} a et PAS TOI (${onlyFriend.length})</div>
            <div style="display:flex;flex-wrap:wrap;gap:5px;">
              ${onlyFriend.length ? onlyFriend.map(n => `<span class="badge b-todo">🏆 ${esc(n)}</span>`).join('') : '<span style="font-size:12px;color:#86efac;">Aucun ! Tu as tous ses trophées !</span>'}
            </div>
          </div>
        </div>
        <div style="font-size:11.5px;color:var(--muted);text-align:center;margin-top:8px;">🤝 ${both} trophée(s) en commun sur les 55.</div>
      `;
    };

    await fetchMyCard();
    renderBoard();

    ov.querySelector('#duel-copy-code').onclick = async () => {
      const card = await fetchMyCard();
      const code = encodeDuelCode(card);
      try {
        await navigator.clipboard.writeText(code);
        window.GTA6Tools?.toast?.('📋 Code Duel copié ! Colle-le à ton pote sur Discord.');
      } catch (_) {
        prompt('Copie ce code Duel et envoie-le à ton pote :', code);
      }
      renderBoard();
    };
    ov.querySelector('#duel-dl-json').onclick = async () => {
      const card = await fetchMyCard();
      const blob = new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `leonida-duel-${(card.pseudo || 'joueur').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
      a.click();
      window.GTA6Tools?.toast?.('⬇️ Fiche Duel téléchargée (0 donnée privée) !');
      renderBoard();
    };
    const applyFriend = (raw) => {
      try {
        friendCard = decodeDuelCode(raw);
        try { localStorage.setItem(FRIEND_KEY, JSON.stringify(friendCard)); } catch (_) {}
        window.GTA6Tools?.toast?.(`⚔️ Duel chargé contre ${friendCard.pseudo} (${fmtPct(friendCard.overall)}) !`);
        renderBoard();
      } catch (e) {
        window.GTA6Tools?.toast?.('⚠️ ' + e.message);
      }
    };
    ov.querySelector('#duel-apply-code').onclick = () => applyFriend(ov.querySelector('#duel-paste-input').value);
    ov.querySelector('#duel-upload-btn').onclick = () => ov.querySelector('#duel-file-inp').click();
    ov.querySelector('#duel-file-inp').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      applyFriend(await f.text());
    };
    const clr = ov.querySelector('#duel-clear-friend');
    if (clr) clr.onclick = () => {
      friendCard = null;
      try { localStorage.removeItem(FRIEND_KEY); } catch (_) {}
      renderBoard();
    };
  }

  // =========================================================================
  // 2. FRISE CHRONOLOGIQUE PLATINE (HISTORIQUE COMPLET DE TOUTES TES SAVES)
  // =========================================================================
  async function renderTimelineInto(hostEl) {
    if (!hostEl) return;
    hostEl.innerHTML = '<div class="loading">Construction de ta frise chronologique Platine…</div>';
    try {
      const res = await fetch('/api/timeline');
      const data = await res.json();
      const entries = data.entries || [];
      const sum = data.summary || {};
      if (!entries.length) {
        hostEl.innerHTML = '<div class="empty">Aucune sauvegarde historique trouvée.</div>';
        return;
      }

      const gradeIco = { platinum: '🏆', gold: '🥇', silver: '🥈', bronze: '🥉' };
      hostEl.innerHTML = `
        <div class="stat-row" style="margin-bottom:14px;">
          <div class="mini-stat"><small>Saves suivies</small><b>${sum.totalSaves}</b></div>
          <div class="mini-stat"><small>Gain total suivi</small><b style="color:#86efac;">+${String(sum.totalGainTracked || 0).replace('.', ',')} %</b></div>
          <div class="mini-stat"><small>Rythme moyen / session</small><b style="color:var(--cyan);">+${String(sum.avgGainPerSession || 0).replace('.', ',')} %</b></div>
          <div class="mini-stat"><small>Trophées débloqués suivis</small><b style="color:#ddd6fe;">+${sum.trophiesTrackedUnlocked || 0} 🏆</b></div>
          <div class="mini-stat"><small>Estimation 100 %</small><b>${sum.estSessionsTo100 ? `~${sum.estSessionsTo100} sessions` : '—'}</b></div>
        </div>

        <div style="position:relative;padding-left:22px;border-left:2px solid rgba(56,232,255,0.35);display:flex;flex-direction:column;gap:12px;">
          ${entries.map((e, i) => {
            const isNew = e.statusTag === 'NEW' || e.index === 0;
            const dPct = e.deltaPct > 0 ? `<span class="badge b-done">+${String(e.deltaPct).replace('.', ',')} %</span>` : '';
            const dSt = e.deltaStunts > 0 ? `<span class="badge b-info">+${e.deltaStunts} cascades</span>` : '';
            const dCh = e.deltaChallenges > 0 ? `<span class="badge b-info">+${e.deltaChallenges} défis</span>` : '';
            return `
              <div class="row-card" style="position:relative;border-left:3px solid ${isNew ? '#22c55e' : (e.newTrophies.length ? '#a78bfa' : 'var(--border-strong)')};">
                <span style="position:absolute;left:-31px;top:14px;width:12px;height:12px;border-radius:50%;background:${isNew ? '#22c55e' : (e.newTrophies.length ? '#a78bfa' : '#38e8ff')};box-shadow:0 0 10px rgba(56,232,255,0.6);"></span>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <div>
                    <span class="badge ${isNew ? 'b-done' : 'b-muted'}" style="margin-right:6px;">${isNew ? '🆕 NEW' : '🕰️ ANCIEN'}</span>
                    <b>${esc(e.date)}</b> — <span style="color:var(--muted);">${esc(e.subtitle)}</span>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    ${dPct}${dCh}${dSt}
                    <span style="font-size:16px;font-weight:900;color:var(--cyan);">${fmtPct(e.overall)}</span>
                    <span class="badge b-info">🏆 ${e.awardsDone}/54</span>
                  </div>
                </div>
                ${e.newTrophies.length ? `
                  <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                    <span style="font-size:12px;font-weight:800;color:#ddd6fe;">🎉 Trophées débloqués :</span>
                    ${e.newTrophies.map(tr => `<span class="badge b-done">${gradeIco[tr.grade] || '🏆'} ${esc(tr.name)}</span>`).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `;
    } catch (e) {
      hostEl.innerHTML = `<div class="tip-box">Erreur frise chronologique : ${esc(e.message)}</div>`;
    }
  }

  // =========================================================================
  // 3. GENERATEUR DE SESSION RENTABLE (30 MIN / 1 H / 2 H)
  // =========================================================================
  async function openSessionModal(defaultMin = 60) {
    const rep = window.LeonidaGetReport?.();
    if (!rep) {
      window.GTA6Tools?.toast?.('Charge d’abord une sauvegarde pour générer ta session.');
      return;
    }
    const idx = window.LeonidaGetSaveIndex?.() ?? 0;
    let mins = defaultMin;
    let doneSet = new Set();
    try { doneSet = new Set(JSON.parse(localStorage.getItem(SESSION_CHK_KEY) || '[]')); } catch (_) {}
    const saveDone = () => { try { localStorage.setItem(SESSION_CHK_KEY, JSON.stringify([...doneSet])); } catch (_) {} };

    const ov = document.createElement('div');
    ov.className = 'cmd-overlay';
    ov.style.paddingTop = '4vh';
    ov.innerHTML = `
      <div class="card cmd-modal" style="width:820px;max-width:96vw;max-height:88vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
          <div>
            <div style="font-size:19px;font-weight:900;">⏱️ Plan de Session Rentable (Platine & 100 %)</div>
            <div style="font-size:12px;color:var(--muted);">Généré sur ta save actuelle : trophées les plus rapides + objectifs juste autour de toi + gros gains en %.</div>
          </div>
          <button class="btn" id="sess-close">✕ Fermer</button>
        </div>
        <div class="sub-tabs" style="margin-bottom:12px;">
          <button class="pill ${mins === 30 ? 'active' : ''}" data-smin="30">⚡ Express — 30 min</button>
          <button class="pill ${mins === 60 ? 'active' : ''}" data-smin="60">🔥 Standard — 1 heure</button>
          <button class="pill ${mins === 120 ? 'active' : ''}" data-smin="120">🏆 Marathon — 2 heures</button>
          <button class="btn" id="sess-reset" style="margin-left:auto;font-size:11.5px;">↺ Décocher tout</button>
        </div>
        <div id="sess-body"></div>
      </div>
    `;
    document.body.appendChild(ov);
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#sess-close').onclick = () => ov.remove();

    const loadPlan = async () => {
      const body = ov.querySelector('#sess-body');
      body.innerHTML = '<div class="loading">Calcul de ta session optimale…</div>';
      try {
        const res = await fetch(`/api/session-plan?index=${encodeURIComponent(idx)}&minutes=${encodeURIComponent(mins)}`);
        const d = await res.json();
        const tasks = d.tasks || [];
        const checkedCnt = tasks.filter(t => doneSet.has(t.title)).length;
        body.innerHTML = `
          <div class="stat-row" style="margin-bottom:12px;">
            <div class="mini-stat"><small>Temps prévu</small><b>${d.minutesPlanned} min / ${d.minutesRequested} min</b></div>
            <div class="mini-stat"><small>Étapes cochées</small><b style="color:#86efac;">${checkedCnt} / ${tasks.length}</b></div>
            ${d.playerArea ? `<div class="mini-stat"><small>Zone actuelle</small><b style="color:var(--cyan);">📍 ${esc(d.playerArea)}</b></div>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${tasks.map((t, i) => {
              const isDone = doneSet.has(t.title);
              return `
                <div class="row-card ${isDone ? 'is-done' : ''}" style="padding:11px 13px;border-left:3px solid ${t.kind === 'trophy' ? '#a78bfa' : (t.kind === 'nearby' ? '#38e8ff' : '#22c55e')};">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                    <label style="display:flex;align-items:flex-start;gap:9px;cursor:pointer;flex:1;min-width:220px;">
                      <input type="checkbox" data-stitle="${esc(t.title)}" ${isDone ? 'checked' : ''} style="margin-top:3px;transform:scale(1.15);" />
                      <div>
                        <div style="font-weight:800;font-size:14px;${isDone ? 'text-decoration:line-through;opacity:0.7;' : ''}">${t.icon} ${i + 1}. ${esc(t.title)}</div>
                        <div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(t.subtitle)}</div>
                      </div>
                    </label>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                      <span class="badge b-info">⏱️ ~${t.minutes} min</span>
                      <span class="badge b-prog">${esc(t.reward)}</span>
                      ${t.mapXY ? `<button class="map-link-btn" style="margin:0;" data-sxy="${t.mapXY.x},${t.mapXY.y},${esc(t.mapCat || '')}">📍 Voler dessus</button>`
                        : (t.mapCat ? `<button class="map-link-btn" style="margin:0;" data-scat="${esc(t.mapCat)}">📍 Carte</button>` : '')}
                      ${t.tab && t.tab !== 'map' ? `<button class="btn" style="padding:4px 9px;font-size:11px;" data-stab="${esc(t.tab)}">🔗 Onglet</button>` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
        body.querySelectorAll('[data-stitle]').forEach(cb => {
          cb.onchange = () => {
            if (cb.checked) doneSet.add(cb.dataset.stitle);
            else doneSet.delete(cb.dataset.stitle);
            saveDone();
            loadPlan();
          };
        });
        body.querySelectorAll('[data-sxy]').forEach(btn => {
          btn.onclick = () => {
            const [xs, ys, cat] = btn.dataset.sxy.split(',');
            ov.remove();
            window.LeonidaGoTab?.('map');
            setTimeout(() => window.LeonidaMap?.focusXY?.(Number(xs), Number(ys), cat || null), 260);
          };
        });
        body.querySelectorAll('[data-scat]').forEach(btn => {
          btn.onclick = () => {
            const cat = btn.dataset.scat;
            ov.remove();
            window.LeonidaMap?.focusCategory?.(cat);
            window.LeonidaGoTab?.('map');
          };
        });
        body.querySelectorAll('[data-stab]').forEach(btn => {
          btn.onclick = () => {
            const tb = btn.dataset.stab;
            ov.remove();
            window.LeonidaGoTab?.(tb);
          };
        });
      } catch (e) {
        body.innerHTML = `<div class="tip-box">Erreur : ${esc(e.message)}</div>`;
      }
    };

    ov.querySelectorAll('[data-smin]').forEach(btn => {
      btn.onclick = () => {
        mins = Number(btn.dataset.smin);
        ov.querySelectorAll('[data-smin]').forEach(b => b.classList.toggle('active', Number(b.dataset.smin) === mins));
        loadPlan();
      };
    });
    ov.querySelector('#sess-reset').onclick = () => { doneSet.clear(); saveDone(); loadPlan(); };
    loadPlan();
  }

  // =========================================================================
  // 4. POPUP RESUME DE SESSION (+ SON DISCRET) APRES TRANSFERT PS5
  // =========================================================================
  async function showLatestRecap(playSound = true) {
    try {
      const res = await fetch('/api/compare?a=1&b=0');
      if (!res.ok) return;
      const d = await res.json();
      if (playSound) playSyncChime();

      const ov = document.createElement('div');
      ov.className = 'cmd-overlay';
      ov.style.paddingTop = '8vh';
      const dp = (d.deltaOverall >= 0 ? '+' : '') + String(d.deltaOverall).replace('.', ',') + ' %';
      const dm = (d.deltaMoney >= 0 ? '+$' : '-$') + Math.abs(d.deltaMoney || 0).toLocaleString('fr-FR');
      ov.innerHTML = `
        <div class="card cmd-modal" style="width:620px;max-width:94vw;border-color:#22c55e;background:linear-gradient(145deg,rgba(34,197,94,0.16),var(--card) 58%);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <div>
              <div style="font-size:19px;font-weight:900;">🎉 Résumé de ta dernière session PS5 !</div>
              <div style="font-size:12px;color:var(--muted);">Nouvelle save 🆕 NEW comparée à la précédente 🕰️ ANCIEN</div>
            </div>
            <button class="btn" id="recap-close">✕</button>
          </div>

          <div class="grid-3" style="margin-bottom:12px;">
            <div class="row-card" style="text-align:center;">
              <div class="row-orig">Progression 100 %</div>
              <div style="font-size:24px;font-weight:900;color:${d.deltaOverall >= 0 ? '#86efac' : '#fda4af'};">${dp}</div>
              <div class="row-orig">${String(d.fromOverall).replace('.', ',')} % → ${String(d.toOverall).replace('.', ',')} %</div>
            </div>
            <div class="row-card" style="text-align:center;">
              <div class="row-orig">Trophées débloqués</div>
              <div style="font-size:24px;font-weight:900;color:#ddd6fe;">+${(d.newTrophies || []).length} 🏆</div>
              <div class="row-orig">+${(d.newChallenges || []).length} défis</div>
            </div>
            <div class="row-card" style="text-align:center;">
              <div class="row-orig">Variation argent</div>
              <div style="font-size:20px;font-weight:900;color:var(--cyan);">${dm}</div>
              <div class="row-orig">${(d.changedLines || []).length} catégorie(s) avancée(s)</div>
            </div>
          </div>

          ${(d.newTrophies || []).length ? `
            <div class="card" style="margin-bottom:10px;border-color:rgba(167,139,250,0.5);">
              <b>🏆 Nouveaux trophées débloqués cette session :</b>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                ${d.newTrophies.map(t => `<span class="badge b-done">🏆 ${esc(t)}</span>`).join('')}
              </div>
            </div>
          ` : ''}

          ${(d.changedLines || []).length ? `
            <div class="item-list" style="max-height:200px;overflow-y:auto;margin-bottom:10px;">
              ${d.changedLines.slice(0, 8).map(l => `
                <div class="item-pill ${l.newlyDone ? 'done' : ''}">
                  <div><b>${esc(l.labelFr)}</b> ${l.newlyDone ? '<span class="badge b-done">100 % !</span>' : ''}</div>
                  <div style="font-weight:800;color:var(--cyan);">${esc(l.fromValue ?? '—')} → ${esc(l.toValue ?? '—')}${l.of != null ? ' / ' + l.of : ''}</div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="tip-box" style="margin-bottom:10px;">Sauvegarde synchronisée — tu es à jour !</div>'}

          <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
            <button class="btn" id="recap-session-btn">⏱️ Planifier ma prochaine session</button>
            <button class="btn btn-primary" id="recap-ok">🚀 C’est parti !</button>
          </div>
        </div>
      `;
      document.body.appendChild(ov);
      ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
      ov.querySelector('#recap-close').onclick = () => ov.remove();
      ov.querySelector('#recap-ok').onclick = () => ov.remove();
      ov.querySelector('#recap-session-btn').onclick = () => { ov.remove(); openSessionModal(60); };
    } catch (_) {}
  }

  function onNewSaveSynced() {
    setTimeout(() => showLatestRecap(true), 900);
  }

  return { openDuelModal, renderTimelineInto, openSessionModal, showLatestRecap, onNewSaveSynced, playSyncChime };
})();
