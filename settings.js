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
    mapTheme: 'ps5',          // 'ps5' | 'dark' | 'satellite'
    mapHideDone: true,
    mapShowLabels: true,
    mapPinSize: 'normal',     // 'small' | 'normal' | 'large'
    mapTourStops: 10,         // 5 | 10 | 15 | 20
    mapAutoCenterPlayer: true,
    mapAutoPhotos: true,      // charge photos & guides vidéo sur la carte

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
    autoCheckUpdates: true,   // vérifie automatiquement les MAJ au lancement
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
              <option value="mega" ${cfg.defaultTab === 'mega' ? 'selected' : ''}>🚀 Labo v4.0</option>
              <option value="hub" ${cfg.defaultTab === 'hub' ? 'selected' : ''}>⚡ Hub & Quêtes</option>
              <option value="map" ${cfg.defaultTab === 'map' ? 'selected' : ''}>🗺️ Carte de Leonida</option>
              <option value="trophies" ${cfg.defaultTab === 'trophies' || cfg.defaultTab === 'platinum' ? 'selected' : ''}>🏆 QG Platine</option>
              <option value="planner" ${cfg.defaultTab === 'planner' || cfg.defaultTab === 'evolution' ? 'selected' : ''}>📈 Évolution & Plan</option>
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
              <option value="ps5" ${(cfg.mapTheme === 'ps5' || cfg.mapTheme === 'light') ? 'selected' : ''}>🎮 PS5 Pause (Officiel 0,25 m)</option>
              <option value="dark" ${cfg.mapTheme === 'dark' ? 'selected' : ''}>🌙 PS5 Nuit (Haute lisibilité)</option>
              <option value="satellite" ${cfg.mapTheme === 'satellite' ? 'selected' : ''}>🌍 Satellite + Routes PS5</option>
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

          <div class="set-row">
            <div>
              <div class="set-lbl">📸 Photos & guides vidéo en direct sur la carte</div>
              <div class="set-desc">Affiche automatiquement des captures d'écran & vidéos guides quand tu cliques sur un point de la carte.</div>
            </div>
            <input type="checkbox" id="set-mapAutoPhotos" ${cfg.mapAutoPhotos !== false ? 'checked' : ''} class="set-chk" />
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
            <div class="set-lbl">⚡ Mise à jour automatique en 1 clic</div>
            <div class="set-desc">Télécharge, remplace LeonidaTracker.exe et redémarre tout seul — sans passer par GitHub !</div>
          </div>
          <button class="btn btn-primary" id="set-check-update">⬇️ Vérifier & Mettre à jour</button>
        </div>

        <div class="set-row">
          <div>
            <div class="set-lbl">🔔 Vérifier automatiquement les mises à jour au lancement</div>
            <div class="set-desc">Affiche un bouton « ⬇️ MAJ » en haut dès qu'une nouvelle version officielle sort.</div>
          </div>
          <input type="checkbox" id="set-autoCheckUpdates" ${cfg.autoCheckUpdates !== false ? 'checked' : ''} class="set-chk" />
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
    bindChk('set-mapAutoPhotos', 'mapAutoPhotos');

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
    bindChk('set-autoCheckUpdates', 'autoCheckUpdates');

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
    if (updBtn) updBtn.onclick = () => {
      close();
      openUpdateModal(null);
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

  let updModalEl = null;
  let updPollTimer = null;

  function fmtMb(bytes) {
    if (!bytes || bytes <= 0) return '—';
    return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
  }

  function formatReleaseNotes(md) {
    if (!md) return '<div style="color:var(--muted);">Nouvelles optimisations et améliorations pour LeonidaTracker.</div>';
    return esc(md)
      .split(/\r?\n/)
      .slice(0, 32)
      .map(line => {
        const t = line.trim();
        if (!t) return '<div style="height:6px;"></div>';
        if (t.startsWith('### ')) return `<div style="font-weight:800;color:var(--cyan);margin-top:6px;">${t.slice(4)}</div>`;
        if (t.startsWith('## ')) return `<div style="font-weight:800;color:var(--pink);margin-top:8px;font-size:14px;">${t.slice(3)}</div>`;
        if (t.startsWith('- ') || t.startsWith('* ')) return `<div style="padding-left:10px;">• ${t.slice(2).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</div>`;
        return `<div>${t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</div>`;
      })
      .join('');
  }

  function closeUpdateModal() {
    if (updPollTimer) { clearInterval(updPollTimer); updPollTimer = null; }
    if (updModalEl) updModalEl.style.display = 'none';
  }

  async function openUpdateModal(prefetched, autoStart = false) {
    if (!updModalEl) {
      updModalEl = document.createElement('div');
      updModalEl.className = 'cmd-overlay';
      updModalEl.id = 'leonida-update-overlay';
      updModalEl.onclick = (e) => { if (e.target === updModalEl) closeUpdateModal(); };
      document.body.appendChild(updModalEl);
    }
    updModalEl.style.display = 'flex';
    updModalEl.innerHTML = `
      <div class="card cmd-modal" style="width:580px;max-width:94vw;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
          <div style="font-size:18px;font-weight:800;">⚡ Mise à jour automatique — LeonidaTracker</div>
          <button class="btn" id="upd-close">✕</button>
        </div>
        <div id="upd-body" style="padding:18px 4px;text-align:center;color:var(--muted);">
          ⏳ Vérification de la dernière version disponible…
        </div>
      </div>
    `;
    updModalEl.querySelector('#upd-close').onclick = closeUpdateModal;

    let info = prefetched;
    if (!info) {
      try {
        const r = await fetch('/api/system/check-update');
        info = await r.json();
      } catch (_) {
        info = { ok: false, error: 'Pas de connexion internet pour vérifier les mises à jour.' };
      }
    }

    const body = updModalEl.querySelector('#upd-body');
    if (!body) return;

    if (!info.ok) {
      body.innerHTML = `
        <div style="padding:14px;border-radius:12px;background:var(--red-bg);border:1px solid rgba(244,63,94,0.35);color:#fecdd3;text-align:left;">
          <b>⚠️ Impossible de vérifier la mise à jour</b>
          <div style="font-size:12.5px;margin-top:4px;">${esc(info.error || 'Connexion indisponible')}</div>
        </div>
        <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn" id="upd-retry-chk">🔄 Réessayer</button>
          <button class="btn" id="upd-cancel">Fermer</button>
        </div>
      `;
      body.querySelector('#upd-retry-chk').onclick = () => openUpdateModal(null);
      body.querySelector('#upd-cancel').onclick = closeUpdateModal;
      return;
    }

    if (!info.hasUpdate) {
      body.innerHTML = `
        <div style="padding:18px;border-radius:12px;background:var(--green-bg);border:1px solid rgba(34,197,94,0.35);text-align:center;">
          <div style="font-size:28px;margin-bottom:4px;">✅</div>
          <div style="font-size:16px;font-weight:800;color:#86efac;">Tu es déjà sur la dernière version (v${esc(info.current)}) !</div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:6px;">
            Dès qu'une nouvelle mise à jour sortira, tu pourras l'installer en 1 clic ici — sans jamais ouvrir GitHub.
          </div>
        </div>
        <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn" id="upd-retry-chk">🔄 Revérifier</button>
          <button class="btn btn-primary" id="upd-done">Parfait !</button>
        </div>
      `;
      body.querySelector('#upd-retry-chk').onclick = () => openUpdateModal(null);
      body.querySelector('#upd-done').onclick = closeUpdateModal;
      return;
    }

    const sizeTxt = info.assetSize ? fmtMb(info.assetSize) : '~21 Mo';
    const canAuto = Boolean(info.canAutoUpdate);
    const readonlyWarn = (canAuto && info.writableDir === false)
      ? `<div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:var(--amber-bg);color:#fde68a;font-size:12px;">⚠️ Le dossier actuel de LeonidaTracker.exe semble protégé en écriture. Si le remplacement échoue, déplace l'exe sur le Bureau ou dans Téléchargements.</div>`
      : '';

    body.style.textAlign = 'left';
    body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;background:linear-gradient(135deg, rgba(34,197,94,0.16), rgba(56,232,255,0.12));border:1px solid rgba(34,197,94,0.4);">
        <div>
          <div style="font-size:12px;color:var(--muted);">Nouvelle version prête à installer</div>
          <div style="font-size:18px;font-weight:900;">
            <span style="color:var(--muted);">v${esc(info.current)}</span>
            <span style="margin:0 6px;color:var(--cyan);">➜</span>
            <span style="color:#86efac;">v${esc(info.latest)}</span>
          </div>
        </div>
        <div style="text-align:right;font-size:12px;color:var(--muted);">
          <div><b>${esc(info.assetName || 'LeonidaTracker.exe')}</b></div>
          <div>Taille : ${sizeTxt} • Données conservées à 100 %</div>
        </div>
      </div>

      ${readonlyWarn}

      <div style="margin-top:12px;">
        <div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:6px;">📋 Nouveautés de la v${esc(info.latest)} :</div>
        <div style="max-height:190px;overflow-y:auto;padding:10px 12px;border-radius:10px;background:var(--card-2);border:1px solid var(--border);font-size:12.5px;line-height:1.5;">
          ${formatReleaseNotes(info.notes)}
        </div>
      </div>

      <div id="upd-progress-wrap" style="display:none;margin-top:14px;padding:12px 14px;border-radius:12px;background:var(--card-2);border:1px solid var(--border-strong);">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:6px;">
          <span id="upd-stage-txt">⏳ Préparation…</span>
          <span id="upd-pct-txt" style="color:var(--cyan);">0 %</span>
        </div>
        <div style="height:10px;border-radius:999px;background:rgba(255,255,255,0.08);overflow:hidden;">
          <div id="upd-bar" style="height:100%;width:0%;background:linear-gradient(90deg, var(--pink), var(--cyan));transition:width .25s ease;"></div>
        </div>
        <div id="upd-sub-txt" style="font-size:11.5px;color:var(--muted);margin-top:6px;">Tes sauvegardes PS5, options et trophées ne sont jamais touchés.</div>
      </div>

      <div id="upd-err-box" style="display:none;margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--red-bg);border:1px solid rgba(244,63,94,0.4);color:#fecdd3;font-size:12.5px;"></div>

      <div id="upd-actions" style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <button class="btn" id="upd-later" style="font-size:12.5px;">Plus tard</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${canAuto
            ? `<button class="btn btn-primary" id="upd-install-now" style="background:linear-gradient(135deg,#22c55e,#06b6d4);color:#06111a;font-weight:900;border:none;padding:10px 18px;">⬇️ Installer & redémarrer maintenant</button>`
            : `<button class="btn btn-primary" id="upd-open-manual">🌐 Télécharger la v${esc(info.latest)}</button>`
          }
        </div>
      </div>
    `;

    body.querySelector('#upd-later').onclick = closeUpdateModal;
    const manualBtn = body.querySelector('#upd-open-manual');
    if (manualBtn) {
      manualBtn.onclick = () => {
        fetch('/api/system/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: info.url }) });
      };
    }

    const startInstall = async () => {
      const btn = body.querySelector('#upd-install-now');
      const wrap = body.querySelector('#upd-progress-wrap');
      const errBox = body.querySelector('#upd-err-box');
      const stageEl = body.querySelector('#upd-stage-txt');
      const pctEl = body.querySelector('#upd-pct-txt');
      const barEl = body.querySelector('#upd-bar');
      const subEl = body.querySelector('#upd-sub-txt');

      if (btn) { btn.disabled = true; btn.textContent = '⏳ Mise à jour en cours…'; }
      if (errBox) errBox.style.display = 'none';
      if (wrap) wrap.style.display = 'block';

      try {
        const res = await fetch('/api/system/install-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assetUrl: info.assetUrl,
            version: info.latest,
            assetSize: info.assetSize || 0,
          }),
        });
        const st0 = await res.json();
        if (st0.status === 'error') throw new Error(st0.error || 'Erreur inconnue');
      } catch (e) {
        if (errBox) { errBox.style.display = 'block'; errBox.textContent = '❌ ' + (e.message || e); }
        if (btn) { btn.disabled = false; btn.textContent = '⬇️ Réessayer l’installation'; }
        return;
      }

      if (updPollTimer) clearInterval(updPollTimer);
      updPollTimer = setInterval(async () => {
        try {
          const r = await fetch('/api/system/update-status');
          const st = await r.json();
          const pct = Math.max(0, Math.min(100, Number(st.percent || 0)));
          if (barEl) barEl.style.width = pct + '%';
          if (pctEl) pctEl.textContent = pct + ' %';

          if (st.status === 'downloading') {
            if (stageEl) stageEl.textContent = `📥 Téléchargement de LeonidaTracker v${info.latest}…`;
            if (subEl && st.downloadedBytes > 0) {
              subEl.textContent = `${fmtMb(st.downloadedBytes)} / ${fmtMb(st.totalBytes || info.assetSize)} — Remplacement automatique dès la fin du téléchargement`;
            }
          } else if (st.status === 'verifying') {
            if (stageEl) stageEl.textContent = '🔍 Vérification de l’intégrité du fichier…';
            if (subEl) subEl.textContent = 'Contrôle du fichier exécutable Windows avant remplacement…';
          } else if (st.status === 'applying') {
            clearInterval(updPollTimer);
            updPollTimer = null;
            if (stageEl) stageEl.textContent = `🚀 Installation de la v${info.latest} & redémarrage automatique…`;
            if (subEl) subEl.textContent = 'La fenêtre va se fermer puis se rouvrir toute seule sur la nouvelle version !';
            if (btn) btn.textContent = '🚀 Redémarrage en cours…';
            setTimeout(() => { try { window.close(); } catch (_) {} }, 500);
          } else if (st.status === 'error') {
            clearInterval(updPollTimer);
            updPollTimer = null;
            if (errBox) { errBox.style.display = 'block'; errBox.textContent = '❌ ' + (st.error || 'Échec du téléchargement'); }
            if (btn) { btn.disabled = false; btn.textContent = '⬇️ Réessayer l’installation'; }
          }
        } catch (_) {
          // Server is shutting down to perform the exe swap & auto-relaunch!
          clearInterval(updPollTimer);
          updPollTimer = null;
          if (stageEl) stageEl.textContent = `🚀 Remplacement en cours — redémarrage sur v${info.latest}…`;
          if (barEl) barEl.style.width = '100%';
          if (pctEl) pctEl.textContent = '100 %';
          setTimeout(() => { try { window.close(); } catch (_) {} }, 300);
        }
      }, 300);
    };

    const installBtn = body.querySelector('#upd-install-now');
    if (installBtn) {
      installBtn.onclick = startInstall;
      if (autoStart) startInstall();
    }
  }

  function showUpdateBanner(info) {
    if (!info || !info.hasUpdate) return;
    const dismissKey = 'leonida-dismiss-upd-' + info.latest;
    if (sessionStorage.getItem(dismissKey) === '1') return;
    if (document.getElementById('leonida-upd-banner')) return;

    const bar = document.createElement('div');
    bar.id = 'leonida-upd-banner';
    bar.style.cssText = 'max-width:1420px;margin:10px auto 0;padding:10px 16px;border-radius:12px;background:linear-gradient(90deg,rgba(34,197,94,0.18),rgba(56,232,255,0.14));border:1px solid rgba(34,197,94,0.45);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;';
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <span style="font-size:18px;">✨</span>
        <div>
          <b>Nouvelle version LeonidaTracker v${esc(info.latest)} disponible !</b>
          <span style="font-size:12.5px;color:var(--muted);margin-left:6px;">(Actuelle : v${esc(info.current)}) — Installation automatique en 1 clic, sans passer par GitHub.</span>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <button class="btn btn-primary" id="upd-banner-go" style="background:linear-gradient(135deg,#22c55e,#06b6d4);color:#06111a;font-weight:900;border:none;padding:7px 14px;">⬇️ Mettre à jour (1 clic)</button>
        <button class="btn" id="upd-banner-dismiss" style="padding:6px 10px;">✕</button>
      </div>
    `;
    const main = document.querySelector('main.container');
    if (main && main.parentNode) main.parentNode.insertBefore(bar, main);
    bar.querySelector('#upd-banner-go').onclick = () => openUpdateModal(info, false);
    bar.querySelector('#upd-banner-dismiss').onclick = () => {
      sessionStorage.setItem(dismissKey, '1');
      bar.remove();
    };
  }

  async function checkUpdateOnLaunch() {
    // 1. Detect if we just finished a self-update and show a celebratory toast
    try {
      const rInfo = await fetch('/api/system/info');
      const si = await rInfo.json();
      const curVer = String(si.version || '').split('-')[0].replace(/^v/, '');
      const prevVer = localStorage.getItem('leonida-last-ver');
      if (curVer) {
        if (prevVer && prevVer !== curVer) {
          setTimeout(() => {
            window.GTA6Tools?.toast?.(`🎉 LeonidaTracker mis à jour vers v${curVer} avec succès !`);
            window.LeonidaHub?.launchConfetti?.();
            window.LeonidaHub?.playChime?.('win');
          }, 900);
        }
        localStorage.setItem('leonida-last-ver', curVer);
      }
    } catch (_) {}

    // 2. Check GitHub Releases in background
    if (cfg.autoCheckUpdates === false) return;
    try {
      const r = await fetch('/api/system/check-update');
      const d = await r.json();
      const ub = document.getElementById('update-top-btn');
      if (ub && d && d.hasUpdate) {
        ub.style.display = 'inline-flex';
        ub.textContent = `⬇️ MAJ v${d.latest}`;
        ub.style.background = 'linear-gradient(135deg, rgba(34,197,94,0.24), rgba(6,182,212,0.22))';
        ub.style.borderColor = '#22c55e';
        ub.style.color = '#86efac';
        ub.style.fontWeight = '800';
        ub.title = `Installer automatiquement LeonidaTracker v${d.latest} en 1 clic`;
        ub.onclick = () => openUpdateModal(d, false);
        showUpdateBanner(d);
      }
    } catch (_) {}
  }

  load();
  return { get, set, reset, open, close, probeLLMs, openUpdateModal, checkUpdateOnLaunch, THEMES };
})();
