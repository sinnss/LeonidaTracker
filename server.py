# -*- coding: utf-8 -*-
"""GTA 6 Progress Tracker (Read-Only) - Reads decrypted PS5 saves from Save Garage without ever modifying them."""
import base64
import gzip
import hashlib
import html as html_lib
import http.server
import json
import os
import re
import struct
import subprocess
import sys
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
import webbrowser
from datetime import datetime, timezone
from pathlib import Path

TRACKER_DIR = Path(__file__).resolve().parent
_ENV_SG_ROOT = os.environ.get('LEONIDA_SG_ROOT')
if _ENV_SG_ROOT:
    SAVE_GARAGE_APP = Path(_ENV_SG_ROOT) / 'app'
elif (TRACKER_DIR.parent / 'save-garage' / 'app').is_dir():
    SAVE_GARAGE_APP = TRACKER_DIR.parent / 'save-garage' / 'app'
else:
    SAVE_GARAGE_APP = TRACKER_DIR.parent / 'save-garage' / 'SaveGarage' / 'app'

LEONIDA_HOME = Path(os.environ['LEONIDA_HOME']) if os.environ.get('LEONIDA_HOME') else TRACKER_DIR
LEONIDA_HOME.mkdir(parents=True, exist_ok=True)
SAVEGARAGE_DATA_DIR = Path(os.environ['SAVEGARAGE_DATA']) if os.environ.get('SAVEGARAGE_DATA') else (SAVE_GARAGE_APP / 'data')

if str(TRACKER_DIR) not in sys.path:
    sys.path.insert(0, str(TRACKER_DIR))
for sub in ('engine', os.path.join('engine', 'workers'), 'vendor'):
    p = str(SAVE_GARAGE_APP / sub)
    if p not in sys.path:
        sys.path.insert(0, p)

import activities
import activities2
import carddata
import challenges
import checklist
import collectibles2 as collectibles
import compendium
import discovery
import featurelib as fl
import fencing
import fog
import gangs
import garage
import guns
import gyms
import hideoutwatches
import hoops
import levels
import missions
import money
import newsapp
import outfits
import phonecontacts
import player
import radio
import rangerewards
import robberies
import savedit
import savetimes
import sidemissions
import socialposts
import tasks
import tattoos
import teleport
import trophydata
import vehicles_compendium

import coach_engine
import guides
import ps5_bridge

MAP_DIR = SAVE_GARAGE_APP / 'ui' / 'map'
HISTORY_FILE = LEONIDA_HOME / 'history.json'
EXE_PATH = os.environ.get('LEONIDA_EXE_PATH') or ''
UPDATE_PENDING_FILE = LEONIDA_HOME / 'update_pending.exe'
UPDATE_FLAG_FILE = LEONIDA_HOME / 'apply_update.flag'

_UPDATE_LOCK = threading.Lock()
_UPDATE_STATE = {
    'status': 'idle',
    'percent': 0,
    'downloadedBytes': 0,
    'totalBytes': 0,
    'version': '',
    'message': '',
    'error': '',
}

GITHUB_LATEST_API = 'https://api.github.com/repos/sinnss/LeonidaTracker/releases/latest'
GITHUB_DL_PREFIX = 'https://github.com/sinnss/LeonidaTracker/releases/download/'


def _get_current_version() -> str:
    ver_file = LEONIDA_HOME / 'runtime' / 'version.txt'
    if ver_file.is_file():
        return ver_file.read_text(encoding='utf-8').strip()
    return '4.1.1-dev'


def _safe_int(val, default=0):
    try:
        return int(val)
    except (TypeError, ValueError):
        return default


def _fetch_latest_release_info():
    cur_ver = _get_current_version()
    cur_clean = cur_ver.split('-')[0].lstrip('v')
    can_auto = bool(EXE_PATH and Path(EXE_PATH).is_file())
    writable_dir = bool(can_auto and os.access(str(Path(EXE_PATH).parent), os.W_OK))
    try:
        req = urllib.request.Request(
            GITHUB_LATEST_API,
            headers={'User-Agent': 'LeonidaTracker', 'Accept': 'application/vnd.github+json'},
        )
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            rel = json.loads(resp.read().decode('utf-8', errors='replace'))
        tag = str(rel.get('tag_name') or '').lstrip('v')
        def _vt(s):
            return tuple(int(x) for x in re.findall(r'\d+', s)[:3])
        has_new = bool(tag and _vt(tag) > _vt(cur_clean))
        assets = rel.get('assets') or []
        exe_asset = next((a for a in assets if str(a.get('name') or '').lower() == 'leonidatracker.exe'), None)
        if not exe_asset:
            exe_asset = next((a for a in assets if str(a.get('name') or '').lower().endswith('.exe')), None)
        asset_url = str(exe_asset.get('browser_download_url') or '') if exe_asset else ''
        asset_size = int(exe_asset.get('size') or 0) if exe_asset else 0
        asset_name = str(exe_asset.get('name') or 'LeonidaTracker.exe') if exe_asset else 'LeonidaTracker.exe'
        return {
            'ok': True,
            'current': cur_clean,
            'latest': tag,
            'hasUpdate': has_new,
            'url': rel.get('html_url') or 'https://github.com/sinnss/LeonidaTracker/releases',
            'name': rel.get('name') or ('v' + tag),
            'notes': str(rel.get('body') or '')[:3000],
            'publishedAt': str(rel.get('published_at') or ''),
            'assetUrl': asset_url,
            'assetSize': asset_size,
            'assetName': asset_name,
            'canAutoUpdate': bool(can_auto and asset_url.startswith(GITHUB_DL_PREFIX)),
            'writableDir': writable_dir,
        }
    except Exception as e:
        return {
            'ok': False,
            'current': cur_clean,
            'hasUpdate': False,
            'canAutoUpdate': can_auto,
            'writableDir': writable_dir,
            'error': str(e),
        }


def _set_update_state(**kwargs):
    with _UPDATE_LOCK:
        _UPDATE_STATE.update(kwargs)


def _start_auto_update(asset_url: str = '', version: str = '', expected_size: int = 0):
    with _UPDATE_LOCK:
        if _UPDATE_STATE['status'] in ('checking', 'downloading', 'verifying', 'applying'):
            return dict(_UPDATE_STATE)

    if not EXE_PATH or not Path(EXE_PATH).is_file():
        return {'status': 'error', 'error': 'Mise à jour automatique disponible uniquement depuis LeonidaTracker.exe.'}

    if not os.access(str(Path(EXE_PATH).parent), os.W_OK):
        return {'status': 'error', 'error': f'Dossier en lecture seule ({Path(EXE_PATH).parent}). Déplace LeonidaTracker.exe sur le Bureau ou dans Téléchargements.'}

    _set_update_state(
        status='checking',
        percent=2,
        downloadedBytes=0,
        totalBytes=int(expected_size or 0),
        version=str(version or ''),
        message='Préparation du téléchargement…',
        error='',
    )

    def _worker():
        part_file = LEONIDA_HOME / 'update_pending.exe.part'
        try:
            url = str(asset_url or '').strip()
            ver = str(version or '').strip()
            exp_sz = int(expected_size or 0)
            if not url:
                info = _fetch_latest_release_info()
                if not info.get('ok') or not info.get('assetUrl'):
                    raise RuntimeError(info.get('error') or 'Impossible de trouver le fichier LeonidaTracker.exe dans la dernière release.')
                url = info['assetUrl']
                ver = ver or info.get('latest') or ''
                exp_sz = exp_sz or int(info.get('assetSize') or 0)

            if not url.startswith(GITHUB_DL_PREFIX):
                raise RuntimeError('URL de mise à jour refusée par sécurité (doit provenir du dépôt officiel sinnss/LeonidaTracker).')

            _set_update_state(
                status='downloading',
                percent=3,
                downloadedBytes=0,
                totalBytes=exp_sz,
                version=ver,
                message=f'Téléchargement de LeonidaTracker v{ver}…',
                error='',
            )

            req = urllib.request.Request(url, headers={'User-Agent': 'LeonidaTracker-Updater'})
            with urllib.request.urlopen(req, timeout=45) as resp:
                hdr_len = int(resp.headers.get('Content-Length') or 0)
                total = hdr_len or exp_sz
                _set_update_state(totalBytes=total)
                downloaded = 0
                with open(part_file, 'wb') as out:
                    while True:
                        chunk = resp.read(65536)
                        if not chunk:
                            break
                        out.write(chunk)
                        downloaded += len(chunk)
                        pct = int(min(94, 3 + (downloaded * 91 / total))) if total > 0 else 50
                        _set_update_state(downloadedBytes=downloaded, percent=pct)

            _set_update_state(status='verifying', percent=96, message='Vérification de l’intégrité du fichier…')
            sz = part_file.stat().st_size
            if sz < 10 * 1024 * 1024:
                raise RuntimeError(f'Fichier téléchargé incomplet ({sz} octets).')
            if total > 0 and sz != total:
                raise RuntimeError(f'Taille incohérente ({sz} / {total} octets).')
            with open(part_file, 'rb') as chk:
                magic = chk.read(2)
            if magic != b'MZ':
                raise RuntimeError('Le fichier téléchargé n’est pas un exécutable Windows valide.')

            os.replace(str(part_file), str(UPDATE_PENDING_FILE))

            _set_update_state(
                status='applying',
                percent=100,
                message=f'Remplacement de LeonidaTracker.exe par v{ver} et redémarrage automatique…',
            )
            # Trigger the native C# launcher to close window, stop server, replace exe, and relaunch!
            UPDATE_FLAG_FILE.write_text(ver or 'latest', encoding='utf-8')
        except Exception as e:
            try:
                if part_file.is_file():
                    part_file.unlink()
            except Exception:
                pass
            _set_update_state(status='error', error=str(e), message='Échec de la mise à jour.')

    threading.Thread(target=_worker, daemon=True).start()
    with _UPDATE_LOCK:
        return dict(_UPDATE_STATE)

PORT = int(os.environ.get('GTA6_TRACKER_PORT', '7284'))
HOST = '127.0.0.1'

# French translations for the 35 official 100% checklist lines & sections
SECTION_FR = {
    'STORY & TASKS': 'Histoire & Tâches',
    'EXPLORATION & ACTIVITIES': 'Exploration & Activités',
    'DISCOVERY': 'Découvertes & Compendium',
}

CHECKLIST_FR = {
    'story': 'Histoire principale',
    'optionaltasks': 'Tâches optionnelles terminées',
    'gangs': 'Opérations de gangs nettoyées',
    'bankjobs': 'Braquages de banques terminés',
    'paydayloans': 'Braquages de prêts sur salaire terminés',
    'smashngrabs': 'Casses express (Smash \'n\' Grabs)',
    'stickups': 'Braquages de commerces (Stick Ups)',
    'narcotics': 'Recel de stupéfiants',
    'jewelry': 'Recel de bijoux',
    'markedbills': 'Blanchiment de billets marqués',
    'vaults': 'Coffres-forts braqués',
    'vehiclesfenced': 'Recel de véhicules',
    'kenton': 'Collections Kenton complétées',
    'cardsets': 'Sets de cartes à collectionner trouvés',
    'waink': 'Lieux WAiNK scannés',
    'underwater': 'Découvertes sous-marines',
    'magazines': 'Magazines, livres & comics trouvés',
    'meditation': 'Spots de méditation terminés',
    'flamingos_or_playlists_1': 'Flamants de cocaïne détruits',
    'flamingos_or_playlists_2': 'Playlists musicales uniques',
    'styles': 'Styles découverts',
    'races': 'Courses uniques remportées',
    'racechallenges': 'Médailles d’or — Défis de course',
    'shootingranges': 'Médailles d’or — Stands de tir',
    'videogames': 'Jeux d’arcade joués',
    'pool': 'Adversaires de billard battus',
    'minigolf': 'Parcours de mini-golf joués',
    'hoops': 'Paniers de basket réussis',
    'drones': 'Contre-la-montre de drones terminés',
    'stunts': 'Cascades uniques réussies',
    'challenges': 'Défis terminés (70 requis sur 80)',
    'bret': 'Cibles de Bret (Target Decks)',
    'vehicles': 'Véhicules de base découverts',
    'weapons': 'Armes standards découvertes',
    'animals': 'Animaux découverts',
}

CHECKLIST_GROUP_FR = {
    'story': 'Histoire & Missions',
    'optionaltasks': 'Histoire & Missions',
    'gangs': 'Crime, Gangs & Braquages',
    'bankjobs': 'Crime, Gangs & Braquages',
    'paydayloans': 'Crime, Gangs & Braquages',
    'smashngrabs': 'Crime, Gangs & Braquages',
    'stickups': 'Crime, Gangs & Braquages',
    'vaults': 'Crime, Gangs & Braquages',
    'narcotics': 'Crime, Gangs & Braquages',
    'jewelry': 'Crime, Gangs & Braquages',
    'markedbills': 'Crime, Gangs & Braquages',
    'vehiclesfenced': 'Crime, Gangs & Braquages',
    'kenton': 'Collectibles & Exploration',
    'cardsets': 'Collectibles & Exploration',
    'waink': 'Collectibles & Exploration',
    'underwater': 'Collectibles & Exploration',
    'magazines': 'Collectibles & Exploration',
    'meditation': 'Collectibles & Exploration',
    'flamingos_or_playlists_1': 'Collectibles & Exploration',
    'flamingos_or_playlists_2': 'Collectibles & Exploration',
    'styles': 'Collectibles & Exploration',
    'races': 'Activités, Courses & Cascades',
    'racechallenges': 'Activités, Courses & Cascades',
    'shootingranges': 'Activités, Courses & Cascades',
    'videogames': 'Activités, Courses & Cascades',
    'pool': 'Activités, Courses & Cascades',
    'minigolf': 'Activités, Courses & Cascades',
    'hoops': 'Activités, Courses & Cascades',
    'drones': 'Activités, Courses & Cascades',
    'stunts': 'Activités, Courses & Cascades',
    'challenges': 'Défis & Chasse',
    'bret': 'Défis & Chasse',
    'vehicles': 'Compendium',
    'weapons': 'Compendium',
    'animals': 'Compendium',
}

FENCING_FR = {
    'narcotics': 'Recel de stupéfiants',
    'jewelry': 'Recel de bijoux',
    'markedbills': 'Blanchiment de billets marqués',
    'vehicles': 'Recel de véhicules',
    'vehiclesfenced': 'Recel de véhicules',
}

DRONE_VENUE_NAMES = {
    'ambrosia': 'Ambrosia',
    'balsero': 'Balsero',
    'buckskinswamp': 'Buckskin Swamp',
    'capri': 'Capri',
    'daltonisland': 'Dalton Island',
    'downtown': 'Downtown Vice City',
    'draperisland': 'Draper Island',
    'hamlet': 'Hamlet',
    'millport': 'Millport',
    'moreausawmill': 'Moreau Sawmill',
    'portgellhorn': 'Port Gellhorn',
    'vicebeach': 'Vice Beach',
    'waningsands': 'Waning Sands',
    'watsonbay': 'Watson Bay',
}

POOL_VENUE_NAMES = {
    'pooldelights': 'Delights',
    'poolkowaachobee': 'Kowaachobee',
    'poolrustyanchor': 'The Rusty Anchor',
    'poolskeetersbar': "Skeeter's Bar",
    'poolthethirstywolf': 'The Thirsty Wolf',
    'poolzoticos': "Zotico's",
    '02ee1e5a': 'Adversaire secret',
}

SHOOTING_TIER_FR = {
    'beginner': 'Débutant',
    'intermediate': 'Intermédiaire',
    'advanced': 'Avancé',
    'expert': 'Expert',
}

STUNT_FR = {
    'jumps': 'Sauts uniques',
    'base': 'Base jumps (parachute)',
    'bridges': 'Vols sous les ponts & vols sur la tranche',
}

ACT2_FR = {
    'videogames': 'Jeux d’arcade',
    'races': 'Courses de rue / tout-terrain',
    'racechallenges': 'Défis de course (Or)',
    'shootingranges': 'Stands de tir (Or)',
    'pool': 'Adversaires de billard',
    'minigolf': 'Parcours de mini-golf',
    'drones': 'Courses de drones',
    'bret': 'Target Decks de Bret',
}

COLLECTIBLE_FR = {
    'magazines': 'Magazines, livres & comics',
    'bookswaps': 'Échanges de livres (Book Swaps)',
    'cards': 'Cartes à collectionner (15 sets)',
    'watches': 'Montres de luxe (Styles)',
    'magazinestyles': 'Styles de magazines',
    'flamingos': 'Flamants de cocaïne',
    'underwater': 'Découvertes sous-marines',
    'waink': 'Lieux WAiNK à scanner',
    'playlists': 'Playlists musicales uniques',
    'kenton': 'Trésors de Kenton (5 sets)',
    'extras': 'Collectibles bonus (Ahol, doublons, météorites)',
    'scantargets': 'Cibles de scan (Sous-marin + WAiNK)',
    'unidentified': 'Collectibles non identifiés',
}

COMPENDIUM_FR = {
    'animals': 'Animaux',
    'vehicles': 'Véhicules',
    'weapons': 'Armes',
}

REPORT_CACHE = {}
MEDIA_CACHE = {}
_MEDIA_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'


def _elevation_hint(x, y, z):
    """Use official ground.bin.gz elevation grid to tell exact floor / rooftop / underwater / bridge level."""
    try:
        xf, yf, zf = float(x), float(y), float(z)
    except Exception:
        return None
    try:
        g = teleport.ground(xf, yf, 'street')
        street = g.get('street')
        high = g.get('high')
        deck = bool(g.get('deck'))
        conf = g.get('confidence')
        if street is None:
            return {'label': f'🌊 Sur/sous l’eau (Z {round(zf)} m)', 'relM': None}
        diff = zf - float(street)
        if zf < -1.5:
            return {'label': f'🌊 Sous l’eau ({round(zf)} m)', 'relM': round(diff, 1)}
        if deck and high is not None and abs(zf - float(high)) < 4.0 and diff > 3.0:
            return {'label': f'🌉 Sur un pont / viaduc (+{round(diff)} m)', 'relM': round(diff, 1)}
        if diff >= 3.5:
            floor = max(1, int(round(diff / 3.8)))
            return {'label': f'🏢 En hauteur / ~{floor}e étage ou toit (+{round(diff)} m au-dessus du sol)', 'relM': round(diff, 1)}
        if diff <= -2.5:
            return {'label': f'🕳️ En contrebas / sous-sol / sous pont ({round(diff)} m sous la rue)', 'relM': round(diff, 1)}
        if conf == 'shore':
            return {'label': f'🏖️ Plage / bord de l’eau (au sol, Z {round(zf)} m)', 'relM': round(diff, 1)}
        return {'label': f'🏠 Au niveau du sol / rue (Z {round(zf)} m)', 'relM': round(diff, 1)}
    except Exception as e:
        if 'teleport_water' in str(e):
            return {'label': f'🌊 Dans l’eau / sous-marin (Z {round(zf)} m)', 'relM': None}
        if zf < -1.5:
            return {'label': f'🌊 Sous l’eau (Z {round(zf)} m)', 'relM': None}
        if zf > 22:
            return {'label': f'🏢 En hauteur / toit (Z {round(zf)} m)', 'relM': None}
        return {'label': f'🏠 Niveau sol (Z {round(zf)} m)', 'relM': None}


def _fetch_location_media(query: str, cat: str = '', area: str = '', x=None, y=None, z=None):
    """Return ONLY strictly verified exact-location photos/videos (ZERO random/generic images!) + real ground elevation."""
    raw_q = ' '.join(str(query or '').split()).strip()
    cat_s = ' '.join(str(cat or '').split()).strip()
    area_s = ' '.join(str(area or '').split()).strip()

    elev = _elevation_hint(x, y, z) if (x is not None and y is not None and z is not None) else None

    # Detect whether this pin has a REAL unique name (e.g. "Angel Cienfuegos - Pink", "Ajax Gym")
    # vs a generic numbered pin (e.g. "Cocaine Flamingo #42", "Stunt Jump #18", "Doublon #73").
    clean_q = re.sub(r'\s*#\d+\b', '', raw_q).strip()
    clean_q_no_variant = re.sub(r'\s*[-–(]\s*(standard|pink|blue|red|gold|silver|green|orange|purple|teal|black|white|dark|light|deep|bright|dusty|navy)[^)]*\)?\s*$', '', clean_q, flags=re.IGNORECASE).strip()

    generic_words = {
        'cocaine', 'flamingo', 'flamingos', 'flamant', 'flamants', 'stunt', 'jump', 'jumps', 'saut', 'sauts',
        'doublon', 'doublons', 'doubloon', 'doubloons', 'meteorite', 'meteorites', 'hoop', 'hoops', 'panier',
        'bridge', 'bridges', 'pont', 'ponts', 'knife', 'flight', 'base', 'safe', 'safes', 'coffre', 'coffres',
        'atm', 'atms', 'easter', 'egg', 'eggs', 'standout', 'standouts', 'card', 'cards', 'carte', 'cartes',
        'collectible', 'collectibles', 'location', 'locations', 'point', 'underwater', 'meditation', 'magazine',
        'magazines', 'book', 'books', 'waink', 'landmark', 'landmarks', 'playlist', 'playlists', 'kenton',
        'wyman', 'watch', 'watches', 'gun', 'store', 'stores', 'bank', 'banks', 'shop', 'shops', 'gym', 'gyms',
        'the', 'and', 'for', 'les', 'des', 'une', 'sur', 'sous', 'dans', 'with', 'gta', 'vice', 'city', 'leonida',
    }
    def _norm_ascii(s):
        return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode('ascii').lower()).strip()

    distinct_tokens = [w for w in _norm_ascii(clean_q_no_variant).split() if len(w) >= 3 and w not in generic_words]
    is_numbered_generic = bool(re.search(r'#\d+\b', raw_q)) or len(distinct_tokens) == 0

    guide_query = ' '.join(p for p in ['GTA 6', clean_q or cat_s, area_s if area_s and area_s.lower() not in clean_q.lower() else '', 'location'] if p)
    base_res = {
        'ok': True,
        'query': guide_query,
        'exactOnly': True,
        'hasSpecificName': not is_numbered_generic,
        'elevation': elev,
        'images': [],
        'videos': [],
        'youtubeSearchUrl': 'https://www.youtube.com/results?search_query=' + urllib.parse.quote(guide_query),
        'googleImagesUrl': 'https://www.google.com/search?tbm=isch&q=' + urllib.parse.quote(guide_query),
    }

    # NEVER fetch random Bing/YouTube images for generic numbered pins ("Flamingo #42", "Stunt Jump #18")!
    if is_numbered_generic:
        return base_res

    cache_key = ('strict|' + clean_q.lower() + '|' + cat_s.lower())
    now = time.time()
    cached = MEDIA_CACHE.get(cache_key)
    if cached and (now - cached['ts']) < 1800:
        res = dict(cached['data'])
        res['elevation'] = elev
        return res

    # Strict search query focused on THIS exact named object/place
    strict_q = f'GTA 6 "{clean_q_no_variant}" location' if len(distinct_tokens) >= 2 else f'GTA 6 {clean_q} {cat_s} location'

    bad_url_bits = (
        'logo', 'icon', 'avatar', 'favicon', 'phone.webp', 'leonida.webp', 'full-map',
        'map-locations', 'all-480', 'all-125', 'all-100', 'gta-online', 'gta5', 'gtav',
        'san-andreas', 'los-santos', 'cayo-perico', 'sportskeeda', 'wikimedia',
    )

    def _matches_exact_target(title: str, url_str: str) -> bool:
        hay = _norm_ascii(f'{title} {url_str}')
        u_low = str(url_str or '').lower()
        if any(b in u_low for b in bad_url_bits):
            return False
        if any(bad in hay for bad in ('gta online', 'gta 5', 'gta v', 'san andreas', 'los santos', 'cayo perico')):
            if not any(good in hay for good in ('gta 6', 'gta6', 'gta vi', 'leonida', 'vice city')):
                return False
        # Must match ALL distinctive words of the target name (up to 3 key words) so we NEVER show random images!
        req_toks = distinct_tokens[:3]
        return all(tok in hay for tok in req_toks)

    images_out = []
    videos_out = []

    def _fetch_yt_exact():
        try:
            url = 'https://www.youtube.com/results?search_query=' + urllib.parse.quote(strict_q)
            req = urllib.request.Request(url, headers={'User-Agent': _MEDIA_UA, 'Accept-Language': 'en-US,en;q=0.9'})
            with urllib.request.urlopen(req, timeout=6.0) as r:
                body = r.read().decode('utf-8', errors='replace')
            seen = set()
            for m in re.finditer(r'"videoId":"([a-zA-Z0-9_-]{11})".{0,1800}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)+)"', body):
                vid, raw_t = m.group(1), m.group(2)
                if vid in seen:
                    continue
                seen.add(vid)
                try:
                    title = json.loads('"' + raw_t + '"')
                except Exception:
                    title = raw_t
                if not _matches_exact_target(title, ''):
                    continue
                videos_out.append({
                    'id': vid,
                    'title': title[:110],
                    'thumb': f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg',
                    'url': f'https://www.youtube.com/watch?v={vid}',
                })
                if len(videos_out) >= 2:
                    break
        except Exception:
            pass

    def _fetch_bing_exact():
        try:
            url = 'https://www.bing.com/images/async?q=' + urllib.parse.quote(strict_q) + '&first=1&count=16&mmasync=1'
            req = urllib.request.Request(url, headers={'User-Agent': _MEDIA_UA, 'Accept-Language': 'en-US,en;q=0.9'})
            with urllib.request.urlopen(req, timeout=6.0) as r:
                body = r.read().decode('utf-8', errors='replace')
            seen = set()
            for m in re.finditer(r'm="(\{[^"]+?\})"', body):
                try:
                    obj = json.loads(html_lib.unescape(m.group(1)))
                    murl = str(obj.get('murl') or '')
                    turl = str(obj.get('turl') or murl)
                    title = str(obj.get('t') or '')
                    purl = str(obj.get('purl') or '')
                    if not turl.startswith('http') or 'ODF.' in turl:
                        continue
                    # Only accept if the screenshot/guide title & URL STRICTLY match THIS exact object!
                    if not _matches_exact_target(title, murl + ' ' + purl):
                        continue
                    if murl in seen or turl in seen:
                        continue
                    seen.add(murl); seen.add(turl)
                    images_out.append({
                        'img': murl or turl,
                        'thumb': turl,
                        'title': title[:110],
                        'source': purl,
                    })
                    if len(images_out) >= 3:
                        break
                except Exception:
                    continue
        except Exception:
            pass

    t1 = threading.Thread(target=_fetch_yt_exact, daemon=True)
    t2 = threading.Thread(target=_fetch_bing_exact, daemon=True)
    t1.start(); t2.start()
    t1.join(timeout=6.5); t2.join(timeout=6.5)

    res = dict(base_res)
    res['images'] = images_out
    res['videos'] = videos_out
    if len(MEDIA_CACHE) > 200:
        MEDIA_CACHE.clear()
    MEDIA_CACHE[cache_key] = {'ts': now, 'data': res}
    return res


def parse_param_sfo(sfo_path: Path):
    """Lightweight read-only parser for PS5 param.sfo (extracts SUBTITLE and PARAMS)."""
    out = {}
    if not sfo_path.is_file():
        return out
    try:
        raw = sfo_path.read_bytes()
        if len(raw) < 20 or raw[:4] != b'\x00PSF':
            return out
        key_off, data_off, count = struct.unpack_from('<III', raw, 8)
        for i in range(count):
            entry_off = 20 + i * 16
            if entry_off + 16 > len(raw):
                break
            k_off, fmt, d_len, d_max, d_off = struct.unpack_from('<HHIII', raw, entry_off)
            k_start = key_off + k_off
            k_end = raw.find(b'\x00', k_start)
            if k_end == -1:
                continue
            key = raw[k_start:k_end].decode('utf-8', errors='replace')
            val_raw = raw[data_off + d_off:data_off + d_off + d_len]
            if key == 'PARAMS':
                out[key] = val_raw
            elif fmt in (0x0204, 0x0004):
                out[key] = val_raw.rstrip(b'\x00').decode('utf-8', errors='replace')
            elif fmt == 0x0404 and len(val_raw) == 4:
                out[key] = struct.unpack('<I', val_raw)[0]
            else:
                out[key] = val_raw
    except Exception:
        pass
    return out


def _parse_saved_at_iso(saved_at):
    """Convert ISO UTC string from savetimes (e.g. '2026-12-15T12:42:04Z') into local display string & Unix timestamp."""
    if not saved_at:
        return None, 0.0
    try:
        s = str(saved_at).strip()
        if s.endswith('Z'):
            s = s[:-1] + '+00:00'
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        local_dt = dt.astimezone()
        return local_dt.strftime('%d/%m/%Y %H:%M'), dt.timestamp()
    except Exception:
        return None, 0.0


def discover_saves():
    """Find all unique decrypted GTA 6 story saves stored locally (strictly read-only, deduplicated by content hash)."""
    roots = []
    for candidate in (
        SAVEGARAGE_DATA_DIR / 'consoles',
        SAVE_GARAGE_APP / 'data' / 'consoles',
    ):
        if candidate not in roots:
            roots.append(candidate)
    local_app = os.environ.get('LOCALAPPDATA')
    if local_app:
        roots.append(Path(local_app) / 'SaveGarage' / 'consoles')

    raw_found = []
    seen_paths = set()
    for root in roots:
        if not root.is_dir():
            continue
        for dec_dir in root.glob('*/sessions/*/dec/*'):
            if not dec_dir.is_dir():
                continue
            slot_folder = dec_dir.name
            candidates = []
            mem = dec_dir / 'memory.dat'
            if mem.is_file():
                candidates.append(mem)
            for sarc in sorted(dec_dir.glob('SARC*')):
                if sarc.is_file():
                    candidates.append(sarc)
            for f in candidates:
                resolved = str(f.resolve())
                if resolved in seen_paths:
                    continue
                seen_paths.add(resolved)
                try:
                    st = f.stat()
                    b = f.read_bytes()
                    content_hash = hashlib.sha256(b).hexdigest()[:16]
                    sfo = parse_param_sfo(dec_dir / 'sce_sys' / 'param.sfo')
                    saved_at = None
                    if sfo.get('PARAMS'):
                        try:
                            saved_at = savetimes.from_params(sfo.get('PARAMS'))
                        except Exception:
                            saved_at = None
                    saved_at_local, saved_at_ts = _parse_saved_at_iso(saved_at)
                    session_name = dec_dir.parents[1].name
                    label = sfo.get('SUBTITLE') or slot_folder
                    # Quick overall % check
                    overall_pct = None
                    try:
                        ck = checklist.read(b, items=False)
                        overall_pct = round(float(ck['overall']['stored']), 2)
                    except Exception:
                        overall_pct = None
                    raw_found.append({
                        'id': resolved,
                        'hash': content_hash,
                        'slot': slot_folder,
                        'file': f.name,
                        'session': session_name,
                        'subtitle': label,
                        'savedAt': saved_at,
                        'savedAtLocal': saved_at_local,
                        'savedAtTs': saved_at_ts,
                        'mtime': st.st_mtime,
                        'mtimeIso': saved_at_local or datetime.fromtimestamp(st.st_mtime).strftime('%d/%m/%Y %H:%M'),
                        'size': st.st_size,
                        'overall': overall_pct,
                        'isAutosave': slot_folder == 'sdimg_sce_sdmemory',
                    })
                except Exception:
                    continue

    # Deduplicate identical saves copied across multiple Save Garage sessions (slotreuse)
    # Keep the entry from the newest session / mtime for each unique content hash
    raw_found.sort(key=lambda x: (x['session'], x['mtime']), reverse=True)
    dedup = []
    seen_hashes = set()
    for item in raw_found:
        h = item['hash']
        if h in seen_hashes:
            continue
        seen_hashes.add(h)
        dedup.append(item)

    # Sort final list by REAL PS5 save timestamp (newest played save first!), fallback to mtime
    dedup.sort(key=lambda x: (x['savedAtTs'] or 0.0, x['mtime']), reverse=True)
    for idx, item in enumerate(dedup):
        item['index'] = idx
        item['isLatest'] = (idx == 0)
        item['statusTag'] = 'NEW' if idx == 0 else 'ANCIEN'
    return dedup


def build_report(save_path: Path, meta: dict):
    """Run all Save Garage read-only analyzers on the decrypted save and normalize for the French tracker UI."""
    st = save_path.stat()
    cache_key = (str(save_path), st.st_mtime_ns, st.st_size)
    if cache_key in REPORT_CACHE:
        return REPORT_CACHE[cache_key]

    b = save_path.read_bytes()
    parts = {}
    errors = {}

    reader_list = [
        ('stunts', lambda: savedit.stunts(savedit.section(b, money.SEC_STAT))),
        ('compendium', lambda: compendium.read(b)),
        ('discovery', lambda: discovery.read(b)),
        ('challenges', lambda: challenges.read(b)),
        ('gyms', lambda: gyms.read(b)),
        ('activities', lambda: activities.read(b)),
        ('tasks', lambda: tasks.read(b)),
        ('gangs', lambda: gangs.read(b)),
        ('robberies', lambda: robberies.read(b)),
        ('fencing', lambda: fencing.read(b)),
        ('activities2', lambda: activities2.read(b)),
        ('hoops', lambda: hoops.read(b)),
        ('vehicles', lambda: vehicles_compendium.read(b)),
        ('collectibles', lambda: collectibles.read(b)),
        ('missedEvents', lambda: socialposts.read(b)),
        ('sidemissions', lambda: sidemissions.read(b)),
        ('trophies', lambda: trophydata.read(b)),
        ('player', lambda: player.read(b)),
        ('money', lambda: money.scan(b)),
        ('teleport', lambda: teleport.read(b)),
        ('garage', lambda: garage.read(b)),
        ('guns', lambda: guns.read(b)),
        ('levels', lambda: levels.read(b)),
        ('cheats', lambda: challenges.read_cheats(b)),
        ('storyMissions', lambda: missions.read(b)),
        ('fog', lambda: fog.read(b)),
        ('radio', lambda: radio.read(b)),
        ('rangeRewards', lambda: rangerewards.read(b)),
        ('contacts', lambda: phonecontacts.read(b)),
        ('news', lambda: newsapp.read(b)),
        ('outfits', lambda: outfits.read(b)),
        ('tattoos', lambda: tattoos.read(b)),
        ('watches', lambda: hideoutwatches.read(b)),
    ]

    for key, fn in reader_list:
        try:
            parts[key] = fn()
        except Exception as e:
            parts[key] = None
            errors[key] = str(e)

    ck = checklist.read(b, parts=parts)

    # Enrich checklist lines with French labels + map category links
    ck_lines = []
    for ln in ck.get('lines', []):
        item = dict(ln)
        item['labelFr'] = CHECKLIST_FR.get(ln['key'], ln['label'])
        item['sectionFr'] = CHECKLIST_GROUP_FR.get(ln['key'], SECTION_FR.get(ln['section'], ln['section']))
        item['mapCat'] = guides.CHECKLIST_MAP_CAT.get(ln['key'])
        ck_lines.append(item)

    # Enrich all 80 challenges with French titles, objectives, tips & map links
    ch_raw = parts.get('challenges')
    ch_enriched = None
    if isinstance(ch_raw, dict):
        ch_enriched = dict(ch_raw)
        cats_out = []
        for cat in ch_raw.get('categories') or []:
            cat_copy = dict(cat)
            cat_key = cat.get('key')
            cat_fr = {
                'combat': 'Combat',
                'criminal': 'Criminel',
                'exploration': 'Exploration',
                'fitness': 'Fitness',
                'shopping': 'Shopping',
                'sports': 'Sports',
                'survival': 'Survie',
                'vehicle': 'Véhicules',
            }.get(cat_key, cat.get('label'))
            cat_copy['labelFr'] = cat_fr
            guide_map = guides.CHALLENGE_GUIDES.get(cat_key, {})
            ch_list = []
            for c in cat.get('challenges') or []:
                cc = dict(c)
                n = c.get('n')
                g = guide_map.get(n)
                if g:
                    cc['titleFr'], cc['titleEn'], cc['objectiveFr'], cc['tipFr'], cc['mapCat'] = g
                    if not cc.get('title') or str(cc.get('title')).lower().endswith('challenge ' + str(n)):
                        cc['title'] = cc['titleEn']
                    if not cc.get('description'):
                        cc['description'] = cc['objectiveFr']
                ch_list.append(cc)
            cat_copy['challenges'] = ch_list
            cats_out.append(cat_copy)
        ch_enriched['categories'] = cats_out

    # Player position for the official map
    tp_raw = parts.get('teleport') or {}
    player_pos = None
    if isinstance(tp_raw.get('position'), (list, tuple)) and len(tp_raw['position']) >= 2:
        pos = tp_raw['position']
        player_pos = {
            'x': pos[0],
            'y': pos[1],
            'z': pos[2] if len(pos) > 2 else 0,
            'character': tp_raw.get('character'),
            'area': tp_raw.get('area'),
        }
    elif isinstance(tp_raw.get('position'), dict) and 'x' in tp_raw['position']:
        pos = tp_raw['position']
        player_pos = {
            'x': pos.get('x'),
            'y': pos.get('y'),
            'z': pos.get('z', 0),
            'character': tp_raw.get('character'),
            'area': tp_raw.get('area'),
        }

    # Enrich stunts
    stunts_raw = parts.get('stunts') or {}
    stunt_map = {'jumps': 'stunt-jumps', 'base': 'base-jumps', 'bridges': 'under-bridges'}
    stunt_groups = []
    for g in stunts_raw.get('groups') or []:
        sg = dict(g)
        sg['labelFr'] = STUNT_FR.get(g.get('id'), g.get('label'))
        sg['mapCat'] = stunt_map.get(g.get('id'))
        sg.pop('doneKeys', None)
        stunt_groups.append(sg)

    # Enrich activities2 with clean human-readable labels, medals & real completion states
    act2_raw = parts.get('activities2') or {}
    act2_map = {
        'videogames': 'arcade', 'races': 'races', 'racechallenges': 'races',
        'shootingranges': 'shooting-ranges', 'pool': 'pool', 'minigolf': 'minigolf',
        'drones': 'drone-races',
    }
    act2_lines = []
    for ln in act2_raw.get('lines') or []:
        akey = ln.get('key')
        raw_items = ln.get('items') or []
        clean_items = []
        summary_meta = None

        if akey == 'drones':
            for it in raw_items:
                vid = str(it.get('id') or '')
                routes = it.get('routes') or []
                rc = int(it.get('routesCompleted') or 0)
                topfun_ok = rc > 0 or any((rt.get('state') or 0) >= 3 for rt in routes)
                clean_items.append({
                    'id': vid,
                    'label': DRONE_VENUE_NAMES.get(vid, vid.replace('_', ' ').title()),
                    'routesCompleted': rc,
                    'routesTotal': len(routes) or 3,
                    'routes': routes,
                    'topFunWon': topfun_ok,
                    'completed': rc >= (len(routes) or 3),
                })
            won_venues = sum(1 for x in clean_items if x['topFunWon'])
            summary_meta = f"{won_venues}/{len(clean_items)} lieux Top Fun gagnés • {ln.get('done', 0)}/{ln.get('of', 42)} tracés complets (100 %)"
        elif akey == 'shootingranges':
            for it in raw_items:
                rlbl = it.get('rangeLabel') or it.get('range') or it.get('id')
                tier = SHOOTING_TIER_FR.get(str(it.get('tier') or '').lower(), str(it.get('tier') or ''))
                vname = 'Griffin' if it.get('venue') == 'griffin' else ('Rodgers Ranch' if it.get('venue') == 'rodgers' else str(it.get('venue') or ''))
                mname = str(it.get('medalName') or 'none').lower()
                clean_items.append({
                    'id': it.get('id'),
                    'label': f"{rlbl} — {tier}" if tier else rlbl,
                    'rangeLabel': rlbl,
                    'venue': it.get('venue'),
                    'venueLabel': vname,
                    'medalName': mname,
                    'gold': mname == 'gold',
                    'bestScore': it.get('bestScore'),
                    'completed': mname == 'gold',
                })
            g_cnt = sum(1 for x in clean_items if x['medalName'] == 'gold')
            s_cnt = sum(1 for x in clean_items if x['medalName'] == 'silver')
            b_cnt = sum(1 for x in clean_items if x['medalName'] == 'bronze')
            summary_meta = f"🥇 {g_cnt} Or • 🥈 {s_cnt} Argent • 🥉 {b_cnt} Bronze (sur {len(clean_items)} défis)"
        elif akey == 'pool':
            for it in raw_items:
                pid = str(it.get('id') or '')
                won = bool(it.get('flag') or (it.get('gamesWon') or 0) > 0)
                clean_items.append({
                    'id': pid,
                    'label': POOL_VENUE_NAMES.get(pid, pid),
                    'flag': bool(it.get('flag')),
                    'gamesWon': int(it.get('gamesWon') or 0),
                    'won': won,
                    'completed': won,
                })
        elif akey == 'videogames':
            for it in raw_items:
                clean_items.append({
                    'id': it.get('id'),
                    'label': it.get('label') or it.get('id'),
                    'started': bool(it.get('started')),
                    'completed': bool(it.get('completed')),
                })
            st_n = sum(1 for x in clean_items if x['started'])
            cp_n = sum(1 for x in clean_items if x['completed'])
            summary_meta = f"{st_n}/{len(clean_items)} lancées (100 %) • {cp_n}/{len(clean_items)} terminées jusqu’au bout (Trophée Stick Fiddler)"
        elif akey == 'races':
            won_n = sum(1 for it in raw_items if (it.get('won') or 0) > 0)
            played_n = sum(1 for it in raw_items if (it.get('played') or 0) > 0)
            summary_meta = f"{won_n} courses uniques gagnées • {played_n} essayées (sur {len(raw_items)} tracés dans le jeu) — 30 requis pour le 100 %, 20 pour le trophée"
            clean_items = []
        elif akey == 'racechallenges':
            g_cnt = sum(1 for it in raw_items if it.get('gold') or it.get('medalName') == 'gold')
            s_cnt = sum(1 for it in raw_items if it.get('medalName') == 'silver')
            b_cnt = sum(1 for it in raw_items if it.get('medalName') == 'bronze')
            summary_meta = f"🥇 {g_cnt} Or • 🥈 {s_cnt} Argent • 🥉 {b_cnt} Bronze (sur {len(raw_items)} défis — 10 Or requis pour le 100 %)"
            clean_items = []
        else:
            clean_items = raw_items

        al = {
            'key': akey,
            'label': ln.get('label'),
            'labelFr': ACT2_FR.get(akey, ln.get('label')),
            'mapCat': act2_map.get(akey),
            'done': ln.get('done', 0),
            'of': ln.get('of') or ln.get('itemsTotal') or 0,
            'itemsTotal': ln.get('itemsTotal', 0),
            'summaryText': summary_meta,
            'items': clean_items,
        }
        act2_lines.append(al)

    # Enrich collectibles (clean, zero weird mixed buckets!)
    col_raw = parts.get('collectibles') or {}
    col_map = {
        'magazines': 'reading', 'bookswaps': 'book-swaps', 'cards': 'cards',
        'watches': 'watches', 'magazinestyles': 'style-magazines', 'flamingos': 'flamingos',
        'underwater': 'underwater', 'waink': 'landmarks', 'playlists': 'playlists',
        'kenton': 'kenton', 'extras': 'doubloons',
    }
    col_by_key = {}
    col_cats = []
    for c in col_raw.get('categories') or []:
        ck_key = c.get('key')
        line_info = c.get('line') or {}
        rec = {
            'key': ck_key,
            'label': c.get('label'),
            'labelFr': COLLECTIBLE_FR.get(ck_key, c.get('label')),
            'mapCat': col_map.get(ck_key),
            'found': c.get('found', 0),
            'entries': c.get('entries', 0),
            'checklistValue': line_info.get('value'),
            'checklistOf': line_info.get('of'),
            'checklistPercent': line_info.get('percent'),
            'named': list((c.get('named') or {}).keys()) if isinstance(c.get('named'), dict) else [],
            'sets': c.get('sets'),
        }
        col_by_key[ck_key] = rec
        col_cats.append(rec)

    ck_lookup_early = {ln['key']: ln for ln in ck_lines}
    col_other_early = col_raw.get('other') or {}
    gd_early = col_other_early.get('goldDoubloons') or {}
    gd_found_n = len(gd_early.get('foundNumbers') or []) if isinstance(gd_early, dict) else 0
    gd_total_n = int(gd_early.get('total') or 25) if isinstance(gd_early, dict) else 25

    def _c_rec(k):
        return col_by_key.get(k) or {}

    collectibles_clean = {
        'required100': [
            {
                'key': 'kenton',
                'labelFr': 'Collections Kenton',
                'current': int((ck_lookup_early.get('kenton') or {}).get('value') or 0),
                'target': int((ck_lookup_early.get('kenton') or {}).get('of') or 5),
                'unit': 'sets',
                'detail': f"{_c_rec('kenton').get('found', 0)} / {_c_rec('kenton').get('entries', 34)} objets trouvés",
                'mapCat': 'kenton',
            },
            {
                'key': 'cardsets',
                'labelFr': 'Sets de cartes à collectionner',
                'current': int((ck_lookup_early.get('cardsets') or {}).get('value') or 0),
                'target': int((ck_lookup_early.get('cardsets') or {}).get('of') or 15),
                'unit': 'sets',
                'detail': f"{_c_rec('cards').get('found', 0)} / {_c_rec('cards').get('entries', 480)} cartes (15 sets sur 18 requis)",
                'mapCat': 'cards',
            },
            {
                'key': 'waink',
                'labelFr': 'Lieux WAiNK scannés',
                'current': int((ck_lookup_early.get('waink') or {}).get('value') or 0),
                'target': int((ck_lookup_early.get('waink') or {}).get('of') or 100),
                'unit': 'lieux',
                'detail': '100 lieux requis pour le 100 % et le trophée You WAiNKer!',
                'mapCat': 'landmarks',
            },
            {
                'key': 'underwater',
                'labelFr': 'Découvertes sous-marines',
                'current': int((ck_lookup_early.get('underwater') or {}).get('value') or _c_rec('underwater').get('found', 0)),
                'target': int((ck_lookup_early.get('underwater') or {}).get('of') or 33),
                'unit': 'épaves',
                'detail': 'Épaves, coffres et sites sous-marins à scanner',
                'mapCat': 'underwater',
            },
            {
                'key': 'magazines',
                'labelFr': 'Magazines, livres & comics',
                'current': int((ck_lookup_early.get('magazines') or {}).get('value') or 0),
                'target': int((ck_lookup_early.get('magazines') or {}).get('of') or 30),
                'unit': 'trouvés',
                'detail': f"Magazines : {_c_rec('magazines').get('found', 0)}/{_c_rec('magazines').get('entries', 24)} • Échanges de livres : {_c_rec('bookswaps').get('found', 0)}/{_c_rec('bookswaps').get('entries', 7)}",
                'mapCat': 'reading',
            },
            {
                'key': 'styles',
                'labelFr': 'Styles découverts',
                'current': int((ck_lookup_early.get('styles') or {}).get('value') or 0),
                'target': int((ck_lookup_early.get('styles') or {}).get('of') or 70),
                'unit': 'styles',
                'detail': f"Montres de luxe : {_c_rec('watches').get('found', 0)}/{_c_rec('watches').get('entries', 34)} • Styles magazines : {_c_rec('magazinestyles').get('found', 0)}/{_c_rec('magazinestyles').get('entries', 39)}",
                'mapCat': 'watches',
            },
            {
                'key': 'flamingos',
                'labelFr': 'Flamants de cocaïne détruits',
                'current': int(_c_rec('flamingos').get('found', 0)),
                'target': 100,
                'unit': 'flamants',
                'detail': f"100 requis pour le 100 % (sur {_c_rec('flamingos').get('entries', 125)} emplacements)",
                'mapCat': 'flamingos',
            },
            {
                'key': 'playlists',
                'labelFr': 'Playlists musicales uniques',
                'current': int(_c_rec('playlists').get('found', 0)),
                'target': 2,
                'unit': 'playlists',
                'detail': f"2 requises pour le 100 % (sur {_c_rec('playlists').get('entries', 5)} disponibles)",
                'mapCat': 'playlists',
            },
        ],
        'bonus': [
            {
                'key': 'watches',
                'labelFr': 'Montres de luxe (détail Styles)',
                'current': int(_c_rec('watches').get('found', 0)),
                'target': int(_c_rec('watches').get('entries', 34) or 34),
                'detail': 'Compte dans la ligne Styles découverts (70 requis)',
                'mapCat': 'watches',
            },
            {
                'key': 'magazinestyles',
                'labelFr': 'Styles de magazines (détail Styles)',
                'current': int(_c_rec('magazinestyles').get('found', 0)),
                'target': int(_c_rec('magazinestyles').get('entries', 39) or 39),
                'detail': 'Compte dans la ligne Styles découverts (70 requis)',
                'mapCat': 'style-magazines',
            },
            {
                'key': 'bookswaps',
                'labelFr': 'Échanges de livres (Book Swaps)',
                'current': int(_c_rec('bookswaps').get('found', 0)),
                'target': int(_c_rec('bookswaps').get('entries', 7) or 7),
                'detail': 'Compte dans la ligne Magazines, livres & comics (30 requis)',
                'mapCat': 'book-swaps',
            },
            {
                'key': 'doubloons',
                'labelFr': 'Doublons d’or (Bonus hors 100 %)',
                'current': gd_found_n,
                'target': gd_total_n,
                'detail': 'Collectible bonus caché de Leonida',
                'mapCat': 'doubloons',
            },
        ],
    }

    # Enrich compendium (animals, vehicles, weapons)
    comp_raw = parts.get('compendium') or {}
    comp_groups = []
    for t in comp_raw.get('types') or []:
        entries = []
        for e in t.get('entries') or []:
            entries.append({
                'id': e.get('id'),
                'label': e.get('label') or e.get('name') or e.get('id'),
                'discovered': bool(e.get('discovered')),
                'grade': e.get('grade'),
            })
        entries.sort(key=lambda x: (x['discovered'], (x['label'] or '').lower()))
        comp_groups.append({
            'group': t.get('group'),
            'labelFr': COMPENDIUM_FR.get(t.get('group'), t.get('group')),
            'discovered': t.get('discovered', 0),
            'candidates': t.get('candidates', len(entries)),
            'entries': entries,
        })

    # Gangs breakdown
    gangs_raw = parts.get('gangs') or {}
    gang_locs = gangs_raw.get('locations') or []
    gang_summary = gangs_raw.get('allGangs') or {}

    # Side missions & tasks
    sm_raw = parts.get('sidemissions') or {}
    tasks_raw = parts.get('tasks') or {}

    # Money balances (safe summary, no account IDs)
    money_raw = parts.get('money') or {}
    money_kind_fr = {
        'bank': 'Compte BuckMe',
        'savings': 'Épargne familiale',
        'cash': 'Argent liquide',
        'stash': 'Planque',
        'pending': 'En attente',
    }
    balances = []
    total_money = 0
    for it in money_raw.get('items') or []:
        if isinstance(it, dict) and 'value' in it:
            kind = it.get('kind') or ''
            val = int(it.get('value') or 0)
            if kind in ('bank', 'savings', 'cash', 'stash'):
                total_money += val
            lbl = money_kind_fr.get(kind) or it.get('label') or kind
            if val > 0 or kind in ('bank', 'savings', 'cash'):
                balances.append({'kind': kind, 'label': lbl, 'value': val})

    # Enrich robberies & fencing with French labels + map links
    rob_extra_fr = {
        'convenience': ('Supérettes entièrement braquées', 'convenience'),
        'liquor': ('Magasins d’alcool entièrement braqués', 'liquor'),
        'convenience_locations': ('Supérettes entièrement braquées', 'convenience'),
        'liquor_locations': ('Magasins d’alcool entièrement braqués', 'liquor'),
    }
    rob_lines_out = []
    for rl in (parts.get('robberies') or {}).get('lines') or []:
        r2 = dict(rl)
        rk = str(rl.get('key') or '')
        rlbl = str(rl.get('label') or '')
        if rk in CHECKLIST_FR:
            r2['labelFr'] = CHECKLIST_FR[rk]
            r2['mapCat'] = guides.CHECKLIST_MAP_CAT.get(rk)
        elif rk in rob_extra_fr:
            r2['labelFr'], r2['mapCat'] = rob_extra_fr[rk]
        elif 'CONVENIENCE' in rlbl.upper():
            r2['labelFr'], r2['mapCat'] = 'Supérettes entièrement braquées', 'convenience'
        elif 'LIQUOR' in rlbl.upper():
            r2['labelFr'], r2['mapCat'] = 'Magasins d’alcool entièrement braqués', 'liquor'
        else:
            r2['labelFr'] = rlbl
            r2['mapCat'] = guides.CHECKLIST_MAP_CAT.get(rk)
        rob_lines_out.append(r2)

    fence_lines_out = []
    for fln in (parts.get('fencing') or {}).get('lines') or []:
        f2 = dict(fln)
        fk = str(fln.get('key') or '')
        f2['labelFr'] = FENCING_FR.get(fk, CHECKLIST_FR.get(fk, fln.get('label')))
        fence_lines_out.append(f2)

    # Hoops scored vs total per county
    hoops_raw = parts.get('hoops') or {}
    hoops_by_county = {}
    for hp in hoops_raw.get('hoops') or []:
        cnty = hp.get('county') or 'Autre'
        entry = hoops_by_county.setdefault(cnty, {'scored': 0, 'total': 0})
        entry['total'] += 1
        if hp.get('scored'):
            entry['scored'] += 1

    # Player summary
    pl_raw = parts.get('player') or {}
    characters = []
    for ch in pl_raw.get('characters') or []:
        characters.append({
            'key': ch.get('key'),
            'name': ch.get('name'),
            'meter': ch.get('meter'),
            'skills': ch.get('skills'),
            'profile': ch.get('profile'),
            'profileTier': ch.get('profileTier'),
        })

    # Trophies (enriched with French Platinum guides + 100% exact PS5 profile_awards mirror + real save counters)
    tr_raw = parts.get('trophies') or {}
    tr_awards = tr_raw.get('awards')
    aw_list = (tr_awards.get('awards') or []) if isinstance(tr_awards, dict) else []
    has_full_awards = (len(aw_list) == 54)

    # Extract hidden PS5 profile award counters directly from challenges section:
    # - Award #46 (actions_speak_louder): integer counter "$0x7f35e4f5" / 500
    # - Award #23 (strangers_and_freaks): boolean entries "$0x7f35e4f5":true / 8
    crim_actions_done = None
    strangers_award_done = None
    try:
        ch_sec_txt = fl.Save(b).text(challenges.SEC)
        aw_raw_recs = challenges._awards(ch_sec_txt)
        if len(aw_raw_recs) == 54:
            s46, e46 = aw_raw_recs[46]['rec']
            m46 = re.search(rb'"\$0x7f35e4f5"\s*:\s*(\d+)', ch_sec_txt[s46:e46])
            if m46:
                crim_actions_done = int(m46.group(1))
            s23, e23 = aw_raw_recs[23]['rec']
            c23 = len(re.findall(rb'"\$0x7f35e4f5"\s*:\s*true\b', ch_sec_txt[s23:e23]))
            if c23 > 0 or aw_raw_recs[23]['done']:
                strangers_award_done = 8 if aw_raw_recs[23]['done'] else min(8, c23)
    except Exception:
        pass
    ck_by_key = {ln['key']: ln for ln in ck_lines}
    story_complete = bool((ck_by_key.get('story') or {}).get('done'))
    sm_story_raw = parts.get('storyMissions') or {}
    story_missions_done = {str(m.get('title') or '').lower() for m in (sm_story_raw.get('missions') or []) if m.get('done')}
    story_ch_done = {int(ch.get('n') or 0): (int(ch.get('done') or 0) >= int(ch.get('of') or 1) and int(ch.get('of') or 0) > 0) for ch in (sm_story_raw.get('chapters') or [])}
    story_mission_map = {
        'just_like_paradise': ('gone fishing', None),
        'paradise_lost': (None, 1),
        'tits_ass_drug_money': (None, 2),
        'vice_city_baby': (None, 3),
        'top_of_the_world_ma': (None, 4),
        'you_gotta_know': (None, 5),
        'trust': ('breakfast run', None),
        'break_the_bank': ('the cartel heist', None),
        'family_matters': ("child's play", None),
        'dwnfall': ('headliners', None),
        'hi_jacked': ('vcia takedown', None),
        'snow_storm': ('operation savage glory', None),
    }

    # Exact Top Fun venues count (14 Top Fun venues, win >= 1 drone race at EACH venue — NOT all 42 courses!)
    drones_line = next((ln for ln in (act2_lines or []) if ln.get('key') == 'drones'), None)
    drones_items = (drones_line.get('items') or []) if drones_line else []
    topfun_total = len(drones_items) or 14
    topfun_won = sum(
        1 for it in drones_items
        if (it.get('routesCompleted') or 0) > 0 or any((rt.get('state') or 0) >= 3 for rt in (it.get('routes') or []))
    )

    # Exact Stick Fiddler count (arcade games COMPLETED to the end, not just started!)
    vg_line = next((ln for ln in (act2_lines or []) if ln.get('key') == 'videogames'), None)
    vg_items = (vg_line.get('items') or []) if vg_line else []
    vg_completed = sum(1 for it in vg_items if it.get('completed'))
    vg_started = sum(1 for it in vg_items if it.get('started'))

    # Distinct gangs hit at least once + Kingpin Bowling check
    gangs_hit_set = {loc.get('gang') for loc in gang_locs if loc.get('gang') and (loc.get('cleared') or (loc.get('hits') or 0) > 0)}
    total_gangs_count = len({g.get('key') for g in (gangs_raw.get('gangs') or []) if g.get('key')}) or 9
    bowling_done = any('bowling' in str(loc.get('label') or '').lower() and (loc.get('cleared') or (loc.get('hits') or 0) > 0) for loc in gang_locs)

    # Muscle/Strength levels for Personal Best (Lucia max 4, Jason max 3)
    lv_raw = parts.get('levels') or {}
    muscle_vals = []
    muscle_max_tot = 0
    for ch_lv in lv_raw.get('characters') or []:
        lv_dict = ch_lv.get('levels') or {}
        st_obj = lv_dict.get('muscle') or lv_dict.get('strength') or {}
        if isinstance(st_obj.get('value'), (int, float)):
            mx = int(st_obj.get('max') or 4)
            muscle_vals.append((int(st_obj['value']), mx))
            muscle_max_tot += mx

    # Garage properties (Little Boxes) & Scooter Bros tracked vehicles
    gar_raw = parts.get('garage') or {}
    po_obj = gar_raw.get('propertiesOwned') or {}
    props_owned = int(po_obj.get('value') or 0)
    props_total = int(po_obj.get('rule') or 16) or 16
    tracked_vehs = sum(1 for v in (gar_raw.get('vehicles') or []) if v.get('tracked'))

    # Side-mission strands from tasks.sideMissions (Andy, Randy, Tyrone, Kenton)
    side_ms = tasks_raw.get('sideMissions') or []
    def _strand_progress(contact_kw):
        items = [m for m in side_ms if contact_kw in str(m.get('contact') or '').lower()]
        if not items:
            return None
        done_c = sum(1 for m in items if 'not done' not in str(m.get('state') or 'not done').lower())
        return done_c, len(items)

    # Distinct activity types played for Master of None (with EXACT missing activity names!)
    act_types_played = 0
    act_types_total = 0
    missing_act_names = []
    act_short_fr = {
        'videogames': 'Borne d’arcade',
        'races': 'Course',
        'racechallenges': 'Défi de course',
        'shootingranges': 'Stand de tir',
        'pool': 'Billard',
        'minigolf': 'Mini-golf',
        'drones': 'Course de drone',
        'bret': 'Chasse (Bret)',
    }
    for ln in (act2_lines or []):
        ak = ln.get('key')
        if ak in ('racechallenges', 'bret'):
            continue  # Not separate map activity types for Master of None
        act_types_total += 1
        if (ln.get('done') or 0) > 0:
            act_types_played += 1
        else:
            missing_act_names.append(act_short_fr.get(ak, ln.get('labelFr') or ak))
    act_types_total += 3  # hoops, gyms, meditation
    if (hoops_raw.get('scored') or 0) > 0:
        act_types_played += 1
    else:
        missing_act_names.append('Basket')
    if any(g.get('owned') for g in ((parts.get('gyms') or {}).get('gyms') or [])):
        act_types_played += 1
    else:
        missing_act_names.append('Salle de sport')
    med_done_c = len([sp for sp in (((parts.get('activities') or {}).get('meditation') or {}).get('spots') or []) if sp.get('done')])
    if med_done_c > 0 or (((parts.get('activities') or {}).get('meditation') or {}).get('done') or 0) > 0:
        act_types_played += 1
    else:
        missing_act_names.append('Méditation')

    trophies_out = []
    raw_trophies_list = tr_raw.get('trophies') or []
    for idx, t in enumerate(raw_trophies_list):
        t2 = dict(t)
        tid = t2.get('id')
        tg = guides.TROPHY_GUIDES.get(tid)
        if tg:
            t2['category'], t2['reqFr'], t2['tipFr'], t2['mapCat'], t2['tabLink'] = tg
        else:
            t2['category'] = 'Divers'
            t2['reqFr'] = t2.get('req')
            t2['tipFr'] = ''
            t2['mapCat'] = None
            t2['tabLink'] = None
        t_i18n = guides.TROPHY_I18N.get(tid) or {}
        t2['nameEn'] = t2.get('name') or tid
        t2['names'] = dict(t_i18n.get('names') or {'fr': t2['nameEn'], 'en': t2['nameEn']})
        t2['nameFr'] = t2['names'].get('fr') or t2['nameEn']
        t2['reqEn'] = t_i18n.get('reqEn') or t2.get('req') or ''
        t2['tipEn'] = t_i18n.get('tipEn') or ''
        t2['categoryNames'] = guides.TROPHY_CAT_I18N.get(t2['category'], {'fr': t2['category'], 'en': t2['category']})

        # 1. Fix inaccurate Save Garage counters for specific trophies
        if tid == 'top_fun' and drones_items:
            t2['state'] = 'done' if topfun_won >= topfun_total else ('partial' if topfun_won > 0 else 'none')
            t2['detail'] = {'value': topfun_won, 'of': topfun_total, 'unit': 'count'}
            if topfun_won >= topfun_total:
                t2['autoSource'] = f'{topfun_won}/{topfun_total} lieux Top Fun'
        elif tid == 'stick_fiddler' and vg_items:
            t2['state'] = 'done' if vg_completed >= 1 else 'none'
            t2['detail'] = {'value': vg_completed, 'of': 1, 'unit': 'count'}
            if vg_completed >= 1:
                t2['autoSource'] = f'{vg_completed} borne terminée'
            elif vg_started > 0:
                t2['missingHint'] = f'{vg_started} borne(s) déjà lancée(s), mais 0 terminée jusqu’au bout — finis n’importe laquelle !'
        elif tid == 'little_boxes' and props_total > 0:
            t2['state'] = 'done' if props_owned >= props_total else ('partial' if props_owned > 0 else 'none')
            t2['detail'] = {'value': props_owned, 'of': props_total, 'unit': 'count'}
            if props_owned >= props_total:
                t2['autoSource'] = f'{props_owned}/{props_total} garages'

        # 2. Extra progress details for counter-based trophies
        if t2.get('state') is None:
            if tid in story_mission_map:
                m_title, ch_n = story_mission_map[tid]
                is_done = story_complete or (m_title and m_title in story_missions_done) or (ch_n and story_ch_done.get(ch_n))
                t2['state'] = 'done' if is_done else 'none'
                t2['autoSource'] = 'Mission terminée' if is_done else 'Histoire'
            elif tid == 'you_wainker' and 'waink' in ck_by_key:
                w = ck_by_key['waink']
                val = int(w.get('value') or 0)
                t2['state'] = 'done' if val >= 100 else ('partial' if val > 0 else 'none')
                t2['detail'] = {'value': val, 'of': 100, 'unit': 'count'}
            elif tid == 'dont_touch_my_deck' and 'cardsets' in ck_by_key:
                cs = ck_by_key['cardsets']
                val = int(cs.get('value') or 0)
                t2['state'] = 'done' if val >= 3 else ('partial' if val > 0 else 'none')
                t2['detail'] = {'value': val, 'of': 3, 'unit': 'count'}
            elif tid == 'pest_control':
                hit_n = len(gangs_hit_set)
                t2['state'] = 'done' if hit_n >= total_gangs_count else ('partial' if hit_n > 0 else 'none')
                t2['detail'] = {'value': hit_n, 'of': total_gangs_count, 'unit': 'count'}
            elif tid == 'personal_best' and len(muscle_vals) == 2 and muscle_max_tot > 0:
                tot_m = sum(min(v, mx) for v, mx in muscle_vals)
                both_max = all(v >= mx for v, mx in muscle_vals)
                t2['state'] = 'done' if both_max else ('partial' if tot_m > 0 else 'none')
                t2['detail'] = {'value': tot_m, 'of': muscle_max_tot, 'unit': 'count'}
            elif tid == 'lets_go_bowling' and bowling_done:
                t2['state'] = 'done'
                t2['autoSource'] = 'Kingpin Bowling braqué'
            elif tid == 'on_the_spot':
                t2['state'] = 'done' if tracked_vehs >= 10 else ('partial' if tracked_vehs > 0 else 'none')
                t2['detail'] = {'value': tracked_vehs, 'of': 10, 'unit': 'count'}
            elif tid == 'master_of_none' and act_types_total > 0:
                t2['state'] = 'done' if act_types_played >= act_types_total else ('partial' if act_types_played > 0 else 'none')
                t2['detail'] = {'value': act_types_played, 'of': act_types_total, 'unit': 'count'}
                if missing_act_names:
                    t2['missingHint'] = 'Activités pas encore faites : ' + ', '.join(missing_act_names)
            elif tid == 'road_to_rehabilitation':
                sp = _strand_progress('andy')
                if sp:
                    t2['state'] = 'done' if sp[0] >= sp[1] else ('partial' if sp[0] > 0 else 'none')
                    t2['detail'] = {'value': sp[0], 'of': sp[1], 'unit': 'count'}
            elif tid == 'supply_and_demand':
                sp = _strand_progress('randy')
                if sp:
                    t2['state'] = 'done' if sp[0] >= sp[1] else ('partial' if sp[0] > 0 else 'none')
                    t2['detail'] = {'value': sp[0], 'of': sp[1], 'unit': 'count'}
            elif tid == 'spin_on_this':
                sp = _strand_progress('tyrone')
                if sp:
                    t2['state'] = 'done' if sp[0] >= sp[1] else ('partial' if sp[0] > 0 else 'none')
                    t2['detail'] = {'value': sp[0], 'of': sp[1], 'unit': 'count'}
            elif tid == 'this_was_no_boat_accident':
                sp = _strand_progress('kenton')
                if sp:
                    t2['state'] = 'done' if sp[0] >= sp[1] else ('partial' if sp[0] > 0 else 'none')
                    t2['detail'] = {'value': sp[0], 'of': sp[1], 'unit': 'count'}
            elif tid == 'actions_speak_louder' and crim_actions_done is not None:
                t2['state'] = 'done' if crim_actions_done >= 500 else ('partial' if crim_actions_done > 0 else 'none')
                t2['detail'] = {'value': crim_actions_done, 'of': 500, 'unit': 'count'}
            elif tid == 'strangers_and_freaks' and strangers_award_done is not None:
                t2['state'] = 'done' if strangers_award_done >= 8 else ('partial' if strangers_award_done > 0 else 'none')
                t2['detail'] = {'value': strangers_award_done, 'of': 8, 'unit': 'count'}

        # 3. Authoritative 1-to-1 PS5 Profile Trophy Mirror (awards[0..53] == TROPHIES[1..54])
        if has_full_awards and idx >= 1 and (idx - 1) < len(aw_list):
            aw_done_flag = bool(aw_list[idx - 1].get('done'))
            t2['ps5Award'] = aw_done_flag
            if aw_done_flag:
                t2['state'] = 'done'
                t2['autoSource'] = t2.get('autoSource') or 'Profil PS5'
                # Avoid showing a confusing incomplete counter on an already-unlocked PS5 trophy
                det = t2.get('detail')
                if isinstance(det, dict) and det.get('of') and (det.get('value') or 0) < det.get('of'):
                    t2['detail'] = None
                t2.pop('missingHint', None)
            else:
                if t2.get('state') == 'done':
                    det = t2.get('detail') or {}
                    t2['state'] = 'partial' if (det.get('value') or 0) > 0 and tid != 'stick_fiddler' else 'none'
                elif t2.get('state') is None:
                    t2['state'] = 'none'

        # 4. Crisp actionable missingHint for unobtained progressive trophies
        if t2.get('state') != 'done' and not t2.get('missingHint'):
            det = t2.get('detail') or {}
            if tid == 'maximum_withdrawal' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Plus qu’{left} coffre-fort de grande banque à braquer !" if left == 1 else f"Il reste {left} coffres-forts de grandes banques."
            elif tid == 'earn_cash_not_kudos' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Il reste {left} courses uniques à gagner."
            elif tid == 'positive_mental_attitude' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Il reste {left} spots de méditation (18 disponibles sur la carte)."
            elif tid == 'the_goodtime_state' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Il reste {left} zones de brouillard à survoler en avion/hélico."
            elif tid == 'the_shootist' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Il reste {left} médailles d’or aux stands de tir (Griffin & Rodgers Ranch)."
            elif tid == 'one_last_thing' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Il reste {left} défis à valider (priorise les défis faciles dans l’onglet Défis)."
            elif tid == 'actions_speak_louder' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Il reste {left} actions qui influencent ton Profil Criminel (active la notification ATH Profil Criminel)."
            elif tid == 'strangers_and_freaks' and det.get('of'):
                left = max(0, int(det['of']) - int(det.get('value') or 0))
                t2['missingHint'] = f"Plus qu’{left} série d’inconnus et détraqués à terminer !" if left == 1 else f"Il reste {left} séries d’inconnus et détraqués à terminer."

        trophies_out.append(t2)

    # Update Platinum trophy counter cleanly from profile awards
    aw_done = int((tr_awards or {}).get('done') or 0) if isinstance(tr_awards, dict) else 0
    for t2 in trophies_out:
        if t2.get('id') == 'vice_got_a_price':
            t2['ps5Award'] = (aw_done >= 54)
            t2['state'] = 'done' if aw_done >= 54 else ('partial' if aw_done > 0 else 'none')
            t2['detail'] = {'value': aw_done, 'of': 54, 'unit': 'count'}

    # Smart "Next Fastest Trophies" recommendations (ranks closest progress + verified quick wins!)
    quick_win_meta = {
        'in_the_beginning': (92, '⚡ 1 minute', 'Ocean View Hotel (Ocean Beach) : monte sur le toit-terrasse et bois un cocktail face à la mer', 'Ocean View Hotel (Ocean Beach): head to the rooftop terrace bar and drink a cocktail facing the ocean'),
        'ten_pin': (88, '⚡ 1 minute', 'À moto ou vélo sur Vice Beach : frappe 10 piétons au corps-à-corps (Carré) en moins de 60 s', 'On a bike/motorcycle at Vice Beach: kick 10 pedestrians (Square) within 60 seconds'),
        'gunslinger': (86, '⚡ 2 minutes', 'Aligne 5 tirs à la tête en un seul Mode Concentration (ex. opération de gang)', 'Chain 5 headshots inside a single Combat Focus (e.g. gang operation)'),
        'catch_me_if_you_can': (84, '⚡ 2 minutes', 'À VCIA : vole un gros jet à 2 étages amarré à une passerelle (E3/E4), décolle et vole 1 km', 'At VCIA: steal a 2-floor jet docked at a boarding bridge (E3/E4), take off & fly 1 km'),
        'capital_offense': (83, '⚡ 2 minutes', 'Chap. 3+ (Key Cloner) : vole la Banshee bleue chez Sunrise Premium Autos et fonce à travers la vitrine', 'Ch. 3+ (Key Cloner): steal the blue Banshee at Sunrise Premium Autos & smash through the front window'),
        'a_classic_blitz_play': (81, '⚡ 3 minutes', 'Achète un tuyau à Yasmani (10 000 $), ouvre le fourgon blindé au C4 et sème la police', 'Buy a tip from Yasmani ($10,000), blow open the armored truck with C4 & escape'),
        'bad_luck_i_guess': (80, '⚡ 3 minutes', 'Chap. 3+ (Lucia SEULE) : braque le Payday Loans de Little Cuba, vide les 3 caisses et fuis 100 % à pied !', 'Ch. 3+ (Lucia SOLO): rob Little Cuba Payday Loans, empty 3 registers & escape 100% on foot!'),
        'the_truth_is_out_there': (79, '⚡ 3 minutes', 'Kelly County après 2h du matin (SEUL) : suis les phares de la voiture vide dans les bois jusqu’à l’OVNI', 'Kelly County after 2:00 AM (SOLO): follow the vacant flashing car’s headlights into the woods to the UFO'),
        'sneakthief': (78, '⚡ 3 minutes', 'Chap. 3+ (Snap Gun) : porte arrière chez Richardson (code 6815), ne touche PAS à l’alarme, vide juste le coffre sans être vu', 'Ch. 3+ (Snap Gun): back door at Richardson (code 6815), do NOT touch the alarm switch, loot only the safe undetected'),
        'lets_go_bowling': (77, '⚡ 4 minutes', 'Kingpin Bowling (Port Gellhorn) : pille les 3 objets (montre SE, pompe billard, coffre 0300) et fuis', 'Kingpin Bowling (Port Gellhorn): loot all 3 valuables (SE watch, pool shotgun, safe 0300) & escape'),
        'challenging_tank': (76, '⚡ 5 minutes', 'Infiltre Mile Zero Air Station (Goose Key), vole un char Rhino et détruis des véhicules militaires', 'Infiltrate Mile Zero Air Station (Goose Key), steal a Rhino tank & destroy military vehicles'),
        'stick_fiddler': (85, '⚡ 5 minutes', 'Termine jusqu’aux crédits 1 jeu d’arcade (ex. Bang! For Your Buck à Key Lento)', 'Beat any arcade game to the end (e.g. Bang! For Your Buck at Key Lento)'),
        'fair_game': (82, '⚡ 5 minutes', 'Traque et abats 1 animal unique (légendaire) pour Bret Vogel', 'Track and hunt 1 unique (legendary) animal for Bret Vogel'),
    }
    quick_candidates = []
    for t2 in trophies_out:
        if t2.get('state') == 'done' or t2.get('id') == 'vice_got_a_price':
            continue
        tid = t2.get('id')
        det = t2.get('detail') or {}
        score = 0
        speed_tag = '🎯 En cours'
        reason = t2.get('missingHint') or t2.get('reqFr') or t2.get('req') or ''
        reason_en = t2.get('reqEn') or t2.get('req') or reason
        pct = 0.0
        if det.get('of') and det.get('value') is not None:
            pct = min(99.0, (float(det['value']) / max(1.0, float(det['of']))) * 100.0)
            val_i = int(det['value'])
            of_i = int(det['of'])
            left = max(0, of_i - val_i)
            if left == 0:
                score = 72
                speed_tag = '🎯 À valider en jeu'
            elif val_i > 0 and left == 1 and of_i <= 15:
                score = 99
                speed_tag = '🔥 Plus qu’1 !'
            elif val_i > 0 and 1 <= left <= 2 and of_i <= 12:
                score = 93
                speed_tag = f'🔥 Plus que {left} !'
            elif pct >= 70 and tid != 'a_long_road':
                score = 80 + pct * 0.12
                speed_tag = f'🔥 Presque fini ({int(pct)} %)'
            elif pct >= 45 and tid != 'a_long_road':
                score = 60 + pct * 0.15
                speed_tag = f'🔄 Bien avancé ({int(pct)} %)'
            elif val_i == 0 and of_i == 1:
                score = 79
                speed_tag = '🎯 1 seule action'
        if tid in quick_win_meta:
            q_score, q_tag, q_reason, q_reason_en = quick_win_meta[tid]
            if q_score > score:
                score, speed_tag = q_score, q_tag
                if not t2.get('missingHint'):
                    reason = q_reason
                    reason_en = q_reason_en
        if score > 0:
            quick_candidates.append({
                'id': tid,
                'name': t2.get('name'),
                'nameEn': t2.get('nameEn') or t2.get('name'),
                'nameFr': t2.get('nameFr') or t2.get('name'),
                'names': t2.get('names') or {},
                'grade': t2.get('grade'),
                'score': round(score, 1),
                'speedTag': speed_tag,
                'reason': reason,
                'reasonEn': reason_en,
                'mapCat': t2.get('mapCat'),
                'tabLink': t2.get('tabLink'),
                'detail': det if det.get('of') else None,
            })
    quick_candidates.sort(key=lambda x: x['score'], reverse=True)
    quick_next_trophies = quick_candidates[:6]

    tr_summary = dict(tr_raw.get('summary') or {})
    tr_summary['autoDone'] = sum(1 for t in trophies_out if t.get('state') == 'done')
    tr_summary['autoPartial'] = sum(1 for t in trophies_out if t.get('state') == 'partial')
    tr_summary['awards'] = tr_awards
    tr_summary['exactPs5Sync'] = has_full_awards

    # Automatic PS5 save -> map pin status sync (operations, gyms, robberies)
    map_sync = {}

    def _norm(txt):
        return ' '.join(str(txt or '').lower().replace("’", "'").split())

    # 1. Gang operations
    op_sync = {}
    op_aliases = {
        'barbershop weed front': 'Backroom Weed Front',
        'cigar import': 'Cigar Import Front',
        "janjak's garage": "JanJak's Garage",
        'nova auto junkyard': 'M7 Compound',
    }
    gang_by_name = {}
    for loc in gang_locs:
        for k in (loc.get('mapName'), loc.get('label')):
            if k:
                gang_by_name[_norm(k)] = loc
    for m_name, s_name in op_aliases.items():
        if _norm(s_name) in gang_by_name:
            gang_by_name[m_name] = gang_by_name[_norm(s_name)]
    for key_norm, loc in gang_by_name.items():
        ent = loc.get('enterprise') or {}
        tasks_info = ent.get('tasks') or {}
        st_lbl = 'done' if loc.get('cleared') else ('partial' if loc.get('discovered') or (loc.get('hits') or 0) > 0 else 'todo')
        detail = f"Objets : {tasks_info.get('resolved', 0)}/{tasks_info.get('of', '?')}" if tasks_info else (loc.get('state') or '')
        op_sync[key_norm] = {'status': st_lbl, 'detail': detail}
    map_sync['operations'] = op_sync

    # 2. Gyms
    gym_sync = {}
    gym_aliases = {
        'ajax gym / lawton theater': 'Ajax Gym',
        'aichi condominiums outdoor gym': 'Aichi',
        'vice seven condominiums gym': 'Vice Seven Gym',
        'y hotel fitness club': 'Zenith at the Y Hotel',
        'grand majestic gym': 'Grand Majestic Gym (Majestic Hotel)',
    }
    gyms_list = (parts.get('gyms') or {}).get('gyms') or []
    gym_by_name = {_norm(g.get('label')): g for g in gyms_list if g.get('label')}
    for m_name, s_name in gym_aliases.items():
        if _norm(s_name) in gym_by_name:
            gym_by_name[m_name] = gym_by_name[_norm(s_name)]
    for key_norm, g in gym_by_name.items():
        gym_sync[key_norm] = {
            'status': 'done' if g.get('owned') else 'todo',
            'detail': 'Abonné dans la save' if g.get('owned') else 'Pas encore abonné',
        }
    map_sync['gyms'] = gym_sync

    # 3. Robberies (banks, big-banks, payday-loans, jewelry, convenience, liquor, pawn-shops, fast-food)
    rb_locs = (parts.get('robberies') or {}).get('locations') or []
    rb_sync = {}
    for loc in rb_locs:
        lbl = loc.get('label')
        if not lbl:
            continue
        if loc.get('fullyHit'):
            st_lbl = 'done'
        elif loc.get('hit'):
            st_lbl = 'partial'
        else:
            st_lbl = 'todo'
        bits = []
        if loc.get('registers'):
            bits.append('Caisses ✅')
        if loc.get('safe'):
            bits.append('Coffre ✅')
        if loc.get('vault'):
            bits.append('Chambre forte ✅')
        rb_sync[_norm(lbl)] = {
            'status': st_lbl,
            'detail': ' • '.join(bits) if bits else ('Déjà tenté' if loc.get('hit') else 'Pas encore braqué'),
        }
    for cat_key in ('banks', 'big-banks', 'payday-loans', 'jewelry', 'convenience', 'liquor', 'pawn-shops', 'fast-food'):
        map_sync[cat_key] = rb_sync

    # 4. Exact save-key pin sync (stunt-jumps, under-bridges, knife-flights, hoops, doubloons)
    by_key = {}
    stunt_done_keys = set()
    for g in (stunts_raw.get('groups') or []):
        for dk in (g.get('doneKeys') or []):
            stunt_done_keys.add(str(dk).lower())
    if stunt_done_keys:
        by_key['stunt-jumps'] = {k: {'status': 'done', 'detail': '✅ Saut unique validé dans ta save PS5'} for k in stunt_done_keys}
        by_key['under-bridges'] = {k: {'status': 'done', 'detail': '✅ Vol sous le pont validé dans ta save PS5'} for k in stunt_done_keys}
        by_key['knife-flights'] = {k: {'status': 'done', 'detail': '✅ Vol sur la tranche validé dans ta save PS5'} for k in stunt_done_keys}

    hoop_sync_k = {}
    for h in (hoops_raw.get('hoops') or []):
        if h.get('n') is not None:
            scored = bool(h.get('scored'))
            hoop_sync_k[str(h['n'])] = {
                'status': 'done' if scored else 'todo',
                'detail': '✅ Panier de basket réussi dans ta save PS5' if scored else 'Panier pas encore marqué',
            }
    if hoop_sync_k:
        by_key['hoops'] = hoop_sync_k

    col_other = (parts.get('collectibles') or {}).get('other') or {}
    gd_nums = set((col_other.get('goldDoubloons') or {}).get('foundNumbers') or [])
    if gd_nums:
        by_key['doubloons'] = {str(n): {'status': 'done', 'detail': '✅ Doublon d’or trouvé dans ta save PS5'} for n in gd_nums}

    map_sync['_byKey'] = by_key

    # 5. ALL 480 Collectible Cards (exact individual card sync + full 18-set breakdown!)
    def _norm_card(txt):
        s = unicodedata.normalize('NFKD', str(txt or '')).encode('ascii', 'ignore').decode('ascii').lower()
        s = re.sub(r'\s*[-–(]\s*standard\s*\)?\s*$', '', s)
        s = (
            s.replace('deep red', 'red')
             .replace('navy blue', 'blue')
             .replace('dark blue', 'blue')
             .replace('light blue', 'teal')
             .replace('dusty pink', 'pink')
             .replace('bright orange', 'orange')
        )
        return re.sub(r'[^a-z0-9]+', ' ', s).strip()

    card_sets_list = []
    cards_sync = {}
    try:
        sv_obj = fl.Save(b)
        c_tabs = collectibles._tables(sv_obj.text(collectibles.SEC))
        i_tab = c_tabs.get('I') or {}
        i_pos = i_tab.get('pos') or {}
        team_names = getattr(carddata, 'TEAM_NAMES', {}) or {}
        by_team = {}
        for k, item_id, team, player_slug, label in carddata.CARDS:
            found = False
            sold = False
            if k in i_pos:
                e = collectibles._entry(c_tabs, 'I', i_pos[k][0])
                # e = (stamp, flag, count, turnedIn)
                flag = e[1] if len(e) > 1 else 0
                cnt = e[2] if len(e) > 2 else 0
                sold_flag = e[3] if len(e) > 3 else 0
                found = bool(cnt > 0 or flag in (5, 7) or sold_flag > 0)
                sold = bool(sold_flag > 0 or flag == 7)
            shown = carddata.SHOWN.get(k, label)
            t_entry = by_team.setdefault(team, {
                'team': team,
                'name': team_names.get(team, team.replace('_', ' ').title()),
                'found': 0,
                'total': 0,
                'cards': [],
            })
            t_entry['total'] += 1
            if found:
                t_entry['found'] += 1
            t_entry['cards'].append({
                'label': label,
                'shown': shown,
                'found': found,
                'sold': sold,
            })

        # Populate map_sync['cards'] with exact set progress for every card!
        for k, item_id, team, player_slug, label in carddata.CARDS:
            t_entry = by_team[team]
            c_rec = next((x for x in t_entry['cards'] if x['label'] == label), None)
            found = bool(c_rec and c_rec['found'])
            sold = bool(c_rec and c_rec['sold'])
            shown = carddata.SHOWN.get(k, label)
            st_lbl = 'done' if found else 'todo'
            det = f"Set : {t_entry['name']} ({t_entry['found']}/{t_entry['total']}) • " + (
                '✅ Rendue (set complété)' if sold else ('✅ Trouvée dans ta save PS5' if found else '❌ Pas encore trouvée')
            )
            info = {'status': st_lbl, 'detail': det, 'team': t_entry['name'], 'setProgress': f"{t_entry['found']}/{t_entry['total']}"}
            for variant in (label, shown):
                nk = _norm_card(variant)
                if nk:
                    cards_sync[nk] = info
        card_sets_list = list(by_team.values())
    except Exception:
        pass
    map_sync['cards'] = cards_sync

    # 6. Mini-golf
    mg_sync = {}
    for ln in (act2_lines or []):
        if ln.get('key') == 'minigolf':
            for it in (ln.get('items') or []):
                if it.get('label'):
                    mg_sync[_norm(it['label'])] = {
                        'status': 'done' if it.get('completed') else 'todo',
                        'detail': '✅ Parcours terminé dans ta save PS5' if it.get('completed') else 'Parcours pas encore joué',
                    }
    if mg_sync:
        map_sync['minigolf'] = mg_sync

    # 7. Shooting Ranges (all 12 individual ranges + Griffin & Rodgers complexes!)
    sr_sync = {}
    sr_line = next((ln for ln in (act2_lines or []) if ln.get('key') == 'shootingranges'), None)
    if sr_line:
        by_rng = {}
        by_ven = {}
        for it in (sr_line.get('items') or []):
            rl = it.get('rangeLabel')
            vn = it.get('venue')
            is_gold = bool(it.get('gold'))
            if rl:
                rec = by_rng.setdefault(rl, {'gold': 0, 'total': 0})
                rec['total'] += 1
                if is_gold:
                    rec['gold'] += 1
            if vn:
                vrec = by_ven.setdefault(vn, {'gold': 0, 'total': 0})
                vrec['total'] += 1
                if is_gold:
                    vrec['gold'] += 1
        for rl, rec in by_rng.items():
            st_lbl = 'done' if rec['gold'] >= rec['total'] else ('partial' if rec['gold'] > 0 else 'todo')
            sr_sync[_norm(rl)] = {'status': st_lbl, 'detail': f"🥇 {rec['gold']} / {rec['total']} médailles d’or"}
        if 'griffin' in by_ven:
            gr = by_ven['griffin']
            sr_sync[_norm('Griffin Shooting Range')] = {
                'status': 'done' if gr['gold'] >= gr['total'] else ('partial' if gr['gold'] > 0 else 'todo'),
                'detail': f"🥇 {gr['gold']} / {gr['total']} Or au complexe Griffin",
            }
        if 'rodgers' in by_ven:
            rr = by_ven['rodgers']
            sr_sync[_norm('Rodgers Ranch & Shooting Range')] = {
                'status': 'done' if rr['gold'] >= rr['total'] else ('partial' if rr['gold'] > 0 else 'todo'),
                'detail': f"🥇 {rr['gold']} / {rr['total']} Or à Rodgers Ranch",
            }
    if sr_sync:
        map_sync['shooting-ranges'] = sr_sync

    # 8. Pool venues (exact sync for named pool bars!)
    pool_sync = {}
    pool_map_aliases = {
        'pooldelights': 'Pool - Delights',
        'poolkowaachobee': 'Pool - Kowaachobee',
        'poolrustyanchor': 'Pool - Rusty Anchor',
        'poolskeetersbar': "Pool - Skeeter's Bar",
        'poolthethirstywolf': 'Pool - The Thirsty Wolf',
        'poolzoticos': "Pool - Zotico's",
    }
    pool_line = next((ln for ln in (act2_lines or []) if ln.get('key') == 'pool'), None)
    if pool_line:
        for it in (pool_line.get('items') or []):
            map_nm = pool_map_aliases.get(it.get('id'))
            if map_nm:
                won = bool(it.get('won'))
                pool_sync[_norm(map_nm)] = {
                    'status': 'done' if won else 'todo',
                    'detail': f"✅ Adversaire battu ({it.get('gamesWon', 0)} victoire(s))" if won else '❌ Pas encore battu au billard',
                }
    if pool_sync:
        map_sync['pool'] = pool_sync

    # 9. Purchasable Garages (Little Boxes sync on map!)
    gar_sync = {}
    for prop in (gar_raw.get('properties') or []):
        plbl = prop.get('label') or prop.get('name')
        if plbl:
            owned = bool(prop.get('owned'))
            gar_sync[_norm(plbl)] = {
                'status': 'done' if owned else 'todo',
                'detail': '✅ Garage acheté dans ta save PS5' if owned else '❌ Garage pas encore acheté',
            }
    if gar_sync:
        map_sync['garages-for-sale'] = gar_sync

    # 62 GTA VI story-mode cheat codes (read-only live unlock status from PS5 save!)
    cheats_raw = parts.get('cheats') or {}
    cheats_items = []
    def _cheat_cat(name):
        n = (name or '').lower()
        if any(w in n for w in ('ammo', 'reload', 'weapon', 'shotgun', 'explod', 'hauners h-at', 'force', 'incendiary')):
            return 'weapons'
        if any(w in n for w in ('ambulance', 'airboat', 'banshee', 'bmx', 'boomazoom', 'carbon', 'dominator', 'emerus', 'flamingo', 'pumper', 'taxi', 'lazer', 'bulldozer', 'mallard', 'golfer', 'rhino', 'sanchez', 'sparrow', 'speeder', 'thrax', 'bobber')):
            return 'vehicles'
        if any(w in n for w in ('time', 'weather')):
            return 'world'
        if any(w in n for w in ('golden hour', 'powdered', 'pinhole', 'neon', 'yesteryear', 'cataclysm', 'videotape', 'dark mirror', 'migraine', 'dollhouse', 'bubblegum', 'fast forward', 'fisheye', 'faded', 'pixel', 'hellscape')):
            return 'filters'
        return 'player'

    for c in (cheats_raw.get('cheats') or []):
        cheats_items.append({
            'id': c.get('id'),
            'name': c.get('name'),
            'category': _cheat_cat(c.get('name')),
            'buttons': c.get('buttons') or [],
            'effect': c.get('effect') or '',
            'condition': c.get('condition') or '',
            'unlocked': bool(c.get('unlocked')),
            'trackerDone': bool(c.get('trackerDone')),
        })
    cheats_payload = {
        'total': len(cheats_items),
        'unlocked': sum(1 for x in cheats_items if x['unlocked']),
        'storyUnlocked': bool(cheats_raw.get('storyFlag')),
        'items': cheats_items,
    }

    # World, Story Missions, Map Fog Exploration, Radio, Range Rewards & Lifestyle (100% read-only PS5 save data!)
    sm_story = parts.get('storyMissions') or {}
    story_missions_out = []
    for m in (sm_story.get('missions') or []):
        story_missions_out.append({
            'id': m.get('id'),
            'title': m.get('title') or m.get('id') or 'Mission',
            'chapter': m.get('chapter') or 1,
            'order': m.get('order') or 0,
            'optional': bool(m.get('optional')),
            'done': bool(m.get('done')),
            'bestTimeMs': m.get('bestTime'),
            'bio': m.get('bio') or '',
            'parts': m.get('parts') or 1,
            'partsDone': m.get('partsDone') or 0,
        })
    story_chapters_out = sm_story.get('chapters') or []

    fog_raw = parts.get('fog') or {}
    fog_regions_out = []
    for nr in (fog_raw.get('namedRegions') or []):
        fog_regions_out.append({
            'key': nr.get('key'),
            'name': nr.get('name') or nr.get('key'),
            'revealed': bool(nr.get('revealed')),
            'visited': bool(nr.get('visited')),
        })
    fog_total = int(fog_raw.get('mapTotal') or fog_raw.get('known') or 889)
    fog_rev = int(fog_raw.get('regions') or 0)
    fog_payload = {
        'revealed': fog_rev,
        'total': fog_total,
        'percent': round((fog_rev * 100.0 / fog_total), 1) if fog_total else 0.0,
        'missing': int(fog_raw.get('missing') or max(0, fog_total - fog_rev)),
        'namedVisited': int(fog_raw.get('visited') or sum(1 for r in fog_regions_out if r['visited'])),
        'namedTotal': int(fog_raw.get('knownNamed') or len(fog_regions_out)),
        'namedRegions': fog_regions_out,
    }

    radio_raw = parts.get('radio') or {}
    radio_stations = []
    for st_r in (radio_raw.get('stations') or []):
        radio_stations.append({
            'name': st_r.get('name') or 'Station',
            'rows': int(st_r.get('rows') or 0),
            'locked': int(st_r.get('locked') or 0),
            'talk': bool(st_r.get('talk')),
        })
    radio_vault = radio_raw.get('vault') or {}
    radio_payload = {
        'total': len(radio_stations),
        'lockedMusic': int(radio_raw.get('lockedMusic') or 0),
        'lockedTalk': int(radio_raw.get('lockedTalk') or 0),
        'vaultUnlocked': bool(radio_vault.get('unlocked')),
        'vaultName': radio_vault.get('name') or 'The Vault Radio',
        'stations': radio_stations,
    }

    rr_raw = parts.get('rangeRewards') or {}
    range_payload = {
        'courses': int(rr_raw.get('courses') or 42),
        'gold': int(rr_raw.get('gold') or 0),
        'given': int(rr_raw.get('given') or 0),
        'total': int(rr_raw.get('total') or 12),
        'rewards': [
            {
                'name': x.get('name') or 'Récompense',
                'kind': x.get('kind') or 'item',
                'given': bool(x.get('given')),
                'character': x.get('character'),
            }
            for x in (rr_raw.get('rewards') or [])
        ],
    }

    ct_raw = parts.get('contacts') or {}
    nw_raw = parts.get('news') or {}
    of_raw = parts.get('outfits') or {}
    tt_raw = parts.get('tattoos') or {}
    wt_raw = parts.get('watches') or {}
    tt_offer = tt_raw.get('offer') or []
    lifestyle_payload = {
        'contactsTotal': int(ct_raw.get('contacts') or 0),
        'contactsOnPhones': int(ct_raw.get('onPhones') or 0),
        'contactsMissing': [x.get('name') for x in (ct_raw.get('restore') or []) + (ct_raw.get('add') or []) if x.get('name')],
        'newsTotal': int(nw_raw.get('articles') or 0),
        'newsUnread': int(nw_raw.get('unread') or 0),
        'outfitsChars': [
            {
                'name': c.get('name') or c.get('key'),
                'items': int(c.get('items') or 0),
                'itemsFree': int(c.get('itemsFree') or 0),
                'slotsFree': int(c.get('free') or 0),
            }
            for c in (of_raw.get('characters') or [])
        ],
        'tattoosTotal': len(tt_offer),
        'tattoosSeen': sum(1 for t in tt_offer if t.get('seen')),
        'watchesKept': len(wt_raw.get('keep') or []),
    }

    world_payload = {
        'story': {
            'percent': float(sm_story.get('percent') or 0),
            'chapter': sm_story.get('chapter'),
            'chapters': story_chapters_out,
            'missions': story_missions_out,
        },
        'fog': fog_payload,
        'radio': radio_payload,
        'rangeRewards': range_payload,
        'lifestyle': lifestyle_payload,
    }

    report = {
        'generatedAt': datetime.now().strftime('%d/%m/%Y %H:%M:%S'),
        'readOnly': True,
        'meta': {
            'slot': meta.get('slot'),
            'subtitle': meta.get('subtitle'),
            'savedAt': meta.get('savedAt'),
            'savedAtLocal': meta.get('savedAtLocal') or meta.get('mtimeIso'),
            'session': meta.get('session'),
            'mtimeIso': meta.get('mtimeIso'),
            'isLatest': bool(meta.get('isLatest', meta.get('index', 0) == 0)),
            'statusTag': meta.get('statusTag') or ('NEW' if meta.get('index', 0) == 0 else 'ANCIEN'),
            'overallStored': ck.get('overall', {}).get('stored', 0.0),
            'overallComputed': ck.get('overall', {}).get('computed', 0.0),
            'completeLines': ck.get('complete', 0),
            'totalLines': ck.get('of', len(ck_lines)),
            'chapter': sm_raw.get('chapter'),
            'balances': balances,
            'totalMoney': total_money,
            'ledgerBalance': (money_raw.get('ledger') or {}).get('balance'),
        },
        'checklist': {
            'overall': ck.get('overall'),
            'complete': ck.get('complete'),
            'of': ck.get('of'),
            'lines': ck_lines,
        },
        'challenges': ch_enriched,
        'playerPosition': player_pos,
        'mapSync': map_sync,
        'sidemissions': {
            'chapter': sm_raw.get('chapter'),
            'count': sm_raw.get('count') or {},
            'counter': sm_raw.get('counter'),
            'of': sm_raw.get('of'),
            'tasks': sm_raw.get('tasks') or [],
        },
        'tasks': {
            'doneCount': len(tasks_raw.get('done') or []),
            'missingCount': len(tasks_raw.get('knownMissing') or []),
            'done': [t for t in (tasks_raw.get('done') or []) if t.get('title')],
            'knownMissing': tasks_raw.get('knownMissing') or [],
            'sideMissions': tasks_raw.get('sideMissions') or [],
        },
        'missedEvents': (parts.get('missedEvents') or {}).get('events') or [],
        'robberies': {
            'lines': rob_lines_out,
            'types': (parts.get('robberies') or {}).get('types') or [],
            'locationsHit': (parts.get('robberies') or {}).get('locationsHit'),
        },
        'gangs': {
            'checklist': gangs_raw.get('checklist'),
            'allGangs': gang_summary,
            'gangs': gangs_raw.get('gangs') or [],
            'locations': gang_locs,
        },
        'fencing': {
            'lines': fence_lines_out,
        },
        'stunts': {
            'uniqueTotal': stunts_raw.get('uniqueTotal', 0),
            'for100': stunts_raw.get('for100', 300),
            'pct': stunts_raw.get('pct', 0),
            'groups': stunt_groups,
        },
        'activities': {
            'meditation': (parts.get('activities') or {}).get('meditation'),
            'gyms': (parts.get('gyms') or {}).get('gyms') or [],
            'hoops': {
                'found': hoops_raw.get('found', 0),
                'scored': hoops_raw.get('scored', 0),
                'total': hoops_raw.get('total', 100),
                'countyTotals': hoops_raw.get('countyTotals') or {},
                'byCounty': hoops_by_county,
                'hoops': hoops_raw.get('hoops') or [],
            },
            'lines': act2_lines,
        },
        'collectibles': col_cats,
        'collectiblesClean': collectibles_clean,
        'cardSets': card_sets_list,
        'compendium': comp_groups,
        'vehiclesCompendium': {
            'checklist': (parts.get('vehicles') or {}).get('checklist'),
            'studiedVehicles': (parts.get('vehicles') or {}).get('studiedVehicles'),
            'needed': (parts.get('vehicles') or {}).get('needed'),
        },
        'trophies': {
            'summary': tr_summary,
            'awards': tr_awards,
            'quickNext': quick_next_trophies,
            'trophies': trophies_out,
        },
        'player': {
            'characters': characters,
            'relationship': pl_raw.get('relationship'),
            'criminalProfileActions': {
                'done': crim_actions_done if crim_actions_done is not None else (500 if (has_full_awards and aw_list[46].get('done')) else None),
                'of': 500,
                'awardDone': bool(has_full_awards and aw_list[46].get('done')),
            },
        },
        'garage': _summarize_garage(parts.get('garage')),
        'guns': _summarize_guns(parts.get('guns')),
        'cheats': cheats_payload,
        'world': world_payload,
        'errors': errors,
    }

    if meta.get('index', 0) == 0:
        record_snapshot(report)
    REPORT_CACHE[cache_key] = report
    return report


def _summarize_garage(g_raw):
    if not isinstance(g_raw, dict):
        return {'propertiesOwned': 0, 'garages': [], 'vehicles': []}
    props_owned = (g_raw.get('propertiesOwned') or {}).get('value') or 0
    garages_seen = {}
    for sp in g_raw.get('spots') or []:
        lbl = sp.get('label')
        if not lbl:
            continue
        entry = garages_seen.setdefault(lbl, {'label': lbl, 'spots': 0, 'free': 0})
        entry['spots'] += 1
        if sp.get('free'):
            entry['free'] += 1
    vehicles = []
    for v in g_raw.get('vehicles') or []:
        vehicles.append({
            'label': v.get('label') or v.get('model') or 'Véhicule',
            'owner': v.get('owner'),
            'where': v.get('where'),
            'storage': v.get('storage'),
            'plate': v.get('plate'),
            'modded': bool(v.get('modded')),
            'tracked': bool(v.get('tracked')),
        })
    return {
        'propertiesOwned': props_owned,
        'garages': sorted(garages_seen.values(), key=lambda x: x['label'].lower()),
        'vehicles': vehicles,
    }


def _summarize_guns(gn_raw):
    if not isinstance(gn_raw, dict):
        return {'characters': []}
    chars = []
    for ch in gn_raw.get('characters') or []:
        owned = [{
            'label': w.get('label') or w.get('name'),
            'kind': w.get('kind') or 'Arme',
            'arrives': w.get('arrives'),
        } for w in (ch.get('owned') or [])]
        legendary = [{
            'label': w.get('label') or w.get('name'),
            'kind': w.get('kind') or 'Légendaire',
        } for w in (ch.get('legendaryOwned') or [])]
        chars.append({
            'key': ch.get('key'),
            'name': ch.get('name'),
            'owned': owned,
            'legendary': legendary,
            'leftCount': len(ch.get('left') or []),
        })
    st_raw = (gn_raw.get('standout') or {}).get('weapons') or (gn_raw.get('standoutList') or {}).get('weapons') or []
    standout = [{
        'id': w.get('id'),
        'label': w.get('label') or w.get('words') or 'Arme unique',
        'gunLabel': w.get('gunLabel') or '',
        'type': w.get('type') or 'weapon',
        'story': bool(w.get('story')),
        'state': w.get('state') or 'ready',
        'owned': w.get('state') == 'owned',
    } for w in st_raw]
    disc = gn_raw.get('discover') or {}
    return {
        'characters': chars,
        'standout': standout,
        'discover': {'missing': int(disc.get('missing') or 0), 'missingNamedFinishes': int(disc.get('missingNamedFinishes') or 0)},
    }


def _load_history_raw():
    if not HISTORY_FILE.is_file():
        return []
    try:
        data = json.loads(HISTORY_FILE.read_text(encoding='utf-8'))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def record_snapshot(report):
    """Enregistre un instantané léger dans history.json (uniquement si la progression a évolué)."""
    try:
        meta = report.get('meta') or {}
        overall = round(float(meta.get('overallStored') or 0.0), 4)
        ck_lines = (report.get('checklist') or {}).get('lines') or []
        line_vals = {}
        for ln in ck_lines:
            line_vals[ln['key']] = {
                'labelFr': ln.get('labelFr') or ln.get('label'),
                'value': ln.get('value'),
                'of': ln.get('of'),
                'percent': round(float(ln.get('percent') or 0.0), 2),
                'done': bool(ln.get('done')),
            }
        snap = {
            'recordedAt': meta.get('mtimeIso') or datetime.now().strftime('%d/%m/%Y %H:%M'),
            'savedAt': meta.get('savedAt') or '',
            'session': meta.get('session') or '',
            'slot': meta.get('slot') or '',
            'subtitle': meta.get('subtitle') or '',
            'overall': overall,
            'completeLines': meta.get('completeLines', 0),
            'totalLines': meta.get('totalLines', 35),
            'challengesDone': (report.get('challenges') or {}).get('done', 0),
            'stuntsTotal': (report.get('stunts') or {}).get('uniqueTotal', 0),
            'gangsCleared': ((report.get('gangs') or {}).get('checklist') or {}).get('value', 0),
            'totalMoney': meta.get('totalMoney', 0),
            'lines': line_vals,
        }
        hist = _load_history_raw()
        if hist:
            last = hist[-1]
            # Never append a duplicate snapshot or an older regression from opening an old slot
            same_sig = (
                last.get('overall') == snap['overall']
                and last.get('challengesDone') == snap['challengesDone']
                and last.get('stuntsTotal') == snap['stuntsTotal']
                and last.get('totalMoney') == snap['totalMoney']
            )
            if same_sig:
                return
            if snap['overall'] + 0.5 < float(last.get('overall') or 0):
                return
        hist.append(snap)
        hist = hist[-50:]  # keep last 50 snapshots
        HISTORY_FILE.write_text(json.dumps(hist, ensure_ascii=False, indent=2), encoding='utf-8')
    except Exception:
        pass


def get_history_payload():
    hist = _load_history_raw()
    diff = None
    if len(hist) >= 2:
        prev, cur = hist[-2], hist[-1]
        changed = []
        p_lines = prev.get('lines') or {}
        c_lines = cur.get('lines') or {}
        for k, cv in c_lines.items():
            pv = p_lines.get(k) or {}
            if cv.get('value') != pv.get('value') or cv.get('percent') != pv.get('percent'):
                dv = None
                if isinstance(cv.get('value'), (int, float)) and isinstance(pv.get('value'), (int, float)):
                    dv = round(cv['value'] - pv['value'], 2)
                changed.append({
                    'key': k,
                    'labelFr': cv.get('labelFr', k),
                    'fromValue': pv.get('value'),
                    'toValue': cv.get('value'),
                    'deltaValue': dv,
                    'fromPct': pv.get('percent', 0),
                    'toPct': cv.get('percent', 0),
                })
        diff = {
            'fromAt': prev.get('recordedAt'),
            'toAt': cur.get('recordedAt'),
            'deltaOverall': round((cur.get('overall', 0) - prev.get('overall', 0)), 2),
            'deltaChallenges': (cur.get('challengesDone', 0) - prev.get('challengesDone', 0)),
            'deltaStunts': (cur.get('stuntsTotal', 0) - prev.get('stuntsTotal', 0)),
            'deltaGangs': (cur.get('gangsCleared', 0) - prev.get('gangsCleared', 0)),
            'deltaMoney': (cur.get('totalMoney', 0) - prev.get('totalMoney', 0)),
            'changedLines': changed,
        }
    return {'snapshots': hist, 'diff': diff}


def compare_reports(rep_a: dict, rep_b: dict) -> dict:
    """Compare two reports: A (older) -> B (newer) and return detailed delta."""
    ma = rep_a.get('meta') or {}
    mb = rep_b.get('meta') or {}
    ov_a = float(ma.get('overallStored') or 0)
    ov_b = float(mb.get('overallStored') or 0)
    mon_a = float(ma.get('totalMoney') or 0)
    mon_b = float(mb.get('totalMoney') or 0)

    lines_a = {l['key']: l for l in ((rep_a.get('checklist') or {}).get('lines') or [])}
    lines_b = {l['key']: l for l in ((rep_b.get('checklist') or {}).get('lines') or [])}
    changed_lines = []
    for k, lb in lines_b.items():
        la = lines_a.get(k) or {}
        if lb.get('value') != la.get('value') or lb.get('done') != la.get('done'):
            dv = None
            if isinstance(lb.get('value'), (int, float)) and isinstance(la.get('value'), (int, float)):
                dv = round(lb['value'] - la['value'], 2)
            changed_lines.append({
                'key': k,
                'labelFr': lb.get('labelFr', k),
                'fromValue': la.get('value'),
                'toValue': lb.get('value'),
                'of': lb.get('of'),
                'deltaValue': dv,
                'newlyDone': bool(lb.get('done') and not la.get('done')),
            })

    def _flat_ch(rep):
        out = {}
        for cat in ((rep.get('challenges') or {}).get('categories') or []):
            for c in (cat.get('challenges') or []):
                k = f"{cat.get('label','')}:{c.get('n', c.get('title',''))}"
                out[k] = c
        return out

    ch_a = _flat_ch(rep_a)
    ch_b = _flat_ch(rep_b)
    new_challenges = [c.get('titleFr') or c.get('title') or k for k, c in ch_b.items() if c.get('done') and not (ch_a.get(k) or {}).get('done')]

    tr_a = {t['id']: t for t in ((rep_a.get('trophies') or {}).get('trophies') or [])}
    tr_b = {t['id']: t for t in ((rep_b.get('trophies') or {}).get('trophies') or [])}
    new_trophies = [t.get('nameFr') or t.get('name', k) for k, t in tr_b.items() if t.get('state') == 'done' and (tr_a.get(k) or {}).get('state') != 'done']

    sm_a = {m.get('id', m.get('title')): m for m in ((rep_a.get('sidemissions') or {}).get('tasks') or [])}
    sm_b = {m.get('id', m.get('title')): m for m in ((rep_b.get('sidemissions') or {}).get('tasks') or [])}
    new_side = [m.get('title', k) for k, m in sm_b.items() if m.get('state') == 'done' and (sm_a.get(k) or {}).get('state') != 'done']

    return {
        'fromMeta': ma,
        'toMeta': mb,
        'fromOverall': round(ov_a, 2),
        'toOverall': round(ov_b, 2),
        'deltaOverall': round(ov_b - ov_a, 2),
        'deltaMoney': int(mon_b - mon_a),
        'changedLines': changed_lines,
        'newChallenges': new_challenges,
        'newTrophies': new_trophies,
        'newSideMissions': new_side,
    }


_PLACES_CACHE = None
def _load_places_cached():
    global _PLACES_CACHE
    if _PLACES_CACHE is None:
        try:
            _PLACES_CACHE = json.loads((MAP_DIR / 'places.json').read_text(encoding='utf-8'))
        except Exception:
            _PLACES_CACHE = {}
    return _PLACES_CACHE


def build_timeline_payload():
    """Chronological Platinum & 100% timeline built from all unique decrypted PS5 saves."""
    saves = discover_saves()
    if not saves:
        return {'entries': [], 'summary': {}}
    saves_asc = list(reversed(saves))
    entries = []
    prev_aw = None
    prev_pct = None
    prev_ch = None
    prev_st = None
    total_unlocked_tracked = 0

    for s in saves_asc:
        p = Path(s['id'])
        try:
            raw = p.read_bytes()
            ck = checklist.read(raw, items=False)
            pct = round(float(ck.get('overall', {}).get('stored') or 0.0), 2)
            ck_map = {ln['key']: ln for ln in (ck.get('lines') or [])}
            ch_val = int((ck_map.get('challenges') or {}).get('value') or 0)
            st_val = int((ck_map.get('stunts') or {}).get('value') or 0)
            gn_val = int((ck_map.get('gangs') or {}).get('value') or 0)
            aw = challenges.read_awards(raw)
            aw_list = aw.get('awards') or []
            aw_done = int(aw.get('done') or 0)
            cur_aw = [bool(a.get('done')) for a in aw_list]
        except Exception:
            continue

        unlocked_now = []
        if prev_aw is not None and len(cur_aw) == 54 and len(prev_aw) == 54:
            for i in range(54):
                if cur_aw[i] and not prev_aw[i]:
                    t_obj = trophydata.TROPHIES[i + 1]
                    ti = guides.TROPHY_I18N.get(t_obj.id) or {}
                    t_names = dict(ti.get('names') or {'fr': t_obj.name, 'en': t_obj.name})
                    unlocked_now.append({
                        'id': t_obj.id,
                        'name': t_obj.name,
                        'nameEn': t_obj.name,
                        'nameFr': t_names.get('fr') or t_obj.name,
                        'names': t_names,
                        'grade': t_obj.grade,
                    })
                    total_unlocked_tracked += 1

        delta_pct = round(pct - prev_pct, 2) if prev_pct is not None else 0.0
        delta_ch = (ch_val - prev_ch) if prev_ch is not None else 0
        delta_st = (st_val - prev_st) if prev_st is not None else 0

        entries.append({
            'index': s['index'],
            'statusTag': s.get('statusTag') or ('NEW' if s['index'] == 0 else 'ANCIEN'),
            'date': s.get('savedAtLocal') or s.get('mtimeIso') or '',
            'subtitle': s.get('subtitle') or s.get('slot'),
            'overall': pct,
            'deltaPct': delta_pct,
            'awardsDone': aw_done,
            'awardsTotal': 54,
            'challenges': ch_val,
            'deltaChallenges': delta_ch,
            'stunts': st_val,
            'deltaStunts': delta_st,
            'gangs': gn_val,
            'newTrophies': unlocked_now,
        })
        prev_aw = cur_aw
        prev_pct = pct
        prev_ch = ch_val
        prev_st = st_val

    pos_deltas = [e['deltaPct'] for e in entries[1:] if e['deltaPct'] > 0]
    avg_pct = round(sum(pos_deltas) / len(pos_deltas), 2) if pos_deltas else 0.0
    cur_pct = entries[-1]['overall'] if entries else 0.0
    cur_aw_n = entries[-1]['awardsDone'] if entries else 0
    rem_pct = round(max(0.0, 100.0 - cur_pct), 2)
    est_sessions = int(round(rem_pct / avg_pct)) if avg_pct >= 0.05 else None

    return {
        'entries': list(reversed(entries)),  # newest first for timeline reading
        'summary': {
            'totalSaves': len(entries),
            'currentOverall': cur_pct,
            'remainingOverall': rem_pct,
            'currentTrophies': cur_aw_n,
            'remainingTrophies': max(0, 54 - cur_aw_n),
            'totalGainTracked': round(cur_pct - entries[0]['overall'], 2) if len(entries) >= 2 else 0.0,
            'avgGainPerSession': avg_pct,
            'trophiesTrackedUnlocked': total_unlocked_tracked,
            'estSessionsTo100': est_sessions,
        },
    }


def build_friend_card(report, pseudo=''):
    """Generate a compact, 100% privacy-free friend duel profile (zero PSN, zero IP, zero save data)."""
    meta = report.get('meta') or {}
    trs = (report.get('trophies') or {}).get('trophies') or []
    unlocked_ids = [t['id'] for t in trs if t.get('state') == 'done']
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    ck_summary = {}
    for ln in ck_lines:
        ck_summary[ln['key']] = {
            'labelFr': ln.get('labelFr') or ln.get('label'),
            'value': ln.get('value'),
            'of': ln.get('of'),
            'percent': round(float(ln.get('percent') or 0.0), 1),
            'done': bool(ln.get('done')),
            'weight': ln.get('weight'),
        }
    return {
        'schema': 'leonida-friend/1',
        'pseudo': (str(pseudo or '').strip()[:24]) or 'Joueur Leonida',
        'exportedAt': datetime.now().strftime('%d/%m/%Y %H:%M'),
        'overall': round(float(meta.get('overallStored') or 0.0), 2),
        'completeLines': int(meta.get('completeLines') or 0),
        'totalLines': int(meta.get('totalLines') or 35),
        'trophiesDone': len(unlocked_ids),
        'trophiesTotal': len(trs) or 55,
        'trophiesUnlocked': unlocked_ids,
        'challengesDone': int(((report.get('challenges') or {}).get('done')) or 0),
        'stuntsDone': int(((report.get('stunts') or {}).get('uniqueTotal')) or 0),
        'gangsCleared': int((((report.get('gangs') or {}).get('checklist')) or {}).get('value') or 0),
        'fogPercent': float((((report.get('world') or {}).get('fog')) or {}).get('percent') or 0.0),
        'totalMoney': int(meta.get('totalMoney') or 0),
        'checklist': ck_summary,
    }


def build_session_plan(report, minutes=60):
    """Build a personalized 30 / 60 / 120 min GTA VI Platinum & 100% session checklist."""
    budget = max(15, min(180, int(minutes or 60)))
    tasks = []
    used = 0

    def _add(kind, icon, title, subtitle, est_min, reward, map_cat=None, tab=None, map_xy=None):
        nonlocal used
        if used + est_min > budget + 8 and len(tasks) >= 3:
            return False
        tasks.append({
            'id': f'step-{len(tasks)+1}',
            'kind': kind,
            'icon': icon,
            'title': title,
            'subtitle': subtitle,
            'minutes': est_min,
            'reward': reward,
            'mapCat': map_cat,
            'tab': tab,
            'mapXY': map_xy,
        })
        used += est_min
        return True

    # 1. Quickest unobtained trophies first (high motivation!)
    quick_trs = (report.get('trophies') or {}).get('quickNext') or []
    max_tr = 2 if budget <= 35 else (3 if budget <= 70 else 4)
    for qn in quick_trs[:max_tr]:
        tag = qn.get('speedTag') or ''
        est = 5 if '30 s' in tag or '1 min' in tag else (10 if 'Plus qu’1' in tag or '2 min' in tag or '3 min' in tag else 15)
        _add(
            'trophy', '🏆',
            f"Débloquer le trophée « {qn.get('nameFr') or qn.get('name')} »",
            qn.get('reason') or '',
            est,
            f"Trophée ({qn.get('speedTag') or 'Platine'})",
            map_cat=qn.get('mapCat'),
            tab=qn.get('tabLink') or 'trophies',
        )

    # 2. Nearest unfinished objectives right around Jason/Lucia's live PS5 position!
    ppos = report.get('playerPosition') or {}
    if isinstance(ppos.get('x'), (int, float)) and isinstance(ppos.get('y'), (int, float)):
        px, py = float(ppos['x']), float(ppos['y'])
        places = _load_places_cached()
        pts_map = places.get('pts') or {}
        ms = report.get('mapSync') or {}
        by_key = ms.get('_byKey') or {}
        nearby = []
        scan_cats = [
            ('operations', 'Opération de gang', 10, '🔫'),
            ('big-banks', 'Grande banque (coffre-fort)', 10, '🏦'),
            ('banks', 'Banque à braquer', 7, '🏦'),
            ('stunt-jumps', 'Saut unique', 4, '🚀'),
            ('hoops', 'Panier de basket', 3, '🏀'),
            ('meditations', 'Spot de méditation', 4, '🧘'),
            ('cards', 'Carte à collectionner', 3, '🃏'),
        ]
        for cid, clbl, cmin, cico in scan_cats:
            cdata = pts_map.get(cid) or {}
            coords = cdata.get('p') or []
            titles = cdata.get('t') or {}
            kmap = cdata.get('k') or {}
            tbl = ms.get(cid) or {}
            bkt = by_key.get(cid) or {}
            n = len(coords) // 3
            for i in range(n):
                x, y = coords[i * 3], coords[i * 3 + 1]
                d = ((x - px) ** 2 + (y - py) ** 2) ** 0.5
                if d > 1800:
                    continue
                t_raw = titles.get(str(i)) or f'{clbl} #{i + 1}'
                # Check if already done in save
                done = False
                kv = kmap.get(str(i))
                if kv is not None and (bkt.get(str(kv).lower()) or {}).get('status') == 'done':
                    done = True
                elif tbl:
                    nk = ' '.join(str(t_raw).lower().replace('’', "'").split())
                    if (tbl.get(nk) or {}).get('status') == 'done':
                        done = True
                if done:
                    continue
                nearby.append((d, cid, cico, clbl, t_raw, cmin, x, y))
        nearby.sort(key=lambda z: z[0])
        seen_near_cats = {}
        max_near = 2 if budget <= 35 else (3 if budget <= 70 else 5)
        added_near = 0
        for d, cid, cico, clbl, t_raw, cmin, x, y in nearby:
            if seen_near_cats.get(cid, 0) >= 2:
                continue
            dist_s = f'{int(round(d))} m' if d < 1000 else f'{d/1000:.1f} km'.replace('.', ',')
            if _add(
                'nearby', cico,
                f"{t_raw} (à {dist_s} de toi)",
                f"{clbl} non validé juste autour de ta position ({ppos.get('area') or 'Leonida'})",
                cmin,
                f"Proche ({dist_s})",
                map_cat=cid,
                map_xy={'x': x, 'y': y},
            ):
                seen_near_cats[cid] = seen_near_cats.get(cid, 0) + 1
                added_near += 1
                if added_near >= max_near:
                    break

    # 3. Highest remaining % weight checklist lines!
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    rem_lines = [
        l for l in ck_lines
        if not l.get('done') and l.get('key') not in ('story',)
    ]
    rem_lines.sort(key=lambda l: float(l.get('weight') or 1) * (1.0 - min(100.0, float(l.get('percent') or 0)) / 100.0), reverse=True)
    for ln in rem_lines[:4]:
        if used >= budget:
            break
        left_val = ''
        if ln.get('of') is not None and ln.get('value') is not None:
            left_n = max(0, int(ln['of']) - int(ln['value']))
            left_val = f"Reste {left_n} (actuellement {ln['value']}/{ln['of']})"
        gain = round(float(ln.get('weight') or 1) * (1.0 - min(100.0, float(ln.get('percent') or 0)) / 100.0), 2)
        est = 15 if budget <= 60 else 20
        _add(
            'percent', '📈',
            f"Avancer : {ln.get('labelFr')}",
            left_val or f"Progression actuelle : {round(float(ln.get('percent') or 0), 1)} %",
            est,
            f"Jusqu’à +{str(gain).replace('.', ',')} % au 100 %",
            map_cat=ln.get('mapCat'),
            tab='checklist',
        )

    return {
        'minutesRequested': budget,
        'minutesPlanned': used,
        'playerArea': ppos.get('area'),
        'tasks': tasks,
    }


LEONIDA_ZONES = [
    {'id': 'vice-city',     'name': 'Vice City',              'icon': '🌆', 'x': -325,  'y': -1256, 'desc': 'Centre-ville, Little Cuba, Crosstown, VCIA'},
    {'id': 'vice-beach',    'name': 'Vice Beach',             'icon': '🏖️', 'x': 1398,  'y': 1470,  'desc': 'Ocean Beach, hôtels néon, plages & front de mer'},
    {'id': 'port-gellhorn', 'name': 'Port Gellhorn',          'icon': '⚓', 'x': -6606, 'y': 4030,  'desc': 'Docks, motels, autoroute Ouest & zones industrielles'},
    {'id': 'ambrosia',      'name': 'Ambrosia',               'icon': '🏭', 'x': -2796, 'y': 3685,  'desc': 'Cœur industriel, raffineries & entrepôts'},
    {'id': 'leonida-keys',  'name': 'Leonida Keys (Key Lento)','icon': '🏝️', 'x': -2149, 'y': -5723, 'desc': 'Archipel Sud, ponts côtiers & récifs'},
    {'id': 'hamlet',        'name': 'Grassrivers & Hamlet',   'icon': '🐊', 'x': -2898, 'y': -3226, 'desc': 'Marais, airboats, Sud Vice-Dale'},
    {'id': 'capri-draper',  'name': 'Capri & Draper Island',  'icon': '🌉', 'x': -7350, 'y': 2200,  'desc': 'Côte Ouest, Capri, terminal Draper Island'},
    {'id': 'watson-bay',    'name': 'Watson Bay',             'icon': '🚤', 'x': -4862, 'y': -3267, 'desc': 'Baie Sud-Ouest, marinas & criques'},
    {'id': 'belville',      'name': 'Belville & Waning Sands','icon': '🌴', 'x': -750,  'y': 4050,  'desc': 'Comté de Leonard, banlieues Nord-Est'},
    {'id': 'millport',      'name': 'Millport',               'icon': '🌲', 'x': -1643, 'y': 6579,  'desc': 'Nord de Leonida, scieries & forêts'},
    {'id': 'grayson',       'name': 'Grayson & Bonanza',      'icon': '⛰️', 'x': -4600, 'y': 7800,  'desc': 'Montagnes du Nord, Kalaga & Lummox County'},
    {'id': 'mile-zero',     'name': 'Mile Zero & Îles Sud',   'icon': '✈️', 'x': -7060, 'y': -6831, 'desc': 'Base aérienne Mile Zero & extrême Sud-Ouest'},
]


def build_zones_payload(report):
    """Zone Hunter: aggregates ALL synced PS5 objectives per iconic Leonida zone."""
    places = _load_places_cached()
    pts_map = places.get('pts') or {}
    ms = report.get('mapSync') or {}
    by_key = ms.get('_byKey') or {}

    sync_cats = [
        ('operations', 'Opérations de gangs'),
        ('cards', 'Cartes à collectionner'),
        ('stunt-jumps', 'Sauts uniques'),
        ('under-bridges', 'Vols sous pont'),
        ('knife-flights', 'Vols sur la tranche'),
        ('hoops', 'Paniers de basket'),
        ('big-banks', 'Grandes banques'),
        ('banks', 'Banques'),
        ('payday-loans', 'Prêts sur salaire'),
        ('jewelry', 'Bijouteries'),
        ('convenience', 'Supérettes'),
        ('liquor', 'Magasins d’alcool'),
        ('gyms', 'Salles de sport'),
        ('shooting-ranges', 'Stands de tir'),
        ('pool', 'Billard'),
        ('minigolf', 'Mini-golf'),
    ]

    zones_acc = {
        z['id']: {
            **z,
            'done': 0,
            'total': 0,
            'byCat': {},
            'todoPins': [],
        }
        for z in LEONIDA_ZONES
    }

    def _nearest_zone(x, y):
        best_id = LEONIDA_ZONES[0]['id']
        best_d = 1e18
        for z in LEONIDA_ZONES:
            d = (x - z['x']) ** 2 + (y - z['y']) ** 2
            if d < best_d:
                best_d = d
                best_id = z['id']
        return best_id

    def _norm_c(txt):
        s = unicodedata.normalize('NFKD', str(txt or '')).encode('ascii', 'ignore').decode('ascii').lower()
        s = re.sub(r'\s*[-–(]\s*standard\s*\)?\s*$', '', s)
        s = s.replace('deep red', 'red').replace('navy blue', 'blue').replace('dark blue', 'blue').replace('light blue', 'teal').replace('dusty pink', 'pink').replace('bright orange', 'orange')
        return re.sub(r'[^a-z0-9]+', ' ', s).strip()

    for cid, clbl in sync_cats:
        cdata = pts_map.get(cid) or {}
        coords = cdata.get('p') or []
        titles = cdata.get('t') or {}
        kmap = cdata.get('k') or {}
        tbl = ms.get(cid) or {}
        bkt = by_key.get(cid) or {}
        n = len(coords) // 3
        for i in range(n):
            x, y = coords[i * 3], coords[i * 3 + 1]
            zid = _nearest_zone(x, y)
            zrec = zones_acc[zid]
            t_raw = titles.get(str(i)) or f'{clbl} #{i + 1}'
            done = False
            kv = kmap.get(str(i))
            if kv is not None and (bkt.get(str(kv).lower()) or {}).get('status') == 'done':
                done = True
            elif tbl:
                nk = _norm_c(t_raw) if cid == 'cards' else ' '.join(str(t_raw).lower().replace('’', "'").split())
                if (tbl.get(nk) or {}).get('status') == 'done':
                    done = True
            zrec['total'] += 1
            if done:
                zrec['done'] += 1
            bc = zrec['byCat'].setdefault(cid, {'id': cid, 'label': clbl, 'done': 0, 'total': 0})
            bc['total'] += 1
            if done:
                bc['done'] += 1
            elif len(zrec['todoPins']) < 60:
                zrec['todoPins'].append({'x': x, 'y': y, 'title': t_raw, 'catId': cid, 'catName': clbl})

    zones_out = []
    for z in LEONIDA_ZONES:
        zr = zones_acc[z['id']]
        tot = zr['total']
        dn = zr['done']
        pct = round((dn * 100.0 / tot), 1) if tot else 100.0
        cats_sorted = sorted(zr['byCat'].values(), key=lambda c: (c['total'] - c['done']), reverse=True)
        zones_out.append({
            'id': zr['id'],
            'name': zr['name'],
            'icon': zr['icon'],
            'desc': zr['desc'],
            'x': zr['x'],
            'y': zr['y'],
            'done': dn,
            'total': tot,
            'remaining': max(0, tot - dn),
            'percent': pct,
            'byCat': cats_sorted[:8],
            'todoPins': zr['todoPins'][:20],
        })
    zones_out.sort(key=lambda z: z['percent'], reverse=True)
    return {'zones': zones_out}


def build_deep_analytics(report):
    """Mega Analytics Lab: 6-pillar radar, Grade S+/A/B, hidden quick wins, economy & 100% simulator metadata."""
    meta = report.get('meta') or {}
    ck_lines = (report.get('checklist') or {}).get('lines') or []
    ck_by_key = {l['key']: l for l in ck_lines}
    trs = (report.get('trophies') or {}).get('trophies') or []
    tr_done = sum(1 for t in trs if t.get('state') == 'done')
    tr_total = len(trs) or 55

    def _avg_group(keys):
        vals = [min(100.0, float((ck_by_key.get(k) or {}).get('percent') or 0.0)) for k in keys if k in ck_by_key]
        return round(sum(vals) / len(vals), 1) if vals else 0.0

    pillars = [
        {'key': 'story',       'label': 'Histoire',    'icon': '🎬', 'pct': _avg_group(['story', 'optionaltasks'])},
        {'key': 'crime',       'label': 'Crime',       'icon': '🔫', 'pct': _avg_group(['gangs', 'bankjobs', 'paydayloans', 'smashngrabs', 'stickups', 'vaults', 'narcotics', 'jewelry', 'markedbills', 'vehiclesfenced'])},
        {'key': 'exploration', 'label': 'Exploration', 'icon': '💎', 'pct': _avg_group(['kenton', 'cardsets', 'waink', 'underwater', 'magazines', 'meditation', 'flamingos_or_playlists_1', 'flamingos_or_playlists_2', 'styles'])},
        {'key': 'activities',  'label': 'Activités',   'icon': '🎮', 'pct': _avg_group(['races', 'racechallenges', 'shootingranges', 'videogames', 'pool', 'minigolf', 'hoops', 'drones', 'stunts'])},
        {'key': 'challenges',  'label': 'Défis',       'icon': '🏆', 'pct': _avg_group(['challenges', 'bret'])},
        {'key': 'platinum',    'label': 'Platine',     'icon': '🏅', 'pct': round((tr_done * 100.0 / tr_total), 1)},
    ]

    overall = float(meta.get('overallStored') or 0.0)
    composite = round(overall * 0.65 + (tr_done * 100.0 / tr_total) * 0.35, 1)
    grade = 'S+' if composite >= 95 else ('S' if composite >= 85 else ('A+' if composite >= 75 else ('A' if composite >= 65 else ('B+' if composite >= 52 else ('B' if composite >= 40 else 'C')))))

    # Hidden quick wins detector!
    hidden_wins = []
    # 1) Partially looted gang hideouts with exact missing items
    for loc in ((report.get('gangs') or {}).get('locations') or []):
        if loc.get('counted') and not loc.get('cleared') and ((loc.get('hits') or 0) > 0):
            miss = [it.get('item') for it in (loc.get('items') or []) if not it.get('taken') and it.get('item') and not re.match(r'^[0-9a-f]{8}$', str(it.get('item')), re.I)]
            hidden_wins.append({
                'kind': 'gang',
                'icon': '🔫',
                'title': f"Finir la planque entamée : {loc.get('label')}",
                'detail': ('Objet manquant : ' + ', '.join(miss)) if miss else (loc.get('state') or 'Objets de valeur restants'),
                'actionType': 'map_place',
                'actionVal': loc.get('mapName') or loc.get('label'),
                'cat': 'operations',
            })
    # 2) Checklist lines >= 45% done (almost finished!)
    for ln in ck_lines:
        p = float(ln.get('percent') or 0.0)
        if not ln.get('done') and p >= 45.0:
            left = ''
            if ln.get('of') is not None and ln.get('value') is not None:
                left = f"Reste {max(0, int(ln['of']) - int(ln['value']))}"
            hidden_wins.append({
                'kind': 'checklist',
                'icon': '🎯',
                'title': f"Ligne presque finie ({round(p)} %) : {ln.get('labelFr')}",
                'detail': f"{left} • Poids au 100 % : {ln.get('weight')}%",
                'actionType': 'map_cat' if ln.get('mapCat') else 'tab',
                'actionVal': ln.get('mapCat') or 'checklist',
            })
    # 3) Card sets already started!
    started_sets = [s for s in (report.get('cardSets') or []) if 0 < (s.get('found') or 0) < (s.get('total') or 1)]
    started_sets.sort(key=lambda s: (s['found'] / max(1, s['total'])), reverse=True)
    for cs in started_sets[:3]:
        hidden_wins.append({
            'kind': 'cards',
            'icon': '🃏',
            'title': f"Set de cartes entamé : {cs['name']} ({cs['found']}/{cs['total']})",
            'detail': f"Déjà {cs['found']} carte(s) trouvée(s) — continue ce set pour les 15/18 !",
            'actionType': 'map_cat',
            'actionVal': 'cards',
        })

    # Estimated remaining hours per checklist line (for 100% Interactive Simulator!)
    hours_per_full_line = {
        'story': 18.0, 'optionaltasks': 4.0, 'gangs': 6.0, 'bankjobs': 3.5, 'paydayloans': 1.2,
        'smashngrabs': 3.0, 'stickups': 3.0, 'narcotics': 1.5, 'jewelry': 1.5, 'markedbills': 1.5,
        'vaults': 2.0, 'vehiclesfenced': 1.5, 'kenton': 2.5, 'cardsets': 10.0, 'waink': 3.5,
        'underwater': 2.5, 'magazines': 2.0, 'meditation': 1.2, 'flamingos_or_playlists_1': 4.5,
        'flamingos_or_playlists_2': 0.8, 'styles': 3.0, 'races': 3.5, 'racechallenges': 2.0,
        'shootingranges': 3.5, 'videogames': 0.8, 'pool': 1.0, 'minigolf': 0.6, 'hoops': 3.0,
        'drones': 3.5, 'stunts': 6.5, 'challenges': 7.5, 'bret': 2.5, 'vehicles': 3.0,
        'weapons': 1.5, 'animals': 3.5,
    }
    sim_lines = []
    tot_est_hours = 0.0
    for ln in ck_lines:
        p = min(100.0, max(0.0, float(ln.get('percent') or 0.0)))
        rem_frac = 0.0 if ln.get('done') else max(0.0, 1.0 - p / 100.0)
        est_h = round(hours_per_full_line.get(ln['key'], 2.0) * rem_frac, 1)
        gain_pct = round(float(ln.get('weight') or 0.0) * rem_frac, 2)
        if not ln.get('done'):
            tot_est_hours += est_h
            sim_lines.append({
                'key': ln['key'],
                'labelFr': ln.get('labelFr'),
                'sectionFr': ln.get('sectionFr'),
                'percent': round(p, 1),
                'weight': float(ln.get('weight') or 0.0),
                'gainPct': gain_pct,
                'estHours': max(0.2, est_h),
                'pctPerHour': round(gain_pct / max(0.2, est_h), 2),
                'mapCat': ln.get('mapCat'),
            })
    sim_lines.sort(key=lambda x: x['pctPerHour'], reverse=True)

    # Economy & Crime breakdown
    fencing_tot = sum(int(f.get('value') or 0) for f in ((report.get('fencing') or {}).get('lines') or []))
    gar = report.get('garage') or {}
    vehs = gar.get('vehicles') or []
    gang_all = (report.get('gangs') or {}).get('allGangs') or {}
    guns_info = report.get('guns') or {}
    standout_list = guns_info.get('standout') or []

    return {
        'overall': round(overall, 2),
        'compositeScore': composite,
        'grade': grade,
        'trophiesDone': tr_done,
        'trophiesTotal': tr_total,
        'estHoursTo100': round(tot_est_hours, 1),
        'pillars': pillars,
        'hiddenQuickWins': hidden_wins[:14],
        'simulatorLines': sim_lines,
        'economy': {
            'totalMoney': int(meta.get('totalMoney') or 0),
            'fencingTotal': fencing_tot,
            'gangLoot': int(gang_all.get('goodsStolen') or 0),
            'gangKills': int(gang_all.get('membersKilled') or 0),
            'propertiesOwned': int(gar.get('propertiesOwned') or 0),
            'vehiclesCount': len(vehs),
            'vehiclesModded': sum(1 for v in vehs if v.get('modded')),
            'standoutTotal': len(standout_list),
            'standoutReady': sum(1 for w in standout_list if w.get('state') in ('ready', 'owned')),
            'standoutStory': sum(1 for w in standout_list if w.get('story')),
        },
        'standoutWeapons': standout_list,
    }


def _ensure_firewall_script() -> Path:
    ps1_path = LEONIDA_HOME / 'setup-pare-feu.ps1'
    if ps1_path.is_file():
        return ps1_path
    py_exe = str(SAVE_GARAGE_APP / 'python' / 'python.exe')
    ps1 = (
        "$ErrorActionPreference = 'Stop'\r\n"
        f"$program = '{py_exe.replace(chr(39), chr(39)*2)}'\r\n"
        "$virt = @('zerotier','hamachi','vethernet','nord','openvpn','wireguard','tailscale','vmware','virtualbox','bluetooth')\r\n"
        "Get-NetConnectionProfile | Where-Object { $a = $_.InterfaceAlias.ToLower(); -not ($virt | Where-Object { $a -like \"*$_*\" }) } | ForEach-Object {\r\n"
        "  if ($_.NetworkCategory -ne 'Private') { Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private }\r\n"
        "}\r\n"
        "Remove-NetFirewallRule -DisplayName 'LeonidaTracker PS5 TCP 1004-1005' -ErrorAction SilentlyContinue\r\n"
        "Remove-NetFirewallRule -DisplayName 'LeonidaTracker PS5 UDP 1006' -ErrorAction SilentlyContinue\r\n"
        "New-NetFirewallRule -DisplayName 'LeonidaTracker PS5 TCP 1004-1005' -Direction Inbound -Action Allow -Program $program -Profile Private -Protocol TCP -LocalPort 1004-1005 | Out-Null\r\n"
        "New-NetFirewallRule -DisplayName 'LeonidaTracker PS5 UDP 1006' -Direction Inbound -Action Allow -Program $program -Profile Private -Protocol UDP -LocalPort 1006 | Out-Null\r\n"
    )
    ps1_path.write_text(ps1, encoding='utf-8')
    return ps1_path


def _import_decrypted_save(filename: str, raw_bytes: bytes):
    if len(raw_bytes) < 1024 or len(raw_bytes) > 25 * 1024 * 1024:
        raise ValueError('Taille de fichier invalide (attendu : fichier memory.dat ou SARC déchiffré).')
    # Verify it is a real decrypted GTA VI save before writing anything
    try:
        ck = checklist.read(raw_bytes, items=False)
        overall = round(float(ck['overall']['stored']), 2)
    except Exception as e:
        raise ValueError(f'Ce fichier ne semble pas être une sauvegarde GTA VI déchiffrée valide ({e}).')

    safe_name = ''.join(c for c in (filename or 'memory.dat') if c.isalnum() or c in ('-', '_', '.')).strip('.')
    if not safe_name or not (safe_name.lower() == 'memory.dat' or safe_name.upper().startswith('SARC')):
        safe_name = 'memory.dat'
    ts = datetime.now().strftime('%Y%m%d-%H%M%S')
    slot_dir = SAVEGARAGE_DATA_DIR / 'consoles' / 'imported' / 'sessions' / ts / 'dec' / f'IMPORT_{ts}'
    slot_dir.mkdir(parents=True, exist_ok=True)
    dest = slot_dir / safe_name
    dest.write_bytes(raw_bytes)
    REPORT_CACHE.clear()
    return {'ok': True, 'overall': overall, 'slot': f'IMPORT_{ts}', 'file': safe_name}


class TrackerHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _accepts_gzip(self):
        return 'gzip' in (self.headers.get('Accept-Encoding') or '').lower()

    def _send_json(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False, default=str).encode('utf-8')
        use_gz = len(body) > 2048 and self._accepts_gzip()
        if use_gz:
            body = gzip.compress(body, compresslevel=5)
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        if use_gz:
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, path: Path, content_type: str, cache_max_age: int = 0, allow_gzip: bool = False):
        body = path.read_bytes()
        use_gz = allow_gzip and len(body) > 2048 and self._accepts_gzip()
        if use_gz:
            body = gzip.compress(body, compresslevel=5)
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        if use_gz:
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Cache-Control', f'public, max-age={cache_max_age}' if cache_max_age > 0 else 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ('/', '/index.html'):
            self._send_file(TRACKER_DIR / 'index.html', 'text/html; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/map.js':
            self._send_file(TRACKER_DIR / 'map.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/ps5sync.js':
            self._send_file(TRACKER_DIR / 'ps5sync.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/tools.js':
            self._send_file(TRACKER_DIR / 'tools.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/coach.js':
            self._send_file(TRACKER_DIR / 'coach.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/settings.js':
            self._send_file(TRACKER_DIR / 'settings.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/i18n.js':
            self._send_file(TRACKER_DIR / 'i18n.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/wizard.js':
            self._send_file(TRACKER_DIR / 'wizard.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/protips.js':
            self._send_file(TRACKER_DIR / 'protips.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/charts.js':
            self._send_file(TRACKER_DIR / 'charts.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/hub.js':
            self._send_file(TRACKER_DIR / 'hub.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/cheats.js':
            self._send_file(TRACKER_DIR / 'cheats.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/world.js':
            self._send_file(TRACKER_DIR / 'world.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/v3features.js':
            self._send_file(TRACKER_DIR / 'v3features.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/v4ultra.js':
            self._send_file(TRACKER_DIR / 'v4ultra.js', 'application/javascript; charset=utf-8', allow_gzip=True)
            return
        if parsed.path == '/map/land.webp':
            self._send_file(MAP_DIR / 'land.webp', 'image/webp', cache_max_age=86400)
            return
        if parsed.path == '/map/minimap.bin.gz':
            self._send_file(MAP_DIR / 'minimap.bin.gz', 'application/octet-stream', cache_max_age=86400)
            return
        if parsed.path == '/map/gamemap.bin.gz':
            self._send_file(MAP_DIR / 'gamemap.bin.gz', 'application/octet-stream', cache_max_age=86400)
            return
        if parsed.path == '/map/world.bin.gz':
            self._send_file(MAP_DIR / 'world.bin.gz', 'application/octet-stream', cache_max_age=86400)
            return
        if parsed.path == '/map/leonida.json':
            self._send_file(MAP_DIR / 'leonida.json', 'application/json; charset=utf-8', cache_max_age=86400, allow_gzip=True)
            return
        if parsed.path == '/map/places.json':
            self._send_file(MAP_DIR / 'places.json', 'application/json; charset=utf-8', cache_max_age=86400, allow_gzip=True)
            return
        if parsed.path == '/api/map-meta':
            self._send_json(200, {
                'groupsFr': guides.MAP_GROUP_FR,
                'catsFr': guides.MAP_CAT_FR,
            })
            return
        if parsed.path == '/api/location-media':
            qs = urllib.parse.parse_qs(parsed.query)
            q = (qs.get('q') or [''])[0]
            cat = (qs.get('cat') or [''])[0]
            area = (qs.get('area') or [''])[0]
            x = (qs.get('x') or [None])[0]
            y = (qs.get('y') or [None])[0]
            z = (qs.get('z') or [None])[0]
            self._send_json(200, _fetch_location_media(q, cat, area, x=x, y=y, z=z))
            return
        if parsed.path == '/api/pin-photo':
            qs = urllib.parse.parse_qs(parsed.query)
            pk = str((qs.get('key') or [''])[0]).strip()
            if not pk:
                self.send_error(400)
                return
            h = hashlib.sha256(pk.encode('utf-8')).hexdigest()[:24]
            pdir = SAVEGARAGE_DATA_DIR / 'pin-photos'
            for ext, mime in (('webp', 'image/webp'), ('jpg', 'image/jpeg'), ('png', 'image/png')):
                fp = pdir / f'{h}.{ext}'
                if fp.is_file():
                    self._send_file(fp, mime, cache_max_age=0)
                    return
            self.send_error(404)
            return
        if parsed.path == '/api/saves':
            saves = discover_saves()
            # Never expose full local paths or sensitive IDs in public list unnecessarily
            safe = [{k: v for k, v in s.items() if k != 'id'} for s in saves]
            self._send_json(200, {'saves': safe})
            return
        if parsed.path == '/api/history':
            self._send_json(200, get_history_payload())
            return
        if parsed.path == '/api/timeline':
            self._send_json(200, build_timeline_payload())
            return
        if parsed.path == '/api/friend-card':
            qs = urllib.parse.parse_qs(parsed.query)
            idx = _safe_int((qs.get('index') or ['0'])[0], 0)
            pseudo = (qs.get('name') or [''])[0]
            saves = discover_saves()
            if not saves:
                self._send_json(404, {'error': 'Aucune sauvegarde disponible.'})
                return
            idx = max(0, min(len(saves) - 1, idx))
            rep = build_report(Path(saves[idx]['id']), saves[idx])
            self._send_json(200, build_friend_card(rep, pseudo))
            return
        if parsed.path == '/api/session-plan':
            qs = urllib.parse.parse_qs(parsed.query)
            idx = _safe_int((qs.get('index') or ['0'])[0], 0)
            mins = _safe_int((qs.get('minutes') or ['60'])[0], 60)
            saves = discover_saves()
            if not saves:
                self._send_json(404, {'error': 'Aucune sauvegarde disponible.'})
                return
            idx = max(0, min(len(saves) - 1, idx))
            rep = build_report(Path(saves[idx]['id']), saves[idx])
            self._send_json(200, build_session_plan(rep, mins))
            return
        if parsed.path == '/api/zones':
            qs = urllib.parse.parse_qs(parsed.query)
            idx = _safe_int((qs.get('index') or ['0'])[0], 0)
            saves = discover_saves()
            if not saves:
                self._send_json(404, {'error': 'Aucune sauvegarde disponible.'})
                return
            idx = max(0, min(len(saves) - 1, idx))
            rep = build_report(Path(saves[idx]['id']), saves[idx])
            self._send_json(200, build_zones_payload(rep))
            return
        if parsed.path == '/api/deep-analytics':
            qs = urllib.parse.parse_qs(parsed.query)
            idx = _safe_int((qs.get('index') or ['0'])[0], 0)
            saves = discover_saves()
            if not saves:
                self._send_json(404, {'error': 'Aucune sauvegarde disponible.'})
                return
            idx = max(0, min(len(saves) - 1, idx))
            rep = build_report(Path(saves[idx]['id']), saves[idx])
            self._send_json(200, build_deep_analytics(rep))
            return
        if parsed.path == '/api/ps5/status':
            qs = urllib.parse.parse_qs(parsed.query)
            force_fw = (qs.get('refreshFw') or ['0'])[0] == '1'
            code, data = ps5_bridge.get_status(force_fw=force_fw)
            self._send_json(code, data)
            return
        if parsed.path == '/api/system/info':
            self._send_json(200, {
                'homeDir': str(LEONIDA_HOME),
                'dataDir': str(SAVEGARAGE_DATA_DIR),
                'version': _get_current_version(),
                'port': PORT,
                'canAutoUpdate': bool(EXE_PATH and Path(EXE_PATH).is_file()),
                'exePath': EXE_PATH,
            })
            return
        if parsed.path == '/api/system/check-update':
            self._send_json(200, _fetch_latest_release_info())
            return
        if parsed.path == '/api/system/update-status':
            with _UPDATE_LOCK:
                st = dict(_UPDATE_STATE)
            st['canAutoUpdate'] = bool(EXE_PATH and Path(EXE_PATH).is_file())
            self._send_json(200, st)
            return
        if parsed.path == '/api/coach/status':
            qs = urllib.parse.parse_qs(parsed.query)
            o_url = (qs.get('ollamaUrl') or ['http://127.0.0.1:11434'])[0]
            l_url = (qs.get('lmstudioUrl') or ['http://127.0.0.1:1234'])[0]
            self._send_json(200, coach_engine.detect_local_llms(o_url, l_url))
            return
        if parsed.path == '/api/coach/ollama-pull-status':
            self._send_json(200, coach_engine.get_ollama_pull_status())
            return
        if parsed.path == '/api/compare':
            qs = urllib.parse.parse_qs(parsed.query)
            saves = discover_saves()
            if len(saves) < 2:
                self._send_json(400, {'error': 'Il faut au moins 2 sauvegardes déchiffrées pour comparer.'})
                return
            try:
                ia = int((qs.get('a') or ['1'])[0])
                ib = int((qs.get('b') or ['0'])[0])
                ia = max(0, min(len(saves) - 1, ia))
                ib = max(0, min(len(saves) - 1, ib))
                ra = build_report(Path(saves[ia]['id']), saves[ia])
                rb = build_report(Path(saves[ib]['id']), saves[ib])
                self._send_json(200, compare_reports(ra, rb))
            except Exception as e:
                self._send_json(500, {'error': str(e)})
            return
        if parsed.path == '/api/report':
            qs = urllib.parse.parse_qs(parsed.query)
            idx = _safe_int((qs.get('index') or ['0'])[0], 0)
            saves = discover_saves()
            if not saves:
                self._send_json(404, {'error': 'Aucune sauvegarde GTA 6 déchiffrée trouvée. Va dans l’onglet « 📡 Synchro PS5 » pour récupérer ta sauvegarde depuis ta PS5.'})
                return
            if idx < 0 or idx >= len(saves):
                idx = 0
            chosen = saves[idx]
            try:
                report = build_report(Path(chosen['id']), chosen)
                self._send_json(200, report)
            except Exception as e:
                self._send_json(500, {'error': str(e)})
            return
        self.send_error(404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        try:
            length = int(self.headers.get('Content-Length') or '0')
            if length > 35 * 1024 * 1024:
                self._send_json(413, {'error': 'payload_too_large'})
                return
            raw = self.rfile.read(length) if length > 0 else b'{}'
            body = json.loads(raw.decode('utf-8') or '{}')
        except Exception:
            self._send_json(400, {'error': 'bad_request'})
            return

        if parsed.path.startswith('/api/ps5/'):
            action = parsed.path[len('/api/ps5/'):]
            code, data = ps5_bridge.forward_post(action, body)
            self._send_json(code, data)
            return

        if parsed.path == '/api/coach/ask':
            question = str(body.get('question') or '').strip()
            if not question:
                self._send_json(400, {'error': 'Question vide.'})
                return
            report = None
            saves = discover_saves()
            if saves:
                try:
                    idx = int(body.get('saveIndex') or 0)
                    idx = max(0, min(len(saves) - 1, idx))
                    report = build_report(Path(saves[idx]['id']), saves[idx])
                except Exception:
                    report = None
            res = coach_engine.answer_coach(question, report, body)
            self._send_json(200, res)
            return

        if parsed.path == '/api/coach/ollama-start':
            o_url = str(body.get('ollamaUrl') or 'http://127.0.0.1:11434')
            self._send_json(200, coach_engine.start_ollama(o_url))
            return

        if parsed.path == '/api/coach/ollama-pull':
            model = str(body.get('model') or 'qwen2.5:3b')
            o_url = str(body.get('ollamaUrl') or 'http://127.0.0.1:11434')
            self._send_json(200, coach_engine.start_ollama_pull(model, o_url))
            return

        if parsed.path == '/api/saves/import':
            try:
                b64 = body.get('dataBase64') or ''
                fname = body.get('filename') or 'memory.dat'
                raw_bytes = base64.b64decode(b64)
                res = _import_decrypted_save(fname, raw_bytes)
                self._send_json(200, res)
            except Exception as e:
                self._send_json(400, {'error': str(e)})
            return

        if parsed.path == '/api/system/open-folder':
            try:
                os.startfile(str(LEONIDA_HOME))
                self._send_json(200, {'ok': True, 'path': str(LEONIDA_HOME)})
            except Exception as e:
                self._send_json(500, {'error': str(e)})
            return

        if parsed.path == '/api/pin-photo':
            try:
                pk = str(body.get('key') or '').strip()
                b64 = str(body.get('dataBase64') or '').strip()
                if not pk or not b64:
                    self._send_json(400, {'error': 'Données manquantes.'})
                    return
                if ',' in b64[:64]:
                    b64 = b64.split(',', 1)[1]
                raw_img = base64.b64decode(b64)
                if len(raw_img) < 64 or len(raw_img) > 8 * 1024 * 1024:
                    self._send_json(400, {'error': 'Image trop lourde (max 8 Mo).'})
                    return
                ext = 'png' if raw_img[:8] == b'\x89PNG\r\n\x1a\n' else ('webp' if raw_img[:4] == b'RIFF' and raw_img[8:12] == b'WEBP' else ('jpg' if raw_img[:2] == b'\xff\xd8' else ''))
                if not ext:
                    self._send_json(400, {'error': 'Format accepté : PNG, JPG ou WebP.'})
                    return
                h = hashlib.sha256(pk.encode('utf-8')).hexdigest()[:24]
                pdir = SAVEGARAGE_DATA_DIR / 'pin-photos'
                pdir.mkdir(parents=True, exist_ok=True)
                for old_ext in ('png', 'jpg', 'webp'):
                    old_f = pdir / f'{h}.{old_ext}'
                    if old_f.is_file():
                        old_f.unlink()
                (pdir / f'{h}.{ext}').write_bytes(raw_img)
                self._send_json(200, {'ok': True, 'url': f'/api/pin-photo?key={urllib.parse.quote(pk)}&t={int(time.time())}'})
            except Exception as e:
                self._send_json(400, {'error': str(e)})
            return

        if parsed.path == '/api/pin-photo/delete':
            pk = str(body.get('key') or '').strip()
            if pk:
                h = hashlib.sha256(pk.encode('utf-8')).hexdigest()[:24]
                pdir = SAVEGARAGE_DATA_DIR / 'pin-photos'
                for old_ext in ('png', 'jpg', 'webp'):
                    old_f = pdir / f'{h}.{old_ext}'
                    if old_f.is_file():
                        try:
                            old_f.unlink()
                        except Exception:
                            pass
            self._send_json(200, {'ok': True})
            return

        if parsed.path == '/api/system/open-url':
            url = str(body.get('url') or '').strip()
            u = urllib.parse.urlparse(url)
            host = (u.hostname or '').lower()
            allowed_host = (
                host == 'garlicsaves.com'
                or host.endswith('.garlicsaves.com')
                or host == 'ollama.com'
                or host.endswith('.ollama.com')
                or host in ('mapgenie.io', 'www.mapgenie.io', 'youtube.com', 'www.youtube.com', 'youtu.be', 'www.google.com', 'google.com', 'www.bing.com', 'bing.com')
                or (host == 'github.com' and u.path.lower().startswith('/sinnss/leonidatracker'))
            )
            if u.scheme != 'https' or not allowed_host:
                self._send_json(400, {'error': 'URL non autorisée.'})
                return
            try:
                webbrowser.open(url)
                self._send_json(200, {'ok': True})
            except Exception as e:
                self._send_json(500, {'error': str(e)})
            return

        if parsed.path == '/api/system/firewall-fix':
            try:
                ps1 = _ensure_firewall_script()
                ps_cmd = (
                    f"Start-Process -FilePath 'powershell.exe' -Verb RunAs "
                    f"-ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','{str(ps1).replace(chr(39), chr(39)*2)}')"
                )
                subprocess.Popen(['powershell.exe', '-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps_cmd])
                self._send_json(200, {'ok': True, 'message': 'Demande Administrateur Windows ouverte pour configurer le pare-feu PS5.'})
            except Exception as e:
                self._send_json(500, {'error': str(e)})
            return

        if parsed.path == '/api/system/install-update':
            st = _start_auto_update(
                asset_url=body.get('assetUrl') or '',
                version=body.get('version') or '',
                expected_size=_safe_int(body.get('assetSize'), 0),
            )
            self._send_json(200, st)
            return

        if parsed.path == '/api/system/clear-cache':
            REPORT_CACHE.clear()
            self._send_json(200, {'ok': True})
            return

        if parsed.path == '/api/system/shutdown':
            self._send_json(200, {'ok': True})
            def _stop():
                ps5_bridge._cleanup()
                try:
                    self.server.shutdown()
                except Exception:
                    pass
                os._exit(0)
            threading.Thread(target=_stop, daemon=True).start()
            return

        self.send_error(404)


def main():
    open_browser = '--open' in sys.argv
    # Warm up the read-only PS5 transfer engine in background so PS5 Sync tab is instant
    threading.Thread(target=ps5_bridge.ensure_engine, daemon=True).start()
    server = http.server.ThreadingHTTPServer((HOST, PORT), TrackerHandler)
    url = f'http://{HOST}:{PORT}'
    print(f'GTA 6 Tracker running (READ-ONLY): {url}', flush=True)
    if open_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
