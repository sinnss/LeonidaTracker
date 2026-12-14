// 🎬 LeonidaTracker — Histoire, Exploration (Brouillard 52 quartiers), Radio, Stand de Tir & Lifestyle (100 % lecture seule PS5)
window.LeonidaWorld = (() => {
  const W = {
    sub: 'story',       // 'story' | 'fog' | 'radio' | 'range' | 'lifestyle'
    chapter: 'all',     // 'all' | '1'..'5'
    storyFilter: 'all', // 'all' | 'todo' | 'done' | 'optional'
    fogFilter: 'unvisited', // 'unvisited' | 'hidden' | 'visited' | 'all'
    search: '',
  };

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function fmtMs(ms) {
    if (ms == null || ms <= 0) return '—';
    const totalSec = Math.round(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }

  function renderStory(story) {
    const chapters = story.chapters || [];
    const missions = story.missions || [];
    const doneCnt = missions.filter(m => m.done).length;
    const totalMs = missions.reduce((acc, m) => acc + (m.bestTimeMs > 0 ? m.bestTimeMs : 0), 0);
    const totalHours = (totalMs / 3600000).toFixed(1).replace('.', ',');

    const q = W.search.trim().toLowerCase();
    const list = missions.filter(m => {
      if (W.chapter !== 'all' && String(m.chapter) !== String(W.chapter)) return false;
      if (W.storyFilter === 'done' && !m.done) return false;
      if (W.storyFilter === 'todo' && m.done) return false;
      if (W.storyFilter === 'optional' && !m.optional) return false;
      if (q && !`${m.title} ${m.bio} chapitre ${m.chapter}`.toLowerCase().includes(q)) return false;
      return true;
    });

    return `
      <div class="grid-3" style="margin-bottom:14px;">
        <div class="card">
          <div class="label" style="font-size:12px;color:var(--muted);">Progression Histoire</div>
          <div style="font-size:26px;font-weight:900;color:var(--cyan);">${Number(story.percent || 0).toFixed(1).replace('.', ',')} %</div>
          <div style="font-size:12px;color:var(--muted);">${doneCnt} / ${missions.length} missions validées • Chapitre actuel : ${story.chapter ?? '?'}</div>
        </div>
        <div class="card">
          <div class="label" style="font-size:12px;color:var(--muted);">Temps cumulé des records</div>
          <div style="font-size:26px;font-weight:900;color:var(--pink);">${totalHours} h</div>
          <div style="font-size:12px;color:var(--muted);">Somme des meilleurs temps enregistrés dans ta save PS5</div>
        </div>
        <div class="card">
          <div class="label" style="font-size:12px;color:var(--muted);">Chapitres complétés</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
            ${chapters.map(ch => {
              const ok = ch.done >= ch.of && ch.of > 0;
              return `<span class="badge ${ok ? 'b-done' : 'b-info'}">Ch.${ch.n} : ${ch.done}/${ch.of}</span>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="toolbar" style="margin-bottom:12px;">
        <div class="filter-group" style="flex-wrap:wrap;">
          <button class="pill ${W.chapter === 'all' ? 'active' : ''}" data-wch="all">Tous chapitres</button>
          ${chapters.map(ch => `<button class="pill ${String(W.chapter) === String(ch.n) ? 'active' : ''}" data-wch="${ch.n}">Chapitre ${ch.n} (${ch.done}/${ch.of})</button>`).join('')}
        </div>
        <div class="filter-group">
          <button class="pill ${W.storyFilter === 'all' ? 'active' : ''}" data-wsf="all">Toutes</button>
          <button class="pill ${W.storyFilter === 'todo' ? 'active' : ''}" data-wsf="todo">À faire</button>
          <button class="pill ${W.storyFilter === 'done' ? 'active' : ''}" data-wsf="done">✅ Faites</button>
          <button class="pill ${W.storyFilter === 'optional' ? 'active' : ''}" data-wsf="optional">⭐ Optionnelles</button>
          <input type="search" id="world-search" placeholder="Chercher une mission…" value="${esc(W.search)}" style="min-width:210px;" />
        </div>
      </div>

      <div class="grid-2">
        ${list.map(m => `
          <div class="row-card" style="border-left:3px solid ${m.done ? 'var(--green)' : 'var(--amber)'};">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div style="font-weight:800;font-size:14.5px;">
                  <span style="color:var(--muted);font-weight:700;">#${m.order}</span> ${esc(m.title)}
                </div>
                <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                  Chapitre ${m.chapter} ${m.optional ? '• ⭐ Mission optionnelle' : '• Histoire principale'}
                  ${m.bestTimeMs ? `• ⏱️ Record : <b style="color:var(--cyan);">${fmtMs(m.bestTimeMs)}</b>` : ''}
                </div>
              </div>
              <span class="badge ${m.done ? 'b-done' : 'b-todo'}">${m.done ? '✅ Terminée' : '🔒 À faire'}</span>
            </div>
            ${m.bio ? `<div style="font-size:12.5px;color:var(--muted);margin-top:6px;line-height:1.45;">${esc(m.bio)}</div>` : ''}
          </div>
        `).join('') || '<div class="empty">Aucune mission ne correspond à ce filtre.</div>'}
      </div>
    `;
  }

  function renderFog(fog) {
    const regions = fog.namedRegions || [];
    const visitedCnt = regions.filter(r => r.visited).length;
    const unvisitedCnt = regions.filter(r => !r.visited).length;
    const hiddenCnt = regions.filter(r => !r.revealed).length;

    const q = W.search.trim().toLowerCase();
    const list = regions.filter(r => {
      if (W.fogFilter === 'unvisited' && r.visited) return false;
      if (W.fogFilter === 'hidden' && r.revealed) return false;
      if (W.fogFilter === 'visited' && !r.visited) return false;
      if (q && !String(r.name || '').toLowerCase().includes(q)) return false;
      return true;
    });

    return `
      <div class="grid-3" style="margin-bottom:14px;">
        <div class="card">
          <div class="label" style="font-size:12px;color:var(--muted);">Carte de Leonida dévoilée</div>
          <div style="font-size:28px;font-weight:900;color:var(--cyan);">${Number(fog.percent || 0).toFixed(1).replace('.', ',')} %</div>
          <div class="bar" style="margin:8px 0 4px;"><div style="width:${Math.min(100, fog.percent || 0)}%;"></div></div>
          <div style="font-size:12px;color:var(--muted);">${fog.revealed} / ${fog.total} cellules explorées (${fog.missing} encore dans le brouillard)</div>
        </div>
        <div class="card">
          <div class="label" style="font-size:12px;color:var(--muted);">Quartiers & îles visités à pied/véhicule</div>
          <div style="font-size:28px;font-weight:900;color:${unvisitedCnt === 0 ? 'var(--green)' : 'var(--pink)'};">${visitedCnt} / ${regions.length}</div>
          <div style="font-size:12px;color:var(--muted);">${unvisitedCnt} zones nommées où tu n'as pas encore mis les pieds !</div>
        </div>
        <div class="card">
          <div class="label" style="font-size:12px;color:var(--muted);">💡 Astuce Exploration 100 %</div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:4px;line-height:1.45;">
            Prends un hélico ou un avion (Sparrow / Mallard) pour dissiper rapidement les zones dans le brouillard, et <b>pose les pieds au sol</b> dans les ${unvisitedCnt} quartiers non visités pour déclencher les rencontres aléatoires et collectibles locaux !
          </div>
        </div>
      </div>

      <div class="toolbar" style="margin-bottom:12px;">
        <div class="filter-group">
          <button class="pill ${W.fogFilter === 'unvisited' ? 'active' : ''}" data-wfg="unvisited">🧭 Pas encore visités (${unvisitedCnt})</button>
          <button class="pill ${W.fogFilter === 'hidden' ? 'active' : ''}" data-wfg="hidden">🌫️ Encore dans le brouillard (${hiddenCnt})</button>
          <button class="pill ${W.fogFilter === 'visited' ? 'active' : ''}" data-wfg="visited">✅ Visités (${visitedCnt})</button>
          <button class="pill ${W.fogFilter === 'all' ? 'active' : ''}" data-wfg="all">Tous (${regions.length})</button>
        </div>
        <input type="search" id="world-search" placeholder="Chercher un quartier ou une île…" value="${esc(W.search)}" style="min-width:220px;" />
      </div>

      <div class="grid-3">
        ${list.map(r => {
          const stBadge = r.visited
            ? '<span class="badge b-done">✅ Visité</span>'
            : (r.revealed ? '<span class="badge b-warn">👁️ Survolé uniquement</span>' : '<span class="badge b-todo">🌫️ Dans le brouillard</span>');
          return `
            <div class="row-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div style="font-weight:800;font-size:14px;">📍 ${esc(r.name)}</div>
                ${stBadge}
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--muted);">
                <span>${r.visited ? 'Zone déjà explorée' : (r.revealed ? 'Dévoilée mais jamais visitée au sol' : 'Reste cachée sur la carte')}</span>
                <button class="map-link-btn" data-wjump="${esc(r.name)}">🗺️ Carte</button>
              </div>
            </div>
          `;
        }).join('') || '<div class="empty">Toutes les régions de ce filtre sont déjà explorées !</div>'}
      </div>
    `;
  }

  function renderRadio(radio) {
    const stations = radio.stations || [];
    const q = W.search.trim().toLowerCase();
    const list = stations.filter(s => !q || String(s.name || '').toLowerCase().includes(q));

    return `
      <div class="card" style="margin-bottom:14px;border:1px solid ${radio.vaultUnlocked ? 'rgba(34,197,94,0.5)' : 'rgba(255,95,135,0.45)'};background:linear-gradient(135deg, rgba(255,95,135,0.12), rgba(56,232,255,0.08));">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:16px;font-weight:900;">🔐 Station secrète : ${esc(radio.vaultName || 'The Vault Radio')}</div>
            <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">
              ${radio.vaultUnlocked
                ? 'Bravo ! Tu as débloqué la station cachée The Vault Radio dans ta sauvegarde PS5.'
                : 'Encore verrouillée dans ta save PS5 — termine les collectibles Playlists uniques / récompenses musicales à Leonida pour la débloquer.'}
            </div>
          </div>
          <span class="badge ${radio.vaultUnlocked ? 'b-done' : 'b-warn'}" style="font-size:13px;padding:6px 12px;">
            ${radio.vaultUnlocked ? '✅ Débloquée' : '🔒 Verrouillée'}
          </span>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:14px;">
        <div class="card">
          <div style="font-size:12px;color:var(--muted);">Stations de Leonida</div>
          <div style="font-size:26px;font-weight:900;color:var(--cyan);">${radio.total}</div>
        </div>
        <div class="card">
          <div style="font-size:12px;color:var(--muted);">Blocs musicaux encore verrouillés</div>
          <div style="font-size:26px;font-weight:900;color:var(--pink);">${radio.lockedMusic}</div>
        </div>
        <div class="card">
          <div style="font-size:12px;color:var(--muted);">Émissions Talk encore verrouillées</div>
          <div style="font-size:26px;font-weight:900;color:var(--coral);">${radio.lockedTalk}</div>
        </div>
      </div>

      <div class="toolbar" style="margin-bottom:12px;">
        <div style="font-size:13px;color:var(--muted);">Toutes les stations lues dans ta sauvegarde PS5 :</div>
        <input type="search" id="world-search" placeholder="Chercher une radio…" value="${esc(W.search)}" style="min-width:220px;" />
      </div>

      <div class="grid-3">
        ${list.map(st => {
          const allOpen = st.locked === 0;
          return `
            <div class="row-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <div style="font-weight:800;font-size:14px;">${st.talk ? '🎙️' : '🎵'} ${esc(st.name)}</div>
                <span class="badge ${allOpen ? 'b-done' : 'b-info'}">${allOpen ? '✅ Complet' : `🔒 ${st.locked} verrouillé(s)`}</span>
              </div>
              <div style="font-size:12px;color:var(--muted);margin-top:4px;">
                ${st.talk ? 'Radio Talk / Débats' : 'Station musicale'} • ${st.rows} segment(s) radio
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderRange(rr) {
    const rewards = rr.rewards || [];
    const kindLabels = { gun: '🔫 Arme exclusive', finish: '✨ Finition d’arme', item: '🎁 Récompense' };
    return `
      <div class="grid-3" style="margin-bottom:14px;">
        <div class="card">
          <div style="font-size:12px;color:var(--muted);">Médailles d’or Stand de tir</div>
          <div style="font-size:28px;font-weight:900;color:var(--amber);">${rr.gold} / ${rr.courses}</div>
          <div style="font-size:12px;color:var(--muted);">Débloque les armes et finitions exclusives ci-dessous</div>
        </div>
        <div class="card">
          <div style="font-size:12px;color:var(--muted);">Récompenses débloquées</div>
          <div style="font-size:28px;font-weight:900;color:var(--cyan);">${rr.given} / ${rr.total}</div>
          <div class="bar" style="margin-top:8px;"><div style="width:${rr.total ? Math.round(rr.given * 100 / rr.total) : 0}%;"></div></div>
        </div>
        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:12.5px;color:var(--muted);">💡 Astuce : vise la tête + munitions rapides pour décrocher l’Or facilement sur chaque parcours.</div>
          <button class="btn btn-primary" data-openmap="shooting-ranges" style="margin-top:8px;">📍 Voir les Stands de tir sur la carte</button>
        </div>
      </div>

      <div class="grid-3">
        ${rewards.map(r => `
          <div class="row-card" style="border-left:3px solid ${r.given ? 'var(--green)' : 'var(--border-strong)'};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div style="font-weight:800;font-size:14.5px;">${esc(r.name)}</div>
              <span class="badge ${r.given ? 'b-done' : 'b-todo'}">${r.given ? '✅ Obtenu' : '🔒 Verrouillé'}</span>
            </div>
            <div style="font-size:12px;color:var(--muted);margin-top:4px;">
              ${kindLabels[r.kind] || '🎁 Récompense'} ${r.character ? `• ${esc(r.character)}` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderLifestyle(lf) {
    const chars = lf.outfitsChars || [];
    const newsRead = Math.max(0, (lf.newsTotal || 0) - (lf.newsUnread || 0));
    return `
      <div class="grid-2" style="margin-bottom:14px;">
        <div class="card">
          <div style="font-size:15px;font-weight:800;margin-bottom:8px;">📱 Téléphone & Carnet de contacts</div>
          <div style="font-size:28px;font-weight:900;color:var(--cyan);">${lf.contactsOnPhones} <span style="font-size:14px;color:var(--muted);font-weight:600;">/ ${lf.contactsTotal} contacts</span></div>
          ${(lf.contactsMissing || []).length ? `
            <div style="font-size:12px;color:var(--muted);margin-top:8px;">Contacts non ajoutés / manquants détectés :</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
              ${lf.contactsMissing.map(n => `<span class="badge b-info">${esc(n)}</span>`).join('')}
            </div>
          ` : '<div style="font-size:12.5px;color:#86efac;margin-top:8px;">✅ Tous les contacts connus sont présents sur les téléphones !</div>'}
        </div>

        <div class="card">
          <div style="font-size:15px;font-weight:800;margin-bottom:8px;">📰 Journal Leonida News</div>
          <div style="font-size:28px;font-weight:900;color:var(--pink);">${lf.newsTotal} <span style="font-size:14px;color:var(--muted);font-weight:600;">articles générés</span></div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:6px;">
            ✅ Lus : <b>${newsRead}</b> • 📩 Non lus sur le téléphone : <b>${lf.newsUnread}</b>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-top:8px;">
            Chaque braquage, mission et fait divers marquant publie un nouvel article dans l'appli News in-game.
          </div>
        </div>
      </div>

      <div class="grid-3">
        ${chars.map(c => `
          <div class="card">
            <div style="font-size:15px;font-weight:800;">👕 Garde-robe de ${esc(c.name)}</div>
            <div style="font-size:26px;font-weight:900;color:var(--cyan);margin-top:6px;">${Number(c.items || 0).toLocaleString('fr-FR')} <span style="font-size:13px;color:var(--muted);">vêtements</span></div>
            <div style="font-size:12px;color:var(--muted);margin-top:4px;">Emplacements de tenues libres : <b>${c.slotsFree}</b> • Capacité restante : ${Number(c.itemsFree || 0).toLocaleString('fr-FR')}</div>
          </div>
        `).join('')}
        <div class="card">
          <div style="font-size:15px;font-weight:800;">🖋️ Tatouages & ⌚ Montres</div>
          <div style="font-size:22px;font-weight:900;color:var(--coral);margin-top:6px;">${lf.tattoosSeen} / ${lf.tattoosTotal} <span style="font-size:13px;color:var(--muted);">tatouages vus</span></div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:6px;">⌚ Montres de planque conservées : <b>${lf.watchesKept}</b></div>
        </div>
      </div>
    `;
  }

  function exportRemainingCsv(r) {
    const rows = [['Type', 'Nom', 'Statut', 'Progression', 'Note']];
    (r.checklist?.lines || []).forEach(l => {
      if (!l.done) rows.push(['Checklist 100%', l.labelFr || l.label, 'A faire', `${l.value ?? 0}/${l.of ?? 1}`, l.sectionFr || '']);
    });
    (r.challenges?.categories || []).forEach(cat => {
      (cat.challenges || []).forEach(c => {
        if (!c.done) rows.push(['Defi', c.titleFr || c.title, 'A faire', `${c.value ?? 0}/${c.of ?? 1}`, cat.labelFr || cat.label]);
      });
    });
    (r.trophies?.trophies || []).forEach(t => {
      if (t.state !== 'done') rows.push(['Trophee PS5', t.name, t.grade || '', t.state || 'todo', t.description || '']);
    });
    (r.world?.fog?.namedRegions || []).forEach(rg => {
      if (!rg.visited) rows.push(['Region Leonida', rg.name, rg.revealed ? 'Survolee' : 'Brouillard', '0/1', 'Jamais visitee au sol']);
    });
    const csv = '\uFEFF' + rows.map(line => line.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `LeonidaTracker_Restant_${Number(r.meta?.overallStored || 0).toFixed(1)}pct.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    window.GTA6Tools?.toast?.(`📊 Export CSV téléchargé (${rows.length - 1} éléments restants) !`);
  }

  function openPrintableReport(r) {
    const ckTodo = (r.checklist?.lines || []).filter(l => !l.done);
    const chTodo = [];
    (r.challenges?.categories || []).forEach(cat => (cat.challenges || []).forEach(c => { if (!c.done) chTodo.push({ ...c, cat: cat.labelFr || cat.label }); }));
    const unvis = (r.world?.fog?.namedRegions || []).filter(x => !x.visited);
    const w = window.open('', '_blank', 'width=960,height=780');
    if (!w) { window.GTA6Tools?.toast?.('Autorise la fenêtre d’impression pour générer le PDF.'); return; }
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport LeonidaTracker — ${Number(r.meta?.overallStored || 0).toFixed(2)}%</title>
      <style>
        body{font-family:'Segoe UI',sans-serif;background:#fff;color:#0f172a;padding:26px;max-width:900px;margin:0 auto;}
        h1{margin:0;color:#be123c;font-size:24px;} h2{margin-top:22px;border-bottom:2px solid #e2e8f0;padding-bottom:4px;font-size:16px;color:#0f172a;}
        .kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0;}
        .box{border:1px solid #cbd5e1;border-radius:10px;padding:10px;background:#f8fafc;}
        .box b{font-size:20px;display:block;color:#0284c7;}
        table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:8px;}
        th,td{border-bottom:1px solid #e2e8f0;padding:6px 8px;text-align:left;} th{background:#f1f5f9;}
        @media print{.noprint{display:none;}}
      </style></head><body>
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div><h1>🌴 LeonidaTracker — Feuille de route 100 % GTA VI</h1>
        <div style="color:#475569;font-size:12.5px;">Généré le ${esc(r.generatedAt)} • Chapitre ${r.meta?.chapter ?? '?'} • 100 % lecture seule</div></div>
        <button class="noprint" onclick="window.print()" style="padding:9px 16px;background:#0284c7;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ Imprimer / Enregistrer PDF</button>
      </div>
      <div class="kpi">
        <div class="box"><span>Progression 100 %</span><b>${Number(r.meta?.overallStored || 0).toFixed(2).replace('.', ',')} %</b></div>
        <div class="box"><span>Défis validés</span><b>${r.challenges?.done ?? 0} / ${r.challenges?.of ?? 80}</b></div>
        <div class="box"><span>Carte dévoilée</span><b>${r.world?.fog?.percent ?? 0} %</b></div>
        <div class="box"><span>Cheats débloqués</span><b>${r.cheats?.unlocked ?? 0} / ${r.cheats?.total ?? 62}</b></div>
      </div>
      <h2>🎯 Lignes Checklist 100 % restantes (${ckTodo.length})</h2>
      <table><tr><th>Objectif</th><th>Progression</th><th>Catégorie</th></tr>
        ${ckTodo.map(l => `<tr><td><b>${esc(l.labelFr || l.label)}</b></td><td>${esc(l.value ?? 0)} / ${esc(l.of ?? 1)}</td><td>${esc(l.sectionFr || '')}</td></tr>`).join('')}
      </table>
      <h2>🏆 Défis restants (${chTodo.length})</h2>
      <table><tr><th>Défi</th><th>Catégorie</th><th>Avancement</th></tr>
        ${chTodo.slice(0, 40).map(c => `<tr><td><b>${esc(c.titleFr || c.title)}</b></td><td>${esc(c.cat)}</td><td>${esc(c.value ?? 0)} / ${esc(c.of ?? 1)}</td></tr>`).join('')}
      </table>
      <h2>🌫️ Quartiers / Îles jamais visités au sol (${unvis.length})</h2>
      <div style="font-size:12.5px;line-height:1.7;">${unvis.map(u => esc(u.name)).join(' • ') || 'Tous visités !'}</div>
    </body></html>`);
    w.document.close();
  }

  function renderView(r) {
    const w = r.world || {};
    const story = w.story || { missions: [], chapters: [] };
    const fog = w.fog || { namedRegions: [] };
    const radio = w.radio || { stations: [] };
    const rr = w.rangeRewards || { rewards: [] };
    const lf = w.lifestyle || {};

    let body = '';
    if (W.sub === 'story') body = renderStory(story);
    else if (W.sub === 'fog') body = renderFog(fog);
    else if (W.sub === 'radio') body = renderRadio(radio);
    else if (W.sub === 'range') body = renderRange(rr);
    else body = renderLifestyle(lf);

    return `
      <div class="card" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:18px;font-weight:900;">🎬 Histoire, Exploration & Monde de Leonida</div>
          <div style="font-size:12.5px;color:var(--muted);">101 missions avec records, 52 quartiers & brouillard de guerre, 25 radios (+ The Vault), stands de tir, téléphone & garde-robe — 100 % lus depuis ta save PS5.</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" id="world-export-csv">📊 Export CSV (Excel)</button>
          <button class="btn btn-primary" id="world-export-pdf">🖨️ Feuille de route PDF</button>
        </div>
      </div>

      <div class="sub-tabs" style="margin-bottom:14px;">
        <button class="pill ${W.sub === 'story' ? 'active' : ''}" data-wsub="story">📖 101 Missions Histoire (${(story.missions || []).filter(m => m.done).length}/${(story.missions || []).length})</button>
        <button class="pill ${W.sub === 'fog' ? 'active' : ''}" data-wsub="fog">🌫️ Exploration & Brouillard (${fog.percent || 0} %)</button>
        <button class="pill ${W.sub === 'radio' ? 'active' : ''}" data-wsub="radio">📻 Radios & The Vault (${radio.total || 0})</button>
        <button class="pill ${W.sub === 'range' ? 'active' : ''}" data-wsub="range">🎯 Stand de Tir (${rr.given || 0}/${rr.total || 12})</button>
        <button class="pill ${W.sub === 'lifestyle' ? 'active' : ''}" data-wsub="lifestyle">📱 Téléphone, News & Style</button>
      </div>

      ${body}
    `;
  }

  function bind(r, rerender) {
    document.querySelectorAll('[data-wsub]').forEach(el => {
      el.onclick = () => { W.sub = el.dataset.wsub; W.search = ''; rerender(); };
    });
    document.querySelectorAll('[data-wch]').forEach(el => {
      el.onclick = () => { W.chapter = el.dataset.wch; rerender(); };
    });
    document.querySelectorAll('[data-wsf]').forEach(el => {
      el.onclick = () => { W.storyFilter = el.dataset.wsf; rerender(); };
    });
    document.querySelectorAll('[data-wfg]').forEach(el => {
      el.onclick = () => { W.fogFilter = el.dataset.wfg; rerender(); };
    });
    document.querySelectorAll('[data-wjump]').forEach(el => {
      el.onclick = () => {
        const regionName = el.dataset.wjump;
        if (window.LeonidaGoTab) window.LeonidaGoTab('map');
        setTimeout(() => {
          if (window.LeonidaMap?.jumpToPlace) {
            window.LeonidaMap.jumpToPlace(regionName);
          }
        }, 260);
      };
    });
    const srch = document.getElementById('world-search');
    if (srch) {
      srch.oninput = (e) => {
        W.search = e.target.value;
        const pos = e.target.selectionStart;
        rerender();
        const nx = document.getElementById('world-search');
        if (nx) { nx.focus(); nx.setSelectionRange(pos, pos); }
      };
    }
    const csvBtn = document.getElementById('world-export-csv');
    if (csvBtn) csvBtn.onclick = () => exportRemainingCsv(r);
    const pdfBtn = document.getElementById('world-export-pdf');
    if (pdfBtn) pdfBtn.onclick = () => openPrintableReport(r);
  }

  return { renderView, bind, exportRemainingCsv, openPrintableReport };
})();
