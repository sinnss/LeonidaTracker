// 🏆 LeonidaTracker — Module Pro Platine : Bible d'astuces 2026, Alertes Manquables, ETA restant & Stratégie 15/18 Cartes
window.LeonidaProTips = (() => {
  // Les 3 sets de cartes les plus pénibles (bateau, grottes, hélico) à éviter puisqu'il ne faut que 15 sets sur 18 !
  const SKIP_CARD_SETS = [
    'jack of hearts', 'joh', 'nine1nine', 'n1n', 'ratface', 'legends of ratface',
  ];
  const EASY_CARD_SETS = [
    'flamingos', 'vice city flamingos', 'backyard wrestling', 'bam', 'delights', 'club futbol', 'pounders',
  ];

  function classifyCardSet(teamKey, teamName) {
    const hay = `${teamKey || ''} ${teamName || ''}`.toLowerCase();
    if (SKIP_CARD_SETS.some(k => hay.includes(k))) return 'skip';
    if (EASY_CARD_SETS.some(k => hay.includes(k))) return 'easy';
    return 'normal';
  }

  function computeRank(pct) {
    const p = Number(pct || 0);
    if (p >= 100) return { title: '👑 Légende Absolue de Leonida', next: null, color: '#fbbf24' };
    if (p >= 90) return { title: '💎 Parrain de Vice City', next: '100 %', color: '#38e8ff' };
    if (p >= 75) return { title: '🔥 Boss du Crime', next: '90 %', color: '#ff5f87' };
    if (p >= 50) return { title: '🌴 Vétéran de Leonida', next: '75 %', color: '#ff9a5a' };
    if (p >= 25) return { title: '🚗 Hustler en Montée', next: '50 %', color: '#a78bfa' };
    return { title: '🏖️ Nouveau à Vice Beach', next: '25 %', color: '#94a3b8' };
  }

  // Estimate remaining hours to 100% & Platinum based on real save deficits (based on ~110h 100% / ~200h Platinum community averages)
  function estimateETA(report) {
    if (!report) return null;
    const lines = report.checklist?.lines || [];
    const byKey = {};
    for (const l of lines) byKey[l.key] = l;

    const remCount = (k, defOf) => {
      const l = byKey[k];
      if (!l || l.done) return 0;
      if (l.of != null && l.value != null) return Math.max(0, l.of - l.value);
      return Math.round(((100 - (l.percent || 0)) / 100) * defOf);
    };

    // Weighted realistic hours per remaining activity
    let h100 = 0;
    h100 += (100 - (byKey.story?.percent || 0)) * 0.35;          // ~35h main story
    h100 += remCount('optionaltasks', 30) * 0.35;
    h100 += remCount('gangs', 39) * 0.20;
    h100 += remCount('bankjobs', 10) * 0.25;
    h100 += remCount('cardsets', 15) * 0.85;                     // ~12.5h for 15 sets with interactive map
    h100 += remCount('stunts', 300) * 0.04;                      // ~12h for 300 stunts with map
    h100 += remCount('challenges', 70) * 0.28;                   // ~19h for 70 challenges
    h100 += remCount('flamingos_or_playlists_1', 100) * 0.04;
    h100 += remCount('waink', 40) * 0.06;
    h100 += remCount('underwater', 30) * 0.08;
    h100 += remCount('vehicles', 200) * 0.03;
    h100 += remCount('animals', 100) * 0.04;
    h100 += remCount('shootingranges', 12) * 0.22;
    h100 += remCount('drones', 12) * 0.18;
    h100 += remCount('bret', 15) * 0.25;

    const pct = Number(report.meta?.overallStored || 0);
    if (pct >= 100) h100 = 0;
    const h100Rounded = Math.max(0, Math.round(h100 * 10) / 10);

    // Platinum adds trophy cleanup (70->80 challenges/misc trophies/gold medals)
    const trs = report.trophies?.trophies || [];
    const manual = window.LeonidaGetManualTrophies?.() || new Set();
    const trTodo = trs.filter(t => t.state !== 'done' && !manual.has(t.id)).length;
    const hPlat = Math.round((h100Rounded + Math.max(0, trTodo - 4) * 0.55) * 10) / 10;

    return {
      hours100: h100Rounded,
      hoursPlat: Math.max(h100Rounded, hPlat),
      sessions2h: Math.ceil(h100Rounded / 2),
      rank: computeRank(pct),
    };
  }

  const PRO_GUIDES = [
    {
      cat: 'missables',
      badge: '⚠️ RÈGLES D’OR',
      tone: '#f43f5e',
      title: 'Trophée manquable, Cheats & Accessibilité',
      bullets: [
        '<b>⚠️ Seul piège Chapitre 1 (« Positive Mental Attitude ») :</b> accepte et termine la séance de méditation avec Lucia sur le balcon de Jason dès le Chapitre 1 (elle n’est plus proposée après).',
        '<b>💾 Pas de Mission Replay / Sélection de Chapitre :</b> garde 1 sauvegarde manuelle au début de chaque chapitre (tu as 15 emplacements).',
        '<b>🚫 Codes de triche (Cheats) :</b> désactivent définitivement la sauvegarde et les trophées — ne jamais les utiliser sur ta save Platine !',
        '<b>✅ Options d’accessibilité 100 % compatibles Platine :</b> activer <i>Combat simplifié</i> ou <i>Dégâts véhicules réduits</i> dans les paramètres du jeu <b>ne bloque aucun trophée</b>.',
        '<b>🔔 Notifications :</b> active toutes les notifications de progression dans <i>Paramètres > Interface</i> du jeu pour voir chaque collectible / scan en direct.',
      ],
    },
    {
      cat: 'cards',
      badge: '🃏 CARTES 15 / 18',
      tone: '#ff5f87',
      title: 'Optimiser les 480 Cartes (économise 8+ heures)',
      bullets: [
        '<b>Seulement 15 sets sur 18 requis pour le 100 %</b> (et 3 sets pour le trophée <i>Don’t Touch My Deck</i>).',
        '<b>⏭️ Les 3 sets à ZAPPER :</b> <i>Jack of Hearts Dancers</i>, <i>Nine1Nine Dancers</i> et <i>The Legends of Ratface</i> (exigent bateau, plongée en grotte, coffres ou hélico sur panneaux).',
        '<b>⚡ Les sets les plus rapides :</b> <i>B.A.M. Backyard Wrestling</i>, <i>Delights Dancers</i> (chope la carte du Starlet Motel dès le Chapitre 2 !) et <i>Vice City Flamingos</i>.',
        '<b>👁️ Mode Focus (<code>L3 + R3</code>) :</b> met en surbrillance les cartes cachées en intérieur.',
        '<b>🚕 Voyage rapide infini :</b> utilise <b>Rydeme</b> — si ton compte est suspendu, appelle <b>Paradise Taxi</b> depuis ton téléphone.',
        '<b>💵 Revente sans risque :</b> vendre tes cartes chez <i>Hamlet Pawn</i> rapporte du cash <b>sans rien enlever</b> à ton 100 %.',
      ],
    },
    {
      cat: 'flamingos',
      badge: '🦩 FLAMANTS & CASH',
      tone: '#ff9a5a',
      title: '100 Flamants de cocaïne & Revente maximale',
      bullets: [
        '<b>100 flamants sur 125 requis</b> pour le 100 % (25 de marge !).',
        '<b>🔍 Astuce du bec :</b> les vrais flamants remplis de cocaïne ont un <b>bec blanc avec la pointe noire</b> — ne tire pas sur les faux flamants pour éviter d’alerter la police !',
        '<b>💰 Double ton cash avec Tyrone :</b> garde toutes tes briques (1 à 4 demi-briques par flamant) jusqu’à débloquer <b>Tyrone</b> après ses missions — il paie <b>$1 600 / brique ($800 / demi-brique)</b>, bien plus que les receleurs classiques.',
      ],
    },
    {
      cat: 'quick',
      badge: '⚡ 4 TROPHÉES EN 5 MIN',
      tone: '#22c55e',
      title: 'Trophées rapides à débloquer dès le monde ouvert',
      bullets: [
        '<b>✈️ Voler un Jet :</b> entre par une porte de l’aéroport <b>VCIA</b> et décolle avec un avion de chasse.',
        '<b>🛡️ Voler un Tank :</b> récupère le blindé à la base <b>Mile Zero Air Station</b>.',
        '<b>🏎️ Voiture de concession :</b> brise la vitrine et pars avec la <b>Banshee bleue</b> du showroom.',
        '<b>🍸 Cocktail Vice City :</b> commande un <b>Apple Martini</b> au bar rooftop de l’<b>Ocean View</b>.',
      ],
    },
    {
      cat: 'habits',
      badge: '🐾 WAiNK, ANIMAUX & CASCADES',
      tone: '#38e8ff',
      title: 'Habitudes qui font gagner 20 heures de farm',
      bullets: [
        '<b>📱 Scanner WAiNK (200 / 557 véhicules) :</b> scanne chaque nouvelle voiture, moto, bateau ou hélico que tu croises pendant l’histoire.',
        '<b>🔭 Jumelles pour les animaux (100 / 255) :</b> il suffit d’<b>étudier</b> l’animal aux jumelles — contrairement à RDR2, <b>pas besoin de le chasser ni de le dépecer !</b>',
        '<b>🔥 300 cascades sur ~397 :</b> utilise une moto sportive améliorée (contrôle de l’assiette en l’air pour les toits) + notre carte synchronisée en mode <b>❌ À faire</b> + itinéraire optimisé (touche <code>R</code>).',
      ],
    },
  ];

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderSmartAlertBanner(report) {
    if (!report) return '';
    const ch = Number(report.meta?.chapter || 0);
    const eta = estimateETA(report);
    const alerts = [];

    if (ch > 0 && ch <= 1) {
      alerts.push('⚠️ <b>Chapitre 1 :</b> pense à faire la <b>méditation avec Lucia sur le balcon de Jason</b> (trophée <i>Positive Mental Attitude</i>, manquable après le Chap. 1 !).');
    } else if (ch === 2) {
      alerts.push('🃏 <b>Chapitre 2 :</b> n’oublie pas la carte <i>Delights Dancers</i> dans la salle de bain du bureau du <b>Starlet Motel</b> avant sa fermeture.');
    }
    const cs = report.cardSets || [];
    const doneSets = cs.filter(s => s.found >= s.total).length;
    if (cs.length && doneSets < 15) {
      alerts.push(`🃏 <b>Astuce 100 % :</b> seulement <b>15 sets sur 18</b> sont requis — zappe <i>Jack of Hearts</i>, <i>Nine1Nine</i> et <i>Ratface</i> pour gagner ~8 h !`);
    }

    return `
      <div class="card" style="margin-bottom:14px;background:linear-gradient(135deg, rgba(255,95,135,0.10), rgba(56,232,255,0.08) 60%, var(--card));border-color:rgba(56,232,255,0.28);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="badge" style="background:rgba(255,255,255,0.08);color:${eta.rank.color};border:1px solid ${eta.rank.color};font-size:12px;padding:5px 10px;">${eta.rank.title}</span>
            <span style="font-size:13px;color:var(--text);">
              ⏱️ Estimation restante : <b>~${eta.hours100} h</b> pour le 100 % (${eta.sessions2h} sessions de 2 h) • <b>~${eta.hoursPlat} h</b> pour le Platine
            </span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn" id="pro-open-hud" style="padding:5px 10px;font-size:12px;" title="Ouvrir le Mini-HUD Compagnon (Alt+H)">📌 Mini-HUD</button>
            <button class="btn" id="pro-open-bible" style="padding:5px 10px;font-size:12px;">📖 Astuces Pro</button>
          </div>
        </div>
        ${alerts.length ? `
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:#e2e8f0;">
            ${alerts.map(a => `<div>${a}</div>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderBibleSection() {
    return `
      <div class="sec-title" style="margin-top:26px;">
        <span>📖 Bible Pro Platine & Astuces Communauté (PowerPyx / PSNProfiles)</span>
      </div>
      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;">
        ${PRO_GUIDES.map(g => `
          <div class="card" style="border-left:4px solid ${g.tone};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
              <div style="font-weight:800;font-size:14.5px;">${esc(g.title)}</div>
              <span class="badge" style="background:rgba(255,255,255,0.08);color:${g.tone};font-size:10px;">${esc(g.badge)}</span>
            </div>
            <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:12.5px;line-height:1.5;color:#cbd5e1;">
              ${g.bullets.map(b => `<li>${b}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
    `;
  }

  // Floating Mini-HUD Companion (Alt+H) for 2nd monitor / PS5 gaming session
  let hudEl = null;
  function toggleMiniHUD() {
    if (hudEl && hudEl.style.display !== 'none') {
      hudEl.style.display = 'none';
      return;
    }
    const rep = window.LeonidaGetReport?.();
    if (!rep) {
      window.GTA6Tools?.toast?.('Charge une sauvegarde pour ouvrir le Mini-HUD.');
      return;
    }
    if (!hudEl) {
      hudEl = document.createElement('div');
      hudEl.id = 'leonida-mini-hud';
      hudEl.className = 'card';
      hudEl.style.cssText = 'position:fixed;left:18px;bottom:18px;width:320px;z-index:165;background:rgba(12,16,28,0.96);backdrop-filter:blur(12px);border:1px solid var(--cyan);box-shadow:0 18px 46px rgba(0,0,0,0.65);padding:14px;';
      document.body.appendChild(hudEl);
    }
    const m = rep.meta || {};
    const pct = Number(m.overallStored || 0);
    const eta = estimateETA(rep);
    const lines = (rep.checklist?.lines || []).filter(l => !l.done).sort((a, b) => (b.percent || 0) - (a.percent || 0)).slice(0, 3);

    hudEl.style.display = 'block';
    hudEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <div style="font-weight:900;font-size:13.5px;color:var(--cyan);">📌 Mini-HUD Session PS5</div>
        <button class="btn" id="hud-close" style="padding:2px 7px;font-size:11px;">✕</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">
        <span style="font-size:24px;font-weight:900;">${pct.toFixed(2).replace('.', ',')} %</span>
        <span style="font-size:11.5px;color:var(--muted);">ETA 100 % : ~${eta.hours100} h</span>
      </div>
      <div class="bar" style="margin-bottom:10px;"><div class="bar-fill" style="width:${pct}%"></div></div>
      <div style="font-size:11px;font-weight:800;color:var(--muted);margin-bottom:5px;">PROCHAINS OBJECTIFS PRESQUE FINIS :</div>
      <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;">
        ${lines.map(l => `
          <div style="display:flex;justify-content:space-between;font-size:12px;padding:5px 8px;border-radius:7px;background:var(--card-2);">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:195px;">${esc(l.labelFr)}</span>
            <b style="color:var(--pink);">${l.of != null ? `${l.value}/${l.of}` : Math.round(l.percent || 0) + '%'}</b>
          </div>
        `).join('')}
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-primary" id="hud-nearest" style="flex:1;padding:6px;font-size:11.5px;">🎯 Point proche</button>
        <button class="btn" id="hud-timer" style="flex:1;padding:6px;font-size:11.5px;">⏱️ Chrono</button>
        <button class="btn" id="hud-coach" style="padding:6px 9px;font-size:11.5px;">🤖</button>
      </div>
    `;
    hudEl.querySelector('#hud-close').onclick = () => { hudEl.style.display = 'none'; };
    hudEl.querySelector('#hud-nearest').onclick = () => {
      window.LeonidaGoTab?.('map');
      setTimeout(() => window.LeonidaMap?.focusNearest?.(), 300);
    };
    hudEl.querySelector('#hud-timer').onclick = () => window.TrackerTools?.toggleTimer?.();
    hudEl.querySelector('#hud-coach').onclick = () => window.LeonidaCoach?.open?.();
  }

  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      toggleMiniHUD();
    }
  });

  return { classifyCardSet, computeRank, estimateETA, PRO_GUIDES, renderSmartAlertBanner, renderBibleSection, toggleMiniHUD };
})();
