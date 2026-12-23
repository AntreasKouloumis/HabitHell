using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

namespace HabitHell;

/// <summary>One coordinate pulled to its target, as on the phone. It passes the target a little and keeps the speed of a throw.</summary>
class Spring(float stiffness = 520, float damping = 0.72f, float near = 0.5f)
{
    readonly float drag = 2 * damping * MathF.Sqrt(stiffness);
    public float At, Speed, Target;

    public bool Resting => MathF.Abs(Target - At) < near && MathF.Abs(Speed) < near * 40;

    public void Advance(float seconds)
    {
        // Steps small enough to stay stable after a slow frame
        for (float left = MathF.Min(seconds, 0.064f); left > 0; left -= 0.004f)
        {
            float step = MathF.Min(left, 0.004f);
            Speed += ((Target - At) * stiffness - Speed * drag) * step;
            At += Speed * step;
        }
        if (Resting) { At = Target; Speed = 0; }
    }

    public void KeepIn(float from, float to)
    {
        if (At >= from && At <= to) return;
        At = Math.Clamp(At, from, Math.Max(from, to));
        Speed = 0;
    }
}

/// <summary>The app icon in a glass ball: larger in the middle and squeezed at the rim, as through a fisheye lens.</summary>
static class Lens
{
    // Half the icon's width as a share of the ball's radius, before the lens enlarges it
    const float Icon = 0.67f;
    // The icon sits a little higher, clear of the time below it
    const float Lift = 0.03f;
    static readonly Color Clear = Color.FromArgb(0, 0, 0, 0), Fire = Color.FromArgb(255, 90, 31);

    /// <summary>The ball with radius r in the middle of a square picture. Drawn once per screen scale.</summary>
    public static Bitmap Make(Image icon, int side, float r)
    {
        var picture = new Bitmap(side, side, PixelFormat.Format32bppPArgb);
        using var g = Graphics.FromImage(picture);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        float m = side / 2f;
        g.TranslateTransform(m, m);
        Glow(g, 0, r * 0.10f, r * 1.18f, (0, Black(0.55f)), (0.78f, Black(0.45f)), (1, Clear));
        using var ball = new GraphicsPath();
        ball.AddEllipse(-r, -r, 2 * r, 2 * r);
        using (var b = new SolidBrush(Color.FromArgb(14, 7, 8))) g.FillPath(b, ball);
        // The gradients stay inside the ball; the edge drawn at the end hides the hard clip
        g.SetClip(ball);
        Glow(g, 0, -r * 0.15f, r * 1.15f, (0, Color.FromArgb(92, 46, 34)), (0.6f, Color.FromArgb(43, 22, 19)), (1, Color.FromArgb(14, 7, 8)));
        Glow(g, r * 0.35f, r * 0.75f, r * 0.75f, (0, Color.FromArgb(102, Fire)), (1, Color.FromArgb(0, Fire)));
        g.ResetClip();
        using (var bent = Bend(icon, (int)MathF.Ceiling(r * 2) * 3)) g.DrawImage(bent, -r, -r, 2 * r, 2 * r);
        Glow(g, 0, 0, r, (0, Clear), (0.72f, Clear), (1, Black(0.55f)));
        var before = g.Save();
        g.RotateTransform(-28);
        var spot = new RectangleF(-r * 0.52f, -r * 0.90f, r * 1.04f, r * 0.56f);
        using (var shine = new LinearGradientBrush(RectangleF.Inflate(spot, 1, 1), Color.FromArgb(153, Color.White), Color.FromArgb(5, Color.White), 90f)) g.FillEllipse(shine, spot);
        g.Restore(before);
        float line = Math.Max(1, r * 0.045f), e = r - line / 2;
        using var light = new LinearGradientBrush(new RectangleF(-r - 1, -r - 1, 2 * r + 2, 2 * r + 2), Color.White, Fire, 45f)
        {
            InterpolationColors = new ColorBlend { Positions = [0, 0.5f, 1], Colors = [Color.FromArgb(166, Color.White), Color.FromArgb(26, Color.White), Color.FromArgb(153, Fire)] },
        };
        using var edge = new Pen(light, line);
        g.DrawEllipse(edge, -e, -e, 2 * e, 2 * e);
        return picture;
    }

    static Color Black(float share) => Color.FromArgb((int)(share * 255), 0, 0, 0);

    static void Glow(Graphics g, float x, float y, float r, params (float At, Color Color)[] stops)
    {
        using var path = new GraphicsPath();
        path.AddEllipse(x - r, y - r, 2 * r, 2 * r);
        // GDI+ counts from the rim to the middle
        var turned = stops.Reverse().ToArray();
        using var brush = new PathGradientBrush(path)
        {
            CenterPoint = new PointF(x, y),
            InterpolationColors = new ColorBlend { Positions = [.. turned.Select(s => 1 - s.At)], Colors = [.. turned.Select(s => s.Color)] },
        };
        g.FillPath(brush, path);
    }

    /// <summary>Looks up, for every point of the ball, which point of the icon the glass shows there.</summary>
    static Bitmap Bend(Image icon, int side)
    {
        using var flat = new Bitmap(side, side, PixelFormat.Format32bppPArgb);
        using (var g = Graphics.FromImage(flat))
        {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.DrawImage(icon, 0, 0, side, side);
        }
        var bent = new Bitmap(side, side, PixelFormat.Format32bppPArgb);
        var all = new Rectangle(0, 0, side, side);
        var from = flat.LockBits(all, ImageLockMode.ReadOnly, flat.PixelFormat);
        var to = bent.LockBits(all, ImageLockMode.WriteOnly, bent.PixelFormat);
        int[] a = new int[side * side], b = new int[side * side];
        System.Runtime.InteropServices.Marshal.Copy(from.Scan0, a, 0, a.Length);
        float half = side / 2f;
        for (int y = 0; y < side; y++)
            for (int x = 0; x < side; x++)
            {
                float dx = (x + 0.5f) / half - 1, dy = (y + 0.5f) / half - 1, far = MathF.Sqrt(dx * dx + dy * dy);
                if (far >= 1) continue;
                float pull = (far < 0.001f ? 2 / MathF.PI : MathF.Asin(far) * 2 / MathF.PI / far) / Icon;
                int sx = (int)((dx * pull + 1) * half), sy = (int)((dy * pull + Lift / Icon + 1) * half);
                if (sx >= 0 && sy >= 0 && sx < side && sy < side) b[y * side + x] = a[sy * side + sx];
            }
        System.Runtime.InteropServices.Marshal.Copy(b, 0, to.Scan0, b.Length);
        flat.UnlockBits(from);
        bent.UnlockBits(to);
        return bent;
    }
}
