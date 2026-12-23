using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;

namespace HabitHell;

/// <summary>A small window for the settings, the editor or the pairing code. The page fills it and draws its title bar.</summary>
class Pane : Form
{
    CoreWebView2Controller? web;
    bool ending;

    public Pane(Panel owner)
    {
        Text = "HabitHell";
        Icon = Shell.AppIcon();
        BackColor = Color.FromArgb(20, 13, 14);
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        AutoScaleMode = AutoScaleMode.None;
        ShowInTaskbar = false;
        TopMost = true;
        Location = owner.Location; // the same screen, and so the same scale
    }

    public async Task<CoreWebView2> Start(CoreWebView2Environment environment)
    {
        web = await environment.CreateCoreWebView2ControllerAsync(Handle);
        web.DefaultBackgroundColor = BackColor;
        var core = web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.Settings.IsNonClientRegionSupportEnabled = true; // the title bar moves the window
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) => Panel.Serve(core, e);
        core.NavigationStarting += (_, e) => { if (e.Uri != "about:blank") e.Cancel = true; };
        core.NewWindowRequested += (_, e) => { e.Handled = true; Panel.Visit(e.Uri); };
        core.WindowCloseRequested += (_, _) => { ending = true; Close(); };
        return core;
    }

    /// <summary>As tall as its content, up to the screen, in the middle of it. It shows itself once it knows its size.</summary>
    public void Fit(int width, int height, Rectangle area)
    {
        int S(int v) => v * DeviceDpi / 96;
        var size = new Size(S(width), Math.Min(S(height), area.Height - S(24)));
        if (!Visible) Location = new Point(area.Left + (area.Width - size.Width) / 2, area.Top + (area.Height - size.Height) / 2);
        // Growing, it stays on the screen
        Bounds = new Rectangle(Left, Math.Max(area.Top, Math.Min(Top, area.Bottom - size.Height)), size.Width, size.Height);
        if (Visible) return;
        Show();
        Activate();
        web?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }

    protected override void OnSizeChanged(EventArgs e) { base.OnSizeChanged(e); if (web != null) web.Bounds = ClientRectangle; }
    protected override void OnVisibleChanged(EventArgs e) { base.OnVisibleChanged(e); if (web != null) web.IsVisible = Visible; }
    protected override void OnMove(EventArgs e) { base.OnMove(e); web?.NotifyParentWindowPositionChanged(); }
    protected override void OnActivated(EventArgs e) { base.OnActivated(e); web?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        // Alt+F4: the page takes its content back first, then it closes this window itself
        if (!ending && e.CloseReason == CloseReason.UserClosing && web != null)
        {
            e.Cancel = true;
            _ = web.CoreWebView2.ExecuteScriptAsync("document.querySelector('dialog')?.close()");
        }
        base.OnFormClosing(e);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int round = 2;
        DwmSetWindowAttribute(Handle, 33, ref round, 4);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { web?.Close(); web = null; }
        base.Dispose(disposing);
    }

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);
}
