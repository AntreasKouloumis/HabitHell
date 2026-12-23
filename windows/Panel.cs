using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Runtime.InteropServices;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace HabitHell;

/// <summary>
/// One window that folds like LaunchWick: a small tab in a corner of the screen, and the page under the same header when it is unfolded.
/// The page can also fill a big window. Folding only hides the page, so the sync runs on.
/// </summary>
class Panel : Form
{
    const string Home = "https://habithell.test/";
    // Folded size shared with LaunchWick
    const int FoldedWidth = 200, HeadHeight = 32, OpenWidth = 410, OpenHeight = 860;
    static readonly Color Room = Color.FromArgb(8, 5, 6), Paper = Color.FromArgb(20, 13, 14), Line = Color.FromArgb(74, 42, 34), Bone = Color.FromArgb(246, 238, 228),
        Ash = Color.FromArgb(179, 164, 160), Fire = Color.FromArgb(255, 90, 31), Gold = Color.FromArgb(255, 197, 61), CloseHover = Color.FromArgb(196, 43, 28);
    static readonly string IconFont = Has("Segoe Fluent Icons") ? "Segoe Fluent Icons" : "Segoe MDL2 Assets",
        TextFont = Has("Segoe UI Variable Text Semibold") ? "Segoe UI Variable Text Semibold" : "Segoe UI Semibold";
    readonly Shell shell;
    readonly Image mark = Image.FromStream(typeof(Panel).Assembly.GetManifestResourceStream("web/icon.png")!);
    readonly ToolTip tips = new();
    readonly System.Windows.Forms.Timer second = new() { Interval = 1000 }, frames = new() { Interval = 15 };
    CoreWebView2Controller? web;
    Pane? pane;
    Brief? brief;
    string left = "", tip = "";
    long beating;
    bool open, big, quietly = true;
    int hover, pressed; // 1 the fold button, 2 the close button, 3 the gear

    public Panel(Shell shell)
    {
        this.shell = shell;
        Text = "HabitHell";
        Icon = Shell.AppIcon();
        BackColor = Paper;
        StartPosition = FormStartPosition.Manual;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false; // it stays on all day, so its place is beside the clock
        MinimizeBox = false; // nothing on the taskbar could bring it back
        AutoScaleMode = AutoScaleMode.None;
        DoubleBuffered = true;
        TopMost = true;
        ContextMenuStrip = shell.Menu();
        second.Tick += (_, _) => Look();
        frames.Tick += (_, _) => { if (Environment.TickCount64 - beating > 700) frames.Stop(); Invalidate(MarkSpot); };
        second.Start();
    }

    static bool Has(string font) { using var all = new InstalledFontCollection(); return all.Families.Any(f => f.Name == font); }

    // ---------- the page ----------

    public async void Start()
    {
        try
        {
            var options = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Folder, "WebView"), options);
            web = await environment.CreateCoreWebView2ControllerAsync(Handle); // the page starts behind the folded tab
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show("HabitHell needs Microsoft's WebView2 runtime. The page to install it opens now.", "HabitHell");
            Process.Start(new ProcessStartInfo("https://go.microsoft.com/fwlink/p/?LinkId=2124703") { UseShellExecute = true });
            shell.Quit();
            return;
        }
        web.DefaultBackgroundColor = Room;
        LayWeb();
        var core = web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) => Serve(core, e);
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith(Home)) e.Cancel = true; };
        core.NewWindowRequested += OpenPane;
        core.WebMessageReceived += (_, e) => Handle_(e.WebMessageAsJson);
        await core.AddScriptToExecuteOnDocumentCreatedAsync(Bridge());
        core.Navigate(Home + "index.html");
    }

    /// <summary>Settings and the editor ask for a window of their own.</summary>
    async void OpenPane(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (e.Uri != "about:blank") { Visit(e.Uri); return; }
        using var wait = e.GetDeferral();
        pane?.Dispose();
        var next = pane = new Pane(this);
        e.NewWindow = await next.Start(web!.CoreWebView2.Environment);
        next.FormClosed += (_, _) => { if (pane == next) pane = null; };
    }

    /// <summary>The only address the app opens in the browser.</summary>
    public static void Visit(string uri)
    {
        if (uri.StartsWith("https://www.antreaskouloumis.com")) Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
    }

    public void ShowSettings() { if (web != null) _ = web.CoreWebView2.ExecuteScriptAsync("HabitHell.settings()"); }

    public static void Serve(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e)
    {
        if (!e.Request.Uri.StartsWith(Home)) return;
        string name = new Uri(e.Request.Uri).AbsolutePath.TrimStart('/');
        var file = typeof(Panel).Assembly.GetManifestResourceStream("web/" + name);
        string type = Path.GetExtension(name) switch { ".html" => "text/html; charset=utf-8", ".css" => "text/css; charset=utf-8", ".js" => "text/javascript; charset=utf-8", _ => "image/png" };
        e.Response = file == null
            ? core.Environment.CreateWebResourceResponse(null, 404, "Not found", "")
            : core.Environment.CreateWebResourceResponse(file, 200, "OK", $"Content-Type: {type}\nCache-Control: no-store");
    }

    string Values() => JsonSerializer.Serialize(new { name = Environment.MachineName, bubble = shell.Settings.Bubble, place = new { corner = shell.Settings.Corner, x = shell.Settings.PadX, y = shell.Settings.PadY }, startup = Startup.On, big, link = shell.Settings.GetLink(), relay = shell.Settings.Relay() });

    /// <summary>The same object the Android app gives the page. It answers at once from a copy of the settings.</summary>
    string Bridge() => $$"""
        window.HabitHellApp = (() => {
          const v = {{Values()}}, send = (name, value) => chrome.webview.postMessage({ name, value });
          const set = (name) => (value) => { v[name] = value; send(name, value); if (window.HabitHell) HabitHell.drawPhone(); };
          return {
            kind: () => 'pc', name: () => v.name, buzz() {}, day: (s) => send('day', s), hide: () => send('hide', ''), fitPane: (width, height) => send('pane', { width, height }), relay: () => v.relay, setRelay: set('relay'),
            bubble: () => v.bubble, setBubble: set('bubble'), startup: () => v.startup, setStartup: set('startup'),
            big: () => v.big, setBig: set('big'), place: () => v.place, setPlace: set('place'), link: () => v.link, setLink: set('link'),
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
            case "relay": shell.Settings.RelayHost = value.GetString(); shell.Settings.Save(); Tell(); break;
            case "big": SetBig(value.GetBoolean()); break;
            case "hide": Fold(); break;
            case "pane": pane?.Fit(value.GetProperty("width").GetInt32(), value.GetProperty("height").GetInt32(), Area); break;
            case "place": MoveTo(value.GetProperty("corner").GetString()!, value.GetProperty("x").GetInt32(), value.GetProperty("y").GetInt32()); break;
        }
    }

    // ---------- the header, which is the whole tab when folded ----------

    int S(float v) => (int)MathF.Round(v * DeviceDpi / 96);
    int Head => big ? 0 : S(HeadHeight);
    Rectangle CloseSpot => new(ClientSize.Width - S(15 + 31), S(3), S(30), S(26));
    Rectangle FoldSpot => new(ClientSize.Width - S(15 + 63), S(3), S(30), S(26));
    Rectangle GearSpot => new(ClientSize.Width - S(15 + 95), S(3), S(30), S(26));
    Rectangle MarkSpot => new(S(10), 0, S(32), S(HeadHeight));

    public void Set(Brief? next) { brief = next; Look(); Invalidate(); }

    void Look()
    {
        var now = DateTime.Now;
        int minutes = (int)Math.Ceiling((now.Date.AddDays(1) - now).TotalMinutes);
        left = minutes >= 60 ? $"{minutes / 60}h" : $"{minutes}m";
        // One heartbeat a minute, harder toward midnight
        if (now.Second == 0 && brief is { Open: > 0, Dread: > 0.3f } && Visible && !big) { beating = Environment.TickCount64; frames.Start(); }
        Tip();
    }

    void Tip()
    {
        string next = hover == 1 ? open ? "Fold" : "Unfold" : hover == 2 ? "Close HabitHell" : hover == 3 ? "Settings"
            : brief == null ? "HabitHell" : brief.Open == 0 ? "Every habit is done" : $"{brief.Open} open, {left} left";
        if (next != tip) tips.SetToolTip(this, tip = next);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (big) return;
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        float beat = Math.Clamp((Environment.TickCount64 - beating) / 700f, 0, 1), size = S(20) * (1 + 0.3f * (brief?.Dread ?? 0) * MathF.Abs(MathF.Sin(beat * MathF.PI * 2)));
        g.DrawImage(mark, S(26) - size / 2, S(16) - size / 2, size, size);
        using var bold = new Font(TextFont, 9.5f * DeviceDpi / 72, GraphicsUnit.Pixel);
        const TextFormatFlags middle = TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.SingleLine;
        int x = S(42), wide = TextRenderer.MeasureText(g, "HabitHell", bold, Size.Empty, middle).Width;
        TextRenderer.DrawText(g, "HabitHell", bold, new Rectangle(x, S(1), wide, S(HeadHeight)), Bone, middle);
        x += wide + S(6);
        bool clean = brief is { Open: 0 };
        if (brief != null && !clean)
        {
            using var small = new Font(TextFont, S(11), GraphicsUnit.Pixel);
            string text = open ? $"{brief.Open} open, {left} left" : brief.Open.ToString();
            int pill = Math.Max(S(16), TextRenderer.MeasureText(g, text, small, Size.Empty, middle).Width + S(8));
            using var back = new SolidBrush(Fire);
            using var shape = new GraphicsPath();
            int high = S(16), top = (S(HeadHeight) - high) / 2;
            shape.AddArc(x, top, high, high, 90, 180);
            shape.AddArc(x + pill - high, top, high, high, 270, 180);
            shape.CloseFigure();
            g.FillPath(back, shape);
            TextRenderer.DrawText(g, text, small, new Rectangle(x, top, pill, high), Room, middle | TextFormatFlags.HorizontalCenter);
        }
        if (open) Button(g, GearSpot, "\uE713", hover == 3 ? Line : null);
        Button(g, FoldSpot, open ? "\uE70D" : "\uE70E", hover == 1 ? Line : null);
        Button(g, CloseSpot, "\uE8BB", hover == 2 ? CloseHover : null);
        // Unfolded, the day fills up along the lower edge. On the folded tab a line there makes it look less tall than LaunchWick's.
        if (!open) return;
        int thick = S(2);
        using var track = new SolidBrush(Line);
        using var done = new SolidBrush(clean ? Gold : Fire);
        g.SmoothingMode = SmoothingMode.None;
        g.FillRectangle(track, 0, S(HeadHeight) - thick, ClientSize.Width, thick);
        if (brief != null) g.FillRectangle(done, 0, S(HeadHeight) - thick, brief.Total == 0 ? ClientSize.Width : ClientSize.Width * (brief.Total - brief.Open) / brief.Total, thick);
    }

    void Button(Graphics g, Rectangle spot, string glyph, Color? back)
    {
        using var font = new Font(IconFont, 9f * DeviceDpi / 72, GraphicsUnit.Pixel);
        if (back is { } color) { using var fill = new SolidBrush(color); g.FillRectangle(fill, spot); }
        TextRenderer.DrawText(g, glyph, font, spot, back == null ? Ash : Bone, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
    }

    int Under(Point p) => big ? 0 : FoldSpot.Contains(p) ? 1 : CloseSpot.Contains(p) ? 2 : open && GearSpot.Contains(p) ? 3 : 0;

    void Hover(int now)
    {
        if (now == hover) return;
        hover = now;
        Cursor = now == 0 ? Cursors.Default : Cursors.Hand;
        Tip();
        Invalidate();
    }

    protected override void OnMouseMove(MouseEventArgs e) { base.OnMouseMove(e); Hover(Under(e.Location)); }
    protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); Hover(0); }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.Button != MouseButtons.Left || big) return;
        pressed = Under(e.Location);
        if (pressed != 0) return;
        var before = Location;
        ReleaseCapture();
        SendMessage(Handle, 0xA1, 2, 0); // Windows moves it, and returns once it is dropped
        // A press that did not move it is a click
        if (Location == before) { if (!open) Unfold(); return; }
        Dropped();
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button != MouseButtons.Left || big) return;
        int on = pressed == Under(e.Location) ? pressed : 0;
        pressed = 0;
        if (on == 1) shell.Toggle(); else if (on == 2) BeginInvoke(shell.Quit); else if (on == 3) ShowSettings();
    }

    // ---------- folding ----------

    public bool Unfolded => Visible && (open || big);

    public void Unfold()
    {
        quietly = false;
        if (!big) { open = true; Place(); }
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        LayWeb();
        Activate();
        web?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }

    /// <summary>Back to the tab, or out of sight when the tab is off.</summary>
    public void Fold()
    {
        if (big) SetBig(false, false);
        open = false;
        LayWeb();
        if (shell.Settings.Bubble) { Place(); if (!Visible) Show(); } else Hide();
    }

    /// <summary>The page keeps its size behind the folded tab, so unfolding shows it at once. Out of sight it rests: no sound, no drawing.</summary>
    void LayWeb()
    {
        if (web == null) return;
        var spot = big ? ClientRectangle : new Rectangle(new Point(0, Head), OpenSize - new Size(0, Head));
        if (WindowState != FormWindowState.Minimized && web.Bounds != spot) web.Bounds = spot;
        web.IsVisible = Unfolded;
        Invalidate();
    }

    protected override bool ShowWithoutActivation => quietly;

    // ---------- its place, with the same settings as LaunchWick ----------

    Rectangle Area => (Screen.AllScreens.FirstOrDefault(s => s.DeviceName == shell.Settings.Screen) ?? Screen.PrimaryScreen!).WorkingArea;
    Size OpenSize => new(S(OpenWidth), Math.Min(S(OpenHeight) + S(HeadHeight), Area.Height - S(24)));

    /// <summary>In its corner with its padding. Free, it keeps its bottom edge where it was dropped.</summary>
    void Place()
    {
        if (big) return;
        var s = shell.Settings;
        var area = Area;
        if (IsHandleCreated && !area.Contains(Location)) Location = area.Location; // on the right screen first, because each one has its own scale
        var size = open ? OpenSize : new Size(S(FoldedWidth), S(HeadHeight));
        int px = S(s.PadX), py = S(s.PadY), x, y;
        if (s.Corner == "Free") { x = s.FreeLeft; y = s.FreeBottom - size.Height; }
        else
        {
            x = s.Corner.EndsWith("Left") ? area.Left + px : area.Right - size.Width - px;
            y = s.Corner.StartsWith("Top") ? area.Top + py : area.Bottom - size.Height - py;
        }
        // Unfolded it never reaches past the screen
        x = Math.Clamp(x, area.Left, Math.Max(area.Left, area.Right - size.Width));
        y = Math.Clamp(y, area.Top, Math.Max(area.Top, area.Bottom - size.Height));
        Bounds = new Rectangle(x, y, size.Width, size.Height);
        Invalidate();
    }

    /// <summary>Dropped somewhere, it belongs to the nearest corner and keeps that distance from it.</summary>
    void Dropped()
    {
        var s = shell.Settings;
        var screen = Screen.FromRectangle(Bounds);
        var area = screen.WorkingArea;
        s.Screen = screen.DeviceName;
        if (s.Corner == "Free") { s.FreeLeft = Left; s.FreeBottom = Bottom; }
        else
        {
            int toLeft = Left - area.Left, toRight = area.Right - Right, toTop = Top - area.Top, toBottom = area.Bottom - Bottom;
            s.Corner = (toTop < toBottom ? "Top" : "Bottom") + (toLeft <= toRight ? "Left" : "Right");
            s.PadX = Math.Max(0, Math.Min(toLeft, toRight)) * 96 / DeviceDpi;
            s.PadY = Math.Max(0, Math.Min(toTop, toBottom)) * 96 / DeviceDpi;
        }
        s.Save();
        Place();
        Tell();
    }

    public void MoveTo(string corner, int padX, int padY)
    {
        var s = shell.Settings;
        if (!Settings.Corners.ContainsKey(corner)) return;
        if (corner == "Free" && s.Corner != "Free") { s.FreeLeft = Left; s.FreeBottom = Bottom; }
        (s.Corner, s.PadX, s.PadY) = (corner, Math.Clamp(padX, 0, 9999), Math.Clamp(padY, 0, 9999));
        s.Save();
        Place();
        Tell();
    }

    void SetBig(bool on, bool unfolded = true)
    {
        if (big == on) return;
        big = on;
        // The big window belongs in Alt+Tab, the tab does not
        bool seen = Visible;
        if (seen) Hide();
        TopMost = !on;
        FormBorderStyle = on ? FormBorderStyle.Sizable : FormBorderStyle.None;
        SetWindowLong(Handle, -20, on ? GetWindowLong(Handle, -20) & ~0x80 : GetWindowLong(Handle, -20) | 0x80);
        if (on)
        {
            var area = Area;
            var size = new Size(Math.Min(area.Width, S(1280)), Math.Min(area.Height, S(860)));
            Bounds = new Rectangle(area.Left + (area.Width - size.Width) / 2, area.Top + (area.Height - size.Height) / 2, size.Width, size.Height);
        }
        else { WindowState = FormWindowState.Normal; open = unfolded; Place(); }
        if (seen && (on || unfolded)) Show();
        LayWeb();
        Tell();
    }

    protected override CreateParams CreateParams
    {
        get { var p = base.CreateParams; if (!big) p.ExStyle |= 0x80; return p; }
    }

    // ---------- the window ----------

    protected override void OnVisibleChanged(EventArgs e) { base.OnVisibleChanged(e); if (Visible) Place(); LayWeb(); }
    protected override void OnSizeChanged(EventArgs e) { base.OnSizeChanged(e); if (big) LayWeb(); }
    protected override void OnMove(EventArgs e) { base.OnMove(e); web?.NotifyParentWindowPositionChanged(); }
    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); if (!big) BeginInvoke(() => { Place(); LayWeb(); }); }
    protected override void OnActivated(EventArgs e) { base.OnActivated(e); if (Unfolded) web?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; Fold(); }
        // Another program asked it to end
        else if (e.CloseReason == CloseReason.TaskManagerClosing) { e.Cancel = true; BeginInvoke(shell.Quit); }
        base.OnFormClosing(e);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int round = 2, dark = 1;
        DwmSetWindowAttribute(Handle, 33, ref round, 4);
        DwmSetWindowAttribute(Handle, 20, ref dark, 4);
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg == 0x7E && Visible) { Place(); LayWeb(); } // the screens changed
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { second.Dispose(); frames.Dispose(); tips.Dispose(); pane?.Dispose(); web?.Close(); web = null; }
        base.Dispose(disposing);
    }

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr window, int message, int w, int l);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int what);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr window, int what, int value);
}
