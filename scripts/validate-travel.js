const assert = require('node:assert/strict');
const { encryptTravelBundle, decryptTravelFile } = require('../src/travel-bundle');
const { encryptPortableCredentials } = require('../src/portable-credentials');
const { openLoginInBrowser } = require('../src/login-browser');
async function run() {
  const items = ['A','B'].map(name => ({auth: JSON.stringify({tokens:{access_token:`fixture-${name}`,refresh_token:`fixture-refresh-${name}`}}),displayName:`账号 ${name}`}));
  const password = 'fixture-only-password';
  const encoded = await encryptTravelBundle(items, password);
  assert.deepEqual(await decryptTravelFile(encoded, password), items);
  assert(!encoded.includes('fixture-A') && !encoded.includes('账号 A'));
  await assert.rejects(decryptTravelFile(encoded, 'wrong-fixture-password'));
  const damaged = JSON.parse(encoded);
  const bytes = Buffer.from(damaged.ciphertext,'base64'); bytes[0] ^= 1; damaged.ciphertext=bytes.toString('base64');
  await assert.rejects(decryptTravelFile(JSON.stringify(damaged), password));
  const original = await encryptPortableCredentials(items[0], password);
  assert.deepEqual(await decryptTravelFile(original, password), [items[0]]);
  await assert.rejects(encryptTravelBundle([], password));
  await assert.rejects(encryptTravelBundle(Array(101).fill(items[0]), password));
  await assert.rejects(encryptTravelBundle([{auth:'x'.repeat(256*1024),displayName:'large'}], password));
  await assert.rejects(openLoginInBrowser('https://example.invalid/authorize','default',() => assert.fail('unexpected browser launch')));
  let opened;
  await openLoginInBrowser('https://auth.openai.com/authorize','default', url => {opened=url;});
  assert.equal(opened, 'https://auth.openai.com/authorize');
  console.log('Travel tests passed: multi-account encrypted round-trip, old-format import, wrong-password/tampering rejection, input limits, official browser URL guard. Synthetic credentials only.');
}
run().catch(error => { console.error(error); process.exitCode=1; });
