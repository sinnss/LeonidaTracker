# -*- coding: utf-8 -*-
"""Build script for clean portable LeonidaTracker-Windows.zip (transparent files, zero embedded dropper, zero private data)."""
import os
import shutil
import struct
import subprocess
import zlib
import zipfile
from pathlib import Path

APP_VERSION = '1.4.1'
BUILD_VERSION = f'{APP_VERSION}-sg1.62.0'
TRACKER_DIR = Path(__file__).resolve().parent.parent
SG_APP_DIR = (
    Path(os.environ['LEONIDA_SG_ROOT']) / 'app'
    if os.environ.get('LEONIDA_SG_ROOT')
    else (TRACKER_DIR.parent / 'save-garage' / 'SaveGarage' / 'app')
)
BUILD_DIR = TRACKER_DIR / 'build'
DIST_DIR = TRACKER_DIR / 'dist'
CSC_EXE = Path(r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe')

BUILD_DIR.mkdir(parents=True, exist_ok=True)
DIST_DIR.mkdir(parents=True, exist_ok=True)


def make_icon_ico(out_path: Path):
    """Create a crisp 64x64 Vice City neon PNG-encoded .ico file with pure stdlib."""
    w = h = 64
    rows = []
    for y in range(h):
        row = bytearray([0])
        for x in range(w):
            cx = max(14 - x, 0, x - (w - 15))
            cy = max(14 - y, 0, y - (h - 15))
            if cx * cx + cy * cy > 14 * 14:
                row.extend((0, 0, 0, 0))
                continue
            t = (x + y) / float(w + h - 2)
            r = int(255 * (1 - 0.12 * t))
            g = int(95 + 75 * t)
            b = int(135 - 45 * t)
            a = 255
            in_v = (
                15 <= y <= 49 and (
                    abs((x - 16) - (y - 15) * 0.28) <= 3.1
                    or abs((x - 36) + (y - 15) * 0.28) <= 3.1
                )
                and 13 <= x <= 39
            )
            in_i = (15 <= y <= 49 and 44 <= x <= 50)
            if in_v or in_i:
                r, g, b = 12, 15, 26
            row.extend((r, g, b, a))
        rows.append(bytes(row))
    raw_img = b''.join(rows)

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw_img, 9)) + chunk(b'IEND', b'')
    ico = struct.pack('<HHH', 0, 1, 1) + struct.pack('<BBBBHHII', w, h, 0, 0, 1, 32, len(png), 22) + png
    out_path.write_bytes(ico)


LAUNCHER_CS = r'''
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("LeonidaTracker")]
[assembly: AssemblyDescription("Read-only GTA VI (PS5) 100% & Platinum Progress Tracker")]
[assembly: AssemblyProduct("LeonidaTracker")]
[assembly: AssemblyCopyright("Copyright (C) 2026 LeonidaTracker Contributors (GNU GPLv3)")]
[assembly: AssemblyVersion("__APP_VERSION__.0")]
[assembly: AssemblyFileVersion("__APP_VERSION__.0")]

namespace LeonidaTracker
{
    class SplashForm : Form
    {
        private Label _statusLabel;
        private int _progress = 20;
        private Panel _barPanel;

        public SplashForm(Icon appIcon)
        {
            this.FormBorderStyle = FormBorderStyle.None;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.Size = new Size(440, 180);
            this.BackColor = Color.FromArgb(13, 16, 27);
            this.ForeColor = Color.FromArgb(238, 242, 255);
            this.Text = "LeonidaTracker";
            this.TopMost = true;
            this.ShowInTaskbar = true;
            this.DoubleBuffered = true;
            if (appIcon != null) this.Icon = appIcon;

            var badge = new Label();
            badge.Text = "VI";
            badge.Font = new Font("Segoe UI", 16f, FontStyle.Bold);
            badge.ForeColor = Color.FromArgb(12, 15, 26);
            badge.BackColor = Color.FromArgb(255, 110, 128);
            badge.TextAlign = ContentAlignment.MiddleCenter;
            badge.Bounds = new Rectangle(26, 28, 46, 46);
            this.Controls.Add(badge);

            var title = new Label();
            title.Text = "LeonidaTracker";
            title.Font = new Font("Segoe UI", 18f, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(238, 242, 255);
            title.AutoSize = true;
            title.Location = new Point(86, 26);
            this.Controls.Add(title);

            var sub = new Label();
            sub.Text = "GTA VI 100 % & Platine  •  100 % lecture seule";
            sub.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            sub.ForeColor = Color.FromArgb(148, 163, 184);
            sub.AutoSize = true;
            sub.Location = new Point(88, 58);
            this.Controls.Add(sub);

            _statusLabel = new Label();
            _statusLabel.Text = "Démarrage de LeonidaTracker...";
            _statusLabel.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            _statusLabel.ForeColor = Color.FromArgb(203, 213, 225);
            _statusLabel.Bounds = new Rectangle(26, 102, 388, 22);
            this.Controls.Add(_statusLabel);

            _barPanel = new Panel();
            _barPanel.Bounds = new Rectangle(26, 132, 388, 9);
            _barPanel.BackColor = Color.FromArgb(27, 33, 54);
            _barPanel.Paint += (s, e) =>
            {
                int fillW = Math.Max(10, (int)(_barPanel.Width * (_progress / 100.0)));
                using (var br = new LinearGradientBrush(
                    new Rectangle(0, 0, Math.Max(1, _barPanel.Width), _barPanel.Height),
                    Color.FromArgb(255, 95, 135),
                    Color.FromArgb(56, 232, 255),
                    0f))
                {
                    e.Graphics.FillRectangle(br, 0, 0, fillW, _barPanel.Height);
                }
            };
            this.Controls.Add(_barPanel);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (var topGrad = new LinearGradientBrush(
                new Rectangle(0, 0, this.Width, 4),
                Color.FromArgb(255, 95, 135),
                Color.FromArgb(56, 232, 255),
                0f))
            {
                e.Graphics.FillRectangle(topGrad, 0, 0, this.Width, 4);
            }
            using (var pen = new Pen(Color.FromArgb(55, 65, 95), 1))
            {
                e.Graphics.DrawRectangle(pen, 0, 0, this.Width - 1, this.Height - 1);
            }
        }

        public void SetStatus(string text, int percent)
        {
            if (this.IsDisposed || !this.IsHandleCreated) return;
            try
            {
                this.BeginInvoke((Action)(() =>
                {
                    if (this.IsDisposed) return;
                    _statusLabel.Text = text;
                    _progress = Math.Max(0, Math.Min(100, percent));
                    _barPanel.Invalidate();
                }));
            }
            catch { }
        }
    }

    class Program
    {
        const int TRACKER_PORT = 7284;
        const string TRACKER_URL = "http://127.0.0.1:7284";

        static Process _serverProc = null;
        static Icon _appIcon = null;

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        static void GracefulShutdownServer()
        {
            try
            {
                // Clean HTTP shutdown request -> server.py cleanly stops Save Garage and itself
                var req = (HttpWebRequest)WebRequest.Create(TRACKER_URL + "/api/system/shutdown");
                req.Method = "POST";
                req.ContentType = "application/json";
                req.Timeout = 2000;
                using (var s = req.GetRequestStream())
                {
                    byte[] body = new byte[] { (byte)'{', (byte)'}' };
                    s.Write(body, 0, body.Length);
                }
                using (req.GetResponse()) { }
            }
            catch { }

            try
            {
                if (_serverProc != null && !_serverProc.HasExited)
                {
                    if (!_serverProc.WaitForExit(2500))
                    {
                        _serverProc.Kill();
                    }
                }
            }
            catch { }
        }

        static bool IsPortOpen(int port)
        {
            try
            {
                using (var client = new TcpClient())
                {
                    var res = client.BeginConnect("127.0.0.1", port, null, null);
                    bool ok = res.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(300));
                    if (ok && client.Connected) { client.EndConnect(res); return true; }
                }
            }
            catch { }
            return false;
        }

        static string FindChromiumBrowser()
        {
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

            string[] candidates = new string[]
            {
                Path.Combine(pf, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(local, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
                Path.Combine(pf86, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
                Path.Combine(local, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
                Path.Combine(local, "Vivaldi", "Application", "vivaldi.exe"),
            };

            foreach (var path in candidates)
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path))
                    return path;
            }
            return null;
        }

        static void RunTrayFallback(string homeDir)
        {
            try { Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true }); } catch { }

            using (var tray = new NotifyIcon())
            {
                tray.Icon = _appIcon ?? SystemIcons.Application;
                tray.Text = "LeonidaTracker";
                tray.Visible = true;

                var menu = new ContextMenu();
                menu.MenuItems.Add("Ouvrir LeonidaTracker", (s, e) =>
                {
                    try { Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true }); } catch { }
                });
                menu.MenuItems.Add("Ouvrir Documents\\LeonidaTracker", (s, e) =>
                {
                    try { Process.Start(new ProcessStartInfo(homeDir) { UseShellExecute = true }); } catch { }
                });
                menu.MenuItems.Add("-");
                menu.MenuItems.Add("Quitter", (s, e) => Application.ExitThread());
                tray.ContextMenu = menu;
                tray.DoubleClick += (s, e) =>
                {
                    try { Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true }); } catch { }
                };

                Application.Run();
                tray.Visible = false;
            }
        }

        [STAThread]
        static int Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string exePath = Assembly.GetExecutingAssembly().Location;
            string appDir = Path.GetDirectoryName(exePath);
            try { _appIcon = Icon.ExtractAssociatedIcon(exePath); } catch { }

            string sgRoot = Path.Combine(appDir, "app", "save-garage");
            string pythonExe = Path.Combine(sgRoot, "app", "python", "python.exe");
            string serverPy = Path.Combine(appDir, "app", "tracker", "server.py");

            if (!File.Exists(pythonExe) || !File.Exists(serverPy))
            {
                MessageBox.Show(
                    "Fichiers de l'application introuvables.\n\nAssure-toi d'avoir bien extrait TOUT le dossier du fichier ZIP avant de lancer LeonidaTracker.exe.",
                    "LeonidaTracker",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
                return 1;
            }

            string docsDir = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            string homeDir = Path.Combine(docsDir, "LeonidaTracker");
            string dataDir = Path.Combine(homeDir, "data");
            string profileDir = Path.Combine(homeDir, "window-profile");
            Directory.CreateDirectory(homeDir);
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(profileDir);

            string browserExe = FindChromiumBrowser();
            bool startedServer = false;
            Exception startupError = null;

            using (var splash = new SplashForm(_appIcon))
            {
                splash.Shown += (sender, evt) =>
                {
                    var worker = new Thread(() =>
                    {
                        try
                        {
                            if (!IsPortOpen(TRACKER_PORT))
                            {
                                splash.SetStatus("Démarrage du serveur local...", 55);
                                var psi = new ProcessStartInfo(pythonExe, "\"" + serverPy + "\" --no-browser");
                                psi.WorkingDirectory = homeDir;
                                psi.UseShellExecute = false;
                                psi.CreateNoWindow = true;
                                psi.WindowStyle = ProcessWindowStyle.Hidden;
                                psi.EnvironmentVariables["LEONIDA_HOME"] = homeDir;
                                psi.EnvironmentVariables["LEONIDA_SG_ROOT"] = sgRoot;
                                psi.EnvironmentVariables["SAVEGARAGE_DATA"] = dataDir;
                                psi.EnvironmentVariables["PYTHONUTF8"] = "1";

                                _serverProc = Process.Start(psi);
                                startedServer = true;

                                bool ready = false;
                                for (int i = 0; i < 60; i++)
                                {
                                    if (IsPortOpen(TRACKER_PORT)) { ready = true; break; }
                                    if (_serverProc.HasExited) break;
                                    Thread.Sleep(200);
                                }
                                if (!ready)
                                {
                                    throw new Exception("Le serveur local n'a pas répondu sur le port " + TRACKER_PORT + ".");
                                }
                            }
                            splash.SetStatus("Ouverture de LeonidaTracker...", 100);
                            Thread.Sleep(150);
                        }
                        catch (Exception ex)
                        {
                            startupError = ex;
                        }
                        finally
                        {
                            try
                            {
                                if (!splash.IsDisposed && splash.IsHandleCreated)
                                    splash.BeginInvoke((Action)(() => splash.Close()));
                            }
                            catch { }
                        }
                    });
                    worker.IsBackground = true;
                    worker.Start();
                };
                Application.Run(splash);
            }

            if (startupError != null)
            {
                GracefulShutdownServer();
                MessageBox.Show(
                    "Impossible de démarrer LeonidaTracker :\n\n" + startupError.Message,
                    "LeonidaTracker — Erreur",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }

            try
            {
                if (browserExe != null)
                {
                    string appArgs =
                        "--app=" + TRACKER_URL +
                        " --user-data-dir=\"" + profileDir + "\"" +
                        " --window-size=1420,900" +
                        " --no-first-run" +
                        " --no-default-browser-check" +
                        " --disable-extensions" +
                        " --disable-sync" +
                        " --disable-background-mode" +
                        " --disable-features=Translate";

                    var appPsi = new ProcessStartInfo(browserExe, appArgs);
                    appPsi.UseShellExecute = false;
                    var sw = Stopwatch.StartNew();
                    using (var appProc = Process.Start(appPsi))
                    {
                        if (startedServer && appProc != null)
                        {
                            appProc.WaitForExit();
                            if (sw.ElapsedMilliseconds < 2500 && _serverProc != null && !_serverProc.HasExited)
                            {
                                RunTrayFallback(homeDir);
                            }
                        }
                    }
                }
                else
                {
                    if (startedServer) RunTrayFallback(homeDir);
                    else Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true });
                }
                return 0;
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Erreur lors de l'ouverture de LeonidaTracker :\n\n" + ex.Message,
                    "LeonidaTracker — Erreur",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }
            finally
            {
                if (startedServer)
                {
                    GracefulShutdownServer();
                }
            }
        }
    }
}
'''


def write_plain_helpers(stage_dir: Path):
    """Plain readable fallback launcher & firewall helper scripts."""
    (stage_dir / 'Lancer-LeonidaTracker.bat').write_text(
        '@echo off\r\n'
        'chcp 65001 >nul\r\n'
        'set "LEONIDA_HOME=%USERPROFILE%\\Documents\\LeonidaTracker"\r\n'
        'set "LEONIDA_SG_ROOT=%~dp0app\\save-garage"\r\n'
        'set "SAVEGARAGE_DATA=%LEONIDA_HOME%\\data"\r\n'
        'set "PYTHONUTF8=1"\r\n'
        'if not exist "%SAVEGARAGE_DATA%" mkdir "%SAVEGARAGE_DATA%"\r\n'
        '"%~dp0app\\save-garage\\app\\python\\python.exe" "%~dp0app\\tracker\\server.py" --open\r\n',
        encoding='utf-8',
    )

    (stage_dir / 'setup-pare-feu.ps1').write_text(
        "$ErrorActionPreference = 'Stop'\r\n"
        "$program = Join-Path $PSScriptRoot 'app\\save-garage\\app\\python\\python.exe'\r\n"
        "$virt = @('zerotier','hamachi','vethernet','nord','openvpn','wireguard','tailscale','vmware','virtualbox','bluetooth')\r\n"
        "Get-NetConnectionProfile | Where-Object { $a = $_.InterfaceAlias.ToLower(); -not ($virt | Where-Object { $a -like \"*$_*\" }) } | ForEach-Object {\r\n"
        "  if ($_.NetworkCategory -ne 'Private') { Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private }\r\n"
        "}\r\n"
        "Remove-NetFirewallRule -DisplayName 'LeonidaTracker PS5 TCP 1004-1005' -ErrorAction SilentlyContinue\r\n"
        "Remove-NetFirewallRule -DisplayName 'LeonidaTracker PS5 UDP 1006' -ErrorAction SilentlyContinue\r\n"
        "New-NetFirewallRule -DisplayName 'LeonidaTracker PS5 TCP 1004-1005' -Direction Inbound -Action Allow -Program $program -Profile Private -Protocol TCP -LocalPort 1004-1005 | Out-Null\r\n"
        "New-NetFirewallRule -DisplayName 'LeonidaTracker PS5 UDP 1006' -Direction Inbound -Action Allow -Program $program -Profile Private -Protocol UDP -LocalPort 1006 | Out-Null\r\n",
        encoding='utf-8',
    )

    (stage_dir / 'Configurer-Pare-Feu-PS5.bat').write_text(
        '@echo off\r\n'
        'chcp 65001 >nul\r\n'
        'echo Configuration du reseau Prive et du pare-feu Windows pour LeonidaTracker (PS5)...\r\n'
        'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-pare-feu.ps1"\r\n'
        'if %errorlevel% equ 0 (\r\n'
        '  echo.\r\n'
        '  echo [OK] Termine ! Ton reseau est en Prive et le pare-feu autorise la PS5.\r\n'
        ') else (\r\n'
        '  echo.\r\n'
        '  echo [ERREUR] Fais bien CLIC DROIT ^> "Executer en tant qu\'administrateur" sur ce fichier.\r\n'
        ')\r\n'
        'echo.\r\n'
        'pause\r\n',
        encoding='utf-8',
    )


def build_portable_package():
    stage_dir = DIST_DIR / 'LeonidaTracker'
    if stage_dir.exists():
        shutil.rmtree(stage_dir)
    stage_dir.mkdir(parents=True)

    ico_path = BUILD_DIR / 'leonida.ico'
    cs_path = BUILD_DIR / 'LeonidaTrackerLauncher.cs'
    exe_path = stage_dir / 'LeonidaTracker.exe'
    zip_out = DIST_DIR / f'LeonidaTracker-v{APP_VERSION}-Windows.zip'

    make_icon_ico(ico_path)
    cs_path.write_text(LAUNCHER_CS.replace('__APP_VERSION__', APP_VERSION), encoding='utf-8')

    # Compile tiny, clean WinForms launcher (NO embedded binary payload!)
    cmd = [
        str(CSC_EXE),
        '/nologo',
        '/target:winexe',
        '/optimize+',
        '/platform:x64',
        f'/out:{exe_path}',
        f'/win32icon:{ico_path}',
        '/reference:System.Windows.Forms.dll',
        '/reference:System.Drawing.dll',
        str(cs_path),
    ]
    print('[BUILD] Compilation lanceur propre LeonidaTracker.exe (sans payload embarque)...')
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='cp850', errors='replace')
    if r.returncode != 0:
        print('STDOUT:', r.stdout)
        print('STDERR:', r.stderr)
        raise SystemExit(r.returncode)

    exe_kb = exe_path.stat().st_size / 1024.0
    print(f'[OK] Lanceur compile : {exe_path} ({exe_kb:.1f} Ko)')

    # Copy transparent tracker + clean Save Garage runtime files
    tracker_dst = stage_dir / 'app' / 'tracker'
    tracker_dst.mkdir(parents=True, exist_ok=True)
    tracker_files = [
        'server.py', 'guides.py', 'ps5_bridge.py', 'coach_engine.py',
        'index.html', 'i18n.js', 'map.js', 'ps5sync.js', 'tools.js', 'coach.js', 'settings.js', 'wizard.js',
    ]
    for fname in tracker_files:
        shutil.copy2(TRACKER_DIR / fname, tracker_dst / fname)

    sg_dst = stage_dir / 'app' / 'save-garage' / 'app'
    sg_dst.mkdir(parents=True, exist_ok=True)
    for fname in ('build.json', 'relay.token', 'LICENSE', 'NOTICE', 'CREDITS.md', 'requirements.txt'):
        src = SG_APP_DIR / fname
        if src.is_file():
            shutil.copy2(src, sg_dst / fname)

    for dname in ('python', 'engine', 'vendor'):
        droot = SG_APP_DIR / dname
        for p in droot.rglob('*'):
            if not p.is_file():
                continue
            rel = p.relative_to(SG_APP_DIR)
            parts_low = [x.lower() for x in rel.parts]
            if '__pycache__' in parts_low or 'data' in parts_low or p.suffix.lower() == '.pyc':
                continue
            dst = sg_dst / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst)

    map_dst = sg_dst / 'ui' / 'map'
    map_dst.mkdir(parents=True, exist_ok=True)
    for fname in ('gamemap.bin.gz', 'world.bin.gz', 'leonida.json', 'places.json', 'land.webp'):
        shutil.copy2(SG_APP_DIR / 'ui' / 'map' / fname, map_dst / fname)

    (stage_dir / 'app' / 'version.txt').write_text(BUILD_VERSION, encoding='utf-8')
    shutil.copy2(TRACKER_DIR / 'LICENSE', stage_dir / 'LICENSE')
    shutil.copy2(TRACKER_DIR / 'README.md', stage_dir / 'README.md')
    write_plain_helpers(stage_dir)

    # Create clean portable zip
    if zip_out.exists():
        zip_out.unlink()
    count = 0
    with zipfile.ZipFile(zip_out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for p in sorted(stage_dir.rglob('*')):
            if p.is_file():
                rel = p.relative_to(DIST_DIR)
                zf.write(p, rel.as_posix())
                count += 1

    mb = zip_out.stat().st_size / (1024 * 1024)
    print(f'[OK] Archive portable creee : {zip_out} ({count} fichiers, {mb:.2f} Mo, ZERO donnee privee)')


if __name__ == '__main__':
    build_portable_package()
