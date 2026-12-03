const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cron = require('node-cron');

// Load Site.js with stubbed dependencies so no Redis/DB work is performed.
const siteFile = path.resolve(__dirname, '../app/common/Site.js');
const source = fs.readFileSync(siteFile, 'utf8');
const jobs = [];
const logs = [];
const fakeCron = {
  validate: cron.validate,
  schedule: (expression, fn) => {
    const job = { expression, fn, stopped: false, stop () { this.stopped = true; } };
    jobs.push(job);
    return job;
  }
};
const sandbox = {
  require: name => {
    if (name === 'node-cron') return fakeCron;
    if (name === '../libs/logger') return { error: (...a) => logs.push(['error', ...a]), info: (...a) => logs.push(['info', ...a]) };
    if (name === '../libs/util') return { getRecord: async () => ({}) };
    if (name === '../libs/redis') return { get: async () => null, setWithExpire: async () => {} };
    return require(name);
  },
  module: { exports: {} },
  exports: {},
  __dirname: path.dirname(siteFile),
  global: { SITE: { getInfoWrapper: {}, searchTorrentWrapper: {}, getDownloadLinkWrapper: {}, torrentDownloadLinkMap: {}, siteUrlMap: {}, siteIdMap: {} }, runningSite: {} },
  console
};
sandbox.exports = sandbox.module.exports;
vm.runInNewContext('(function(require,module,exports,__dirname,global){' + source + '\n})', sandbox)(
  sandbox.require, sandbox.module, sandbox.exports, sandbox.__dirname, sandbox.global);
const Site = sandbox.module.exports;

async function test (name, fn) {
  try { await fn(); console.log('PASS', name); } catch (e) { console.error('FAIL', name, '\n', e.stack); process.exitCode = 1; }
}

(async () => {
  await test('cron is scheduled at construction', async () => {
    jobs.length = 0;
    const site = new Site({ name: 'Demo', cron: '*/30 * * * *' });
    assert.strictEqual(jobs.length, 1);
    assert.strictEqual(jobs[0].expression, '*/30 * * * *');
    assert.strictEqual(site.cron, '*/30 * * * *');
  });

  await test('updateCron stops the old job and schedules the new one', async () => {
    jobs.length = 0;
    const site = new Site({ name: 'Demo', cron: '0 */4 * * *' });
    const old = jobs[0];
    site.updateCron('*/10 * * * *');
    assert.strictEqual(old.stopped, true);
    assert.strictEqual(jobs.length, 2);
    assert.strictEqual(jobs[1].expression, '*/10 * * * *');
    assert.strictEqual(site.cron, '*/10 * * * *');
    assert.strictEqual(site.refreshJob, jobs[1]);
  });

  await test('invalid expression is rejected without disturbing the active job', async () => {
    jobs.length = 0;
    const site = new Site({ name: 'Demo', cron: '*/30 * * * *' });
    const active = site.refreshJob;
    assert.throws(() => site.updateCron('*/30* * * *'), /表达式无效/);
    assert.strictEqual(active.stopped, false);
    assert.strictEqual(site.refreshJob, active);
    assert.strictEqual(jobs.length, 1);
  });

  await test('invalid stored cron at construction logs an error and starts no job', async () => {
    jobs.length = 0;
    logs.length = 0;
    const site = new Site({ name: 'Demo', cron: '*/30* * * *' });
    assert.strictEqual(jobs.length, 0);
    assert.strictEqual(site.refreshJob, undefined);
    assert.ok(logs.some(l => l[0] === 'error' && l.slice(1).some(v => String(v).includes('表达式无效'))));
  });
})();
