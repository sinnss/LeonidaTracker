// 🤖 Coach IA Leonida v3 ULTRA — Moteur Multi-Questions + Gestionnaire IA Neuronale Locale (Ollama 1 clic)
window.LeonidaCoach = (() => {
  const HIST_KEY = 'leonida-coach-history-v1';

  const QUICK_PROMPTS = [
    { label: '📊 Audit complet', q: 'Analyse complète de ma save' },
    { label: '⚡ Plan 30 min', q: 'J’ai 30 minutes, je fais quoi ?' },
    { label: '🃏 Sets cartes 15/18', q: 'Quels sets de cartes il me reste à finir pour 15/18 ?' },
    { label: '🥇 Trophées Or', q: 'Quels trophées en or il me reste ?' },
    { label: '🌫️ Brouillard', q: 'Quels quartiers sont encore dans le brouillard ?' },
    { label: '🎮 Mes Cheats', q: 'Quels codes de triche j’ai déjà débloqués ?' },
    { label: '🗺️ Plus proche', q: 'Quel est le collectible le plus proche de ma position ?' },
  ];

  let drawerEl = null;
  let fabEl = null;
  let messages = [];
  let busy = false;
  let llmStatus = null;
  let showOllamaPanel = false;
  let pullPollTimer = null;

  function loadHistory() {
    const keep = window.LeonidaSettings ? window.LeonidaSettings.get('coachKeepHistory') : true;
    if (!keep) { messages = []; return; }
    try {
      const saved = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
      if (Array.isArray(saved)) messages = saved.slice(-30);
    } catch (_) {
      messages = [];
    }
  }

  function saveHistory() {
    const keep = window.LeonidaSettings ? window.LeonidaSettings.get('coachKeepHistory') : true;
    if (!keep) return;
    try { localStorage.setItem(HIST_KEY, JSON.stringify(messages.slice(-30))); } catch (_) {}
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderMarkdown(md) {
    let html = esc(md || '');
    html = html.replace(/\n---\n/g, '<hr style="border:none;border-top:1px solid rgba(255,255,255,0.12);margin:10px 0;"/>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.09);padding:1px 5px;border-radius:4px;font-size:12px;">$1</code>');
    html = html.replace(/\n/g, '<br/>');
    return html;
  }

  async function refreshStatus() {
    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    try {
      const qs = new URLSearchParams({
        ollamaUrl: cfg.coachOllamaUrl || 'http://127.0.0.1:11434',
        lmstudioUrl: cfg.coachLmstudioUrl || 'http://127.0.0.1:1234',
      });
      const r = await fetch('/api/coach/status?' + qs.toString());
      llmStatus = await r.json();
      if (llmStatus?.ollama?.pull?.status === 'pulling') {
        startPullPolling();
      }
    } catch (_) {
      llmStatus = null;
    }
    if (drawerEl && drawerEl.classList.contains('open')) renderDrawer();
  }

  function startPullPolling() {
    if (pullPollTimer) return;
    pullPollTimer = setInterval(async () => {
      try {
        const r = await fetch('/api/coach/ollama-pull-status');
        const st = await r.json();
        if (llmStatus?.ollama) llmStatus.ollama.pull = st;
        if (st.status !== 'pulling') {
          clearInterval(pullPollTimer);
          pullPollTimer = null;
          if (st.status === 'done') {
            window.LeonidaSettings?.set?.({ coachMode: 'auto', coachModel: st.model });
            window.GTA6Tools?.toast?.(`🎉 IA locale ${st.model} prête et activée !`);
          }
          await refreshStatus();
          return;
        }
        if (drawerEl && drawerEl.classList.contains('open')) renderDrawer();
      } catch (_) {
        clearInterval(pullPollTimer);
        pullPollTimer = null;
      }
    }, 600);
  }

  async function startOllamaNow() {
    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    window.GTA6Tools?.toast?.('⏳ Démarrage d’Ollama en local…');
    try {
      const r = await fetch('/api/coach/ollama-start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ollamaUrl: cfg.coachOllamaUrl || 'http://127.0.0.1:11434' }),
      });
      const d = await r.json();
      if (d.ok) {
        window.GTA6Tools?.toast?.('🟢 Ollama démarré !');
      } else {
        window.GTA6Tools?.toast?.('⚠️ ' + (d.error || 'Impossible de démarrer Ollama'));
      }
    } catch (e) {
      window.GTA6Tools?.toast?.('⚠️ ' + e.message);
    }
    await refreshStatus();
  }

  async function pullModel(modelId) {
    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    try {
      const r = await fetch('/api/coach/ollama-pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelId, ollamaUrl: cfg.coachOllamaUrl || 'http://127.0.0.1:11434' }),
      });
      const d = await r.json();
      if (!d.ok) {
        window.GTA6Tools?.toast?.('⚠️ ' + (d.error || 'Erreur'));
        return;
      }
      if (llmStatus?.ollama) llmStatus.ollama.pull = d;
      renderDrawer();
      startPullPolling();
    } catch (e) {
      window.GTA6Tools?.toast?.('⚠️ ' + e.message);
    }
  }

  function getActiveEngineBadge() {
    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    const mode = cfg.coachMode || 'auto';
    const ol = llmStatus?.ollama;
    const lm = llmStatus?.lmstudio;
    if (mode !== 'builtin') {
      if ((mode === 'auto' || mode === 'ollama') && ol?.available && ol.models?.length) {
        const m = (cfg.coachModel && ol.models.includes(cfg.coachModel)) ? cfg.coachModel : ol.models[0];
        return { text: '🧠 IA Locale : ' + m, cls: 'b-done', isLLM: true };
      }
      if ((mode === 'auto' || mode === 'lmstudio') && lm?.available && lm.models?.length) {
        const m = (cfg.coachModel && lm.models.includes(cfg.coachModel)) ? cfg.coachModel : lm.models[0];
        return { text: '🧠 LM Studio : ' + m, cls: 'b-done', isLLM: true };
      }
    }
    return { text: '⚡ Expert v3 Ultra', cls: 'b-prog', isLLM: false };
  }

  function renderOllamaStudio() {
    if (!showOllamaPanel) return '';
    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    const ol = llmStatus?.ollama || { available: false, installed: false, models: [], pull: { status: 'idle' } };
    const recs = llmStatus?.recommendedModels || [
      { id: 'qwen2.5:3b', name: 'Qwen 2.5 (3B) — Léger', size: '~2,0 Go', desc: 'PC portable basique.' },
      { id: 'qwen2.5:7b', name: 'Qwen 2.5 (7B) — Solide ⭐', size: '~4,7 Go', desc: 'Bon français (16 Go RAM / GPU 8 Go).' },
      { id: 'gemma3:12b', name: 'Gemma 3 (12B) — Génie Français 👑', size: '~8,1 Go', desc: 'Ultra-naturel en français (RTX 3060/4070/4080).' },
      { id: 'qwen2.5:14b', name: 'Qwen 2.5 (14B) — Monstre Précision 🔥', size: '~9,0 Go', desc: 'Précision chirurgicale (GPU 12-16 Go).' },
    ];
    const pull = ol.pull || { status: 'idle' };
    const installedSet = new Set(ol.models || []);
    const activeModel = cfg.coachModel || (ol.models?.[0] || '');

    let stateBox = '';
    if (!ol.installed && !ol.available) {
      stateBox = `
        <div style="font-size:12px;color:var(--muted);line-height:1.45;">
          Installe <b>Ollama</b> (gratuit, open-source, 100 % sur ton PC sans abonnement) pour transformer le Coach en une <b>vraie IA libre façon ChatGPT</b> nourrie en direct par ta save PS5 !
        </div>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" id="ol-download-bin" style="font-size:12px;padding:6px 12px;">⬇️ Installer Ollama (officiel)</button>
          <button class="btn" id="ol-recheck" style="font-size:12px;padding:6px 10px;">🔄 J’ai installé, détecter</button>
        </div>
      `;
    } else if (!ol.available) {
      stateBox = `
        <div style="font-size:12px;color:#fde68a;">✅ Ollama est installé sur ton PC mais n’est pas encore lancé.</div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button class="btn btn-primary" id="ol-start-btn" style="font-size:12px;padding:6px 12px;">▶️ Démarrer Ollama (1 clic)</button>
        </div>
      `;
    } else {
      stateBox = `
        <div style="font-size:12px;color:#86efac;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <span>🟢 <b>Ollama connecté !</b> Modèles : <b>${ol.models.length ? esc(ol.models.join(', ')) : 'aucun'}</b></span>
          <button class="btn" id="ol-toggle-builtin" style="font-size:10.5px;padding:3px 8px;">${cfg.coachMode === 'builtin' ? '🧠 Repasser sur Ollama' : '⚡ Mode Instantané (sans LLM)'}</button>
        </div>
        ${pull.status === 'pulling' ? `
          <div style="padding:8px 10px;border-radius:8px;background:rgba(56,232,255,0.10);border:1px solid rgba(56,232,255,0.35);margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;">
              <span>📥 ${esc(pull.model)} — ${esc(pull.message || 'Téléchargement…')}</span>
              <span style="color:var(--cyan);">${pull.percent || 0} %</span>
            </div>
            <div style="height:6px;border-radius:999px;background:rgba(255,255,255,0.1);margin-top:5px;overflow:hidden;">
              <div style="height:100%;width:${pull.percent || 0}%;background:linear-gradient(90deg,var(--pink),var(--cyan));transition:width .3s;"></div>
            </div>
            ${pull.totalMb > 0 ? `<div style="font-size:10.5px;color:var(--muted);margin-top:3px;">${pull.completedMb} Mo / ${pull.totalMb} Mo</div>` : ''}
          </div>
        ` : ''}
        ${pull.status === 'error' ? `<div style="font-size:11.5px;color:#fda4af;margin-bottom:6px;">❌ ${esc(pull.error)}</div>` : ''}
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${recs.map(m => {
            const hasIt = installedSet.has(m.id);
            const isActive = hasIt && activeModel === m.id && cfg.coachMode !== 'builtin';
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;border-radius:9px;background:rgba(255,255,255,0.04);border:1px solid ${isActive ? 'var(--green)' : 'var(--border)'};">
                <div>
                  <div style="font-size:12px;font-weight:700;">${esc(m.name)} <span style="color:var(--muted);font-weight:500;">(${esc(m.size)})</span></div>
                  <div style="font-size:11px;color:var(--muted);">${esc(m.desc)}</div>
                </div>
                ${hasIt
                  ? `<button class="btn ${isActive ? 'btn-primary' : ''}" data-ol-use="${esc(m.id)}" style="font-size:11px;padding:4px 9px;">${isActive ? '✅ Actif' : 'Activer'}</button>`
                  : `<button class="btn" data-ol-pull="${esc(m.id)}" ${pull.status === 'pulling' ? 'disabled' : ''} style="font-size:11px;padding:4px 9px;">⬇️ Installer</button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div style="padding:10px 12px;background:rgba(15,23,42,0.85);border-bottom:1px solid var(--border-strong);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <div style="font-size:12.5px;font-weight:800;color:var(--cyan);">🚀 Studio IA Neuronale Locale (Ollama — 100 % gratuit & hors-ligne)</div>
          <button class="btn" id="ol-panel-close" style="padding:2px 7px;font-size:11px;">✕</button>
        </div>
        ${stateBox}
      </div>
    `;
  }

  function handleAction(act) {
    if (!act) return;
    if (act.type === 'tab' && typeof window.LeonidaGoTab === 'function') {
      window.LeonidaGoTab(act.tab);
      close();
    } else if (act.type === 'explore_map' && typeof window.LeonidaExploreMap === 'function') {
      window.LeonidaExploreMap();
      close();
    } else if (act.type === 'map_nearest') {
      if (typeof window.LeonidaGoTab === 'function') window.LeonidaGoTab('map');
      close();
      setTimeout(() => { window.LeonidaMap?.focusNearest?.(); }, 350);
    } else if (act.type === 'map_tour') {
      if (typeof window.LeonidaGoTab === 'function') window.LeonidaGoTab('map');
      close();
      setTimeout(() => { window.LeonidaMap?.toggleTour?.(); }, 350);
    } else if (act.type === 'map_cat') {
      if (typeof window.LeonidaGoTab === 'function') window.LeonidaGoTab('map');
      close();
      setTimeout(() => { window.LeonidaMap?.focusCategory?.(act.cat); }, 350);
    } else if (act.type === 'map_xy') {
      if (typeof window.LeonidaGoTab === 'function') window.LeonidaGoTab('map');
      close();
      setTimeout(() => { window.LeonidaMap?.focusXY?.(act.x, act.y, act.cat); }, 350);
    } else if (act.type === 'ask' && act.q) {
      ask(act.q);
    } else if (act.type === 'open_ollama') {
      showOllamaPanel = true;
      refreshStatus();
      renderDrawer();
    } else if (act.type === 'palette') {
      close();
      document.getElementById('cmd-top-btn')?.click();
    } else if (act.type === 'timer') {
      window.GTA6Tools?.toggleTimer?.();
    } else if (act.type === 'open_settings') {
      window.LeonidaSettings?.open?.('coach');
    } else if (act.type === 'firewall') {
      fetch('/api/system/firewall-fix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
        .then(() => window.GTA6Tools?.toast?.('🛡️ Demande Administrateur Windows ouverte'));
    }
  }

  async function ask(question) {
    const q = String(question || '').trim();
    if (!q || busy) return;
    busy = true;
    messages.push({ role: 'user', content: q });
    saveHistory();
    renderDrawer();

    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    const saveIdx = typeof window.LeonidaGetSaveIndex === 'function' ? window.LeonidaGetSaveIndex() : 0;

    try {
      const res = await fetch('/api/coach/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          lang: window.LeonidaI18n ? window.LeonidaI18n.getLang() : 'fr',
          saveIndex: saveIdx,
          mode: cfg.coachMode || 'auto',
          model: cfg.coachModel || '',
          ollamaUrl: cfg.coachOllamaUrl || 'http://127.0.0.1:11434',
          lmstudioUrl: cfg.coachLmstudioUrl || 'http://127.0.0.1:1234',
          style: cfg.coachStyle || 'concise',
          temperature: cfg.coachTemperature ?? 0.35,
          maxTokens: cfg.coachMaxTokens ?? 650,
          systemPromptExtra: cfg.coachExtraPrompt || '',
          history: messages.slice(-7, -1).map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      messages.push({
        role: 'assistant',
        content: data.answer || data.error || 'Aucune réponse.',
        engine: data.engine || 'builtin',
        model: data.model || '',
        warning: data.warning || '',
        actions: data.actions || [],
        followUps: data.followUps || [],
      });
    } catch (e) {
      messages.push({
        role: 'assistant',
        content: '⚠️ Erreur de connexion au Coach local : ' + e.message,
        engine: 'builtin',
        actions: [],
        followUps: [],
      });
    } finally {
      busy = false;
      saveHistory();
      renderDrawer();
    }
  }

  function renderDrawer() {
    if (!drawerEl) return;
    const badge = getActiveEngineBadge();
    const lastIdx = messages.length - 1;

    drawerEl.innerHTML = `
      <div class="coach-head">
        <div>
          <div style="font-size:15.5px;font-weight:800;display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
            🤖 Coach IA Ultra
            <span class="badge ${badge.cls}" style="font-size:10px;">${esc(badge.text)}</span>
          </div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px;">Save PS5 + 5 797 lieux GPS • Multi-questions • RAG Ollama</div>
        </div>
        <div style="display:flex;gap:5px;">
          <button class="btn ${showOllamaPanel ? 'btn-primary' : ''}" id="coach-ollama-btn" title="Installer / choisir une vraie IA neuronale locale (Ollama)" style="padding:5px 8px;font-size:11.5px;">🚀 IA Locale</button>
          <button class="btn" id="coach-cfg-btn" title="Paramètres Coach IA" style="padding:5px 8px;font-size:12px;">⚙️</button>
          <button class="btn" id="coach-clear-btn" title="Effacer la conversation" style="padding:5px 8px;font-size:12px;">🗑️</button>
          <button class="btn" id="coach-close-btn" style="padding:5px 8px;font-size:12px;">✕</button>
        </div>
      </div>

      ${renderOllamaStudio()}

      <div class="coach-chips">
        ${QUICK_PROMPTS.map((p, i) => `<button class="coach-chip" data-qp="${i}" ${busy ? 'disabled' : ''}>${esc(p.label)}</button>`).join('')}
      </div>

      <div class="coach-msgs" id="coach-msgs">
        ${messages.length === 0 ? `
          <div class="coach-bubble bot">
            <b>Salut ! Je suis ton Coach IA Leonida v3 ULTRA.</b><br/>
            Je fouille en direct dans <b>100 % de ta save PS5</b> + les <b>5 797 lieux GPS</b> et je réponds même à <b>plusieurs questions d’un coup</b> !<br/><br/>
            <span style="color:var(--muted);font-size:12px;">Exemples : <i>« Analyse complète de ma save »</i> • <i>« J’ai 30 minutes, je fais quoi ? »</i> • <i>« Quels sets de cartes me manquent et le code du tank Rhino ? »</i> • <i>« Où trouver un magasin d’armes ? »</i></span>
          </div>
        ` : messages.map((m, mi) => `
          <div class="coach-bubble ${m.role === 'user' ? 'user' : 'bot'}">
            ${m.warning ? `<div style="font-size:11px;color:#fcd34d;margin-bottom:6px;">⚠️ ${esc(m.warning)}</div>` : ''}
            <div>${renderMarkdown(m.content)}</div>
            ${m.role === 'assistant' ? `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:7px;">
                <span style="font-size:10px;color:var(--muted);">${esc(m.model || '')}</span>
                <button class="btn" data-copy-msg="${mi}" title="Copier la réponse" style="padding:2px 7px;font-size:10.5px;">📋</button>
              </div>
            ` : ''}
            ${Array.isArray(m.actions) && m.actions.length ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
                ${m.actions.map((a, ai) => `<button class="btn" data-act="${mi}:${ai}" style="padding:4px 9px;font-size:11px;">${esc(a.label)}</button>`).join('')}
              </div>
            ` : ''}
            ${mi === lastIdx && Array.isArray(m.followUps) && m.followUps.length ? `
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;padding-top:7px;border-top:1px solid rgba(255,255,255,0.08);">
                ${m.followUps.map((fq, fi) => `<button class="coach-chip" data-fup="${mi}:${fi}" style="font-size:11px;">💬 ${esc(fq)}</button>`).join('')}
              </div>
            ` : ''}
          </div>
        `).join('')}
        ${busy ? `<div class="coach-bubble bot">⏳ Analyse en cours…</div>` : ''}
      </div>

      <form class="coach-input-row" id="coach-form">
        <input type="text" id="coach-input" placeholder="Pose 1 ou plusieurs questions (ex. J’ai 30 min, je fais quoi ?)…" autocomplete="off" ${busy ? 'disabled' : ''} />
        <button type="submit" class="btn btn-primary" ${busy ? 'disabled' : ''}>Envoyer</button>
      </form>
    `;

    drawerEl.querySelector('#coach-close-btn').onclick = close;
    drawerEl.querySelector('#coach-cfg-btn').onclick = () => window.LeonidaSettings?.open?.('coach');
    drawerEl.querySelector('#coach-ollama-btn').onclick = () => {
      showOllamaPanel = !showOllamaPanel;
      if (showOllamaPanel) refreshStatus();
      else renderDrawer();
    };
    drawerEl.querySelector('#coach-clear-btn').onclick = () => {
      messages = [];
      try { localStorage.removeItem(HIST_KEY); } catch (_) {}
      renderDrawer();
    };

    const olClose = drawerEl.querySelector('#ol-panel-close');
    if (olClose) olClose.onclick = () => { showOllamaPanel = false; renderDrawer(); };
    const olDl = drawerEl.querySelector('#ol-download-bin');
    if (olDl) olDl.onclick = () => {
      fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: 'https://ollama.com/download/windows' }) });
      window.GTA6Tools?.toast?.('🌐 Page officielle Ollama Windows ouverte !');
    };
    const olRecheck = drawerEl.querySelector('#ol-recheck');
    if (olRecheck) olRecheck.onclick = () => refreshStatus();
    const olStart = drawerEl.querySelector('#ol-start-btn');
    if (olStart) olStart.onclick = () => startOllamaNow();
    const olTog = drawerEl.querySelector('#ol-toggle-builtin');
    if (olTog) olTog.onclick = () => {
      const cur = window.LeonidaSettings?.get('coachMode') || 'auto';
      const next = cur === 'builtin' ? 'auto' : 'builtin';
      window.LeonidaSettings?.set?.({ coachMode: next });
      window.GTA6Tools?.toast?.(next === 'builtin' ? '⚡ Mode Expert Instantané activé' : '🧠 Mode IA Locale (Ollama) activé');
      renderDrawer();
    };

    drawerEl.querySelectorAll('[data-ol-pull]').forEach(b => {
      b.onclick = () => pullModel(b.dataset.olPull);
    });
    drawerEl.querySelectorAll('[data-ol-use]').forEach(b => {
      b.onclick = () => {
        window.LeonidaSettings?.set?.({ coachMode: 'auto', coachModel: b.dataset.olUse });
        window.GTA6Tools?.toast?.(`🧠 Modèle actif : ${b.dataset.olUse}`);
        renderDrawer();
      };
    });

    drawerEl.querySelectorAll('[data-qp]').forEach(b => {
      b.onclick = () => ask(QUICK_PROMPTS[Number(b.dataset.qp)].q);
    });
    drawerEl.querySelectorAll('[data-act]').forEach(b => {
      const [mi, ai] = b.dataset.act.split(':').map(Number);
      b.onclick = () => handleAction(messages[mi]?.actions?.[ai]);
    });
    drawerEl.querySelectorAll('[data-fup]').forEach(b => {
      const [mi, fi] = b.dataset.fup.split(':').map(Number);
      const fq = messages[mi]?.followUps?.[fi];
      if (fq) b.onclick = () => ask(fq);
    });
    drawerEl.querySelectorAll('[data-copy-msg]').forEach(b => {
      b.onclick = () => {
        const txt = messages[Number(b.dataset.copyMsg)]?.content || '';
        navigator.clipboard?.writeText(txt).then(() => window.GTA6Tools?.toast?.('📋 Réponse copiée !'));
      };
    });

    const form = drawerEl.querySelector('#coach-form');
    const inp = drawerEl.querySelector('#coach-input');
    form.onsubmit = (e) => {
      e.preventDefault();
      if (inp.value.trim()) {
        const v = inp.value;
        inp.value = '';
        ask(v);
      }
    };

    const msgsBox = drawerEl.querySelector('#coach-msgs');
    if (msgsBox) msgsBox.scrollTop = msgsBox.scrollHeight;
  }

  function ensureUI() {
    if (!drawerEl) {
      drawerEl = document.createElement('aside');
      drawerEl.className = 'coach-drawer';
      drawerEl.id = 'coach-drawer';
      document.body.appendChild(drawerEl);
    }
    if (!fabEl) {
      fabEl = document.createElement('button');
      fabEl.className = 'coach-fab';
      fabEl.id = 'coach-fab';
      fabEl.title = 'Ouvrir le Coach IA Leonida Ultra';
      fabEl.innerHTML = '🤖 <span>Coach IA</span>';
      fabEl.onclick = toggle;
      document.body.appendChild(fabEl);
      const show = window.LeonidaSettings ? window.LeonidaSettings.get('showFloatCoachBtn') : true;
      fabEl.style.display = show ? 'flex' : 'none';
    }
  }

  function open(prefillQuestion) {
    ensureUI();
    drawerEl.classList.add('open');
    renderDrawer();
    refreshStatus();
    if (prefillQuestion) ask(prefillQuestion);
    else setTimeout(() => drawerEl.querySelector('#coach-input')?.focus(), 80);
  }

  function close() {
    if (drawerEl) drawerEl.classList.remove('open');
  }

  function toggle() {
    ensureUI();
    if (drawerEl.classList.contains('open')) close();
    else open();
  }

  loadHistory();
  window.addEventListener('DOMContentLoaded', ensureUI);
  window.addEventListener('leonida:settings-changed', () => {
    if (drawerEl && drawerEl.classList.contains('open')) refreshStatus();
  });

  return { open, close, toggle, ask, refreshStatus };
})();
