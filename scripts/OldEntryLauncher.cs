using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
class OldEntryLauncher {
  [STAThread]
  static void Main() {
    const string program = @"D:\codex\账号随行\Codex Account Travel.exe";
    try {
      if (!File.Exists(program)) throw new FileNotFoundException("找不到固定位置的新版，请打开 D:\\codex\\账号随行。");
      Process.Start(new ProcessStartInfo(program) { UseShellExecute = false });
    } catch (Exception e) { MessageBox.Show(e.Message, "账号随行", MessageBoxButtons.OK, MessageBoxIcon.Error); }
  }
}
