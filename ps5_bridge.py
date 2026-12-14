# -*- coding: utf-8 -*-
"""Pont sécurisé (100 % lecture seule côté PS5) entre le GTA 6 Tracker et le moteur de transfert Save Garage.

Ce module :
- Démarre automatiquement le moteur local Save Garage (port 7283, --no-browser) s'il n'est pas déjà lancé.
- N'expose QUE les opérations de lecture/récupération depuis la PS5 (découverte, connexion, appairage,
  téléchargement, déchiffrement, connexion GarlicSaves, pool communautaire, pare-feu).
- N'expose JAMAIS aucune route d'édition, de patch ou d'envoi vers la PS5 (/api/send, /api/patch, etc.).
"""
import atexit
import json
import os
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

SG_HOST = '127.0.0.1'
SG_PORT = 7283
SG_BASE = f'http://{SG_HOST}:{SG_PORT}'

_THIS_DIR = Path(__file__).resolve().parent
if os.environ.get('LEONIDA_SG_ROOT'):
    SG_ROOT = Path(os.environ['LEONIDA_SG_ROOT'])
elif (_THIS_DIR.parent / 'save-garage' / 'app').is_dir():
    SG_ROOT = _THIS_DIR.parent / 'save-garage'
else:
    SG_ROOT = _THIS_DIR.parent / 'save-garage' / 'SaveGarage'
SG_PYTHON = SG_ROOT / 'app' / 'python' / 'python.exe'
SG_MAIN = SG_ROOT / 'app' / 'engine' / 'main.py'

_LOCK = threading.Lock()
_CHILD_PROC = None
_FW_CACHE = {'ts': 0.0, 'data': {}}


def _http(method: str, path: str, body=None, timeout: float = 15.0):
    url = SG_BASE + path
    data = None
    headers = {'Host': f'{SG_HOST}:{SG_PORT}'}
    if body is not None:
        data = json.dumps(body).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode('utf-8', errors='replace')
            return resp.status, json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', errors='replace')
        try:
            parsed = json.loads(raw) if raw.strip() else {'error': f'HTTP {e.code}'}
        except Exception:
            parsed = {'error': f'HTTP {e.code}', 'detail': raw[:300]}
        return e.code, parsed
    except Exception as e:
        return 503, {'error': 'engine_unreachable', 'detail': str(e)}


def is_running() -> bool:
    code, _ = _http('GET', '/api/state', timeout=1.5)
    return code == 200


def ensure_engine() -> bool:
    """S'assure que le moteur Save Garage tourne en arrière-plan sur 127.0.0.1:7283."""
    global _CHILD_PROC
    if is_running():
        return True
    with _LOCK:
        if is_running():
            return True
        if not SG_PYTHON.is_file() or not SG_MAIN.is_file():
            return False
        flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
        child_env = os.environ.copy()
        if os.environ.get('SAVEGARAGE_DATA'):
            Path(os.environ['SAVEGARAGE_DATA']).mkdir(parents=True, exist_ok=True)
            child_env['SAVEGARAGE_DATA'] = os.environ['SAVEGARAGE_DATA']
        _CHILD_PROC = subprocess.Popen(
            [str(SG_PYTHON), str(SG_MAIN), '--no-browser'],
            cwd=str(SG_ROOT),
            env=child_env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=flags,
        )
    # Wait up to 8 seconds for engine startup
    for _ in range(40):
        time.sleep(0.2)
        if is_running():
            return True
    return False


def _cleanup():
    global _CHILD_PROC
    if _CHILD_PROC is not None:
        try:
            _CHILD_PROC.terminate()
        except Exception:
            pass
        _CHILD_PROC = None


atexit.register(_cleanup)


def get_status(force_fw: bool = False):
    """Retourne l'état complet de synchronisation PS5 (console, appairage, GarlicSaves, job, pare-feu)."""
    if not ensure_engine():
        return 503, {
            'engineRunning': False,
            'error': 'Impossible de démarrer le moteur local de transfert PS5 (Save Garage).',
        }
    code, st = _http('GET', '/api/state', timeout=5.0)
    if code != 200:
        return code, {'engineRunning': False, 'error': st.get('error', 'Erreur moteur PS5')}

    job = st.get('job') or {}
    is_running = job.get('status') == 'running'

    # Auto-reconnect to last known console FIRST so pending-decrypt sees it
    if not st.get('console') and not is_running:
        c_code, c_res = _http('POST', '/api/console/last', {}, timeout=5.0)
        if c_code == 200 and c_res.get('found') and isinstance(c_res.get('state'), dict):
            st = c_res['state']
            job = st.get('job') or {}

    _, pending = _http('GET', '/api/pending-decrypt', timeout=4.0)

    # Cache firewall check for 45s (and skip slow PowerShell checks during active transfer jobs!)
    now = time.monotonic()
    need_fw = force_fw or (not _FW_CACHE['data']) or (not is_running and (now - _FW_CACHE['ts'] > 45.0))
    if need_fw:
        fw_code, fw = _http('GET', '/api/firewall', timeout=10.0)
        if fw_code == 200 and isinstance(fw, dict):
            virt = ('zerotier', 'hamachi', 'vethernet', 'nord', 'openvpn', 'wireguard', 'tailscale', 'vmware', 'virtualbox')
            fw = dict(fw)
            if isinstance(fw.get('public'), list):
                fw['publicReal'] = [n for n in fw['public'] if not any(v in str(n).lower() for v in virt)]
            _FW_CACHE['data'] = fw
            _FW_CACHE['ts'] = now
    fw = _FW_CACHE['data'] or {}

    # Sanitize & keep only read-only / transfer fields
    slots = []
    for sl in st.get('slots') or []:
        slots.append({
            'file': sl.get('file'),
            'subtitle': sl.get('subtitle'),
            'savedAt': sl.get('savedAt'),
            'decrypt': sl.get('decrypt'),
            'size': sl.get('size'),
        })

    return 200, {
        'engineRunning': True,
        'version': st.get('version'),
        'console': st.get('console'),
        'paired': bool(st.get('paired')),
        'garlic': st.get('garlic') or {},
        'pool': st.get('pool') or {},
        'reachOut': st.get('reachOut') or {},
        'backupService': st.get('backupService') or {},
        'selectionId': st.get('selectionId'),
        'slots': slots,
        'pendingDecrypt': pending if isinstance(pending, dict) else {},
        'firewall': fw if isinstance(fw, dict) else {},
        'job': {
            'id': job.get('id'),
            'kind': job.get('kind'),
            'stage': job.get('stage'),
            'status': job.get('status'),
            'progress': job.get('progress'),
            'needPower': bool(job.get('needPower')),
            'accounts': job.get('accounts'),
            'error': job.get('error'),
            'hint': job.get('hint'),
            'wait': job.get('wait'),
            'elapsed': job.get('elapsed'),
            'stageElapsed': job.get('stageElapsed'),
            'slotIndex': job.get('slotIndex'),
            'slotCount': job.get('slotCount'),
            'slotFile': job.get('slotFile'),
            'queue': job.get('queue'),
            'line': job.get('line'),
            'estimate': job.get('estimate'),
            'keyBusy': bool(job.get('keyBusy')),
            'backup': job.get('backup') or [],
            'crypto': job.get('crypto') or {},
            'saved': job.get('saved'),
            'skipped': job.get('skipped'),
            'log': (job.get('log') or [])[-40:],
        },
    }


def forward_post(action: str, body: dict):
    """Route uniquement les actions de lecture/synchro PS5 autorisées (jamais d'écriture vers la PS5)."""
    if not ensure_engine():
        return 503, {'error': 'engine_unreachable', 'detail': 'Moteur de transfert PS5 non démarré.'}

    allowed = {
        'discover': ('/api/discover', 12.0),
        'connect-last': ('/api/console/last', 8.0),
        'connect': ('/api/console', 10.0),
        'signin': ('/api/signin', 15.0),
        'signin-cancel': ('/api/signin/cancel', 8.0),
        'pair': ('/api/pair', 10.0),
        'download': ('/api/download', 10.0),
        'retry-decrypt': ('/api/retry-decrypt', 10.0),
        'choose-account': ('/api/choose-account', 8.0),
        'decrypt-slot': ('/api/decrypt-slot', 10.0),
        'cancel': ('/api/cancel', 8.0),
        'pool': ('/api/pool/settings', 8.0),
        'reachout': ('/api/reachout/settings', 8.0),
    }
    if action not in allowed:
        return 403, {'error': 'forbidden', 'detail': 'Action non autorisée en mode lecture seule.'}

    sg_path, timeout = allowed[action]
    payload = body if isinstance(body, dict) else {}
    if action == 'download':
        # Reuse unchanged decrypted slots by default (5-10x faster repeat syncs!)
        payload = {'reuse': bool(payload.get('reuse', True))}
    code, res = _http('POST', sg_path, payload, timeout=timeout)
    # Auto-connect when discovery finds exactly 1 PS5 so the user never has to click twice!
    if action == 'discover' and code == 200 and isinstance(res, dict):
        consoles = res.get('consoles') or []
        if len(consoles) == 1 and consoles[0].get('host'):
            c_code, c_res = _http('POST', '/api/console', {'host': consoles[0]['host']}, timeout=10.0)
            if c_code == 200:
                res = dict(res)
                res['autoConnected'] = consoles[0]
    return code, res
