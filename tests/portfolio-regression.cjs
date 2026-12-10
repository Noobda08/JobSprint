const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
test('signing configuration is external and B2B remains disabled', () => {
  const config = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.equal(config.env.ENABLE_B2B_ADMIN, 'false');
  assert.equal(config.env.ENABLE_B2B_INSTITUTES, 'false');
  assert.equal(Object.hasOwn(config.env, 'INSTITUTES_JWT_SECRET'), false);
});
test('operator helper is outside the static web root', () => {
  assert.equal(fs.existsSync('public/scripts/bootstrap-creator.js'), false);
  assert.equal(fs.existsSync('scripts/bootstrap-creator.js'), true);
  assert.equal(fs.existsSync(path.resolve('scripts', '../lib/_supabase.js')), true);
});
test('serverless source parses without contacting services', () => {
  for (const dir of ['api', 'lib']) {
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.js')) continue;
      new Function(fs.readFileSync(path.join(dir, entry), 'utf8'));
    }
  }
});
