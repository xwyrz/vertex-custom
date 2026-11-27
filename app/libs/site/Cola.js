const util = require('../util');

const SITE_NAME = 'Cola';

function parseBytes (value, field) {
  if (value === null || value === undefined || !/^\d+$/.test(String(value).trim())) {
    throw new Error(`${SITE_NAME} 无法解析${field}，请检查站点接口响应`);
  }
  const bytes = Number(value);
  if (!Number.isSafeInteger(bytes)) throw new Error(`${SITE_NAME} ${field}数值无效`);
  return bytes;
}

class Site {
  constructor () {
    this.name = 'Cola';
    this.url = 'https://www.colapt.com/';
  }

  async getInfo () {
    const statsUrl = `${this.index}api/v1/me/stats`;
    const body = await this._getDocument(statsUrl, true, 10);
    let stats;
    try {
      stats = JSON.parse(body);
    } catch (e) {
      throw new Error(`${SITE_NAME} 站点统计接口响应不是有效 JSON，请检查登录状态`);
    }
    if (!stats || typeof stats !== 'object') {
      throw new Error(`${SITE_NAME} 站点统计接口响应为空，请检查登录状态`);
    }

    const user = stats.user || {};
    const username = typeof user.username === 'string' ? user.username.trim() : '';
    const uid = Number(user.id);
    if (!username || !Number.isSafeInteger(uid) || uid <= 0) {
      throw new Error(`${SITE_NAME} 缺少用户信息，请检查登录状态或站点接口响应`);
    }

    const info = {
      username,
      uid,
      upload: parseBytes(stats.billed_uploaded_bytes, '上传量'),
      download: parseBytes(stats.billed_downloaded_bytes, '下载量'),
      seeding: parseBytes(stats.seeding, '做种数量'),
      leeching: parseBytes(stats.leeching, '下载数量'),
      seedingSize: parseBytes(stats.seeding_bytes, '做种体积')
    };
    return info;
  }
}

module.exports = Site;
