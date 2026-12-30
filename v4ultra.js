// LeonidaTracker v4.0.0 ULTRA PRO MAX MEGALODON ++
// 1) Mega Analytics Lab (SVG 6-Pillar Mastery Radar, Grade S+/A/B, Hidden Quick Wins, Economy & Crime)
// 2) Zone Hunter (Nettoyage Quartier par Quartier sur 12 secteurs de Leonida + Tournée locale sur Carte PS5)
// 3) Simulateur Interactif « Route vers le 100 % » (ROI %/heure en direct)
// 4) Arsenal Légendaire (42 armes uniques / Standout de GTA VI)
// 5) Studio Carte Profil HD (Discord 16:9 & Story TikTok/Insta 9:16, 3 thèmes néon, 0 donnée privée)
// 6) Mode Compagnon 2e Écran (Carte PS5 plein cadre + HUD Tactique Trophées/Session/Chrono)
// 7) Mode Stream / Confidentialité 1-clic

window.LeonidaV4 = (() => {
  const S = {
    subTab: 'analytics', // 'analytics' | 'zones' | 'simulator' | 'arsenal' | 'studio'
    analytics: null,
    zones: null,
    simSelected: new Set(),
    arsenalFilter: 'all', // 'all' | 'story' | 'world'
    arsenalSearch: '',
    studioFormat: '16:9', // '16:9' | '9:16'
    studioTheme: 'vice',  // 'vice' | 'cyber' | 'gold'
    studioPseudo: localStorage.getItem('leonida-duel-pseudo-v1') || 'Chasseur Leonida',
    studioTagline: 'En route vers le 100 % & Platine GTA VI',
    streamMode: localStorage.getItem('leonida-stream-mode-v1') === '1',
    companionOpen: false,
    companionTimerId: null,
    companionSec: 0,
    companionRunning: false,
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmtPct = (n) => (n == null ? '0,00 %' : Number(n).toFixed(2).replace('.', ',') + ' %');
  const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('fr-FR'));
  const fmtMoney = (n) => (n == null ? '—' : '$' + Math.round(Number(n)).toLocaleString('fr-FR'));

  // =========================================================================
  // STREAM / PRIVACY MODE
  // =========================================================================
  function applyStreamMode() {
    document.body.classList.toggle('privacy-mode', S.streamMode);
    const btn = document.getElementById('stream-top-btn');
    if (btn) {
      btn.classList.toggle('btn-primary', S.streamMode);
      btn.textContent = S.streamMode ? '📺 Stream ON' : '📺 Stream';
    }
  }
  function toggleStreamMode() {
    S.streamMode = !S.streamMode;
    try { localStorage.setItem('leonida-stream-mode-v1', S.streamMode ? '1' : '0'); } catch (_) {}
    applyStreamMode();
    window.GTA6Tools?.toast?.(S.streamMode ? '📺 Mode Stream activé : infos perso floutées !' : 'Mode Stream désactivé.');
  }

  // =========================================================================
  // SVG 6-PILLAR MASTERY RADAR
  // =========================================================================
  function renderRadarSvg(pillars) {
    const cx = 155, cy = 145, maxR = 96;
    const n = pillars.length || 6;
    const pt = (i, r) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
    };
    const rings = [0.25, 0.5, 0.75, 1.0].map(f => {
      const pts = Array.from({ length: n }, (_, i) => pt(i, maxR * f).map(v => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="1" />`;
    }).join('');
    const axes = pillars.map((_, i) => {
      const [x, y] = pt(i, maxR);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-width="1" />`;
    }).join('');
    const dataPts = pillars.map((p, i) => pt(i, maxR * Math.max(0.06, Math.min(1, (p.pct || 0) / 100))).map(v => v.toFixed(1)).join(',')).join(' ');
    const dots = pillars.map((p, i) => {
      const [x, y] = pt(i, maxR * Math.max(0.06, Math.min(1, (p.pct || 0) / 100)));
      const [lx, ly] = pt(i, maxR + 24);
      return `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#38e8ff" stroke="#090b12" stroke-width="1.5" />
        <text x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="800">${esc(p.icon)} ${esc(p.label)}</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="middle" fill="#38e8ff" font-size="10.5" font-weight="800">${p.pct}%</text>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 310 290" style="width:100%;max-width:320px;height:auto;display:block;margin:0 auto;">
        <defs>
          <linearGradient id="v4-rad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="rgba(255,95,135,0.45)" />
            <stop offset="100%" stop-color="rgba(56,232,255,0.45)" />
          </linearGradient>
        </defs>
        ${rings}
        ${axes}
        <polygon points="${dataPts}" fill="url(#v4-rad)" stroke="#38e8ff" stroke-width="2.2" />
        ${dots}
      </svg>
    `;
  }

  // =========================================================================
  // STUDIO CARTE PROFIL HD (16:9 DISCORD & 9:16 STORY)
  // =========================================================================
  function drawProfileCardCanvas(canvas, report, analytics) {
    if (!canvas || !report) return;
    const isStory = S.studioFormat === '9:16';
    const W = isStory ? 1080 : 1200;
    const H = isStory ? 1920 : 675;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const themes = {
      vice:  { bg1: '#14081d', bg2: '#091529', a1: '#ff5f87', a2: '#ff9a5a', a3: '#38e8ff' },
      cyber: { bg1: '#050b18', bg2: '#0b2239', a1: '#38e8ff', a2: '#a78bfa', a3: '#22c55e' },
      gold:  { bg1: '#171108', bg2: '#1a1625', a1: '#facc15', a2: '#f97316', a3: '#fde047' },
    };
    const th = themes[S.studioTheme] || themes.vice;

    // Background gradient + Vice grid accents
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, th.bg1);
    g.addColorStop(1, th.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle neon blobs
    const blob = (x, y, r, col) => {
      const rg = ctx.createRadialGradient(x, y, 10, x, y, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    blob(W * 0.15, H * 0.18, W * 0.45, th.a1 + '30');
    blob(W * 0.88, H * 0.82, W * 0.45, th.a3 + '28');

    // Outer neon frame
    ctx.strokeStyle = th.a1 + '66';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    const pct = Number(report.meta?.overallStored || 0);
    const trDone = analytics?.trophiesDone ?? 0;
    const trTot = analytics?.trophiesTotal ?? 55;
    const grade = analytics?.grade || 'A';
    const pillars = analytics?.pillars || [];
    const money = report.meta?.totalMoney ?? 0;
    const chDone = report.challenges?.done ?? 0;
    const stDone = report.stunts?.uniqueTotal ?? 0;
    const gnDone = report.gangs?.checklist?.value ?? 0;

    if (!isStory) {
      // 16:9 DISCORD BANNER LAYOUT (1200x675)
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px Segoe UI, sans-serif';
      ctx.fillText(S.studioPseudo || 'Chasseur Leonida', 64, 106);

      ctx.fillStyle = th.a3;
      ctx.font = '700 21px Segoe UI, sans-serif';
      ctx.fillText(S.studioTagline || 'GTA VI • LeonidaTracker v4.0', 64, 142);

      // Grade pill top right
      ctx.fillStyle = th.a1 + '28';
      ctx.fillRect(W - 210, 54, 146, 86);
      ctx.strokeStyle = th.a1;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(W - 210, 54, 146, 86);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 15px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RANG GLOBAL', W - 137, 80);
      ctx.fillStyle = th.a1;
      ctx.font = '900 44px Segoe UI, sans-serif';
      ctx.fillText(grade, W - 137, 127);
      ctx.textAlign = 'left';

      // Giant % Ring on left
      const rcx = 220, rcy = 365, rr = 132;
      ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 22; ctx.stroke();
      const rgRing = ctx.createLinearGradient(rcx - rr, rcy - rr, rcx + rr, rcy + rr);
      rgRing.addColorStop(0, th.a1); rgRing.addColorStop(0.5, th.a2); rgRing.addColorStop(1, th.a3);
      ctx.beginPath(); ctx.arc(rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pct / 100));
      ctx.strokeStyle = rgRing; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 50px Segoe UI, sans-serif';
      ctx.fillText(pct.toFixed(2).replace('.', ',') + '%', rcx, rcy + 10);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 18px Segoe UI, sans-serif';
      ctx.fillText('COMPLÉTION 100 %', rcx, rcy + 44);
      ctx.textAlign = 'left';

      // Right stats cards
      const stats = [
        ['🏆 TROPHÉES PS5', `${trDone} / ${trTot}`, th.a3],
        ['💰 FORTUNE TOTALE', fmtMoney(money), '#86efac'],
        ['🎯 DÉFIS VALIDÉS', `${chDone} / 80`, th.a2],
        ['🔫 PLANQUES GANGS', `${gnDone} / 39`, th.a1],
      ];
      stats.forEach((st, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const bx = 420 + col * 365, by = 195 + row * 124;
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(bx, by, 345, 106);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, 345, 106);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 16px Segoe UI, sans-serif';
        ctx.fillText(st[0], bx + 20, by + 34);
        ctx.fillStyle = st[2];
        ctx.font = '900 34px Segoe UI, sans-serif';
        ctx.fillText(st[1], bx + 20, by + 80);
      });

      // 6-pillar mini bars at bottom right
      pillars.forEach((p, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const bx = 420 + col * 244, by = 468 + row * 68;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '700 15px Segoe UI, sans-serif';
        ctx.fillText(`${p.label} — ${p.pct}%`, bx, by);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(bx, by + 10, 224, 14);
        ctx.fillStyle = p.pct >= 100 ? '#22c55e' : th.a3;
        ctx.fillRect(bx, by + 10, 224 * Math.min(1, p.pct / 100), 14);
      });

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 15px Segoe UI, sans-serif';
      ctx.fillText('LeonidaTracker v4.0 • GTA VI PS5 (0 donnée privée)', 64, H - 46);
      ctx.textAlign = 'right';
      ctx.fillText(new Date().toLocaleDateString('fr-FR'), W - 64, H - 46);
      ctx.textAlign = 'left';
    } else {
      // 9:16 STORY INSTA / TIKTOK LAYOUT (1080x1920)
      ctx.textAlign = 'center';
      ctx.fillStyle = th.a3;
      ctx.font = '800 30px Segoe UI, sans-serif';
      ctx.fillText('GTA VI • LEONIDA TRACKER v4.0', W / 2, 120);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 68px Segoe UI, sans-serif';
      ctx.fillText(S.studioPseudo || 'Chasseur Leonida', W / 2, 210);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 28px Segoe UI, sans-serif';
      ctx.fillText(S.studioTagline || 'En route vers le Platine', W / 2, 262);

      // Giant Ring centered
      const rcx = W / 2, rcy = 580, rr = 220;
      ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 34; ctx.stroke();
      const rgRing = ctx.createLinearGradient(rcx - rr, rcy - rr, rcx + rr, rcy + rr);
      rgRing.addColorStop(0, th.a1); rgRing.addColorStop(0.5, th.a2); rgRing.addColorStop(1, th.a3);
      ctx.beginPath(); ctx.arc(rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pct / 100));
      ctx.strokeStyle = rgRing; ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 84px Segoe UI, sans-serif';
      ctx.fillText(pct.toFixed(2).replace('.', ',') + '%', rcx, rcy + 14);
      ctx.fillStyle = th.a1;
      ctx.font = '900 38px Segoe UI, sans-serif';
      ctx.fillText(`RANG ${grade}`, rcx, rcy + 78);

      // 4 Big KPI blocks
      const kpis = [
        ['🏆 TROPHÉES PS5', `${trDone} / ${trTot}`, th.a3],
        ['💰 FORTUNE TOTALE', fmtMoney(money), '#86efac'],
        ['🎯 DÉFIS', `${chDone} / 80`, th.a2],
        ['🚀 CASCADES', `${stDone} / 300`, th.a1],
      ];
      ctx.textAlign = 'left';
      kpis.forEach((k, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const bx = 76 + col * 476, by = 890 + row * 180;
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(bx, by, 452, 154);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, 452, 154);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 24px Segoe UI, sans-serif';
        ctx.fillText(k[0], bx + 28, by + 50);
        ctx.fillStyle = k[2];
        ctx.font = '900 50px Segoe UI, sans-serif';
        ctx.fillText(k[1], bx + 28, by + 118);
      });

      // 6 pillar bars full width
      pillars.forEach((p, i) => {
        const by = 1300 + i * 82;
        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 26px Segoe UI, sans-serif';
        ctx.fillText(`${p.label}`, 82, by);
        ctx.textAlign = 'right';
        ctx.fillStyle = th.a3;
        ctx.fillText(`${p.pct} %`, W - 82, by);
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(82, by + 14, W - 164, 22);
        ctx.fillStyle = p.pct >= 100 ? '#22c55e' : th.a1;
        ctx.fillRect(82, by + 14, (W - 164) * Math.min(1, p.pct / 100), 22);
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 24px Segoe UI, sans-serif';
      ctx.fillText(`Généré le ${new Date().toLocaleDateString('fr-FR')} • 0 donnée privée`, W / 2, H - 72);
      ctx.textAlign = 'left';
    }
  }

  // =========================================================================
  // MAIN LABO v4.0 TAB VIEW
  // =========================================================================
  function renderView() {
    return `
      <div class="card" style="margin-bottom:14px;border-color:rgba(56,232,255,0.45);background:linear-gradient(135deg,rgba(255,95,135,0.14),rgba(56,232,255,0.12) 55%,var(--card));">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:20px;font-weight:900;">🚀 Labo v4.0 — ULTRA PRO MAX MEGALODON ++</div>
            <div style="font-size:12.5px;color:var(--muted);margin-top:2px;">Analyses profondes, Nettoyage Quartier par Quartier, Simulateur 100 %, Arsenal Légendaire & Studio Profil HD.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="v4-open-companion">🖥️ Mode Compagnon 2e Écran</button>
          </div>
        </div>
      </div>

      <div class="sub-tabs" style="margin-bottom:14px;">
        <button class="pill ${S.subTab === 'analytics' ? 'active' : ''}" data-v4tab="analytics">🔬 Mega Analytics & Radar</button>
        <button class="pill ${S.subTab === 'zones' ? 'active' : ''}" data-v4tab="zones">🧭 Zone Hunter (12 Quartiers)</button>
        <button class="pill ${S.subTab === 'simulator' ? 'active' : ''}" data-v4tab="simulator">🧮 Simulateur 100 %</button>
        <button class="pill ${S.subTab === 'arsenal' ? 'active' : ''}" data-v4tab="arsenal">🔫 Arsenal Légendaire (42)</button>
        <button class="pill ${S.subTab === 'studio' ? 'active' : ''}" data-v4tab="studio">📸 Studio Carte Profil (16:9 & Story)</button>
      </div>
      <div id="v4-host"><div class="loading">Chargement du Labo v4.0…</div></div>
    `;
  }

  async function mount(report) {
    const host = document.getElementById('v4-host');
    if (!host || !report) return;
    const idx = window.LeonidaGetSaveIndex?.() ?? 0;

    const compBtn = document.getElementById('v4-open-companion');
    if (compBtn) compBtn.onclick = () => openCompanionMode();

    document.querySelectorAll('[data-v4tab]').forEach(btn => {
      btn.onclick = () => {
        S.subTab = btn.dataset.v4tab;
        document.querySelectorAll('[data-v4tab]').forEach(b => b.classList.toggle('active', b.dataset.v4tab === S.subTab));
        renderSubTab(host, report);
      };
    });

    try {
      const [aRes, zRes] = await Promise.all([
        fetch(`/api/deep-analytics?index=${encodeURIComponent(idx)}`),
        fetch(`/api/zones?index=${encodeURIComponent(idx)}`),
      ]);
      S.analytics = await aRes.json();
      S.zones = await zRes.json();
    } catch (e) {
      host.innerHTML = `<div class="tip-box">Erreur chargement Labo v4.0 : ${esc(e.message)}</div>`;
      return;
    }
    renderSubTab(host, report);
  }

  function renderSubTab(host, report) {
    if (!host) return;
    const an = S.analytics || {};
    const zn = S.zones || {};

    if (S.subTab === 'analytics') {
      const eco = an.economy || {};
      const wins = an.hiddenQuickWins || [];
      host.innerHTML = `
        <div class="grid-2" style="margin-bottom:16px;">
          <div class="card" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">
            <div style="display:flex;gap:14px;align-items:center;margin-bottom:10px;">
              <div style="width:74px;height:74px;border-radius:16px;background:linear-gradient(135deg,var(--pink),var(--cyan));display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:900;color:#06111a;box-shadow:0 0 24px rgba(56,232,255,0.4);">${esc(an.grade || 'A')}</div>
              <div style="text-align:left;">
                <div style="font-size:13px;color:var(--muted);font-weight:700;">RANG DE MAÎTRISE LEONIDA</div>
                <div style="font-size:24px;font-weight:900;">${an.compositeScore || 0} / 100 pts</div>
                <div style="font-size:12px;color:var(--cyan);">⏱️ Temps estimé restant jusqu’au 100 % : <b>~${an.estHoursTo100 || 0} h</b></div>
              </div>
            </div>
            ${renderRadarSvg(an.pillars || [])}
          </div>

          <div class="card">
            <div style="font-size:16px;font-weight:900;margin-bottom:10px;">💰 Bilan Économique, Crime & Flotte</div>
            <div class="grid-2" style="gap:8px;">
              <div class="row-card"><div class="row-orig">Fortune totale</div><div style="font-size:20px;font-weight:900;color:#86efac;">${fmtMoney(eco.totalMoney)}</div></div>
              <div class="row-card"><div class="row-orig">Total recelé / blanchi</div><div style="font-size:20px;font-weight:900;color:var(--cyan);">${fmtMoney(eco.fencingTotal)}</div></div>
              <div class="row-card"><div class="row-orig">Butin volé aux gangs</div><div style="font-size:19px;font-weight:900;color:#fda4af;">${fmtMoney(eco.gangLoot)}</div></div>
              <div class="row-card"><div class="row-orig">Membres de gangs éliminés</div><div style="font-size:19px;font-weight:900;">${fmtNum(eco.gangKills)} 💀</div></div>
              <div class="row-card"><div class="row-orig">Garages possédés</div><div style="font-size:19px;font-weight:900;color:#fde68a;">${eco.propertiesOwned} / 16 🏠</div></div>
              <div class="row-card"><div class="row-orig">Flotte de véhicules</div><div style="font-size:19px;font-weight:900;">${eco.vehiclesCount} (${eco.vehiclesModded} moddés)</div></div>
            </div>
            <div class="tip-box" style="margin-top:10px;">
              <b>📊 Piliers les plus rentables à monter :</b>
              ${[...(an.pillars || [])].sort((a, b) => a.pct - b.pct).slice(0, 2).map(p => `<b>${p.icon} ${esc(p.label)} (${p.pct}%)</b>`).join(' & ')} sont tes 2 plus grosses marges de progression !
            </div>
          </div>
        </div>

        <div class="sec-title"><span>🎯 Détecteur de « Quick Wins cachés » sur ta save (${wins.length})</span></div>
        <div class="grid-2">
          ${wins.map((w, i) => `
            <div class="row-card" style="border-left:3px solid ${w.kind === 'gang' ? '#f59e0b' : (w.kind === 'cards' ? '#a78bfa' : '#38e8ff')};">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div>
                  <div style="font-weight:800;font-size:14px;">${w.icon} ${esc(w.title)}</div>
                  <div style="font-size:12px;color:var(--muted);margin-top:3px;">${esc(w.detail)}</div>
                </div>
                <button class="map-link-btn" style="margin:0;" data-v4win="${i}">📍 Y aller</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      host.querySelectorAll('[data-v4win]').forEach(btn => {
        btn.onclick = () => {
          const w = wins[Number(btn.dataset.v4win)];
          if (!w) return;
          if (w.actionType === 'map_place') {
            window.LeonidaMap?.focusCategory?.(w.cat || 'operations');
            window.LeonidaGoTab?.('map');
            setTimeout(() => window.LeonidaMap?.jumpToPlace?.(w.actionVal), 260);
          } else if (w.actionType === 'map_cat') {
            window.LeonidaMap?.focusCategory?.(w.actionVal);
            window.LeonidaGoTab?.('map');
          } else {
            window.LeonidaGoTab?.(w.actionVal);
          }
        };
      });
      return;
    }

    if (S.subTab === 'zones') {
      const zlist = zn.zones || [];
      host.innerHTML = `
        <div class="tip-box" style="margin-bottom:12px;">
          <b>🧭 Zone Hunter :</b> nettoie Leonida <b>quartier par quartier</b> ! Chaque carte compte tous les objectifs synchronisés avec ta save PS5 dans ce secteur (gangs, cartes, cascades, paniers, banques, commerces, stands de tir…).
        </div>
        <div class="grid-3">
          ${zlist.map((z, zi) => `
            <div class="row-card ${z.remaining === 0 ? 'is-done' : ''}" style="border-left:3px solid ${z.percent >= 80 ? '#22c55e' : (z.percent >= 40 ? '#38e8ff' : '#ff5f87')};">
              <div class="row-top">
                <div>
                  <div class="row-title">${z.icon} ${esc(z.name)}</div>
                  <div class="row-orig">${esc(z.desc)}</div>
                </div>
                <span class="badge ${z.remaining === 0 ? 'b-done' : 'b-info'}">${z.percent} %</span>
              </div>
              <div class="bar"><div class="bar-fill ${z.remaining === 0 ? 'done' : ''}" style="width:${z.percent}%"></div></div>
              <div class="row-meta" style="margin-bottom:8px;">
                <span><b>${z.done} / ${z.total}</b> faits</span>
                <span>${z.remaining === 0 ? '✅ Secteur nettoyé !' : `Reste <b>${z.remaining}</b>`}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px;">
                ${(z.byCat || []).filter(c => c.done < c.total).slice(0, 4).map(c => `<span class="badge b-muted" style="font-size:10.5px;">${esc(c.label)} : ${c.done}/${c.total}</span>`).join('')}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn" style="flex:1;font-size:11.5px;padding:6px 8px;" data-zfocus="${zi}">🗺️ Centrer</button>
                ${z.todoPins?.length ? `<button class="btn btn-primary" style="flex:1;font-size:11.5px;padding:6px 8px;" data-ztour="${zi}">🧭 Tournée (${Math.min(10, z.todoPins.length)})</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      `;
      host.querySelectorAll('[data-zfocus]').forEach(btn => {
        btn.onclick = () => {
          const z = zlist[Number(btn.dataset.zfocus)];
          if (!z) return;
          window.LeonidaGoTab?.('map');
          setTimeout(() => window.LeonidaMap?.focusXY?.(z.x, z.y, null), 260);
        };
      });
      host.querySelectorAll('[data-ztour]').forEach(btn => {
        btn.onclick = () => {
          const z = zlist[Number(btn.dataset.ztour)];
          if (!z) return;
          window.LeonidaGoTab?.('map');
          setTimeout(() => window.LeonidaMap?.startCustomZoneTour?.(z), 280);
        };
      });
      return;
    }

    if (S.subTab === 'simulator') {
      const simLines = an.simulatorLines || [];
      const validSimKeys = new Set(simLines.map(l => l.key));
      for (const k of [...S.simSelected]) {
        if (!validSimKeys.has(k)) S.simSelected.delete(k);
      }
      const basePct = Number(an.overall || 0);
      const addedPct = simLines.filter(l => S.simSelected.has(l.key)).reduce((a, l) => a + l.gainPct, 0);
      const addedHrs = simLines.filter(l => S.simSelected.has(l.key)).reduce((a, l) => a + l.estHours, 0);
      const projPct = Math.min(100, basePct + addedPct);

      host.innerHTML = `
        <div class="card" style="margin-bottom:14px;border-color:#22c55e;background:linear-gradient(135deg,rgba(34,197,94,0.14),var(--card) 60%);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
            <div>
              <div style="font-size:14px;color:var(--muted);font-weight:700;">PROJECTION EN DIRECT DE TON 100 %</div>
              <div style="font-size:30px;font-weight:900;">
                ${fmtPct(basePct)} <span style="color:var(--muted);">→</span> <span style="color:#86efac;">${fmtPct(projPct)}</span>
                ${addedPct > 0 ? `<span class="badge b-done" style="font-size:13px;vertical-align:middle;margin-left:6px;">+${addedPct.toFixed(2).replace('.', ',')} %</span>` : ''}
              </div>
              <div style="font-size:12.5px;color:var(--cyan);">⏱️ Temps estimé pour les ${S.simSelected.size} ligne(s) cochée(s) : <b>~${addedHrs.toFixed(1).replace('.', ',')} h</b></div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="sim-fast10">⚡ Route Express (+10 %)</button>
              <button class="btn" id="sim-all">🏆 Tout cocher (100 %)</button>
              <button class="btn" id="sim-clear">↺ Effacer</button>
            </div>
          </div>
          <div class="bar" style="height:12px;"><div class="bar-fill ${projPct >= 99.9 ? 'done' : ''}" style="width:${projPct}%"></div></div>
        </div>

        <div class="item-list">
          ${simLines.map(l => {
            const on = S.simSelected.has(l.key);
            return `
              <label class="item-pill ${on ? 'done' : ''}" style="cursor:pointer;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <input type="checkbox" data-simk="${esc(l.key)}" ${on ? 'checked' : ''} style="transform:scale(1.15);" />
                  <div>
                    <div><b>${esc(l.labelFr)}</b> <span class="badge b-muted" style="font-size:10.5px;">${esc(l.sectionFr)}</span></div>
                    <div class="item-desc">Actuel : ${l.percent}% • Rentabilité : <b style="color:var(--cyan);">+${l.pctPerHour} % / heure</b></div>
                  </div>
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <span class="badge b-done">+${l.gainPct.toFixed(2).replace('.', ',')} %</span>
                  <span class="badge b-info">~${l.estHours} h</span>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      `;
      host.querySelectorAll('[data-simk]').forEach(cb => {
        cb.onchange = () => {
          if (cb.checked) S.simSelected.add(cb.dataset.simk);
          else S.simSelected.delete(cb.dataset.simk);
          renderSubTab(host, report);
        };
      });
      host.querySelector('#sim-fast10').onclick = () => {
        S.simSelected.clear();
        let acc = 0;
        for (const l of simLines) {
          S.simSelected.add(l.key);
          acc += l.gainPct;
          if (acc >= 10.0) break;
        }
        renderSubTab(host, report);
      };
      host.querySelector('#sim-all').onclick = () => { simLines.forEach(l => S.simSelected.add(l.key)); renderSubTab(host, report); };
      host.querySelector('#sim-clear').onclick = () => { S.simSelected.clear(); renderSubTab(host, report); };
      return;
    }

    if (S.subTab === 'arsenal') {
      const weapons = an.standoutWeapons || [];
      const q = S.arsenalSearch.trim().toLowerCase();
      const filtered = weapons.filter(w => {
        if (S.arsenalFilter === 'story' && !w.story) return false;
        if (S.arsenalFilter === 'world' && w.story) return false;
        if (q && !`${w.label} ${w.gunLabel} ${w.type}`.toLowerCase().includes(q)) return false;
        return true;
      });
      host.innerHTML = `
        <div class="stat-row" style="margin-bottom:12px;">
          <div class="mini-stat"><small>Armes uniques catalogue</small><b>${weapons.length}</b></div>
          <div class="mini-stat"><small>Armes de base possédées</small><b style="color:#86efac;">${weapons.filter(w => w.state !== 'needs_gun').length} / ${weapons.length}</b></div>
          <div class="mini-stat"><small>Récompenses Histoire</small><b style="color:var(--cyan);">${weapons.filter(w => w.story).length}</b></div>
          <div class="mini-stat"><small>Kits Monde / Défis</small><b style="color:#fde68a;">${weapons.filter(w => !w.story).length}</b></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center;">
          <button class="pill ${S.arsenalFilter === 'all' ? 'active' : ''}" data-af="all">Toutes (${weapons.length})</button>
          <button class="pill ${S.arsenalFilter === 'story' ? 'active' : ''}" data-af="story">🎬 Histoire (${weapons.filter(w => w.story).length})</button>
          <button class="pill ${S.arsenalFilter === 'world' ? 'active' : ''}" data-af="world">🏆 Défis & Monde (${weapons.filter(w => !w.story).length})</button>
          <input type="search" id="v4-arsenal-q" value="${esc(S.arsenalSearch)}" placeholder="Chercher une arme unique (ex. Kalinga, Nipper, Sniper)…" style="margin-left:auto;min-width:240px;padding:7px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text);" />
        </div>
        <div class="grid-3">
          ${filtered.map(w => `
            <div class="row-card ${w.owned ? 'is-done' : ''}" style="border-left:3px solid ${w.owned ? '#22c55e' : (w.story ? '#38e8ff' : '#f59e0b')};">
              <div class="row-top">
                <div>
                  <div class="row-title">${esc(w.label)}</div>
                  <div class="row-orig">Base : ${esc(w.gunLabel || '—')} • ${esc(w.type)}</div>
                </div>
                <span class="badge ${w.owned ? 'b-done' : (w.state === 'ready' ? 'b-info' : 'b-muted')}">${w.owned ? '✅ Possédée' : (w.state === 'ready' ? '🔓 Base OK' : '🔒 Base manquante')}</span>
              </div>
              <div style="margin-top:6px;font-size:11.5px;color:var(--muted);">${w.story ? '🎬 Récompense d’histoire' : '🏆 Finition / Kit unique du monde'}</div>
            </div>
          `).join('')}
        </div>
      `;
      host.querySelectorAll('[data-af]').forEach(b => {
        b.onclick = () => { S.arsenalFilter = b.dataset.af; renderSubTab(host, report); };
      });
      const qi = host.querySelector('#v4-arsenal-q');
      if (qi) qi.oninput = (e) => {
        S.arsenalSearch = e.target.value;
        const pos = e.target.selectionStart;
        renderSubTab(host, report);
        const nxt = host.querySelector('#v4-arsenal-q');
        if (nxt) { nxt.focus(); nxt.setSelectionRange(pos, pos); }
      };
      return;
    }

    if (S.subTab === 'studio') {
      host.innerHTML = `
        <div class="grid-2" style="align-items:start;">
          <div class="card">
            <div style="font-size:16px;font-weight:900;margin-bottom:10px;">🎨 Personnalise ta Carte Profil GTA VI</div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">Format d’image</div>
                <div style="display:flex;gap:6px;">
                  <button class="pill ${S.studioFormat === '16:9' ? 'active' : ''}" data-sfmt="16:9">🖥️ Discord / Bannière (16:9)</button>
                  <button class="pill ${S.studioFormat === '9:16' ? 'active' : ''}" data-sfmt="9:16">📱 Story Insta / TikTok (9:16)</button>
                </div>
              </div>
              <div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">Thème néon</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="pill ${S.studioTheme === 'vice' ? 'active' : ''}" data-sthm="vice">🌴 Vice Sunset</button>
                  <button class="pill ${S.studioTheme === 'cyber' ? 'active' : ''}" data-sthm="cyber">⚡ Cyber Cyan</button>
                  <button class="pill ${S.studioTheme === 'gold' ? 'active' : ''}" data-sthm="gold">🏆 Platine Or</button>
                </div>
              </div>
              <div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">Ton pseudo affiché</div>
                <input type="text" id="v4-st-pseudo" value="${esc(S.studioPseudo)}" maxlength="24" style="width:100%;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text);" />
              </div>
              <div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">Phrase / Sous-titre</div>
                <input type="text" id="v4-st-tag" value="${esc(S.studioTagline)}" maxlength="48" style="width:100%;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:var(--text);" />
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
                <button class="btn btn-primary" id="v4-st-dl" style="flex:1;">⬇️ Télécharger PNG HD</button>
                <button class="btn" id="v4-st-copy" style="flex:1;">📋 Copier l’image</button>
              </div>
            </div>
          </div>

          <div class="card" style="text-align:center;">
            <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">Aperçu en direct (${S.studioFormat === '9:16' ? '1080×1920 Story' : '1200×675 HD'})</div>
            <canvas id="v4-studio-cv" style="max-width:100%;max-height:520px;border-radius:12px;border:1px solid var(--border-strong);"></canvas>
          </div>
        </div>
      `;
      const cv = host.querySelector('#v4-studio-cv');
      const redraw = () => drawProfileCardCanvas(cv, report, an);
      redraw();

      host.querySelectorAll('[data-sfmt]').forEach(b => {
        b.onclick = () => { S.studioFormat = b.dataset.sfmt; renderSubTab(host, report); };
      });
      host.querySelectorAll('[data-sthm]').forEach(b => {
        b.onclick = () => { S.studioTheme = b.dataset.sthm; renderSubTab(host, report); };
      });
      host.querySelector('#v4-st-pseudo').oninput = (e) => { S.studioPseudo = e.target.value; redraw(); };
      host.querySelector('#v4-st-tag').oninput = (e) => { S.studioTagline = e.target.value; redraw(); };
      host.querySelector('#v4-st-dl').onclick = () => {
        const a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = `leonida-profil-${S.studioFormat.replace(':', 'x')}-${Number(an.overall || 0).toFixed(1)}pct.png`;
        a.click();
        window.GTA6Tools?.toast?.('📸 Carte Profil HD téléchargée !');
      };
      host.querySelector('#v4-st-copy').onclick = async () => {
        try {
          const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          window.GTA6Tools?.toast?.('📋 Image copiée ! Colle-la direct sur Discord / Insta.');
        } catch (_) {
          window.GTA6Tools?.toast?.('Utilise « Télécharger PNG HD » sur ce navigateur.');
        }
      };
    }
  }

  // =========================================================================
  // MODE COMPAGNON 2E ECRAN (FULL-SCREEN PS5 GAMING HUD!)
  // =========================================================================
  async function openCompanionMode() {
    const rep = window.LeonidaGetReport?.();
    if (!rep) {
      window.GTA6Tools?.toast?.('Charge d’abord une sauvegarde pour le Mode Compagnon.');
      return;
    }
    if (S.companionOpen) return;
    S.companionOpen = true;
    const idx = window.LeonidaGetSaveIndex?.() ?? 0;

    const ov = document.createElement('div');
    ov.id = 'v4-companion-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:240;background:#070a12;display:grid;grid-template-columns:1fr 370px;gap:0;';
    const pct = Number(rep.meta?.overallStored || 0);
    const trs = rep.trophies?.trophies || [];
    const trDone = trs.filter(t => t.state === 'done').length;
    const quick = (rep.trophies?.quickNext || []).slice(0, 5);

    ov.innerHTML = `
      <div style="position:relative;height:100vh;overflow:hidden;border-right:1px solid var(--border-strong);display:flex;flex-direction:column;">
        <div style="padding:8px 12px;background:#0c1120;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="font-weight:900;font-size:14px;color:var(--cyan);">🖥️ MODE COMPAGNON PS5 — 2e Écran Live</div>
          <div style="display:flex;gap:6px;">
            <button class="btn" id="comp-refresh" style="padding:5px 10px;font-size:12px;">🔄 Rafraîchir save</button>
            <button class="btn btn-primary" id="comp-exit" style="padding:5px 12px;font-size:12px;">✕ Quitter Compagnon</button>
          </div>
        </div>
        <div id="comp-map-host" style="flex:1;overflow:auto;padding:8px;"></div>
      </div>

      <div style="height:100vh;overflow-y:auto;padding:12px;background:#0b0f1b;display:flex;flex-direction:column;gap:10px;">
        <div class="card" style="padding:12px;background:linear-gradient(135deg,rgba(255,95,135,0.14),rgba(56,232,255,0.10));">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:11px;color:var(--muted);font-weight:700;">COMPLÉTION 100 %</div>
              <div style="font-size:26px;font-weight:900;color:var(--cyan);">${fmtPct(pct)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11px;color:var(--muted);font-weight:700;">TROPHÉES PS5</div>
              <div style="font-size:22px;font-weight:900;color:#ddd6fe;">${trDone} / ${trs.length || 55}</div>
            </div>
          </div>
          ${rep.playerPosition?.area ? `<div style="font-size:11.5px;color:#86efac;margin-top:4px;">📍 Position : <b>${esc(rep.playerPosition.area)}</b></div>` : ''}
        </div>

        <div class="card" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div style="font-size:11px;color:var(--muted);">⏱️ CHRONO SESSION</div>
            <div id="comp-chrono-val" style="font-size:20px;font-weight:900;font-variant-numeric:tabular-nums;">00:00:00</div>
          </div>
          <div style="display:flex;gap:5px;">
            <button class="btn btn-primary" id="comp-chrono-toggle" style="padding:5px 10px;font-size:12px;">▶️</button>
            <button class="btn" id="comp-chrono-rst" style="padding:5px 9px;font-size:12px;">↺</button>
          </div>
        </div>

        <div class="card" style="padding:11px 12px;">
          <div style="font-weight:900;font-size:13px;margin-bottom:7px;">🏆 Prochains trophées rapides</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${quick.map(q => `
              <div style="padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <div style="min-width:0;">
                  <div style="font-weight:800;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(window.LeonidaI18n?.trophyName ? window.LeonidaI18n.trophyName(q) : (q.nameFr || q.name))}</div>
                  <div style="font-size:11px;color:var(--muted);">${esc(q.speedTag)}</div>
                </div>
                ${q.mapCat ? `<button class="btn" data-cmap="${esc(q.mapCat)}" style="padding:3px 8px;font-size:11px;">📍</button>` : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card" style="padding:11px 12px;flex:1;">
          <div style="font-weight:900;font-size:13px;margin-bottom:7px;">🎯 Objectifs de ta session (60 min)</div>
          <div id="comp-sess-list" style="display:flex;flex-direction:column;gap:6px;font-size:12px;">Chargement…</div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    const closeCompanion = () => {
      S.companionOpen = false;
      if (S.companionTimerId) { clearInterval(S.companionTimerId); S.companionTimerId = null; }
      S.companionRunning = false;
      ov.remove();
      window.LeonidaGoTab?.('map');
    };
    ov.querySelector('#comp-exit').onclick = closeCompanion;
    ov.querySelector('#comp-refresh').onclick = () => { closeCompanion(); window.reloadTrackerSaves?.(true); };

    // Mount full PS5 Map inside Companion left stage!
    window.LeonidaMap?.mount?.(ov.querySelector('#comp-map-host'), rep.playerPosition, rep.mapSync);

    // Chrono
    const fmtCh = (sec) => {
      const h = String(Math.floor(sec / 3600)).padStart(2, '0');
      const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${h}:${m}:${s}`;
    };
    const chVal = ov.querySelector('#comp-chrono-val');
    const chBtn = ov.querySelector('#comp-chrono-toggle');
    chBtn.onclick = () => {
      S.companionRunning = !S.companionRunning;
      chBtn.textContent = S.companionRunning ? '⏸️' : '▶️';
      if (S.companionRunning) {
        S.companionTimerId = setInterval(() => { S.companionSec++; chVal.textContent = fmtCh(S.companionSec); }, 1000);
      } else if (S.companionTimerId) {
        clearInterval(S.companionTimerId); S.companionTimerId = null;
      }
    };
    ov.querySelector('#comp-chrono-rst').onclick = () => { S.companionSec = 0; chVal.textContent = '00:00:00'; };

    ov.querySelectorAll('[data-cmap]').forEach(b => {
      b.onclick = () => { window.LeonidaMap?.focusCategory?.(b.dataset.cmap); window.LeonidaMap?.mount?.(ov.querySelector('#comp-map-host'), rep.playerPosition, rep.mapSync); };
    });

    // Load 60-min session checklist inside HUD!
    try {
      const r2 = await fetch(`/api/session-plan?index=${encodeURIComponent(idx)}&minutes=60`);
      const d2 = await r2.json();
      const sl = ov.querySelector('#comp-sess-list');
      sl.innerHTML = (d2.tasks || []).map(t => `
        <div style="padding:7px 9px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <label style="display:flex;gap:7px;align-items:flex-start;cursor:pointer;flex:1;min-width:0;">
            <input type="checkbox" style="margin-top:2px;" />
            <span style="line-height:1.3;"><b>${t.icon} ${esc(t.title)}</b><br/><span style="color:var(--muted);font-size:11px;">${esc(t.reward)}</span></span>
          </label>
          ${t.mapXY ? `<button class="btn" data-cxy="${t.mapXY.x},${t.mapXY.y},${esc(t.mapCat || '')}" style="padding:3px 7px;font-size:11px;">📍</button>` : ''}
        </div>
      `).join('');
      sl.querySelectorAll('[data-cxy]').forEach(b => {
        b.onclick = () => {
          const [xs, ys, cat] = b.dataset.cxy.split(',');
          window.LeonidaMap?.focusXY?.(Number(xs), Number(ys), cat || null);
        };
      });
    } catch (_) {}
  }

  return { renderView, mount, openCompanionMode, toggleStreamMode, applyStreamMode };
})();
