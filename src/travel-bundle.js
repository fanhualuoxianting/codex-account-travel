// Local derivative of CodexAuth Switch. The outer encryption is upstream's
// scrypt + AES-256-GCM format; no credentials are sent over the network.
const { encryptPortableCredentials, decryptPortableCredentials } = require('./portable-credentials');
const KIND = 'codex-travel-accounts';
const MAX_ACCOUNTS = 100;
function validateItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ACCOUNTS) throw new Error('迁移包须包含 1～100 个账号。');
  return items.map(item => {
    if (!item || typeof item.auth !== 'string' || !item.auth || typeof item.displayName !== 'string' || item.displayName.length > 200) {
      throw new Error('迁移包中的账号格式无效。');
    }
    return { auth: item.auth, displayName: item.displayName };
  });
}
async function encryptTravelBundle(items, password) {
  const accounts = validateItems(items);
  const auth = JSON.stringify({ kind: KIND, version: 1, accounts });
  if (Buffer.byteLength(auth) > 256 * 1024) throw new Error('所选账号凭据超过迁移包容量，请分批导出。');
  return encryptPortableCredentials({ auth, displayName: '账号随行迁移包' }, password);
}
async function decryptTravelFile(content, password) {
  const payload = await decryptPortableCredentials(content, password);
  let nested;
  try { nested = JSON.parse(payload.auth); } catch { throw new Error('账号凭据不是有效的 JSON。'); }
  if (nested.kind === KIND) {
    if (nested.version !== 1) throw new Error('不支持此迁移包版本。');
    return validateItems(nested.accounts);
  }
  return validateItems([payload]); // Also accept upstream .codexauth files.
}
module.exports = { encryptTravelBundle, decryptTravelFile, MAX_ACCOUNTS };
