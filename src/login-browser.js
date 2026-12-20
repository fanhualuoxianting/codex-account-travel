const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
function definitions(env = process.env, platform = process.platform, home = os.homedir()) {
  if (platform === 'darwin') {
    const support = path.join(home, 'Library', 'Application Support');
    return [
      { id: 'chrome', name: 'Chrome', root: path.join(support, 'Google', 'Chrome'), candidates: [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        path.join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome')] },
      { id: 'edge', name: 'Edge', root: path.join(support, 'Microsoft Edge'), candidates: [
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        path.join(home, 'Applications', 'Microsoft Edge.app', 'Contents', 'MacOS', 'Microsoft Edge')] },
    ];
  }
  const local = env.LOCALAPPDATA || '';
  return [
    { id: 'chrome', name: 'Chrome', root: path.join(local, 'Google', 'Chrome', 'User Data'),
      candidates: [path.join(env.PROGRAMFILES || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(env['PROGRAMFILES(X86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe')] },
    { id: 'edge', name: 'Edge', root: path.join(local, 'Microsoft', 'Edge', 'User Data'),
      candidates: [path.join(env['PROGRAMFILES(X86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(env.PROGRAMFILES || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')] },
  ];
}
async function listBrowserProfiles() {
  const profiles = [{ id: 'default', label: '默认浏览器' }];
  for (const browser of definitions()) {
    if (!browser.candidates.some(p => fsSync.existsSync(p))) continue;
    try {
      const state = JSON.parse(await fs.readFile(path.join(browser.root, 'Local State'), 'utf8'));
      for (const [directory, profile] of Object.entries(state.profile?.info_cache || {})) {
        if (!/^(Default|Profile \d+)$/.test(directory)) continue;
        profiles.push({ id: `${browser.id}:${directory}`, label: `${browser.name} · ${profile.name || directory}` });
      }
    } catch { /* Missing browser metadata is optional. Never read cookies. */ }
  }
  return profiles;
}
async function openLoginInBrowser(url, choice, fallback) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !['auth.openai.com', 'chatgpt.com'].includes(parsed.hostname)) throw new Error('登录地址不是官方域名。');
  if (!choice || choice === 'default') return fallback(parsed.href);
  const profile = (await listBrowserProfiles()).find(item => item.id === choice);
  if (!profile) throw new Error('所选浏览器配置不存在，请重新选择。');
  const [id, directory] = choice.split(':');
  const definition = definitions().find(item => item.id === id);
  const executable = definition.candidates.find(p => fsSync.existsSync(p));
  await new Promise((resolve, reject) => {
    const child = spawn(executable, [`--profile-directory=${directory}`, '--new-window', parsed.href],
      { detached: true, stdio: 'ignore', windowsHide: false });
    child.once('error', () => reject(new Error('无法打开所选浏览器配置。')));
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}
module.exports = { listBrowserProfiles, openLoginInBrowser, definitions };
