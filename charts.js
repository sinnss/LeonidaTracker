// 📊 LeonidaTracker — Graphiques Vectoriels HiDPI (Radar 6 axes, Donut pondéré 100 %, Courbe d'évolution, 18 Sets)
window.LeonidaCharts = (() => {
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function avgPct(lines, keys) {
    const found = lines.filter(l => keys.includes(l.key));
    if (!found.length) return 0;
    return found.reduce((a, l) => a + Number(l.percent || 0), 0) / found.length;
  }

  function setupCanvas(cv, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function drawRadar(cv, report) {
    const lines = report.checklist?.lines || [];
    const axes = [
      { lbl: 'Histoire', v: avgPct(lines, ['story', 'optionaltasks']) },
      { lbl: 'Crime & Gangs', v: avgPct(lines, ['gangs', 'bankjobs', 'paydayloans', 'smashngrabs', 'stickups', 'vaults', 'narcotics', 'jewelry', 'markedbills', 'vehiclesfenced']) },
      { lbl: 'Collectibles', v: avgPct(lines, ['cardsets', 'kenton', 'waink', 'underwater', 'magazines', 'meditation', 'flamingos_or_playlists_1', 'styles']) },
      { lbl: 'Cascades', v: avgPct(lines, ['stunts']) },
      { lbl: 'Activités & Défis', v: avgPct(lines, ['challenges', 'races', 'racechallenges', 'shootingranges', 'videogames', 'pool', 'minigolf', 'hoops', 'drones', 'bret']) },
      { lbl: 'Compendium', v: avgPct(lines, ['vehicles', 'weapons', 'animals']) },
    ];
    const w = 360, h = 290;
    const ctx = setupCanvas(cv, w, h);
    const cx = w / 2, cy = h / 2 + 6, rad = 96;
    const n = axes.length;

    // Concentric hex webs
    for (let ring = 1; ring <= 4; ring++) {
      const r = (rad * ring) / 4;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(148,163,184,0.20)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Spokes + labels
    ctx.font = '700 11.5px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.stroke();

      const lx = cx + Math.cos(a) * (rad + 26);
      const ly = cy + Math.sin(a) * (rad + 22);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(axes[i].lbl, lx, ly - 6);
      ctx.fillStyle = '#38e8ff';
      ctx.fillText(Math.round(axes[i].v) + ' %', lx, ly + 8);
    }

    // Data polygon
    ctx.beginPath();
    axes.forEach((ax, i) => {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      const r = Math.max(6, (rad * Math.min(100, ax.v)) / 100);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    const grad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    grad.addColorStop(0, 'rgba(255, 95, 135, 0.36)');
    grad.addColorStop(1, 'rgba(56, 232, 255, 0.32)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#ff5f87';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Vertices
    axes.forEach((ax, i) => {
      const a = -Math.PI / 2 + (Math.PI * 2 * i) / n;
      const r = Math.max(6, (rad * Math.min(100, ax.v)) / 100);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#38e8ff';
      ctx.fill();
      ctx.strokeStyle = '#090b12';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  function drawWeightDonut(cv, report) {
    const lines = report.checklist?.lines || [];
    const groups = [
      { lbl: 'Histoire & Tâches', keys: ['story', 'optionaltasks'], color: '#ff5f87' },
      { lbl: 'Crime & Gangs', keys: ['gangs', 'bankjobs', 'paydayloans', 'smashngrabs', 'stickups', 'vaults', 'narcotics', 'jewelry', 'markedbills', 'vehiclesfenced'], color: '#ff9a5a' },
      { lbl: 'Collectibles', keys: ['cardsets', 'kenton', 'waink', 'underwater', 'magazines', 'meditation', 'flamingos_or_playlists_1', 'flamingos_or_playlists_2', 'styles'], color: '#38e8ff' },
      { lbl: 'Activités & Défis', keys: ['challenges', 'stunts', 'races', 'racechallenges', 'shootingranges', 'videogames', 'pool', 'minigolf', 'hoops', 'drones', 'bret'], color: '#a78bfa' },
      { lbl: 'Compendium', keys: ['vehicles', 'weapons', 'animals'], color: '#22c55e' },
    ];

    const slices = groups.map(g => {
      const sub = lines.filter(l => g.keys.includes(l.key));
      const totalW = sub.reduce((a, l) => a + Number(l.weight || 0), 0);
      const earnedW = sub.reduce((a, l) => a + (Number(l.weight || 0) * Math.min(100, Number(l.percent || 0)) / 100), 0);
      return { ...g, totalW, earnedW, leftW: Math.max(0, totalW - earnedW) };
    });

    const w = 360, h = 290;
    const ctx = setupCanvas(cv, w, h);
    const cx = 115, cy = 145, rad = 82;

    // Background track
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.lineWidth = 22;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.stroke();

    let startA = -Math.PI / 2;
    const totalSum = slices.reduce((a, s) => a + s.totalW, 0) || 100;
    for (const s of slices) {
      const span = (Math.PI * 2 * s.earnedW) / totalSum;
      if (span > 0.005) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, startA, startA + span);
        ctx.lineWidth = 22;
        ctx.strokeStyle = s.color;
        ctx.stroke();
      }
      startA += span;
    }

    const overall = Number(report.meta?.overallStored || 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eef2ff';
    ctx.font = '900 22px Segoe UI, sans-serif';
    ctx.fillText(overall.toFixed(1).replace('.', ',') + ' %', cx, cy - 5);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px Segoe UI, sans-serif';
    ctx.fillText('POIDS 100 %', cx, cy + 16);

    // Legend on right
    ctx.textAlign = 'left';
    slices.forEach((s, i) => {
      const y = 52 + i * 44;
      ctx.fillStyle = s.color;
      ctx.fillRect(216, y - 5, 10, 10);
      ctx.fillStyle = '#eef2ff';
      ctx.font = '700 12px Segoe UI, sans-serif';
      ctx.fillText(s.lbl, 232, y);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 11px Segoe UI, sans-serif';
      ctx.fillText(`+${s.earnedW.toFixed(1)} / ${s.totalW.toFixed(1)} % (reste ${s.leftW.toFixed(1)} %)`, 232, y + 15);
    });
  }

  function drawTimeline(cv, history) {
    const snaps = (history?.snapshots || []).slice(-15);
    const w = 720, h = 210;
    const ctx = setupCanvas(cv, w, h);

    if (snaps.length < 2) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 13px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Synchronise ta PS5 au moins 2 fois pour tracer ta courbe d’évolution 100 %.', w / 2, h / 2);
      return;
    }

    const padL = 48, padR = 24, padT = 22, padB = 34;
    const vals = snaps.map(s => Number(s.overall || 0));
    const minV = Math.max(0, Math.floor(Math.min(...vals) - 2));
    const maxV = Math.min(100, Math.ceil(Math.max(...vals) + 2));
    const span = Math.max(1, maxV - minV);

    // Grid lines
    ctx.font = '600 11px Segoe UI, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let g = 0; g <= 4; g++) {
      const y = padT + ((h - padT - padB) * g) / 4;
      const v = maxV - (span * g) / 4;
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(v.toFixed(0) + '%', padL - 8, y);
    }

    const pts = snaps.map((s, i) => ({
      x: padL + ((w - padL - padR) * i) / (snaps.length - 1),
      y: padT + ((maxV - Number(s.overall || 0)) / span) * (h - padT - padB),
      v: Number(s.overall || 0),
      at: String(s.recordedAt || '').slice(0, 10),
    }));

    // Fill area
    ctx.beginPath();
    ctx.moveTo(pts[0].x, h - padB);
    pts.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, h - padB);
    ctx.closePath();
    const gFill = ctx.createLinearGradient(0, padT, 0, h - padB);
    gFill.addColorStop(0, 'rgba(56, 232, 255, 0.28)');
    gFill.addColorStop(1, 'rgba(56, 232, 255, 0.0)');
    ctx.fillStyle = gFill;
    ctx.fill();

    // Line
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Points + labels
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ff5f87';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (i === 0 || i === pts.length - 1 || i % Math.ceil(pts.length / 5) === 0) {
        ctx.fillStyle = '#cbd5e1';
        ctx.textAlign = 'center';
        ctx.fillText(p.v.toFixed(1) + '%', p.x, p.y - 12);
        ctx.fillStyle = '#64748b';
        ctx.fillText(p.at, p.x, h - 14);
      }
    });
  }

  function renderView(report, history) {
    const sets = [...(report.cardSets || [])].sort((a, b) => (b.found / Math.max(1, b.total)) - (a.found / Math.max(1, a.total)));
    return `
      <div class="sec-title"><span>📊 Tableau de Bord Analytique — Leonida</span></div>
      <div class="grid-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:14px;margin-bottom:16px;">
        <div class="card" style="display:flex;flex-direction:column;align-items:center;">
          <div style="font-weight:800;font-size:15px;margin-bottom:8px;align-self:flex-start;">🕸️ Radar de Complétion (6 domaines)</div>
          <canvas id="chart-radar"></canvas>
        </div>
        <div class="card" style="display:flex;flex-direction:column;align-items:center;">
          <div style="font-weight:800;font-size:15px;margin-bottom:8px;align-self:flex-start;">🍩 Répartition réelle du poids 100 %</div>
          <canvas id="chart-donut"></canvas>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;overflow-x:auto;">
        <div style="font-weight:800;font-size:15px;margin-bottom:8px;">📈 Courbe d’évolution au fil de tes synchros PS5</div>
        <canvas id="chart-timeline"></canvas>
      </div>

      ${sets.length ? `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
            <div style="font-weight:800;font-size:15px;">🃏 Progression des 18 Sets de Cartes (15 requis pour le 100 %)</div>
            <button class="btn btn-primary" data-openmap="cards" style="padding:5px 11px;font-size:12px;">🗺️ Ouvrir les cartes sur la carte</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px;">
            ${sets.map(s => {
              const p = Math.round((s.found / Math.max(1, s.total)) * 100);
              const cls = window.LeonidaProTips?.classifyCardSet?.(s.team, s.name);
              const tag = cls === 'skip' ? '<span class="badge b-todo" style="font-size:10px;">⏭️ À zapper</span>' : (cls === 'easy' ? '<span class="badge b-done" style="font-size:10px;">⚡ Rapide</span>' : '');
              return `
                <div class="row-card" style="padding:10px;${cls === 'skip' ? 'opacity:0.72;border-style:dashed;' : ''}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
                    <b style="font-size:12.5px;">${esc(s.name)}</b>
                    <div style="display:flex;gap:4px;align-items:center;">${tag}<span class="badge b-info" style="font-size:10px;">${s.found}/${s.total}</span></div>
                  </div>
                  <div class="bar"><div class="bar-fill ${p >= 100 ? 'done' : ''}" style="width:${p}%"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}
    `;
  }

  function mount(report, history) {
    const rCv = document.getElementById('chart-radar');
    const dCv = document.getElementById('chart-donut');
    const tCv = document.getElementById('chart-timeline');
    if (rCv) drawRadar(rCv, report);
    if (dCv) drawWeightDonut(dCv, report);
    if (tCv) drawTimeline(tCv, history);
  }

  return { renderView, mount };
})();
