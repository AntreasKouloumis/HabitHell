using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Runtime.InteropServices;

namespace HabitHell;

/// <summary>
/// The bubble over other windows, the same one as on the phone: a ring that fills with the day, the time left
/// and the number of open habits. A click opens the panel, a drag moves it.
/// </summary>
class Bubble : Form
{
    static readonly Color Ember = Color.FromArgb(27, 15, 16), Track = Color.FromArgb(74, 42, 34), Bone = Color.FromArgb(246, 238, 228),
        Fire = Color.FromArgb(255, 90, 31), Gold = Color.FromArgb(255, 197, 61), Room = Color.FromArgb(8, 5, 6);
    const int Side = 68;
    readonly Shell shell;
    readonly Image icon = Image.FromStream(typeof(Bubble).Assembly.GetManifestResourceStream("web/icon.png")!);
    readonly System.Windows.Forms.Timer minute = new() { Interval = 1000 }, beat = new() { Interval = 16 };
    Brief? brief;
    string left = "";
    long beating;
    Point down, from;
    bool moving;

    public Bubble(Shell shell)
    {
        this.shell = shell;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        TopMost = true;
        Text = "HabitHell bubble";
        ContextMenuStrip = shell.Menu();
        minute.Tick += (_, _) => Look();
        beat.Tick += (_, _) => Draw();
        minute.Start();
    }

    protected override CreateParams CreateParams
    {
        get
        {
            var p = base.CreateParams;
            p.ExStyle |= 0x80000 | 0x80 | 0x8000000; // layered, out of Alt+Tab, never takes the focus
            return p;
        }
    }

    protected override bool ShowWithoutActivation => true;

    public void Set(Brief? next) { brief = next; Draw(); }

    // ---------- drawing ----------

    void Look()
    {
        var now = DateTime.Now;
        int minutes = (int)Math.Ceiling((now.Date.AddDays(1) - now).TotalMinutes);
        string next = minutes >= 60 ? $"{minutes / 60}h" : $"{minutes}m";
        bool turned = left != next;
        left = next;
        if (turned) Draw();
        // One heartbeat a minute, harder toward midnight
        if (now.Second == 0 && brief is { Open: > 0, Dread: > 0.3f } && Visible) { beating = Environment.TickCount64; beat.Start(); }
    }

    void Draw()
    {
        if (!IsHandleCreated || !Visible) return;
        float u = DeviceDpi / 96f, scale = 1, turn = 0;
        if (beat.Enabled)
        {
            float t = (Environment.TickCount64 - beating) / 700f, dread = brief?.Dread ?? 0;
            if (t >= 1) beat.Stop();
            else
            {
                scale = 1 - 0.16f * dread * MathF.Abs(MathF.Sin(t * MathF.PI * 2));
                if (dread > 0.75f) turn = 9 * (1 - t) * MathF.Sin(t * MathF.PI * 6);
            }
        }
        int size = (int)(Side * u);
        using var picture = new Bitmap(size, size, PixelFormat.Format32bppPArgb);
        using (var g = Graphics.FromImage(picture))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.TextRenderingHint = TextRenderingHint.AntiAlias;
            g.TranslateTransform(size / 2f, size / 2f);
            g.RotateTransform(turn);
            g.ScaleTransform(u * scale, u * scale);
            Face(g);
        }
        Put(picture);
    }

    // Around the middle, in units of 1/96 inch
    void Face(Graphics g)
    {
        const float half = Side / 2f, ring = half - 7;
        bool clean = brief is { Open: 0 };
        using (var b = new SolidBrush(Ember)) g.FillEllipse(b, -ring - 2, -ring - 2, 2 * ring + 4, 2 * ring + 4);
        using (var p = new Pen(Track, 4)) g.DrawEllipse(p, -ring, -ring, 2 * ring, 2 * ring);
        float done = brief == null || brief.Total == 0 ? 1 : 1 - (float)brief.Open / brief.Total;
        if (brief != null && done > 0)
            using (var p = new Pen(clean ? Gold : Fire, 4) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawArc(p, -ring, -ring, 2 * ring, 2 * ring, -90, 360 * done);
        g.DrawImage(icon, -13, -18, 26, 26);
        if (brief == null || clean) return;
        Pill(g, left, 0, half - 9, Ember, Bone);
        Pill(g, brief.Open.ToString(), half - 11, 11 - half, Fire, Room);
    }

    static void Pill(Graphics g, string text, float x, float y, Color back, Color ink)
    {
        using var font = new Font("Segoe UI", 12.5f, FontStyle.Bold, GraphicsUnit.Pixel);
        using var middle = new StringFormat(StringFormat.GenericTypographic) { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
        float wide = Math.Max(9, g.MeasureString(text, font, 200, middle).Width / 2 + 5);
        using var shape = new GraphicsPath();
        shape.AddArc(x - wide, y - 9, 18, 18, 90, 180);
        shape.AddArc(x + wide - 18, y - 9, 18, 18, 270, 180);
        shape.CloseFigure();
        using var fill = new SolidBrush(back);
        using var pen = new SolidBrush(ink);
        g.FillPath(fill, shape);
        g.DrawString(text, font, pen, new RectangleF(x - 50, y - 9, 100, 18), middle);
    }

    // ---------- place and mouse ----------

    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        if (Visible) { Settle(); Look(); Draw(); }
    }

    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); Draw(); }

    /// <summary>Against the side it was dropped on, at the same relative height on any screen.</summary>
    void Settle()
    {
        var area = (Screen.AllScreens.FirstOrDefault(s => s.DeviceName == shell.Settings.Screen) ?? Screen.PrimaryScreen!).WorkingArea;
        Location = area.Location;
        int size = Side * DeviceDpi / 96, edge = 6 * DeviceDpi / 96;
        Bounds = new Rectangle(shell.Settings.Left ? area.Left + edge : area.Right - size - edge,
            Math.Clamp(area.Top + (int)(shell.Settings.Height * area.Height), area.Top + edge, area.Bottom - size - edge), size, size);
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.Button != MouseButtons.Left) return;
        down = Cursor.Position; from = Location; moving = false;
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (e.Button != MouseButtons.Left) return;
        var way = new Size(Cursor.Position.X - down.X, Cursor.Position.Y - down.Y);
        if (!moving && Math.Abs(way.Width) + Math.Abs(way.Height) < 6) return;
        moving = true;
        Location = from + way;
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button != MouseButtons.Left) return;
        if (!moving) { shell.Toggle(); return; }
        var screen = Screen.FromRectangle(Bounds);
        shell.Settings.Screen = screen.DeviceName;
        shell.Settings.Left = Left + Width / 2 < screen.WorkingArea.Left + screen.WorkingArea.Width / 2;
        shell.Settings.Height = (float)(Top - screen.WorkingArea.Top) / screen.WorkingArea.Height;
        shell.Settings.Save();
        Settle();
        Draw();
    }

    protected override void WndProc(ref Message m)
    {
        base.WndProc(ref m);
        if (m.Msg == 0x7E && Visible) { Settle(); Draw(); } // the screens changed
    }

    // ---------- a window with soft edges ----------

    void Put(Bitmap picture)
    {
        IntPtr screen = GetDC(IntPtr.Zero), memory = CreateCompatibleDC(screen), bits = picture.GetHbitmap(Color.FromArgb(0)), old = SelectObject(memory, bits);
        var size = picture.Size;
        var zero = Point.Empty;
        var place = Location;
        var blend = new Blend { Alpha = 255, Format = 1 };
        UpdateLayeredWindow(Handle, screen, ref place, ref size, memory, ref zero, 0, ref blend, 2);
        SelectObject(memory, old);
        DeleteObject(bits);
        DeleteDC(memory);
        ReleaseDC(IntPtr.Zero, screen);
    }

    [StructLayout(LayoutKind.Sequential, Pack = 1)] struct Blend { public byte Op, Flags, Alpha, Format; }
    [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(IntPtr w, IntPtr to, ref Point at, ref Size size, IntPtr from, ref Point start, int key, ref Blend blend, int flags);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr w);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr w, IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
}
