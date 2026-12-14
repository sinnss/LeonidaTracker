# 🌴 LeonidaTracker — GTA VI 100% & Platinum Progress Tracker (PS5)

> **🔒 100% Read-Only PS5 Tracker** • **🌍 7 Languages** (FR, EN, ES, DE, IT, PT, TR) • **🖥️ Native Windows Desktop Window** • **🤖 Local AI Coach (Built-in + Ollama / LM Studio)**

**LeonidaTracker** is an open-source desktop application for Windows that reads your decrypted **PS5 Grand Theft Auto VI** save locally to track everything left for **100% completion** and the **Platinum Trophy**, without ever modifying or writing back to your PS5 console.

---

## ✨ Features / Fonctionnalités

- **📋 Complete 100% Checklist** — Tracks all 35 official completion categories, exact missing counts, chapter progress, and finances.
- **🗺️ Ultra-Sharp Vector Leonida Map** — HiDPI Canvas map with 4,000+ interactive pins, Dark/Light themes, auto-sync with your PS5 save, nearest unfinished pin (`N`), optimized farm route (`R`), region zoom, and right-click custom pins.
- **🏆 Platinum HQ (55 PS5 Trophies)** — Automatic save-based trophy detection + step-by-step guides + manual PSN trophy checkmarks.
- **🎯 80 Challenges & Step-by-Step Guides** — Progress tracking, strategies, and built-in timed challenge countdown timer with 6 official GTA VI presets + audio chime.
- **📡 Built-in Read-Only PS5 Sync** — Fetches and decrypts your PS5 save directly inside the app via Save Garage (`v1.62.0+`), with **strict write/send blocking (`HTTP 403`)**, 1-click Windows Firewall setup, and Community Pool support.
- **🤖 Hybrid Local AI Coach** — Instant zero-hallucination built-in GTA VI expert connected to your live save, PLUS automatic detection of **Ollama** (`127.0.0.1:11434`) and **LM Studio** (`127.0.0.1:1234`) with live save RAG (100% local, nothing leaves your PC).
- **⚙️ Full Options & Settings Panel** — 5 visual themes (Vice Neon, Miami Sunset, Ocean, Everglades, OLED), 7 languages, compact/comfort density, font scaling, **Streamer Privacy Mode** (blurs PSN ID & local IPs), map customization, AI parameters, and JSON backup/restore.
- **📸 Shareable PNG Progress Card** — Generates a privacy-safe `1200×630` Vice City progress card for Discord / WhatsApp (zero personal IDs).
- **⚖️ 2-Save Comparator & Drag-and-Drop Import** — Compare two saves to see exact deltas (`+%`, new challenges, missions, trophies) or drag-and-drop any decrypted `memory.dat` / `SARC*` file.
- **🖥️ Native Standalone `.exe`** — Launches in a frameless Chromium `--app` desktop window (Chrome / Edge / Brave) with no browser tabs, no black console window, clean auto-shutdown on close, and all user data neatly stored in `Documents\LeonidaTracker\`.

---

## 🌍 Supported Languages / Langues disponibles

🇫🇷 Français • 🇬🇧 English • 🇪🇸 Español • 🇩🇪 Deutsch • 🇮🇹 Italiano • 🇵🇹 Português • 🇹🇷 Türkçe

---

## 🚀 Quick Start (Windows)

### Option 1 — Portable Windows Package (Recommended)
1. Download **`LeonidaTracker-v1.4.1-Windows.zip`** from the [Releases](../../releases) page.
2. Right-click the ZIP → **Extract All** anywhere (Desktop, Documents, USB…).
3. Double-click **`LeonidaTracker.exe`** *(or `Lancer-LeonidaTracker.bat`)* — it opens directly in a native Windows application window and stores your saves & settings neatly in `Documents\LeonidaTracker\`.
4. *(First PS5 sync)* Follow the built-in 4-step Setup Wizard (Language → 1-click Firewall → GarlicSaves → PS5 Pairing).

### Option 2 — Run from Source / Build `.exe`
Requires [Save Garage](https://github.com/NotHGM/save-garage) placed alongside this repository (`../save-garage/SaveGarage`) or pointed to via `LEONIDA_SG_ROOT`:

```powershell
# Run locally
.\Start-GTA6-Tracker.bat

# Build standalone LeonidaTracker.exe (requires .NET Framework 4.x csc.exe, built into Windows 10/11)
..\save-garage\SaveGarage\app\python\python.exe .\build\build_exe.py
```

---

## 🔒 Privacy & Safety Guarantee
- **Read-only on PS5:** All write/patch/restore endpoints (`send`, `patch`, `edit`) are hard-blocked (`HTTP 403`) by `ps5_bridge.py`.
- **100% local:** Your saves, settings, and local AI Coach (including Ollama/LM Studio) stay strictly on `127.0.0.1`.

---

## 🙏 Credits & License
- Powered by the save parsing, vector map data, and read-only PS5 transfer engine of **[Save Garage](https://github.com/NotHGM/save-garage)** (licensed under GNU GPLv3).
- Licensed under the **GNU General Public License v3.0** — see [LICENSE](LICENSE).
