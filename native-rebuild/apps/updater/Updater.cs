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
    private static async Task<string> DownloadUtf8(WebClient client, string url, int attempts = 3) {
        Exception failure = null;
        for (var attempt = 0; attempt < attempts; attempt++) {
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

    internal static async Task<Release> FindRelease(WebClient client) {
        var sources = new[] {
            "https://goutou-mm.github.io/Luludesk/latest.json",
            "https://raw.githubusercontent.com/goutou-mm/Luludesk/gh-pages/latest.json",
            LatestRelease
        };
        foreach (var url in sources) {
            try {
                var task = DownloadUtf8(client, url + "?t=" + DateTime.UtcNow.Ticks, 1);
                if (await Task.WhenAny(task, Task.Delay(6000)) != task) client.CancelAsync();
                var item = new JavaScriptSerializer().Deserialize<Release>(await task);
                Version parsed;
                if (item == null || item.tag_name == null ||
                    !System.Text.RegularExpressions.Regex.IsMatch(item.tag_name, @"^v\d+\.\d+\.\d+$") ||
                    !Version.TryParse(item.tag_name.Substring(1), out parsed)) continue;
                var name = "LuludeskSetup-" + item.tag_name.Substring(1) + ".exe";
                if (item.assets != null && Array.Exists(item.assets, a => a != null &&
                    a.name == name && a.size > 0 && a.digest != null &&
                    System.Text.RegularExpressions.Regex.IsMatch(a.digest, @"^sha256:[a-fA-F0-9]{64}$"))) return item;
            } catch (WebException) {} catch (ArgumentException) {} catch (InvalidOperationException) {}
              catch (InvalidDataException) {} catch (TaskCanceledException) {}
        }
        throw new InvalidDataException("所有更新线路均不可用，请稍后重试。");
    }

    // Serializer exceptions embed the whole payload; keep the dialog readable.
    private static string Shorten(string message) {
        if (string.IsNullOrEmpty(message)) return "未知错误";
        var text = message.Replace("\r", " ").Replace("\n", " ");
        return text.Length <= 160 ? text : text.Substring(0, 160) + "…";
    }

    public class Envelope { public string payload; public string signature; }
    public class Plan { public string version; public string previous; public string full; public string patch;
        public System.Collections.Generic.Dictionary<string,string> required; }
    internal static Plan VerifyPlan(string json, string version) {
        var serializer = new JavaScriptSerializer();
        var envelope = serializer.Deserialize<Envelope>(json);
        var bytes = Convert.FromBase64String(envelope.payload);
        using (var reader = new StreamReader(typeof(Updater).Assembly.GetManifestResourceStream("ReleaseKey")))
        using (var rsa = new RSACryptoServiceProvider(new CspParameters(24))) {
            rsa.PersistKeyInCsp = false;
            rsa.FromXmlString(reader.ReadToEnd());
            if (!rsa.VerifyData(bytes, "SHA256", Convert.FromBase64String(envelope.signature)))
                throw new InvalidDataException("更新清单签名无效");
        }
        var plan = serializer.Deserialize<Plan>(Encoding.UTF8.GetString(bytes));
        if (plan == null || plan.version != version) throw new InvalidDataException("更新版本不匹配");
        return plan;
    }
    internal static bool MatchesBase(Plan plan, string current, string root) {
        if (plan.previous != current || plan.required == null || plan.required.Count == 0) return false;
        try {
            using (var sha = SHA256.Create()) foreach (var item in plan.required) {
                if (Path.IsPathRooted(item.Key) || item.Key.Contains("..") || item.Key.Contains(":")) return false;
                using (var stream = File.OpenRead(Path.Combine(root,item.Key))) {
                    var hash = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","");
                    if (!String.Equals(hash,item.Value,StringComparison.OrdinalIgnoreCase)) return false;
                }
            }
            return true;
        } catch (IOException) { return false; } catch (UnauthorizedAccessException) { return false; }
    }
    // The updater must exit before Setup replaces it. Only reclaim our own
    // single-file downloads on a subsequent run, never recursively delete a tree.
    internal static void CleanDownloads(string temp) {
        try {
            foreach (var path in Directory.EnumerateDirectories(temp,"Luludesk-*")) {
                try {
                    var directory = new DirectoryInfo(path);
                    Guid id;
                    if (!Guid.TryParseExact(directory.Name.Substring(9),"N",out id) ||
                        (directory.Attributes & FileAttributes.ReparsePoint) != 0 ||
                        directory.LastWriteTimeUtc > DateTime.UtcNow.AddDays(-1)) continue;
                    var files = directory.GetFileSystemInfos();
                    if (files.Length != 1 || !(files[0] is FileInfo) ||
                        (files[0].Attributes & FileAttributes.ReparsePoint) != 0) continue;
                    if (!System.Text.RegularExpressions.Regex.IsMatch(files[0].Name,
                        @"^Luludesk(?:Setup-|Patch-\d+\.\d+\.\d+-to-)\d+\.\d+\.\d+\.exe$")) continue;
                    files[0].Delete();
                    directory.Delete(false);
                } catch (IOException) {} catch (UnauthorizedAccessException) {}
            }
        } catch (IOException) {} catch (UnauthorizedAccessException) {}
    }

    [STAThread]
    static void Main() {
        using (var mutex = new Mutex(false, @"Local\Luludesk.ReleaseUpdater")) {
            if (!mutex.WaitOne(0)) return;
            Application.EnableVisualStyles();
            var form = new Form { Text = "Luludesk 更新", Width = 480, Height = 155,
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
                        var temp = Path.GetTempPath();
                        await Task.Run(() => CleanDownloads(temp));
                        if (form.IsDisposed) return;
                        var release = await FindRelease(client);
                        var next = Version.Parse(release.tag_name.Substring(1));
                        var app = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "LuludeskShell.exe");
                        Version current;
                        var productVersion = FileVersionInfo.GetVersionInfo(app).ProductVersion;
                        if (!Version.TryParse(productVersion, out current)) throw new InvalidDataException("无法读取当前版本");
                        if (next <= current) { status.Text = "已是最新版本"; return; }
                        var version = release.tag_name.Substring(1);
                        if (!System.Text.RegularExpressions.Regex.IsMatch(version, @"^\d+\.\d+\.\d+$"))
                            throw new InvalidDataException("版本格式无效");
                        status.Text = "正在验证更新清单和本地文件…";
                        var plan = VerifyPlan(await DownloadUtf8(client, Repo + release.tag_name + "/update.json"),version);
                        var fullName = "LuludeskSetup-" + version + ".exe";
                        var previous = current.ToString(3);
                        var patchName = "LuludeskPatch-" + previous + "-to-" + version + ".exe";
                        var assets = release.assets ?? new Asset[0];
                        var delta = Array.Find(assets,a=>a!=null && a.name==patchName && a.digest!=null && a.digest==plan.patch);
                        bool incremental = delta!=null && delta.size>0 && await Task.Run(()=>
                            MatchesBase(plan,previous,AppDomain.CurrentDomain.BaseDirectory));
                        var name = incremental ? patchName : fullName;
                        var asset = incremental ? delta : Array.Find(assets,a=>a!=null && a.name==name);
                        if (asset == null || asset.size <= 0 || asset.digest == null ||
                            asset.digest != (incremental ? plan.patch : plan.full) ||
                            !System.Text.RegularExpressions.Regex.IsMatch(asset.digest, "^sha256:[a-fA-F0-9]{64}$"))
                            throw new InvalidDataException("安装文件和签名清单不匹配");
                        if (form.IsDisposed) return;
                        folder = Path.Combine(Path.GetTempPath(), "Luludesk-" + Guid.NewGuid().ToString("N"));
                        Directory.CreateDirectory(folder);
                        var file = Path.Combine(folder,name);
                        var label = (incremental ? "增量更新 " : "完整更新 ") + version;
                        status.Text = label;
                        client.DownloadProgressChanged += (sender,p) => {
                            if(!form.IsDisposed)status.Text = label+"   "+(p.BytesReceived/1048576.0).ToString("F1")+" / "+
                                (asset.size/1048576.0).ToString("F1")+" MB";
                        };
                        client.DownloadProgressChanged += (sender,progress) => {
                            if (!form.IsDisposed) bar.Value = Math.Max(0,Math.Min(100,progress.ProgressPercentage));
                        };
                        await client.DownloadFileTaskAsync(new Uri(Repo + release.tag_name + "/" + name),file);
                        status.Text = "正在校验更新…";
                        using (var stream = new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read))
                        using (var sha = SHA256.Create()) {
                            var hash = await Task.Run(() => BitConverter.ToString(sha.ComputeHash(stream)).Replace("-",""));
                            if (stream.Length != asset.size || !String.Equals("sha256:"+hash,asset.digest,StringComparison.OrdinalIgnoreCase))
                                throw new InvalidDataException("安装包校验失败");
                            if(form.IsDisposed)return;
                            if(MessageBox.Show(form,label+" 已验证。现在重启并更新？","Luludesk",MessageBoxButtons.OKCancel)!=DialogResult.OK){
                                form.Close();return;
                            }
                            status.Text = "正在升级…";
                            // Inno Setup requests admin rights itself. Launch from the current
                            // desktop so its runasoriginaluser entry can restore the shell
                            // at the same integrity level as Explorer after installation.
                            Process.Start(new ProcessStartInfo(file,"/VERYSILENT /NORESTART /LULUDESKUPDATE=1 /DIR=\"" + Path.GetDirectoryName(app) + "\"")
                                { UseShellExecute = true });
                            folder = null;
                        }
                        form.Close();
                    } catch (Exception ex) { if (!form.IsDisposed) status.Text = "升级未完成：" + Shorten(ex.Message); }
                    finally { if (folder != null) { try { Directory.Delete(folder,true); } catch (IOException) {} catch (UnauthorizedAccessException) {} } }
                };
                Application.Run(form);
            }
        }
    }
}
