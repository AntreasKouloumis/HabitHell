using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Runtime.InteropServices;

namespace HabitHell;

/// <summary>
/// The bubble over other windows, the same one as on the phone: the icon in a glass ball, with a ring that fills with
/// the day, the time left and the number of open habits. A click opens the panel, a drag or a throw moves it.
/// </summary>
class Bubble : Form
{
    static readonly Color Ember = Color.FromArgb(27, 15, 16), Track = Color.FromArgb(176, 74, 42, 34), Bone = Color.FromArgb(246, 238, 228),
        Fire = Color.FromArgb(255, 90, 31), Gold = Color.FromArgb(255, 197, 61), Room = Color.FromArgb(8, 5, 6);
    // The window is larger than the ball, so its shadow, its marks and its bounce are not cut off
    const int Ball = 56, Air = 14, Side = Ball + 2 * Air, Edge = 8;
    readonly Shell shell;
    readonly Image icon = Image.FromStream(typeof(Bubble).Assembly.GetManifestResourceStream("web/icon.png")!);
    readonly System.Windows.Forms.Timer minute = new() { Interval = 1000 }, frames = new() { Interval = 10 };
    readonly Spring x = new(), y = new(), pop = new(900, 0.5f, 0.004f) { At = 1, Target = 1 };
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly Queue<(double At, Point Spot)> trail = new();
    Bitmap? glass;
    double last;
    bool gliding, beats;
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
        frames.Tick += (_, _) => Frame();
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
        if (now.Second == 0 && brief is { Open: > 0, Dread: > 0.3f } && Visible) { beating = Environment.TickCount64; beats = true; Animate(); }
    }

    void Draw()
    {
        if (!IsHandleCreated || !Visible) return;
        float u = DeviceDpi / 96f, scale = pop.At, turn = 0;
        if (beats)
        {
            float t = (Environment.TickCount64 - beating) / 700f, dread = brief?.Dread ?? 0;
            if (t >= 1) beats = false;
            else
            {
                scale *= 1 - 0.16f * dread * MathF.Abs(MathF.Sin(t * MathF.PI * 2));
                if (dread > 0.75f) turn = 9 * (1 - t) * MathF.Sin(t * MathF.PI * 6);
            }
        }
        int size = (int)(Side * u);
        if (glass?.Width != size) { glass?.Dispose(); glass = Lens.Make(icon, size, Ball / 2f * u); }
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
        const float ring = Ball / 2f + 1.5f;
        g.DrawImage(glass!, -Side / 2f, -Side / 2f, Side, Side);
        if (brief == null) return;
        bool clean = brief.Open == 0;
        using (var p = new Pen(Track, 3)) g.DrawEllipse(p, -ring, -ring, 2 * ring, 2 * ring);
        float done = brief.Total == 0 ? 1 : 1 - (float)brief.Open / brief.Total;
        if (done > 0)
            using (var p = new Pen(clean ? Gold : Fire, 3) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawArc(p, -ring, -ring, 2 * ring, 2 * ring, -90, 360 * done);
        if (clean) return;
        Pill(g, left, 0, 31, Ember, Bone);
        Pill(g, brief.Open.ToString(), 22, -22, Fire, Room);
    }

    static void Pill(Graphics g, string text, float x, float y, Color back, Color ink)
    {
        using var font = new Font("Segoe UI", 11.5f, FontStyle.Bold, GraphicsUnit.Pixel);
        using var middle = new StringFormat(StringFormat.GenericTypographic) { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
        float wide = Math.Max(8, g.MeasureString(text, font, 200, middle).Width / 2 + 4.5f);
        using var shape = new GraphicsPath();
        shape.AddArc(x - wide, y - 8, 16, 16, 90, 180);
        shape.AddArc(x + wide - 16, y - 8, 16, 16, 270, 180);
        shape.CloseFigure();
        using var fill = new SolidBrush(back);
        using var pen = new SolidBrush(ink);
        g.FillPath(fill, shape);
        g.DrawString(text, font, pen, new RectangleF(x - 50, y - 8, 100, 16), middle);
    }

    // ---------- place and mouse ----------

    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        if (Visible) { Settle(); pop.At = 0.4f; pop.Speed = 0; Bounce(1); Look(); Draw(); }
    }

    protected override void OnDpiChanged(DpiChangedEventArgs e) { base.OnDpiChanged(e); Draw(); }

    int Px(float v) => (int)MathF.Round(v * DeviceDpi / 96);

    /// <summary>Where the ball is; its window starts a little before it.</summary>
    public Rectangle Spot => Rectangle.Inflate(Bounds, -Px(Air), -Px(Air));

    /// <summary>Against the side it was dropped on, at the same relative height on any screen.</summary>
    Point Home()
    {
        var area = (Screen.AllScreens.FirstOrDefault(s => s.DeviceName == shell.Settings.Screen) ?? Screen.PrimaryScreen!).WorkingArea;
        int ball = Px(Ball), edge = Px(Edge), room = Px(Air);
        return new Point((shell.Settings.Left ? area.Left + edge : area.Right - ball - edge) - room,
            Math.Clamp(area.Top + (int)(shell.Settings.Height * area.Height), area.Top + edge, area.Bottom - ball - edge) - room);
    }

    void Settle()
    {
        gliding = false;
        // On the right screen first, because each one has its own scale
        Location = (Screen.AllScreens.FirstOrDefault(s => s.DeviceName == shell.Settings.Screen) ?? Screen.PrimaryScreen!).WorkingArea.Location;
        Bounds = new Rectangle(Home(), new Size(Px(Side), Px(Side)));
    }

    // ---------- motion ----------

    void Bounce(float to) { pop.Target = to; Animate(); }

    void Glide(Point to, float speedX, float speedY)
    {
        if (!SystemInformation.UIEffectsEnabled) { Settle(); Draw(); return; }
        (x.At, x.Speed, x.Target) = (Left, speedX, to.X);
        (y.At, y.Speed, y.Target) = (Top, speedY, to.Y);
        gliding = true;
        Animate();
    }

    void Animate()
    {
        if (frames.Enabled) return;
        last = clock.Elapsed.TotalSeconds;
        frames.Start();
    }

    void Frame()
    {
        double now = clock.Elapsed.TotalSeconds;
        float seconds = (float)(now - last);
        last = now;
        if (gliding)
        {
            x.Advance(seconds);
            y.Advance(seconds);
            // A bounce may go a little over the edge, never out of sight
            var area = Screen.FromPoint(new Point((int)x.Target + Width / 2, (int)y.Target + Height / 2)).WorkingArea;
            int over = Px(16) + Px(Air);
            // A throw across two screens passes the edge between them
            if (x.At < SystemInformation.VirtualScreen.Left - over || x.At > SystemInformation.VirtualScreen.Right) x.KeepIn(area.Left - over, area.Right - Width + over);
            y.KeepIn(SystemInformation.VirtualScreen.Top - Px(Air), SystemInformation.VirtualScreen.Bottom - Height + Px(Air));
            Location = new Point((int)MathF.Round(x.At), (int)MathF.Round(y.At));
            if (x.Resting && y.Resting) { gliding = false; Settle(); Draw(); }
        }
        bool bounces = !pop.Resting;
        if (bounces) pop.Advance(seconds);
        if (bounces || beats) Draw();
        if (!gliding && !beats && pop.Resting) frames.Stop();
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.Button != MouseButtons.Left) return;
        gliding = false;
        down = Cursor.Position; from = Location; moving = false;
        trail.Clear();
        Bounce(0.88f);
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (e.Button != MouseButtons.Left) return;
        var way = new Size(Cursor.Position.X - down.X, Cursor.Position.Y - down.Y);
        if (!moving && Math.Abs(way.Width) + Math.Abs(way.Height) < 6) return;
        if (!moving) { moving = true; Bounce(1.06f); }
        Location = from + way;
        trail.Enqueue((clock.Elapsed.TotalSeconds, Cursor.Position));
        while (trail.Count > 2 && trail.Peek().At < clock.Elapsed.TotalSeconds - 0.08) trail.Dequeue();
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button != MouseButtons.Left) return;
        Bounce(1);
        if (!moving) { shell.Toggle(); return; }
        // A throw lands where it was heading. A pause before letting go is no throw.
        float speedX = 0, speedY = 0;
        double now = clock.Elapsed.TotalSeconds;
        if (trail.Count > 0 && trail.Peek() is var first && now - first.At is > 0.005 and < 0.15)
        {
            speedX = Math.Clamp((float)((Cursor.Position.X - first.Spot.X) / (now - first.At)), -8000, 8000);
            speedY = Math.Clamp((float)((Cursor.Position.Y - first.Spot.Y) / (now - first.At)), -8000, 8000);
        }
        var screen = Screen.FromRectangle(Bounds);
        shell.Settings.Screen = screen.DeviceName;
        shell.Settings.Left = Left + Width / 2 + speedX * 0.15f < screen.WorkingArea.Left + screen.WorkingArea.Width / 2;
        shell.Settings.Height = Math.Clamp((Spot.Top + speedY * 0.12f - screen.WorkingArea.Top) / screen.WorkingArea.Height, 0, 1);
        shell.Settings.Save();
        Glide(Home(), speedX, speedY);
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
