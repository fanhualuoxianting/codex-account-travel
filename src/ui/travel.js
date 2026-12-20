'use strict';
const api = window.codexAuth;
const $ = id => document.getElementById(id);
let state = null, busy = false, selected = new Set();
function mask(email) { return String(email || '').replace(/^(.{1,2})[^@]*(@.*)$/, '$1***$2'); }
function report(text) { $('status').textContent = text; }
async function action(fn) {
  if (busy) return;
  busy = true;
  document.querySelector('main').classList.add('busy');
  try { await fn(); await refresh(); } catch (error) { report(String(error.message || error).replace(/^Error invoking remote method '[^']+': Error: /, '')); }
  finally { busy = false; document.querySelector('main').classList.remove('busy'); }
}
function badge(text, kind = '') { const span = document.createElement('span'); span.className = 'badge ' + kind; span.textContent = text; return span; }
function selectionInfo() { $('selected-count').textContent = `已选 ${selected.size} 个`; $('export-selected').disabled = !selected.size; }
function render() {
  const reveal = $('show-email').checked;
  const current = state.current;
  $('current').textContent = current?.email ? (reveal ? current.email : mask(current.email)) : '尚无可保存的 Codex 订阅登录';
  $('count').textContent = state.accounts.length;
  const needle = $('search').value.toLowerCase();
  $('accounts').replaceChildren();
  const filtered = state.accounts.filter(a => `${a.displayName} ${a.email}`.toLowerCase().includes(needle));
  $('empty').hidden = state.accounts.length > 0;
  for (const account of filtered) {
    const row = document.createElement('div'); row.className = 'row';
    const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selected.has(account.id); check.setAttribute('aria-label', `选择 ${account.displayName}`);
    check.onchange = () => { if (check.checked) selected.add(account.id); else selected.delete(account.id); selectionInfo(); };
    const identity = document.createElement('div'); identity.className = 'identity';
    const name = document.createElement('div'); name.className = 'name'; name.textContent = account.displayName || '未命名账号';
    const email = document.createElement('div'); email.className = 'email'; email.textContent = reveal ? account.email : mask(account.email);
    const meta = document.createElement('div'); meta.className = 'meta'; meta.append(badge((account.planType || '订阅').toUpperCase()));
    if (account.isActive) meta.append(badge('凭据当前账号', 'active'));
    if (account.needsReauth) meta.append(badge('需重新授权', 'warn'));
    else if (account.accessTokenExpired) meta.append(badge('访问令牌过期 · 刷新状态待验证', 'warn'));
    identity.append(name, email, meta);
    const rename = document.createElement('button'); rename.className = 'quiet'; rename.textContent = '备注';
    rename.onclick = async () => { const value = await askRename(account.displayName); if (value?.trim()) action(async () => { await api.updateAccount(account.id, {displayName: value.trim()}); report('账号备注已保存。'); }); };
    const button = document.createElement('button'); button.className = 'switch'; button.textContent = account.isActive ? '已在使用' : '切换'; button.disabled = account.isActive;
    button.onclick = async () => { if (await askSwitch(account)) action(async () => { report('正在切换，请等待官方客户端重新打开…'); await api.switchAccount(account.id, {restartCodex: true}); report('凭据已更新，并已提交重启；桌面身份尚未确认。请核对官方客户端左下角邮箱。'); }); };
    row.append(check, identity, rename, button); $('accounts').append(row);
  }
  const login = state.accountLogin || {};
  $('login-status').textContent = login.state === 'idle' ? '' : login.message || '';
  $('reopen').hidden = !login.canOpen; $('cancel-login').hidden = !login.canCancel;
  $('login').disabled = !!login.canCancel || login.state === 'importing';
  selectionInfo();
}
async function refresh() {
  if (api.getSavedState) {
    state = await api.getSavedState();
    selected = new Set([...selected].filter(id => state.accounts.some(a => a.id === id)));
    render();
  }
  try {
    state = await api.getState();
    selected = new Set([...selected].filter(id => state.accounts.some(a => a.id === id)));
    render();
  } catch (error) {
    if (!state) throw error;
    report(`已显示本机保存的 ${state.accounts.length} 个账号；当前登录状态暂时无法更新。`);
  }
}
function askPassword(mode, detail) {
  return new Promise(resolve => {
    $('password-title').textContent = mode === 'export' ? '设置迁移密码' : '输入迁移密码';
    $('password-detail').textContent = detail;
    $('password').value = ''; $('password-confirm').value = ''; $('password-error').textContent = '';
    $('confirm-label').hidden = mode !== 'export';
    let settled = false;
    function done(value) { if (settled) return; settled = true; $('password').value = ''; $('password-confirm').value = ''; $('password-dialog').close(); resolve(value); }
    $('password-form').onsubmit = event => {
      event.preventDefault(); const secret = $('password').value;
      if (secret.length < 8) { $('password-error').textContent = '至少输入 8 个字符。'; return; }
      if (mode === 'export' && secret !== $('password-confirm').value) { $('password-error').textContent = '两次密码不同。'; return; }
      done(secret);
    };
    $('password-cancel').onclick = () => done(null);
    $('password-dialog').oncancel = event => { event.preventDefault(); done(null); };
    $('password-dialog').showModal(); $('password').focus();
  });
}
function askRename(value) {
  return new Promise(resolve => {
    $('rename-value').value = value || '';
    let settled = false;
    function done(result) { if (settled) return; settled = true; $('rename-dialog').close(); resolve(result); }
    $('rename-form').onsubmit = event => { event.preventDefault(); if ($('rename-value').value.trim()) done($('rename-value').value.trim()); };
    $('rename-cancel').onclick = () => done(null);
    $('rename-dialog').oncancel = event => { event.preventDefault(); done(null); };
    $('rename-dialog').showModal(); $('rename-value').focus();
  });
}
function askSwitch(account) {
  return new Promise(resolve => {
    $('switch-detail').textContent = '目标账号：' + account.displayName;
    let settled = false;
    function done(value) { if (settled) return; settled = true; $('switch-dialog').close(); resolve(value); }
    $('switch-form').onsubmit = event => { event.preventDefault(); done(true); };
    $('switch-cancel').onclick = () => done(false);
    $('switch-dialog').oncancel = event => { event.preventDefault(); done(false); };
    $('switch-dialog').showModal();
  });
}
$('save-current').onclick = () => action(async () => { await api.importCurrent($('label').value.trim()); $('label').value = ''; report('当前登录已加密保存；没有切换客户端。'); });
$('login').onclick = () => action(async () => { await api.loginAccount($('label').value.trim(), $('browser').value); report('已发起官方授权。浏览器中选择对应账号，完成后自动保存。'); });
$('reopen').onclick = () => action(() => api.openAccountLogin());
$('cancel-login').onclick = () => action(async () => { await api.cancelAccountLogin(); report('已取消授权。'); });
$('refresh').onclick = () => action(async () => { report('已刷新本机账号状态。'); });
$('search').oninput = () => { if (state) render(); };
$('show-email').onchange = () => { if (state) render(); };
$('select-all').onclick = () => { if (selected.size === state.accounts.length) selected.clear(); else state.accounts.forEach(a => selected.add(a.id)); render(); };
$('export-selected').onclick = async () => {
  if (busy || !selected.size) return;
  const ids = [...selected]; const password = await askPassword('export', `把选中的 ${ids.length} 个账号放进一个加密迁移包。迁移密码与 OpenAI 密码无关，请另行保存。`);
  if (password === null) return;
  await action(async () => { const result = await api.exportTravel(password, ids); report(result.canceled ? '已取消导出。' : `已导出 ${result.count} 个账号。到其他电脑导入此文件，然后切换账号。`); });
};
$('import').onclick = async () => {
  if (busy) return;
  let choice;
  await action(async () => { choice = await api.selectPortable(); });
  if (!choice || choice.canceled) return;
  const password = await askPassword('import', `已选择 ${choice.count} 个迁移文件。导入会加密保存在本机，不会自动切换当前账号。`);
  if (password === null) { await api.cancelPortable(choice.selectionId); report('已取消导入。'); return; }
  await action(async () => { const result = await api.importPortable(password, choice.selectionId); report(result.canceled ? '已取消导入。' : `已导入 ${result.importedCount} 个账号，跳过 ${result.skippedCount} 个当前账号。选择账号切换即可。`); });
};
$('data-dir').onclick = () => action(() => api.openPath(state.storeRoot));
$('browser').onchange = () => localStorage.setItem('travel-browser-profile', $('browser').value);
api.onStateChanged(() => refresh().catch(() => {}));
(async () => {
  if (api.getVersion) api.getVersion().then(version => { $('app-version').textContent = 'v' + version; }).catch(() => {});
  await refresh();
  report(`已读取本机保存的 ${state.accounts.length} 个账号。`);
  try {
    const profiles = await api.getBrowserProfiles();
    $('browser').replaceChildren();
    for (const profile of profiles) { const option = document.createElement('option'); option.value = profile.id; option.textContent = profile.label; $('browser').append(option); }
    const saved = localStorage.getItem('travel-browser-profile');
    if (profiles.some(p => p.id === saved)) $('browser').value = saved;
  } catch { report(`已显示 ${state.accounts.length} 个账号；浏览器配置暂时不可读，可继续切号或迁移。`); }
})().catch(() => report('无法初始化，请检查官方 Codex 的安装和本机凭据存储。'));
