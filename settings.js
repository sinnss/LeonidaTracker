// ⚙️ LeonidaTracker — Système complet d'Options & Paramètres (persisté localement)
window.LeonidaSettings = (() => {
  const STORE_KEY = 'leonida-settings-v1';

  const THEMES = {
    vice: {
      name: 'Vice Neon (Rose & Cyan)',
      bg: '#090b12', card: '#121625', card2: '#181e32',
      pink: '#ff5f87', coral: '#ff9a5a', cyan: '#38e8ff',
      grad: 'radial-gradient(circle at 12% 0%, rgba(255, 95, 135, 0.15), transparent 38%), radial-gradient(circle at 88% 5%, rgba(56, 232, 255, 0.13), transparent 36%)',
    },
    sunset: {
      name: 'Miami Sunset (Or & Corail)',
      bg: '#0d0911', card: '#1a1220', card2: '#23182b',
      pink: '#fb7185', coral: '#fbbf24', cyan: '#f59e0b',
      grad: 'radial-gradient(circle at 15% 0%, rgba(251, 146, 60, 0.18), transparent 40%), radial-gradient(circle at 85% 5%, rgba(244, 63, 94, 0.14), transparent 38%)',
    },
    ocean: {
      name: 'Leonida Ocean (Bleu & Turquoise)',
      bg: '#070d16', card: '#0f1a2b', card2: '#16243a',
      pink: '#38bdf8', coral: '#818cf8', cyan: '#2dd4bf',
      grad: 'radial-gradient(circle at 15% 0%, rgba(56, 189, 248, 0.16), transparent 40%), radial-gradient(circle at 85% 5%, rgba(45, 212, 191, 0.13), transparent 38%)',
    },
    emerald: {
      name: 'Everglades (Émeraude & Menthe)',
      bg: '#07110e', card: '#0f1f1a', card2: '#162b24',
      pink: '#10b981', coral: '#34d399', cyan: '#38e8ff',
      grad: 'radial-gradient(circle at 15% 0%, rgba(16, 185, 129, 0.16), transparent 40%), radial-gradient(circle at 85% 5%, rgba(56, 232, 255, 0.11), transparent 36%)',
    },
    oled: {
      name: 'OLED Noir Absolu (Économie yeux)',
      bg: '#000000', card: '#0b0d13', card2: '#131722',
      pink: '#ff5f87', coral: '#ff9a5a', cyan: '#38e8ff',
      grad: 'none',
    },
    synthwave: {
      name: '🌴 Vice 1986 (Synthwave Violet & Magenta)',
      bg: '#0d0618', card: '#170c29', card2: '#22123c',
      pink: '#f43f97', coral: '#c084fc', cyan: '#22d3ee',
      grad: 'radial-gradient(circle at 18% 0%, rgba(244, 63, 151, 0.22), transparent 42%), radial-gradient(circle at 86% 6%, rgba(34, 211, 238, 0.18), transparent 40%)',
    },
    daylight: {
      name: '☀️ Leonida Jour (Thème Clair)',
      bg: '#f1f5f9', card: '#ffffff', card2: '#e2e8f0',
      text: '#0f172a', muted: '#475569', border: 'rgba(15, 23, 42, 0.12)', borderStrong: 'rgba(15, 23, 42, 0.24)',
      pink: '#e11d48', coral: '#ea580c', cyan: '#0284c7',
      grad: 'radial-gradient(circle at 12% 0%, rgba(225, 29, 72, 0.08), transparent 36%), radial-gradient(circle at 88% 5%, rgba(2, 132, 199, 0.08), transparent 36%)',
    },
  };

  const DEFAULTS = {
    // Apparence
    theme: 'vice',
    density: 'normal',        // 'compact' | 'normal' | 'comfort'
    fontScale: 100,           // 90 | 100 | 110 | 120
    reducedMotion: false,
    defaultTab: 'checklist',  // checklist | map | platinum | evolution | challenges | ps5
    defaultFilter: 'todo',    // todo | all | done
    streamerMode: false,      // masque pseudo PSN, IP PS5, chemin PC
    showFloatCoachBtn: true,

    // Carte de Leonida
    mapTheme: 'dark',         // 'dark' | 'light'
    mapHideDone: true,
    mapShowLabels: true,
    mapPinSize: 'normal',     // 'small' | 'normal' | 'large'
    mapTourStops: 10,         // 5 | 10 | 15 | 20
    mapAutoCenterPlayer: true,

    // Coach IA & Ollama / LM Studio
    coachMode: 'auto',        // 'auto' | 'builtin' | 'ollama' | 'lmstudio'
    coachOllamaUrl: 'http://127.0.0.1:11434',
    coachLmstudioUrl: 'http://127.0.0.1:1234',
    coachModel: '',
    coachStyle: 'concise',    // 'concise' | 'detailed' | 'speedrun'
    coachTemperature: 0.35,
    coachMaxTokens: 550,
    coachKeepHistory: true,
    coachExtraPrompt: '',

    // Progression, Chrono & Auto-refresh
    timerSound: true,
    timerVolume: 70,          // 0..100
    autoRefreshSec: 0,        // 0 (off) | 30 | 60 | 180
    planSortMode: 'pct',      // 'pct' | 'easy_challenges' | 'quick_wins'
  };

  let cfg = { ...DEFAULTS };
  let modalEl = null;
  let activeSec = 'appearance';
  let llmInfo = null;
  let sysInfo = null;
  let refreshTimer = null;

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      cfg = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
    } catch (_) {
      cfg = { ...DEFAULTS };
    }
    apply();
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); } catch (_) {}
    apply();
    window.dispatchEvent(new CustomEvent('leonida:settings-changed', { detail: { ...cfg } }));
  }

  function get(key) { return key ? cfg[key] : { ...cfg }; }

  function set(patch) {
    cfg = { ...cfg, ...patch };
    save();
  }

  function reset() {
    cfg = { ...DEFAULTS };
    save();
  }

  function apply() {
    const root = document.documentElement;
    const t = THEMES[cfg.theme] || THEMES.vice;
    root.style.setProperty('--bg', t.bg);
    root.style.setProperty('--card', t.card);
    root.style.setProperty('--card-2', t.card2);
    root.style.setProperty('--pink', t.pink);
    root.style.setProperty('--coral', t.coral);
    root.style.setProperty('--cyan', t.cyan);
    root.style.setProperty('--bg-grad', t.grad);
    root.style.setProperty('--text', t.text || '#eef2ff');
    root.style.setProperty('--muted', t.muted || '#94a3b8');
    root.style.setProperty('--border', t.border || 'rgba(255, 255, 255, 0.08)');
    root.style.setProperty('--border-strong', t.borderStrong || 'rgba(255, 255, 255, 0.16)');

    root.style.fontSize = (Number(cfg.fontScale) || 100) + '%';
    document.body.classList.toggle('density-compact', cfg.density === 'compact');
    document.body.classList.toggle('density-comfort', cfg.density === 'comfort');
    document.body.classList.toggle('reduced-motion', Boolean(cfg.reducedMotion));
    document.body.classList.toggle('streamer-mode', Boolean(cfg.streamerMode));

    const fab = document.getElementById('coach-fab');
    if (fab) fab.style.display = cfg.showFloatCoachBtn ? 'flex' : 'none';

    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    const sec = Number(cfg.autoRefreshSec) || 0;
    if (sec >= 15) {
      refreshTimer = setInterval(() => {
        if (typeof window.reloadTrackerSaves === 'function') window.reloadTrackerSaves(false);
      }, sec * 1000);
    }
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  async function probeLLMs() {
    try {
      const qs = new URLSearchParams({
        ollamaUrl: cfg.coachOllamaUrl || 'http://127.0.0.1:11434',
        lmstudioUrl: cfg.coachLmstudioUrl || 'http://127.0.0.1:1234',
      });
      const r = await fetch('/api/coach/status?' + qs.toString());
      llmInfo = await r.json();
    } catch (_) {
      llmInfo = { ollama: { available: false, models: [] }, lmstudio: { available: false, models: [] } };
    }
    return llmInfo;
  }

  async function fetchSysInfo() {
    try {
      const r = await fetch('/api/system/info');
      sysInfo = await r.json();
    } catch (_) {
      sysInfo = null;
    }
  }

  function open(section) {
    if (section) activeSec = section;
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.className = 'cmd-overlay';
      modalEl.id = 'settings-overlay';
      modalEl.onclick = (e) => { if (e.target === modalEl) close(); };
      document.body.appendChild(modalEl);
    }
    modalEl.style.display = 'flex';
    renderModal();
    Promise.all([probeLLMs(), fetchSysInfo()]).then(() => {
      if (modalEl && modalEl.style.display !== 'none') renderModal();
    });
  }

  function close() {
    if (modalEl) modalEl.style.display = 'none';
  }

  function renderSection() {
    if (activeSec === 'appearance') {
      const curL = window.LeonidaI18n ? window.LeonidaI18n.getLang() : 'fr';
      const langList = window.LeonidaI18n ? window.LeonidaI18n.LANGS : [{ code: 'fr', flag: '🇫🇷', name: 'Français' }];
      return `
        <div class="set-grid">
          <div class="set-row">
            <div>
              <div class="set-lbl">🌍 Langue de l'application</div>
              <div class="set-desc">Change instantanément la langue de l'interface et du Coach IA (7 langues).</div>
            </div>
            <select id="set-lang" class="set-ctl">
              ${langList.map(l => `<option value="${l.code}" ${curL === l.code ? 'selected' : ''}>${l.flag} ${esc(l.name)}</option>`).join('')}
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🎨 Thème visuel</div>
              <div class="set-desc">Change immédiatement les couleurs et le contraste de l'application.</div>
            </div>
            <select id="set-theme" class="set-ctl">
              ${Object.entries(THEMES).map(([k, v]) => `<option value="${k}" ${cfg.theme === k ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">📐 Densité d'affichage</div>
              <div class="set-desc">Compact affiche plus de lignes à l'écran, Confort espace davantage.</div>
            </div>
            <select id="set-density" class="set-ctl">
              <option value="compact" ${cfg.density === 'compact' ? 'selected' : ''}>Compacte</option>
              <option value="normal" ${cfg.density === 'normal' ? 'selected' : ''}>Normale</option>
              <option value="comfort" ${cfg.density === 'comfort' ? 'selected' : ''}>Confort</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🔎 Taille du texte (${cfg.fontScale} %)</div>
              <div class="set-desc">Agrandis ou réduis la police globale pour ton écran.</div>
            </div>
            <input type="range" id="set-fontScale" min="85" max="125" step="5" value="${cfg.fontScale}" class="set-range" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🏠 Onglet ouvert au démarrage</div>
              <div class="set-desc">Onglet affiché dès l'ouverture de LeonidaTracker.</div>
            </div>
            <select id="set-defaultTab" class="set-ctl">
              <option value="checklist" ${cfg.defaultTab === 'checklist' ? 'selected' : ''}>📋 Checklist 100 %</option>
              <option value="map" ${cfg.defaultTab === 'map' ? 'selected' : ''}>🗺️ Carte de Leonida</option>
              <option value="platinum" ${cfg.defaultTab === 'platinum' ? 'selected' : ''}>🏆 QG Platine</option>
              <option value="evolution" ${cfg.defaultTab === 'evolution' ? 'selected' : ''}>📈 Évolution & Plan</option>
              <option value="challenges" ${cfg.defaultTab === 'challenges' ? 'selected' : ''}>🎯 Défis & Guides</option>
              <option value="ps5" ${cfg.defaultTab === 'ps5' ? 'selected' : ''}>📡 Synchro PS5</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🧹 Filtre par défaut des listes</div>
              <div class="set-desc">Afficher uniquement ce qu'il reste à faire ou tout afficher.</div>
            </div>
            <select id="set-defaultFilter" class="set-ctl">
              <option value="todo" ${cfg.defaultFilter === 'todo' ? 'selected' : ''}>À faire uniquement</option>
              <option value="all" ${cfg.defaultFilter === 'all' ? 'selected' : ''}>Tout afficher</option>
              <option value="done" ${cfg.defaultFilter === 'done' ? 'selected' : ''}>Terminés</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🎥 Mode Streamer / Confidentialité</div>
              <div class="set-desc">Floute automatiquement le pseudo PSN, l'IP locale de ta PS5 et les chemins PC à l'écran.</div>
            </div>
            <input type="checkbox" id="set-streamerMode" ${cfg.streamerMode ? 'checked' : ''} class="set-chk" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">⚡ Réduire les animations</div>
              <div class="set-desc">Désactive les transitions visuelles pour un maximum de fluidité sur PC portable.</div>
            </div>
            <input type="checkbox" id="set-reducedMotion" ${cfg.reducedMotion ? 'checked' : ''} class="set-chk" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🤖 Bouton flottant Coach IA en bas à droite</div>
              <div class="set-desc">Garde un accès rapide au Coach IA depuis n'importe quel onglet.</div>
            </div>
            <input type="checkbox" id="set-showFloatCoachBtn" ${cfg.showFloatCoachBtn ? 'checked' : ''} class="set-chk" />
          </div>
        </div>
      `;
    }

    if (activeSec === 'map') {
      return `
        <div class="set-grid">
          <div class="set-row">
            <div>
              <div class="set-lbl">🌙 Style de la carte par défaut</div>
              <div class="set-desc">Thème sombre néon ou thème clair haute lisibilité.</div>
            </div>
            <select id="set-mapTheme" class="set-ctl">
              <option value="dark" ${cfg.mapTheme === 'dark' ? 'selected' : ''}>Sombre (Néon Vice City)</option>
              <option value="light" ${cfg.mapTheme === 'light' ? 'selected' : ''}>Clair (Carte papier)</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">✅ Masquer les points déjà validés</div>
              <div class="set-desc">Ne montre que les collectibles / cascades qu'il te reste à faire.</div>
            </div>
            <input type="checkbox" id="set-mapHideDone" ${cfg.mapHideDone ? 'checked' : ''} class="set-chk" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🏷️ Afficher les noms de quartiers & lieux</div>
              <div class="set-desc">Affiche les étiquettes des villes, plages et zones de Leonida.</div>
            </div>
            <input type="checkbox" id="set-mapShowLabels" ${cfg.mapShowLabels ? 'checked' : ''} class="set-chk" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">📍 Taille des marqueurs (pins)</div>
              <div class="set-desc">Ajuste la taille des points cliquables sur la carte vectorielle.</div>
            </div>
            <select id="set-mapPinSize" class="set-ctl">
              <option value="small" ${cfg.mapPinSize === 'small' ? 'selected' : ''}>Petits (précis)</option>
              <option value="normal" ${cfg.mapPinSize === 'normal' ? 'selected' : ''}>Normaux</option>
              <option value="large" ${cfg.mapPinSize === 'large' ? 'selected' : ''}>Grands (très visibles)</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🧭 Nombre d'étapes de l'itinéraire optimisé (touche R)</div>
              <div class="set-desc">Combien de points successifs relier pour ta tournée de farm.</div>
            </div>
            <select id="set-mapTourStops" class="set-ctl">
              ${[5, 10, 15, 20].map(n => `<option value="${n}" ${Number(cfg.mapTourStops) === n ? 'selected' : ''}>${n} étapes</option>`).join('')}
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🎯 Centrer automatiquement sur le joueur</div>
              <div class="set-desc">Affiche le repère GPS de Lucia/Jason et les distances en mètres.</div>
            </div>
            <input type="checkbox" id="set-mapAutoCenterPlayer" ${cfg.mapAutoCenterPlayer ? 'checked' : ''} class="set-chk" />
          </div>
        </div>
      `;
    }

    if (activeSec === 'coach') {
      const ol = llmInfo?.ollama || { available: false, models: [] };
      const lm = llmInfo?.lmstudio || { available: false, models: [] };
      const allModels = [
        ...(ol.models || []).map(m => ({ label: 'Ollama : ' + m, val: m })),
        ...(lm.models || []).map(m => ({ label: 'LM Studio : ' + m, val: m })),
      ];
      return `
        <div class="tip-box" style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <b>Statut IA locale :</b>
              <span class="badge ${ol.available ? 'b-done' : 'b-todo'}" style="margin-left:6px;">${ol.available ? '🟢 Ollama (' + ol.models.length + ' modèles)' : '⚪ Ollama non détecté'}</span>
              <span class="badge ${lm.available ? 'b-done' : 'b-todo'}" style="margin-left:6px;">${lm.available ? '🟢 LM Studio (' + lm.models.length + ')' : '⚪ LM Studio off'}</span>
            </div>
            <button class="btn" id="set-probe-llm" style="padding:5px 10px;font-size:12px;">🔍 Tester maintenant</button>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-top:6px;">
            Sans Ollama/LM Studio, le <b>moteur expert intégré</b> fonctionne instantanément hors ligne. Pour une vraie IA conversationnelle locale, installe Ollama puis lance <code>ollama run qwen2.5:3b</code>.
          </div>
        </div>

        <div class="set-grid">
          <div class="set-row">
            <div>
              <div class="set-lbl">🧠 Moteur du Coach IA</div>
              <div class="set-desc">Auto utilise Ollama/LM Studio s'il tourne, sinon le moteur expert intégré.</div>
            </div>
            <select id="set-coachMode" class="set-ctl">
              <option value="auto" ${cfg.coachMode === 'auto' ? 'selected' : ''}>Automatique (Recommandé)</option>
              <option value="builtin" ${cfg.coachMode === 'builtin' ? 'selected' : ''}>Moteur expert intégré uniquement (instantané)</option>
              <option value="ollama" ${cfg.coachMode === 'ollama' ? 'selected' : ''}>Ollama local uniquement</option>
              <option value="lmstudio" ${cfg.coachMode === 'lmstudio' ? 'selected' : ''}>LM Studio local uniquement</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">📦 Modèle IA local préféré</div>
              <div class="set-desc">Sélectionne un modèle détecté ou laisse "Automatique".</div>
            </div>
            <select id="set-coachModel" class="set-ctl">
              <option value="">Automatique (1er modèle disponible)</option>
              ${allModels.map(m => `<option value="${esc(m.val)}" ${cfg.coachModel === m.val ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
              ${cfg.coachModel && !allModels.some(m => m.val === cfg.coachModel) ? `<option value="${esc(cfg.coachModel)}" selected>${esc(cfg.coachModel)}</option>` : ''}
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🗣️ Style des réponses</div>
              <div class="set-desc">Adapte le ton et la longueur des conseils du Coach.</div>
            </div>
            <select id="set-coachStyle" class="set-ctl">
              <option value="concise" ${cfg.coachStyle === 'concise' ? 'selected' : ''}>Direct & concis</option>
              <option value="detailed" ${cfg.coachStyle === 'detailed' ? 'selected' : ''}>Détaillé & pédagogue</option>
              <option value="speedrun" ${cfg.coachStyle === 'speedrun' ? 'selected' : ''}>Speedrun 100 % (rentabilité max)</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🌡️ Créativité / Température (${Number(cfg.coachTemperature).toFixed(2)})</div>
              <div class="set-desc">Plus bas = ultra fidèle aux chiffres, plus haut = plus libre.</div>
            </div>
            <input type="range" id="set-coachTemperature" min="0.1" max="0.9" step="0.05" value="${cfg.coachTemperature}" class="set-range" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">📏 Longueur max des réponses (${cfg.coachMaxTokens} tokens)</div>
              <div class="set-desc">Limite la taille des réponses générées par Ollama / LM Studio.</div>
            </div>
            <input type="range" id="set-coachMaxTokens" min="200" max="1500" step="50" value="${cfg.coachMaxTokens}" class="set-range" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🔗 Adresse Ollama locale</div>
              <div class="set-desc">Par défaut http://127.0.0.1:11434 (localhost uniquement).</div>
            </div>
            <input type="text" id="set-coachOllamaUrl" value="${esc(cfg.coachOllamaUrl)}" class="set-ctl" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🔗 Adresse LM Studio locale</div>
              <div class="set-desc">Par défaut http://127.0.0.1:1234 (localhost uniquement).</div>
            </div>
            <input type="text" id="set-coachLmstudioUrl" value="${esc(cfg.coachLmstudioUrl)}" class="set-ctl" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">💬 Garder l'historique du chat Coach</div>
              <div class="set-desc">Mémorise tes dernières discussions en local sur ton PC.</div>
            </div>
            <input type="checkbox" id="set-coachKeepHistory" ${cfg.coachKeepHistory ? 'checked' : ''} class="set-chk" />
          </div>

          <div class="set-row" style="flex-direction:column;align-items:stretch;gap:6px;">
            <div class="set-lbl">✍️ Consigne personnalisée pour l'IA (optionnel)</div>
            <textarea id="set-coachExtraPrompt" rows="2" placeholder="Ex. Donne-moi toujours des astuces sans spoiler l'histoire…" class="set-ctl" style="width:100%;resize:vertical;">${esc(cfg.coachExtraPrompt)}</textarea>
          </div>
        </div>
      `;
    }

    if (activeSec === 'progress') {
      return `
        <div class="set-grid">
          <div class="set-row">
            <div>
              <div class="set-lbl">🔔 Bip sonore de fin du Chronomètre</div>
              <div class="set-desc">Joue une alerte sonore à la fin d'un défi chronométré.</div>
            </div>
            <input type="checkbox" id="set-timerSound" ${cfg.timerSound ? 'checked' : ''} class="set-chk" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🔊 Volume du chronomètre (${cfg.timerVolume} %)</div>
              <div class="set-desc">Volume du signal sonore du chrono.</div>
            </div>
            <input type="range" id="set-timerVolume" min="10" max="100" step="10" value="${cfg.timerVolume}" class="set-range" />
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🔄 Actualisation automatique des sauvegardes</div>
              <div class="set-desc">Vérifie périodiquement si une nouvelle sauvegarde a été ajoutée.</div>
            </div>
            <select id="set-autoRefreshSec" class="set-ctl">
              <option value="0" ${Number(cfg.autoRefreshSec) === 0 ? 'selected' : ''}>Manuelle uniquement</option>
              <option value="30" ${Number(cfg.autoRefreshSec) === 30 ? 'selected' : ''}>Toutes les 30 secondes</option>
              <option value="60" ${Number(cfg.autoRefreshSec) === 60 ? 'selected' : ''}>Toutes les minutes</option>
              <option value="180" ${Number(cfg.autoRefreshSec) === 180 ? 'selected' : ''}>Toutes les 3 minutes</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">🎯 Stratégie du Planificateur 100 %</div>
              <div class="set-desc">Ordre de recommandation dans l'onglet Évolution & Plan.</div>
            </div>
            <select id="set-planSortMode" class="set-ctl">
              <option value="pct" ${cfg.planSortMode === 'pct' ? 'selected' : ''}>Presque terminés d'abord</option>
              <option value="easy_challenges" ${cfg.planSortMode === 'easy_challenges' ? 'selected' : ''}>Défis faciles prioritaires</option>
              <option value="quick_wins" ${cfg.planSortMode === 'quick_wins' ? 'selected' : ''}>Gains rapides</option>
            </select>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">📥 Importer une sauvegarde déchiffrée (memory.dat / SARC*)</div>
              <div class="set-desc">Tu peux aussi glisser-déposer le fichier directement n'importe où dans la fenêtre.</div>
            </div>
            <button class="btn btn-primary" id="set-import-save-btn">📥 Choisir un fichier</button>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">⚖️ Comparer 2 sauvegardes</div>
              <div class="set-desc">Compare ton avancement exact entre deux sauvegardes PS5.</div>
            </div>
            <button class="btn" id="set-open-compare">⚖️ Ouvrir le comparateur</button>
          </div>

          <div class="set-row">
            <div>
              <div class="set-lbl">📸 Carte visuelle de progression (PNG)</div>
              <div class="set-desc">Génère une carte style Vice City (sans ID privé) à partager sur Discord / WhatsApp.</div>
            </div>
            <button class="btn" id="set-open-png">📸 Générer ma carte PNG</button>
          </div>
        </div>
      `;
    }

    // system tab
    return `
      <div class="set-grid">
        <div class="set-row">
          <div>
            <div class="set-lbl">📂 Dossier des données LeonidaTracker</div>
            <div class="set-desc private-blur">${esc(sysInfo?.homeDir || 'Documents\\LeonidaTracker')} • Version ${esc(sysInfo?.version || '1.2.0')}</div>
          </div>
          <button class="btn" id="set-open-folder">📂 Ouvrir le dossier</button>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">🛡️ Pare-feu Windows & Réseau Privé (PS5)</div>
            <div class="set-desc">Autorise automatiquement la connexion locale avec la PS5 (TCP 1004-1005 / UDP 1006).</div>
          </div>
          <button class="btn btn-primary" id="set-fix-firewall">🛡️ Configurer (Admin)</button>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">💾 Sauvegarde complète des données utilisateur (JSON)</div>
            <div class="set-desc">Exporte ou restaure tes options, checkmarks carte, trophées PSN cochés et liste de session.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn" id="set-backup-export">⬇️ Exporter</button>
            <button class="btn" id="set-backup-import">⬆️ Restaurer</button>
          </div>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">🔄 Mises à jour GitHub (LeonidaTracker)</div>
            <div class="set-desc">Vérifie en 1 clic si une nouvelle version officielle est disponible sur GitHub.</div>
          </div>
          <button class="btn" id="set-check-update">🔄 Vérifier MAJ</button>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">🪄 Assistant de 1er lancement</div>
            <div class="set-desc">Relance la configuration guidée en 4 étapes (Langue → Pare-feu → GarlicSaves → PS5).</div>
          </div>
          <button class="btn" id="set-open-wizard">🪄 Lancer l'assistant</button>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">🧹 Vider le cache d'analyse serveur</div>
            <div class="set-desc">Force la relecture complète des fichiers de sauvegarde au prochain rafraîchissement.</div>
          </div>
          <button class="btn" id="set-clear-cache">🧹 Vider le cache</button>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">♻️ Réinitialiser toutes les options par défaut</div>
            <div class="set-desc">Ne supprime jamais tes sauvegardes PS5 ni tes trophées cochés.</div>
          </div>
          <button class="btn" id="set-reset-all" style="border-color:#f43f5e;color:#fda4af;">♻️ Réinitialiser</button>
        </div>
      </div>
    `;
  }

  function renderModal() {
    if (!modalEl) return;
    const tabs = [
      ['appearance', '🎨 Apparence'],
      ['map', '🗺️ Carte'],
      ['coach', '🤖 Coach IA / Ollama'],
      ['progress', '🏆 Progression & Outils'],
      ['system', '📡 Système & Données'],
    ];

    modalEl.innerHTML = `
      <div class="card cmd-modal" style="width:790px;max-height:84vh;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
          <div>
            <div style="font-size:18px;font-weight:800;">⚙️ Options & Paramètres — LeonidaTracker</div>
            <div style="font-size:12px;color:var(--muted);">Tous les réglages sont enregistrés automatiquement en local sur ton PC.</div>
          </div>
          <button class="btn" id="set-close">✕ Fermer</button>
        </div>

        <div class="tabs" style="margin-bottom:14px;">
          ${tabs.map(([id, lbl]) => `<button class="tab ${activeSec === id ? 'active' : ''}" data-set-tab="${id}">${lbl}</button>`).join('')}
        </div>

        <div style="overflow-y:auto;padding-right:4px;max-height:58vh;">
          ${renderSection()}
        </div>
      </div>
    `;

    modalEl.querySelector('#set-close').onclick = close;
    modalEl.querySelectorAll('[data-set-tab]').forEach(b => {
      b.onclick = () => { activeSec = b.dataset.setTab; renderModal(); };
    });

    const bindVal = (id, key, conv = (v) => v) => {
      const el = modalEl.querySelector('#' + id);
      if (!el) return;
      el.onchange = () => { set({ [key]: conv(el.value) }); renderModal(); };
    };
    const bindChk = (id, key) => {
      const el = modalEl.querySelector('#' + id);
      if (!el) return;
      el.onchange = () => { set({ [key]: el.checked }); };
    };

    const langEl = modalEl.querySelector('#set-lang');
    if (langEl && window.LeonidaI18n) {
      langEl.onchange = () => { window.LeonidaI18n.setLang(langEl.value); renderModal(); };
    }

    bindVal('set-theme', 'theme');
    bindVal('set-density', 'density');
    bindVal('set-fontScale', 'fontScale', Number);
    bindVal('set-defaultTab', 'defaultTab');
    bindVal('set-defaultFilter', 'defaultFilter');
    bindChk('set-streamerMode', 'streamerMode');
    bindChk('set-reducedMotion', 'reducedMotion');
    bindChk('set-showFloatCoachBtn', 'showFloatCoachBtn');

    bindVal('set-mapTheme', 'mapTheme');
    bindChk('set-mapHideDone', 'mapHideDone');
    bindChk('set-mapShowLabels', 'mapShowLabels');
    bindVal('set-mapPinSize', 'mapPinSize');
    bindVal('set-mapTourStops', 'mapTourStops', Number);
    bindChk('set-mapAutoCenterPlayer', 'mapAutoCenterPlayer');

    bindVal('set-coachMode', 'coachMode');
    bindVal('set-coachModel', 'coachModel');
    bindVal('set-coachStyle', 'coachStyle');
    bindVal('set-coachTemperature', 'coachTemperature', Number);
    bindVal('set-coachMaxTokens', 'coachMaxTokens', Number);
    bindVal('set-coachOllamaUrl', 'coachOllamaUrl');
    bindVal('set-coachLmstudioUrl', 'coachLmstudioUrl');
    bindChk('set-coachKeepHistory', 'coachKeepHistory');
    bindVal('set-coachExtraPrompt', 'coachExtraPrompt');

    bindChk('set-timerSound', 'timerSound');
    bindVal('set-timerVolume', 'timerVolume', Number);
    bindVal('set-autoRefreshSec', 'autoRefreshSec', Number);
    bindVal('set-planSortMode', 'planSortMode');

    const probeBtn = modalEl.querySelector('#set-probe-llm');
    if (probeBtn) probeBtn.onclick = async () => {
      probeBtn.textContent = '⏳ Détection…';
      await probeLLMs();
      renderModal();
      window.GTA6Tools?.toast('Détection Ollama / LM Studio terminée');
    };

    const impSave = modalEl.querySelector('#set-import-save-btn');
    if (impSave) impSave.onclick = () => { close(); window.GTA6Tools?.promptImportSave?.(); };

    const openCmp = modalEl.querySelector('#set-open-compare');
    if (openCmp) openCmp.onclick = () => { close(); window.GTA6Tools?.openComparator?.(); };

    const openPng = modalEl.querySelector('#set-open-png');
    if (openPng) openPng.onclick = () => { close(); window.GTA6Tools?.openShareCard?.(); };

    const openDir = modalEl.querySelector('#set-open-folder');
    if (openDir) openDir.onclick = async () => {
      await fetch('/api/system/open-folder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      window.GTA6Tools?.toast('📂 Dossier Documents\\LeonidaTracker ouvert');
    };

    const fwBtn = modalEl.querySelector('#set-fix-firewall');
    if (fwBtn) fwBtn.onclick = async () => {
      const r = await fetch('/api/system/firewall-fix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const d = await r.json().catch(() => ({}));
      window.GTA6Tools?.toast(d.message || '🛡️ Demande Administrateur ouverte');
    };

    const expBtn = modalEl.querySelector('#set-backup-export');
    if (expBtn) expBtn.onclick = () => window.GTA6Tools?.exportBackup?.();

    const impBtn = modalEl.querySelector('#set-backup-import');
    if (impBtn) impBtn.onclick = () => window.GTA6Tools?.importBackup?.();

    const updBtn = modalEl.querySelector('#set-check-update');
    if (updBtn) updBtn.onclick = async () => {
      updBtn.textContent = '⏳ Vérification…';
      try {
        const r = await fetch('/api/system/check-update');
        const d = await r.json();
        if (d.hasUpdate) {
          window.GTA6Tools?.toast?.(`✨ Nouvelle version v${d.latest} disponible sur GitHub !`);
          fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: d.url }) });
        } else {
          window.GTA6Tools?.toast?.(`✅ Tu es déjà à jour (v${d.current}) !`);
        }
      } catch (_) {
        window.GTA6Tools?.toast?.('Impossible de vérifier GitHub hors ligne.');
      }
      updBtn.textContent = '🔄 Vérifier MAJ';
    };

    const wizBtn = modalEl.querySelector('#set-open-wizard');
    if (wizBtn) wizBtn.onclick = () => { close(); window.LeonidaWizard?.open?.(0); };

    const clrBtn = modalEl.querySelector('#set-clear-cache');
    if (clrBtn) clrBtn.onclick = async () => {
      await fetch('/api/system/clear-cache', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (typeof window.reloadTrackerSaves === 'function') window.reloadTrackerSaves(false);
      window.GTA6Tools?.toast('🧹 Cache vidé et sauvegarde relue');
    };

    const rstBtn = modalEl.querySelector('#set-reset-all');
    if (rstBtn) rstBtn.onclick = () => {
      reset();
      renderModal();
      window.GTA6Tools?.toast('♻️ Options réinitialisées par défaut');
    };
  }

  load();
  return { get, set, reset, open, close, probeLLMs, THEMES };
})();
