using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Threading;
using System.Threading.Tasks;

internal static class Updater {
    private const string Repo = "https://github.com/goutou-mm/Luludesk/releases/download/";
    public class Asset { public string name; public string digest; public long size; }
    public class Release { public string tag_name; public Asset[] assets; }

    [STAThread]
    static void Main() {
        using (var mutex = new Mutex(false, @"Local\Luludesk.ReleaseUpdater")) {
            if (!mutex.WaitOne(0)) return;
            Application.EnableVisualStyles();
            var form = new Form { Text = "Luludesk 更新", Width = 420, Height = 130,
                StartPosition = FormStartPosition.CenterScreen, MaximizeBox = false };
            var status = new Label { Text = "正在检查更新…", Dock = DockStyle.Fill, Padding = new Padding(12) };
            var bar = new ProgressBar { Dock = DockStyle.Bottom };
            form.Controls.Add(status);
            form.Controls.Add(bar);
            using (var client = new WebClient()) {
                form.FormClosing += (s,e) => client.CancelAsync();
                form.Shown += async (s,e) => {
                    string folder = null;
                    try {
                        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                        client.Headers["User-Agent"] = "Luludesk-Updater";
                        var json = await client.DownloadStringTaskAsync("https://api.github.com/repos/goutou-mm/Luludesk/releases/latest");
                        var release = new JavaScriptSerializer().Deserialize<Release>(json);
                        Version next;
                        if (release.tag_name == null || !release.tag_name.StartsWith("v") ||
                            !Version.TryParse(release.tag_name.Substring(1), out next)) throw new InvalidDataException("版本信息无效");
                        var app = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "LuludeskShell.exe");
                        var current = new Version(FileVersionInfo.GetVersionInfo(app).ProductVersion);
                        if (next <= current) { status.Text = "已是最新版本"; return; }
                        var name = "LuludeskSetup-" + next + ".exe";
                        var asset = Array.Find(release.assets, a => a.name == name);
                        if (asset == null || asset.size <= 0 || asset.digest == null ||
                            !System.Text.RegularExpressions.Regex.IsMatch(asset.digest, "^sha256:[a-fA-F0-9]{64}$"))
                            throw new InvalidDataException("缺少安装包或校验信息");
                        folder = Path.Combine(Path.GetTempPath(), "Luludesk-" + Guid.NewGuid().ToString("N"));
                        Directory.CreateDirectory(folder);
                        var file = Path.Combine(folder,name);
                        status.Text = "正在下载 Luludesk " + next;
                        client.DownloadProgressChanged += (sender,progress) => bar.Value = Math.Max(0,Math.Min(100,progress.ProgressPercentage));
                        await client.DownloadFileTaskAsync(new Uri(Repo + release.tag_name + "/" + name),file);
                        status.Text = "正在校验更新…";
                        using (var stream = new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read))
                        using (var sha = SHA256.Create()) {
                            var hash = await Task.Run(() => BitConverter.ToString(sha.ComputeHash(stream)).Replace("-",""));
                            if (stream.Length != asset.size || !String.Equals("sha256:"+hash,asset.digest,StringComparison.OrdinalIgnoreCase))
                                throw new InvalidDataException("安装包校验失败");
                            status.Text = "正在升级…";
                            // The installer replaces this helper too. Release our executable before setup starts copying.
                            Process.Start(new ProcessStartInfo(file,"/SILENT /NORESTART /LULUDESKUPDATE=1")
                                { UseShellExecute = true, Verb = "runas" });
                            folder = null;
                        }
                        form.Close();
                    } catch (Exception ex) { if (!form.IsDisposed) status.Text = "升级未完成：" + ex.Message; }
                    finally { if (folder != null) { try { Directory.Delete(folder,true); } catch (IOException) {} } }
                };
                Application.Run(form);
            }
        }
    }
}
