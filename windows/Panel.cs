using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace HabitHell;

/// <summary>The page in a narrow panel beside the bubble, or in a big window. Closing it only hides it, so the sync runs on.</summary>
class Panel : Form
{
    // Names under .test never exist on the internet, so nothing can answer in place of the packed files
    const string Home = "https://habithell.test/";
    static readonly Color Room = Color.FromArgb(8, 5, 6);
    readonly Shell shell;
    // The browser itself, without the ready-made control: that one does not tell the page when the panel closes
    CoreWebView2Controller? web;
    bool big;
    long closed = -10000;

    public Panel(Shell shell)
    {
        this.shell = shell;
        Text = "HabitHell";
        Icon = Shell.AppIcon();
        BackColor = Room;
        StartPosition = FormStartPosition.Manual;
        FormBorderStyle = FormBorderStyle.None;
        TopMost = true;
    }

    public bool JustClosed => Environment.TickCount64 - closed < 300;

    // ---------- the page ----------

    public async void Start()
    {
        try
        {
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Folder, "WebView"), options);
            web = await environment.CreateCoreWebView2ControllerAsync(Handle); // the page starts behind the closed panel
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show("HabitHell needs Microsoft's WebView2 runtime. The page to install it opens now.", "HabitHell");
            Process.Start(new ProcessStartInfo("https://go.microsoft.com/fwlink/p/?LinkId=2124703") { UseShellExecute = true });
            shell.Quit();
            return;
        }
        web.DefaultBackgroundColor = Room;
        web.Bounds = ClientRectangle;
        web.IsVisible = Visible;
        var core = web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) => Serve(core, e);
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(Home)) e.Cancel = true; };
        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.WebMessageReceived += (_, e) => Handle_(e.WebMessageAsJson);
        await core.AddScriptToExecuteOnDocumentCreatedAsync(Bridge());
        core.Navigate(Home + "index.html");
    }

    static void Serve(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (!e.Request.Uri.StartsWith(Home)) return;
        string name = new Uri(e.Request.Uri).AbsolutePath.TrimStart('/');
        var file = typeof(Panel).Assembly.GetManifestResourceStream("web/" + name);
        string type = Path.GetExtension(name) switch { ".html" => "text/html; charset=utf-8", ".css" => "text/css; charset=utf-8", ".js" => "text/javascript; charset=utf-8", _ => "image/png" };
        e.Response = file == null
            ? core.Environment.CreateWebResourceResponse(null, 404, "Not found", "")
            : core.Environment.CreateWebResourceResponse(file, 200, "OK", $"Content-Type: {type}\nCache-Control: no-store");
    }

    string Values() => JsonSerializer.Serialize(new { bubble = shell.Settings.Bubble, startup = Startup.On, big, link = shell.Settings.GetLink(), relay = Settings.Relay() });

    /// <summary>The same object the Android app gives the page. It answers at once from a copy of the settings.</summary>
    string Bridge() => $$"""
        window.HabitHellApp = (() => {
          const v = {{Values()}}, send = (name, value) => chrome.webview.postMessage({ name, value });
          const set = (name) => (value) => { v[name] = value; send(name, value); if (window.HabitHell) HabitHell.drawPhone(); };
          return {
            kind: () => 'pc', buzz() {}, day: (s) => send('day', s), hide: () => send('hide', ''), relay: () => v.relay,
            bubble: () => v.bubble, setBubble: set('bubble'), startup: () => v.startup, setStartup: set('startup'),
            big: () => v.big, setBig: set('big'), link: () => v.link, setLink: set('link'),
            tell(next) { Object.assign(v, next); if (window.HabitHell) HabitHell.drawPhone(); },
          };
        })();
        """;

    /// <summary>Hands the page the settings again after a change outside it.</summary>
    public void Tell() { if (web != null) _ = web.CoreWebView2.ExecuteScriptAsync($"window.HabitHellApp && HabitHellApp.tell({Values()})"); }

    void Handle_(string json)
    {
        var m = JsonDocument.Parse(json).RootElement;
        var value = m.GetProperty("value");
        switch (m.GetProperty("name").GetString())
        {
            case "day": shell.SetBrief(Brief.Read(value.GetString()!)); break;
            case "bubble": shell.SetBubble(value.GetBoolean()); break;
            case "startup": Startup.On = value.GetBoolean(); break;
            case "link": shell.Settings.SetLink(value.GetString()!); break;
            case "big": SetBig(value.GetBoolean()); break;
            case "hide": Hide(); break;
        }
    }

    // ---------- the window ----------

    public void Open(Rectangle? bubble)
    {
        if (!big) Place(bubble);
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
        web?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }

    // Hidden, the page rests: no sound, no drawing, and a lost day waits until you are there to see it
    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        if (web != null) web.IsVisible = Visible;
    }

    protected override void OnSizeChanged(EventArgs e)
    {
        base.OnSizeChanged(e);
        if (web != null && WindowState != FormWindowState.Minimized) web.Bounds = ClientRectangle;
    }

    protected override void OnMove(EventArgs e) { base.OnMove(e); web?.NotifyParentWindowPositionChanged(); }

    protected override void OnActivated(EventArgs e) { base.OnActivated(e); web?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { web?.Close(); web = null; }
        base.Dispose(disposing);
    }

    /// <summary>The size of a tall phone, beside the bubble or in the corner by the clock.</summary>
    void Place(Rectangle? bubble)
    {
        var area = (bubble is { } b ? Screen.FromRectangle(b) : Screen.PrimaryScreen!).WorkingArea;
        Location = area.Location; // on the right screen first, because each one has its own scale
        int S(int v) => v * DeviceDpi / 96;
        var size = new Size(S(410), Math.Min(S(860), area.Height - S(24)));
        int x = area.Right - size.Width - S(12), y = area.Bottom - size.Height - S(12);
        if (bubble is { } c)
        {
            x = c.Left + c.Width / 2 < area.Left + area.Width / 2 ? c.Right + S(8) : c.Left - size.Width - S(8);
            y = Math.Clamp(c.Top + c.Height / 2 - size.Height / 2, area.Top + S(12), y);
        }
        Bounds = new Rectangle(new Point(x, y), size);
    }

    void SetBig(bool on)
    {
        big = on;
        TopMost = !on;
        FormBorderStyle = on ? FormBorderStyle.Sizable : FormBorderStyle.None;
        if (on)
        {
            var area = Screen.FromControl(this).WorkingArea;
            var size = new Size(Math.Min(area.Width, 1280 * DeviceDpi / 96), Math.Min(area.Height, 860 * DeviceDpi / 96));
            Bounds = new Rectangle(area.Left + (area.Width - size.Width) / 2, area.Top + (area.Height - size.Height) / 2, size.Width, size.Height);
        }
        else { WindowState = FormWindowState.Normal; shell.Open(); }
    }

    protected override void OnDeactivate(EventArgs e)
    {
        base.OnDeactivate(e);
        if (big || !Visible || !Enabled) return;
        closed = Environment.TickCount64;
        Hide();
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Hide(); }
        base.OnFormClosing(e);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int round = 2, dark = 1;
        DwmSetWindowAttribute(Handle, 33, ref round, 4);
        DwmSetWindowAttribute(Handle, 20, ref dark, 4);
    }

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);
}
