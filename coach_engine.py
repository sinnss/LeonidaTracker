# -*- coding: utf-8 -*-
"""Hybrid GTA VI Coach Engine: instant built-in French expert + optional local Ollama / LM Studio RAG."""
import json
import re
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

import guides


def _norm(text: str) -> str:
    s = unicodedata.normalize('NFKD', str(text or '')).encode('ascii', 'ignore').decode('ascii')
    return re.sub(r'\s+', ' ', s.lower()).strip()


def _is_local_url(url: str) -> bool:
    try:
        u = urllib.parse.urlparse(url)
        return u.scheme in ('http', 'https') and (u.hostname in ('127.0.0.1', 'localhost', '::1'))
    except Exception:
        return False


def _http_json(url: str, method: str = 'GET', payload=None, timeout: float = 1.5):
    if not _is_local_url(url):
        raise ValueError('Seules les adresses locales (localhost / 127.0.0.1) sont autorisées.')
    data = None
    headers = {'Accept': 'application/json'}
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode('utf-8', errors='replace'))


def detect_local_llms(ollama_url: str = 'http://127.0.0.1:11434', lmstudio_url: str = 'http://127.0.0.1:1234'):
    """Detect locally running Ollama and LM Studio instances and their available models."""
    ollama_url = (ollama_url or 'http://127.0.0.1:11434').rstrip('/')
    lmstudio_url = (lmstudio_url or 'http://127.0.0.1:1234').rstrip('/')
    out = {
        'ollama': {'available': False, 'url': ollama_url, 'models': []},
        'lmstudio': {'available': False, 'url': lmstudio_url, 'models': []},
    }
    try:
        d = _http_json(f'{ollama_url}/api/tags', timeout=1.2)
        models = [m.get('name') for m in (d.get('models') or []) if m.get('name')]
        out['ollama']['available'] = True
        out['ollama']['models'] = models
    except Exception:
        pass

    try:
        d = _http_json(f'{lmstudio_url}/v1/models', timeout=1.2)
        models = [m.get('id') for m in (d.get('data') or []) if m.get('id')]
        out['lmstudio']['available'] = True
        out['lmstudio']['models'] = models
    except Exception:
        pass

    return out


def _extract_challenges(report: dict):
    """Flatten report['challenges']['categories'][*]['challenges'] into a uniform list."""
    out = []
    if report and report.get('challenges'):
        for cat in (report['challenges'].get('categories') or []):
            cat_fr = cat.get('labelFr') or cat.get('label') or ''
            for c in (cat.get('challenges') or []):
                val = c.get('progress') if c.get('progress') is not None else (1 if c.get('done') else 0)
                tgt = c.get('target') or 1
                pct = 100.0 if c.get('done') else (min(99.0, (float(val) / float(tgt)) * 100.0) if isinstance(val, (int, float)) and tgt else 0.0)
                out.append({
                    'catFr': cat_fr,
                    'n': c.get('n'),
                    'title': c.get('title') or '',
                    'titleFr': c.get('titleFr') or c.get('title') or '',
                    'objectiveFr': c.get('objectiveFr') or '',
                    'tipFr': c.get('tipFr') or '',
                    'done': bool(c.get('done')),
                    'value': val,
                    'target': tgt,
                    'percent': round(pct, 1),
                })
    else:
        for k, g in guides.CHALLENGE_GUIDES.items():
            out.append({
                'catFr': '',
                'n': '',
                'title': k,
                'titleFr': g.get('fr') or g.get('title') or k,
                'objectiveFr': g.get('obj') or g.get('objective') or '',
                'tipFr': g.get('tip') or '',
                'done': False,
                'value': 0,
                'target': 1,
                'percent': 0.0,
            })
    return out


def _extract_trophies(report: dict):
    out = []
    if report and report.get('trophies'):
        for t in (report['trophies'].get('trophies') or []):
            done = t.get('state') == 'done'
            pct = 100.0 if done else float(t.get('percent') or (50.0 if t.get('state') == 'progress' else 0.0))
            out.append({
                'id': t.get('id'),
                'titleFr': t.get('name') or t.get('id'),
                'grade': t.get('grade') or 'bronze',
                'howFr': t.get('reqFr') or t.get('req') or '',
                'tipFr': t.get('tipFr') or '',
                'done': done,
                'state': t.get('state') or 'todo',
                'percent': round(pct, 1),
            })
    else:
        for k, g in guides.TROPHY_GUIDES.items():
            out.append({
                'id': k,
                'titleFr': g.get('fr') or k,
                'grade': g.get('grade') or 'bronze',
                'howFr': g.get('req') or g.get('how') or '',
                'tipFr': g.get('tip') or '',
                'done': False,
                'state': 'todo',
                'percent': 0.0,
            })
    return out


def _find_matching_challenges(q_norm: str, report: dict):
    all_ch = _extract_challenges(report)
    tokens = [t for t in re.split(r'[^a-z0-9]+', q_norm) if len(t) >= 3 and t not in {
        'comment', 'faire', 'defi', 'defis', 'challenge', 'pour', 'avec', 'dans', 'plus', 'vite',
        'gta', 'leonida', 'aide', 'astuce', 'guide', 'combien', 'reste', 'manque', 'trouver', 'quel', 'proche',
        'dois', 'maintenant', 'monter', '100', 'que', 'quoi', 'objectif', 'priorite', 'session', 'rapide',
    }]
    scored = []
    for c in all_ch:
        hay = _norm(f"{c['catFr']} {c['titleFr']} {c['title']} {c['objectiveFr']} {c['tipFr']}")
        title_n = _norm(f"{c['titleFr']} {c['title']}")
        score = 0
        if c['titleFr'] and _norm(c['titleFr']) in q_norm:
            score += 20
        for tok in tokens:
            if tok in title_n:
                score += 6
            elif tok in hay:
                score += 2
        if score >= 6:
            scored.append((score, c))
    scored.sort(key=lambda x: (-x[0], x[1]['done']))
    return [c for _, c in scored[:4]]


def _find_matching_trophies(q_norm: str, report: dict):
    all_tr = _extract_trophies(report)
    tokens = [t for t in re.split(r'[^a-z0-9]+', q_norm) if len(t) >= 3 and t not in {
        'comment', 'avoir', 'debloquer', 'trophee', 'trophees', 'platine', 'pour', 'avec', 'dans', 'gta', 'quel', 'rapide', 'facile',
    }]
    scored = []
    for t in all_tr:
        hay = _norm(f"{t['titleFr']} {t['howFr']} {t['tipFr']}")
        title_n = _norm(t['titleFr'])
        score = 0
        if title_n and title_n in q_norm:
            score += 20
        for tok in tokens:
            if tok in title_n:
                score += 6
            elif tok in hay:
                score += 2
        if score >= 6:
            scored.append((score, t))
    scored.sort(key=lambda x: (-x[0], x[1]['done']))
    return [t for _, t in scored[:4]]


CATEGORY_KEYWORDS = [
    ('flamingos_or_playlists_1', ['flamant', 'flamingo', 'cocaine', 'playlist'], 'flamingos'),
    ('cardsets', ['carte', 'cards', 'collectionner', 'set'], 'cards'),
    ('stunts', ['cascade', 'stunt', 'saut', 'jump', 'pont', 'bridge', 'base jump', 'parachute'], 'jumps'),
    ('waink', ['waink', 'scan', 'scanner'], 'waink'),
    ('underwater', ['sous-marin', 'sous marin', 'plongee', 'underwater', 'mer', 'ocean'], 'underwater'),
    ('kenton', ['kenton', 'tresor'], 'kenton'),
    ('magazines', ['magazine', 'livre', 'comic', 'book'], 'magazines'),
    ('meditation', ['meditation', 'mediter', 'yoga'], 'meditation'),
    ('gangs', ['gang', 'territoire', 'operation'], 'gangs'),
    ('bankjobs', ['banque', 'bank', 'braquage'], 'banks'),
    ('vaults', ['coffre', 'vault'], None),
    ('stickups', ['commerce', 'superette', 'stickup', 'braquer', 'epicerie'], 'convenience'),
    ('races', ['course', 'race'], None),
    ('shootingranges', ['tir', 'stand', 'shooting'], None),
    ('drones', ['drone'], None),
    ('pool', ['billard', 'pool'], None),
    ('minigolf', ['golf', 'mini-golf', 'minigolf'], None),
    ('hoops', ['basket', 'panier', 'hoops'], None),
    ('videogames', ['arcade', 'jeu video', 'borne'], None),
    ('bret', ['bret', 'target', 'cible'], None),
    ('animals', ['animal', 'animaux', 'chasse', 'faune'], None),
    ('vehicles', ['vehicule', 'voiture', 'garage', 'moto', 'bateau', 'avion'], None),
    ('weapons', ['arme', 'fusil', 'pistolet', 'arsenal'], None),
    ('optionaltasks', ['annexe', 'secondaire', 'tache', 'inconnu'], None),
    ('story', ['histoire', 'chapitre', 'principale'], None),
]


def _money_breakdown(meta: dict):
    total = int(meta.get('totalMoney') or 0)
    parts = []
    for b in (meta.get('balances') or []):
        name = b.get('name') or b.get('who') or ''
        val = b.get('total') if b.get('total') is not None else b.get('cash')
        if name and val is not None:
            parts.append(f"{name} ${int(val):,}")
    return total, ' • '.join(parts)


def _build_rag_context(question: str, report: dict) -> str:
    """Build a dense, accurate French RAG context from the user's actual save & guides."""
    if not report:
        return (
            "Aucune sauvegarde PS5 n'est chargée pour l'instant. "
            "L'utilisateur peut synchroniser sa PS5 dans l'onglet 'Synchro PS5' (100% lecture seule), "
            "importer un fichier memory.dat, ou explorer la Carte de Leonida."
        )

    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    todo_lines = sorted([l for l in ck_lines if not l.get('done')], key=lambda l: -(l.get('percent') or 0))
    ch_all = _extract_challenges(report)
    ch_done = (report.get('challenges') or {}).get('done', sum(1 for c in ch_all if c['done']))
    ch_of = (report.get('challenges') or {}).get('of', len(ch_all) or 80)
    ch_closest = sorted([c for c in ch_all if not c['done']], key=lambda c: -c['percent'])[:6]
    tr_all = _extract_trophies(report)
    tr_done = sum(1 for t in tr_all if t['done'])
    tr_closest = sorted([t for t in tr_all if not t['done']], key=lambda t: -t['percent'])[:6]
    total_money, mon_detail = _money_breakdown(meta)
    pos = report.get('playerPosition')

    parts = [
        f"SAUVEGARDE ACTIVE : {meta.get('subtitle') or meta.get('slot')} | Chapitre {meta.get('chapter','?')}",
        f"PROGRESSION 100% : {float(meta.get('overallStored') or 0):.2f}% ({meta.get('completeLines',0)}/{meta.get('totalLines',35)} catégories validées)",
        f"DÉFIS : {ch_done}/{ch_of} (70 requis pour le 100%)",
        f"TROPHÉES DÉTECTÉS DANS LA SAVE : {tr_done}/{len(tr_all)} (sur 55 trophées PS5)",
        f"ARGENT : Total ${total_money:,}" + (f" ({mon_detail})" if mon_detail else ""),
    ]
    if pos:
        parts.append(f"POSITION JOUEUR : X={pos.get('x',0):.0f}, Y={pos.get('y',0):.0f}")

    if todo_lines:
        parts.append("CATÉGORIES 100% LES PLUS PROCHES D'ÊTRE TERMINÉES :")
        for l in todo_lines[:8]:
            parts.append(f" - {l.get('labelFr')}: {l.get('value')}/{l.get('of')} ({float(l.get('percent') or 0):.0f}%)")

    if ch_closest:
        parts.append("DÉFIS PRESQUE TERMINÉS :")
        for c in ch_closest:
            parts.append(f" - [{c['catFr']}] {c['titleFr']} ({c['value']}/{c['target']}, {c['percent']:.0f}%) : {c['tipFr']}")

    if tr_closest:
        parts.append("TROPHÉES PRESQUE DÉBLOQUÉS :")
        for t in tr_closest:
            parts.append(f" - {t['titleFr']} [{t['grade']}] ({t['percent']:.0f}%) : {t['howFr']}")

    q_norm = _norm(question)
    m_ch = _find_matching_challenges(q_norm, report)
    if m_ch:
        parts.append("GUIDES DE DÉFIS CORRESPONDANTS :")
        for c in m_ch:
            parts.append(f" * {c['titleFr']} ({'FAIT' if c['done'] else str(c['value'])+'/'+str(c['target'])}) : {c['objectiveFr']} | Astuce : {c['tipFr']}")

    m_tr = _find_matching_trophies(q_norm, report)
    if m_tr:
        parts.append("GUIDES DE TROPHÉES CORRESPONDANTS :")
        for t in m_tr:
            parts.append(f" * {t['titleFr']} [{t['grade']}] ({'FAIT' if t['done'] else str(t['percent'])+'%'}) : {t['howFr']} | Astuce : {t['tipFr']}")

    return '\n'.join(parts)


def _builtin_answer(question: str, report: dict):
    """Deterministic, zero-hallucination French GTA VI expert engine grounded in live save data."""
    q_norm = _norm(question)
    actions = []

    # 1. PS5 / Sync / Firewall / GarlicSaves help
    if any(w in q_norm for w in ('ps5', 'synchro', 'pare-feu', 'parefeu', 'firewall', 'garlic', 'dechiffr', 'appair', 'power')):
        actions.append({'label': '📡 Ouvrir Synchro PS5', 'type': 'tab', 'tab': 'ps5'})
        actions.append({'label': '🛡️ Régler le pare-feu', 'type': 'firewall'})
        return (
            "📡 **Aide Synchro PS5 (100 % lecture seule) :**\n"
            "1. Vérifie que ton PC et ta PS5 sont sur le même réseau et que ton réseau Windows est en **Privé** (bouton **🛡️ Configurer le pare-feu** ci-dessous).\n"
            "2. Connecte ton compte **GarlicSaves** dans l'onglet Synchro PS5.\n"
            "3. Allume ta PS5 sur le menu principal, clique sur **🔍 Détecter PS5** puis **🔗 Appairer** (sur la PS5 : *Paramètres > Système > Logiciel système > Transfert de données > Save Garage Pairing*).\n"
            "4. Clique sur **⬇️ Récupérer ma dernière save PS5** et appuie **1 seconde** sur le bouton Power physique de la console quand demandé.\n"
            "💡 Si GarlicSaves est saturé (HTTP 503), coche les 2 cases du **Pool communautaire** puis clique sur **🔄 Réessayer le déchiffrement (sans PS5)**.",
            actions,
        )

    # 1c. Cheat codes lookup (all 62 official PS5 cheats synced with save!)
    if any(w in q_norm for w in ('triche', 'cheat', 'code', 'super jump', 'rhino', 'lazer', 'bubblegum', 'nitro', 'munitions infinies')):
        ch_data = (report or {}).get('cheats') or {}
        ch_items = ch_data.get('items') or []
        arrows = {'UP': '⬆️', 'DOWN': '⬇️', 'LEFT': '⬅️', 'RIGHT': '➡️'}
        tokens = [t for t in re.split(r'[^a-z0-9]+', q_norm) if len(t) >= 3 and t not in {'code', 'codes', 'triche', 'cheat', 'cheats', 'comment', 'debloquer', 'activer', 'pour', 'gta', 'ps5'}]
        hits = []
        for it in ch_items:
            hay = _norm(f"{it.get('name','')} {it.get('effect','')} {it.get('condition','')}")
            sc = sum(5 if t in _norm(it.get('name','')) else (2 if t in hay else 0) for t in tokens)
            if sc >= 4:
                hits.append((sc, it))
        hits.sort(key=lambda x: -x[0])
        actions.append({'label': '🎮 Tous les 62 Codes de Triche', 'type': 'tab', 'tab': 'cheats'})
        if hits:
            lines_out = ["🎮 **Codes de triche correspondants (PS5 : `⬆️ Téléphone` → maintenir `L1 + R1` → croix) :**"]
            for _, it in hits[:4]:
                combo = ' '.join(arrows.get(b, b) for b in (it.get('buttons') or []))
                st = '✅ Débloqué' if it.get('unlocked') else '🔒 Verrouillé'
                lines_out.append(f"• **{it['name']}** ({st}) — `{combo}`\n  Effet : {it.get('effect','')}\n  Déblocage : {it.get('condition','')}")
            lines_out.append("\n⚠️ *Rappel : activer un cheat désactive la sauvegarde et les trophées pour la session — fais toujours une save manuelle avant !*")
            return '\n'.join(lines_out), actions
        if ch_items:
            return (
                f"🎮 **Codes de triche GTA VI :** tu as déjà **`{ch_data.get('unlocked',0)} / {ch_data.get('total',62)}`** codes débloqués dans ta sauvegarde PS5 !\n\n"
                "**Comment activer un code sur PS5 (après avoir fini l’histoire) :**\n"
                "1. Appuie sur **⬆️ (Haut)** pour sortir le téléphone.\n"
                "2. Maintiens **L1 + R1**.\n"
                "3. Saisis la séquence sur la **croix directionnelle**.\n\n"
                "⚠️ *Attention : les codes désactivent la sauvegarde et les trophées pour la session !*\n"
                "💡 Ouvre l’onglet **🎮 Cheats & Secrets** pour voir les 62 codes, leurs flèches PS5 et comment débloquer chacun.",
                actions,
            )

    # 1b. Missables / Cheats / Pro Tips / Quick Trophies
    if any(w in q_norm for w in ('manquable', 'missable', 'cheat', 'triche', 'astuce', 'conseil', 'tyrone', 'rydeme', 'focus', 'accessibilite', 'balcon', 'positive mental')):
        actions.append({'label': '🏆 QG Platine & Bible Pro', 'type': 'tab', 'tab': 'trophies'})
        actions.append({'label': '🃏 Cartes (15/18)', 'type': 'map_cat', 'cat': 'cards'})
        return (
            "📖 **Règles d’or & Astuces Pro Platine GTA VI :**\n"
            "• **⚠️ Seul piège manquable (Chapitre 1) :** fais la méditation de Lucia sur le balcon de Jason (*Positive Mental Attitude*). Garde une save manuelle à chaque chapitre (pas de Mission Replay).\n"
            "• **🚫 Cheats interdits** sur ta save Platine (désactivent les trophées). Par contre *Combat simplifié* et *Dégâts véhicules réduits* sont **100 % autorisés** !\n"
            "• **🃏 Cartes (15/18 requis) :** zappe *Jack of Hearts*, *Nine1Nine* et *Legends of Ratface* (~8 h gagnées !). Utilise **L3 + R3 (Mode Focus)** en intérieur et **Rydeme / Paradise Taxi** pour te téléporter.\n"
            "• **🦩 Flamants (100/125) :** regarde le **bec blanc à pointe noire** avant de tirer, et vends tes briques uniquement à **Tyrone** ($1 600 / brique).\n"
            "• **⚡ 4 Trophées 5 min :** Jet à VCIA, Tank à Mile Zero Air Station, Banshee bleue en concession, Apple Martini au rooftop de l’Ocean View.",
            actions,
        )

    # 2. No save loaded yet
    if not report:
        m_ch = _find_matching_challenges(q_norm, None)
        if m_ch:
            lines_out = ["🎯 **Guides de défis trouvés :**"]
            for c in m_ch[:3]:
                lines_out.append(f"• **{c['titleFr']}** — {c['objectiveFr']}\n  💡 {c['tipFr']}")
            return '\n'.join(lines_out), [{'label': '🗺️ Explorer la Carte', 'type': 'explore_map'}]
        m_tr = _find_matching_trophies(q_norm, None)
        if m_tr:
            lines_out = ["🏆 **Guides de trophées trouvés :**"]
            for t in m_tr[:3]:
                lines_out.append(f"• **{t['titleFr']}** ({t['grade']}) — {t['howFr']}\n  💡 {t['tipFr']}")
            return '\n'.join(lines_out), [{'label': '🗺️ Explorer la Carte', 'type': 'explore_map'}]

        return (
            "👋 Aucune sauvegarde PS5 n'est encore chargée sur ce PC.\n\n"
            "Tu peux :\n"
            "• **📡 Synchroniser ta PS5** pour charger ton vrai avancement 100 % & Platine,\n"
            "• **📥 Glisser-déposer** un fichier `memory.dat` déjà déchiffré directement dans la fenêtre,\n"
            "• Ou **🗺️ Explorer la Carte de Leonida** dès maintenant (avec les 4 000+ points interactifs).",
            [
                {'label': '🗺️ Ouvrir la Carte', 'type': 'explore_map'},
                {'label': '⚙️ Ouvrir les Options', 'type': 'open_settings'},
            ],
        )

    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    ch_all = _extract_challenges(report)
    tr_all = _extract_trophies(report)
    total_money, mon_detail = _money_breakdown(meta)

    # 2b. Fog / Map exploration / Radio / The Vault / Garde-robe / News
    world = report.get('world') or {}
    if any(w in q_norm for w in ('brouillard', 'fog', 'quartier', 'quartiers', 'non visite', 'explorer la carte')):
        fg = world.get('fog') or {}
        unvis = [r['name'] for r in (fg.get('namedRegions') or []) if not r.get('visited')]
        actions.append({'label': '🌫️ Voir Exploration & Brouillard', 'type': 'tab', 'tab': 'world'})
        return (
            f"🌫️ **Exploration de Leonida :** `{fg.get('percent', 0)} %` de la carte dévoilée (`{fg.get('revealed', 0)}/{fg.get('total', 889)}` cellules).\n"
            f"• **Quartiers visités au sol :** `{fg.get('namedVisited', 0)}/{fg.get('namedTotal', 52)}` (**{len(unvis)}** où tu n'as pas encore mis les pieds).\n"
            + (f"• **Exemples à visiter :** {', '.join(unvis[:8])}\n" if unvis else "")
            + "💡 Survole les zones grises en hélico (Sparrow) et pose les pieds au sol dans les quartiers non visités pour déclencher les rencontres locales !",
            actions,
        )

    if any(w in q_norm for w in ('radio', 'vault radio', 'station', 'pocketblast', 'garde robe', 'vetement', 'tatouage', 'leonida news', 'contacts telephone')):
        rd = world.get('radio') or {}
        rr = world.get('rangeRewards') or {}
        lf = world.get('lifestyle') or {}
        actions.append({'label': '🎬 Ouvrir Histoire & Monde', 'type': 'tab', 'tab': 'world'})
        return (
            f"🎬 **Monde & Lifestyle Leonida :**\n"
            f"• **Radios :** `{rd.get('total', 25)}` stations • Station secrète *The Vault Radio* : **{'✅ Débloquée' if rd.get('vaultUnlocked') else '🔒 Verrouillée'}**\n"
            f"• **Stand de tir :** `{rr.get('gold', 0)}/{rr.get('courses', 42)}` médailles d’or • `{rr.get('given', 0)}/{rr.get('total', 12)}` récompenses exclusives obtenues\n"
            f"• **Téléphone & News :** `{lf.get('contactsOnPhones', 0)}/{lf.get('contactsTotal', 96)}` contacts • `{lf.get('newsTotal', 0)}` articles Leonida News (`{lf.get('newsUnread', 0)}` non lus)",
            actions,
        )

    # 3. Direct challenge lookup
    m_ch = _find_matching_challenges(q_norm, report)
    if m_ch and not any(w in q_norm for w in ('que faire', 'quoi faire', 'dois-je faire', 'dois je faire', 'maintenant', 'proche de moi', 'plan', 'plus proche', 'monter')):
        out = ["🎯 **Défis correspondants dans ta sauvegarde :**"]
        for c in m_ch[:3]:
            st = '✅ Terminé' if c['done'] else f"⏳ {c['value']}/{c['target']} ({c['percent']:.0f} %)"
            out.append(f"• **{c['titleFr']}** ({c['catFr']}) — {st}\n  Objectif : {c['objectiveFr']}\n  💡 Astuce : {c['tipFr']}")
        actions.append({'label': '🎯 Onglet Défis & Guides', 'type': 'tab', 'tab': 'challenges'})
        if any(w in _norm(' '.join(c['objectiveFr'] + ' ' + c['tipFr'] for c in m_ch)) for w in ('min', 'sec', 'chrono', 'temps')):
            actions.append({'label': '⏱️ Ouvrir le Chrono', 'type': 'timer'})
        return '\n'.join(out), actions

    # 4. Direct trophy lookup
    m_tr = _find_matching_trophies(q_norm, report)
    if m_tr and not any(w in q_norm for w in ('rapide', 'facile', 'que faire', 'quoi faire')):
        out = ["🏆 **Trophées correspondants :**"]
        for t in m_tr[:3]:
            st = '✅ Validé' if t['done'] else f"⏳ {t['percent']:.0f} %"
            out.append(f"• **{t['titleFr']}** [{t['grade']}] — {st}\n  Condition : {t['howFr']}\n  💡 {t['tipFr']}")
        actions.append({'label': '🏆 QG Platine', 'type': 'tab', 'tab': 'trophies'})
        return '\n'.join(out), actions

    # 5. Nearest collectible / map / GPS query
    if any(w in q_norm for w in ('proche de moi', 'plus proche', 'a cote', 'autour de moi', 'position', 'gps', 'itineraire', 'tournee')) and 'defi' not in q_norm:
        pos = report.get('playerPosition')
        pos_txt = f" (position actuelle X={pos['x']:.0f}, Y={pos['y']:.0f})" if pos else ""
        actions.append({'label': '🎯 Point le plus proche sur la Carte', 'type': 'map_nearest'})
        actions.append({'label': '🧭 Itinéraire optimisé', 'type': 'map_tour'})
        return (
            f"🗺️ **Navigation rapide depuis ta position{pos_txt} :**\n"
            "• Clique sur **🎯 Point le plus proche sur la Carte** : la carte zoome automatiquement sur l'objectif non fait le plus proche de ton perso et trace une ligne directe !\n"
            "• Ou clique sur **🧭 Itinéraire optimisé** pour calculer automatiquement la tournée la plus courte entre les prochains collectibles non ramassés.",
            actions,
        )

    # 6. Quick / Easy Platinum Trophies
    if any(w in q_norm for w in ('platine', 'trophee', 'trophees')):
        todo_tr = [t for t in tr_all if not t['done']]
        done_cnt = len(tr_all) - len(todo_tr)
        closest = sorted(todo_tr, key=lambda t: (-t['percent'], t['grade'] == 'gold'))[:5]
        out = [f"🏆 **Ton avancement Platine :** `{done_cnt}/{len(tr_all)}` trophées détectés dans la save (`{len(todo_tr)}` restants)."]
        if closest:
            out.append("\n**Les plus rapides / proches à débloquer maintenant :**")
            for t in closest:
                out.append(f"• **{t['titleFr']}** [{t['grade']}] ({t['percent']:.0f} %) — {t['howFr']}")
        actions.append({'label': '🏆 Ouvrir le QG Platine', 'type': 'tab', 'tab': 'trophies'})
        return '\n'.join(out), actions

    # 7. Specific category check (flamants, cartes, sauts, gangs, braquages, etc.)
    for ck_key, kws, map_cat in CATEGORY_KEYWORDS:
        if any(k in q_norm for k in kws):
            line = next((l for l in ck_lines if l.get('key') == ck_key), None)
            if line:
                rem = max(0, (line.get('of') or 0) - (line.get('value') or 0)) if line.get('of') is not None else None
                left_txt = '✅ Déjà terminé à 100 % !' if line.get('done') else (
                    f"⏳ `{line.get('value')}/{line.get('of')}` ({float(line.get('percent') or 0):.0f} % — il en reste **{rem}**)"
                    if rem is not None else f"⏳ `{float(line.get('percent') or 0):.0f} %`"
                )
                msg = f"📌 **{line.get('labelFr')} :** {left_txt}"
                if ck_key == 'cardsets':
                    msg += "\n💡 **Astuce Pro :** seuls **15 sets sur 18** sont requis ! Zappe *Jack of Hearts*, *Nine1Nine* et *Ratface*, utilise `L3+R3` (Mode Focus) en intérieur et **Rydeme / Paradise Taxi**."
                elif ck_key == 'flamingos_or_playlists_1':
                    msg += "\n💡 **Astuce Pro :** les vrais flamants de cocaïne ont un **bec blanc avec pointe noire**. Revends tes briques uniquement à **Tyrone** ($1 600 / brique) !"
                elif ck_key == 'animals':
                    msg += "\n💡 **Astuce Pro :** pas besoin de chasser/dépecer — il suffit d’**étudier aux jumelles** (100 / 255 requis) !"
                elif ck_key == 'vehicles':
                    msg += "\n💡 **Astuce Pro :** scanne chaque nouveau véhicule/bateau/avion avec ton **app WAiNK** (200 / 557 requis) !"
                if ck_key in ('bankjobs', 'vaults', 'stickups'):
                    msg += f"\n💰 Argent actuel : **${total_money:,}**" + (f" ({mon_detail})" if mon_detail else "") + "."
                    actions.append({'label': '💰 Braquages & Gangs', 'type': 'tab', 'tab': 'crime'})
                elif ck_key in ('animals', 'vehicles', 'weapons'):
                    actions.append({'label': '🐾 Collectibles & Compendiums', 'type': 'tab', 'tab': 'collectibles'})
                elif ck_key == 'optionaltasks':
                    actions.append({'label': '🧩 Missions annexes', 'type': 'tab', 'tab': 'missions'})
                if map_cat:
                    actions.append({'label': '📍 Voir sur la Carte', 'type': 'map_cat', 'cat': map_cat})
                else:
                    actions.append({'label': '🗺️ Ouvrir la Carte', 'type': 'tab', 'tab': 'map'})
                return msg, actions

    # 8. Money / Cash
    if any(w in q_norm for w in ('argent', 'dollar', 'cash', 'fric', 'riche', 'thune')):
        actions.append({'label': '💰 Braquages & Gangs', 'type': 'tab', 'tab': 'crime'})
        return (
            f"💰 **Tes finances actuelles :**\n"
            f"• Total combiné : **${total_money:,}**\n"
            + (f"• Détail : {mon_detail}\n" if mon_detail else "")
            + "💡 Pour faire monter le cash tout en avançant le 100 %, priorise les **Braquages de banques**, les **Coffres-forts** et le **Recel (bijoux / véhicules / billets marqués)**.",
            actions,
        )

    # 9. Challenges overview / closest challenge
    if any(w in q_norm for w in ('defi', 'defis', 'challenge')):
        ch_todo = [c for c in ch_all if not c['done']]
        ch_done = (report.get('challenges') or {}).get('done', len(ch_all) - len(ch_todo))
        need_for_100 = max(0, 70 - ch_done)
        closest = sorted(ch_todo, key=lambda c: -c['percent'])[:5]
        out = [f"🎯 **Défis :** `{ch_done}/80` terminés (`{need_for_100}` encore requis pour les **70/80** du 100 % !)."]
        if closest:
            out.append("\n**Tes défis les plus proches d'être validés :**")
            for c in closest:
                out.append(f"• **{c['titleFr']}** ({c['catFr']} • {c['value']}/{c['target']}, {c['percent']:.0f} %) — {c['tipFr']}")
        actions.append({'label': '🎯 Voir tous les Défis', 'type': 'tab', 'tab': 'challenges'})
        actions.append({'label': '⏱️ Chrono Défis', 'type': 'timer'})
        return '\n'.join(out), actions

    # 10. Default / "Que faire maintenant ?" Smart 100% Action Plan!
    todo_lines = [l for l in ck_lines if not l.get('done')]
    almost_done = sorted(todo_lines, key=lambda l: -(l.get('percent') or 0))[:4]
    ch_todo = [c for c in ch_all if not c['done']]
    ch_closest = sorted(ch_todo, key=lambda c: -c['percent'])[:3]

    out = [
        f"🚀 **Plan d'action rapide — Tu es à {float(meta.get('overallStored') or 0):.2f} % ({meta.get('completeLines',0)}/{meta.get('totalLines',35)} catégories 100 %)**\n",
        "**1. Objectifs 100 % presque finis (meilleur rendement) :**",
    ]
    for l in almost_done:
        if l.get('of') is not None:
            rem = max(0, l['of'] - (l.get('value') or 0))
            out.append(f"• **{l.get('labelFr')}** — `{l.get('value')}/{l.get('of')}` (plus que **{rem}** !)")
        else:
            out.append(f"• **{l.get('labelFr')}** — `{float(l.get('percent') or 0):.0f} %`")

    if ch_closest:
        out.append("\n**2. Défis presque terminés :**")
        for c in ch_closest:
            out.append(f"• **{c['titleFr']}** (`{c['value']}/{c['target']}`) — {c['objectiveFr']}")

    out.append("\n💡 *Pose-moi aussi une question précise (ex. « comment faire le défi X », « combien de flamants », « trophées rapides », « collectible le plus proche de moi »).*")
    actions = [
        {'label': '🗺️ Point le plus proche', 'type': 'map_nearest'},
        {'label': '📈 Évolution & Plan', 'type': 'tab', 'tab': 'planner'},
        {'label': '🏆 QG Platine', 'type': 'tab', 'tab': 'trophies'},
    ]
    return '\n'.join(out), actions


def _ask_ollama(endpoint: str, model: str, system_prompt: str, messages: list, temperature: float, max_tokens: int) -> str:
    url = f"{endpoint.rstrip('/')}/api/chat"
    payload = {
        'model': model,
        'stream': False,
        'messages': [{'role': 'system', 'content': system_prompt}] + messages,
        'options': {
            'temperature': temperature,
            'num_predict': max_tokens,
        },
    }
    res = _http_json(url, method='POST', payload=payload, timeout=90.0)
    return ((res.get('message') or {}).get('content') or '').strip()


def _ask_lmstudio(endpoint: str, model: str, system_prompt: str, messages: list, temperature: float, max_tokens: int) -> str:
    url = f"{endpoint.rstrip('/')}/v1/chat/completions"
    payload = {
        'model': model,
        'temperature': temperature,
        'max_tokens': max_tokens,
        'messages': [{'role': 'system', 'content': system_prompt}] + messages,
    }
    res = _http_json(url, method='POST', payload=payload, timeout=90.0)
    choices = res.get('choices') or []
    if not choices:
        return ''
    return ((choices[0].get('message') or {}).get('content') or '').strip()


def answer_coach(question: str, report: dict, opts: dict = None):
    """Hybrid Coach: uses local Ollama/LM Studio with live save RAG when enabled & available, else instant built-in expert."""
    opts = opts or {}
    lang = (opts.get('lang') or 'fr').lower()[:2]
    lang_names = {
        'fr': 'français', 'en': 'English', 'es': 'español',
        'de': 'Deutsch', 'it': 'italiano', 'pt': 'português', 'tr': 'Türkçe',
    }
    lang_label = lang_names.get(lang, 'français')
    mode = (opts.get('mode') or 'auto').lower()
    style = (opts.get('style') or 'concise').lower()
    temperature = float(opts.get('temperature') if opts.get('temperature') is not None else 0.35)
    max_tokens = int(opts.get('maxTokens') or 550)
    ollama_url = opts.get('ollamaUrl') or 'http://127.0.0.1:11434'
    lmstudio_url = opts.get('lmstudioUrl') or 'http://127.0.0.1:1234'
    wanted_model = (opts.get('model') or '').strip()
    extra_prompt = (opts.get('systemPromptExtra') or '').strip()
    history = opts.get('history') or []

    builtin_text, actions = _builtin_answer(question, report)

    if mode != 'builtin':
        detected = detect_local_llms(ollama_url, lmstudio_url)
        use_engine = None
        use_model = wanted_model

        if mode in ('auto', 'ollama') and detected['ollama']['available'] and detected['ollama']['models']:
            use_engine = 'ollama'
            if not use_model or use_model not in detected['ollama']['models']:
                use_model = detected['ollama']['models'][0]
        elif mode in ('auto', 'lmstudio') and detected['lmstudio']['available'] and detected['lmstudio']['models']:
            use_engine = 'lmstudio'
            if not use_model or use_model not in detected['lmstudio']['models']:
                use_model = detected['lmstudio']['models'][0]

        if use_engine:
            style_hint = {
                'concise': f'Réponds en {lang_label} de façon directe, structurée et concise (puces courtes).',
                'detailed': f'Réponds en {lang_label} de façon détaillée, pédagogue et étape par étape.',
                'speedrun': f'Réponds en {lang_label} façon coach speedrun 100% : rentabilité maximale et optimisation du temps.',
            }.get(style, f'Réponds en {lang_label} de façon claire et utile.')

            rag = _build_rag_context(question, report)
            system_prompt = (
                f"You are LeonidaCoach, a local GTA VI (PS5) assistant inside LeonidaTracker. Always answer strictly in {lang_label}.\n"
                f"{style_hint}\n"
                "Base your answer strictly on the real save data below (never invent numbers).\n"
                "Key verified GTA VI Platinum facts: only 15/18 card sets are needed (skip Jack of Hearts, Nine1Nine, Legends of Ratface); "
                "L3+R3 Focus Mode highlights indoor collectibles; Rydeme/Paradise Taxi gives fast travel; "
                "real cocaine flamingos have a white beak with a black tip and should be sold to Tyrone ($1,600/brick); "
                "Chapter 1 balcony meditation with Lucia ('Positive Mental Attitude') is the main missable; "
                "cheats disable trophies, but Simplified Combat & Reduced Vehicle Damage do NOT disable trophies; "
                "animals only need binocular study (no skinning), vehicles use the WAiNK scanner.\n"
                + (f"User custom instruction: {extra_prompt}\n" if extra_prompt else "")
                + "\n=== REAL SAVE DATA ===\n"
                + rag
            )
            msgs = []
            for h in history[-6:]:
                role = h.get('role')
                content = (h.get('content') or '').strip()
                if role in ('user', 'assistant') and content:
                    msgs.append({'role': role, 'content': content[:1200]})
            msgs.append({'role': 'user', 'content': question})

            try:
                if use_engine == 'ollama':
                    ans = _ask_ollama(ollama_url, use_model, system_prompt, msgs, temperature, max_tokens)
                else:
                    ans = _ask_lmstudio(lmstudio_url, use_model, system_prompt, msgs, temperature, max_tokens)
                if ans:
                    return {
                        'engine': use_engine,
                        'model': use_model,
                        'answer': ans,
                        'actions': actions,
                    }
            except Exception as e:
                return {
                    'engine': 'builtin',
                    'model': 'LeonidaExpert (secours)',
                    'warning': f"LLM local indisponible ({e}) — bascule automatique sur le moteur intégré.",
                    'answer': builtin_text,
                    'actions': actions,
                }

    return {
        'engine': 'builtin',
        'model': 'LeonidaExpert (intégré)',
        'answer': builtin_text,
        'actions': actions,
    }
