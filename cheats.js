// 🎮 LeonidaTracker — 62 Codes de Triche PS5 (synchronisés avec ta save) + Secrets & Guides des 5 797 points de la Carte
window.LeonidaCheats = (() => {
  let catFilter = 'all'; // 'all' | 'player' | 'weapons' | 'vehicles' | 'world' | 'filters'
  let unlockFilter = 'all'; // 'all' | 'unlocked' | 'locked'
  let search = '';

  const ARROWS = { UP: '⬆️', DOWN: '⬇️', LEFT: '⬅️', RIGHT: '➡️' };

  const CAT_LABELS = {
    all: '🌟 Tous (62)',
    player: '👤 Joueur & Cash',
    weapons: '🔫 Armes & Combat',
    vehicles: '🚗 Véhicules (Spawn)',
    world: '🌤️ Temps & Météo',
    filters: '🎨 Filtres Visuels',
  };

  const SECRETS_GUIDES = [
    {
      cat: 'wyman', icon: '🔧', title: 'Casse de Wyman & Voitures Classiques (16 épaves)',
      tag: 'Ultimate Edition',
      desc: 'Après la mission « Thrillbillies » (Chap. 2), attends le SMS de Wyman. Scanne les pièces d’épaves à travers Leonida avec l’appli WAiNK, paie la restauration via BuckMe et récupère les véhicules restaurés (jusqu’à la rare ’72 Deviant). Enregistre-les vite au Pay ’n’ Spray ou au garage !',
    },
    {
      cat: 'doubloons', icon: '🪙', title: '99 Doublons d’or (Trésors d’épaves)',
      tag: 'Sync PS5 ✅',
      desc: 'Dispersés dans les épaves sous-marines et sur les côtes (Port Gellhorn → Keys). Équipe la combinaison de plongée (missions Kenton, Chap. 1) + le Détecteur de métaux pour le sable. Revends-les à Kenton Rees (Key Lento) pour un max de cash.',
    },
    {
      cat: 'meteorites', icon: '☄️', title: '305 Météorites (Roches lumineuses)',
      tag: 'Nuit uniquement',
      desc: 'Issues de l’impact de Mount Kalaga. Elles n’apparaissent et ne brillent en rose/violet QUE LA NUIT (dors dans une planque pour passer la journée). Non requises pour le 100 %, mais rapportent un bon cash rapide chez les prêteurs sur gages.',
    },
    {
      cat: 'easter-eggs', icon: '👽', title: '63 Easter Eggs & Mystères de Leonida',
      tag: 'Trophée lié',
      desc: 'Événements étranges, portails Vice City, références secrètes et lieux surnaturels. Découvrir un événement étrange débloque aussi le trophée « The Truth is Out There » !',
    },
    {
      cat: 'standouts', icon: '🏎️', title: '55 Véhicules Rares & Spéciaux (Standouts)',
      tag: 'Compendium',
      desc: 'Véhicules uniques garés à des emplacements fixes (supercars, classiques rares, custom). Idéal pour remplir vite les 200 véhicules WAiNK du 100 % et enrichir ton garage !',
    },
    {
      cat: 'safes', icon: '🔐', title: '373 Coffres-forts & 168 DAB tractables',
      tag: 'Cash facile',
      desc: 'Ouvre les calques « Coffres-forts » et « DAB tractables » pour trouver rapidement des coffres et distributeurs à arracher/braquer partout dans Leonida.',
    },
    {
      cat: 'street-art', icon: '🎨', title: '112 Geographies of Trash & 5 Fresques 1010',
      tag: 'Collectibles',
      desc: 'Street art caché dans Vice City et les comtés alentour + les 5 grandes fresques murales 1010.',
    },
    {
      cat: 'scoops', icon: '📦', title: '309 Scoop Containers, 20 Labos & 9 Effigies de Kirk',
      tag: 'Exploration',
      desc: 'Tous cartographiés sur notre carte vectorielle (5 797 points au total, 76 calques activables).',
    },
  ];

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderView(report) {
    const ch = report?.cheats || { total: 0, unlocked: 0, storyUnlocked: false, items: [] };
    const items = ch.items || [];
    const q = search.trim().toLowerCase();
    const filtered = items.filter(c => {
      if (catFilter !== 'all' && c.category !== catFilter) return false;
      if (unlockFilter === 'unlocked' && !c.unlocked) return false;
      if (unlockFilter === 'locked' && c.unlocked) return false;
      if (q && !`${c.name} ${c.effect} ${c.condition}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const pct = ch.total ? Math.round((ch.unlocked / ch.total) * 100) : 0;

    return `
      <div class="card" style="margin-bottom:14px;border-color:#f43f5e;background:linear-gradient(135deg, rgba(244,63,94,0.14), var(--card) 60%);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:18px;font-weight:900;">🎮 62 Codes de Triche GTA VI — Synchronisés avec ta PS5</div>
            <div style="font-size:13px;color:#fecdd3;margin-top:4px;">
              <b>⚠️ ATTENTION TROPHÉES :</b> activer un code de triche <b>désactive la sauvegarde et les trophées</b> pour la session. Fais toujours une <b>sauvegarde manuelle avant</b> de t’amuser avec !
            </div>
            <div style="font-size:12.5px;color:#e2e8f0;margin-top:8px;padding:8px 11px;border-radius:9px;background:rgba(0,0,0,0.30);display:inline-block;">
              <b>🕹️ Comment saisir un code sur PS5 (après l’histoire) :</b>
              Appuie sur <b>⬆️ Haut</b> (téléphone) → maintiens <b>L1 + R1</b> → saisis la séquence sur la <b>croix directionnelle</b>.
            </div>
          </div>
          <div style="text-align:right;min-width:170px;">
            <div style="font-size:26px;font-weight:900;color:var(--cyan);">${ch.unlocked} / ${ch.total}</div>
            <div style="font-size:11.5px;color:var(--muted);">Codes débloqués (${pct} %)</div>
            <span class="badge ${ch.storyUnlocked ? 'b-done' : 'b-prog'}" style="margin-top:5px;">
              ${ch.storyUnlocked ? '✅ Histoire terminée (activables)' : '🔒 Finis l’histoire pour les activer'}
            </span>
          </div>
        </div>
        <div class="bar" style="margin-top:10px;"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <div class="sub-tabs" style="margin:0;">
          ${Object.entries(CAT_LABELS).map(([k, lbl]) => `<button class="pill ${catFilter === k ? 'active' : ''}" data-ch-cat="${k}">${lbl}</button>`).join('')}
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button class="pill ${unlockFilter === 'all' ? 'active' : ''}" data-ch-st="all">Tous</button>
          <button class="pill ${unlockFilter === 'unlocked' ? 'active' : ''}" data-ch-st="unlocked">✅ Débloqués (${ch.unlocked})</button>
          <button class="pill ${unlockFilter === 'locked' ? 'active' : ''}" data-ch-st="locked">🔒 À débloquer (${Math.max(0, ch.total - ch.unlocked)})</button>
          <input type="search" id="cheat-search" placeholder="Chercher un cheat (Tank, $250k, Super Jump…)" value="${esc(search)}" style="min-width:220px;" />
        </div>
      </div>

      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:10px;margin-bottom:24px;">
        ${filtered.map((c, idx) => {
          const arrows = (c.buttons || []).map(b => `<span class="cheat-key">${ARROWS[b] || b}</span>`).join('');
          const rawCombo = (c.buttons || []).map(b => ARROWS[b] || b).join(' ');
          return `
            <div class="row-card ${c.unlocked ? 'is-done' : ''}" style="padding:12px 14px;">
              <div class="row-top">
                <div>
                  <div class="row-title">${esc(c.name)}</div>
                  <div class="item-desc" style="color:var(--text);margin-top:2px;">${esc(c.effect)}</div>
                </div>
                <span class="badge ${c.unlocked ? 'b-done' : 'b-todo'}">${c.unlocked ? '✅ Débloqué' : '🔒 Verrouillé'}</span>
              </div>
              <div style="margin:8px 0 6px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                ${arrows}
                <button class="btn" data-copy-cheat="${esc(c.name + ' : ' + rawCombo)}" style="margin-left:auto;padding:3px 8px;font-size:11px;" title="Copier la combinaison">📋</button>
              </div>
              <div style="font-size:11.5px;color:#fde68a;">
                <b>🔓 Comment débloquer :</b> ${esc(c.condition || 'Terminer l’histoire principale')}
              </div>
            </div>
          `;
        }).join('') || '<div class="empty">Aucun code trouvé avec ce filtre.</div>'}
      </div>

      <div class="sec-title">
        <span>🔮 Secrets, Easter Eggs & Tous les Calques de la Carte (76 calques • 5 797 points)</span>
        <button class="btn btn-primary" data-openmap-preset="all" style="padding:6px 12px;font-size:12px;">🗺️ Voir tous les points sur la Carte</button>
      </div>
      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;">
        ${SECRETS_GUIDES.map(g => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <div style="font-weight:800;font-size:14px;">${g.icon} ${esc(g.title)}</div>
              <span class="badge b-info" style="font-size:10px;">${esc(g.tag)}</span>
            </div>
            <div style="font-size:12.5px;color:#cbd5e1;line-height:1.5;margin-bottom:10px;">${esc(g.desc)}</div>
            <button class="map-link-btn" data-openmap="${esc(g.cat)}" style="margin:0;">📍 Afficher sur la Carte de Leonida</button>
          </div>
        `).join('')}
      </div>
    `;
  }

  function bind(rerender) {
    document.querySelectorAll('[data-ch-cat]').forEach(b => {
      b.onclick = () => { catFilter = b.dataset.chCat; rerender(); };
    });
    document.querySelectorAll('[data-ch-st]').forEach(b => {
      b.onclick = () => { unlockFilter = b.dataset.chSt; rerender(); };
    });
    const inp = document.getElementById('cheat-search');
    if (inp) {
      inp.oninput = (e) => {
        search = e.target.value;
        const pos = e.target.selectionStart;
        rerender();
        const nxt = document.getElementById('cheat-search');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      };
    }
    document.querySelectorAll('[data-copy-cheat]').forEach(b => {
      b.onclick = () => {
        navigator.clipboard?.writeText(b.dataset.copyCheat).then(() => window.GTA6Tools?.toast?.('📋 Code de triche copié !'));
      };
    });
    document.querySelectorAll('[data-openmap-preset]').forEach(b => {
      b.onclick = () => {
        window.LeonidaGoTab?.('map');
        setTimeout(() => window.LeonidaMap?.applyPreset?.(b.dataset.openmapPreset), 250);
      };
    });
  }

  return { renderView, bind };
})();
