// 🤖 Coach IA Leonida — Hybride : Moteur expert intégré (instantané) + Ollama / LM Studio local (auto-détecté)
window.LeonidaCoach = (() => {
  const HIST_KEY = 'leonida-coach-history-v1';

  const QUICK_PROMPTS = [
    { label: '🎯 Que faire maintenant ?', q: 'Que dois-je faire maintenant pour monter le plus vite au 100 % ?' },
    { label: '🃏 Mes sets de cartes', q: 'Quels sets de cartes il me reste à finir pour 15/18 ?' },
    { label: '🏆 Trophées rapides', q: 'Quels trophées Platine rapides puis-je débloquer maintenant ?' },
    { label: '⏱️ Temps restant 100 %', q: 'Combien de temps pour finir le 100 % ?' },
    { label: '🌫️ Quartiers brouillard', q: 'Quels quartiers sont encore dans le brouillard ?' },
    { label: '🎮 Codes de triche', q: 'Comment activer les codes de triche sur PS5 ?' },
    { label: '🗺️ Plus proche de moi', q: 'Quel est le collectible le plus proche de ma position ?' },
  ];

  let drawerEl = null;
  let fabEl = null;
  let messages = [];
  let busy = false;
  let llmStatus = null;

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
    html = html.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.08);padding:1px 5px;border-radius:4px;font-size:12px;">$1</code>');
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
    } catch (_) {
      llmStatus = null;
    }
    if (drawerEl && drawerEl.classList.contains('open')) renderDrawer();
  }

  function getActiveEngineBadge() {
    const cfg = window.LeonidaSettings ? window.LeonidaSettings.get() : {};
    const mode = cfg.coachMode || 'auto';
    const ol = llmStatus?.ollama;
    const lm = llmStatus?.lmstudio;
    if (mode !== 'builtin') {
      if ((mode === 'auto' || mode === 'ollama') && ol?.available && ol.models?.length) {
        const m = (cfg.coachModel && ol.models.includes(cfg.coachModel)) ? cfg.coachModel : ol.models[0];
        return { text: '🟢 Ollama : ' + m, cls: 'b-done' };
      }
      if ((mode === 'auto' || mode === 'lmstudio') && lm?.available && lm.models?.length) {
        const m = (cfg.coachModel && lm.models.includes(cfg.coachModel)) ? cfg.coachModel : lm.models[0];
        return { text: '🟢 LM Studio : ' + m, cls: 'b-done' };
      }
    }
    return { text: '⚡ Moteur intégré (instantané)', cls: 'b-prog' };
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
          maxTokens: cfg.coachMaxTokens ?? 550,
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
      });
    } catch (e) {
      messages.push({
        role: 'assistant',
        content: '⚠️ Erreur de connexion au Coach local : ' + e.message,
        engine: 'builtin',
        actions: [],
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

    drawerEl.innerHTML = `
      <div class="coach-head">
        <div>
          <div style="font-size:16px;font-weight:800;display:flex;align-items:center;gap:8px;">
            🤖 Coach IA Leonida
            <span class="badge ${badge.cls}" style="font-size:10px;">${esc(badge.text)}</span>
          </div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px;">100 % local • Branché en direct sur ta sauvegarde GTA VI</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn" id="coach-cfg-btn" title="Configurer Ollama / style IA" style="padding:5px 9px;font-size:12px;">⚙️</button>
          <button class="btn" id="coach-clear-btn" title="Effacer la conversation" style="padding:5px 9px;font-size:12px;">🗑️</button>
          <button class="btn" id="coach-close-btn" style="padding:5px 9px;font-size:12px;">✕</button>
        </div>
      </div>

      <div class="coach-chips">
        ${QUICK_PROMPTS.map((p, i) => `<button class="coach-chip" data-qp="${i}" ${busy ? 'disabled' : ''}>${esc(p.label)}</button>`).join('')}
      </div>

      <div class="coach-msgs" id="coach-msgs">
        ${messages.length === 0 ? `
          <div class="coach-bubble bot">
            <b>Salut ! Je suis ton Coach IA Leonida v2.</b><br/>
            Je fouille en direct dans <b>toute ta save PS5</b> (80 défis, 55 trophées, 62 cheats, 18 sets de cartes, 101 missions, 52 quartiers, garage, stats) + les <b>5 797 lieux de la carte</b>.<br/><br/>
            <span style="color:var(--muted);font-size:12px;">Exemples : <i>« quels sets de cartes me manquent ? »</i>, <i>« où trouver les météorites ? »</i>, <i>« code tank Rhino »</i>, <i>« j’ai l’alligator ? »</i>, <i>« combien de temps pour le 100 % ? »</i></span>
          </div>
        ` : messages.map((m, mi) => `
          <div class="coach-bubble ${m.role === 'user' ? 'user' : 'bot'}">
            ${m.warning ? `<div style="font-size:11px;color:#fcd34d;margin-bottom:6px;">⚠️ ${esc(m.warning)}</div>` : ''}
            <div>${renderMarkdown(m.content)}</div>
            ${m.role === 'assistant' && m.model ? `<div style="font-size:10px;color:var(--muted);margin-top:6px;">Source : ${esc(m.model)}</div>` : ''}
            ${Array.isArray(m.actions) && m.actions.length ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
                ${m.actions.map((a, ai) => `<button class="btn" data-act="${mi}:${ai}" style="padding:4px 9px;font-size:11px;">${esc(a.label)}</button>`).join('')}
              </div>
            ` : ''}
          </div>
        `).join('')}
        ${busy ? `<div class="coach-bubble bot">⏳ Réflexion en cours…</div>` : ''}
      </div>

      <form class="coach-input-row" id="coach-form">
        <input type="text" id="coach-input" placeholder="Ex. Comment faire le défi X ? Combien de flamants ?" autocomplete="off" ${busy ? 'disabled' : ''} />
        <button type="submit" class="btn btn-primary" ${busy ? 'disabled' : ''}>Envoyer</button>
      </form>
    `;

    drawerEl.querySelector('#coach-close-btn').onclick = close;
    drawerEl.querySelector('#coach-cfg-btn').onclick = () => window.LeonidaSettings?.open?.('coach');
    drawerEl.querySelector('#coach-clear-btn').onclick = () => {
      messages = [];
      try { localStorage.removeItem(HIST_KEY); } catch (_) {}
      renderDrawer();
    };
    drawerEl.querySelectorAll('[data-qp]').forEach(b => {
      b.onclick = () => ask(QUICK_PROMPTS[Number(b.dataset.qp)].q);
    });
    drawerEl.querySelectorAll('[data-act]').forEach(b => {
      const [mi, ai] = b.dataset.act.split(':').map(Number);
      b.onclick = () => handleAction(messages[mi]?.actions?.[ai]);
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
      fabEl.title = 'Ouvrir le Coach IA Leonida (local)';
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
