# -*- coding: utf-8 -*-
"""Smart Hybrid GTA VI Coach Engine v2:
- Natural French NLU with typo/slang tolerance & conversation memory
- Live search across ALL PS5 save data (35 checklist lines, 80 challenges, 55 trophies,
  62 PS5 cheats, 18 card sets / 480 cards, 101 story missions, side missions, 39 gangs,
  gyms, hoops by county, compendium animals/vehicles/weapons, garage, Lucia/Jason stats,
  52 map districts fog, 25 radios + The Vault, 12 range rewards, contacts/news/wardrobe)
- Live proximity search across all 5,797 official Leonida map pins (exact distance in meters!)
- Full enriched RAG context for optional local Ollama / LM Studio LLMs.
"""
import difflib
import json
import math
import os
import re
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import guides

_MAP_CACHE = None

# Common French gaming / SMS / typo normalization before matching
_SLANG_MAP = {
    'wsh': 'salut', 'yo': 'salut', 'bjr': 'bonjour', 'slt': 'salut', 'cc': 'salut', 'hey': 'salut',
    'koi': 'quoi', 'pk': 'pourquoi', 'pq': 'pourquoi', 'komment': 'comment', 'cmt': 'comment',
    'jpe': 'je peux', 'jpeux': 'je peux', 'chui': 'je suis', 'jsuis': 'je suis',
    'trophe': 'trophee', 'trophees': 'trophee', 'troph': 'trophee', 'plat': 'platine',
    'defis': 'defi', 'challenges': 'challenge',
    'kartes': 'carte', 'karte': 'carte', 'cartes': 'carte', 'cards': 'carte',
    'flamants': 'flamant', 'flamand': 'flamant', 'flamands': 'flamant', 'flamingos': 'flamant',
    'meteorites': 'meteorite', 'meteorit': 'meteorite', 'meteoritte': 'meteorite',
    'doublons': 'doublon', 'piece': 'doublon',
    'tune': 'argent', 'thune': 'argent', 'fric': 'argent', 'biff': 'argent', 'dollars': 'argent', 'cash': 'argent', 'moulaga': 'argent',
    'caisse': 'vehicule', 'caisses': 'vehicule', 'bagnole': 'vehicule', 'bagnoles': 'vehicule', 'voiture': 'vehicule', 'voitures': 'vehicule',
    'flingue': 'arme', 'flingues': 'arme', 'guns': 'arme', 'armes': 'arme',
    'animaux': 'animal', 'betes': 'animal', 'aligator': 'alligator', 'croco': 'alligator',
    'braquages': 'braquage', 'braqage': 'braquage', 'braquer': 'braquage', 'banques': 'banque',
    'gangs': 'gang', 'territoires': 'gang',
    'sauts': 'saut', 'cascades': 'cascade', 'stunts': 'cascade', 'ponts': 'pont',
    'paniers': 'panier', 'baskette': 'basket', 'hoops': 'basket',
    'gyms': 'gym', 'muscu': 'gym', 'musculation': 'gym', 'salles': 'salle',
    'armurerie': 'armurerie', 'armureries': 'armurerie', 'ammu': 'armurerie',
    'cheats': 'cheat', 'codes': 'code', 'triches': 'triche',
    'radios': 'radio', 'stations': 'station',
    'quartiers': 'quartier', 'regions': 'region', 'zones': 'region',
    'missions': 'mission', 'annexes': 'annexe', 'secondaires': 'annexe',
    'vetements': 'vetement', 'fringues': 'vetement', 'tenues': 'vetement', 'habiller': 'vetement',
    'tatouages': 'tatouage', 'tatoo': 'tatouage', 'tattoo': 'tatouage',
    'wiman': 'wyman', 'weyman': 'wyman', 'epaves': 'wyman',
    'helico': 'helicoptere', 'avion': 'jet', 'avions': 'jet',
}

_STOP_WORDS = {
    'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'd', 'l', 'au', 'aux', 'en', 'et', 'ou',
    'je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'me', 'te', 'se', 'mon', 'ma', 'mes',
    'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'ce', 'cet', 'cette', 'ces', 'ca', 'est', 'sont',
    'suis', 'ai', 'as', 'a', 'avons', 'ont', 'faire', 'fais', 'fait', 'avoir', 'peux', 'peut',
    'dois', 'faut', 'pour', 'par', 'sur', 'dans', 'avec', 'sans', 'plus', 'moins', 'tres',
    'trop', 'bien', 'bon', 'pas', 'ne', 'ni', 'que', 'qui', 'quoi', 'quel', 'quelle', 'quels',
    'quelles', 'comment', 'combien', 'pourquoi', 'quand', 'donne', 'dis', 'moi', 'stp', 'svp',
    'sil', 'plait', 'gta', 'gta6', 'vi', 'leonida', 'jeu', 'save', 'sauvegarde', 'reste',
    'manque', 'manquent', 'trouver', 'trouve', 'voir', 'avoir', 'savoir', 'connais', 'ya', 'il',
    'encore', 'deja', 'tout', 'tous', 'toute', 'toutes', 'aussi', 'maintenant', 'vite', 'rapide',
    'facile', 'aide', 'aider', 'explique', 'cest', 'quest', 'quil', 'jen', 'jai',
}


def _norm(text: str) -> str:
    s = unicodedata.normalize('NFKD', str(text or '')).encode('ascii', 'ignore').decode('ascii')
    s = re.sub(r"['’]", ' ', s.lower())
    return re.sub(r'\s+', ' ', s).strip()


def _tokenize(text: str, drop_stop: bool = True):
    raw = re.findall(r'[a-z0-9]+', _norm(text))
    out = []
    for tok in raw:
        mapped = _SLANG_MAP.get(tok, tok)
        for sub in mapped.split():
            if drop_stop and (sub in _STOP_WORDS or len(sub) < 2):
                continue
            out.append(sub)
    return out


def _tok_match(tok: str, hay: str, hay_words: set = None) -> int:
    """Fuzzy token match score: exact word=6, substring=4, typo-close=3, else 0."""
    if not tok or not hay:
        return 0
    if hay_words and tok in hay_words:
        return 6
    if tok in hay:
        return 4
    if len(tok) >= 4 and hay_words:
        for w in hay_words:
            if len(w) >= 4 and abs(len(w) - len(tok)) <= 2 and w[0] == tok[0]:
                if difflib.SequenceMatcher(None, tok, w).ratio() >= 0.80:
                    return 3
    return 0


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
        d = _http_json(f'{ollama_url}/api/tags', timeout=1.0)
        models = [m.get('name') for m in (d.get('models') or []) if m.get('name')]
        out['ollama']['available'] = True
        out['ollama']['models'] = models
    except Exception:
        pass

    try:
        d = _http_json(f'{lmstudio_url}/v1/models', timeout=1.0)
        models = [m.get('id') for m in (d.get('data') or []) if m.get('id')]
        out['lmstudio']['available'] = True
        out['lmstudio']['models'] = models
    except Exception:
        pass

    return out


def _load_map_places():
    """Lazy-load official 5,797 Leonida map pins so the Coach can answer ANY 'où trouver X ?' with exact distance!"""
    global _MAP_CACHE
    if _MAP_CACHE is not None:
        return _MAP_CACHE
    try:
        tracker_dir = Path(__file__).resolve().parent
        env_sg = os.environ.get('LEONIDA_SG_ROOT')
        if env_sg:
            p = Path(env_sg) / 'app' / 'ui' / 'map' / 'places.json'
        elif (tracker_dir.parent / 'save-garage' / 'app' / 'ui' / 'map' / 'places.json').is_file():
            p = tracker_dir.parent / 'save-garage' / 'app' / 'ui' / 'map' / 'places.json'
        else:
            p = tracker_dir.parent / 'save-garage' / 'SaveGarage' / 'app' / 'ui' / 'map' / 'places.json'
        if not p.is_file():
            _MAP_CACHE = []
            return _MAP_CACHE
        data = json.loads(p.read_text(encoding='utf-8'))
        cats = {c['id']: c for c in (data.get('cats') or [])}
        pins = []
        for cat_id, info in (data.get('pts') or {}).items():
            cat = cats.get(cat_id) or {}
            cat_fr = guides.MAP_CAT_FR.get(cat_id, cat.get('name') or cat_id)
            coords = info.get('p') or []
            titles = info.get('t') or {}
            count = len(coords) // 3
            for i in range(count):
                raw_t = titles.get(str(i)) or ''
                title = raw_t or f'{cat_fr} #{i + 1}'
                hay = _norm(f'{title} {cat_fr} {cat.get("name", "")} {cat_id}')
                pins.append({
                    'catId': cat_id,
                    'catFr': cat_fr,
                    'title': title,
                    'x': float(coords[i * 3]),
                    'y': float(coords[i * 3 + 1]),
                    'hay': hay,
                    'words': set(hay.split()),
                })
        _MAP_CACHE = pins
    except Exception:
        _MAP_CACHE = []
    return _MAP_CACHE


_MAP_SYNONYMS = {
    'armurerie': ('gun-stores', 'armurerie', 'gun'),
    'magasin': ('gun-stores', 'clothing', 'convenience', 'liquor', 'pawn-shops'),
    'coiffeur': ('barbers', 'barber'),
    'tatoueur': ('tattoos', 'tattoo'),
    'heliport': ('helipads', 'helipad'),
    'helicoptere': ('helipads', 'helipad'),
    'concession': ('dealerships', 'dealership'),
    'banque': ('banks', 'big-banks', 'fleeca'),
    'bijouterie': ('jewelry',),
    'superette': ('convenience',),
    'planque': ('safehouses',),
    'gym': ('gyms',),
    'basket': ('hoops',),
    'stand': ('shooting-ranges',),
    'billard': ('pool',),
    'golf': ('minigolf',),
    'arcade': ('arcade',),
}


def _search_map_pins(tokens: list, player_pos: dict = None, limit: int = 5):
    pins = _load_map_places()
    if not pins or not tokens:
        return []
    px = float(player_pos.get('x', 0)) if player_pos else None
    py = float(player_pos.get('y', 0)) if player_pos else None
    # Expand tokens with common French place synonyms (e.g., "magasin" + "arme" -> "gun-stores")
    exp_tokens = list(tokens)
    tset = set(tokens)
    if 'magasin' in tset and 'arme' in tset:
        exp_tokens.extend(['gun-stores', 'armurerie'])
    elif 'magasin' in tset and 'vetement' in tset:
        exp_tokens.extend(['clothing'])
    for t in tokens:
        if t in _MAP_SYNONYMS:
            exp_tokens.extend(_MAP_SYNONYMS[t])
    scored = []
    for p in pins:
        sc = 0
        for t in exp_tokens:
            if len(t) < 3 or t == 'magasin':
                continue
            if t == p['catId']:
                sc += 10
            else:
                sc += _tok_match(t, p['hay'], p['words'])
        if sc >= 6:
            dist = math.hypot(p['x'] - px, p['y'] - py) if px is not None else 999999.0
            scored.append((sc, dist, p))
    if not scored:
        return []
    best_sc = max(x[0] for x in scored)
    # Among top-scoring pins, sort by closest to player!
    top = [x for x in scored if x[0] >= max(6, best_sc - 2)]
    top.sort(key=lambda x: (-x[0], x[1]))
    return [(p, dist if px is not None else None) for _, dist, p in top[:limit]]


def _extract_challenges(report: dict):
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
                'catFr': '', 'n': '', 'title': k,
                'titleFr': g.get('fr') or g.get('title') or k,
                'objectiveFr': g.get('obj') or g.get('objective') or '',
                'tipFr': g.get('tip') or '',
                'done': False, 'value': 0, 'target': 1, 'percent': 0.0,
            })
    return out


def _extract_trophies(report: dict):
    out = []
    if report and report.get('trophies'):
        for t in (report['trophies'].get('trophies') or []):
            done = t.get('state') == 'done'
            pct = 100.0 if done else float(t.get('percent') or (50.0 if t.get('state') == 'partial' else 0.0))
            out.append({
                'id': t.get('id'),
                'titleFr': t.get('name') or t.get('id'),
                'grade': t.get('grade') or 'bronze',
                'howFr': t.get('reqFr') or t.get('req') or t.get('description') or '',
                'tipFr': t.get('tipFr') or '',
                'done': done,
                'state': t.get('state') or 'todo',
                'percent': round(pct, 1),
            })
    else:
        for k, g in guides.TROPHY_GUIDES.items():
            out.append({
                'id': k, 'titleFr': g.get('fr') or k,
                'grade': g.get('grade') or 'bronze',
                'howFr': g.get('req') or g.get('how') or '',
                'tipFr': g.get('tip') or '',
                'done': False, 'state': 'todo', 'percent': 0.0,
            })
    return out


def _find_matching_challenges(q_norm: str, tokens: list, report: dict):
    all_ch = _extract_challenges(report)
    clean_t = [t for t in tokens if len(t) >= 3 and t not in {'defi', 'challenge', 'astuce', 'conseil', 'guide', 'comment', 'proche', 'rapide', 'facile', 'objectif', 'priorite'}]
    scored = []
    for c in all_ch:
        title_n = _norm(f"{c['titleFr']} {c['title']}")
        title_w = set(title_n.split())
        hay = _norm(f"{c['catFr']} {c['titleFr']} {c['title']} {c['objectiveFr']} {c['tipFr']}")
        hay_w = set(hay.split())
        score = 0
        if c['titleFr'] and len(c['titleFr']) >= 4 and _norm(c['titleFr']) in q_norm:
            score += 24
        if c['title'] and len(c['title']) >= 4 and _norm(c['title']) in q_norm:
            score += 24
        for tok in clean_t:
            tm = _tok_match(tok, title_n, title_w)
            if tm:
                score += tm + 3
            else:
                hm = _tok_match(tok, hay, hay_w)
                if hm:
                    score += max(2, hm - 2)
        if score >= 8:
            scored.append((score, c))
    scored.sort(key=lambda x: (-x[0], x[1]['done']))
    return scored[:4]


def _find_matching_trophies(q_norm: str, tokens: list, report: dict):
    all_tr = _extract_trophies(report)
    clean_t = [t for t in tokens if len(t) >= 3 and t not in {'trophee', 'platine', 'debloquer', 'astuce', 'conseil', 'rapide', 'facile', 'comment', 'proche'}]
    scored = []
    for t in all_tr:
        title_n = _norm(t['titleFr'])
        title_w = set(title_n.split())
        hay = _norm(f"{t['titleFr']} {t['howFr']} {t['tipFr']}")
        hay_w = set(hay.split())
        score = 0
        if title_n and len(title_n) >= 4 and title_n in q_norm:
            score += 24
        for tok in clean_t:
            tm = _tok_match(tok, title_n, title_w)
            if tm:
                score += tm + 3
            else:
                hm = _tok_match(tok, hay, hay_w)
                if hm:
                    score += max(2, hm - 2)
        if score >= 8:
            scored.append((score, t))
    scored.sort(key=lambda x: (-x[0], x[1]['done']))
    return scored[:4]


def _find_matching_cheats(q_norm: str, tokens: list, report: dict):
    ch_data = (report or {}).get('cheats') or {}
    ch_items = ch_data.get('items') or []
    clean_t = [t for t in tokens if len(t) >= 3 and t not in {'cheat', 'code', 'triche', 'debloquer', 'activer', 'ps5', 'astuce', 'conseil'}]
    scored = []
    for it in ch_items:
        name_n = _norm(it.get('name', ''))
        name_w = set(name_n.split())
        hay = _norm(f"{it.get('name','')} {it.get('effect','')} {it.get('condition','')}")
        hay_w = set(hay.split())
        sc = 0
        if name_n and len(name_n) >= 4 and name_n in q_norm:
            sc += 24
        for tok in clean_t:
            tm = _tok_match(tok, name_n, name_w)
            if tm:
                sc += tm + 2
            else:
                hm = _tok_match(tok, hay, hay_w)
                if hm:
                    sc += max(1, hm - 3)
        if sc >= 6:
            scored.append((sc, it))
    scored.sort(key=lambda x: -x[0])
    return scored[:4]


def _money_breakdown(meta: dict):
    total = int(meta.get('totalMoney') or 0)
    parts = []
    for b in (meta.get('balances') or []):
        name = b.get('label') or b.get('name') or b.get('who') or ''
        val = b.get('value') if b.get('value') is not None else (b.get('total') if b.get('total') is not None else b.get('cash'))
        if name and val is not None:
            parts.append(f"{name} : ${int(val):,}")
    return total, ' • '.join(parts)


# Rich GTA VI Knowledge Base for specific game mechanics, secrets & pro tips
_KNOWLEDGE_TOPICS = [
    {
        'keys': ('wyman', 'scrapyard', 'deviant', 'epave'),
        'title': '🔧 Casse de Wyman (35 pièces → ’72 Deviant)',
        'body': (
            "• **Principe :** 35 pièces de voitures classiques sont cachées dans tout Leonida.\n"
            "• **Comment faire :** approche-toi de la pièce, **scanne-la avec ton appli WAiNK**, puis paie la restauration via **BuckMe**.\n"
            "• **Récompense finale :** la **’72 Deviant** restaurée (et de l’avancement Compendium/Exploration) !"
        ),
        'actions': [{'label': '📍 Voir les 35 pièces Wyman sur la carte', 'type': 'map_cat', 'cat': 'wyman'}],
    },
    {
        'keys': ('meteorite', 'etoile', 'roche', 'caillou'),
        'title': '☄️ Les 305 Météorites de Leonida',
        'body': (
            "• **Règle d’or : UNIQUEMENT LA NUIT !** Les météorites émettent une lueur rose/violette visible uniquement de nuit.\n"
            "• **Astuce :** dors dans une planque pour passer à la nuit, puis utilise la couche **Météorites (305)** sur la Carte de Leonida avec la tournée optimisée (touche `R`)."
        ),
        'actions': [{'label': '📍 Voir les 305 Météorites sur la carte', 'type': 'map_cat', 'cat': 'meteorites'}],
    },
    {
        'keys': ('doublon', 'pirate', 'detecteur', 'plongee', 'kenton'),
        'title': '🪙 99 Doublons d’or & Collections Kenton Rees',
        'body': (
            "• **Équipement indispensable :** récupère la **combinaison de plongée** (quête Kenton au Chapitre 1) + le **Détecteur de métaux**.\n"
            "• **Astuce :** les doublons déjà trouvés dans ta save PS5 sont automatiquement cochés en vert ✅ sur la carte.\n"
            "• **Vente :** revends tes trésors directement à **Kenton Rees** pour un max de cash."
        ),
        'actions': [{'label': '📍 Voir les Doublons sur la carte', 'type': 'map_cat', 'cat': 'doubloons'}, {'label': '📍 Collections Kenton', 'type': 'map_cat', 'cat': 'kenton'}],
    },
    {
        'keys': ('easter', 'egg', 'ovni', 'ufo', 'secret', 'secrets', 'etranges', 'truth'),
        'title': '👽 63 Easter Eggs & Trophée « The Truth is Out There »',
        'body': (
            "• **63 événements secrets & Easter Eggs** sont répartis sur tout Leonida (marais des Grassrivers, îles des Keys, montagne Kalaga, fond marin…).\n"
            "• En découvrir un valide directement le trophée PS5 ***The Truth is Out There*** !"
        ),
        'actions': [{'label': '📍 Voir les 63 Easter Eggs sur la carte', 'type': 'map_cat', 'cat': 'easter-eggs'}, {'label': '🎮 Onglet Cheats & Secrets', 'type': 'tab', 'tab': 'cheats'}],
    },
    {
        'keys': ('manquable', 'missable', 'balcon', 'positive mental', 'meditation balcon'),
        'title': '⚠️ Trophées / Éléments Manquables dans GTA VI',
        'body': (
            "• **Le principal piège (Chapitre 1) :** fais la méditation de Lucia sur le balcon de Jason pour le trophée ***Positive Mental Attitude*** (il n’y a pas de Mission Replay dans GTA VI !).\n"
            "• **Bonne pratique :** garde toujours 1 sauvegarde manuelle par chapitre.\n"
            "• **Accessibilité autorisée :** *Combat simplifié* et *Dégâts véhicules réduits* NE bloquent PAS les trophées (contrairement aux codes de triche)."
        ),
        'actions': [{'label': '🏅 Ouvrir le QG Platine', 'type': 'tab', 'tab': 'trophies'}],
    },
    {
        'keys': ('rydeme', 'taxi', 'voyage rapide', 'fast travel', 'teleporter', 'teleport'),
        'title': '🚕 Voyage rapide & Déplacements express à Leonida',
        'body': (
            "• Utilise l’appli **Rydeme** sur ton téléphone ou appelle un **Paradise Taxi** pour te téléporter instantanément près de n’importe quel collectible ou carte.\n"
            "• Pour la chasse aux cascades / quartiers dans le brouillard, vole un **Sparrow** ou un **Jet à VCIA** (aéroport de Vice City)."
        ),
        'actions': [{'label': '🗺️ Ouvrir la Carte de Leonida', 'type': 'tab', 'tab': 'map'}],
    },
    {
        'keys': ('tyrone', 'brique', 'flamant', 'cocaine'),
        'title': '🦩 Flamants de Cocaïne & Astuce Tyrone',
        'body': (
            "• **Comment reconnaître un vrai flamant de cocaïne :** il a un **bec blanc avec la pointe noire** (les faux ont le bec uni).\n"
            "• **Vente optimale :** revends toujours tes briques à **Tyrone** (**$1 600 / brique**) plutôt qu’ailleurs !\n"
            "• **Objectif 100 % :** **100 flamants** sur 125 suffisent pour le 100 %."
        ),
        'actions': [{'label': '📍 Voir les 125 Flamants sur la carte', 'type': 'map_cat', 'cat': 'flamingos'}],
    },
    {
        'keys': ('accessibilite', 'combat simplifie', 'degats reduits', 'trophee bloque'),
        'title': '🛡️ Options d’accessibilité vs Trophées PS5',
        'body': (
            "• **✅ 100 % autorisé pour le Platine :** *Combat simplifié* et *Dégâts de véhicules réduits* dans les paramètres du jeu NE désactivent PAS les trophées !\n"
            "• **🚫 Interdit sur ta save Platine :** activer un **Code de triche** (téléphone + `L1+R1`) bloque les trophées et la sauvegarde pour la session."
        ),
        'actions': [{'label': '🏅 QG Platine', 'type': 'tab', 'tab': 'trophies'}],
    },
]


def _category_report_answer(ck_key: str, report: dict):
    """Build a rich, save-grounded answer for a specific 100% category."""
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    line = next((l for l in ck_lines if l.get('key') == ck_key), None)
    actions = []

    if ck_key == 'cardsets':
        sets = report.get('cardSets') or []
        done_sets = [s for s in sets if s.get('found', 0) >= s.get('total', 1) and s.get('total', 0) > 0]
        skip_names = {'jack of hearts', 'nine1nine', 'legends of ratface'}
        todo_sets = [s for s in sets if s.get('found', 0) < s.get('total', 1)]
        todo_sets.sort(key=lambda s: (
            1 if _norm(s.get('name', '')) in skip_names else 0,
            s.get('total', 99) - s.get('found', 0),
        ))
        lines = [f"🃏 **Tes Cartes à Collectionner :** `{len(done_sets)} / 18` sets complétés (**15 sets requis** pour le 100 %, il t’en manque **{max(0, 15 - len(done_sets))}**)."]
        if todo_sets:
            lines.append("\n**Sets les plus rapides à terminer maintenant :**")
            for s in todo_sets[:6]:
                rem = s['total'] - s['found']
                skip_tag = ' *(à zapper si tu vises 15/18)*' if _norm(s.get('name', '')) in skip_names else ''
                lines.append(f"• **{s['name']}** : `{s['found']}/{s['total']}` (plus que **{rem}** carte(s)){skip_tag}")
        lines.append("\n💡 **Astuce Pro :** zappe *Jack of Hearts*, *Nine1Nine* et *Legends of Ratface* (~8 h économisées !), active `L3+R3` (Focus) en intérieur et clique sur **⚡ 15 sets recommandés** sur la carte !")
        actions = [{'label': '🃏 Ouvrir la Carte (482 cartes)', 'type': 'map_cat', 'cat': 'cards'}, {'label': '🃏 Détail des 18 sets', 'type': 'tab', 'tab': 'collectibles'}]
        return '\n'.join(lines), actions

    if ck_key == 'gangs':
        g_ck = (report.get('gangs') or {}).get('checklist') or {}
        locs = (report.get('gangs') or {}).get('locations') or []
        todo_g = [x for x in locs if not x.get('cleared')]
        lines = [f"🔫 **Opérations de Gangs :** `{g_ck.get('value', 0)} / {g_ck.get('of', 39)}` nettoyées (**{len(todo_g)} restantes**)."]
        if todo_g:
            lines.append("\n**Opérations encore à nettoyer :**")
            for x in todo_g[:8]:
                lines.append(f"• **{x.get('label') or x.get('mapName')}** ({x.get('gang') or 'Gang'}) — {x.get('state') or 'À nettoyer'}")
            if len(todo_g) > 8:
                lines.append(f"• … et **{len(todo_g) - 8}** autres dans l’onglet Braquages & Gangs.")
        actions = [{'label': '📍 Opérations sur la carte', 'type': 'map_cat', 'cat': 'operations'}, {'label': '🔫 Braquages & Gangs', 'type': 'tab', 'tab': 'crime'}]
        return '\n'.join(lines), actions

    if ck_key == 'hoops':
        hp = (report.get('activities') or {}).get('hoops') or {}
        by_c = hp.get('byCounty') or {}
        zero_c = [k for k, v in by_c.items() if (v.get('scored') or 0) == 0]
        lines = [f"🏀 **Paniers de Basket :** `{hp.get('scored', 0)} / {hp.get('total', 100)}` paniers réussis (objectif 100 % : `{line.get('of', 25) if line else 25}`)."]
        if zero_c:
            lines.append(f"• **Comtés encore à 0 panier** (pour le défi *Tournée de basket*) : **{', '.join(zero_c)}**.")
        else:
            lines.append("• ✅ Tu as déjà marqué au moins 1 panier dans chaque comté !")
        actions = [{'label': '📍 Voir les paniers sur la carte', 'type': 'map_cat', 'cat': 'hoops'}]
        return '\n'.join(lines), actions

    if ck_key == 'stunts':
        st = report.get('stunts') or {}
        lines = [f"🔥 **Cascades uniques :** `{st.get('uniqueTotal', 0)} / {st.get('for100', 300)}` (**{max(0, (st.get('for100', 300) - st.get('uniqueTotal', 0)))} restantes** pour le 100 %)."]
        for g in (st.get('groups') or []):
            lines.append(f"• **{g.get('labelFr') or g.get('label')} :** `{g.get('done', 0)} / {g.get('of', '?')}`")
        lines.append("\n💡 Tes sauts, vols sous les ponts et vols sur la tranche déjà validés sont automatiquement cochés en vert ✅ sur la carte !")
        actions = [{'label': '📍 Sauts uniques sur la carte', 'type': 'map_cat', 'cat': 'stunt-jumps'}, {'label': '🎮 Activités & Cascades', 'type': 'tab', 'tab': 'activities'}]
        return '\n'.join(lines), actions

    if ck_key in ('animals', 'vehicles', 'weapons'):
        comp_map = {'animals': 'animals', 'vehicles': 'vehicles', 'weapons': 'weapons'}
        grp = next((g for g in (report.get('compendium') or []) if g.get('group') == comp_map[ck_key]), None)
        entries = (grp or {}).get('entries') or []
        missing = [e.get('label') for e in entries if not e.get('discovered') and e.get('label')]
        done_n = sum(1 for e in entries if e.get('discovered'))
        tgt = line.get('of') if line else len(entries)
        tip = {
            'animals': "💡 **Astuce :** pas besoin de tuer/dépecer — **étudie aux jumelles** (100/255 suffisent pour le 100 %).",
            'vehicles': "💡 **Astuce :** scanne chaque véhicule/bateau/avion croisé avec ton **appli WAiNK** (200/557 suffisent).",
            'weapons': "💡 **Astuce :** achète/ramasse les armes standards chez Ammu-Nation, les stands de tir et les caches de gangs.",
        }[ck_key]
        lines = [f"📘 **Compendium {grp.get('labelFr') if grp else ck_key} :** `{done_n} / {len(entries)}` découverts (requis 100 % : `{line.get('value', done_n) if line else done_n}/{tgt}`)."]
        if missing:
            lines.append(f"• **Exemples manquants :** {', '.join(missing[:10])}" + (f" (+{len(missing) - 10} autres)" if len(missing) > 10 else ""))
        lines.append(tip)
        actions = [{'label': '🃏 Ouvrir les Compendiums', 'type': 'tab', 'tab': 'collectibles'}]
        return '\n'.join(lines), actions

    if not line:
        return None, []

    rem = max(0, (line.get('of') or 0) - (line.get('value') or 0)) if line.get('of') is not None else None
    left_txt = '✅ Déjà terminé à 100 % !' if line.get('done') else (
        f"⏳ `{line.get('value')}/{line.get('of')}` ({float(line.get('percent') or 0):.0f} % — il en reste **{rem}**)"
        if rem is not None else f"⏳ `{float(line.get('percent') or 0):.0f} %`"
    )
    msg = f"📌 **{line.get('labelFr')} :** {left_txt}"
    extra_tips = {
        'flamingos_or_playlists_1': "\n💡 **Astuce Pro :** les vrais flamants de cocaïne ont un **bec blanc avec pointe noire**. Revends toujours tes briques à **Tyrone** ($1 600 / brique) !",
        'waink': "\n💡 **Astuce :** sors le téléphone → appli WAiNK et scanne les monuments / lieux emblématiques verts sur la carte.",
        'underwater': "\n💡 **Astuce :** utilise la combinaison de plongée (Kenton Chap. 1) ou le sous-marin pour fouiller rapidement les épaves.",
        'meditation': "\n💡 **Astuce :** chaque spot de méditation ne prend que 30 secondes et booste tes stats !",
        'bankjobs': "\n💡 **Astuce :** prépare un véhicule rapide avant de braquer une banque et vise la chambre forte pour maximiser le butin.",
        'shootingranges': "\n💡 **Astuce :** obtenir l’Or sur les stands de tir débloque aussi 12 armes & finitions exclusives (voir onglet **🎬 Histoire & Monde**).",
    }
    if ck_key in extra_tips:
        msg += extra_tips[ck_key]
    map_cat = line.get('mapCat')
    if map_cat:
        actions.append({'label': '📍 Voir sur la Carte', 'type': 'map_cat', 'cat': map_cat})
    actions.append({'label': '🎯 Checklist 100 %', 'type': 'tab', 'tab': 'checklist'})
    return msg, actions


CATEGORY_KEYWORDS = [
    ('flamingos_or_playlists_1', ['flamant', 'flamingo', 'cocaine', 'playlist']),
    ('cardsets', ['carte', 'collectionner', 'deck', 'set']),
    ('stunts', ['cascade', 'stunt', 'saut', 'jump', 'pont', 'bridge', 'base jump', 'parachute']),
    ('waink', ['waink', 'scan', 'scanner']),
    ('underwater', ['sous marin', 'plongee', 'underwater', 'epave', 'ocean']),
    ('kenton', ['kenton', 'tresor']),
    ('magazines', ['magazine', 'livre', 'comic', 'book']),
    ('meditation', ['meditation', 'mediter', 'yoga']),
    ('gangs', ['gang', 'territoire', 'operation']),
    ('bankjobs', ['banque', 'bank', 'braquage']),
    ('vaults', ['coffre', 'chambre forte']),
    ('stickups', ['commerce', 'superette', 'stickup', 'epicerie']),
    ('races', ['course', 'race']),
    ('shootingranges', ['stand de tir', 'stand', 'shooting']),
    ('drones', ['drone']),
    ('pool', ['billard', 'pool']),
    ('minigolf', ['golf', 'minigolf']),
    ('hoops', ['basket', 'panier']),
    ('videogames', ['arcade', 'borne']),
    ('bret', ['bret', 'target', 'cible']),
    ('animals', ['animal', 'chasse', 'faune']),
    ('vehicles', ['vehicule', 'moto', 'bateau']),
    ('weapons', ['arme', 'fusil', 'pistolet', 'arsenal']),
    ('optionaltasks', ['annexe', 'secondaire', 'tache', 'inconnu']),
]


def _build_rag_context(question: str, report: dict) -> str:
    """Build a dense, accurate French RAG context from ALL live PS5 save modules + map pins."""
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
    world = report.get('world') or {}
    fog = world.get('fog') or {}
    radio = world.get('radio') or {}
    cheats = report.get('cheats') or {}

    parts = [
        f"SAUVEGARDE ACTIVE : {meta.get('subtitle') or meta.get('slot')} | Chapitre {meta.get('chapter','?')}",
        f"PROGRESSION 100% : {float(meta.get('overallStored') or 0):.2f}% ({meta.get('completeLines',0)}/{meta.get('totalLines',35)} catégories validées)",
        f"DÉFIS : {ch_done}/{ch_of} (70 requis pour le 100%)",
        f"TROPHÉES DÉTECTÉS : {tr_done}/{len(tr_all)} (sur 55 trophées PS5)",
        f"ARGENT : Total ${total_money:,}" + (f" ({mon_detail})" if mon_detail else ""),
        f"EXPLORATION CARTE (FOG) : {fog.get('percent',0)}% ({fog.get('namedVisited',0)}/{fog.get('namedTotal',52)} quartiers visités)",
        f"CHEATS DÉBLOQUÉS : {cheats.get('unlocked',0)}/{cheats.get('total',62)} | THE VAULT RADIO : {'Débloquée' if radio.get('vaultUnlocked') else 'Verrouillée'}",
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
    tokens = _tokenize(question)
    m_ch = _find_matching_challenges(q_norm, tokens, report)
    if m_ch:
        parts.append("GUIDES DE DÉFIS CORRESPONDANTS :")
        for _, c in m_ch:
            parts.append(f" * {c['titleFr']} ({'FAIT' if c['done'] else str(c['value'])+'/'+str(c['target'])}) : {c['objectiveFr']} | Astuce : {c['tipFr']}")

    m_tr = _find_matching_trophies(q_norm, tokens, report)
    if m_tr:
        parts.append("GUIDES DE TROPHÉES CORRESPONDANTS :")
        for _, t in m_tr:
            parts.append(f" * {t['titleFr']} [{t['grade']}] ({'FAIT' if t['done'] else str(t['percent'])+'%'}) : {t['howFr']} | Astuce : {t['tipFr']}")

    m_pins = _search_map_pins(tokens, pos, limit=4)
    if m_pins:
        parts.append("LIEUX EXACTS TROUVÉS SUR LA CARTE DE LEONIDA :")
        for p, dist in m_pins:
            dtxt = f" à {int(dist)} m" if dist is not None else ""
            parts.append(f" * {p['title']} ({p['catFr']}){dtxt} — X={int(p['x'])}, Y={int(p['y'])}")

    return '\n'.join(parts)


def _builtin_answer(question: str, report: dict, history: list = None):
    """Smart, typo-tolerant, multi-source French GTA VI expert engine grounded in live PS5 save data + 5,797 map pins."""
    q_norm = _norm(question)
    tokens = _tokenize(question)
    tok_set = set(tokens)
    actions = []

    # 0. Follow-up context resolution ("et pour les cartes ?", "ou le trouver ?", "comment faire ?")
    if len(tokens) <= 2 and history and any(w in q_norm for w in ('et ', 'encore', 'suite', 'autre', 'details', 'detail', 'ou ca', 'comment le', 'comment la', 'plus')):
        prev_user = next((m.get('content', '') for m in reversed(history) if m.get('role') == 'user'), '')
        if prev_user:
            q_norm = _norm(prev_user + ' ' + question)
            tokens = _tokenize(q_norm)
            tok_set = set(tokens)

    # 1. Pure greeting / small talk / identity (never dump 100% plan when user says "salut" or "merci"!)
    greetings = {'salut', 'bonjour', 'bonsoir', 'coucou', 'hello', 'hey', 'wsh', 'yo', 'slt'}
    if tok_set and tok_set.issubset(greetings | {'ca', 'va', 'bien', 'coach', 'ia', 'frere', 'mec', 'bro'}):
        pct = float(((report or {}).get('meta') or {}).get('overallStored') or 0)
        pulse = f"Tu es actuellement à **`{pct:.2f} %`** sur ta sauvegarde PS5." if report else "Aucune save PS5 chargée pour l’instant."
        return (
            f"👋 **Salut !** {pulse}\n\n"
            "Pose-moi une vraie question précise, par exemple :\n"
            "• *« Quels sets de cartes il me reste à finir ? »*\n"
            "• *« Où trouver les météorites / Wyman / un alligator / une banque ? »*\n"
            "• *« Comment avoir le code du tank Rhino ou munitions infinies ? »*\n"
            "• *« Quels quartiers sont encore dans le brouillard ? »*\n"
            "• *« Combien de temps pour finir le 100 % ? »*",
            [
                {'label': '🎯 Que faire maintenant ?', 'type': 'ask', 'q': 'Que dois-je faire maintenant pour monter vite au 100 % ?'},
                {'label': '🗺️ Point le plus proche', 'type': 'map_nearest'},
            ],
        )

    if any(w in q_norm for w in ('merci', 'nickel', 'parfait', 'super merci', 'top merci', 'gg')) and len(tokens) <= 3:
        return "🙌 Avec plaisir ! Si tu bloques sur un défi, un trophée, un code de triche ou un collectible précis, demande-moi !", []

    if any(w in q_norm for w in ('qui es tu', 'tu sais faire quoi', 'tu peux faire quoi', 'comment tu marches')):
        return (
            "🤖 **Je suis LeonidaCoach**, branché en direct sur **toute ta sauvegarde PS5** et les **5 797 points de la carte de Leonida** !\n\n"
            "Je sais répondre instantanément sur :\n"
            "• Ta progression **100 %**, tes **80 défis**, tes **55 trophées Platine** et tes **18 sets de cartes**\n"
            "• Les **62 codes de triche PS5** (combinaisons de flèches + comment les débloquer)\n"
            "• Tes **101 missions**, **39 gangs**, **52 quartiers (brouillard)**, **25 radios**, **garage**, **compendium** et **stats Lucia/Jason**\n"
            "• **« Où trouver X ? »** → je calcule le point le plus proche de ton perso en mètres et je t’y amène sur la carte !\n\n"
            "💡 *Tu veux une vraie IA libre façon ChatGPT en local (100 % gratuit) ? Clique sur ⚙️ en haut pour connecter **Ollama** (`qwen2.5:3b`) !*",
            [{'label': '⚙️ Connecter Ollama (IA libre)', 'type': 'open_settings'}],
        )

    # 2. Specific PS5 Sync / GarlicSaves / Firewall help (ONLY when genuinely asking about sync/decrypt/firewall, NOT just mentioning "ps5"!)
    sync_triggers = ('synchro', 'pare-feu', 'parefeu', 'firewall', 'garlic', 'dechiffr', 'appair', 'http 503', 'pool communautaire', 'recuperer ma save', 'importer ma save')
    if any(w in q_norm for w in sync_triggers):
        actions.append({'label': '📡 Ouvrir Synchro PS5', 'type': 'tab', 'tab': 'ps5'})
        actions.append({'label': '🛡️ Régler le pare-feu', 'type': 'firewall'})
        return (
            "📡 **Aide Synchro PS5 (100 % lecture seule) :**\n"
            "1. PC et PS5 sur le même réseau + réseau Windows en **Privé** (bouton **🛡️ Régler le pare-feu** ci-dessous).\n"
            "2. Connecte ton compte **GarlicSaves** dans l’onglet Synchro PS5.\n"
            "3. Allume ta PS5 sur le menu principal → **🔍 Détecter PS5** → **🔗 Appairer**.\n"
            "4. Clique sur **⬇️ Récupérer ma dernière save PS5** et appuie **1 seconde** sur le bouton Power physique de la PS5 quand demandé.\n"
            "💡 Si la file gratuite GarlicSaves est fermée ou en HTTP 503 : clique sur **🚀 Activer le Pool + Relancer (sans PS5)** !",
            actions,
        )

    # 3. Cheat codes (when explicitly asking about cheats/codes, OR matching a specific cheat name with "code/cheat/triche")
    has_cheat_intent = any(w in tok_set for w in ('cheat', 'triche', 'code')) or any(w in q_norm for w in ('super jump', 'munitions infinies', 'rhino', 'lazer', 'bubblegum', 'nitro', 'invincible'))
    if has_cheat_intent and not any(w in tok_set for w in ('carte', 'coffre', 'zip')):
        ch_data = (report or {}).get('cheats') or {}
        ch_items = ch_data.get('items') or []
        arrows = {'UP': '⬆️', 'DOWN': '⬇️', 'LEFT': '⬅️', 'RIGHT': '➡️'}
        hits = _find_matching_cheats(q_norm, tokens, report)
        actions.append({'label': '🎮 Tous les 62 Codes de Triche', 'type': 'tab', 'tab': 'cheats'})
        if hits:
            lines_out = ["🎮 **Code(s) de triche trouvé(s) (PS5 : `⬆️ Téléphone` → maintenir `L1 + R1` → flèches) :**"]
            for _, it in hits[:4]:
                combo = ' '.join(arrows.get(b, b) for b in (it.get('buttons') or []))
                st = '✅ Débloqué' if it.get('unlocked') else '🔒 Verrouillé'
                lines_out.append(f"• **{it['name']}** ({st}) — `{combo}`\n  Effet : {it.get('effect','')}\n  Déblocage : {it.get('condition','')}")
            lines_out.append("\n⚠️ *Les cheats désactivent les trophées et la sauvegarde pour la session — fais une save manuelle avant !*")
            return '\n'.join(lines_out), actions
        if any(w in tok_set for w in ('cheat', 'triche', 'code')):
            return (
                f"🎮 **Codes de triche GTA VI :** tu as **`{ch_data.get('unlocked',0)} / {ch_data.get('total',62)}`** codes débloqués dans ta sauvegarde PS5 !\n\n"
                "**Activation sur PS5 (après la fin de l’histoire) :**\n"
                "1. Appuie sur **⬆️ (Haut)** pour sortir le téléphone.\n"
                "2. Maintiens **L1 + R1**.\n"
                "3. Saisis les flèches sur la **croix directionnelle**.\n\n"
                "💡 Demande-moi un code précis (ex. *« code tank Rhino »*, *« cheat météo »*, *« munitions infinies »*) ou ouvre **🎮 Cheats & Secrets**.",
                actions,
            )

    # 4. No save loaded yet -> answer guides + knowledge + map pins!
    if not report:
        m_ch = _find_matching_challenges(q_norm, tokens, None)
        if m_ch:
            lines_out = ["🎯 **Guides de défis correspondants :**"]
            for _, c in m_ch[:3]:
                lines_out.append(f"• **{c['titleFr']}** — {c['objectiveFr']}\n  💡 {c['tipFr']}")
            return '\n'.join(lines_out), [{'label': '🗺️ Explorer la Carte', 'type': 'explore_map'}]
        m_tr = _find_matching_trophies(q_norm, tokens, None)
        if m_tr:
            lines_out = ["🏆 **Guides de trophées correspondants :**"]
            for _, t in m_tr[:3]:
                lines_out.append(f"• **{t['titleFr']}** ({t['grade']}) — {t['howFr']}\n  💡 {t['tipFr']}")
            return '\n'.join(lines_out), [{'label': '🗺️ Explorer la Carte', 'type': 'explore_map'}]
        return (
            "👋 Aucune sauvegarde PS5 n'est chargée pour l’instant.\n"
            "• Synchronise ta PS5 dans **📡 Synchro PS5** ou glisse-dépose un `memory.dat` déchiffré pour que je lise ton vrai avancement !",
            [{'label': '🗺️ Ouvrir la Carte', 'type': 'explore_map'}, {'label': '📡 Synchro PS5', 'type': 'tab', 'tab': 'ps5'}],
        )

    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    ch_all = _extract_challenges(report)
    tr_all = _extract_trophies(report)
    total_money, mon_detail = _money_breakdown(meta)
    pos = report.get('playerPosition')
    world = report.get('world') or {}

    # 5. ETA / Time remaining to 100% or Platinum
    if any(w in q_norm for w in ('combien de temps', 'combien d heure', 'temps restant', 'heure pour', 'heures pour', 'eta', 'fini quand', 'longtemps')):
        pct = float(meta.get('overallStored') or 0)
        rem_pct = max(0.0, 100.0 - pct)
        est_h_min = max(1, round(rem_pct * 0.45))
        est_h_max = max(2, round(rem_pct * 0.80))
        ch_done = (report.get('challenges') or {}).get('done', 0)
        st_done = (report.get('stunts') or {}).get('uniqueTotal', 0)
        sets = report.get('cardSets') or []
        sets_done = sum(1 for s in sets if s.get('found', 0) >= s.get('total', 1) and s.get('total', 0) > 0)
        return (
            f"⏱️ **Estimation pour finir le 100 % depuis `{pct:.2f} %` :**\n"
            f"• **Temps estimé :** environ **`{est_h_min} h` à `{est_h_max} h`** selon ton rythme (plus rapide avec **Rydeme/Taxi** et la **Tournée optimisée `R`**).\n"
            f"• **Gros chantiers restants :**\n"
            f"  - Défis : `{ch_done}/70` requis (reste **{max(0, 70 - ch_done)}**)\n"
            f"  - Sets de cartes : `{sets_done}/15` requis (reste **{max(0, 15 - sets_done)}**)\n"
            f"  - Cascades : `{st_done}/300` (reste **{max(0, 300 - st_done)}**)\n"
            "💡 Utilise le **Générateur de session** dans **⚡ Hub & Quêtes** pour rentabiliser même 15 ou 30 minutes !",
            [{'label': '⚡ Hub & Session Express', 'type': 'tab', 'tab': 'hub'}, {'label': '📈 Planificateur 100 %', 'type': 'tab', 'tab': 'planner'}],
        )

    # 6. Exact Knowledge Topics (Wyman, Meteorites, Doubloons, Easter Eggs, Missables, Rydeme, Tyrone)
    for topic in _KNOWLEDGE_TOPICS:
        if any(k in q_norm or k in tok_set for k in topic['keys']):
            # If user asked specifically about flamants count, combine with live save count!
            extra_live = ''
            if 'flamant' in topic['keys']:
                fl = next((l for l in ck_lines if l.get('key') == 'flamingos_or_playlists_1'), None)
                if fl:
                    extra_live = f"\n📊 **Ta save PS5 :** `{fl.get('value',0)}/{fl.get('of',100)}` validés ({float(fl.get('percent') or 0):.0f} %).\n"
            elif 'doublon' in topic['keys']:
                dl = (report.get('mapSync') or {}).get('_byKey', {}).get('doubloons') or {}
                extra_live = f"\n📊 **Ta save PS5 :** **`{len(dl)} / 99`** doublons d’or déjà trouvés.\n"
            return f"**{topic['title']}**\n{extra_live}\n{topic['body']}", list(topic['actions'])

    # 7. Fog / Exploration / Districts
    if any(w in q_norm for w in ('brouillard', 'fog', 'quartier', 'non visite', 'explorer la carte', 'carte devoilee')):
        fg = world.get('fog') or {}
        unvis = [r['name'] for r in (fg.get('namedRegions') or []) if not r.get('visited')]
        hidden = [r['name'] for r in (fg.get('namedRegions') or []) if not r.get('revealed')]
        actions.append({'label': '🌫️ Explorateur 52 Quartiers', 'type': 'tab', 'tab': 'world'})
        return (
            f"🌫️ **Exploration de Leonida :** **`{fg.get('percent', 0)} %`** de la carte dévoilée (`{fg.get('revealed', 0)}/{fg.get('total', 889)}` cellules).\n"
            f"• **Quartiers visités au sol :** `{fg.get('namedVisited', 0)}/{fg.get('namedTotal', 52)}` (**{len(unvis)}** jamais visités au sol, **{len(hidden)}** encore dans le brouillard).\n"
            + (f"• **À visiter en priorité :** {', '.join(unvis[:8])}\n" if unvis else "• ✅ Tous les quartiers sont visités !\n")
            + "💡 Dans **🎬 Histoire & Monde → Exploration**, clique sur **🗺️ Carte** à côté d’un quartier pour zoomer directement dessus !",
            actions,
        )

    # 8. Radio / The Vault / Range Rewards / Contacts / News / Wardrobe / Tattoos
    if any(w in q_norm for w in ('radio', 'vault radio', 'station', 'pocketblast', 'nightmare kz', 'garde robe', 'vetement', 'tatouage', 'leonida news', 'contact')):
        rd = world.get('radio') or {}
        rr = world.get('rangeRewards') or {}
        lf = world.get('lifestyle') or {}
        chars_txt = ' • '.join(f"{c['name']} : {c['items']} vêtements" for c in (lf.get('outfitsChars') or []))
        actions.append({'label': '🎬 Ouvrir Histoire & Monde', 'type': 'tab', 'tab': 'world'})
        return (
            f"🎬 **Monde, Radios & Lifestyle (ta save PS5) :**\n"
            f"• **📻 Radios :** `{rd.get('total', 25)}` stations • *The Vault Radio* : **{'✅ Débloquée' if rd.get('vaultUnlocked') else '🔒 Verrouillée'}** (`{rd.get('lockedMusic',0)}` blocs musique / `{rd.get('lockedTalk',0)}` talk verrouillés)\n"
            f"• **🎯 Stand de tir :** `{rr.get('gold', 0)}/{rr.get('courses', 42)}` médailles d’or • `{rr.get('given', 0)}/{rr.get('total', 12)}` armes/finitions débloquées\n"
            f"• **📱 Téléphone & News :** `{lf.get('contactsOnPhones', 0)}/{lf.get('contactsTotal', 96)}` contacts • `{lf.get('newsTotal', 0)}` articles Leonida News (`{lf.get('newsUnread', 0)}` non lus)\n"
            + (f"• **👕 Garde-robe :** {chars_txt} • Tatouages vus : `{lf.get('tattoosSeen',0)}/{lf.get('tattoosTotal',772)}`" if chars_txt else ""),
            actions,
        )

    # 9. Player Stats (Lucia / Jason / Force / Endurance / Relation)
    if any(w in q_norm for w in ('lucia', 'jason', 'force', 'endurance', 'stat', 'stats', 'niveau', 'relation', 'competence', 'skill')):
        pl = report.get('player') or {}
        chars = pl.get('characters') or []
        lines = ["👤 **Stats & Niveaux de Lucia et Jason (ta save PS5) :**"]
        for c in chars:
            st_list = c.get('stats') or []
            st_str = ', '.join(f"{s.get('labelFr') or s.get('label')} {s.get('level', s.get('value'))}" for s in st_list[:6])
            lines.append(f"• **{c.get('name', 'Perso')} :** {st_str or 'Données chargées'}")
        rel = pl.get('relationship')
        if rel:
            lines.append(f"• **❤️ Relation Lucia & Jason :** {rel}")
        lines.append("\n💡 Pour le trophée *Personal Best*, monte la Force de **Lucia ET Jason** au niveau 4 (va dans les salles de sport !).")
        actions.append({'label': '👤 Garage & Profil', 'type': 'tab', 'tab': 'profile'})
        return '\n'.join(lines), actions

    # 10. Gyms (salles de sport) & Basketball Hoops by county
    if any(w in tok_set for w in ('gym', 'muscu', 'salle')) and ('sport' in q_norm or 'gym' in tok_set or 'muscu' in tok_set):
        gyms = (report.get('activities') or {}).get('gyms') or []
        todo_gyms = [g.get('label') for g in gyms if not g.get('owned')]
        done_n = len(gyms) - len(todo_gyms)
        lines = [f"🏋️ **Salles de Sport :** `{done_n} / {len(gyms)}` abonnements pris dans ta save PS5."]
        if todo_gyms:
            lines.append(f"• **Il te manque ({len(todo_gyms)}) :** {', '.join(todo_gyms)}")
        else:
            lines.append("• ✅ Tu es abonné à toutes les salles de sport de Leonida !")
        return '\n'.join(lines), [{'label': '📍 Voir les Gyms sur la carte', 'type': 'map_cat', 'cat': 'gyms'}]

    if 'basket' in tok_set and any(w in q_norm for w in ('comte', 'ou', 'reste', 'manque', 'combien')):
        ans, acts = _category_report_answer('hoops', report)
        if ans:
            return ans, acts

    # 11. Player's Garage / Cars owned
    if any(w in tok_set for w in ('garage', 'propriete')) or ('mes vehicule' in q_norm or 'mes voiture' in q_norm or 'jai quoi comme' in q_norm):
        gar = report.get('garage') or {}
        vehs = gar.get('vehicles') or []
        lines = [f"🏎️ **Ton Garage :** `{len(vehs)}` véhicule(s) stocké(s) • `{gar.get('propertiesOwned', 0)}` propriété(s)."]
        if vehs:
            for v in vehs[:10]:
                pl_txt = f" [{v['plate']}]" if v.get('plate') else ''
                lines.append(f"• **{v.get('label')}**{pl_txt} ({v.get('owner') or 'Commun'} — {v.get('where') or 'Garage'})")
            if len(vehs) > 10:
                lines.append(f"• … et **{len(vehs) - 10}** autres dans l’onglet Garage & Arsenal.")
        return '\n'.join(lines), [{'label': '👤 Ouvrir Garage & Arsenal', 'type': 'tab', 'tab': 'profile'}]

    # 12. Side missions / Story missions
    if any(w in tok_set for w in ('mission', 'histoire', 'chapitre', 'annexe')):
        if any(w in tok_set for w in ('annexe', 'secondaire', 'dispo', 'disponible', 'inconnus')):
            sm_tasks = (report.get('sidemissions') or {}).get('tasks') or []
            offered = [m for m in sm_tasks if m.get('state') == 'offered' and m.get('title')]
            done_m = [m for m in sm_tasks if m.get('state') == 'done']
            lines = [f"📋 **Missions Annexes :** `{len(done_m)}` terminées • **`{len(offered)}` actuellement disponibles** !"]
            for m in offered[:8]:
                lines.append(f"• **{m['title']}** (Chap. {m.get('chapter', '?')})")
            return '\n'.join(lines), [{'label': '📋 Onglet Missions annexes', 'type': 'tab', 'tab': 'missions'}]
        # Check if user asked about a specific story mission name
        story_ms = (world.get('story') or {}).get('missions') or []
        m_hits = []
        for m in story_ms:
            tn = _norm(m.get('title', ''))
            sc = sum(_tok_match(t, tn, set(tn.split())) for t in tokens if t not in {'mission', 'histoire', 'chapitre'})
            if sc >= 6:
                m_hits.append((sc, m))
        m_hits.sort(key=lambda x: -x[0])
        if m_hits:
            lines = ["📖 **Mission(s) de l’histoire trouvée(s) :**"]
            for _, m in m_hits[:3]:
                ms = m.get('bestTimeMs')
                t_str = f" • Record `{int(ms/60000)}m {int((ms/1000)%60):02d}s`" if ms else ""
                lines.append(f"• **#{m['order']} {m['title']}** (Chap. {m['chapter']}) — {'✅ Terminée' if m['done'] else '🔒 À faire'}{t_str}\n  {m.get('bio','')}")
            return '\n'.join(lines), [{'label': '🎬 Voir les 101 Missions', 'type': 'tab', 'tab': 'world'}]
        st_info = world.get('story') or {}
        todo_s = [m for m in story_ms if not m.get('done')]
        return (
            f"📖 **Histoire principale :** **`{st_info.get('percent', 0):.1f} %`** (Chapitre {st_info.get('chapter', '?')}) — `{len(story_ms) - len(todo_s)} / {len(story_ms)}` missions terminées.\n"
            + (f"• **Prochaine(s) mission(s) :** {', '.join(m['title'] for m in todo_s[:4])}" if todo_s else "• ✅ Histoire principale terminée à 100 % !"),
            [{'label': '🎬 Journal des 101 Missions', 'type': 'tab', 'tab': 'world'}],
        )

    # 13. Specific entity lookup across: Challenges, Trophies, Card Sets, Compendium items, and 5,797 Map Pins!
    # Check specific card set name first (e.g. "Vice City Mambas", "Ratface", "Nine1Nine")
    card_sets = report.get('cardSets') or []
    for cs in card_sets:
        cn = _norm(cs.get('name', ''))
        if cn and (cn in q_norm or any(len(t) >= 4 and t in cn.split() and t not in {'vice', 'city', 'leonida'} for t in tokens)):
            missing_cards = [c.get('shown') or c.get('label') for c in (cs.get('cards') or []) if not c.get('found')]
            lines = [f"🃏 **Set de cartes « {cs['name']} » :** `{cs['found']} / {cs['total']}` trouvées !"]
            if missing_cards:
                lines.append(f"• **Cartes manquantes ({len(missing_cards)}) :** {', '.join(missing_cards[:8])}" + (f" (+{len(missing_cards)-8} autres)" if len(missing_cards) > 8 else ""))
            else:
                lines.append("• ✅ Set complété à 100 % !")
            return '\n'.join(lines), [{'label': '🃏 Filtrer ce set sur la carte', 'type': 'map_cat', 'cat': 'cards'}, {'label': '🃏 Onglet Collectibles', 'type': 'tab', 'tab': 'collectibles'}]

    # Check if asking "où trouver X" -> search 5,797 map pins + Compendium!
    asking_where = any(w in q_norm for w in ('ou trouver', 'ou est', 'ou sont', 'ou ya', 'ou il y a', 'localisation', 'emplacement', 'position de', 'chercher', 'trouver un', 'trouver une', 'trouver des', 'trouver le', 'trouver la', 'trouver les'))

    # Score specific challenges & trophies
    is_generic_plan = any(w in q_norm for w in ('que faire', 'quoi faire', 'dois-je faire', 'dois je faire', 'maintenant', 'plan', 'monter', 'prochaine session'))
    m_ch = [] if is_generic_plan else _find_matching_challenges(q_norm, tokens, report)
    m_tr = [] if is_generic_plan else _find_matching_trophies(q_norm, tokens, report)

    # Specific Compendium item lookup (e.g., "j'ai l'alligator ?", "j'ai la Banshee ?")
    comp_hits = []
    if not is_generic_plan and len(tokens) >= 1:
        for g in (report.get('compendium') or []):
            for e in (g.get('entries') or []):
                lbl = e.get('label') or ''
                ln = _norm(lbl)
                if not ln:
                    continue
                sc = sum(_tok_match(t, ln, set(ln.split())) for t in tokens if len(t) >= 3 and t not in {'animal', 'vehicule', 'arme', 'compendium', 'trouver'})
                if sc >= 6:
                    comp_hits.append((sc, g.get('labelFr') or g.get('group'), e))
        comp_hits.sort(key=lambda x: -x[0])

    # Search 5,797 map pins when asking where OR when tokens match a map place!
    map_hits = _search_map_pins(tokens, pos, limit=4) if not is_generic_plan else []

    # Decide best specific entity match!
    best_ch_sc = m_ch[0][0] if m_ch else 0
    best_tr_sc = m_tr[0][0] if m_tr else 0
    best_comp_sc = comp_hits[0][0] if comp_hits else 0

    if asking_where and map_hits:
        lines = ["🗺️ **Emplacements les plus proches trouvés sur la Carte de Leonida :**"]
        for p, dist in map_hits[:4]:
            dtxt = f" — à **`{int(dist):,} m`** de toi" if dist is not None else ""
            lines.append(f"• **{p['title']}** ({p['catFr']}){dtxt} (`X:{int(p['x'])}, Y:{int(p['y'])}`)")
        top_p = map_hits[0][0]
        actions = [
            {'label': f"🎯 Zoomer sur {top_p['title'][:26]}", 'type': 'map_xy', 'x': top_p['x'], 'y': top_p['y'], 'cat': top_p['catId'], 'title': top_p['title']},
            {'label': f"📍 Tous les {top_p['catFr']}", 'type': 'map_cat', 'cat': top_p['catId']},
        ]
        return '\n'.join(lines), actions

    if best_ch_sc >= max(10, best_tr_sc, best_comp_sc):
        out = ["🎯 **Défi(s) correspondant(s) dans ta sauvegarde PS5 :**"]
        for _, c in m_ch[:3]:
            st = '✅ Terminé' if c['done'] else f"⏳ `{c['value']}/{c['target']}` ({c['percent']:.0f} %)"
            out.append(f"• **{c['titleFr']}** ({c['catFr']}) — {st}\n  Objectif : {c['objectiveFr']}\n  💡 Astuce : {c['tipFr']}")
        actions.append({'label': '🎯 Onglet Défis & Guides', 'type': 'tab', 'tab': 'challenges'})
        if any(w in _norm(' '.join(c['objectiveFr'] + ' ' + c['tipFr'] for _, c in m_ch)) for w in ('min', 'sec', 'chrono', 'temps')):
            actions.append({'label': '⏱️ Ouvrir le Chrono', 'type': 'timer'})
        return '\n'.join(out), actions

    if best_tr_sc >= max(10, best_comp_sc):
        out = ["🏆 **Trophée(s) correspondant(s) :**"]
        for _, t in m_tr[:3]:
            st = '✅ Débloqué' if t['done'] else f"⏳ {t['percent']:.0f} %"
            out.append(f"• **{t['titleFr']}** [{t['grade']}] — {st}\n  Condition : {t['howFr']}" + (f"\n  💡 {t['tipFr']}" if t['tipFr'] else ""))
        actions.append({'label': '🏅 QG Platine', 'type': 'tab', 'tab': 'trophies'})
        return '\n'.join(out), actions

    if best_comp_sc >= 6 and not any(w in tok_set for w in ('defi', 'trophee', 'platine', 'argent')):
        out = ["📘 **Trouvé dans ton Compendium (ta save PS5) :**"]
        for _, g_lbl, e in comp_hits[:5]:
            out.append(f"• **{e['label']}** ({g_lbl}) — {'✅ Déjà découvert !' if e.get('discovered') else '❌ Pas encore découvert'}")
        actions.append({'label': '🃏 Ouvrir Compendiums', 'type': 'tab', 'tab': 'collectibles'})
        return '\n'.join(out), actions

    # 14. Nearest collectible / GPS query
    if any(w in q_norm for w in ('proche de moi', 'plus proche', 'a cote', 'autour de moi', 'position', 'gps', 'itineraire', 'tournee')) and 'defi' not in tok_set:
        pos_txt = f" (`X={pos['x']:.0f}, Y={pos['y']:.0f}`)" if pos else ""
        return (
            f"🗺️ **Navigation GPS depuis ta position{pos_txt} :**\n"
            "• **🎯 Point le plus proche** zoome immédiatement sur le collectible non fait le plus près de ton perso.\n"
            "• **🧭 Tournée optimisée (`R`)** trace le chemin le plus court entre les 10 prochains objectifs non ramassés !",
            [{'label': '🎯 Point le plus proche', 'type': 'map_nearest'}, {'label': '🧭 Lancer Tournée (10)', 'type': 'map_tour'}],
        )

    # 15. Platinum / Trophies overview
    if any(w in tok_set for w in ('platine', 'trophee')):
        todo_tr = [t for t in tr_all if not t['done']]
        done_cnt = len(tr_all) - len(todo_tr)
        closest = sorted(todo_tr, key=lambda t: (-t['percent'], t['grade'] == 'gold'))[:5]
        out = [f"🏆 **Ton avancement Platine :** `{done_cnt}/{len(tr_all)}` trophées détectés dans ta save (`{len(todo_tr)}` restants)."]
        if closest:
            out.append("\n**Les plus rapides / proches à débloquer :**")
            for t in closest:
                out.append(f"• **{t['titleFr']}** [{t['grade']}] ({t['percent']:.0f} %) — {t['howFr']}")
        out.append("\n⚡ **4 trophées en 5 min :** Jet à VCIA, Tank à Mile Zero Air Station, Banshee bleue en concession, Apple Martini au rooftop de l’Ocean View.")
        return '\n'.join(out), [{'label': '🏅 Ouvrir le QG Platine', 'type': 'tab', 'tab': 'trophies'}]

    # 16. Specific 100% category check (cards, gangs, hoops, stunts, animals, vehicles, weapons, etc.)
    for ck_key, kws in CATEGORY_KEYWORDS:
        if any(k in q_norm or k in tok_set for k in kws):
            ans, acts = _category_report_answer(ck_key, report)
            if ans:
                return ans, acts

    # 17. Money / Cash
    if any(w in tok_set for w in ('argent', 'riche', 'banque', 'butin')):
        bank_bal = next((b.get('value', 0) for b in (meta.get('balances') or []) if b.get('kind') == 'bank'), 0)
        sav_bal = next((b.get('value', 0) for b in (meta.get('balances') or []) if b.get('kind') == 'savings'), 0)
        extra = ""
        if bank_bal < 1500000 and (bank_bal + sav_bal) >= 1500000:
            extra = f"\n⚡ **Bon plan immédiat :** tu as **${int(sav_bal):,}** en épargne familiale ! Transfère-les sur ton compte BuckMe pour dépasser **$1 500 000** et valider le défi *Petit magot* en 10 secondes !"
        return (
            f"💰 **Tes finances actuelles :**\n"
            f"• Total combiné : **${total_money:,}**\n"
            + (f"• Détail : {mon_detail}\n" if mon_detail else "")
            + extra
            + "\n💡 Pour farm du cash + du 100 % en même temps : **Braquages de banques**, **Coffres-forts**, **Recel** et vente de briques de cocaïne à **Tyrone ($1 600/u)**.",
            [{'label': '🔫 Braquages & Gangs', 'type': 'tab', 'tab': 'crime'}],
        )

    # 18. Challenges overview
    if any(w in tok_set for w in ('defi', 'challenge')):
        ch_todo = [c for c in ch_all if not c['done']]
        ch_done = (report.get('challenges') or {}).get('done', len(ch_all) - len(ch_todo))
        need_for_100 = max(0, 70 - ch_done)
        closest = sorted(ch_todo, key=lambda c: -c['percent'])[:5]
        out = [f"🎯 **Défis :** `{ch_done}/80` terminés (`{need_for_100}` encore requis pour les **70/80** du 100 % !)."]
        if closest:
            out.append("\n**Tes 5 défis les plus proches d'être validés :**")
            for c in closest:
                out.append(f"• **{c['titleFr']}** ({c['catFr']} • `{c['value']}/{c['target']}`, {c['percent']:.0f} %) — {c['tipFr'] or c['objectiveFr']}")
        return '\n'.join(out), [{'label': '🎯 Voir tous les Défis', 'type': 'tab', 'tab': 'challenges'}, {'label': '⏱️ Chrono Défis', 'type': 'timer'}]

    # 19. Map pin match fallback (even if user didn't say "où trouver", e.g., "Ocean View", "VCIA", "Fleeca")
    if map_hits and not is_generic_plan:
        lines = ["📍 **Lieu(x) correspondant(s) sur la Carte de Leonida :**"]
        for p, dist in map_hits[:4]:
            dtxt = f" — à **`{int(dist):,} m`**" if dist is not None else ""
            lines.append(f"• **{p['title']}** ({p['catFr']}){dtxt}")
        top_p = map_hits[0][0]
        return '\n'.join(lines), [
            {'label': f"🎯 Zoomer sur {top_p['title'][:26]}", 'type': 'map_xy', 'x': top_p['x'], 'y': top_p['y'], 'cat': top_p['catId'], 'title': top_p['title']},
        ]

    # 20. Explicit "que faire maintenant / plan / progression" -> Smart Action Plan!
    if is_generic_plan or any(w in q_norm for w in ('ou jen suis', 'progression', 'pourcentage', 'resume', 'bilan', 'priorite', '100', 'conseil', 'astuce')):
        todo_lines = [l for l in ck_lines if not l.get('done')]
        almost_done = sorted(todo_lines, key=lambda l: -(l.get('percent') or 0))[:4]
        ch_todo = [c for c in ch_all if not c['done']]
        ch_closest = sorted(ch_todo, key=lambda c: -c['percent'])[:3]
        out = [
            f"🚀 **Plan d'action personnalisé — Tu es à `{float(meta.get('overallStored') or 0):.2f} %` ({meta.get('completeLines',0)}/{meta.get('totalLines',35)} catégories 100 %)**\n",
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
        return '\n'.join(out), [
            {'label': '🗺️ Point le plus proche', 'type': 'map_nearest'},
            {'label': '⚡ Session Express', 'type': 'tab', 'tab': 'hub'},
            {'label': '🏅 QG Platine', 'type': 'tab', 'tab': 'trophies'},
        ]

    # 21. Honest fallback when question is open-ended / outside deterministic save data (NO MORE STUPID UNRELATED PLAN!)
    return (
        f"🤔 Je n’ai pas trouvé de donnée directe dans ta sauvegarde PS5 pour **« {question.strip()[:80]} »**.\n\n"
        "**Comment obtenir une réponse précise :**\n"
        "• Précise un **nom de défi, trophée, code de triche, set de cartes, mission, animal, arme ou lieu** (ex. *« où trouver les météorites »*, *« quels sets de cartes me manquent »*, *« code tank Rhino »*, *« mes quartiers dans le brouillard »*).\n"
        "• Ou active une **vraie IA conversationnelle locale gratuite (Ollama)** dans **⚙️ Options → Coach IA** (`ollama run qwen2.5:3b`) pour poser n’importe quelle question libre en français !",
        [
            {'label': '🎯 Que faire maintenant ?', 'type': 'ask', 'q': 'Que dois-je faire maintenant pour monter vite au 100 % ?'},
            {'label': '🔎 Recherche globale (Ctrl+K)', 'type': 'palette'},
            {'label': '⚙️ Connecter vraie IA locale (Ollama)', 'type': 'open_settings'},
        ],
    )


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
    """Hybrid Coach v2: uses local Ollama/LM Studio with full save+map RAG when available, else smart built-in NLU engine."""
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

    builtin_text, actions = _builtin_answer(question, report, history=history)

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
                f"You are LeonidaCoach, a smart local GTA VI (PS5) assistant inside LeonidaTracker. Always answer strictly in {lang_label}.\n"
                f"{style_hint}\n"
                "Base your answer strictly on the real save data below (never invent numbers).\n"
                "Key verified GTA VI Platinum facts: only 15/18 card sets are needed (skip Jack of Hearts, Nine1Nine, Legends of Ratface); "
                "L3+R3 Focus Mode highlights indoor collectibles; Rydeme/Paradise Taxi gives fast travel; "
                "real cocaine flamingos have a white beak with a black tip and should be sold to Tyrone ($1,600/brick); "
                "Chapter 1 balcony meditation with Lucia ('Positive Mental Attitude') is the main missable; "
                "cheats disable trophies, but Simplified Combat & Reduced Vehicle Damage do NOT disable trophies; "
                "4 quick trophies: Jet at VCIA, Tank at Mile Zero Air Station, Blue Banshee at dealership, Apple Martini at Ocean View rooftop.\n"
                + (f"User extra instructions: {extra_prompt}\n" if extra_prompt else "")
                + f"\n--- REAL PLAYER SAVE DATA ---\n{rag}\n--- END DATA ---"
            )
            msgs = []
            for m in history[-6:]:
                role = m.get('role')
                content = str(m.get('content') or '').strip()
                if role in ('user', 'assistant') and content:
                    msgs.append({'role': role, 'content': content[:900]})
            msgs.append({'role': 'user', 'content': question})

            try:
                if use_engine == 'ollama':
                    ans = _ask_ollama(ollama_url, use_model, system_prompt, msgs, temperature, max_tokens)
                else:
                    ans = _ask_lmstudio(lmstudio_url, use_model, system_prompt, msgs, temperature, max_tokens)
                if ans:
                    return {
                        'ok': True,
                        'engine': use_engine,
                        'model': use_model,
                        'answer': ans,
                        'actions': actions,
                    }
            except Exception as e:
                return {
                    'ok': True,
                    'engine': 'builtin',
                    'model': 'Moteur Expert Leonida v2 (secours)',
                    'warning': f'Erreur {use_engine} ({e}) — réponse instantanée via le moteur intégré.',
                    'answer': builtin_text,
                    'actions': actions,
                }

    return {
        'ok': True,
        'engine': 'builtin',
        'model': 'Moteur Expert Leonida v2 (save + 5 797 lieux)',
        'answer': builtin_text,
        'actions': actions,
    }
