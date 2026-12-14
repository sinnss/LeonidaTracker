# -*- coding: utf-8 -*-
"""Build script for standalone LeonidaTracker.exe (desktop app window, 100% clean, zero personal data)."""
import os
import struct
import subprocess
import zlib
import zipfile
from pathlib import Path

BUILD_VERSION = '1.4.0-sg1.62.0'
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
        row = bytearray([0])  # PNG filter type 0
        for x in range(w):
            # Rounded square mask (radius 14)
            cx = max(14 - x, 0, x - (w - 15))
            cy = max(14 - y, 0, y - (h - 15))
            if cx * cx + cy * cy > 14 * 14:
                row.extend((0, 0, 0, 0))
                continue
            # Gradient pink (#ff5f87) -> coral (#ff9a5a)
            t = (x + y) / float(w + h - 2)
            r = int(255 * (1 - 0.12 * t))
            g = int(95 + 75 * t)
            b = int(135 - 45 * t)
            a = 255
            # Draw bold dark "VI" letters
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
    # Wrap PNG inside ICO container (Vista+ standard)
    ico = struct.pack('<HHH', 0, 1, 1) + struct.pack('<BBBBHHII', w, h, 0, 0, 1, 32, len(png), 22) + png
    out_path.write_bytes(ico)


def build_payload(zip_path: Path):
    """Pack ONLY clean tracker code + official Save Garage runtime (ZERO user data)."""
    tracker_files = [
        'server.py', 'guides.py', 'ps5_bridge.py', 'coach_engine.py',
        'index.html', 'i18n.js', 'map.js', 'ps5sync.js', 'tools.js', 'coach.js', 'settings.js', 'wizard.js',
    ]
    sg_top_files = [
        'build.json', 'relay.token', 'LICENSE', 'NOTICE', 'CREDITS.md', 'requirements.txt',
    ]
    sg_dirs = ['python', 'engine', 'vendor']
    sg_map_files = ['gamemap.bin.gz', 'world.bin.gz', 'leonida.json', 'places.json', 'land.webp']

    count = 0
    with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.writestr('version.txt', BUILD_VERSION)

        for fname in tracker_files:
            src = TRACKER_DIR / fname
            if not src.is_file():
                raise FileNotFoundError(src)
            zf.write(src, f'tracker/{fname}')
            count += 1

        for fname in sg_top_files:
            src = SG_APP_DIR / fname
            if src.is_file():
                zf.write(src, f'save-garage/app/{fname}')
                count += 1

        for dname in sg_dirs:
            droot = SG_APP_DIR / dname
            for p in droot.rglob('*'):
                if not p.is_file():
                    continue
                rel = p.relative_to(SG_APP_DIR)
                parts_low = [x.lower() for x in rel.parts]
                if '__pycache__' in parts_low or 'data' in parts_low or p.suffix.lower() == '.pyc':
                    continue
                zf.write(p, f'save-garage/app/{rel.as_posix()}')
                count += 1

        for fname in sg_map_files:
            src = SG_APP_DIR / 'ui' / 'map' / fname
            if not src.is_file():
                raise FileNotFoundError(src)
            zf.write(src, f'save-garage/app/ui/map/{fname}')
            count += 1

    mb = zip_path.stat().st_size / (1024 * 1024)
    print(f'[OK] payload.zip cree : {count} fichiers, {mb:.2f} Mo (ZERO donnee privee)')


LAUNCHER_CS = r'''
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace LeonidaTracker
{
    class SplashForm : Form
    {
        private Label _statusLabel;
        private int _progress = 10;
        private Panel _barPanel;

        public SplashForm(Icon appIcon)
        {
            this.FormBorderStyle = FormBorderStyle.None;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.Size = new Size(460, 195);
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
            badge.Bounds = new Rectangle(28, 30, 46, 46);
            this.Controls.Add(badge);

            var title = new Label();
            title.Text = "LeonidaTracker";
            title.Font = new Font("Segoe UI", 18f, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(238, 242, 255);
            title.AutoSize = true;
            title.Location = new Point(88, 28);
            this.Controls.Add(title);

            var sub = new Label();
            sub.Text = "Suivi 100 % & Platine GTA VI  •  100 % lecture seule";
            sub.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            sub.ForeColor = Color.FromArgb(148, 163, 184);
            sub.AutoSize = true;
            sub.Location = new Point(90, 60);
            this.Controls.Add(sub);

            _statusLabel = new Label();
            _statusLabel.Text = "Initialisation de l'application...";
            _statusLabel.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);
            _statusLabel.ForeColor = Color.FromArgb(203, 213, 225);
            _statusLabel.Bounds = new Rectangle(28, 108, 404, 22);
            this.Controls.Add(_statusLabel);

            _barPanel = new Panel();
            _barPanel.Bounds = new Rectangle(28, 138, 404, 10);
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

            var foot = new Label();
            foot.Text = "Dossier : Documents\\LeonidaTracker";
            foot.Font = new Font("Segoe UI", 8.2f, FontStyle.Regular);
            foot.ForeColor = Color.FromArgb(100, 116, 139);
            foot.Bounds = new Rectangle(28, 160, 404, 18);
            this.Controls.Add(foot);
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
        const string BUILD_VERSION = "__BUILD_VERSION__";
        const int TRACKER_PORT = 7284;
        const string TRACKER_URL = "http://127.0.0.1:7284";

        static Process _serverProc = null;
        static Icon _appIcon = null;

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        static void CleanupServer()
        {
            try
            {
                if (_serverProc != null && !_serverProc.HasExited)
                {
                    var kill = new ProcessStartInfo("taskkill.exe", "/PID " + _serverProc.Id + " /T /F");
                    kill.CreateNoWindow = true;
                    kill.UseShellExecute = false;
                    kill.WindowStyle = ProcessWindowStyle.Hidden;
                    var p = Process.Start(kill);
                    if (p != null) p.WaitForExit(4000);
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
                // Chrome first (GPU-accelerated app window)
                Path.Combine(pf, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(pf86, "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(local, "Google", "Chrome", "Application", "chrome.exe"),
                // Microsoft Edge (built into every Windows 10/11 PC)
                Path.Combine(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
                // Brave & Vivaldi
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

        static void WriteFirewallHelpers(string homeDir, string pythonExe)
        {
            string ps1Path = Path.Combine(homeDir, "setup-pare-feu.ps1");
            string batPath = Path.Combine(homeDir, "Configurer-Pare-Feu-PS5.bat");

            string ps1 =
                "$ErrorActionPreference = 'Stop'\r\n" +
                "$program = '" + pythonExe.Replace("'", "''") + "'\r\n" +
                "$virt = @('zerotier','hamachi','vethernet','nord','openvpn','wireguard','tailscale','vmware','virtualbox','bluetooth')\r\n" +
                "Get-NetConnectionProfile | Where-Object { $a = $_.InterfaceAlias.ToLower(); -not ($virt | Where-Object { $a -like \"*$_*\" }) } | ForEach-Object {\r\n" +
                "  if ($_.NetworkCategory -ne 'Private') { Set-NetConnectionProfile -InterfaceIndex $_.InterfaceIndex -NetworkCategory Private }\r\n" +
                "}\r\n" +
                "Remove-NetFirewallRule -DisplayName 'LeonidaTracker PS5 TCP 1004-1005' -ErrorAction SilentlyContinue\r\n" +
                "Remove-NetFirewallRule -DisplayName 'LeonidaTracker PS5 UDP 1006' -ErrorAction SilentlyContinue\r\n" +
                "New-NetFirewallRule -DisplayName 'LeonidaTracker PS5 TCP 1004-1005' -Direction Inbound -Action Allow -Program $program -Profile Private -Protocol TCP -LocalPort 1004-1005 | Out-Null\r\n" +
                "New-NetFirewallRule -DisplayName 'LeonidaTracker PS5 UDP 1006' -Direction Inbound -Action Allow -Program $program -Profile Private -Protocol UDP -LocalPort 1006 | Out-Null\r\n";

            string bat =
                "@echo off\r\n" +
                "chcp 65001 >nul\r\n" +
                "echo Configuration du reseau Prive et du pare-feu Windows pour LeonidaTracker (PS5)...\r\n" +
                "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%~dp0setup-pare-feu.ps1\"\r\n" +
                "if %errorlevel% equ 0 (\r\n" +
                "  echo.\r\n" +
                "  echo [OK] Termine ! Ton reseau est en Prive et le pare-feu autorise la PS5.\r\n" +
                "  echo Tu peux fermer cette fenetre et retourner dans LeonidaTracker.\r\n" +
                ") else (\r\n" +
                "  echo.\r\n" +
                "  echo [ERREUR] Fais bien CLIC DROIT ^> \"Executer en tant qu'administrateur\" sur ce fichier.\r\n" +
                ")\r\n" +
                "echo.\r\n" +
                "pause\r\n";

            File.WriteAllText(ps1Path, ps1, new UTF8Encoding(false));
            File.WriteAllText(batPath, bat, new UTF8Encoding(false));
        }

        static void ExtractRuntime(string runtimeDir, Action<string, int> report)
        {
            report("Installation dans Documents\\LeonidaTracker...", 10);
            Directory.CreateDirectory(runtimeDir);

            // Clean up any leftover temp folder from older versions without failing
            string oldTmp = runtimeDir + "_tmp";
            try { if (Directory.Exists(oldTmp)) Directory.Delete(oldTmp, true); } catch { }

            string versionFile = Path.Combine(runtimeDir, "version.txt");
            try { if (File.Exists(versionFile)) File.Delete(versionFile); } catch { }

            var asm = Assembly.GetExecutingAssembly();
            using (var stream = asm.GetManifestResourceStream("LeonidaTracker.payload.zip"))
            {
                if (stream == null) throw new Exception("Ressource interne payload.zip introuvable.");
                using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    int total = Math.Max(1, archive.Entries.Count);
                    int done = 0;
                    foreach (var entry in archive.Entries)
                    {
                        if (entry.FullName.Equals("version.txt", StringComparison.OrdinalIgnoreCase))
                        {
                            done++;
                            continue;
                        }
                        string destPath = Path.GetFullPath(Path.Combine(runtimeDir, entry.FullName.Replace('/', Path.DirectorySeparatorChar)));
                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(destPath);
                        }
                        else
                        {
                            Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                            bool isTrackerFile = entry.FullName.StartsWith("tracker/", StringComparison.OrdinalIgnoreCase);
                            if (!isTrackerFile && File.Exists(destPath))
                            {
                                try
                                {
                                    if (new FileInfo(destPath).Length == entry.Length)
                                    {
                                        done++;
                                        continue;
                                    }
                                }
                                catch { }
                            }
                            Exception lastErr = null;
                            for (int attempt = 0; attempt < 5; attempt++)
                            {
                                try
                                {
                                    entry.ExtractToFile(destPath, true);
                                    lastErr = null;
                                    break;
                                }
                                catch (Exception ex)
                                {
                                    lastErr = ex;
                                    Thread.Sleep(250);
                                }
                            }
                            if (lastErr != null) throw lastErr;
                        }
                        done++;
                        if (done % 25 == 0 || done == total)
                        {
                            int pct = 10 + (done * 65 / total);
                            report("Installation des fichiers (" + (done * 100 / total) + " %)...", pct);
                        }
                    }
                }
            }

            report("Finalisation de l'installation...", 78);
            File.WriteAllText(versionFile, BUILD_VERSION, new UTF8Encoding(false));
        }

        static void RunTrayFallback(string homeDir)
        {
            try
            {
                Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true });
            }
            catch { }

            using (var tray = new NotifyIcon())
            {
                tray.Icon = _appIcon ?? SystemIcons.Application;
                tray.Text = "LeonidaTracker — Actif";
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
                menu.MenuItems.Add("Quitter LeonidaTracker", (s, e) => Application.ExitThread());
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

            try { _appIcon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location); } catch { }

            string docsDir = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            string homeDir = Path.Combine(docsDir, "LeonidaTracker");
            string runtimeDir = Path.Combine(homeDir, "runtime");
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
                            string versionFile = Path.Combine(runtimeDir, "version.txt");
                            bool needExtract = !File.Exists(versionFile) || File.ReadAllText(versionFile).Trim() != BUILD_VERSION;
                            if (needExtract)
                            {
                                ExtractRuntime(runtimeDir, splash.SetStatus);
                            }

                            string sgRoot = Path.Combine(runtimeDir, "save-garage");
                            string pythonExe = Path.Combine(sgRoot, "app", "python", "python.exe");
                            string serverPy = Path.Combine(runtimeDir, "tracker", "server.py");

                            WriteFirewallHelpers(homeDir, pythonExe);

                            if (!IsPortOpen(TRACKER_PORT))
                            {
                                splash.SetStatus("Démarrage du serveur local...", 84);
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
                                    throw new Exception("Le serveur local LeonidaTracker n'a pas repondu sur le port " + TRACKER_PORT + ".");
                                }
                            }

                            splash.SetStatus("Ouverture de la fenêtre LeonidaTracker...", 100);
                            Thread.Sleep(180);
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
                CleanupServer();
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
                            // If Chrome/Edge handed off instantly to an already-open profile process,
                            // keep the server alive via a discreet tray icon until user quits.
                            if (sw.ElapsedMilliseconds < 2500 && _serverProc != null && !_serverProc.HasExited)
                            {
                                RunTrayFallback(homeDir);
                            }
                        }
                    }
                }
                else
                {
                    // Fallback when no Chromium browser is installed
                    if (startedServer)
                    {
                        RunTrayFallback(homeDir);
                    }
                    else
                    {
                        Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true });
                    }
                }
                return 0;
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Erreur lors de l'ouverture de la fenêtre LeonidaTracker :\n\n" + ex.Message,
                    "LeonidaTracker — Erreur",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }
            finally
            {
                if (startedServer)
                {
                    CleanupServer();
                }
            }
        }
    }
}
'''


def main():
    ico_path = BUILD_DIR / 'leonida.ico'
    zip_path = BUILD_DIR / 'payload.zip'
    cs_path = BUILD_DIR / 'LeonidaTrackerLauncher.cs'
    exe_path = DIST_DIR / 'LeonidaTracker.exe'

    make_icon_ico(ico_path)
    print(f'[OK] Icone creee : {ico_path}')

    build_payload(zip_path)

    cs_path.write_text(LAUNCHER_CS.replace('__BUILD_VERSION__', BUILD_VERSION), encoding='utf-8')

    cmd = [
        str(CSC_EXE),
        '/nologo',
        '/target:winexe',
        '/optimize+',
        '/platform:x64',
        f'/out:{exe_path}',
        f'/win32icon:{ico_path}',
        '/reference:System.IO.Compression.dll',
        '/reference:System.IO.Compression.FileSystem.dll',
        '/reference:System.Windows.Forms.dll',
        '/reference:System.Drawing.dll',
        f'/resource:{zip_path},LeonidaTracker.payload.zip',
        str(cs_path),
    ]
    print('[BUILD] Compilation LeonidaTracker.exe (mode fenetre application)...')
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='cp850', errors='replace')
    if r.returncode != 0:
        print('STDOUT:', r.stdout)
        print('STDERR:', r.stderr)
        raise SystemExit(r.returncode)

    mb = exe_path.stat().st_size / (1024 * 1024)
    print(f'[OK] LeonidaTracker.exe compile avec succes : {exe_path} ({mb:.2f} Mo)')


if __name__ == '__main__':
    main()
