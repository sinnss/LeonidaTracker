// 🪄 Assistant de 1er lancement LeonidaTracker (4 étapes : Langue → Pare-feu → GarlicSaves → PS5)
window.LeonidaWizard = (() => {
  const DONE_KEY = 'leonida-onboarded-v1';

  let overlayEl = null;
  let step = 0; // 0: Langue, 1: Pare-feu, 2: GarlicSaves, 3: PS5
  let ps5Status = null;
  let discovered = [];
  let msg = '';
  let err = '';
  let pollTimer = null;
  let busy = false;
  let lastOpenedLink = null;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function isDone() {
    try { return localStorage.getItem(DONE_KEY) === '1'; } catch (_) { return false; }
  }

  function markDone() {
    try { localStorage.setItem(DONE_KEY, '1'); } catch (_) {}
  }

  function stopPoll() {
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  }

  async function fetchStatus(silent = false, refreshFw = false) {
    try {
      const r = await fetch('/api/ps5/status' + (refreshFw ? '?refreshFw=1' : ''));
      ps5Status = await r.json();
      if (!silent) err = '';
    } catch (e) {
      if (!silent) err = e.message;
    }
    render();
    // Auto-poll while waiting for GarlicSaves sign-in or PS5 pairing
    const sStat = ps5Status?.garlic?.signin?.status;
    const pendingSign = sStat === 'starting' || sStat === 'waiting' || sStat === 'cooling';
    const running = ps5Status?.job?.status === 'running';
    const sLink = ps5Status?.garlic?.signin?.link;
    if (sStat === 'waiting' && sLink && sLink !== lastOpenedLink) {
      lastOpenedLink = sLink;
      fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: sLink }) }).catch(() => {});
    }
    stopPoll();
    if (overlayEl && overlayEl.style.display !== 'none' && (pendingSign || running)) {
      pollTimer = setTimeout(() => fetchStatus(true), 1500);
    }
  }

  async function postPS5(action, body = {}, info = '') {
    busy = true;
    err = '';
    msg = info;
    render();
    try {
      const r = await fetch('/api/ps5/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        err = d.detail || d.error || ('HTTP ' + r.status);
        msg = '';
      } else if (action === 'discover') {
        discovered = d.consoles || [];
        if (d.autoConnected) {
          discovered = [];
          msg = `✅ PS5 détectée et connectée : ${d.autoConnected.name || d.autoConnected.host} ! Clique maintenant sur « Lancer l'appairage ».`;
        } else if (!discovered.length) {
          msg = 'Aucune PS5 détectée automatiquement. Tu peux aussi entrer son IP ci-dessous.';
        }
      } else if (action === 'signin' && d.url) {
        msg = 'Page de connexion GarlicSaves prête — connecte-toi puis reviens ici.';
      }
    } catch (e) {
      err = e.message;
      msg = '';
    } finally {
      busy = false;
      await fetchStatus(true);
    }
  }

  function renderStepBody() {
    const curLang = window.LeonidaI18n ? window.LeonidaI18n.getLang() : 'fr';
    const langs = window.LeonidaI18n ? window.LeonidaI18n.LANGS : [{ code: 'fr', flag: '🇫🇷', name: 'Français' }];

    if (step === 0) {
      return `
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:22px;font-weight:900;">🌍 Choisis ta langue / Choose your language</div>
          <div style="font-size:13px;color:var(--muted);margin-top:4px;">Toute l'interface et le Coach IA s'adaptent instantanément (modifiable à tout moment dans Options).</div>
        </div>
        <div class="wiz-lang-grid">
          ${langs.map(l => `
            <button class="wiz-lang-card ${curLang === l.code ? 'active' : ''}" data-wiz-lang="${l.code}">
              <span style="font-size:28px;">${l.flag}</span>
              <span style="font-weight:800;font-size:14px;">${esc(l.name)}</span>
            </button>
          `).join('')}
        </div>
      `;
    }

    const st = ps5Status || {};
    const fw = st.firewall || {};
    const pubReal = Array.isArray(fw.publicReal) ? fw.publicReal : (fw.public || []);
    const fwOk = Boolean(fw.checked && !fw.needsRules && !pubReal.length);
    const garlic = st.garlic || {};
    const signedIn = Boolean(garlic.signedIn);
    const signin = garlic.signin || null;
    const con = st.console || null;
    const paired = Boolean(st.paired);

    if (step === 1) {
      return `
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:20px;font-weight:900;">🛡️ Étape 2 — Réseau Privé & Pare-feu Windows</div>
          <div style="font-size:13px;color:var(--muted);margin-top:4px;">Pour que ta PS5 puisse envoyer ta sauvegarde à ton PC (100 % local), Windows doit autoriser les ports PS5.</div>
        </div>
        <div class="row-card ${fwOk ? 'is-done' : ''}" style="padding:18px;margin-bottom:12px;">
          <div class="row-top">
            <div>
              <div class="row-title" style="font-size:15px;">Statut actuel du pare-feu Windows</div>
              <div class="row-orig">${fwOk ? 'Tout est bon ! Réseau Privé + règles TCP 1004-1005 / UDP 1006 actives.' : 'Configuration recommandée en 1 clic (demande Administrateur Windows).'}</div>
            </div>
            <span class="badge ${fwOk ? 'b-done' : 'b-prog'}">${fwOk ? '✅ Prêt' : '⚠️ À configurer'}</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
            <button class="btn btn-primary" id="wiz-fw-fix">🛡️ Configurer le pare-feu (Admin)</button>
            <button class="btn" id="wiz-fw-check">↻ Revérifier</button>
          </div>
        </div>
        <div style="font-size:12px;color:var(--muted);text-align:center;">
          💡 Si tu veux juste explorer la carte ou importer un fichier <code>memory.dat</code>, tu peux cliquer sur <b>Passer</b>.
        </div>
      `;
    }

    if (step === 2) {
      const sStat = signin?.status || 'idle';
      const sBusy = sStat === 'starting' || sStat === 'waiting' || sStat === 'cooling';
      return `
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:20px;font-weight:900;">🧄 Étape 3 — Connexion au serveur GarlicSaves</div>
          <div style="font-size:13px;color:var(--muted);margin-top:4px;">Nécessaire pour déchiffrer la couche de sécurité PS5 et lire ta progression (100 % lecture seule, jamais d'écriture vers ta PS5).</div>
        </div>
        <div class="row-card ${signedIn ? 'is-done' : ''}" style="padding:18px;margin-bottom:12px;">
          <div class="row-top">
            <div>
              <div class="row-title" style="font-size:15px;">Compte GarlicSaves ${garlic.username ? '<span class="private-blur">(' + esc(garlic.username) + ')</span>' : ''}</div>
              <div class="row-orig">${signedIn ? 'Tu es connecté ! Le déchiffrement PS5 est prêt.' : 'Clique ci-dessous pour générer ton code de connexion GarlicSaves et autoriser ce PC.'}</div>
            </div>
            <span class="badge ${signedIn ? 'b-done' : (sBusy ? 'b-prog' : 'b-todo')}">${signedIn ? '✅ Connecté' : (sBusy ? '⏳ En cours' : 'Non connecté')}</span>
          </div>
          ${!signedIn ? `
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;align-items:center;">
              <button class="btn btn-primary" id="wiz-garlic-btn" ${busy || sBusy ? 'disabled' : ''}>🔑 Se connecter à GarlicSaves</button>
              ${sBusy ? `<button class="btn" id="wiz-garlic-cancel" style="border-color:#f43f5e;color:#fda4af;">⛔ Annuler</button>` : ''}
              <button class="btn" id="wiz-garlic-check">↻ Vérifier</button>
            </div>
            ${sStat === 'starting' ? `<div class="tip-box" style="margin-top:10px;">⏳ Demande d'un code d'autorisation au serveur GarlicSaves…</div>` : ''}
            ${sStat === 'cooling' ? `<div class="tip-box" style="margin-top:10px;">⏳ GarlicSaves limite temporairement les demandes — nouvel essai auto dans <b>${signin.waitLeft || '?'} s</b>…</div>` : ''}
            ${sStat === 'waiting' && signin?.code ? `
              <div style="margin-top:12px;padding:14px;border-radius:12px;background:var(--bg);border:1px solid var(--cyan);text-align:center;">
                <div style="font-size:12px;color:var(--muted);">Saisis ce code sur la page GarlicSaves (expire dans ${signin.expiresIn || '?'} s) :</div>
                <div style="font-size:28px;font-weight:900;letter-spacing:4px;color:var(--cyan);margin:8px 0;">${esc(signin.code)}</div>
                <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                  <button class="btn" id="wiz-copy-code">📋 Copier le code</button>
                  ${signin.link ? `<button class="btn btn-primary" id="wiz-open-garlic-link">↗ Ouvrir GarlicSaves dans le navigateur</button>` : ''}
                </div>
              </div>
            ` : ''}
            ${sStat === 'error' ? `
              <div class="tip-box" style="margin-top:10px;border-color:#f43f5e;background:rgba(244,63,94,0.14);color:#fecdd3;">
                ⚠️ Erreur GarlicSaves : <b>${esc(signin.error || 'inconnue')}</b> ${signin.http ? `(HTTP ${signin.http})` : ''} ${signin.retryIn ? `— réessaie dans ${signin.retryIn} s` : ''} ${signin.detail ? '— ' + esc(signin.detail) : ''}
              </div>
            ` : ''}
          ` : ''}
        </div>
      `;
    }

    // Step 3: PS5 detect & pair
    const job = st.job || {};
    const jobRun = job.status === 'running';
    const reachOut = st.reachOut || {};
    const stageTxt = {
      pair_waiting_console: '📡 En attente de ta PS5 — ouvre Transfert de données > Save Garage Pairing…',
      pair_reading: '🤝 PS5 connectée ! Échange des clés en cours…',
      pair_key_retry: '🔄 Resélectionne « Save Garage Pairing » sur ta PS5…',
    }[job.stage] || '⏳ Opération en cours…';

    return `
      <div style="text-align:center;margin-bottom:14px;">
        <div style="font-size:20px;font-weight:900;">🎮 Étape 4 — Détecter & Appairer ta PS5</div>
        <div style="font-size:13px;color:var(--muted);margin-top:4px;">Allume ta PS5 sur le menu principal (même Wi-Fi / Ethernet que ton PC), puis détecte-la ci-dessous.</div>
      </div>
      <div class="row-card ${con && paired ? 'is-done' : ''}" style="padding:16px;margin-bottom:10px;">
        <div class="row-top">
          <div>
            <div class="row-title" style="font-size:15px;">PlayStation 5</div>
            <div class="row-orig private-blur">${con ? esc(con.name || con.host) + (con.host ? ' (' + esc(con.host) + ')' : '') : 'Aucune console encore associée'}</div>
          </div>
          <span class="badge ${con && paired ? 'b-done' : (con ? 'b-prog' : 'b-todo')}">${con && paired ? '✅ Appairée' : (con ? 'Trouvée' : 'Non connectée')}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn ${!con ? 'btn-primary' : ''}" id="wiz-ps5-discover" ${busy || jobRun ? 'disabled' : ''}>🔍 Détecter ma PS5</button>
          ${con && !paired ? `<button class="btn btn-primary" id="wiz-ps5-pair" ${busy || jobRun ? 'disabled' : ''}>🔗 Lancer l'appairage</button>` : ''}
          ${jobRun ? `<button class="btn" id="wiz-ps5-cancel" style="border-color:#f43f5e;color:#fda4af;">⛔ Annuler</button>` : ''}
        </div>
        ${jobRun ? `
          <div class="tip-box" style="margin-top:10px;border-color:var(--cyan);">
            <b>${stageTxt}</b> ${job.elapsed != null ? `(${Math.floor(job.elapsed)} s)` : ''}
            <ol style="margin:6px 0 4px;padding-left:18px;font-size:12px;line-height:1.6;">
              <li>Sur ta PS5 : <b>⚙️ Paramètres</b> → <b>Système</b> → <b>Logiciel système</b> → <b>Transfert de données</b>.</li>
              <li>Clique sur <b>Continuer</b> puis choisis <b>Save Garage Pairing</b>.</li>
            </ol>
            <div style="font-size:11.5px;color:#fde68a;">💡 Normal si la PS5 affiche « Impossible de transférer » à la fin — attends juste le badge vert <b>✅ Appairée</b> ici.</div>
            ${(job.stageElapsed || 0) >= 10 && !reachOut.on ? `
              <div style="margin-top:8px;">
                <button class="btn btn-primary" id="wiz-ps5-reachout" style="padding:5px 10px;font-size:12px;">📡 La PS5 ne le voit pas ? Envoyer un signal direct</button>
              </div>
            ` : ''}
          </div>
        ` : ''}
        ${job.status === 'error' ? `
          <div class="tip-box" style="margin-top:10px;border-color:#f43f5e;background:rgba(244,63,94,0.14);color:#fecdd3;">
            ❌ Erreur : ${esc(typeof job.error === 'object' ? (job.error?.detail || job.error?.code) : job.error)}
          </div>
        ` : ''}
        ${!con ? `
          <div style="display:flex;gap:8px;margin-top:10px;">
            <input type="text" id="wiz-ps5-ip" placeholder="IP PS5 manuelle (ex. 192.168.1.50)" class="set-ctl" style="flex:1;max-width:none;" />
            <button class="btn" id="wiz-ps5-ip-ok" ${busy ? 'disabled' : ''}>Connecter</button>
          </div>
        ` : ''}
        ${discovered.length ? `
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
            ${discovered.map(c => `<button class="btn btn-primary" data-wiz-con="${esc(c.host)}">🎮 ${esc(c.name || c.host)} (${esc(c.host)})</button>`).join('')}
          </div>
        ` : ''}
      </div>
      ${con && paired ? `
        <div class="tip-box" style="border-color:#22c55e;background:rgba(34,197,94,0.14);color:#dcfce7;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <span>✅ <b>Ta PS5 est appairée !</b> Tu peux quitter Transfert de données sur la PS5.</span>
          <button class="btn btn-primary" id="wiz-start-dl">⬇️ Récupérer ma 1re save maintenant</button>
        </div>
      ` : `
        <div class="tip-box" style="font-size:12px;">
          <b>Astuce :</b> clique d’abord sur <b>🔗 Lancer l'appairage</b> ici, puis ouvre <b>Paramètres &gt; Système &gt; Logiciel système &gt; Transfert de données &gt; Save Garage Pairing</b> sur ta PS5.
        </div>
      `}
    `;
  }

  function render() {
    if (!overlayEl || overlayEl.style.display === 'none') return;
    const stepsLbl = ['1. Langue', '2. Pare-feu', '3. GarlicSaves', '4. PS5'];

    overlayEl.innerHTML = `
      <div class="card cmd-modal" style="width:720px;max-height:88vh;padding:22px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="logo" style="width:36px;height:36px;font-size:15px;">VI</div>
            <div>
              <div style="font-size:16px;font-weight:900;">Assistant de démarrage — LeonidaTracker</div>
              <div style="font-size:11.5px;color:var(--muted);">Configuration guidée en 4 étapes simples</div>
            </div>
          </div>
          <button class="btn" id="wiz-skip-all" style="padding:5px 10px;font-size:12px;">Passer ✕</button>
        </div>

        <div class="wiz-stepper">
          ${stepsLbl.map((lbl, idx) => `
            <button class="wiz-step ${idx === step ? 'active' : (idx < step ? 'done' : '')}" data-wiz-step="${idx}">${lbl}</button>
          `).join('')}
        </div>

        ${err ? `<div class="tip-box" style="margin-bottom:10px;border-color:#f43f5e;background:rgba(244,63,94,0.14);color:#fecdd3;">⚠️ ${esc(err)}</div>` : ''}
        ${msg ? `<div class="tip-box" style="margin-bottom:10px;border-color:var(--cyan);">${esc(msg)}</div>` : ''}

        <div style="overflow-y:auto;max-height:54vh;padding:4px 2px;">
          ${renderStepBody()}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:16px;padding-top:12px;border-top:1px solid var(--border);">
          <button class="btn" id="wiz-prev" ${step === 0 ? 'disabled' : ''}>← Précédent</button>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${step === 3 ? `<button class="btn" id="wiz-explore-map">🗺️ Explorer la Carte</button>` : ''}
            ${step < 3
              ? `<button class="btn btn-primary" id="wiz-next">Suivant →</button>`
              : `<button class="btn btn-primary" id="wiz-finish">✅ Terminer et ouvrir l'appli</button>`}
          </div>
        </div>
      </div>
    `;

    // Re-apply active language right away on freshly rendered wizard nodes
    window.LeonidaI18n?.applyDOM?.();

    const q = (id) => overlayEl.querySelector('#' + id);
    q('wiz-skip-all').onclick = () => { markDone(); close(); };
    q('wiz-prev').onclick = () => { if (step > 0) { step--; msg = ''; err = ''; render(); } };
    if (q('wiz-next')) q('wiz-next').onclick = () => {
      step = Math.min(3, step + 1);
      msg = ''; err = '';
      render();
      if (step >= 1) fetchStatus(true);
    };
    if (q('wiz-finish')) q('wiz-finish').onclick = () => {
      markDone();
      close();
      if (typeof window.reloadTrackerSaves === 'function') window.reloadTrackerSaves(false);
    };
    if (q('wiz-explore-map')) q('wiz-explore-map').onclick = () => {
      markDone();
      close();
      window.LeonidaExploreMap?.();
    };

    overlayEl.querySelectorAll('[data-wiz-step]').forEach(b => {
      b.onclick = () => {
        step = Number(b.dataset.wizStep);
        msg = ''; err = '';
        render();
        if (step >= 1) fetchStatus(true);
      };
    });

    overlayEl.querySelectorAll('[data-wiz-lang]').forEach(b => {
      b.onclick = () => {
        window.LeonidaI18n?.setLang?.(b.dataset.wizLang);
        render();
      };
    });

    if (q('wiz-fw-fix')) q('wiz-fw-fix').onclick = async () => {
      const r = await fetch('/api/system/firewall-fix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const d = await r.json().catch(() => ({}));
      msg = d.message || '🛡️ Demande Administrateur Windows ouverte.';
      render();
      setTimeout(() => fetchStatus(true, true), 4500);
    };
    if (q('wiz-fw-check')) q('wiz-fw-check').onclick = () => fetchStatus(false, true);
    if (q('wiz-garlic-btn')) q('wiz-garlic-btn').onclick = () => { lastOpenedLink = null; postPS5('signin', {}, 'Demande du code de connexion GarlicSaves…'); };
    if (q('wiz-garlic-cancel')) q('wiz-garlic-cancel').onclick = () => postPS5('signin-cancel', {}, 'Connexion annulée.');
    if (q('wiz-copy-code')) q('wiz-copy-code').onclick = () => {
      const code = ps5Status?.garlic?.signin?.code;
      if (code) navigator.clipboard?.writeText(code).then(() => window.GTA6Tools?.toast?.('📋 Code copié : ' + code));
    };
    if (q('wiz-open-garlic-link')) q('wiz-open-garlic-link').onclick = () => {
      const link = ps5Status?.garlic?.signin?.link;
      if (link) fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: link }) });
    };
    if (q('wiz-garlic-check')) q('wiz-garlic-check').onclick = () => fetchStatus(false);
    if (q('wiz-ps5-discover')) q('wiz-ps5-discover').onclick = () => postPS5('discover', {}, 'Recherche de ta PS5 sur le réseau local…');
    if (q('wiz-ps5-pair')) q('wiz-ps5-pair').onclick = () => postPS5('pair', {}, '📡 Écoute active ! Ouvre Transfert de données > Save Garage Pairing sur ta PS5.');
    if (q('wiz-ps5-cancel')) q('wiz-ps5-cancel').onclick = () => postPS5('cancel', {}, 'Annulé.');
    if (q('wiz-ps5-reachout')) q('wiz-ps5-reachout').onclick = async () => {
      await postPS5('cancel', {}, '');
      await postPS5('reachout', { on: true }, '');
      await postPS5('pair', {}, '📡 Signal direct activé ! Ouvre Transfert de données > Save Garage Pairing sur ta PS5.');
    };
    if (q('wiz-start-dl')) q('wiz-start-dl').onclick = () => {
      markDone();
      close();
      setTimeout(() => window.PS5Sync?.startDownload?.(), 250);
    };
    if (q('wiz-ps5-ip-ok')) q('wiz-ps5-ip-ok').onclick = () => {
      const ip = (q('wiz-ps5-ip')?.value || '').trim();
      if (ip) postPS5('connect', { host: ip }, 'Connexion à ' + ip + '…');
    };
    overlayEl.querySelectorAll('[data-wiz-con]').forEach(b => {
      b.onclick = () => postPS5('connect', { host: b.dataset.wizCon }, 'Connexion à la PS5…');
    });
  }

  function open(startStep = 0) {
    step = startStep;
    msg = '';
    err = '';
    if (!overlayEl) {
      overlayEl = document.createElement('div');
      overlayEl.className = 'cmd-overlay';
      overlayEl.id = 'wizard-overlay';
      document.body.appendChild(overlayEl);
    }
    overlayEl.style.display = 'flex';
    render();
    fetchStatus(true);
  }

  function close() {
    stopPoll();
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function maybeAutoOpen(hasSaves) {
    if (!hasSaves && !isDone()) {
      open(0);
    }
  }

  return { open, close, maybeAutoOpen, isDone, markDone };
})();
