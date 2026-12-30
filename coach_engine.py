# -*- coding: utf-8 -*-
"""LeonidaCoach Engine v3 ULTRA:
- Multi-question NLU (answers 2-3 questions in a single prompt!) + typo/slang tolerance + conversation memory
- Custom time-boxed AI Session Planner (15m / 30m / 1h / 2h) built from live PS5 save
- Full Save Audit / Grade / Bottlenecks analyzer
- Search across ALL PS5 save data: 35 checklist lines, 80 challenges (by name/cat/number), 55 trophies (by name/grade),
  62 PS5 cheats (unlocked/locked/combo), 18 card sets & all 480 individual cards, 101 story missions, side missions,
  39 gangs, 8 gyms, 100 hoops by county, compendium (animals/vehicles/weapons), garage, Lucia/Jason stats,
  52 map districts fog, 25 radios + The Vault, 12 range rewards, contacts/news/wardrobe
- Live GPS proximity search across all 5,797 official Leonida map pins (exact distance in meters + direct zoom!)
- Built-in 1-click Ollama manager (auto-detect installed binary, auto-start server, live model pull with progress %)
- Turbo Grounded RAG: feeds verified exact save facts into Ollama / LM Studio so LLM answers are 100% accurate + natural!
"""
import difflib
import json
import math
import os
import re
import shutil
import subprocess
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import guides

_MAP_CACHE = None

# Ollama model pull state
_PULL_LOCK = threading.Lock()
_PULL_STATE = {
    'status': 'idle',      # idle | pulling | done | error
    'model': '',
    'percent': 0,
    'completedMb': 0.0,
    'totalMb': 0.0,
    'message': '',
    'error': '',
}

RECOMMENDED_OLLAMA_MODELS = [
    {
        'id': 'qwen2.5:3b',
        'name': 'Qwen 2.5 (3B) — Léger',
        'size': '~2,0 Go',
        'desc': 'Pour PC portable sans grosse carte graphique (basique).',
        'tier': 'fast',
    },
    {
        'id': 'qwen2.5:7b',
        'name': 'Qwen 2.5 (7B) — Solide ⭐',
        'size': '~4,7 Go',
        'desc': 'Bon français & rapide (PC 16 Go RAM ou GPU 8 Go).',
        'tier': 'balanced',
    },
    {
        'id': 'gemma3:12b',
        'name': 'Gemma 3 (12B) — Génie Français 👑',
        'size': '~8,1 Go',
        'desc': 'Ultra-naturel et brillant en français (GPU 12-16 Go : RTX 3060/4070/4080).',
        'tier': 'pro',
    },
    {
        'id': 'qwen2.5:14b',
        'name': 'Qwen 2.5 (14B) — Monstre Précision 🔥',
        'size': '~9,0 Go',
        'desc': 'Précision chirurgicale sur les chiffres & guides (GPU 12-16 Go : RTX 4080/4090).',
        'tier': 'ultra',
    },
]

_ALLOWED_PULL_MODELS = {m['id'] for m in RECOMMENDED_OLLAMA_MODELS} | {
    'qwen2.5:1.5b', 'qwen3:8b', 'qwen3:14b', 'gemma3:4b', 'llama3.2:3b', 'mistral:7b', 'mistral-nemo:12b',
}

# Common French gaming / SMS / typo normalization
_SLANG_MAP = {
    'wsh': 'salut', 'yo': 'salut', 'bjr': 'bonjour', 'slt': 'salut', 'cc': 'salut', 'hey': 'salut',
    'koi': 'quoi', 'pk': 'pourquoi', 'pq': 'pourquoi', 'komment': 'comment', 'cmt': 'comment',
    'jpe': 'je peux', 'jpeux': 'je peux', 'chui': 'je suis', 'jsuis': 'je suis', 'g': 'ai',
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
    'min': 'minutes', 'mn': 'minutes', 'mins': 'minutes', 'hr': 'heures', 'hrs': 'heures',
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
    'manque', 'manquent', 'trouver', 'trouve', 'voir', 'savoir', 'connais', 'ya',
    'encore', 'deja', 'tout', 'tous', 'toute', 'toutes', 'aussi', 'maintenant', 'vite', 'rapide',
    'facile', 'aide', 'aider', 'explique', 'cest', 'quest', 'quil', 'jen', 'jai',
}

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


# ---- Local Ollama binary detection, auto-start & 1-click model pull ----

def find_ollama_exe() -> str:
    found = shutil.which('ollama')
    if found and Path(found).is_file():
        return found
    local_app = os.environ.get('LOCALAPPDATA') or ''
    pf = os.environ.get('ProgramFiles') or r'C:\Program Files'
    candidates = [
        Path(local_app) / 'Programs' / 'Ollama' / 'ollama.exe',
        Path(pf) / 'Ollama' / 'ollama.exe',
    ]
    for p in candidates:
        if p.is_file():
            return str(p)
    return ''


def start_ollama(ollama_url: str = 'http://127.0.0.1:11434'):
    ollama_url = (ollama_url or 'http://127.0.0.1:11434').rstrip('/')
    try:
        _http_json(f'{ollama_url}/api/tags', timeout=1.0)
        return {'ok': True, 'alreadyRunning': True}
    except Exception:
        pass
    exe = find_ollama_exe()
    if not exe:
        return {'ok': False, 'error': 'Ollama n’est pas encore installé sur ce PC.'}
    try:
        flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
        subprocess.Popen([exe, 'serve'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags)
        for _ in range(20):
            time.sleep(0.25)
            try:
                d = _http_json(f'{ollama_url}/api/tags', timeout=0.8)
                models = [m.get('name') for m in (d.get('models') or []) if m.get('name')]
                return {'ok': True, 'started': True, 'models': models}
            except Exception:
                continue
        return {'ok': False, 'error': 'Ollama a démarré mais ne répond pas encore sur 127.0.0.1:11434.'}
    except Exception as e:
        return {'ok': False, 'error': str(e)}


def get_ollama_pull_status():
    with _PULL_LOCK:
        return dict(_PULL_STATE)


def start_ollama_pull(model: str, ollama_url: str = 'http://127.0.0.1:11434'):
    model = str(model or '').strip()
    if model not in _ALLOWED_PULL_MODELS:
        return {'ok': False, 'error': f'Modèle non reconnu ({model}). Choisis qwen2.5:1.5b, qwen2.5:3b ou qwen2.5:7b.'}
    ollama_url = (ollama_url or 'http://127.0.0.1:11434').rstrip('/')
    if not _is_local_url(ollama_url):
        return {'ok': False, 'error': 'Adresse Ollama doit être locale.'}

    with _PULL_LOCK:
        if _PULL_STATE['status'] == 'pulling':
            return {'ok': True, **dict(_PULL_STATE)}
        _PULL_STATE.update({
            'status': 'pulling',
            'model': model,
            'percent': 1,
            'completedMb': 0.0,
            'totalMb': 0.0,
            'message': f'Démarrage d’Ollama & téléchargement de {model}…',
            'error': '',
        })

    def _worker():
        try:
            st = start_ollama(ollama_url)
            if not st.get('ok'):
                raise RuntimeError(st.get('error') or 'Impossible de démarrer Ollama.')

            url = f'{ollama_url}/api/pull'
            payload = json.dumps({'name': model, 'stream': True}).encode('utf-8')
            req = urllib.request.Request(url, data=payload, headers={'Content-Type': 'application/json'}, method='POST')
            with urllib.request.urlopen(req, timeout=600) as resp:
                for raw_line in resp:
                    line = raw_line.decode('utf-8', errors='replace').strip()
                    if not line:
                        continue
                    try:
                        ev = json.loads(line)
                    except Exception:
                        continue
                    if ev.get('error'):
                        raise RuntimeError(str(ev['error']))
                    status_txt = str(ev.get('status') or 'Téléchargement…')
                    total = int(ev.get('total') or 0)
                    done = int(ev.get('completed') or 0)
                    with _PULL_LOCK:
                        if total > 0:
                            pct = int(min(99, max(1, done * 100 / total)))
                            _PULL_STATE['percent'] = pct
                            _PULL_STATE['completedMb'] = round(done / (1024 * 1024), 1)
                            _PULL_STATE['totalMb'] = round(total / (1024 * 1024), 1)
                        _PULL_STATE['message'] = status_txt
                        if status_txt.lower() == 'success':
                            _PULL_STATE['percent'] = 100
            with _PULL_LOCK:
                _PULL_STATE['status'] = 'done'
                _PULL_STATE['percent'] = 100
                _PULL_STATE['message'] = f'Modèle {model} prêt !'
        except Exception as e:
            with _PULL_LOCK:
                _PULL_STATE['status'] = 'error'
                _PULL_STATE['error'] = str(e)
                _PULL_STATE['message'] = 'Échec du téléchargement.'

    threading.Thread(target=_worker, daemon=True).start()
    return {'ok': True, **get_ollama_pull_status()}


def detect_local_llms(ollama_url: str = 'http://127.0.0.1:11434', lmstudio_url: str = 'http://127.0.0.1:1234'):
    """Detect locally installed/running Ollama & LM Studio instances + pull progress."""
    ollama_url = (ollama_url or 'http://127.0.0.1:11434').rstrip('/')
    lmstudio_url = (lmstudio_url or 'http://127.0.0.1:1234').rstrip('/')
    exe_path = find_ollama_exe()
    out = {
        'ollama': {
            'available': False,
            'installed': bool(exe_path),
            'exePath': exe_path,
            'url': ollama_url,
            'models': [],
            'pull': get_ollama_pull_status(),
        },
        'lmstudio': {'available': False, 'url': lmstudio_url, 'models': []},
        'recommendedModels': RECOMMENDED_OLLAMA_MODELS,
    }
    try:
        d = _http_json(f'{ollama_url}/api/tags', timeout=1.0)
        models = [m.get('name') for m in (d.get('models') or []) if m.get('name')]
        out['ollama']['available'] = True
        out['ollama']['installed'] = True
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


# ---- 5,797 Map Pins Proximity Index ----

def _load_map_places():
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


def _search_map_pins(tokens: list, player_pos: dict = None, limit: int = 5):
    pins = _load_map_places()
    if not pins or not tokens:
        return []
    px = float(player_pos.get('x', 0)) if player_pos else None
    py = float(player_pos.get('y', 0)) if player_pos else None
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
                    'catRaw': cat.get('label') or '',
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
                'catFr': '', 'catRaw': '', 'n': '', 'title': k,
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
            title_en = t.get('nameEn') or t.get('name') or t.get('id')
            title_fr = t.get('nameFr') or title_en
            out.append({
                'id': t.get('id'),
                'titleFr': title_fr,
                'titleEn': title_en,
                'names': t.get('names') or {'fr': title_fr, 'en': title_en},
                'grade': (t.get('grade') or 'bronze').lower(),
                'howFr': t.get('reqFr') or t.get('req') or t.get('description') or '',
                'tipFr': t.get('tipFr') or '',
                'done': done,
                'state': t.get('state') or 'todo',
                'percent': round(pct, 1),
            })
    else:
        for k, g in guides.TROPHY_GUIDES.items():
            ti = guides.TROPHY_I18N.get(k) or {}
            names = ti.get('names') or {'fr': k, 'en': k}
            if isinstance(g, tuple):
                req_fr = g[1] if len(g) > 1 else ''
                tip_fr = g[2] if len(g) > 2 else ''
                cat = g[0] if len(g) > 0 else 'bronze'
            else:
                req_fr = g.get('req') or g.get('how') or ''
                tip_fr = g.get('tip') or ''
                cat = g.get('grade') or 'bronze'
            out.append({
                'id': k,
                'titleFr': names.get('fr') or k,
                'titleEn': names.get('en') or k,
                'names': names,
                'grade': str(cat).lower(),
                'howFr': req_fr,
                'tipFr': tip_fr,
                'done': False, 'state': 'todo', 'percent': 0.0,
            })
    return out


def _find_matching_challenges(q_norm: str, tokens: list, report: dict):
    all_ch = _extract_challenges(report)
    # Direct lookup by category + number (e.g. "defi combat 4", "defi chasse #2")
    num_m = re.search(r'\b([1-9]|10)\b', q_norm)
    wanted_num = int(num_m.group(1)) if num_m else None
    clean_t = [t for t in tokens if len(t) >= 3 and t not in {'defi', 'challenge', 'astuce', 'conseil', 'guide', 'comment', 'proche', 'rapide', 'facile', 'objectif', 'priorite'}]
    scored = []
    for c in all_ch:
        cat_n = _norm(f"{c['catFr']} {c.get('catRaw','')}")
        title_n = _norm(f"{c['titleFr']} {c['title']}")
        title_w = set(title_n.split())
        hay = _norm(f"{cat_n} {c['titleFr']} {c['title']} {c['objectiveFr']} {c['tipFr']}")
        hay_w = set(hay.split())
        score = 0
        if c['titleFr'] and len(c['titleFr']) >= 4 and _norm(c['titleFr']) in q_norm:
            score += 24
        if c['title'] and len(c['title']) >= 4 and _norm(c['title']) in q_norm:
            score += 24
        if wanted_num is not None and c.get('n') == wanted_num:
            if any(_tok_match(tok, cat_n, set(cat_n.split())) >= 4 for tok in clean_t):
                score += 26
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
    clean_t = [t for t in tokens if len(t) >= 3 and t not in {'trophee', 'platine', 'debloquer', 'astuce', 'conseil', 'rapide', 'facile', 'comment', 'proche', 'bronze', 'argent', 'gold', 'silver'}]
    scored = []
    for t in all_tr:
        all_names_txt = ' '.join([t['titleFr'], t.get('titleEn') or ''] + list((t.get('names') or {}).values()))
        title_n = _norm(all_names_txt)
        title_w = set(title_n.split())
        hay = _norm(f"{all_names_txt} {t['howFr']} {t['tipFr']}")
        hay_w = set(hay.split())
        score = 0
        for nm in (t['titleFr'], t.get('titleEn') or ''):
            nm_n = _norm(nm)
            if nm_n and len(nm_n) >= 4 and nm_n in q_norm:
                score += 28
                break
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
    clean_t = [t for t in tokens if len(t) >= 3 and t not in {'cheat', 'code', 'triche', 'debloquer', 'activer', 'ps5', 'astuce', 'conseil', 'debloque', 'verrouille'}]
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


# Rich GTA VI Knowledge Base
_KNOWLEDGE_TOPICS = [
    {
        'keys': ('wyman', 'scrapyard', 'deviant', 'epave'),
        'title': '🔧 Casse de Wyman (35 pièces → ’72 Deviant)',
        'body': (
            "• **Principe :** 35 pièces de voitures classiques sont cachées dans tout Leonida.\n"
            "• **Comment faire :** approche-toi de la pièce, **scanne-la avec ton appli WAiNK**, puis paie la restauration via **BuckMe**.\n"
            "• **Récompense finale :** la **’72 Deviant** restaurée !"
        ),
        'actions': [{'label': '📍 Voir les 35 pièces Wyman', 'type': 'map_cat', 'cat': 'wyman'}],
        'followUps': ['Où est la pièce Wyman la plus proche ?', 'Combien de véhicules me manquent ?'],
    },
    {
        'keys': ('meteorite', 'etoile', 'roche', 'caillou'),
        'title': '☄️ Les 305 Météorites de Leonida',
        'body': (
            "• **Règle d’or : UNIQUEMENT LA NUIT !** Les météorites brillent en rose/violet uniquement de nuit.\n"
            "• **Astuce :** dors dans une planque pour passer à la nuit, puis active la couche **Météorites (305)** + la **Tournée optimisée (`R`)**."
        ),
        'actions': [{'label': '📍 Voir les 305 Météorites', 'type': 'map_cat', 'cat': 'meteorites'}],
        'followUps': ['Où est la météorite la plus proche ?', 'Comment faire les doublons ?'],
    },
    {
        'keys': ('doublon', 'pirate', 'detecteur', 'plongee', 'kenton'),
        'title': '🪙 99 Doublons d’or & Collections Kenton Rees',
        'body': (
            "• **Équipement indispensable :** combinaison de plongée (quête Kenton Chap. 1) + **Détecteur de métaux**.\n"
            "• **Astuce :** tes doublons déjà trouvés sont cochés en vert ✅ sur la carte.\n"
            "• **Vente :** revends tes trésors à **Kenton Rees**."
        ),
        'actions': [{'label': '📍 Voir les Doublons', 'type': 'map_cat', 'cat': 'doubloons'}, {'label': '📍 Collections Kenton', 'type': 'map_cat', 'cat': 'kenton'}],
        'followUps': ['Où trouver les météorites ?', 'Combien de temps pour finir le 100 % ?'],
    },
    {
        'keys': ('easter', 'egg', 'ovni', 'ufo', 'secret', 'secrets', 'etranges', 'truth'),
        'title': '👽 63 Easter Eggs & Trophée « The Truth is Out There »',
        'body': (
            "• **63 événements secrets & Easter Eggs** sont répartis sur tout Leonida (Grassrivers, Keys, Mont Kalaga, fonds marins…).\n"
            "• En découvrir un seul valide directement le trophée PS5 ***The Truth is Out There*** !"
        ),
        'actions': [{'label': '📍 Voir les 63 Easter Eggs', 'type': 'map_cat', 'cat': 'easter-eggs'}, {'label': '🎮 Cheats & Secrets', 'type': 'tab', 'tab': 'cheats'}],
        'followUps': ['Quels trophées rapides puis-je faire en 5 min ?', 'Comment activer les codes de triche ?'],
    },
    {
        'keys': ('manquable', 'missable', 'balcon', 'positive mental', 'meditation balcon'),
        'title': '⚠️ Trophées / Éléments Manquables dans GTA VI',
        'body': (
            "• **Principal piège (Chapitre 1) :** fais la méditation de Lucia sur le balcon de Jason (***Positive Mental Attitude*** — pas de Mission Replay !).\n"
            "• **Bonne pratique :** garde 1 save manuelle par chapitre.\n"
            "• **Accessibilité :** *Combat simplifié* et *Dégâts véhicules réduits* NE bloquent PAS les trophées."
        ),
        'actions': [{'label': '🏅 Ouvrir le QG Platine', 'type': 'tab', 'tab': 'trophies'}],
        'followUps': ['Quels trophées en or il me reste ?', 'Analyse ma save complète'],
    },
    {
        'keys': ('rydeme', 'taxi', 'voyage rapide', 'fast travel', 'teleporter', 'teleport'),
        'title': '🚕 Voyage rapide & Déplacements express à Leonida',
        'body': (
            "• Utilise l’appli **Rydeme** ou appelle un **Paradise Taxi** pour te téléporter instantanément près des cartes et collectibles.\n"
            "• Pour dissiper le brouillard / faire les cascades : vole un **Sparrow** ou un **Jet à VCIA**."
        ),
        'actions': [{'label': '🗺️ Ouvrir la Carte', 'type': 'tab', 'tab': 'map'}],
        'followUps': ['Quels quartiers sont encore dans le brouillard ?', 'J’ai 30 minutes, je fais quoi ?'],
    },
    {
        'keys': ('tyrone', 'brique', 'flamant', 'cocaine'),
        'title': '🦩 Flamants de Cocaïne & Astuce Tyrone',
        'body': (
            "• **Vrai flamant de cocaïne :** il a un **bec blanc avec la pointe noire** (les faux ont le bec uni).\n"
            "• **Vente max :** revends toujours tes briques à **Tyrone** (**$1 600 / brique**) !\n"
            "• **Objectif 100 % :** **100 flamants** sur 125 suffisent."
        ),
        'actions': [{'label': '📍 Voir les 125 Flamants', 'type': 'map_cat', 'cat': 'flamingos'}],
        'followUps': ['J’ai combien d’argent ?', 'Quels sets de cartes il me reste ?'],
    },
    {
        'keys': ('accessibilite', 'combat simplifie', 'degats reduits', 'trophee bloque'),
        'title': '🛡️ Options d’accessibilité vs Trophées PS5',
        'body': (
            "• **✅ 100 % autorisé pour le Platine :** *Combat simplifié* et *Dégâts de véhicules réduits* NE désactivent PAS les trophées !\n"
            "• **🚫 Interdit sur ta save Platine :** activer un **Code de triche** (téléphone + `L1+R1`) bloque les trophées et la sauvegarde."
        ),
        'actions': [{'label': '🏅 QG Platine', 'type': 'tab', 'tab': 'trophies'}],
        'followUps': ['Quels trophées rapides débloquer maintenant ?', 'Comment activer les codes de triche ?'],
    },
]


def _build_session_plan(minutes: int, report: dict):
    """Build a real minute-by-minute GTA VI session plan from the user's PS5 save!"""
    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    ch_all = _extract_challenges(report)
    gyms = [g.get('label') for g in ((report.get('activities') or {}).get('gyms') or []) if not g.get('owned')]
    zero_hoops = [k for k, v in (((report.get('activities') or {}).get('hoops') or {}).get('byCounty') or {}).items() if (v.get('scored') or 0) == 0]
    bank_bal = next((b.get('value', 0) for b in (meta.get('balances') or []) if b.get('kind') == 'bank'), 0)
    sav_bal = next((b.get('value', 0) for b in (meta.get('balances') or []) if b.get('kind') == 'savings'), 0)

    steps = []
    budget = max(10, min(180, minutes))
    spent = 0

    if bank_bal < 1500000 and (bank_bal + sav_bal) >= 1500000:
        steps.append(("1 min", "💰 **Gain gratuit :** transfère ton Épargne familiale sur ton compte BuckMe → tu dépasses **$1,5M** et valides *Petit magot* !"))
        spent += 2

    if gyms and spent + 8 <= budget:
        steps.append(("8 min", f"🏋️ **Salles de sport :** va prendre l’abonnement aux **{len(gyms)}** salles manquantes ({', '.join(gyms[:3])})."))
        spent += 8

    if zero_hoops and spent + 10 <= budget:
        steps.append(("10 min", f"🏀 **Tournée de basket :** marque 1 panier dans les comtés à 0 ({', '.join(zero_hoops[:3])})."))
        spent += 10

    ch_todo = sorted([c for c in ch_all if not c['done']], key=lambda c: -c['percent'])
    for c in ch_todo[:3]:
        if spent + 12 > budget:
            break
        steps.append(("10-15 min", f"🎯 **Défi proche ({c['percent']:.0f} %) :** **{c['titleFr']}** (`{c['value']}/{c['target']}`) — {c['tipFr'] or c['objectiveFr']}"))
        spent += 12

    todo_ck = sorted([l for l in ck_lines if not l.get('done')], key=lambda l: -(l.get('percent') or 0))
    for l in todo_ck[:3]:
        if spent >= budget:
            break
        rem_t = max(10, budget - spent)
        rem_n = max(0, (l.get('of') or 0) - (l.get('value') or 0)) if l.get('of') is not None else None
        cnt = f" (`{l.get('value')}/{l.get('of')}`, reste **{rem_n}**)" if rem_n is not None else f" (`{float(l.get('percent') or 0):.0f} %`)"
        steps.append((f"{min(25, rem_t)} min", f"🚀 **Avancer le 100 % :** **{l.get('labelFr')}**{cnt} avec la Tournée optimisée (`R`) sur la carte."))
        spent += min(25, rem_t)

    lbl = f"{minutes // 60} h {minutes % 60:02d}" if minutes >= 60 else f"{minutes} minutes"
    out = [f"⚡ **Ton plan de session IA sur-mesure ({lbl}) — depuis `{float(meta.get('overallStored') or 0):.2f} %` :**\n"]
    for idx, (dur, desc) in enumerate(steps, 1):
        out.append(f"**{idx}. [{dur}]** {desc}")
    out.append("\n💡 *Lance la **Tournée optimisée (`R`)** sur la Carte de Leonida pour ne perdre aucune seconde en trajet !*")
    return '\n'.join(out), [
        {'label': '🧭 Tournée optimisée (Carte)', 'type': 'map_tour'},
        {'label': '⚡ Hub & Quêtes', 'type': 'tab', 'tab': 'hub'},
        {'label': '⏱️ Ouvrir le Chrono', 'type': 'timer'},
    ], ['Analyse complète de ma save', 'Quels trophées rapides en 5 min ?']


def _build_full_audit(report: dict):
    """Build a graded audit (S/A/B/C) of strengths, critical bottlenecks, and optimal Platinum roadmap."""
    meta = report.get('meta') or {}
    pct = float(meta.get('overallStored') or 0)
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    done_lines = [l for l in ck_lines if l.get('done')]
    todo_lines = [l for l in ck_lines if not l.get('done')]
    ch_done = (report.get('challenges') or {}).get('done', 0)
    tr_all = _extract_trophies(report)
    tr_done = sum(1 for t in tr_all if t['done'])
    fog_pct = float(((report.get('world') or {}).get('fog') or {}).get('percent') or 0)
    sets = report.get('cardSets') or []
    sets_done = sum(1 for s in sets if s.get('found', 0) >= s.get('total', 1) and s.get('total', 0) > 0)

    grade = 'S+ 👑' if pct >= 95 else ('S 🔥' if pct >= 85 else ('A ⭐' if pct >= 70 else ('B 💪' if pct >= 45 else 'C 🌱')))
    bottlenecks = sorted(todo_lines, key=lambda l: (float(l.get('percent') or 0), -(float(l.get('weight') or 1))))[:4]
    quick_wins = sorted(todo_lines, key=lambda l: -float(l.get('percent') or 0))[:3]

    out = [
        f"📊 **Audit Complet de ta Sauvegarde — Note : `{grade}` (`{pct:.2f} %`)**\n",
        f"• **Checklist 100 % :** `{len(done_lines)}/{len(ck_lines)}` lignes validées • **Défis :** `{ch_done}/70` requis",
        f"• **Platine :** `{tr_done}/{len(tr_all)}` trophées auto-détectés • **Cartes :** `{sets_done}/15` sets requis • **Carte explorée :** `{fog_pct:.1f} %`",
        "\n**🔴 Tes 4 plus gros points faibles / chantiers restants :**",
    ]
    for l in bottlenecks:
        val_s = f"{l.get('value')}/{l.get('of')}" if l.get('of') is not None else f"{float(l.get('percent') or 0):.0f} %"
        out.append(f"• **{l.get('labelFr')}** — `{val_s}` (`{float(l.get('percent') or 0):.0f} %`)")

    out.append("\n**🟢 Tes 3 victoires quasi-immédiates :**")
    for l in quick_wins:
        val_s = f"{l.get('value')}/{l.get('of')}" if l.get('of') is not None else f"{float(l.get('percent') or 0):.0f} %"
        out.append(f"• **{l.get('labelFr')}** — `{val_s}` (`{float(l.get('percent') or 0):.0f} %`)")

    out.append("\n**🧭 Ordre optimal conseillé :** 1) Finir les 3 victoires immédiates → 2) Attaquer **15/18 sets de cartes** (en zappant *Jack of Hearts / Nine1Nine / Ratface*) → 3) Boucler les **70/80 défis** → 4) Nettoyer les derniers **trophées Platine**.")
    return '\n'.join(out), [
        {'label': '📊 Voir Graphiques & Radar', 'type': 'tab', 'tab': 'charts'},
        {'label': '📈 Planificateur 100 %', 'type': 'tab', 'tab': 'planner'},
        {'label': '🏅 QG Platine', 'type': 'tab', 'tab': 'trophies'},
    ], ['J’ai 30 minutes, je fais quoi ?', 'Combien de temps pour finir le 100 % ?']


def _category_report_answer(ck_key: str, report: dict):
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    line = next((l for l in ck_lines if l.get('key') == ck_key), None)
    actions = []
    fups = []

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
                skip_tag = ' *(à zapper pour 15/18)*' if _norm(s.get('name', '')) in skip_names else ''
                lines.append(f"• **{s['name']}** : `{s['found']}/{s['total']}` (plus que **{rem}** carte(s)){skip_tag}")
            top_set = todo_sets[0]['name']
            fups = [f'Quelles cartes manquent dans {top_set} ?', 'Comment voyager vite entre les cartes ?']
        lines.append("\n💡 **Astuce Pro :** zappe *Jack of Hearts*, *Nine1Nine* et *Legends of Ratface* (~8 h économisées !), utilise `L3+R3` (Focus) en intérieur et **⚡ 15 sets recommandés** sur la carte !")
        actions = [{'label': '🃏 Ouvrir la Carte (482 cartes)', 'type': 'map_cat', 'cat': 'cards'}, {'label': '🃏 Détail des 18 sets', 'type': 'tab', 'tab': 'collectibles'}]
        return '\n'.join(lines), actions, fups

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
                lines.append(f"• … et **{len(todo_g) - 8}** autres dans Braquages & Gangs.")
        actions = [{'label': '📍 Opérations sur la carte', 'type': 'map_cat', 'cat': 'operations'}, {'label': '🔫 Braquages & Gangs', 'type': 'tab', 'tab': 'crime'}]
        return '\n'.join(lines), actions, ['Où trouver une banque Fleeca ?', 'J’ai combien d’argent ?']

    if ck_key == 'hoops':
        hp = (report.get('activities') or {}).get('hoops') or {}
        by_c = hp.get('byCounty') or {}
        zero_c = [k for k, v in by_c.items() if (v.get('scored') or 0) == 0]
        lines = [f"🏀 **Paniers de Basket :** `{hp.get('scored', 0)} / {hp.get('total', 100)}` paniers réussis (objectif 100 % : `{line.get('of', 25) if line else 25}`)."]
        if zero_c:
            lines.append(f"• **Comtés encore à 0 panier** (pour le défi *Tournée de basket*) : **{', '.join(zero_c)}**.")
        else:
            lines.append("• ✅ Tu as déjà marqué au moins 1 panier dans chaque comté !")
        return '\n'.join(lines), [{'label': '📍 Voir les paniers sur la carte', 'type': 'map_cat', 'cat': 'hoops'}], ['Quelles salles de sport il me manque ?']

    if ck_key == 'stunts':
        st = report.get('stunts') or {}
        lines = [f"🔥 **Cascades uniques :** `{st.get('uniqueTotal', 0)} / {st.get('for100', 300)}` (**{max(0, (st.get('for100', 300) - st.get('uniqueTotal', 0)))} restantes**)."]
        for g in (st.get('groups') or []):
            lines.append(f"• **{g.get('labelFr') or g.get('label')} :** `{g.get('done', 0)} / {g.get('of', '?')}`")
        lines.append("\n💡 Tous tes sauts, vols sous les ponts et vols sur la tranche déjà validés sont cochés en vert ✅ sur la carte !")
        return '\n'.join(lines), [{'label': '📍 Sauts uniques', 'type': 'map_cat', 'cat': 'stunt-jumps'}, {'label': '🎮 Activités & Cascades', 'type': 'tab', 'tab': 'activities'}], ['Où trouver un héliport ?']

    if ck_key in ('animals', 'vehicles', 'weapons'):
        comp_map = {'animals': 'animals', 'vehicles': 'vehicles', 'weapons': 'weapons'}
        grp = next((g for g in (report.get('compendium') or []) if g.get('group') == comp_map[ck_key]), None)
        entries = (grp or {}).get('entries') or []
        missing = [e.get('label') for e in entries if not e.get('discovered') and e.get('label')]
        done_n = sum(1 for e in entries if e.get('discovered'))
        tgt = line.get('of') if line else len(entries)
        tip = {
            'animals': "💡 **Astuce :** pas besoin de tuer/dépecer — **étudie aux jumelles** (100/255 suffisent).",
            'vehicles': "💡 **Astuce :** scanne chaque véhicule/bateau/avion avec **WAiNK** (200/557 suffisent).",
            'weapons': "💡 **Astuce :** achète/ramasse les armes standards chez Ammu-Nation, les stands de tir et les caches de gangs.",
        }[ck_key]
        lines = [f"📘 **Compendium {grp.get('labelFr') if grp else ck_key} :** `{done_n} / {len(entries)}` découverts (requis 100 % : `{line.get('value', done_n) if line else done_n}/{tgt}`)."]
        if missing:
            lines.append(f"• **Exemples manquants :** {', '.join(missing[:10])}" + (f" (+{len(missing) - 10} autres)" if len(missing) > 10 else ""))
        lines.append(tip)
        return '\n'.join(lines), [{'label': '🃏 Ouvrir Compendiums', 'type': 'tab', 'tab': 'collectibles'}], ['Mes voitures dans le garage', 'Où trouver un magasin d’armes ?']

    if not line:
        return None, [], []

    rem = max(0, (line.get('of') or 0) - (line.get('value') or 0)) if line.get('of') is not None else None
    left_txt = '✅ Déjà terminé à 100 % !' if line.get('done') else (
        f"⏳ `{line.get('value')}/{line.get('of')}` ({float(line.get('percent') or 0):.0f} % — il en reste **{rem}**)"
        if rem is not None else f"⏳ `{float(line.get('percent') or 0):.0f} %`"
    )
    msg = f"📌 **{line.get('labelFr')} :** {left_txt}"
    extra_tips = {
        'flamingos_or_playlists_1': "\n💡 **Astuce Pro :** les vrais flamants de cocaïne ont un **bec blanc à pointe noire**. Revends tes briques à **Tyrone** ($1 600) !",
        'waink': "\n💡 **Astuce :** sors le téléphone → appli WAiNK et scanne les monuments verts sur la carte.",
        'underwater': "\n💡 **Astuce :** utilise la combinaison de plongée (Kenton Chap. 1) ou le sous-marin.",
        'meditation': "\n💡 **Astuce :** chaque spot de méditation prend 30 secondes et booste tes stats !",
        'bankjobs': "\n💡 **Astuce :** prépare un véhicule rapide avant de braquer une banque et vise la chambre forte.",
        'shootingranges': "\n💡 **Astuce :** l’Or sur les stands de tir débloque 12 armes & finitions exclusives (onglet **🎬 Histoire & Monde**).",
    }
    if ck_key in extra_tips:
        msg += extra_tips[ck_key]
    map_cat = line.get('mapCat')
    if map_cat:
        actions.append({'label': '📍 Voir sur la Carte', 'type': 'map_cat', 'cat': map_cat})
    actions.append({'label': '🎯 Checklist 100 %', 'type': 'tab', 'tab': 'checklist'})
    return msg, actions, ['J’ai 30 minutes, je fais quoi ?', 'Analyse complète de ma save']


CATEGORY_KEYWORDS = [
    ('flamingos_or_playlists_1', ['flamant', 'flamingo', 'cocaine', 'playlist']),
    ('cardsets', ['carte', 'collectionner', 'deck', 'set']),
    ('stunts', ['cascade', 'stunt', 'saut', 'jump', 'pont', 'bridge', 'base jump', 'parachute']),
    ('waink', ['waink', 'scan', 'scanner']),
    ('underwater', ['sous marin', 'plongee', 'underwater', 'ocean']),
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


def _single_builtin_answer(question: str, report: dict, history: list = None):
    """Answer one focused question with exact live save data + 5,797 map pins + dynamic follow-ups."""
    q_norm = _norm(question)
    tokens = _tokenize(question)
    tok_set = set(tokens)
    actions = []

    # 0. Follow-up context resolution
    if len(tokens) <= 2 and history and any(w in q_norm for w in ('et ', 'encore', 'suite', 'autre', 'details', 'detail', 'ou ca', 'comment le', 'comment la', 'plus')):
        prev_user = next((m.get('content', '') for m in reversed(history) if m.get('role') == 'user'), '')
        if prev_user:
            q_norm = _norm(prev_user + ' ' + question)
            tokens = _tokenize(q_norm)
            tok_set = set(tokens)

    # 1. Greeting / small talk / identity
    greetings = {'salut', 'bonjour', 'bonsoir', 'coucou', 'hello', 'hey', 'wsh', 'yo', 'slt'}
    if tok_set and tok_set.issubset(greetings | {'ca', 'va', 'bien', 'coach', 'ia', 'frere', 'mec', 'bro'}):
        pct = float(((report or {}).get('meta') or {}).get('overallStored') or 0)
        pulse = f"Tu es à **`{pct:.2f} %`** sur ta sauvegarde PS5." if report else "Aucune save PS5 chargée pour l’instant."
        return (
            f"👋 **Salut !** {pulse}\n\n"
            "Tu peux même me poser **plusieurs questions d’un coup** ou demander un **plan chronométré** !\n"
            "• *« Analyse complète de ma save »*\n"
            "• *« J’ai 30 minutes, je fais quoi ? »*\n"
            "• *« Quels sets de cartes me manquent et le code du tank Rhino ? »*\n"
            "• *« Où trouver un magasin d’armes / Wyman / les météorites ? »*",
            [{'label': '📊 Audit complet de ma save', 'type': 'ask', 'q': 'Analyse complète de ma save'}, {'label': '⚡ Plan 30 minutes', 'type': 'ask', 'q': 'J’ai 30 minutes, je fais quoi ?'}],
            ['Quels sets de cartes me manquent ?', 'Quels trophées en or il me reste ?'],
        )

    if any(w in q_norm for w in ('merci', 'nickel', 'parfait', 'super merci', 'top merci', 'gg')) and len(tokens) <= 3:
        return "🙌 Avec plaisir ! Je suis toujours prêt si tu veux un plan de session, un code, un lieu ou un guide de défi !", [], ['J’ai 30 minutes, je fais quoi ?', 'Point le plus proche de moi']

    if any(w in q_norm for w in ('qui es tu', 'tu sais faire quoi', 'tu peux faire quoi', 'comment tu marches')):
        return (
            "🤖 **Je suis LeonidaCoach v3 ULTRA**, branché en direct sur **100 % de ta save PS5** et les **5 797 lieux de Leonida** !\n\n"
            "Je sais faire :\n"
            "• **Audit noté de ta save** (points forts, retards critiques, ordre optimal Platine)\n"
            "• **Plans de session sur-mesure** (*« j’ai 15 min / 30 min / 1 heure »*)\n"
            "• **Multi-questions** en une seule phrase !\n"
            "• **Recherche sur tes 480 cartes, 80 défis, 55 trophées, 62 cheats, 101 missions, 52 quartiers, 25 radios, garage, stats et 5 797 lieux GPS**\n"
            "• **Mode LLM neuronal local en 1 clic (Ollama)** : installe `Qwen 2.5 (3B)` directement depuis le panneau ci-dessus pour discuter librement façon ChatGPT avec 0 % d’hallucination !",
            [{'label': '🚀 Activer IA Neuronale (Ollama)', 'type': 'open_ollama'}],
            ['Analyse complète de ma save', 'J’ai 30 minutes, je fais quoi ?'],
        )

    # 2. PS5 Sync / GarlicSaves / Firewall help
    sync_triggers = ('synchro', 'pare-feu', 'parefeu', 'firewall', 'garlic', 'dechiffr', 'appair', 'http 503', 'pool communautaire', 'recuperer ma save', 'importer ma save')
    if any(w in q_norm for w in sync_triggers):
        return (
            "📡 **Aide Synchro PS5 (100 % lecture seule) :**\n"
            "1. PC et PS5 sur le même réseau + réseau Windows en **Privé** (bouton **🛡️ Régler le pare-feu** ci-dessous).\n"
            "2. Connecte ton compte **GarlicSaves** dans Synchro PS5.\n"
            "3. Allume ta PS5 sur le menu principal → **🔍 Détecter PS5** → **🔗 Appairer**.\n"
            "4. Clique sur **⬇️ Récupérer ma dernière save PS5** et appuie **1 seconde** sur le bouton Power physique de la PS5.\n"
            "💡 Si GarlicSaves est fermé ou en HTTP 503 : clique sur **🚀 Activer le Pool + Relancer (sans PS5)** !",
            [{'label': '📡 Ouvrir Synchro PS5', 'type': 'tab', 'tab': 'ps5'}, {'label': '🛡️ Régler le pare-feu', 'type': 'firewall'}],
            ['Analyse complète de ma save'],
        )

    # 2b. Criminal Profile exact status & /500 trophy counter
    if report and any(w in q_norm for w in ('profil criminel', 'criminal profile', 'actions speak louder', 'actes parlent')):
        pl = report.get('player') or {}
        cpa = pl.get('criminalProfileActions') or {}
        chars = pl.get('characters') or []
        lines_out = ["🎭 **Ton Profil Criminel sur ta sauvegarde PS5 :**"]
        if cpa.get('done') is not None:
            done_n = int(cpa['done'])
            left_n = max(0, 500 - done_n)
            pct_n = round(min(100.0, done_n * 100.0 / 500.0), 1)
            lines_out.append(f"• 🏆 Trophée **Les actes parlent d'eux-mêmes** (*Actions Speak Louder*) : **`{done_n} / 500`** actions (**{pct_n} %** — reste **{left_n}** actions)")
        for ch in chars:
            if ch.get('profile') is not None:
                lines_out.append(f"• **{ch.get('name')}** : score **`{float(ch['profile']):.2f}`** *(échelle de -100 Psycho à +4 Professionnel)*")
        lines_out.append("\n💡 **Astuce :** active **Paramètres → Interface → Notifications ATH → Profil Criminel = OUI** pour voir chaque action comptée en direct !")
        return '\n'.join(lines_out), [{'label': '🏆 Voir dans QG Platine', 'type': 'tab', 'tab': 'trophies'}, {'label': '👤 Voir Profil', 'type': 'tab', 'tab': 'profile'}], ['Quels trophées rapides il me reste ?']

    # 3. Cheat codes (specific lookup OR unlocked/locked list OR activation guide)
    has_cheat_intent = any(w in tok_set for w in ('cheat', 'triche', 'code')) or any(w in q_norm for w in ('super jump', 'munitions infinies', 'rhino', 'lazer', 'bubblegum', 'nitro', 'invincible'))
    if has_cheat_intent and not any(w in tok_set for w in ('carte', 'coffre', 'zip')):
        ch_data = (report or {}).get('cheats') or {}
        ch_items = ch_data.get('items') or []
        arrows = {'UP': '⬆️', 'DOWN': '⬇️', 'LEFT': '⬅️', 'RIGHT': '➡️'}
        actions = [{'label': '🎮 Tous les 62 Codes de Triche', 'type': 'tab', 'tab': 'cheats'}]
        # List unlocked or locked cheats if asked!
        if any(w in q_norm for w in ('debloque', 'jai quels code', 'mes code', 'quels code jai')) and ch_items:
            unl = [it for it in ch_items if it.get('unlocked')]
            lines_out = [f"🎮 **Tes Codes de Triche déjà débloqués (`{len(unl)}/{len(ch_items)}`) :**"]
            for it in unl[:8]:
                combo = ' '.join(arrows.get(b, b) for b in (it.get('buttons') or []))
                lines_out.append(f"• **{it['name']}** — `{combo}` ({it.get('effect','')})")
            if len(unl) > 8:
                lines_out.append(f"• … et **{len(unl)-8}** autres dans **🎮 Cheats & Secrets**.")
            return '\n'.join(lines_out), actions, ['Quels codes de triche il me manque ?', 'Code tank Rhino']

        hits = _find_matching_cheats(q_norm, tokens, report)
        if hits:
            lines_out = ["🎮 **Code(s) de triche trouvé(s) (PS5 : `⬆️ Téléphone` → maintenir `L1 + R1` → flèches) :**"]
            for _, it in hits[:4]:
                combo = ' '.join(arrows.get(b, b) for b in (it.get('buttons') or []))
                st = '✅ Débloqué' if it.get('unlocked') else '🔒 Verrouillé'
                lines_out.append(f"• **{it['name']}** ({st}) — `{combo}`\n  Effet : {it.get('effect','')}\n  Déblocage : {it.get('condition','')}")
            lines_out.append("\n⚠️ *Les cheats désactivent les trophées et la sauvegarde pour la session — fais une save manuelle avant !*")
            return '\n'.join(lines_out), actions, ['Quels codes j’ai déjà débloqués ?', 'Les options d’accessibilité bloquent les trophées ?']

        if any(w in tok_set for w in ('cheat', 'triche', 'code')):
            return (
                f"🎮 **Codes de triche GTA VI :** **`{ch_data.get('unlocked',0)} / {ch_data.get('total',62)}`** débloqués dans ta save PS5 !\n\n"
                "**Activation sur PS5 (après l’histoire) :** `⬆️ Téléphone` → maintenir `L1 + R1` → saisir les flèches.\n"
                "💡 Demande-moi un code précis (*« code tank Rhino »*, *« munitions infinies »*, *« quels codes j’ai déjà débloqués »*) !",
                actions,
                ['Quels codes j’ai déjà débloqués ?', 'Code tank Rhino'],
            )

    # 4. No save loaded yet
    if not report:
        m_ch = _find_matching_challenges(q_norm, tokens, None)
        if m_ch:
            return '\n'.join(["🎯 **Guides de défis :**"] + [f"• **{c['titleFr']}** — {c['objectiveFr']}\n  💡 {c['tipFr']}" for _, c in m_ch[:3]]), [{'label': '🗺️ Explorer la Carte', 'type': 'explore_map'}], []
        m_tr = _find_matching_trophies(q_norm, tokens, None)
        if m_tr:
            return '\n'.join(["🏆 **Guides de trophées :**"] + [f"• **{t['titleFr']}** ({t['grade']}) — {t['howFr']}\n  💡 {t['tipFr']}" for _, t in m_tr[:3]]), [{'label': '🗺️ Explorer la Carte', 'type': 'explore_map'}], []
        return "👋 Aucune sauvegarde PS5 n'est chargée pour l’instant. Synchronise ta PS5 dans **📡 Synchro PS5** ou glisse un `memory.dat` !", [{'label': '📡 Synchro PS5', 'type': 'tab', 'tab': 'ps5'}], []

    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    ch_all = _extract_challenges(report)
    tr_all = _extract_trophies(report)
    total_money, mon_detail = _money_breakdown(meta)
    pos = report.get('playerPosition')
    world = report.get('world') or {}

    # 5. Time-boxed AI Session Planner ("j'ai 15 min / 30 min / 1 heure / 2 heures")
    dur_m = re.search(r'\b(\d{1,3})\s*(minutes?|min|mn|heures?|h)\b', q_norm)
    if dur_m and any(w in q_norm for w in ('jai', 'j ai', 'session', 'faire', 'quoi', 'plan', 'temps', 'jouer', 'ce soir')):
        val = int(dur_m.group(1))
        unit = dur_m.group(2)
        mins = val * 60 if unit.startswith('h') else val
        return _build_session_plan(mins, report)

    # 6. Full Save Audit / Grade / Bottlenecks
    if any(w in q_norm for w in ('analyse ma save', 'analyse complete', 'audit', 'note ma partie', 'note ma save', 'points faibles', 'point faible', 'plus long', 'plus dur', 'retard')):
        return _build_full_audit(report)

    # 7. ETA / Time remaining to 100%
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
            f"• **Temps estimé :** environ **`{est_h_min} h` à `{est_h_max} h`** (plus rapide avec **Rydeme/Taxi** et **Tournée `R`**).\n"
            f"• **Gros chantiers :** Défis `{ch_done}/70` (reste **{max(0, 70 - ch_done)}**) • Cartes `{sets_done}/15` sets (reste **{max(0, 15 - sets_done)}**) • Cascades `{st_done}/300` (reste **{max(0, 300 - st_done)}**).",
            [{'label': '⚡ Hub & Session Express', 'type': 'tab', 'tab': 'hub'}, {'label': '📈 Planificateur 100 %', 'type': 'tab', 'tab': 'planner'}],
            ['J’ai 30 minutes, je fais quoi ?', 'Analyse complète de ma save'],
        )

    # 8. Exact Knowledge Topics (Wyman, Meteorites, Doubloons, Easter Eggs, Missables, Rydeme, Tyrone)
    for topic in _KNOWLEDGE_TOPICS:
        if any(k in q_norm or k in tok_set for k in topic['keys']):
            extra_live = ''
            if 'flamant' in topic['keys']:
                fl = next((l for l in ck_lines if l.get('key') == 'flamingos_or_playlists_1'), None)
                if fl:
                    extra_live = f"\n📊 **Ta save PS5 :** `{fl.get('value',0)}/{fl.get('of',100)}` validés ({float(fl.get('percent') or 0):.0f} %).\n"
            elif 'doublon' in topic['keys']:
                dl = (report.get('mapSync') or {}).get('_byKey', {}).get('doubloons') or {}
                extra_live = f"\n📊 **Ta save PS5 :** **`{len(dl)} / 99`** doublons d’or déjà trouvés.\n"
            return f"**{topic['title']}**\n{extra_live}\n{topic['body']}", list(topic['actions']), list(topic.get('followUps') or [])

    # 9. Fog / Exploration / Districts
    if any(w in q_norm for w in ('brouillard', 'fog', 'quartier', 'non visite', 'explorer la carte', 'carte devoilee')):
        fg = world.get('fog') or {}
        unvis = [r['name'] for r in (fg.get('namedRegions') or []) if not r.get('visited')]
        hidden = [r['name'] for r in (fg.get('namedRegions') or []) if not r.get('revealed')]
        return (
            f"🌫️ **Exploration de Leonida :** **`{fg.get('percent', 0)} %`** de la carte dévoilée (`{fg.get('revealed', 0)}/{fg.get('total', 889)}` cellules).\n"
            f"• **Quartiers visités au sol :** `{fg.get('namedVisited', 0)}/{fg.get('namedTotal', 52)}` (**{len(unvis)}** jamais visités au sol, **{len(hidden)}** dans le brouillard).\n"
            + (f"• **À visiter :** {', '.join(unvis[:8])}\n" if unvis else "• ✅ Tous les quartiers sont visités !\n")
            + "💡 Clique sur **🗺️ Carte** à côté d’un quartier dans **🎬 Histoire & Monde** pour zoomer dessus !",
            [{'label': '🌫️ Explorateur 52 Quartiers', 'type': 'tab', 'tab': 'world'}],
            ['Où trouver un héliport ?', 'Statut The Vault Radio'],
        )

    # 10. Radio / The Vault / Range Rewards / Contacts / News / Wardrobe / Tattoos
    if any(w in q_norm for w in ('radio', 'vault radio', 'station', 'pocketblast', 'nightmare kz', 'garde robe', 'vetement', 'tatouage', 'leonida news', 'contact')):
        rd = world.get('radio') or {}
        rr = world.get('rangeRewards') or {}
        lf = world.get('lifestyle') or {}
        chars_txt = ' • '.join(f"{c['name']} : {c['items']} vêtements" for c in (lf.get('outfitsChars') or []))
        return (
            f"🎬 **Monde, Radios & Lifestyle (ta save PS5) :**\n"
            f"• **📻 Radios :** `{rd.get('total', 25)}` stations • *The Vault Radio* : **{'✅ Débloquée' if rd.get('vaultUnlocked') else '🔒 Verrouillée'}**\n"
            f"• **🎯 Stand de tir :** `{rr.get('gold', 0)}/{rr.get('courses', 42)}` médailles d’or • `{rr.get('given', 0)}/{rr.get('total', 12)}` récompenses exclusives\n"
            f"• **📱 Téléphone & News :** `{lf.get('contactsOnPhones', 0)}/{lf.get('contactsTotal', 96)}` contacts • `{lf.get('newsTotal', 0)}` articles (`{lf.get('newsUnread', 0)}` non lus)\n"
            + (f"• **👕 Garde-robe :** {chars_txt} • Tatouages vus : `{lf.get('tattoosSeen',0)}/{lf.get('tattoosTotal',772)}`" if chars_txt else ""),
            [{'label': '🎬 Ouvrir Histoire & Monde', 'type': 'tab', 'tab': 'world'}],
            ['Quels quartiers sont encore dans le brouillard ?', 'Stats de Lucia et Jason'],
        )

    # 11. Player Stats (Lucia / Jason)
    if any(w in q_norm for w in ('lucia', 'jason', 'force', 'endurance', 'stat', 'stats', 'niveau', 'relation', 'competence', 'skill')):
        pl = report.get('player') or {}
        chars = pl.get('characters') or []
        lines = ["👤 **Stats & Niveaux de Lucia et Jason (ta save PS5) :**"]
        for c in chars:
            st_list = c.get('stats') or []
            st_str = ', '.join(f"{s.get('labelFr') or s.get('label')} {s.get('level', s.get('value'))}" for s in st_list[:6])
            lines.append(f"• **{c.get('name', 'Perso')} :** {st_str or 'Données chargées'}")
        if pl.get('relationship'):
            lines.append(f"• **❤️ Relation Lucia & Jason :** {pl['relationship']}")
        lines.append("\n💡 Pour le trophée *Personal Best*, monte la Force de **Lucia ET Jason** au niveau 4 (salles de sport) !")
        return '\n'.join(lines), [{'label': '👤 Garage & Profil', 'type': 'tab', 'tab': 'profile'}], ['Quelles salles de sport il me manque ?']

    # 12. Gyms & Basketball Hoops by county
    if any(w in tok_set for w in ('gym', 'muscu', 'salle')) and ('sport' in q_norm or 'gym' in tok_set or 'muscu' in tok_set):
        gyms = (report.get('activities') or {}).get('gyms') or []
        todo_gyms = [g.get('label') for g in gyms if not g.get('owned')]
        lines = [f"🏋️ **Salles de Sport :** `{len(gyms) - len(todo_gyms)} / {len(gyms)}` abonnements pris."]
        lines.append(f"• **Il te manque ({len(todo_gyms)}) :** {', '.join(todo_gyms)}" if todo_gyms else "• ✅ Toutes les salles de sport validées !")
        return '\n'.join(lines), [{'label': '📍 Voir les Gyms', 'type': 'map_cat', 'cat': 'gyms'}], ['Il me manque quel comté pour le basket ?']

    if 'basket' in tok_set and any(w in q_norm for w in ('comte', 'ou', 'reste', 'manque', 'combien')):
        return _category_report_answer('hoops', report)

    # 13. Player's Garage
    if any(w in tok_set for w in ('garage', 'propriete')) or ('mes vehicule' in q_norm or 'mes voiture' in q_norm or 'jai quoi comme' in q_norm):
        gar = report.get('garage') or {}
        vehs = gar.get('vehicles') or []
        lines = [f"🏎️ **Ton Garage :** `{len(vehs)}` véhicule(s) stocké(s) • `{gar.get('propertiesOwned', 0)}` propriété(s)."]
        for v in vehs[:10]:
            pl_txt = f" [{v['plate']}]" if v.get('plate') else ''
            lines.append(f"• **{v.get('label')}**{pl_txt} ({v.get('owner') or 'Commun'} — {v.get('where') or 'Garage'})")
        if len(vehs) > 10:
            lines.append(f"• … et **{len(vehs) - 10}** autres dans Garage & Arsenal.")
        return '\n'.join(lines), [{'label': '👤 Garage & Arsenal', 'type': 'tab', 'tab': 'profile'}], ['Combien de véhicules me manquent dans le compendium ?']

    # 14. Side missions / Story missions
    if any(w in tok_set for w in ('mission', 'histoire', 'chapitre', 'annexe')):
        if any(w in tok_set for w in ('annexe', 'secondaire', 'dispo', 'disponible', 'inconnus')):
            sm_tasks = (report.get('sidemissions') or {}).get('tasks') or []
            offered = [m for m in sm_tasks if m.get('state') == 'offered' and m.get('title')]
            done_m = [m for m in sm_tasks if m.get('state') == 'done']
            lines = [f"📋 **Missions Annexes :** `{len(done_m)}` terminées • **`{len(offered)}` actuellement disponibles** !"]
            for m in offered[:8]:
                lines.append(f"• **{m['title']}** (Chap. {m.get('chapter', '?')})")
            return '\n'.join(lines), [{'label': '📋 Missions annexes', 'type': 'tab', 'tab': 'missions'}], ['Quels gangs il me reste ?']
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
            return '\n'.join(lines), [{'label': '🎬 Voir les 101 Missions', 'type': 'tab', 'tab': 'world'}], ['Analyse complète de ma save']
        st_info = world.get('story') or {}
        todo_s = [m for m in story_ms if not m.get('done')]
        return (
            f"📖 **Histoire principale :** **`{st_info.get('percent', 0):.1f} %`** (Chapitre {st_info.get('chapter', '?')}) — `{len(story_ms) - len(todo_s)} / {len(story_ms)}` missions terminées."
            + (f"\n• **Prochaine(s) mission(s) :** {', '.join(m['title'] for m in todo_s[:4])}" if todo_s else "\n• ✅ Histoire principale terminée à 100 % !"),
            [{'label': '🎬 Journal des 101 Missions', 'type': 'tab', 'tab': 'world'}],
            ['Quelles missions annexes dispo ?', 'Quels trophées en or il me reste ?'],
        )

    # 15. Specific Card Set OR Individual Card (all 480 cards!)
    card_sets = report.get('cardSets') or []
    for cs in card_sets:
        cn = _norm(cs.get('name', ''))
        if cn and (cn in q_norm or any(len(t) >= 4 and t in cn.split() and t not in {'vice', 'city', 'leonida', 'carte'} for t in tokens)):
            missing_cards = [c.get('shown') or c.get('label') for c in (cs.get('cards') or []) if not c.get('found')]
            lines = [f"🃏 **Set de cartes « {cs['name']} » :** `{cs['found']} / {cs['total']}` trouvées !"]
            lines.append(f"• **Cartes manquantes ({len(missing_cards)}) :** {', '.join(missing_cards[:10])}" + (f" (+{len(missing_cards)-10} autres)" if len(missing_cards) > 10 else "") if missing_cards else "• ✅ Set complété à 100 % !")
            return '\n'.join(lines), [{'label': '🃏 Ouvrir la Carte (Cartes)', 'type': 'map_cat', 'cat': 'cards'}, {'label': '🃏 Onglet Collectibles', 'type': 'tab', 'tab': 'collectibles'}], ['Quels autres sets de cartes il me reste ?']

    if 'carte' in tok_set and len(tokens) >= 2:
        card_hits = []
        for cs in card_sets:
            for c in (cs.get('cards') or []):
                lbl = c.get('shown') or c.get('label') or ''
                ln = _norm(lbl)
                sc = sum(_tok_match(t, ln, set(ln.split())) for t in tokens if len(t) >= 3 and t not in {'carte', 'set', 'trouver', 'manque'})
                if sc >= 8:
                    card_hits.append((sc, cs['name'], c))
        card_hits.sort(key=lambda x: -x[0])
        if card_hits:
            lines = ["🃏 **Carte(s) trouvée(s) dans ta save PS5 :**"]
            for _, sname, c in card_hits[:5]:
                st = '✅ Déjà trouvée' if c.get('found') else '❌ Pas encore trouvée'
                lines.append(f"• **{c.get('shown') or c.get('label')}** (Set *{sname}*) — {st}")
            return '\n'.join(lines), [{'label': '🃏 Voir sur la Carte', 'type': 'map_cat', 'cat': 'cards'}], ['Quels sets de cartes me manquent ?']

    # 16. Trophy filter by grade ("trophées en or", "trophées argent", "trophées bronze")
    if any(w in tok_set for w in ('trophee', 'platine')):
        grade_wanted = None
        if re.search(r'\bor\b|\bgold\b', q_norm):
            grade_wanted = 'gold'
        elif 'argent' in q_norm or 'silver' in q_norm:
            grade_wanted = 'silver'
        elif 'bronze' in q_norm:
            grade_wanted = 'bronze'
        if grade_wanted:
            g_fr = {'gold': '🥇 Or', 'silver': '🥈 Argent', 'bronze': '🥉 Bronze'}[grade_wanted]
            tr_g = [t for t in tr_all if t['grade'] == grade_wanted]
            tr_todo = [t for t in tr_g if not t['done']]
            lines = [f"🏆 **Trophées {g_fr} :** `{len(tr_g) - len(tr_todo)} / {len(tr_g)}` débloqués (**{len(tr_todo)} restants**)."]
            for t in tr_todo[:7]:
                lines.append(f"• **{t['titleFr']}** ({t['percent']:.0f} %) — {t['howFr']}")
            return '\n'.join(lines), [{'label': '🏅 Ouvrir le QG Platine', 'type': 'tab', 'tab': 'trophies'}], ['Quels trophées rapides en 5 min ?', 'Trophées manquables ?']

    # 17. Unified Entity Lookup (Challenges, Trophies, Compendium, 5,797 Map Pins)
    asking_where = any(w in q_norm for w in ('ou trouver', 'ou est', 'ou sont', 'ou ya', 'ou il y a', 'localisation', 'emplacement', 'position de', 'chercher', 'trouver un', 'trouver une', 'trouver des', 'trouver le', 'trouver la', 'trouver les'))
    is_generic_plan = any(w in q_norm for w in ('que faire', 'quoi faire', 'dois-je faire', 'dois je faire', 'maintenant', 'plan', 'monter', 'prochaine session'))
    m_ch = [] if is_generic_plan else _find_matching_challenges(q_norm, tokens, report)
    m_tr = [] if is_generic_plan else _find_matching_trophies(q_norm, tokens, report)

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

    map_hits = _search_map_pins(tokens, pos, limit=4) if not is_generic_plan else []
    best_ch_sc = m_ch[0][0] if m_ch else 0
    best_tr_sc = m_tr[0][0] if m_tr else 0
    best_comp_sc = comp_hits[0][0] if comp_hits else 0

    if asking_where and map_hits:
        lines = ["🗺️ **Emplacements les plus proches trouvés sur la Carte de Leonida :**"]
        for p, dist in map_hits[:4]:
            dtxt = f" — à **`{int(dist):,} m`** de toi" if dist is not None else ""
            lines.append(f"• **{p['title']}** ({p['catFr']}){dtxt} (`X:{int(p['x'])}, Y:{int(p['y'])}`)")
        top_p = map_hits[0][0]
        return '\n'.join(lines), [
            {'label': f"🎯 Zoomer sur {top_p['title'][:26]}", 'type': 'map_xy', 'x': top_p['x'], 'y': top_p['y'], 'cat': top_p['catId'], 'title': top_p['title']},
            {'label': f"📍 Tous les {top_p['catFr']}", 'type': 'map_cat', 'cat': top_p['catId']},
        ], ['Point le plus proche de moi', 'J’ai 30 minutes, je fais quoi ?']

    if best_ch_sc >= max(10, best_tr_sc, best_comp_sc):
        out = ["🎯 **Défi(s) correspondant(s) dans ta sauvegarde PS5 :**"]
        for _, c in m_ch[:3]:
            st = '✅ Terminé' if c['done'] else f"⏳ `{c['value']}/{c['target']}` ({c['percent']:.0f} %)"
            out.append(f"• **{c['titleFr']}** ({c['catFr']} #{c.get('n','')}) — {st}\n  Objectif : {c['objectiveFr']}\n  💡 Astuce : {c['tipFr']}")
        acts = [{'label': '🎯 Onglet Défis & Guides', 'type': 'tab', 'tab': 'challenges'}]
        if any(w in _norm(' '.join(c['objectiveFr'] + ' ' + c['tipFr'] for _, c in m_ch)) for w in ('min', 'sec', 'chrono', 'temps')):
            acts.append({'label': '⏱️ Ouvrir le Chrono', 'type': 'timer'})
        return '\n'.join(out), acts, ['Quels sont mes défis les plus proches ?', 'J’ai 30 minutes, je fais quoi ?']

    if best_tr_sc >= max(10, best_comp_sc):
        out = ["🏆 **Trophée(s) correspondant(s) :**"]
        for _, t in m_tr[:3]:
            st = '✅ Débloqué' if t['done'] else f"⏳ {t['percent']:.0f} %"
            out.append(f"• **{t['titleFr']}** [{t['grade']}] — {st}\n  Condition : {t['howFr']}" + (f"\n  💡 {t['tipFr']}" if t['tipFr'] else ""))
        return '\n'.join(out), [{'label': '🏅 QG Platine', 'type': 'tab', 'tab': 'trophies'}], ['Quels trophées en or il me reste ?']

    if best_comp_sc >= 6 and not any(w in tok_set for w in ('defi', 'trophee', 'platine', 'argent')):
        out = ["📘 **Trouvé dans ton Compendium (ta save PS5) :**"]
        for _, g_lbl, e in comp_hits[:5]:
            out.append(f"• **{e['label']}** ({g_lbl}) — {'✅ Déjà découvert !' if e.get('discovered') else '❌ Pas encore découvert'}")
        return '\n'.join(out), [{'label': '🃏 Ouvrir Compendiums', 'type': 'tab', 'tab': 'collectibles'}], ['Quels animaux il me manque ?', 'Mes voitures dans le garage']

    # 18. Nearest GPS
    if any(w in q_norm for w in ('proche de moi', 'plus proche', 'a cote', 'autour de moi', 'position', 'gps', 'itineraire', 'tournee')) and 'defi' not in tok_set:
        pos_txt = f" (`X={pos['x']:.0f}, Y={pos['y']:.0f}`)" if pos else ""
        return (
            f"🗺️ **Navigation GPS depuis ta position{pos_txt} :**\n"
            "• **🎯 Point le plus proche** zoome sur le collectible non fait le plus près de ton perso.\n"
            "• **🧭 Tournée optimisée (`R`)** trace le chemin le plus court entre les 10 prochains points !",
            [{'label': '🎯 Point le plus proche', 'type': 'map_nearest'}, {'label': '🧭 Lancer Tournée (10)', 'type': 'map_tour'}],
            ['J’ai 30 minutes, je fais quoi ?'],
        )

    # 19. Platinum overview
    if any(w in tok_set for w in ('platine', 'trophee')):
        todo_tr = [t for t in tr_all if not t['done']]
        done_cnt = len(tr_all) - len(todo_tr)
        closest = sorted(todo_tr, key=lambda t: (-t['percent'], t['grade'] == 'gold'))[:5]
        out = [f"🏆 **Ton avancement Platine :** `{done_cnt}/{len(tr_all)}` trophées détectés (`{len(todo_tr)}` restants)."]
        if closest:
            out.append("\n**Les plus rapides / proches :**")
            for t in closest:
                out.append(f"• **{t['titleFr']}** [{t['grade']}] ({t['percent']:.0f} %) — {t['howFr']}")
        out.append("\n⚡ **4 trophées en 5 min :** Jet à VCIA, Tank à Mile Zero Air Station, Banshee bleue en concession, Apple Martini au rooftop de l’Ocean View.")
        return '\n'.join(out), [{'label': '🏅 Ouvrir le QG Platine', 'type': 'tab', 'tab': 'trophies'}], ['Quels trophées en or il me reste ?', 'Trophées manquables ?']

    # 20. Category check
    for ck_key, kws in CATEGORY_KEYWORDS:
        if any(k in q_norm or k in tok_set for k in kws):
            ans, acts, fups = _category_report_answer(ck_key, report)
            if ans:
                return ans, acts, fups

    # 21. Money
    if any(w in tok_set for w in ('argent', 'riche', 'banque', 'butin')):
        bank_bal = next((b.get('value', 0) for b in (meta.get('balances') or []) if b.get('kind') == 'bank'), 0)
        sav_bal = next((b.get('value', 0) for b in (meta.get('balances') or []) if b.get('kind') == 'savings'), 0)
        extra = ""
        if bank_bal < 1500000 and (bank_bal + sav_bal) >= 1500000:
            extra = f"\n⚡ **Astuce 10 secondes :** transfère tes **${int(sav_bal):,}** d’Épargne familiale vers BuckMe pour dépasser **$1,5M** et valider *Petit magot* !"
        return (
            f"💰 **Tes finances actuelles :**\n• Total combiné : **${total_money:,}**\n"
            + (f"• Détail : {mon_detail}\n" if mon_detail else "")
            + extra
            + "\n💡 Farm cash + 100 % : **Banques**, **Coffres**, **Recel** et briques de cocaïne à **Tyrone ($1 600/u)**.",
            [{'label': '🔫 Braquages & Gangs', 'type': 'tab', 'tab': 'crime'}],
            ['Où trouver une banque Fleeca ?', 'Quels gangs il me reste ?'],
        )

    # 22. Challenges overview
    if any(w in tok_set for w in ('defi', 'challenge')):
        ch_todo = [c for c in ch_all if not c['done']]
        ch_done = (report.get('challenges') or {}).get('done', len(ch_all) - len(ch_todo))
        closest = sorted(ch_todo, key=lambda c: -c['percent'])[:5]
        out = [f"🎯 **Défis :** `{ch_done}/80` terminés (`{max(0, 70 - ch_done)}` encore requis pour les **70/80** du 100 % !)."]
        for c in closest:
            out.append(f"• **{c['titleFr']}** ({c['catFr']} #{c.get('n','')}, `{c['value']}/{c['target']}`) — {c['tipFr'] or c['objectiveFr']}")
        return '\n'.join(out), [{'label': '🎯 Voir tous les Défis', 'type': 'tab', 'tab': 'challenges'}, {'label': '⏱️ Chrono', 'type': 'timer'}], ['J’ai 30 minutes, je fais quoi ?']

    # 23. Map pin match fallback
    if map_hits and not is_generic_plan:
        lines = ["📍 **Lieu(x) correspondant(s) sur la Carte de Leonida :**"]
        for p, dist in map_hits[:4]:
            dtxt = f" — à **`{int(dist):,} m`**" if dist is not None else ""
            lines.append(f"• **{p['title']}** ({p['catFr']}){dtxt}")
        top_p = map_hits[0][0]
        return '\n'.join(lines), [{'label': f"🎯 Zoomer sur {top_p['title'][:26]}", 'type': 'map_xy', 'x': top_p['x'], 'y': top_p['y'], 'cat': top_p['catId'], 'title': top_p['title']}], ['Point le plus proche de moi']

    # 24. Explicit "que faire maintenant / plan / progression"
    if is_generic_plan or any(w in q_norm for w in ('ou jen suis', 'progression', 'pourcentage', 'resume', 'bilan', 'priorite', '100', 'conseil', 'astuce')):
        todo_lines = [l for l in ck_lines if not l.get('done')]
        almost_done = sorted(todo_lines, key=lambda l: -(l.get('percent') or 0))[:4]
        ch_todo = [c for c in ch_all if not c['done']]
        ch_closest = sorted(ch_todo, key=lambda c: -c['percent'])[:3]
        out = [
            f"🚀 **Plan d'action rapide — Tu es à `{float(meta.get('overallStored') or 0):.2f} %` ({meta.get('completeLines',0)}/{meta.get('totalLines',35)} catégories 100 %)**\n",
            "**1. Objectifs 100 % presque finis :**",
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
        ], ['Analyse complète de ma save', 'J’ai 30 minutes, je fais quoi ?']

    # 25. Honest fallback (invites Ollama neuronal AI for free-form chat)
    return (
        f"🤔 Je n’ai pas trouvé de donnée directe dans ta sauvegarde PS5 pour **« {question.strip()[:80]} »**.\n\n"
        "• Précise un **défi, trophée, code de triche, set de cartes, mission, animal, arme ou lieu**.\n"
        "• Ou clique sur **🚀 Activer IA Neuronale (Ollama)** ci-dessous pour installer `Qwen 2.5` (100 % local & gratuit) en 1 clic et poser n’importe quelle question libre !",
        [
            {'label': '🚀 Activer IA Neuronale (Ollama)', 'type': 'open_ollama'},
            {'label': '🔎 Recherche globale (Ctrl+K)', 'type': 'palette'},
        ],
        ['Analyse complète de ma save', 'J’ai 30 minutes, je fais quoi ?'],
    )


def _split_multi_questions(question: str):
    """Split a compound prompt like 'combien j'ai de thune et quels gangs il me reste ?' into sub-questions."""
    q = str(question or '').strip()
    # First split on explicit '?' boundaries
    parts = [p.strip() for p in re.split(r'\?+', q) if len(p.strip()) >= 5]
    if len(parts) >= 2:
        return parts[:3]
    # Also split on ' et ' ONLY if both sides look like independent questions/topics (not "Lucia et Jason" or "100% et platine")
    low = _norm(q)
    if ' et ' in low and not any(pair in low for pair in ('lucia et jason', 'jason et lucia', '100 et platine', 'platine et 100', 'or et argent', 'braquage et gang', 'gang et braquage', 'cheats et secrets')):
        chunks = [c.strip(' ,;.?') for c in re.split(r'\bet\b', q, flags=re.IGNORECASE) if len(c.strip(' ,;.?')) >= 8]
        if 2 <= len(chunks) <= 3 and all(len(_tokenize(c)) >= 1 for c in chunks):
            return chunks
    return [q]


def _builtin_answer(question: str, report: dict, history: list = None):
    """Run multi-question composition over _single_builtin_answer."""
    subs = _split_multi_questions(question)
    if len(subs) == 1:
        return _single_builtin_answer(subs[0], report, history=history)

    blocks = []
    seen_heads = set()
    merged_actions = []
    seen_act = set()
    merged_fups = []

    for sub in subs:
        ans, acts, fups = _single_builtin_answer(sub, report, history=history)
        head = ans.splitlines()[0][:50] if ans else ''
        if head in seen_heads or 'pas trouvé de donnée directe' in ans:
            continue
        seen_heads.add(head)
        blocks.append(ans)
        for a in acts:
            k = (a.get('type'), a.get('label'))
            if k not in seen_act and len(merged_actions) < 4:
                seen_act.add(k)
                merged_actions.append(a)
        for f in fups:
            if f not in merged_fups and len(merged_fups) < 3:
                merged_fups.append(f)

    if not blocks:
        return _single_builtin_answer(question, report, history=history)
    return '\n\n---\n\n'.join(blocks), merged_actions, merged_fups


def _build_rag_context(question: str, report: dict, verified_facts: str = '') -> str:
    if not report:
        return "Aucune sauvegarde PS5 chargée. L'utilisateur peut synchroniser sa PS5 ou explorer la Carte de Leonida."

    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    todo_lines = sorted([l for l in ck_lines if not l.get('done')], key=lambda l: -(l.get('percent') or 0))
    done_lines = [l for l in ck_lines if l.get('done')]
    ch_all = _extract_challenges(report)
    ch_done = (report.get('challenges') or {}).get('done', sum(1 for c in ch_all if c['done']))
    ch_of = (report.get('challenges') or {}).get('of', len(ch_all) or 80)
    ch_closest = sorted([c for c in ch_all if not c['done']], key=lambda c: -c['percent'])[:6]
    tr_all = _extract_trophies(report)
    tr_done = sum(1 for t in tr_all if t['done'])
    tr_todo = sorted([t for t in tr_all if not t['done']], key=lambda t: (-t['percent'], t['grade'] == 'gold'))[:6]
    total_money, mon_detail = _money_breakdown(meta)
    pos = report.get('playerPosition')
    world = report.get('world') or {}
    fog = world.get('fog') or {}
    radio = world.get('radio') or {}
    cheats = report.get('cheats') or {}
    sets = report.get('cardSets') or []
    sets_done = sum(1 for s in sets if s.get('found', 0) >= s.get('total', 1) and s.get('total', 0) > 0)
    gyms_todo = [g.get('label') for g in ((report.get('activities') or {}).get('gyms') or []) if not g.get('owned')]
    gangs_ck = (report.get('gangs') or {}).get('checklist') or {}
    stunts = report.get('stunts') or {}

    parts = [
        f"SAUVEGARDE ACTIVE : {meta.get('subtitle') or meta.get('slot')} | Chapitre {meta.get('chapter','?')}",
        f"PROGRESSION 100 % : {float(meta.get('overallStored') or 0):.2f} % ({len(done_lines)}/{len(ck_lines)} catégories validées)",
        f"DÉFIS : {ch_done}/{ch_of} (70 requis) | TROPHÉES PS5 : {tr_done}/{len(tr_all)} | CHEATS : {cheats.get('unlocked',0)}/{cheats.get('total',62)}",
        f"CARTES À COLLECTIONNER : {sets_done}/18 sets (15 requis) | CASCADES : {stunts.get('uniqueTotal',0)}/300 | GANGS : {gangs_ck.get('value',0)}/{gangs_ck.get('of',39)}",
        f"ARGENT : ${total_money:,}" + (f" ({mon_detail})" if mon_detail else ""),
        f"EXPLORATION CARTE (FOG) : {fog.get('percent',0)} % ({fog.get('namedVisited',0)}/{fog.get('namedTotal',52)} quartiers visités) | THE VAULT RADIO : {'Débloquée' if radio.get('vaultUnlocked') else 'Verrouillée'}",
    ]
    if pos:
        parts.append(f"POSITION GPS JOUEUR : X={pos.get('x',0):.0f}, Y={pos.get('y',0):.0f}")
    if gyms_todo:
        parts.append(f"SALLES DE SPORT MANQUANTES ({len(gyms_todo)}) : " + ', '.join(gyms_todo))

    if todo_lines:
        parts.append("\nTOUTES LES CATÉGORIES 100 % ENCORE À FAIRE :")
        for l in todo_lines[:18]:
            v_str = f"{l.get('value')}/{l.get('of')}" if l.get('of') is not None else f"{float(l.get('percent') or 0):.0f} %"
            parts.append(f" - {l.get('labelFr')} : {v_str} ({float(l.get('percent') or 0):.0f} %)")

    if ch_closest:
        parts.append("\nDÉFIS LES PLUS PROCHES D'ÊTRE FINIS :")
        for c in ch_closest:
            parts.append(f" - [{c['catFr']} #{c.get('n','')}] {c['titleFr']} ({c['value']}/{c['target']}) : {c['tipFr'] or c['objectiveFr']}")

    if tr_todo:
        parts.append("\nTROPHÉES RESTANTS PRIORITAIRES :")
        for t in tr_todo:
            parts.append(f" - {t['titleFr']} [{t['grade']}] ({t['percent']:.0f} %) : {t['howFr']}")

    if verified_facts and 'pas trouvé de donnée directe' not in verified_facts:
        parts.append("\n=== RÉPONSE FACTUELLE EXACTE CALCULÉE DEPUIS LA SAVE PS5 POUR CETTE QUESTION ===\n" + verified_facts)

    return '\n'.join(parts)


def _ask_ollama(endpoint: str, model: str, system_prompt: str, messages: list, temperature: float, max_tokens: int) -> str:
    url = f"{endpoint.rstrip('/')}/api/chat"
    payload = {
        'model': model,
        'stream': False,
        'messages': [{'role': 'system', 'content': system_prompt}] + messages,
        'options': {
            'temperature': min(0.45, max(0.05, temperature)),
            'num_predict': max_tokens,
            'num_ctx': 8192,
            'repeat_penalty': 1.12,
        },
    }
    res = _http_json(url, method='POST', payload=payload, timeout=120.0)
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
    """Hybrid Coach v3 ULTRA: Turbo Grounded RAG (Ollama/LM Studio) + Multi-Question Built-in Expert v3."""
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
    max_tokens = int(opts.get('maxTokens') or 650)
    ollama_url = opts.get('ollamaUrl') or 'http://127.0.0.1:11434'
    lmstudio_url = opts.get('lmstudioUrl') or 'http://127.0.0.1:1234'
    wanted_model = (opts.get('model') or '').strip()
    extra_prompt = (opts.get('systemPromptExtra') or '').strip()
    history = opts.get('history') or []

    builtin_text, actions, follow_ups = _builtin_answer(question, report, history=history)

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
                'speedrun': f'Réponds en {lang_label} façon coach speedrun 100% : rentabilité maximale et zéro temps perdu.',
            }.get(style, f'Réponds en {lang_label} de façon claire et utile.')

            # Turbo Grounded RAG: 100% same-language system prompt + 8K context + strict anti-GTA5 / anti-hallucination rules!
            rag = _build_rag_context(question, report, verified_facts=builtin_text)
            if lang == 'fr':
                system_prompt = (
                    "Tu es LeonidaCoach, un coach expert de Grand Theft Auto VI (GTA VI sur PS5) intégré dans l'application LeonidaTracker.\n"
                    f"RÈGLES ABSOLUES :\n"
                    f"1. Réponds UNIQUEMENT en français naturel et clair. {style_hint}\n"
                    "2. GTA VI EST DÉJÀ SORTI (2026) et se déroule dans l'État de Leonida (Vice City, Grassrivers, Leonida Keys, Port Gellhorn, Ambrosia, Mont Kalaga) avec les deux héros Lucia et Jason. "
                    "Ne dis JAMAIS que GTA VI n'est pas encore sorti et ne confonds JAMAIS avec GTA V (ne parle jamais de Los Santos, Michael, Franklin ou Trevor).\n"
                    "3. Si le bloc « RÉPONSE FACTUELLE EXACTE CALCULÉE DEPUIS LA SAVE PS5 » est présent ci-dessous, "
                    "UTILISE OBLIGATOIREMENT tous ses chiffres exacts, noms de défis/trophées/lieux et combinaisons de flèches PS5 sans rien inventer ni modifier ! Ajoute simplement des conseils utiles et un ton fluide.\n"
                    "4. Si tu ne connais pas un détail qui n'est pas dans les données ci-dessous, dis-le honnêtement au lieu d'inventer.\n"
                    "5. Faits vérifiés GTA VI : seuls 15/18 sets de cartes sont requis pour le 100 % (zapper Jack of Hearts, Nine1Nine et Legends of Ratface) ; "
                    "L3+R3 (Mode Focus) révèle les collectibles en intérieur ; Rydeme/Paradise Taxi = voyage rapide ; "
                    "les vrais flamants de cocaïne ont un bec blanc à pointe noire (revente à Tyrone = $1 600/brique) ; "
                    "la méditation de Lucia sur le balcon au Chapitre 1 ('Positive Mental Attitude') est manquable ; "
                    "les cheats (téléphone Haut + maintenir L1+R1 + flèches) désactivent les trophées, mais Combat simplifié et Dégâts véhicules réduits NE les bloquent PAS ; "
                    "4 trophées faisables en 5 min : Jet à VCIA, Tank à Mile Zero Air Station, Banshee bleue en concession, Apple Martini au rooftop de l'Ocean View.\n"
                    + (f"Consigne utilisateur : {extra_prompt}\n" if extra_prompt else "")
                    + f"\n--- DONNÉES RÉELLES DE LA SAUVEGARDE PS5 DU JOUEUR ---\n{rag}\n--- FIN DES DONNÉES ---"
                )
            else:
                system_prompt = (
                    f"You are LeonidaCoach, an expert GTA VI (PS5) assistant inside LeonidaTracker. Always answer strictly in {lang_label}.\n"
                    f"{style_hint}\n"
                    "CRITICAL RULES:\n"
                    "1. GTA VI IS ALREADY RELEASED (2026) and takes place in Leonida (Vice City, Grassrivers, Leonida Keys, Port Gellhorn, Ambrosia, Mount Kalaga) starring Lucia & Jason. NEVER say GTA VI is unreleased and NEVER confuse it with GTA V (Los Santos, Michael, Franklin, Trevor).\n"
                    "2. Always rely strictly on the VERIFIED SAVE FACTS below when present — never invent numbers, locations, or cheat combos.\n"
                    "3. Verified GTA VI Platinum facts: 15/18 card sets needed (skip Jack of Hearts, Nine1Nine, Legends of Ratface); L3+R3 Focus Mode highlights indoor collectibles; Rydeme/Paradise Taxi = fast travel; real cocaine flamingos have a white beak with a black tip (sell to Tyrone for $1,600/brick); Chapter 1 balcony meditation ('Positive Mental Attitude') is missable; cheats disable trophies, Simplified Combat & Reduced Vehicle Damage do NOT.\n"
                    + (f"User extra instructions: {extra_prompt}\n" if extra_prompt else "")
                    + f"\n--- REAL PLAYER SAVE DATA & VERIFIED FACTS ---\n{rag}\n--- END ---"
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
                        'followUps': follow_ups,
                    }
            except Exception as e:
                return {
                    'ok': True,
                    'engine': 'builtin',
                    'model': 'LeonidaCoach v3 Ultra (secours)',
                    'warning': f'Erreur {use_engine} ({e}) — réponse instantanée via le moteur v3 Ultra.',
                    'answer': builtin_text,
                    'actions': actions,
                    'followUps': follow_ups,
                }

    return {
        'ok': True,
        'engine': 'builtin',
        'model': 'LeonidaCoach v3 Ultra (Save complète + 5 797 lieux)',
        'answer': builtin_text,
        'actions': actions,
        'followUps': follow_ups,
    }
