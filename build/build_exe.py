# -*- coding: utf-8 -*-
"""Build script for standalone single-file LeonidaTracker.exe (v1.4.2, clean metadata, graceful HTTP shutdown, zero private data)."""
import os
import struct
import subprocess
import zlib
import zipfile
from pathlib import Path

APP_VERSION = '4.1.1'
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


def build_payload(zip_path: Path):
    """Pack ONLY clean tracker code + official Save Garage runtime (ZERO user data)."""
    tracker_files = [
        'server.py', 'guides.py', 'ps5_bridge.py', 'coach_engine.py',
        'index.html', 'i18n.js', 'map.js', 'ps5sync.js', 'tools.js', 'protips.js', 'charts.js', 'hub.js', 'cheats.js', 'world.js', 'v3features.js', 'v4ultra.js', 'coach.js', 'settings.js', 'wizard.js',
    ]
    sg_top_files = [
        'build.json', 'relay.token', 'LICENSE', 'NOTICE', 'CREDITS.md', 'requirements.txt',
    ]
    sg_dirs = ['python', 'engine', 'vendor']
    sg_map_files = ['gamemap.bin.gz', 'minimap.bin.gz', 'world.bin.gz', 'ground.bin.gz', 'leonida.json', 'places.json', 'land.webp']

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
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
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

        static void GracefulShutdownServer()
        {
            try
            {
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
                        _serverProc.Kill();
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

        static void ExtractRuntime(string runtimeDir, Action<string, int> report)
        {
            report("Installation dans Documents\\LeonidaTracker...", 10);
            Directory.CreateDirectory(runtimeDir);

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
                            for (int attempt = 0; attempt < 12; attempt++)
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
                                    Thread.Sleep(300);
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

        static void CleanupOldUpdateFiles(string exePath, string homeDir)
        {
            string oldExe = exePath + ".old";
            string flagFile = Path.Combine(homeDir, "apply_update.flag");
            string pendingFile = Path.Combine(homeDir, "update_pending.exe");
            string partFile = Path.Combine(homeDir, "update_pending.exe.part");

            try { if (File.Exists(flagFile)) File.Delete(flagFile); } catch { }
            try { if (File.Exists(pendingFile)) File.Delete(pendingFile); } catch { }
            try { if (File.Exists(partFile)) File.Delete(partFile); } catch { }

            if (File.Exists(oldExe))
            {
                var t = new Thread(() =>
                {
                    for (int i = 0; i < 20; i++)
                    {
                        try
                        {
                            if (!File.Exists(oldExe)) break;
                            File.Delete(oldExe);
                            break;
                        }
                        catch { Thread.Sleep(250); }
                    }
                });
                t.IsBackground = true;
                t.Start();
            }
        }

        static void ApplyPendingSelfUpdate(string exePath, string pendingFile, string flagFile)
        {
            try { if (File.Exists(flagFile)) File.Delete(flagFile); } catch { }
            if (!File.Exists(pendingFile)) return;

            string oldExe = exePath + ".old";
            try
            {
                try { if (File.Exists(oldExe)) File.Delete(oldExe); } catch { }

                // Windows allows renaming a running executable on the same volume
                File.Move(exePath, oldExe);
                try
                {
                    // File.Copy works both on the same drive and across drives (e.g. USB / D:\)
                    File.Copy(pendingFile, exePath, true);
                }
                catch
                {
                    // Rollback if copy fails so the user never loses their .exe
                    try { if (!File.Exists(exePath) && File.Exists(oldExe)) File.Move(oldExe, exePath); } catch { }
                    throw;
                }

                try { File.Delete(pendingFile); } catch { }

                for (int i = 0; i < 20 && IsPortOpen(TRACKER_PORT); i++)
                {
                    Thread.Sleep(150);
                }

                var psi = new ProcessStartInfo(exePath, "--after-update");
                psi.UseShellExecute = true;
                psi.WorkingDirectory = Path.GetDirectoryName(exePath);
                Process.Start(psi);
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Impossible de remplacer LeonidaTracker.exe automatiquement :\n\n" + ex.Message +
                    "\n\nTon ancienne version a été conservée intacte.",
                    "LeonidaTracker — Mise à jour",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
            }
        }

        static void RunTrayFallback(string homeDir, string updateFlagFile)
        {
            try { Process.Start(new ProcessStartInfo(TRACKER_URL) { UseShellExecute = true }); } catch { }

            using (var tray = new NotifyIcon())
            using (var updTimer = new System.Windows.Forms.Timer())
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

                updTimer.Interval = 400;
                updTimer.Tick += (s, e) =>
                {
                    if (File.Exists(updateFlagFile))
                    {
                        updTimer.Stop();
                        Application.ExitThread();
                    }
                };
                updTimer.Start();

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
            try { _appIcon = Icon.ExtractAssociatedIcon(exePath); } catch { }

            string docsDir = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
            string homeDir = Path.Combine(docsDir, "LeonidaTracker");
            string runtimeDir = Path.Combine(homeDir, "runtime");
            string dataDir = Path.Combine(homeDir, "data");
            string profileDir = Path.Combine(homeDir, "window-profile");
            string updateFlagFile = Path.Combine(homeDir, "apply_update.flag");
            string updatePendingFile = Path.Combine(homeDir, "update_pending.exe");

            Directory.CreateDirectory(homeDir);
            Directory.CreateDirectory(dataDir);
            Directory.CreateDirectory(profileDir);

            CleanupOldUpdateFiles(exePath, homeDir);

            string browserExe = FindChromiumBrowser();
            bool startedServer = false;
            bool selfUpdateRequested = false;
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
                                if (IsPortOpen(TRACKER_PORT))
                                {
                                    splash.SetStatus("Fermeture propre de l'ancienne version...", 6);
                                    GracefulShutdownServer();
                                    for (int w = 0; w < 20 && IsPortOpen(TRACKER_PORT); w++)
                                    {
                                        Thread.Sleep(200);
                                    }
                                }
                                ExtractRuntime(runtimeDir, splash.SetStatus);
                            }

                            string sgRoot = Path.Combine(runtimeDir, "save-garage");
                            string pythonExe = Path.Combine(sgRoot, "app", "python", "python.exe");
                            string serverPy = Path.Combine(runtimeDir, "tracker", "server.py");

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
                                psi.EnvironmentVariables["LEONIDA_EXE_PATH"] = exePath;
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
                                    throw new Exception("Le serveur local LeonidaTracker n'a pas répondu sur le port " + TRACKER_PORT + ".");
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
                            while (!appProc.WaitForExit(350))
                            {
                                if (File.Exists(updateFlagFile))
                                {
                                    selfUpdateRequested = true;
                                    Thread.Sleep(550);
                                    try { appProc.CloseMainWindow(); } catch { }
                                    if (!appProc.WaitForExit(2500))
                                    {
                                        try { appProc.Kill(); } catch { }
                                    }
                                    break;
                                }
                            }
                            if (File.Exists(updateFlagFile))
                            {
                                selfUpdateRequested = true;
                            }
                            if (!selfUpdateRequested && sw.ElapsedMilliseconds < 2500 && _serverProc != null && !_serverProc.HasExited)
                            {
                                RunTrayFallback(homeDir, updateFlagFile);
                                if (File.Exists(updateFlagFile)) selfUpdateRequested = true;
                            }
                        }
                    }
                }
                else
                {
                    if (startedServer)
                    {
                        RunTrayFallback(homeDir, updateFlagFile);
                        if (File.Exists(updateFlagFile)) selfUpdateRequested = true;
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
                    GracefulShutdownServer();
                }
                if ((selfUpdateRequested || File.Exists(updateFlagFile)) && File.Exists(updatePendingFile))
                {
                    ApplyPendingSelfUpdate(exePath, updatePendingFile, updateFlagFile);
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
    build_exe = BUILD_DIR / 'LeonidaTracker.exe'
    dist_exe = DIST_DIR / 'LeonidaTracker.exe'

    make_icon_ico(ico_path)
    print(f'[OK] Icone creee : {ico_path}')

    build_payload(zip_path)

    cs_src = LAUNCHER_CS.replace('__BUILD_VERSION__', BUILD_VERSION).replace('__APP_VERSION__', APP_VERSION)
    cs_path.write_text(cs_src, encoding='utf-8')

    cmd = [
        str(CSC_EXE),
        '/nologo',
        '/target:winexe',
        '/optimize+',
        '/platform:x64',
        f'/out:{build_exe}',
        f'/win32icon:{ico_path}',
        '/reference:System.IO.Compression.dll',
        '/reference:System.IO.Compression.FileSystem.dll',
        '/reference:System.Windows.Forms.dll',
        '/reference:System.Drawing.dll',
        f'/resource:{zip_path},LeonidaTracker.payload.zip',
        str(cs_path),
    ]
    print('[BUILD] Compilation LeonidaTracker.exe (1 seul fichier propre, sans taskkill)...')
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='cp850', errors='replace')
    if r.returncode != 0:
        print('STDOUT:', r.stdout)
        print('STDERR:', r.stderr)
        raise SystemExit(r.returncode)

    mb = build_exe.stat().st_size / (1024 * 1024)
    print(f'[OK] LeonidaTracker.exe compile avec succes : {build_exe} ({mb:.2f} Mo)')
    try:
        import shutil
        shutil.copy2(build_exe, dist_exe)
        print(f'[OK] Copie dans dist : {dist_exe}')
    except PermissionError:
        print(f'[INFO] dist/LeonidaTracker.exe est en cours d execution — build disponible dans {build_exe}')


if __name__ == '__main__':
    main()
