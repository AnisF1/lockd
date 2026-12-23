// Lockd helper (C# 5, .NET Framework 4.x — dikompilasi dengan csc.exe bawaan Windows).
//
// Mode:
//   agent    --parent <pid>       Keyboard hook WH_KEYBOARD_LL + perintah lewat stdin/stdout.
//                                 Hook hanya terpasang selama pemblokiran menyala (perintah "block 1").
//                                 Keluar sendiri (hook ikut lepas) kalau proses induk mati.
//   watchdog --parent <pid> --state <file> --exe <path> --argsb64 <b64> [--cwd <dir>]
//                                 Menjalankan ulang app kalau induk mati saat sesi aktif.
//   taskbar  show|hide|status     Sekali jalan (dipakai PEMULIHAN_SISTEM.bat).
//   appbar-off <hwnd>             Sekali jalan: lepas cadangan layar dock (appbar).
//   sendkeys <combo>              Alat uji: kirim kombinasi tombol lewat SendInput.
//
// Protokol agent: satu perintah per baris "<id> <cmd> [arg]"; balasan satu baris JSON
// {"id":..,"ok":..,...}. Event tanpa id: {"ev":"blocked","combo":".."}, {"ev":"emergency"}.

using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Native
{
    public const int WH_KEYBOARD_LL = 13;
    public const int WM_KEYDOWN = 0x0100, WM_KEYUP = 0x0101, WM_SYSKEYDOWN = 0x0104, WM_SYSKEYUP = 0x0105;
    public const uint LLKHF_ALTDOWN = 0x20;
    public const int SW_HIDE = 0, SW_SHOW = 5, SW_RESTORE = 9;
    public const uint WM_CLOSE = 0x0010;
    public const int GWL_EXSTYLE = -20;
    public const long WS_EX_TOOLWINDOW = 0x80, WS_EX_APPWINDOW = 0x40000;
    public const uint GW_OWNER = 4;
    public const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
    public const int DWMWA_CLOAKED = 14;

    public delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    public struct KBDLLHOOKSTRUCT { public uint vkCode; public uint scanCode; public uint flags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)]
    public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)]
    public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)]
    public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)]
    public struct INPUT { public uint type; public InputUnion u; }

    [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool UnhookWindowsHookEx(IntPtr hhk);
    [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern int GetMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandle(string lpModuleName);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint cmd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmd);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
    [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int val, int size);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder sb, ref int size);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, EnumWindowsProc cb, IntPtr l);
    [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] public static extern int DwmGetWindowRect(IntPtr hwnd, int attr, out RECT val, int size);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    public const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    public const int SW_MINIMIZE = 6, SW_MAXIMIZE = 3;
    public const uint SWP_NOZORDER = 0x4, SWP_NOACTIVATE = 0x10, SWP_SHOWWINDOW = 0x40;
    public const uint LLKHF_INJECTED = 0x10;

    [DllImport("user32.dll")] public static extern bool PeekMessage(out MSG lpMsg, IntPtr hWnd, uint min, uint max, uint remove);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool PostThreadMessage(uint thread, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern UIntPtr SetTimer(IntPtr hWnd, UIntPtr id, uint ms, IntPtr proc);
    [DllImport("user32.dll")] public static extern bool KillTimer(IntPtr hWnd, UIntPtr id);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern uint WaitForSingleObject(IntPtr h, uint ms);
    public const uint SYNCHRONIZE = 0x00100000, INFINITE = 0xFFFFFFFF;

    [DllImport("ntdll.dll")] public static extern int NtQuerySystemInformation(int cls, IntPtr buf, int size, out int need);
}

/// Dock Lockd sebagai "appbar": Windows mencadangkan strip bawah layar, sehingga app yang di-maximize
/// berhenti tepat di atas dock (tidak tertimpa), juga saat taskbar Windows disetel auto-hide.
static class AppBar
{
    [StructLayout(LayoutKind.Sequential)]
    public struct APPBARDATA { public int cbSize; public IntPtr hWnd; public uint uCallbackMessage; public uint uEdge; public Native.RECT rc; public IntPtr lParam; }
    [DllImport("shell32.dll")] static extern UIntPtr SHAppBarMessage(uint msg, ref APPBARDATA d);
    const uint ABM_NEW = 0, ABM_REMOVE = 1, ABM_QUERYPOS = 2, ABM_SETPOS = 3, ABE_BOTTOM = 3;
    // WM_APP + 0x4F: notifikasi appbar ke jendela dock (Electron mengabaikannya).
    const uint CALLBACK_MSG = 0x8000 + 0x4F;
    static IntPtr current = IntPtr.Zero;
    static readonly object gate = new object();

    static APPBARDATA Data(IntPtr h)
    {
        var d = new APPBARDATA();
        d.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
        d.hWnd = h;
        return d;
    }

    /// Cadangkan kotak (piksel fisik) di tepi bawah layar untuk jendela h. Hasil: kotak yang disetujui Windows.
    public static Native.RECT Reserve(IntPtr h, int left, int top, int right, int bottom)
    {
        lock (gate)
        {
            if (current != IntPtr.Zero && current != h) Remove(current);
            var d = Data(h);
            d.uCallbackMessage = CALLBACK_MSG;
            // FALSE = sudah terdaftar (mis. helper sempat restart): tetap lanjut ke SETPOS.
            SHAppBarMessage(ABM_NEW, ref d);
            current = h;
            int height = Math.Max(1, bottom - top);
            d.uEdge = ABE_BOTTOM;
            d.rc.Left = left; d.rc.Top = top; d.rc.Right = right; d.rc.Bottom = bottom;
            SHAppBarMessage(ABM_QUERYPOS, ref d);
            d.rc.Top = d.rc.Bottom - height;
            SHAppBarMessage(ABM_SETPOS, ref d);
            return d.rc;
        }
    }

    /// Lepas cadangan (aman dipanggil berulang / untuk jendela yang sudah ditutup).
    public static void Remove(IntPtr h)
    {
        lock (gate)
        {
            if (h == IntPtr.Zero) return;
            var d = Data(h);
            SHAppBarMessage(ABM_REMOVE, ref d);
            if (current == h) current = IntPtr.Zero;
        }
    }

    public static void RemoveCurrent()
    {
        try { Remove(current); } catch { }
    }
}

static class Json
{
    public static string Str(string s)
    {
        if (s == null) return "null";
        var sb = new StringBuilder("\"");
        foreach (char c in s)
        {
            switch (c)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4")); else sb.Append(c);
                    break;
            }
        }
        return sb.Append('"').ToString();
    }
}

class WinInfo { public bool Visible; public string Cls; public List<long> Hwnds = new List<long>(); }

static class WinApi
{
    public static string ProcPath(uint pid)
    {
        IntPtr h = Native.OpenProcess(Native.PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
        if (h == IntPtr.Zero) return "";
        try
        {
            var sb = new StringBuilder(1024);
            int size = sb.Capacity;
            return Native.QueryFullProcessImageName(h, 0, sb, ref size) ? sb.ToString() : "";
        }
        finally { Native.CloseHandle(h); }
    }

    static string ClassOf(IntPtr h)
    {
        var sb = new StringBuilder(256);
        Native.GetClassName(h, sb, sb.Capacity);
        return sb.ToString();
    }

    /// Jendela top-level yang benar-benar terlihat pengguna (bukan tool window, bukan cloaked, ukurannya > 0).
    public static bool IsUserVisible(IntPtr h)
    {
        if (!Native.IsWindowVisible(h)) return false;
        int cloaked;
        if (Native.DwmGetWindowAttribute(h, Native.DWMWA_CLOAKED, out cloaked, 4) == 0 && cloaked != 0) return false;
        long ex = Native.GetWindowLongPtr(h, Native.GWL_EXSTYLE).ToInt64();
        bool owned = Native.GetWindow(h, Native.GW_OWNER) != IntPtr.Zero;
        if ((ex & Native.WS_EX_TOOLWINDOW) != 0 && (ex & Native.WS_EX_APPWINDOW) == 0) return false;
        if (owned && (ex & Native.WS_EX_APPWINDOW) == 0) return false;
        if (Native.IsIconic(h)) return true; // jendela yang di-minimize tetap dihitung
        Native.RECT r;
        if (!Native.GetWindowRect(h, out r)) return false;
        if (r.Right - r.Left < 40 || r.Bottom - r.Top < 40) return false;
        return true;
    }

    public static string TitleOf(IntPtr h)
    {
        var sb = new StringBuilder(512);
        Native.GetWindowText(h, sb, sb.Capacity);
        return sb.ToString();
    }

    /// App UWP dibungkus ApplicationFrameWindow milik ApplicationFrameHost; pid aslinya ada di CoreWindow anak.
    public static uint RealPid(IntPtr h, uint pid, string cls)
    {
        if (cls != "ApplicationFrameWindow") return pid;
        uint found = 0;
        Native.EnumChildWindows(h, delegate (IntPtr c, IntPtr l)
        {
            uint cp;
            Native.GetWindowThreadProcessId(c, out cp);
            if (cp != pid && ClassOf(c) == "Windows.UI.Core.CoreWindow") { found = cp; return false; }
            return true;
        }, IntPtr.Zero);
        return found != 0 ? found : pid;
    }

    public static string WindowJson(IntPtr h)
    {
        uint pid;
        Native.GetWindowThreadProcessId(h, out pid);
        string cls = ClassOf(h);
        uint rpid = RealPid(h, pid, cls);
        string path = rpid <= 4 ? "" : ProcPath(rpid);
        string exe = path.Length > 0 ? Path.GetFileName(path) : "";
        Native.RECT r;
        Native.GetWindowRect(h, out r);
        var sb = new StringBuilder("{");
        sb.Append("\"hwnd\":\"").Append(h.ToInt64()).Append("\",\"pid\":").Append(pid).Append(",\"rpid\":").Append(rpid)
          .Append(",\"exe\":").Append(Json.Str(exe)).Append(",\"path\":").Append(Json.Str(path))
          .Append(",\"cls\":").Append(Json.Str(cls)).Append(",\"title\":").Append(Json.Str(TitleOf(h)))
          .Append(",\"min\":").Append(Native.IsIconic(h) ? "true" : "false").Append(",\"max\":").Append(Native.IsZoomed(h) ? "true" : "false")
          .Append(",\"x\":").Append(r.Left).Append(",\"y\":").Append(r.Top).Append(",\"w\":").Append(r.Right - r.Left).Append(",\"h\":").Append(r.Bottom - r.Top)
          .Append('}');
        return sb.ToString();
    }

    /// Semua jendela top-level yang terlihat pengguna, urut z-order (paling atas dulu).
    public static string WindowsJson()
    {
        var sb = new StringBuilder("[");
        bool first = true;
        Native.EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (!IsUserVisible(h)) return true;
            if (!first) sb.Append(',');
            first = false;
            sb.Append(WindowJson(h));
            return true;
        }, IntPtr.Zero);
        return sb.Append(']').ToString();
    }

    public static string ForegroundJson()
    {
        IntPtr h = Native.GetForegroundWindow();
        if (h == IntPtr.Zero) return "null";
        return WindowJson(h);
    }

    /// Tempatkan jendela pada kotak (piksel fisik) yang terlihat, mengkompensasi bingkai tak terlihat Windows 10/11.
    public static bool Place(IntPtr h, int x, int y, int w, int hgt)
    {
        if (!Native.IsWindow(h)) return false;
        if (Native.IsIconic(h) || Native.IsZoomed(h)) Native.ShowWindow(h, Native.SW_RESTORE);
        Native.RECT r, ext;
        int dl = 0, dt = 0, dr = 0, db = 0;
        if (Native.GetWindowRect(h, out r) && Native.DwmGetWindowRect(h, Native.DWMWA_EXTENDED_FRAME_BOUNDS, out ext, Marshal.SizeOf(typeof(Native.RECT))) == 0)
        {
            dl = Math.Max(0, ext.Left - r.Left); dt = Math.Max(0, ext.Top - r.Top);
            dr = Math.Max(0, r.Right - ext.Right); db = Math.Max(0, r.Bottom - ext.Bottom);
        }
        bool ok = Native.SetWindowPos(h, IntPtr.Zero, x - dl, y - dt, w + dl + dr, hgt + dt + db, Native.SWP_NOZORDER | Native.SWP_SHOWWINDOW);
        ActivateHwnd(h);
        return ok;
    }

    /// Lokasi jendela File Explorer (lewat Shell.Application, butuh thread STA).
    public static string ExplorersJson()
    {
        string result = "[]";
        var t = new Thread(delegate ()
        {
            object shell = null, wins = null;
            try
            {
                Type st = Type.GetTypeFromProgID("Shell.Application");
                shell = Activator.CreateInstance(st);
                wins = st.InvokeMember("Windows", System.Reflection.BindingFlags.InvokeMethod, null, shell, null);
                int count = Convert.ToInt32(Get(wins, "Count"));
                var sb = new StringBuilder("[");
                bool first = true;
                for (int i = 0; i < count; i++)
                {
                    object w = null;
                    try { w = wins.GetType().InvokeMember("Item", System.Reflection.BindingFlags.InvokeMethod, null, wins, new object[] { i }); } catch { }
                    if (w == null) continue;
                    string hwnd = "0", path = "", url = "";
                    try { hwnd = Convert.ToInt64(Get(w, "HWND")).ToString(); } catch { }
                    try { url = Convert.ToString(Get(w, "LocationURL")); } catch { }
                    try { path = Convert.ToString(Get(Get(Get(Get(w, "Document"), "Folder"), "Self"), "Path")); } catch { }
                    if (!first) sb.Append(',');
                    first = false;
                    sb.Append("{\"hwnd\":\"").Append(hwnd).Append("\",\"path\":").Append(Json.Str(path)).Append(",\"url\":").Append(Json.Str(url)).Append('}');
                    try { Marshal.ReleaseComObject(w); } catch { }
                }
                result = sb.Append(']').ToString();
            }
            catch { result = "[]"; }
            foreach (object o in new[] { wins, shell }) try { if (o != null) Marshal.FinalReleaseComObject(o); } catch { }
        });
        t.SetApartmentState(ApartmentState.STA);
        t.IsBackground = true;
        t.Start();
        t.Join(4000);
        return result;
    }

    static object Get(object o, string prop)
    {
        return o.GetType().InvokeMember(prop, System.Reflection.BindingFlags.GetProperty, null, o, null);
    }

    public static Dictionary<uint, WinInfo> VisibleWindowsByPid()
    {
        var map = new Dictionary<uint, WinInfo>();
        Native.EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (!IsUserVisible(h)) return true;
            uint pid;
            Native.GetWindowThreadProcessId(h, out pid);
            WinInfo w;
            if (!map.TryGetValue(pid, out w)) { w = new WinInfo(); w.Cls = ClassOf(h); map[pid] = w; }
            w.Visible = true;
            w.Hwnds.Add(h.ToInt64());
            // Prioritaskan kelas File Explorer bila ada, supaya bisa dibedakan dari taskbar.
            string c = ClassOf(h);
            if (c == "CabinetWClass" || c == "ExploreWClass") w.Cls = c;
            return true;
        }, IntPtr.Zero);
        return map;
    }

    public static string ProcsJson()
    {
        var wins = VisibleWindowsByPid();
        var sb = new StringBuilder("[", 32768);
        bool first = true;
        var paths = new Dictionary<uint, KeyValuePair<long, string>>();
        foreach (var p in Processes())
        {
            uint pid = p.Pid;
            KeyValuePair<long, string> known;
            string path = pid <= 4 ? "" : pathCache.TryGetValue(pid, out known) && known.Key == p.Born ? known.Value : ProcPath(pid);
            if (path.Length > 0) paths[pid] = new KeyValuePair<long, string>(p.Born, path);
            string name = path.Length > 0 ? Path.GetFileName(path) : p.Name;
            WinInfo w;
            wins.TryGetValue(pid, out w);
            if (!first) sb.Append(',');
            first = false;
            sb.Append("{\"pid\":").Append(pid).Append(",\"name\":").Append(Json.Str(name)).Append(",\"path\":").Append(Json.Str(path))
              .Append(",\"hasWindow\":").Append(w != null ? "true" : "false");
            if (w != null)
            {
                sb.Append(",\"windowClass\":").Append(Json.Str(w.Cls)).Append(",\"hwnds\":[");
                for (int i = 0; i < w.Hwnds.Count; i++) { if (i > 0) sb.Append(','); sb.Append(w.Hwnds[i]); }
                sb.Append(']');
            }
            sb.Append('}');
        }
        pathCache = paths;
        return sb.Append(']').ToString();
    }

    public struct Proc { public uint Pid; public long Born; public string Name; }

    static readonly object procGate = new object();
    static IntPtr procBuf = IntPtr.Zero;
    static int procSize = 1 << 19;

    /// Semua proses dari satu panggilan sistem, dibaca langsung dari memorinya (SYSTEM_PROCESS_INFORMATION, x64). Daftar ini
    /// diminta tiap 1,5 detik selama sesi; Process.GetProcesses() dan Toolhelp beberapa kali lebih berat untuk hal yang sama.
    public static List<Proc> Processes()
    {
        var list = new List<Proc>(300);
        lock (procGate)
        {
            for (; ; )
            {
                if (procBuf == IntPtr.Zero) procBuf = Marshal.AllocHGlobal(procSize);
                int need;
                int st = Native.NtQuerySystemInformation(5, procBuf, procSize, out need);
                if (st == 0) break;
                if (st != unchecked((int)0xC0000004)) throw new InvalidOperationException("daftar proses gagal 0x" + st.ToString("x8"));
                Marshal.FreeHGlobal(procBuf);
                procBuf = IntPtr.Zero;
                procSize = Math.Max(need, procSize) + (1 << 17);
            }
            for (IntPtr at = procBuf; ; )
            {
                var p = new Proc();
                p.Born = Marshal.ReadInt64(at, 32);
                int len = Marshal.ReadInt16(at, 56) / 2;
                IntPtr name = Marshal.ReadIntPtr(at, 64);
                p.Name = len > 0 && name != IntPtr.Zero ? Marshal.PtrToStringUni(name, len) : "Idle";
                p.Pid = (uint)Marshal.ReadIntPtr(at, 80).ToInt64();
                list.Add(p);
                int next = Marshal.ReadInt32(at, 0);
                if (next == 0) break;
                at = new IntPtr(at.ToInt64() + next);
            }
        }
        return list;
    }

    /// Lokasi exe per proses. Pid dipakai ulang oleh Windows, jadi hanya berlaku bila waktu lahir prosesnya juga sama.
    static Dictionary<uint, KeyValuePair<long, string>> pathCache = new Dictionary<uint, KeyValuePair<long, string>>();

    public static List<IntPtr> TaskbarWindows()
    {
        var list = new List<IntPtr>();
        Native.EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            string c = ClassOf(h);
            if (c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") list.Add(h);
            return true;
        }, IntPtr.Zero);
        return list;
    }

    public static bool SetTaskbar(bool visible)
    {
        var list = TaskbarWindows();
        foreach (var h in list) Native.ShowWindow(h, visible ? Native.SW_SHOW : Native.SW_HIDE);
        return list.Count > 0;
    }

    public static bool TaskbarVisible()
    {
        IntPtr h = Native.FindWindow("Shell_TrayWnd", null);
        return h != IntPtr.Zero && Native.IsWindowVisible(h);
    }

    /** Paksa HWND tertentu ke depan (AttachThreadInput agar lolos aturan foreground lock). */
    public static bool ActivateHwnd(IntPtr target)
    {
        if (target == IntPtr.Zero || !Native.IsWindowVisible(target)) return false;
        if (Native.IsIconic(target)) Native.ShowWindow(target, Native.SW_RESTORE);
        uint dummy;
        uint fgThread = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out dummy);
        uint me = Native.GetCurrentThreadId();
        Native.AttachThreadInput(me, fgThread, true);
        Native.BringWindowToTop(target);
        bool ok = Native.SetForegroundWindow(target);
        Native.AttachThreadInput(me, fgThread, false);
        return ok;
    }

    public static bool Activate(uint pid)
    {
        IntPtr target = IntPtr.Zero;
        Native.EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            uint p;
            Native.GetWindowThreadProcessId(h, out p);
            if (p == pid && Native.GetWindow(h, Native.GW_OWNER) == IntPtr.Zero)
            {
                var sb = new StringBuilder(256);
                Native.GetWindowText(h, sb, 256);
                if (sb.Length > 0 && (Native.IsWindowVisible(h) || target == IntPtr.Zero)) { target = h; if (Native.IsWindowVisible(h)) return false; }
            }
            return true;
        }, IntPtr.Zero);
        if (target == IntPtr.Zero) return false;
        Native.ShowWindow(target, Native.SW_RESTORE);
        uint dummy;
        uint fgThread = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out dummy);
        uint me = Native.GetCurrentThreadId();
        Native.AttachThreadInput(me, fgThread, true);
        Native.BringWindowToTop(target);
        bool ok = Native.SetForegroundWindow(target);
        Native.AttachThreadInput(me, fgThread, false);
        return ok;
    }
}

static class Agent
{
    static IntPtr hook = IntPtr.Zero;
    static Native.LowLevelKeyboardProc proc = HookProc; // simpan referensi agar tidak di-GC
    static volatile bool blocking = false;
    static readonly BlockingCollection<string> outbox = new BlockingCollection<string>();
    static readonly object writeLock = new object();
    static Thread writerThread;

    const int VK_TAB = 0x09, VK_ESCAPE = 0x1B, VK_SPACE = 0x20, VK_F4 = 0x73, VK_F11 = 0x7A, VK_F12 = 0x7B, VK_SNAPSHOT = 0x2C;
    const int VK_LWIN = 0x5B, VK_RWIN = 0x5C, VK_CONTROL = 0x11, VK_SHIFT = 0x10, VK_MENU = 0x12, VK_APPS = 0x5D;

    static bool Down(int vk) { return (Native.GetAsyncKeyState(vk) & 0x8000) != 0; }

    // Status kombinasi yang sedang ditahan (hanya diakses dari thread hook).
    static bool winHeld = false, winComboUsed = false, altTab = false;
    const int VK_LEFT = 0x25, VK_UP = 0x26, VK_RIGHT = 0x27, VK_DOWN = 0x28, VK_LMENU = 0xA4, VK_RMENU = 0xA5, VK_NONAME = 0xE8;

    // Balasan dari thread lain bisa datang tepat saat helper sedang berhenti.
    static void Ev(string json) { try { outbox.Add(json); } catch (InvalidOperationException) { } }

    // --- Hook hanya dipasang selama pemblokiran menyala: di luar sesi, ketikan di app lain tidak lewat sini sama sekali.
    // SetWindowsHookEx harus dipanggil dari thread yang punya antrean pesan, jadi perintahnya dikirim ke thread itu.
    const uint WM_HOOK_ON = 0x8001, WM_HOOK_OFF = 0x8002, WM_TIMER = 0x0113;
    /// Windows melepas hook diam-diam bila laptop sangat sibuk dan hook terlambat menjawab; karena itu dipasang ulang berkala.
    const uint REHOOK_MS = 20000;
    static uint hookThread;
    static UIntPtr hookTimer = UIntPtr.Zero;
    static readonly AutoResetEvent hookDone = new AutoResetEvent(false);

    static bool SetHook(bool on)
    {
        hookDone.Reset();
        if (!Native.PostThreadMessage(hookThread, on ? WM_HOOK_ON : WM_HOOK_OFF, IntPtr.Zero, IntPtr.Zero)) return false;
        hookDone.WaitOne(3000);
        return on == (hook != IntPtr.Zero);
    }

    /// Yang baru dipasang dulu, baru yang lama dilepas: tidak ada celah tanpa hook.
    static void InstallHook()
    {
        IntPtr fresh = Native.SetWindowsHookEx(Native.WH_KEYBOARD_LL, proc, Native.GetModuleHandle(null), 0);
        if (fresh == IntPtr.Zero) return;
        IntPtr old = hook;
        hook = fresh;
        if (old != IntPtr.Zero) Native.UnhookWindowsHookEx(old);
    }

    static void HookLoop()
    {
        Native.MSG msg;
        while (Native.GetMessage(out msg, IntPtr.Zero, 0, 0) > 0)
        {
            if (msg.message == WM_HOOK_ON)
            {
                InstallHook();
                if (hookTimer == UIntPtr.Zero) hookTimer = Native.SetTimer(IntPtr.Zero, UIntPtr.Zero, REHOOK_MS, IntPtr.Zero);
                hookDone.Set();
            }
            else if (msg.message == WM_HOOK_OFF)
            {
                if (hookTimer != UIntPtr.Zero) { Native.KillTimer(IntPtr.Zero, hookTimer); hookTimer = UIntPtr.Zero; }
                if (hook != IntPtr.Zero) { Native.UnhookWindowsHookEx(hook); hook = IntPtr.Zero; }
                winHeld = altTab = false;
                hookDone.Set();
            }
            else if (msg.message == WM_TIMER && blocking) InstallHook();
        }
    }

    /// Kompilasi JIT dikerjakan di muka, supaya tombol pertama tidak menunggunya (batas waktu hook di Windows hanya 0,3 detik).
    static void Warm()
    {
        try
        {
            Marshal.PrelinkAll(typeof(Native));
            foreach (var m in typeof(Agent).GetMethods(BindingFlags.NonPublic | BindingFlags.Static | BindingFlags.DeclaredOnly)) RuntimeHelpers.PrepareMethod(m.MethodHandle);
            Down(VK_SHIFT);
        }
        catch { }
    }

    static bool IsModifier(int vk)
    {
        return vk == VK_SHIFT || vk == VK_CONTROL || vk == VK_MENU || (vk >= 0xA0 && vk <= 0xA5); // L/R Shift, Ctrl, Alt
    }

    /// Penanda input sintetis helper (dwExtraInfo) supaya hook meneruskannya.
    static readonly IntPtr PASS_MARK = new IntPtr(0x46525453);

    /// Kombinasi Win yang tetap berfungsi selama sesi (screenshot, rekam, pengaturan, input teks).
    /// Win+R (Run), Win+S/Win+Q (Search), Win+E, Win+X, Win+D, Win+Tab, dll. tetap diblokir.
    static string AllowedWinCombo(int vk, bool shift, bool alt)
    {
        if (vk == 0x53 && shift && !alt) return "Win+Shift+S";        // Snipping Tool
        if (vk == 0x47 && !shift) return alt ? "Win+Alt+G" : "Win+G"; // Game Bar / rekam 30 dtk terakhir
        if (vk == 0x52 && alt && !shift) return "Win+Alt+R";          // mulai/berhenti rekam
        if (vk == VK_SNAPSHOT && !shift) return alt ? "Win+Alt+PrintScreen" : "Win+PrintScreen";
        if (shift || alt) return null;
        switch (vk)
        {
            case 0x49: return "Win+I";  // Pengaturan
            case 0x41: return "Win+A";  // Pengaturan cepat (Wi-Fi, volume, kecerahan)
            case 0x56: return "Win+V";  // riwayat clipboard
            case 0x48: return "Win+H";  // dikte suara
            case 0xBE: return "Win+.";  // emoji
            case 0xBA: return "Win+;";  // emoji
        }
        return null;
    }

    /// Kirim ulang Win+(Shift/Alt)+tombol. Shift/Alt ikut dikirim hanya bila saat ini tidak sedang ditekan
    /// (mis. sudah dilepas sebelum kiriman ini sempat jalan), supaya Win+Shift+S tidak berubah jadi Win+S.
    static void InjectWinCombo(ushort vk, bool shift, bool alt)
    {
        var seq = new List<KeyValuePair<ushort, bool>>(); // (tombol, lepas?)
        bool addShift = shift && !Down(VK_SHIFT), addAlt = alt && !Down(VK_MENU);
        seq.Add(new KeyValuePair<ushort, bool>(0x5B, false));
        if (addShift) seq.Add(new KeyValuePair<ushort, bool>(0xA0, false));
        if (addAlt) seq.Add(new KeyValuePair<ushort, bool>(0xA4, false));
        seq.Add(new KeyValuePair<ushort, bool>(vk, false));
        seq.Add(new KeyValuePair<ushort, bool>(vk, true));
        if (addAlt) seq.Add(new KeyValuePair<ushort, bool>(0xA4, true));
        if (addShift) seq.Add(new KeyValuePair<ushort, bool>(0xA0, true));
        seq.Add(new KeyValuePair<ushort, bool>(0x5B, true));
        var a = new Native.INPUT[seq.Count];
        for (int i = 0; i < seq.Count; i++)
        {
            a[i].type = 1;
            a[i].u.ki.wVk = seq[i].Key;
            uint f = seq[i].Value ? 2u : 0u;                       // KEYEVENTF_KEYUP
            if (seq[i].Key == VK_SNAPSHOT || seq[i].Key == 0x5B) f |= 1u; // tombol extended
            a[i].u.ki.dwFlags = f;
            a[i].u.ki.dwExtraInfo = PASS_MARK;
        }
        Native.SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(Native.INPUT)));
    }

    /// Tombol tanpa fungsi (0xE8) disuntikkan supaya Alt yang dilepas setelah Alt+Tab internal
    /// tidak membuka menu/KeyTips di app yang sedang aktif.
    static void InjectNoName()
    {
        var a = new Native.INPUT[2];
        a[0].type = 1; a[0].u.ki.wVk = VK_NONAME;
        a[1].type = 1; a[1].u.ki.wVk = VK_NONAME; a[1].u.ki.dwFlags = 2;
        Native.SendInput(2, a, Marshal.SizeOf(typeof(Native.INPUT)));
    }

    static IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0 && blocking)
        {
            // KBDLLHOOKSTRUCT dibaca langsung (tanpa salinan objek): dipanggil untuk setiap tombol di seluruh Windows.
            int msg = wParam.ToInt32();
            bool down = msg == Native.WM_KEYDOWN || msg == Native.WM_SYSKEYDOWN;
            int vk = Marshal.ReadInt32(lParam);
            uint flags = (uint)Marshal.ReadInt32(lParam, 8);
            if (vk == VK_NONAME || Marshal.ReadIntPtr(lParam, 16) == PASS_MARK) return Native.CallNextHookEx(hook, nCode, wParam, lParam);
            // Flag ALTDOWN tidak selalu terisi (mis. input sintetis); status tombol Alt sebenarnya ikut dicek.
            bool alt = (flags & Native.LLKHF_ALTDOWN) != 0 || Down(VK_MENU);
            bool ctrl = Down(VK_CONTROL);
            bool shift = Down(VK_SHIFT);

            // --- Tombol Windows: diblokir. Win+panah diubah jadi perintah tata jendela internal.
            if (vk == VK_LWIN || vk == VK_RWIN)
            {
                if (down) { if (!winHeld) { winHeld = true; winComboUsed = false; } }
                else
                {
                    if (winHeld && !winComboUsed) Ev("{\"ev\":\"blocked\",\"combo\":\"Win\"}");
                    winHeld = false;
                }
                return (IntPtr)1;
            }
            if (winHeld && IsModifier(vk)) return Native.CallNextHookEx(hook, nCode, wParam, lParam); // Win+Shift+S, Win+Alt+R
            if (winHeld)
            {
                if (down)
                {
                    winComboUsed = true;
                    string dir = vk == VK_LEFT ? "left" : vk == VK_RIGHT ? "right" : vk == VK_UP ? "up" : vk == VK_DOWN ? "down" : null;
                    string pass = ctrl ? null : AllowedWinCombo(vk, shift, alt);
                    if (dir != null) Ev("{\"ev\":\"snap\",\"dir\":\"" + dir + "\"}");
                    else if (pass != null)
                    {
                        // Win yang asli sudah ditahan hook, jadi Windows tidak tahu Win sedang ditekan.
                        // Kirim ulang Win+tombol (Shift/Alt fisik sudah diketahui Windows) dari luar hook.
                        ushort key = (ushort)vk;
                        bool needShift = shift, needAlt = alt;
                        ThreadPool.QueueUserWorkItem(delegate { InjectWinCombo(key, needShift, needAlt); });
                        Ev("{\"ev\":\"winpass\",\"combo\":" + Json.Str(pass) + "}");
                    }
                    else Ev("{\"ev\":\"blocked\",\"combo\":\"Win+tombol lain\"}");
                }
                return (IntPtr)1;
            }

            // --- Alt+Tab internal: berpindah antar jendela yang diizinkan.
            if (vk == VK_TAB && alt)
            {
                if (down)
                {
                    if (!altTab) { altTab = true; ThreadPool.QueueUserWorkItem(delegate { InjectNoName(); }); }
                    Ev("{\"ev\":\"alttab\",\"dir\":" + (shift ? "-1" : "1") + "}");
                }
                return (IntPtr)1;
            }
            if (altTab && (vk == VK_MENU || vk == VK_LMENU || vk == VK_RMENU) && !down)
            {
                altTab = false;
                Ev("{\"ev\":\"altup\"}");
                return Native.CallNextHookEx(hook, nCode, wParam, lParam);
            }
            if (altTab && vk == VK_ESCAPE)
            {
                if (down) { altTab = false; Ev("{\"ev\":\"altcancel\"}"); }
                return (IntPtr)1;
            }

            string combo = null;
            if (vk == VK_F12 && ctrl && alt && shift) { if (down) Ev("{\"ev\":\"emergency\"}"); return (IntPtr)1; }
            else if (vk == VK_F4 && alt) { if (down) Ev("{\"ev\":\"altf4\"}"); return (IntPtr)1; }
            else if (vk == VK_ESCAPE && alt) combo = "Alt+Esc";
            else if (vk == VK_ESCAPE && ctrl && shift) combo = "Ctrl+Shift+Esc";
            else if (vk == VK_ESCAPE && ctrl) combo = "Ctrl+Esc";
            if (combo != null)
            {
                if (down) Ev("{\"ev\":\"blocked\",\"combo\":" + Json.Str(combo) + "}");
                return (IntPtr)1;
            }
        }
        else if (nCode >= 0 && !blocking) { winHeld = false; altTab = false; }
        return Native.CallNextHookEx(hook, nCode, wParam, lParam);
    }

    static void Write(string line)
    {
        lock (writeLock) { Console.Out.WriteLine(line); Console.Out.Flush(); }
    }

    static string Handle(string id, string cmd, string arg)
    {
        string head = "{\"id\":" + id + ",\"ok\":true";
        switch (cmd)
        {
            case "ping": return head + "}";
            case "block":
                blocking = arg == "1";
                if (!SetHook(blocking) && blocking) return "{\"id\":" + id + ",\"ok\":false,\"error\":\"hook keyboard tidak bisa dipasang\"}";
                return head + ",\"blocking\":" + (blocking ? "true" : "false") + "}";
            case "procs": return head + ",\"procs\":" + WinApi.ProcsJson() + "}";
            case "hide": Native.ShowWindow(new IntPtr(long.Parse(arg)), Native.SW_HIDE); return head + "}";
            case "show": Native.ShowWindow(new IntPtr(long.Parse(arg)), Native.SW_SHOW); return head + "}";
            case "close": Native.PostMessage(new IntPtr(long.Parse(arg)), Native.WM_CLOSE, IntPtr.Zero, IntPtr.Zero); return head + "}";
            case "taskbar": return head + ",\"found\":" + (WinApi.SetTaskbar(arg == "show") ? "true" : "false") + "}";
            case "appbar":
                {
                    string[] a = arg.Split(' ');
                    IntPtr h = new IntPtr(long.Parse(a[0]));
                    if (!Native.IsWindow(h)) return "{\"id\":" + id + ",\"ok\":false,\"error\":\"jendela tidak ada\"}";
                    var r = AppBar.Reserve(h, int.Parse(a[1]), int.Parse(a[2]), int.Parse(a[3]), int.Parse(a[4]));
                    return head + ",\"rect\":[" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + "]}";
                }
            case "appbarOff": AppBar.Remove(new IntPtr(long.Parse(arg))); return head + "}";
            case "taskbarVisible": return head + ",\"visible\":" + (WinApi.TaskbarVisible() ? "true" : "false") + "}";
            case "activateHwnd": return head + ",\"activated\":" + (WinApi.ActivateHwnd(new IntPtr(long.Parse(arg))) ? "true" : "false") + "}";
            case "activate": return head + ",\"activated\":" + (WinApi.Activate(uint.Parse(arg)) ? "true" : "false") + "}";
            case "windows": return head + ",\"windows\":" + WinApi.WindowsJson() + "}";
            case "fginfo": return head + ",\"win\":" + WinApi.ForegroundJson() + "}";
            case "explorers": return head + ",\"explorers\":" + WinApi.ExplorersJson() + "}";
            case "place":
                {
                    string[] a = arg.Split(' ');
                    bool ok = WinApi.Place(new IntPtr(long.Parse(a[0])), int.Parse(a[1]), int.Parse(a[2]), int.Parse(a[3]), int.Parse(a[4]));
                    return head + ",\"placed\":" + (ok ? "true" : "false") + "}";
                }
            case "winop":
                {
                    string[] a = arg.Split(' ');
                    IntPtr h = new IntPtr(long.Parse(a[1]));
                    if (!Native.IsWindow(h)) return "{\"id\":" + id + ",\"ok\":false,\"error\":\"jendela tidak ada\"}";
                    switch (a[0])
                    {
                        case "min": Native.ShowWindow(h, Native.SW_MINIMIZE); break;
                        case "max": Native.ShowWindow(h, Native.SW_MAXIMIZE); WinApi.ActivateHwnd(h); break;
                        case "restore": Native.ShowWindow(h, Native.SW_RESTORE); WinApi.ActivateHwnd(h); break;
                        case "close": Native.PostMessage(h, Native.WM_CLOSE, IntPtr.Zero, IntPtr.Zero); break;
                        default: return "{\"id\":" + id + ",\"ok\":false,\"error\":\"winop tidak dikenal\"}";
                    }
                    return head + "}";
                }
            case "foreground":
                {
                    IntPtr h = Native.GetForegroundWindow();
                    uint pid;
                    Native.GetWindowThreadProcessId(h, out pid);
                    return head + ",\"hwnd\":" + h.ToInt64() + ",\"pid\":" + pid + "}";
                }
            default: return "{\"id\":" + id + ",\"ok\":false,\"error\":" + Json.Str("unknown " + cmd) + "}";
        }
    }

    public static int Run(int parentPid)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        writerThread = new Thread(delegate () { foreach (var l in outbox.GetConsumingEnumerable()) Write(l); });
        writerThread.IsBackground = true;
        writerThread.Start();

        // Keluar kalau induk mati → hook otomatis dilepas oleh Windows.
        var watch = new Thread(delegate ()
        {
            Program.WaitExit(parentPid);
            blocking = false;
            AppBar.RemoveCurrent();
            Environment.Exit(0);
        });
        watch.IsBackground = true;
        watch.Start();

        var reader = new Thread(delegate ()
        {
            string line;
            while ((line = Console.In.ReadLine()) != null)
            {
                string[] parts = line.Trim().Split(new[] { ' ' }, 3);
                if (parts.Length < 2) continue;
                ThreadStart work = delegate ()
                {
                    string resp;
                    try { resp = Handle(parts[0], parts[1], parts.Length > 2 ? parts[2] : ""); }
                    catch (Exception e) { resp = "{\"id\":" + parts[0] + ",\"ok\":false,\"error\":" + Json.Str(e.Message) + "}"; }
                    Ev(resp);
                };
                // Dua daftar yang bisa lama di laptop pelan tidak menahan perintah lain (penjaga jendela, Alt+Tab).
                if (parts[1] == "procs" || parts[1] == "explorers") { var t = new Thread(work); t.IsBackground = true; t.Priority = ThreadPriority.BelowNormal; t.Start(); }
                else work();
            }
            // stdin ditutup = induk sudah tidak peduli → lepas hook, kirim sisa output, lalu keluar.
            blocking = false;
            AppBar.RemoveCurrent();
            outbox.CompleteAdding();
            writerThread.Join(3000);
            Environment.Exit(0);
        });
        reader.IsBackground = true;

        // Thread ini menjawab setiap tombol selama sesi: harus didahulukan walau laptop sedang sibuk.
        try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.AboveNormal; } catch { }
        Thread.CurrentThread.Priority = ThreadPriority.Highest;
        Warm();
        hookThread = Native.GetCurrentThreadId();
        Native.MSG first;
        Native.PeekMessage(out first, IntPtr.Zero, 0, 0, 0); // membuat antrean pesan thread ini sebelum perintah pertama
        Ev("{\"ev\":\"ready\"}");
        reader.Start();
        HookLoop();
        return 0;
    }
}

static class Watchdog
{
    public static int Run(int parentPid, string stateFile, string exe, string args, string cwd, string logFile)
    {
        Log(logFile, "watchdog mulai, mengawasi pid " + parentPid);
        Program.WaitExit(parentPid);
        for (; ; Thread.Sleep(1000))
        {
            bool active = false;
            try { active = File.Exists(stateFile) && File.ReadAllText(stateFile).Replace(" ", "").Contains("\"active\":true"); }
            catch (Exception e) { Log(logFile, "gagal baca state: " + e.Message); active = true; }
            if (!active) { Log(logFile, "induk keluar dan sesi tidak aktif → watchdog selesai"); return 0; }
            Log(logFile, "induk mati saat sesi aktif → menjalankan ulang app");
            Thread.Sleep(1200);
            try
            {
                var psi = new ProcessStartInfo(exe, args);
                psi.UseShellExecute = false;
                if (!string.IsNullOrEmpty(cwd)) psi.WorkingDirectory = cwd;
                psi.EnvironmentVariables["FORTRESS_RELAUNCHED_BY"] = "watchdog";
                Process.Start(psi);
                Log(logFile, "app dijalankan ulang");
            }
            catch (Exception e) { Log(logFile, "gagal menjalankan ulang: " + e.Message); continue; }
            return 0; // app baru akan membuat watchdog baru
        }
    }

    static void Log(string file, string msg)
    {
        if (string.IsNullOrEmpty(file)) return;
        try { File.AppendAllText(file, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff") + " [watchdog] " + msg + Environment.NewLine); } catch { }
    }
}

static class SendKeys
{
    static ushort Vk(string k)
    {
        switch (k.ToLowerInvariant())
        {
            case "alt": return 0x12; case "ctrl": return 0x11; case "shift": return 0x10; case "win": return 0x5B;
            case "tab": return 0x09; case "esc": return 0x1B; case "f4": return 0x73; case "f11": return 0x7A; case "f12": return 0x7B;
            case "space": return 0x20; case "prtsc": return 0x2C;
            case "left": return 0x25; case "up": return 0x26; case "right": return 0x27; case "down": return 0x28;
            default: return (ushort)char.ToUpperInvariant(k[0]);
        }
    }
    public static int Run(string combo)
    {
        string[] keys = combo.Split('+');
        var inputs = new List<Native.INPUT>();
        foreach (var k in keys) inputs.Add(Key(Vk(k), false));
        for (int i = keys.Length - 1; i >= 0; i--) inputs.Add(Key(Vk(keys[i]), true));
        uint sent = Native.SendInput((uint)inputs.Count, inputs.ToArray(), Marshal.SizeOf(typeof(Native.INPUT)));
        Console.WriteLine("{\"sent\":" + sent + "}");
        return 0;
    }
    static Native.INPUT Key(ushort vk, bool up)
    {
        var i = new Native.INPUT();
        i.type = 1;
        i.u.ki.wVk = vk;
        i.u.ki.dwFlags = up ? 2u : 0u;
        return i;
    }
}

static class Program
{
    public static bool Alive(int pid)
    {
        try { var p = Process.GetProcessById(pid); bool alive = !p.HasExited; p.Dispose(); return alive; }
        catch { return false; }
    }

    /// Tidur sampai proses itu berakhir: tanpa CPU sama sekali, dan tidak tertipu pid yang dipakai ulang proses lain.
    public static void WaitExit(int pid)
    {
        IntPtr h = Native.OpenProcess(Native.SYNCHRONIZE, false, (uint)pid);
        if (h != IntPtr.Zero)
        {
            uint r = Native.WaitForSingleObject(h, Native.INFINITE);
            Native.CloseHandle(h);
            if (r == 0) return;
        }
        while (Alive(pid)) Thread.Sleep(1000);
    }

    static string Opt(string[] a, string name)
    {
        for (int i = 0; i < a.Length - 1; i++) if (a[i] == name) return a[i + 1];
        return null;
    }

    static int Main(string[] args)
    {
        if (args.Length == 0) { Console.Error.WriteLine("usage: agent|watchdog|taskbar|sendkeys|windows"); return 2; }
        // Per-monitor DPI aware: koordinat jendela dalam piksel fisik (sama dengan screen.dipToScreenRect di Electron).
        try { Native.SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        switch (args[0])
        {
            case "agent":
                return Agent.Run(int.Parse(Opt(args, "--parent") ?? "0"));
            case "watchdog":
                {
                    string b64 = Opt(args, "--argsb64") ?? "";
                    string argStr = b64.Length > 0 ? Encoding.UTF8.GetString(Convert.FromBase64String(b64)) : "";
                    return Watchdog.Run(int.Parse(Opt(args, "--parent")), Opt(args, "--state"), Opt(args, "--exe"), argStr, Opt(args, "--cwd"), Opt(args, "--log"));
                }
            case "taskbar":
                {
                    string a = args.Length > 1 ? args[1] : "status";
                    if (a == "show" || a == "hide") WinApi.SetTaskbar(a == "show");
                    Console.WriteLine("{\"visible\":" + (WinApi.TaskbarVisible() ? "true" : "false") + "}");
                    return 0;
                }
            case "appbar-off":
                if (args.Length > 1) AppBar.Remove(new IntPtr(long.Parse(args[1])));
                return 0;
            case "sendkeys":
                return SendKeys.Run(args[1]);
            case "windows":
                Console.OutputEncoding = new UTF8Encoding(false);
                Console.WriteLine(WinApi.WindowsJson());
                return 0;
            case "explorers":
                Console.OutputEncoding = new UTF8Encoding(false);
                Console.WriteLine(WinApi.ExplorersJson());
                return 0;
        }
        return 2;
    }
}
