const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');

const util = {};
const utilSource = fs.readFileSync(path.resolve(__dirname, '../app/libs/util.js'), 'utf8');
vm.runInNewContext(utilSource.match(/exports\.calSize = function \(size, unit\) \{[\s\S]*?\n};/)[0], { exports: util });

const siteDir = path.resolve(__dirname, '../app/libs/site');
function load (filename) {
  const mod = { exports: {} };
  const realRequire = createRequire(filename);
  const requireSite = name => name === '../util' ? util : realRequire(name);
  vm.runInThisContext('(function(require,module,exports,__dirname){' + fs.readFileSync(filename, 'utf8') + '\n})', { filename })(
    requireSite, mod, mod.exports, path.dirname(filename));
  return mod.exports;
}
const Site = load(path.join(siteDir, 'Cola.js'));
const base = 'https://www.colapt.com/';
const siteName = 'Cola';

const validStats = {
  billed_downloaded_bytes: '0',
  billed_uploaded_bytes: '12138419233511',
  class_name: '迷你罐',
  completions: 3558,
  leeching: 11,
  ratio: null,
  raw_downloaded_bytes: '43109874571783',
  raw_uploaded_bytes: '12638570368799',
  seeding: 937,
  seeding_bytes: '10155034407794',
  user: { id: 826649, username: 'suifeng', avatar_url: null }
};
const expected = {
  username: 'suifeng',
  uid: 826649,
  upload: 12138419233511,
  download: 0,
  seeding: 937,
  leeching: 11,
  seedingSize: 10155034407794
};

async function getInfo (body, url) {
  const calls = [];
  const result = await Site.prototype.getInfo.call({
    site: siteName,
    index: base,
    _getDocument: async (u, origin, expire) => {
      calls.push({ url: u, origin, expire });
      if (url && u !== url) throw new Error('unexpected url: ' + u);
      if (body instanceof Error) throw body;
      return body;
    }
  });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, `${base}api/v1/me/stats`);
  assert.strictEqual(calls[0].origin, true);
  return result;
}

(async () => {
  let failures = 0;
  const test = async (name, fn) => {
    try { await fn(); console.log(`PASS ${name}`); } catch (e) { failures++; console.error(`FAIL ${name}`); console.error(e); }
  };

  await test('站点身份和图标', async () => {
    const site = new Site();
    assert.strictEqual(site.name, siteName);
    assert.strictEqual(site.url, base);
    const icon = fs.readFileSync(path.resolve(__dirname, `../webui/public/assets/icons/${siteName}.ico`));
    assert.strictEqual(icon.readUInt16LE(2), 1);
    assert.strictEqual(icon.readUInt16LE(4), 1);
    assert.strictEqual(icon[6], 32);
    assert.strictEqual(icon[7], 32);
  });

  await test('解析真实接口响应', async () => {
    assert.deepStrictEqual(await getInfo(JSON.stringify(validStats)), expected);
  });

  await test('忽略无关字段并接受零值', async () => {
    const stats = {
      ...validStats,
      billed_uploaded_bytes: '0',
      billed_downloaded_bytes: '0',
      seeding: 0,
      leeching: 0,
      seeding_bytes: '0'
    };
    assert.deepStrictEqual(await getInfo(JSON.stringify(stats)), {
      ...expected, upload: 0, download: 0, seeding: 0, leeching: 0, seedingSize: 0
    });
  });

  await test('拒绝非法响应而不是返回零', async () => {
    const siteError = e => e.message.includes(siteName);
    for (const body of [
      '', '<h1>Forbidden</h1>', '{}', 'null', '[]', 'not json',
      JSON.stringify({ ...validStats, user: undefined }),
      JSON.stringify({ ...validStats, user: { id: 0, username: 'suifeng' } }),
      JSON.stringify({ ...validStats, user: { id: 826649, username: '' } }),
      JSON.stringify({ ...validStats, billed_uploaded_bytes: '-1' }),
      JSON.stringify({ ...validStats, billed_uploaded_bytes: 'NaN' }),
      JSON.stringify({ ...validStats, billed_uploaded_bytes: '1,2' }),
      JSON.stringify({ ...validStats, seeding: '1.5' }),
      JSON.stringify({ ...validStats, leeching: null }),
      JSON.stringify({ ...validStats, seeding_bytes: '99999999999999999999999999999' })
    ]) await assert.rejects(() => getInfo(body), siteError);
    await assert.rejects(() => getInfo(new Error('request timed out')), /request timed out/);
  });

  if (failures) process.exitCode = 1;
})();
