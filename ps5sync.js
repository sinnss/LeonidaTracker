// Onglet intégré "📡 Synchro PS5" (100 % lecture seule côté PS5)
// Parcours guidé étape par étape : ① Pare-feu → ② GarlicSaves → ③ PS5 & Appairage → ④ Récupérer ma save.

window.PS5Sync = (() => {
  const S = {
    host: null,
    status: null,
    loading: false,
    pollTimer: null,
    discovered: [],
    lastDoneJobId: null,
    lastDecryptedSet: null,
    waitNewSaveUntil: 0,
    errorBanner: '',
    infoBanner: '',
    reuseCache: true,
    lastOpenedLink: null,
    advOpen: false,
    logOpen: false,
    manualIpOpen: false,
  };

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  const STAGE_FR = {
    starting: 'Démarrage de la connexion avec ta PS5…',
    connecting: 'Connexion à la PS5 en cours…',
    need_power: '⚡ APPUIE 1 SECONDE sur le bouton Power de ta PS5 !',
    reading_list: 'Lecture de la liste des sauvegardes sur la PS5…',
    choose_account: 'Choisis ton compte PSN ci-dessous…',
    downloading: 'Copie de tes sauvegardes GTA VI depuis la PS5…',
    decrypting: 'Déchiffrement de la sauvegarde en cours…',
    opening: 'Lecture de ta progression GTA VI…',
    fallback: 'GarlicSaves occupé — bascule automatique vers le serveur de secours…',
    backup: 'Déchiffrement via le serveur de secours Save Garage…',
    waitClosed: 'File d’attente GarlicSaves fermée — essai via secours/pool…',
    waitLimited: 'Limite temporaire GarlicSaves — reprise automatique…',
    pair_waiting_console: '📡 En attente de ta PS5 — ouvre « Transfert de données » puis « Save Garage Pairing » !',
    pair_reading: '🤝 PS5 connectée ! Échange des clés d’appairage en cours…',
    pair_key_retry: '⏳ Clés un peu lentes — sur ta PS5, resélectionne « Save Garage Pairing » !',
    paired: '✅ PS5 appairée avec succès !',
    done: '✅ Terminé !',
  };

  async function api(method, path, body) {
    const opts = { method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function fetchStatus(silent = false, refreshFw = false) {
    if (!silent) { S.loading = true; render(); }
    try {
      const r = await api('GET', '/api/ps5/status' + (refreshFw ? '?refreshFw=1' : ''));
      S.status = r.data;
      if (!r.ok && r.data?.error) S.errorBanner = r.data.error;
      else if (!silent) S.errorBanner = '';

      const job = S.status?.job || {};
      const slots = S.status?.slots || [];
      const selId = S.status?.selectionId || '';
      const curDecEntries = slots
        .filter(sl => sl.decrypt === null)
        .map(sl => `${selId}:${sl.file}:${sl.savedAt || ''}:${sl.size || ''}`);
      const autoSlot = slots.find(sl => sl.file === 'sdimg_sce_sdmemory');
      const anyActiveDecrypt = slots.some(sl => sl.decrypt && sl.decrypt !== 'waiting');
      const autoStillDecrypting = Boolean(
        job.kind === 'download' && job.status === 'done' && autoSlot && autoSlot.decrypt !== null
      );

      let reloadedNow = false;
      if (job.status === 'done' && job.id && job.id !== S.lastDoneJobId) {
        S.lastDoneJobId = job.id;
        if (job.kind === 'download') {
          if (autoStillDecrypting || anyActiveDecrypt) {
            S.waitNewSaveUntil = Date.now() + 90000;
            S.infoBanner = '⏳ Copie PS5 terminée ! Déchiffrement final de ta nouvelle sauvegarde [NEW] en cours (10–25 s)… Mise à jour automatique dès que c’est prêt !';
          } else {
            S.waitNewSaveUntil = Date.now() + 25000;
            S.infoBanner = '🎉 Nouvelle sauvegarde [NEW] récupérée et activée ! Les précédentes ont été passées en [ANCIEN].';
            if (typeof window.reloadTrackerSaves === 'function') {
              window.reloadTrackerSaves(true);
              reloadedNow = true;
            }
            window.GTA6Tools?.toast?.('🆕 Nouvelle sauvegarde [NEW] activée !');
            window.LeonidaV3?.onNewSaveSynced?.();
          }
        } else if (job.kind === 'pair') {
          S.infoBanner = '🎉 PS5 appairée avec succès ! Tu peux quitter l’écran Transfert de données sur ta PS5 et cliquer sur « Récupérer ma dernière save ».';
          window.LeonidaV3?.playSyncChime?.();
        }
      }

      if (S.lastDecryptedSet === null) {
        S.lastDecryptedSet = new Set(curDecEntries);
      } else {
        const hasNewlyDecrypted = curDecEntries.some(k => !S.lastDecryptedSet.has(k));
        curDecEntries.forEach(k => S.lastDecryptedSet.add(k));
        if (hasNewlyDecrypted) {
          if (!autoStillDecrypting && !anyActiveDecrypt) S.waitNewSaveUntil = 0;
          if (!reloadedNow) {
            S.infoBanner = '🆕 Nouvelle sauvegarde [NEW] déchiffrée et activée automatiquement ! Les précédentes sont passées en [ANCIEN].';
            if (typeof window.reloadTrackerSaves === 'function') window.reloadTrackerSaves(true);
            window.GTA6Tools?.toast?.('🆕 Nouvelle sauvegarde [NEW] chargée automatiquement !');
            window.LeonidaV3?.onNewSaveSynced?.();
          }
        }
      }

      const sStat = S.status?.garlic?.signin?.status;
      const signActive = sStat === 'starting' || sStat === 'waiting' || sStat === 'cooling';
      const sLink = S.status?.garlic?.signin?.link;
      if (sStat === 'waiting' && sLink && sLink !== S.lastOpenedLink) {
        S.lastOpenedLink = sLink;
        fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: sLink }) }).catch(() => {});
      }
      const waitingBgDecrypt = S.waitNewSaveUntil > Date.now() || anyActiveDecrypt || autoStillDecrypting;
      const needPoll = job.status === 'running' || signActive || waitingBgDecrypt;
      schedulePoll(needPoll ? 1500 : 0, waitingBgDecrypt);
    } catch (e) {
      S.errorBanner = 'Impossible de joindre le serveur local : ' + e.message;
    } finally {
      S.loading = false;
      render();
    }
  }

  function schedulePoll(ms, bgWatch = false) {
    if (S.pollTimer) { clearTimeout(S.pollTimer); S.pollTimer = null; }
    if (ms > 0 && (bgWatch || (S.host && document.body.contains(S.host)))) {
      S.pollTimer = setTimeout(() => fetchStatus(true), ms);
    }
  }

  async function runAction(action, body = {}, msg = '') {
    S.errorBanner = '';
    S.infoBanner = msg;
    render();
    const r = await api('POST', '/api/ps5/' + action, body);
    if (!r.ok) {
      S.errorBanner = `Erreur (${r.data?.error || 'HTTP ' + r.status}) ${r.data?.detail ? '— ' + r.data.detail : ''}`;
      S.infoBanner = '';
    } else if (action === 'discover') {
      S.discovered = r.data?.consoles || [];
      if (r.data?.autoConnected) {
        S.discovered = [];
        S.infoBanner = `✅ PS5 détectée et connectée automatiquement : ${r.data.autoConnected.name || r.data.autoConnected.host} !`;
      } else if (!S.discovered.length) {
        S.infoBanner = 'Aucune PS5 détectée automatiquement. Vérifie qu’elle est allumée sur le même réseau ou entre son IP manuellement ci-dessous.';
      }
    }
    await fetchStatus(true);
  }

  async function enableReachOutAndPair() {
    S.errorBanner = '';
    S.infoBanner = '📡 Activation de l’annonce directe vers ta PS5 et relance de l’appairage…';
    render();
    await api('POST', '/api/ps5/cancel', {});
    await api('POST', '/api/ps5/reachout', { on: true });
    await new Promise(r => setTimeout(r, 400));
    await runAction('pair', {}, '📡 Annonce directe activée ! Ouvre Transfert de données > Save Garage Pairing sur ta PS5.');
  }

  async function boostPoolKeysAndPair() {
    S.errorBanner = '';
    S.infoBanner = '🚀 Activation du Pool communautaire (clés + déchiffrement) et relance de l’appairage…';
    render();
    await api('POST', '/api/ps5/cancel', {});
    await api('POST', '/api/ps5/pool', { keys: true, crypt: true });
    await new Promise(r => setTimeout(r, 400));
    await runAction('pair', {}, '🚀 Pool activé ! Sur ta PS5, fais Retour puis resélectionne « Save Garage Pairing ».');
  }

  function renderPS5PairingGuide(isRunning, stageElapsed, reachOut) {
    return `
      <div style="margin-top:12px;padding:14px;border-radius:12px;background:rgba(56,232,255,0.07);border:1px solid rgba(56,232,255,0.35);">
        <div style="font-weight:800;font-size:14px;margin-bottom:8px;">🎮 Marche à suivre sur ta PS5 (à faire 1 seule fois) :</div>
        <ol style="margin:0;padding-left:20px;line-height:1.7;font-size:13px;">
          <li>Sur ta PS5, ouvre <b>⚙️ Paramètres</b> → <b>Système</b> → <b>Logiciel système</b> → <b>Transfert de données</b>.</li>
          <li>Appuie sur <b>Continuer</b> puis sélectionne <b>« Save Garage Pairing »</b> <i>(pas une autre PS5)</i>.</li>
          <li>Attends que cette fenêtre affiche <b>✅ PS5 appairée</b> (10 à 20 s).</li>
        </ol>
        <div style="margin-top:8px;font-size:12px;color:#fde68a;">
          💡 <b>C’est normal :</b> la PS5 peut afficher « Impossible de transférer » ou un code <code>CE-112025-1</code> une fois la clé échangée — ne t’inquiète pas, tant que LeonidaTracker passe au vert <b>✅ Appairée</b>, c’est réussi !
        </div>
        ${isRunning && (stageElapsed || 0) >= 10 ? `
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.1);display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
            <span style="font-size:12px;color:var(--muted);">La PS5 ne trouve pas « Save Garage Pairing » ?</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${!reachOut?.on ? `<button class="btn btn-primary" id="ps5-force-reachout" style="padding:6px 12px;font-size:12px;">📡 Envoyer un signal direct à la PS5</button>` : '<span class="badge b-done">📡 Signal direct actif</span>'}
              <button class="btn" id="ps5-fix-fw-inline" style="padding:6px 10px;font-size:12px;">🛡️ Vérifier pare-feu (Admin)</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderHeroCard({ fwOk, signedIn, signin, con, paired, isRunning, job, hasPending, pool, reachOut }) {
    const sStat = signin?.status || 'idle';
    const sBusy = sStat === 'starting' || sStat === 'waiting' || sStat === 'cooling';

    // Determine the single obvious next step
    if (!fwOk) {
      return `
        <div class="card" style="margin-bottom:16px;border-color:var(--amber);background:linear-gradient(135deg, rgba(245,158,11,0.14), var(--card) 60%);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
            <div>
              <div style="font-size:18px;font-weight:900;">① Autoriser la PS5 dans le pare-feu Windows</div>
              <div style="font-size:13px;color:var(--muted);margin-top:4px;">Indispensable pour que ta PS5 puisse voir ton PC sur le réseau local (1 clic Administrateur).</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="hero-fw-fix" style="padding:12px 20px;font-size:14px;">🛡️ Configurer le pare-feu (Admin)</button>
              <button class="btn" id="hero-fw-refresh">↻ Revérifier</button>
            </div>
          </div>
        </div>
      `;
    }

    if (!signedIn) {
      return `
        <div class="card" style="margin-bottom:16px;border-color:var(--cyan);background:linear-gradient(135deg, rgba(56,232,255,0.12), var(--card) 60%);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
            <div>
              <div style="font-size:18px;font-weight:900;">② Connecter ton compte GarlicSaves</div>
              <div style="font-size:13px;color:var(--muted);margin-top:4px;">Sert uniquement à déchiffrer la couche de sécurité PS5 (100 % lecture seule).</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary" id="ps5-signin" style="padding:12px 20px;font-size:14px;" ${sBusy ? 'disabled' : ''}>🔑 Se connecter à GarlicSaves</button>
              ${sBusy ? `<button class="btn" id="ps5-signin-cancel" style="border-color:#f43f5e;color:#fda4af;">⛔ Annuler</button>` : ''}
            </div>
          </div>
          ${sStat === 'starting' ? `<div class="tip-box" style="margin-top:12px;">⏳ Demande du code d’autorisation au serveur GarlicSaves…</div>` : ''}
          ${sStat === 'cooling' ? `<div class="tip-box" style="margin-top:12px;">⏳ Limite temporaire GarlicSaves — reprise auto dans <b>${signin.waitLeft || '?'} s</b>…</div>` : ''}
          ${sStat === 'waiting' && signin?.code ? `
            <div style="margin-top:12px;padding:14px;border-radius:12px;background:var(--bg);border:1px solid var(--cyan);text-align:center;">
              <div style="font-size:12px;color:var(--muted);">Saisis ce code sur la page GarlicSaves (expire dans ${signin.expiresIn || '?'} s) :</div>
              <div style="font-size:28px;font-weight:900;letter-spacing:4px;color:var(--cyan);margin:6px 0;">${esc(signin.code)}</div>
              <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                <button class="btn" id="ps5-copy-code">📋 Copier le code</button>
                ${signin.link ? `<button class="btn btn-primary" id="ps5-open-garlic">↗ Ouvrir GarlicSaves</button>` : ''}
              </div>
            </div>
          ` : ''}
          ${sStat === 'error' ? `<div class="tip-box" style="margin-top:10px;border-color:#f43f5e;background:rgba(244,63,94,0.14);color:#fecdd3;">⚠️ ${esc(signin.error || 'erreur')} ${signin.http ? '(HTTP ' + signin.http + ')' : ''} ${signin.retryIn ? '— réessaie dans ' + signin.retryIn + ' s' : ''}</div>` : ''}
        </div>
      `;
    }

    if (!con) {
      return `
        <div class="card" style="margin-bottom:16px;border-color:var(--pink);background:linear-gradient(135deg, rgba(255,95,135,0.12), var(--card) 60%);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
            <div>
              <div style="font-size:18px;font-weight:900;">③ Trouver ta PlayStation 5 sur le réseau</div>
              <div style="font-size:13px;color:var(--muted);margin-top:4px;">Allume ta PS5 sur le menu principal (même Wi-Fi ou câble que ton PC), puis clique ci-dessous.</div>
            </div>
            <button class="btn btn-primary" id="ps5-discover" style="padding:12px 22px;font-size:14px;" ${isRunning ? 'disabled' : ''}>🔍 Détecter ma PS5</button>
          </div>
          ${S.discovered.length ? `
            <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
              ${S.discovered.map(c => `<button class="btn btn-primary" data-connect="${esc(c.host)}">🎮 Connecter ${esc(c.name || c.host)} (${esc(c.host)})</button>`).join('')}
            </div>
          ` : ''}
          <details id="ps5-manual-det" style="margin-top:12px;" ${S.manualIpOpen ? 'open' : ''}>
            <summary style="cursor:pointer;font-size:12px;color:var(--muted);">Saisir l’adresse IP de la PS5 manuellement</summary>
            <div style="display:flex;gap:8px;margin-top:8px;max-width:380px;">
              <input type="text" id="ps5-manual-ip" placeholder="Ex. 192.168.1.50" class="set-ctl" style="flex:1;" />
              <button class="btn" id="ps5-connect-ip" ${isRunning ? 'disabled' : ''}>Connecter</button>
            </div>
          </details>
        </div>
      `;
    }

    if (!paired) {
      return `
        <div class="card" style="margin-bottom:16px;border-color:var(--pink);background:linear-gradient(135deg, rgba(255,95,135,0.13), var(--card) 60%);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
            <div>
              <div style="font-size:18px;font-weight:900;">③ Appairer <span class="private-blur">${esc(con.name || con.host)}</span> (1 seule fois)</div>
              <div style="font-size:13px;color:var(--muted);margin-top:4px;">Clique d’abord sur <b>Lancer l’appairage</b> ici, puis sélectionne <b>Save Garage Pairing</b> sur ta PS5.</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${!isRunning
                ? `<button class="btn btn-primary" id="ps5-pair" style="padding:12px 22px;font-size:14px;">🔗 Lancer l’appairage</button>`
                : `<button class="btn" id="ps5-cancel" style="border-color:#f43f5e;color:#fda4af;padding:10px 16px;">⛔ Annuler l’appairage</button>`}
            </div>
          </div>
          ${renderPS5PairingGuide(isRunning, job.stageElapsed, reachOut)}
        </div>
      `;
    }

    // All 3 prerequisites done -> Step 4: One-click Download!
    return `
      <div class="card" style="margin-bottom:16px;border-color:#22c55e;background:linear-gradient(135deg, rgba(34,197,94,0.12), rgba(18,22,37,0.96) 60%);">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
          <div>
            <div style="font-size:19px;font-weight:900;">④ Mettre à jour ma progression depuis <span class="private-blur">${esc(con.name || 'la PS5')}</span></div>
            <div style="font-size:13px;color:var(--muted);margin-top:4px;">
              Laisse ta PS5 sur le <b>menu principal</b>, clique sur le bouton, puis appuie <b>1 seconde sur le bouton Power de la console</b> quand demandé.
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <button class="btn btn-primary" id="ps5-download" style="padding:13px 22px;font-size:15px;" ${isRunning ? 'disabled' : ''}>
              ⬇️ Récupérer ma dernière save PS5
            </button>
            ${hasPending && !isRunning ? `
              <button class="btn" id="ps5-retry-decrypt" style="padding:12px 16px;">🔄 Finir le déchiffrement (sans PS5)</button>
            ` : ''}
            ${isRunning ? `<button class="btn" id="ps5-cancel" style="border-color:#f43f5e;color:#fda4af;">⛔ Annuler</button>` : ''}
          </div>
        </div>
        <div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:10px;font-size:12px;color:var(--muted);">
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="ps5-reuse-cache" ${S.reuseCache ? 'checked' : ''} />
            <span>⚡ Mode rapide : réutiliser le cache des saves inchangées (5× plus rapide)</span>
          </label>
          ${pool.available && (!pool.keys || !pool.crypt) ? `
            <button class="btn" id="ps5-fast-pool" style="padding:4px 10px;font-size:11.5px;border-color:var(--cyan);color:var(--cyan);">🚀 Activer le Pool communautaire (recommandé)</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  async function boostPoolAndRetry() {
    S.errorBanner = '';
    S.infoBanner = '🚀 Activation du Pool communautaire et relance immédiate du déchiffrement (sans PS5)…';
    render();
    await api('POST', '/api/ps5/pool', { keys: true, crypt: true });
    await api('POST', '/api/ps5/cancel', {});
    await new Promise(r => setTimeout(r, 500));
    await runAction('retry-decrypt', {}, '🚀 Déchiffrement relancé avec le Pool communautaire (depuis les fichiers déjà sur ton PC) !');
  }

  function fmtDur(sec) {
    const s = Math.max(0, Math.floor(Number(sec || 0)));
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m} min ${String(r).padStart(2, '0')} s`;
  }

  function renderDownloadTimeline(job, pool) {
    if (job.kind !== 'download') return '';
    const st = job.stage || 'starting';
    const order = {
      starting: 0, connecting: 0, need_power: 0,
      reading_list: 1, choose_account: 1,
      downloading: 2,
      decrypting: 3, fallback: 3, backup: 3, waitClosed: 3, waitLimited: 3,
      opening: 4, done: 5,
    };
    const idx = job.status === 'done' ? 5 : (order[st] ?? 0);
    const filesN = (job.progress && typeof job.progress === 'object') ? job.progress.files : null;
    const steps = [
      { n: 0, lbl: '① PS5 & Power' },
      { n: 1, lbl: '② Compte PSN' },
      { n: 2, lbl: filesN ? `③ Copie (${filesN} fich.)` : '③ Copie PS5' },
      { n: 3, lbl: '④ Déchiffrement' },
      { n: 4, lbl: '⑤ Analyse 100 %' },
    ];

    const cryptoEntries = Object.entries(job.crypto || {});
    let cryptoHtml = '';
    if (idx === 3 || cryptoEntries.length) {
      const cards = cryptoEntries.map(([fname, c]) => {
        const srvMap = { garlic: '🧄 GarlicSaves', backup: '🛡️ Serveur de secours', pool: '🌐 Pool communautaire', both: '⚡ GarlicSaves + Secours' };
        const srv = srvMap[c.service] || (c.service || 'Serveur');
        let detail = '⏳ En attente de réponse du serveur…';
        if (c.status === 'limited' && c.wait?.why === 'closed') {
          detail = `⏸️ File gratuite GarlicSaves temporairement fermée (${c.wait.waiting ?? 0} en attente)`;
        } else if (c.status === 'limited') {
          detail = '⏸️ Limite temporaire GarlicSaves atteinte — nouvel essai automatique';
        } else if (c.status === 'queued') {
          detail = `⏳ En file d’attente${c.position != null ? ' — position #' + c.position : ''}${c.eta ? ' (~' + fmtDur(c.eta) + ')' : ''}`;
        } else if (c.status === 'sending' || c.status === 'working' || c.status === 'decrypting') {
          detail = '⚡ Déchiffrement actif en cours…';
        } else if (c.status === 'done') {
          detail = '✅ Fichier déchiffré !';
        }
        return `
          <div style="padding:10px 12px;border-radius:10px;background:var(--bg);border:1px solid var(--border-strong);margin-top:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="font-weight:800;font-size:13px;">🔐 ${esc(fname)} <span style="font-weight:600;color:var(--muted);">• ${esc(srv)}</span></div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${c.elapsed != null ? `<span class="badge b-info">⏱️ ${fmtDur(c.elapsed)}</span>` : ''}
                ${c.backupIn != null ? `<span class="badge b-prog">🔄 Secours dans ${fmtDur(c.backupIn)}</span>` : ''}
              </div>
            </div>
            <div style="font-size:12.5px;color:#e2e8f0;margin-top:5px;">${esc(detail)}</div>
          </div>
        `;
      }).join('');

      cryptoHtml = `
        <div style="margin-top:10px;">
          <div style="font-size:12px;color:#86efac;margin-bottom:4px;">
            ✅ <b>Copie PS5 terminée (${filesN || '?'} fichiers sur ton PC) :</b> tu peux jouer ou éteindre ta PS5, tout se termine sur ton PC !
          </div>
          ${cards}
          ${pool.available && (!pool.crypt || !pool.keys) ? `
            <div style="margin-top:10px;padding:12px 14px;border-radius:10px;background:rgba(245,158,11,0.16);border:1px solid #f59e0b;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div style="font-size:12.5px;color:#fef3c7;">
                <b>⚠️ File gratuite GarlicSaves fermée :</b> ne reste pas bloqué à attendre ! Clique ici pour activer le <b>Pool communautaire</b> (PS5 bénévoles) et relancer le déchiffrement <b>sans retoucher à ta PS5</b>.
              </div>
              <button class="btn btn-primary" id="ps5-boost-pool-live" style="padding:8px 14px;font-size:12.5px;">🚀 Activer le Pool + Relancer (sans PS5)</button>
            </div>
          ` : `
            <div style="margin-top:8px;font-size:12px;color:var(--muted);">
              🌐 Pool communautaire actif — LeonidaTracker réessaie automatiquement dès qu’une PS5 bénévole ou le serveur de secours se libère.
            </div>
          `}
        </div>
      `;
    }

    return `
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:12px;">
        ${steps.map(s => `
          <div class="wiz-step ${idx > s.n ? 'done' : (idx === s.n ? 'active' : '')}" style="text-align:center;font-size:11px;padding:7px 4px;cursor:default;">
            ${idx > s.n ? '✅ ' : (idx === s.n ? '⏳ ' : '')}${esc(s.lbl)}
          </div>
        `).join('')}
      </div>
      ${cryptoHtml}
    `;
  }

  function render() {
    if (!S.host || !document.body.contains(S.host)) return;
    if (S.loading && !S.status) {
      S.host.innerHTML = '<div class="loading">Connexion au moteur local de synchronisation PS5…</div>';
      return;
    }
    const st = S.status || {};
    const con = st.console;
    const paired = Boolean(st.paired);
    const garlic = st.garlic || {};
    const signedIn = Boolean(garlic.signedIn);
    const signin = garlic.signin || null;
    const pool = st.pool || {};
    const reachOut = st.reachOut || {};
    const fw = st.firewall || {};
    const job = st.job || {};
    const isRunning = job.status === 'running';
    const pending = st.pendingDecrypt || {};
    const pendObj = (pending.pending && typeof pending.pending === 'object') ? pending.pending : null;
    const hasPending = Boolean(pendObj && (pendObj.date || pendObj.slotCount || pendObj.available || pendObj.session));
    const slots = st.slots || [];

    const pubReal = Array.isArray(fw.publicReal) ? fw.publicReal : (fw.public || []);
    const fwOk = Boolean(fw.checked && !fw.needsRules && !pubReal.length);

    const step1 = fwOk;
    const step2 = signedIn;
    const step3 = Boolean(con && paired);
    const curStep = !step1 ? 1 : (!step2 ? 2 : (!step3 ? 3 : 4));

    const cryptoList = Object.values(job.crypto || {});
    const garlicClosedNow = isRunning && cryptoList.some(c => c.status === 'limited' && c.wait?.why === 'closed');
    const garlicLimitedNow = isRunning && cryptoList.some(c => c.status === 'limited');
    const jobTitleText = job.status === 'error'
      ? ('Échec : ' + (typeof job.error === 'object' ? (job.error?.detail || job.error?.code || 'erreur') : (job.error || 'erreur inconnue')))
      : (garlicClosedNow
          ? 'En attente : file gratuite GarlicSaves fermée (serveur de secours occupé)'
          : (garlicLimitedNow ? 'En attente : limite temporaire GarlicSaves' : (STAGE_FR[job.stage] || 'Opération en cours')));

    S.host.innerHTML = `
      <div class="tip-box" style="margin-bottom:12px;border-color:#22c55e;background:rgba(34,197,94,0.10);color:#dcfce7;font-size:12.5px;">
        <b>🔒 100 % lecture seule côté PS5 :</b> LeonidaTracker lit uniquement ta sauvegarde GTA VI sans jamais rien modifier ni renvoyer sur ta console.
      </div>

      <div class="wiz-stepper" style="margin-bottom:14px;">
        <div class="wiz-step ${step1 ? 'done' : (curStep === 1 ? 'active' : '')}" style="text-align:center;cursor:default;">${step1 ? '✅' : '①'} Pare-feu</div>
        <div class="wiz-step ${step2 ? 'done' : (curStep === 2 ? 'active' : '')}" style="text-align:center;cursor:default;">${step2 ? '✅' : '②'} GarlicSaves</div>
        <div class="wiz-step ${step3 ? 'done' : (curStep === 3 ? 'active' : '')}" style="text-align:center;cursor:default;">${step3 ? '✅' : '③'} PS5 Appairée</div>
        <div class="wiz-step ${curStep === 4 ? 'active' : ''}" style="text-align:center;cursor:default;">④ Récupérer save</div>
      </div>

      ${S.errorBanner ? `<div class="tip-box" style="margin-bottom:12px;border-color:#f43f5e;background:rgba(244,63,94,0.14);color:#fecdd3;"><b>⚠️ Attention :</b> ${esc(S.errorBanner)}</div>` : ''}
      ${S.infoBanner ? `<div class="tip-box" style="margin-bottom:12px;border-color:var(--cyan);">${esc(S.infoBanner)}</div>` : ''}

      ${renderHeroCard({ fwOk, signedIn, signin, con, paired, isRunning, job, hasPending, pool, reachOut })}

      ${isRunning || job.status === 'error' || job.status === 'done' ? `
        <div class="card" style="margin-bottom:16px;border-color:${job.needPower || garlicClosedNow ? '#f59e0b' : (job.status === 'error' ? '#f43f5e' : (job.status === 'done' ? '#22c55e' : 'var(--cyan)'))};">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div style="font-weight:800;font-size:15px;">
              ${garlicClosedNow ? '⏸️ ' : (isRunning ? '⏳ ' : (job.status === 'done' ? '✅ ' : '❌ '))}
              ${esc(jobTitleText)}
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              ${job.elapsed != null && isRunning ? `<span class="badge b-info">⏱️ ${Math.floor(job.elapsed)} s</span>` : ''}
              ${job.slotCount ? `<span class="badge b-prog">💾 ${job.slotIndex || 0}/${job.slotCount}</span>` : ''}
              <span class="badge ${isRunning ? 'b-prog' : (job.status === 'done' ? 'b-done' : 'b-todo')}">${esc(job.status === 'error' ? 'erreur' : (job.stage || job.status || ''))}</span>
            </div>
          </div>

          ${isRunning ? `
            <div style="margin-top:10px;height:8px;border-radius:999px;background:rgba(255,255,255,0.08);overflow:hidden;">
              <div style="height:100%;width:${typeof job.progress === 'number' ? Math.max(8, Math.min(100, Math.round(job.progress * (job.progress <= 1 ? 100 : 1)))) : (job.stage === 'opening' ? 92 : (job.stage === 'decrypting' ? 74 : (job.stage === 'downloading' ? 54 : (job.stage === 'choose_account' || job.stage === 'reading_list' ? 35 : 18))))}%;background:linear-gradient(90deg, var(--pink), var(--cyan));transition:width 0.3s ease;"></div>
            </div>
          ` : ''}

          ${renderDownloadTimeline(job, pool)}

          ${job.needPower ? `
            <div class="tip-box" style="margin-top:12px;border-color:#f59e0b;background:rgba(245,158,11,0.20);color:#fef3c7;font-size:14px;padding:14px;">
              <b>⚡ ACTION SUR TA PS5 MAINTENANT :</b><br/>
              Appuie <b>1 seconde</b> sur le <b>bouton Power physique de la PS5</b> (sur la console, pas sur la manette !) jusqu’au <b>1er bip</b>, puis relâche aussitôt.
            </div>
          ` : ''}

          ${job.stage === 'pair_key_retry' && isRunning ? `
            <div class="tip-box" style="margin-top:10px;border-color:#f59e0b;background:rgba(245,158,11,0.16);color:#fef3c7;">
              <div><b>🔄 Clés un peu lentes (serveur GarlicSaves chargé) :</b> sur ta PS5, fais <b>Retour (O)</b> et resélectionne <b>« Save Garage Pairing »</b> dans Transfert de données !</div>
              ${pool.available && !pool.keys ? `
                <div style="margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:12px;">💡 Active le <b>Pool communautaire (clés)</b> pour utiliser les relais bénévoles en renfort :</span>
                  <button class="btn btn-primary" id="ps5-boost-pool-pair" style="padding:7px 13px;font-size:12px;">🚀 Activer le Pool (clés) + Relancer</button>
                </div>
              ` : '<div style="margin-top:6px;font-size:12px;color:#86efac;">🌐 Pool communautaire actif — resélectionne simplement « Save Garage Pairing » sur la PS5.</div>'}
            </div>
          ` : ''}

          ${Array.isArray(job.accounts) && job.accounts.length ? `
            <div style="margin-top:12px;">
              <div style="font-weight:800;margin-bottom:8px;">👤 Choisis ton compte PSN sur la PS5 :</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${job.accounts.map((acc, idx) => {
                  const nSaves = acc.files ?? acc.saves ?? acc.count;
                  const extra = nSaves != null ? ` (${nSaves} fichiers)` : (acc.title ? ` (${acc.title})` : '');
                  return `<button class="btn btn-primary" data-acc="${idx}" style="padding:10px 16px;">${esc(acc.name || acc.id || acc.owner)}${esc(extra)}</button>`;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${job.line || job.queue?.position ? `
            <div style="margin-top:8px;font-size:12.5px;color:var(--cyan);">
              ${job.queue?.position ? `⏳ File d’attente GarlicSaves : position <b>#${esc(job.queue.position)}</b> ` : ''}
              ${job.line ? esc(job.line) : ''}
            </div>
          ` : ''}

          ${job.hint ? `<div style="margin-top:8px;font-size:12px;color:#fde68a;">💡 ${esc(job.hint)}</div>` : ''}

          ${job.status === 'error' && (job.error === 'garlic_unavailable' || job.error?.code === 'garlic_unavailable') ? `
            <div class="tip-box" style="margin-top:10px;">
              <b>💡 Astuce :</b> Tes sauvegardes sont déjà copiées sur ton PC ! Active le <b>Pool communautaire</b> puis clique sur <b>🔄 Finir le déchiffrement (sans PS5)</b>.
            </div>
          ` : ''}

          ${(job.log || []).length ? `
            <details id="ps5-log-det" style="margin-top:10px;" ${(S.logOpen || job.status === 'error') ? 'open' : ''}>
              <summary style="cursor:pointer;font-size:12px;color:var(--muted);">Voir le journal technique (${job.log.length} lignes)</summary>
              <pre style="margin:8px 0 0;padding:10px;border-radius:8px;background:#090b12;color:#94a3b8;font-size:11px;max-height:180px;overflow:auto;white-space:pre-wrap;">${esc(job.log.map(l => typeof l === 'string' ? l : (l?.m || JSON.stringify(l))).join('\n'))}</pre>
            </details>
          ` : ''}
        </div>
      ` : ''}

      <details id="ps5-adv-det" class="card" style="margin-bottom:16px;" ${S.advOpen ? 'open' : ''}>
        <summary style="cursor:pointer;font-weight:800;font-size:14px;">🔧 Statut détaillé & Options avancées (PS5, Pool communautaire, Pare-feu)</summary>
        <div class="grid-3" style="margin-top:12px;margin-bottom:12px;">
          <div class="row-card ${con && paired ? 'is-done' : ''}">
            <div class="row-top">
              <div>
                <div class="row-title">🎮 PlayStation 5</div>
                <div class="row-orig private-blur">${con ? esc(con.name || con.host) + (con.host ? ' (' + esc(con.host) + ')' : '') : 'Non détectée'}</div>
              </div>
              <span class="badge ${con && paired ? 'b-done' : 'b-todo'}">${con && paired ? '✅ Appairée' : (con ? 'Non appairée' : 'Off')}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
              <button class="btn" id="adv-discover" ${isRunning ? 'disabled' : ''}>🔍 Redétecter</button>
              ${con && !paired ? `<button class="btn btn-primary" id="adv-pair" ${isRunning ? 'disabled' : ''}>🔗 Appairer</button>` : ''}
            </div>
          </div>

          <div class="row-card ${signedIn ? 'is-done' : ''}">
            <div class="row-top">
              <div>
                <div class="row-title">🧄 GarlicSaves</div>
                <div class="row-orig private-blur">${signedIn ? ('Connecté : ' + esc(garlic.username || 'OK')) : 'Non connecté'}</div>
              </div>
              <span class="badge ${signedIn ? 'b-done' : 'b-todo'}">${signedIn ? '✅ OK' : 'Off'}</span>
            </div>
          </div>

          <div class="row-card ${fwOk ? 'is-done' : ''}">
            <div class="row-top">
              <div>
                <div class="row-title">🛡️ Pare-feu Windows</div>
                <div class="row-orig">${fwOk ? 'Réseau Privé + ports PS5 OK' : 'À configurer'}</div>
              </div>
              <span class="badge ${fwOk ? 'b-done' : 'b-prog'}">${fwOk ? '✅ OK' : '⚠️'}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
              <button class="btn" id="ps5-refresh">↻ Rafraîchir</button>
              <button class="btn" id="ps5-fix-fw">🛡️ Pare-feu</button>
              <button class="btn" id="ps5-open-dir">📂 Dossier</button>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:16px;padding-top:8px;border-top:1px solid var(--border);font-size:13px;">
          ${pool.available ? `
            <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
              <input type="checkbox" id="ps5-pool-keys" ${pool.keys ? 'checked' : ''} />
              <span>🌐 Pool communautaire (clés)</span>
            </label>
            <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
              <input type="checkbox" id="ps5-pool-crypt" ${pool.crypt ? 'checked' : ''} />
              <span>🌐 Pool communautaire (déchiffrement)</span>
            </label>
          ` : ''}
          ${reachOut.available ? `
            <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
              <input type="checkbox" id="ps5-reachout-chk" ${reachOut.on ? 'checked' : ''} />
              <span>📡 Annonce directe PC → PS5 (si la PS5 ne trouve pas Save Garage Pairing)</span>
            </label>
          ` : ''}
        </div>
      </details>

      ${slots.length ? `
        <div class="card">
          <div style="font-weight:800;margin-bottom:8px;">💾 Autres emplacements de sauvegarde de cette session (${slots.length})</div>
          <div class="item-list">
            ${slots.map(sl => `
              <div class="item-pill ${!sl.decrypt ? 'done' : ''}">
                <div>
                  <div><b>${esc(sl.subtitle || sl.file)}</b></div>
                  <div class="item-desc">${esc(sl.file)} ${sl.savedAt ? '• ' + esc(sl.savedAt) : ''}</div>
                </div>
                ${sl.decrypt
                  ? (sl.decrypt !== 'waiting'
                      ? '<span class="badge b-prog">⏳ Déchiffrement auto en cours…</span>'
                      : `<button class="btn" data-decrypt-slot="${esc(sl.file)}" ${isRunning ? 'disabled' : ''}>🔓 Déchiffrer</button>`)
                  : '<span class="badge b-done">✅ Déchiffrée</span>'}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;

    const q = (id) => document.getElementById(id);
    if (q('ps5-adv-det')) q('ps5-adv-det').ontoggle = (e) => { S.advOpen = e.target.open; };
    if (q('ps5-log-det')) q('ps5-log-det').ontoggle = (e) => { S.logOpen = e.target.open; };
    if (q('ps5-manual-det')) q('ps5-manual-det').ontoggle = (e) => { S.manualIpOpen = e.target.open; };
    const fixFw = async () => {
      const r = await api('POST', '/api/system/firewall-fix', {});
      S.infoBanner = r.data?.message || '🛡️ Demande Administrateur Windows ouverte pour configurer le pare-feu PS5.';
      render();
      setTimeout(() => fetchStatus(true, true), 4500);
    };

    if (q('hero-fw-fix')) q('hero-fw-fix').onclick = fixFw;
    if (q('hero-fw-refresh')) q('hero-fw-refresh').onclick = () => fetchStatus(false, true);
    if (q('ps5-refresh')) q('ps5-refresh').onclick = () => fetchStatus(false, true);
    if (q('ps5-fix-fw')) q('ps5-fix-fw').onclick = fixFw;
    if (q('ps5-fix-fw-inline')) q('ps5-fix-fw-inline').onclick = fixFw;
    if (q('ps5-open-dir')) q('ps5-open-dir').onclick = () => api('POST', '/api/system/open-folder', {});

    if (q('ps5-discover')) q('ps5-discover').onclick = () => runAction('discover', {}, '🔍 Recherche de ta PS5 sur le réseau local…');
    if (q('adv-discover')) q('adv-discover').onclick = () => runAction('discover', {}, '🔍 Recherche de ta PS5…');
    if (q('ps5-connect-ip')) q('ps5-connect-ip').onclick = () => {
      const ip = (q('ps5-manual-ip')?.value || '').trim();
      if (ip) runAction('connect', { host: ip }, 'Connexion à la PS5 (' + ip + ')…');
    };
    if (q('ps5-pair')) q('ps5-pair').onclick = () => runAction('pair', {}, '📡 Écoute d’appairage active ! Ouvre Transfert de données > Save Garage Pairing sur ta PS5.');
    if (q('adv-pair')) q('adv-pair').onclick = () => runAction('pair', {}, '📡 Écoute d’appairage active !');
    if (q('ps5-force-reachout')) q('ps5-force-reachout').onclick = enableReachOutAndPair;
    if (q('ps5-boost-pool-pair')) q('ps5-boost-pool-pair').onclick = boostPoolKeysAndPair;

    if (q('ps5-signin')) q('ps5-signin').onclick = () => { S.lastOpenedLink = null; runAction('signin', {}, 'Demande du code de connexion GarlicSaves…'); };
    if (q('ps5-signin-cancel')) q('ps5-signin-cancel').onclick = () => runAction('signin-cancel', {}, 'Connexion annulée.');
    if (q('ps5-copy-code')) q('ps5-copy-code').onclick = () => {
      const code = S.status?.garlic?.signin?.code;
      if (code) navigator.clipboard?.writeText(code).then(() => window.GTA6Tools?.toast?.('📋 Code copié : ' + code));
    };
    if (q('ps5-open-garlic')) q('ps5-open-garlic').onclick = () => {
      const link = S.status?.garlic?.signin?.link;
      if (link) fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: link }) });
    };

    if (q('ps5-download')) q('ps5-download').onclick = () => runAction('download', { reuse: S.reuseCache }, 'Connexion à ta PS5 pour récupérer la sauvegarde…');
    if (q('ps5-retry-decrypt')) q('ps5-retry-decrypt').onclick = () => runAction('retry-decrypt', {}, 'Reprise du déchiffrement depuis les fichiers déjà copiés…');
    if (q('ps5-cancel')) q('ps5-cancel').onclick = () => runAction('cancel', {}, 'Annulation demandée…');

    if (q('ps5-reuse-cache')) q('ps5-reuse-cache').onchange = (e) => { S.reuseCache = e.target.checked; };
    if (q('ps5-fast-pool')) q('ps5-fast-pool').onclick = () => runAction('pool', { keys: true, crypt: true }, '🚀 Pool communautaire activé !');
    if (q('ps5-boost-pool-live')) q('ps5-boost-pool-live').onclick = boostPoolAndRetry;
    if (q('ps5-pool-keys')) q('ps5-pool-keys').onchange = (e) => runAction('pool', { keys: e.target.checked, crypt: Boolean(pool.crypt) });
    if (q('ps5-pool-crypt')) q('ps5-pool-crypt').onchange = (e) => runAction('pool', { keys: Boolean(pool.keys), crypt: e.target.checked });
    if (q('ps5-reachout-chk')) q('ps5-reachout-chk').onchange = (e) => runAction('reachout', { on: e.target.checked }, e.target.checked ? '📡 Annonce directe PC → PS5 activée.' : 'Annonce directe désactivée.');

    S.host.querySelectorAll('[data-connect]').forEach(btn => {
      btn.onclick = () => runAction('connect', { host: btn.dataset.connect }, 'Connexion à la PS5…');
    });
    S.host.querySelectorAll('[data-acc]').forEach(btn => {
      const acc = (job.accounts || [])[Number(btn.dataset.acc)];
      if (acc) btn.onclick = () => runAction('choose-account', { owner: acc.id || acc.owner, title: acc.title ?? null }, 'Compte sélectionné, copie des sauvegardes en cours…');
    });
    S.host.querySelectorAll('[data-decrypt-slot]').forEach(btn => {
      btn.onclick = () => {
        S.waitNewSaveUntil = Date.now() + 90000;
        runAction('decrypt-slot', { selectionId: st.selectionId, file: btn.dataset.decryptSlot }, '⏳ Déchiffrement de cet emplacement en cours… Le tracker se mettra à jour automatiquement.');
      };
    });
  }

  function startDownload() {
    runAction('download', { reuse: S.reuseCache }, 'Connexion à ta PS5 pour récupérer la sauvegarde…');
  }

  function mount(hostEl) {
    S.host = hostEl;
    fetchStatus(false);
  }

  function unmount() {
    if (S.pollTimer) { clearTimeout(S.pollTimer); S.pollTimer = null; }
  }

  return { mount, unmount, startDownload };
})();
