using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Threading;
using System.Threading.Tasks;

internal static class Updater {
    private const string Repo = "https://github.com/goutou-mm/Luludesk/releases/download/";
    private const string LatestRelease = "https://api.github.com/repos/goutou-mm/Luludesk/releases/latest";
    public class Asset { public string name; public string digest; public long size; }
    public class Release { public string tag_name; public Asset[] assets; }

    // WebClient.DownloadString decodes with Encoding.Default (GBK on zh-CN) whenever it
    // cannot honour the response charset. The UTF-8 Chinese in the release name then pairs
    // its trailing byte with the closing quote, the quote disappears and the JSON breaks
    // with "invalid object passed in, ':' or '}' expected". Always decode the bytes as
    // UTF-8 instead of trusting the response headers.
    private static async Task<string> DownloadUtf8(WebClient client, string url) {
        Exception failure = null;
        for (var attempt = 0; attempt < 3; attempt++) {
            try {
                var bytes = await client.DownloadDataTaskAsync(url);
                var text = new UTF8Encoding(false).GetString(bytes);
                if (text.Length > 0 && text[0] == '\uFEFF') text = text.Substring(1);
                if (text.Trim().Length == 0) throw new InvalidDataException("更新服务器返回空响应");
                return text;
            } catch (WebException ex) {
                failure = ex;
            }
        }
        throw failure;
    }

    // Serializer exceptions embed the whole payload; keep the dialog readable.
    private static string Shorten(string message) {
        if (string.IsNullOrEmpty(message)) return "未知错误";
        var text = message.Replace("\r", " ").Replace("\n", " ");
        return text.Length <= 160 ? text : text.Substring(0, 160) + "…";
    }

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
                        client.Headers["Accept"] = "application/vnd.github+json";
                        var json = await DownloadUtf8(client, LatestRelease);
                        var serializer = new JavaScriptSerializer();
                        serializer.MaxJsonLength = int.MaxValue;
                        Release release;
                        try {
                            release = serializer.Deserialize<Release>(json);
                        } catch (ArgumentException) {
                            throw new InvalidDataException("更新信息解析失败，请稍后重试");
                        }
                        Version next;
                        if (release == null || release.tag_name == null || !release.tag_name.StartsWith("v") ||
                            !Version.TryParse(release.tag_name.Substring(1), out next)) throw new InvalidDataException("版本信息无效");
                        var app = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "LuludeskShell.exe");
                        Version current;
                        var productVersion = FileVersionInfo.GetVersionInfo(app).ProductVersion;
                        if (!Version.TryParse(productVersion, out current)) throw new InvalidDataException("无法读取当前版本");
                        if (next <= current) { status.Text = "已是最新版本"; return; }
                        // Build the asset name from the tag itself so it matches the upload byte for byte.
                        var name = "LuludeskSetup-" + release.tag_name.Substring(1) + ".exe";
                        var asset = release.assets == null ? null : Array.Find(release.assets, a => a != null && a.name == name);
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
                            // Inno Setup requests admin rights itself. Launch from the current
                            // desktop so its runasoriginaluser entry can restore the shell
                            // at the same integrity level as Explorer after installation.
                            Process.Start(new ProcessStartInfo(file,"/SILENT /NORESTART /LULUDESKUPDATE=1")
                                { UseShellExecute = true });
                            folder = null;
                        }
                        form.Close();
                    } catch (Exception ex) { if (!form.IsDisposed) status.Text = "升级未完成：" + Shorten(ex.Message); }
                    finally { if (folder != null) { try { Directory.Delete(folder,true); } catch (IOException) {} } }
                };
                Application.Run(form);
            }
        }
    }
}
