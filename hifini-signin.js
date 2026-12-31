#!/usr/bin/env node
'use strict';

const SIGN_URL = 'https://www.hifiini.com/sg_sign.htm';
const SIGN_SCRIPT = /<script\b[^>]*>\s*var\s+sg_sign\s*=\s*\$\(\s*['"]#sg_sign['"]\s*\)\s*;([\s\S]*?)<\/script\s*>/i;
const SIGN_STATUS = /\bvar\s+s1\s*=\s*(['"])(已签|签到)\1\s*;/;
const SIGNED = 'HiFiNi 签到成功，页面已显示「已签」。';
const SKIPPED = 'HiFiNi 今日已签到，跳过。';
const LOGIN_REQUIRED = '请登录 www.hifiini.com 后更新 HIFIINI_COOKIE。';

class BrowserVerificationError extends Error {}

async function request(method, headers) {
  const isPost = method === 'POST';
  const action = isPost ? '提交签到' : '读取签到页';
  const requestHeaders = isPost ? {
    ...headers,
    Accept: 'application/json, text/javascript, */*; q=0.01',
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    'X-Requested-With': 'XMLHttpRequest',
    Origin: new URL(SIGN_URL).origin,
    Referer: SIGN_URL,
  } : headers;

  let response;
  let body;
  try {
    response = await fetch(SIGN_URL, {
      method,
      headers: requestHeaders,
      body: isPost ? '' : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    body = await response.text();
  } catch (error) {
    const reason = error.name === 'TimeoutError' ? '请求超时' : '请求失败';
    throw new Error(`${action}${reason}。`);
  }

  if (body.includes('/_guard/auto.js')) {
    throw new BrowserVerificationError('站点返回了浏览器验证页。');
  }
  if (response.status === 401 || response.headers.get('location')?.includes('user-login.htm')) {
    throw new Error(LOGIN_REQUIRED);
  }
  if (!response.ok) {
    throw new Error(`${action}失败（HTTP ${response.status}）。`);
  }
  return body;
}

async function getSignStatus(headers) {
  const html = await request('GET', headers);
  // 新站游客也能看到「签到」按钮，先检查导航栏的登录链接。
  if (/<a\b[^>]*\shref\s*=\s*['"]user-login\.htm['"]/i.test(html)) {
    throw new Error(LOGIN_REQUIRED);
  }
  const script = SIGN_SCRIPT.exec(html)?.[1] ?? '';
  const status = SIGN_STATUS.exec(script)?.[2];
  if (!status) {
    throw new Error('找不到签到状态。请确认 Cookie 有效，且浏览器的签到页能正常显示。');
  }
  return status;
}

async function runInBrowser(cookie, allowSubmit) {
  let chromium;
  try {
    ({ chromium } = require('playwright-core'));
  } catch {
    throw new Error('浏览器模式需要安装 Node.js 依赖 playwright-core。');
  }

  const executablePath = process.env.HIFIINI_BROWSER_EXECUTABLE_PATH?.trim()
    || process.env.HIFINI_BROWSER_EXECUTABLE_PATH?.trim() || '/usr/bin/chromium';
  const browser = await chromium.launch({ executablePath, timeout: 15_000 }).catch(() => {
    throw new Error('Chromium 启动失败，请检查 HIFIINI_BROWSER_EXECUTABLE_PATH 和浏览器依赖。');
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
    const cookies = cookie.split(';').flatMap((part) => {
      const separator = part.indexOf('=');
      const name = part.slice(0, separator).trim();
      if (separator < 1 || !name) return [];
      return [{ name, value: part.slice(separator + 1).trim(), url: new URL(SIGN_URL).origin }];
    });
    await context.addCookies(cookies).catch(() => {
      throw new Error('Chromium 无法导入 Cookie，请检查 HIFIINI_COOKIE 的格式。');
    });

    const page = await context.newPage();
    await page.goto(SIGN_URL, { waitUntil: 'commit', timeout: 15_000 }).catch(() => {
      throw new Error('Chromium 无法打开签到页，请检查运行机器的网络。');
    });
    const label = page.locator('#sg_sign #sign');
    const ready = label.filter({ hasText: /^\s*(已签|签到)\s*$/ });
    const signed = label.filter({ hasText: /^\s*已签\s*$/ });
    const login = page.locator('a[href="user-login.htm"]:visible').first();
    await ready.or(login).first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {
      throw new Error('Chromium 未能读取签到状态，请在浏览器里检查站点验证和登录状态。');
    });
    if (await login.isVisible()) {
      throw new Error(LOGIN_REQUIRED);
    }
    const status = (await ready.innerText({ timeout: 5_000 })).trim();
    if (status === '已签' || !allowSubmit) {
      return { status, submitted: false };
    }

    try {
      await label.filter({ hasText: /^\s*签到\s*$/ }).click({ timeout: 5_000 });
      await signed.waitFor({ state: 'visible', timeout: 20_000 });
    } catch {
      throw new Error('浏览器操作后未能确认签到结果，请检查签到页面。');
    }
    return { status: '已签', submitted: true };
  } finally {
    await browser.close();
  }
}

async function main() {
  const cookie = process.env.HIFIINI_COOKIE?.trim().replace(/^cookie:\s*/i, '');
  if (!cookie || !cookie.includes('=') || /[^\x20-\x7E]/.test(cookie)) {
    throw new Error('请将 www.hifiini.com 签到页的完整 Cookie 配置到 HIFIINI_COOKIE。');
  }

  const headers = { Cookie: cookie };
  const userAgent = process.env.HIFIINI_USER_AGENT?.trim() || process.env.HIFINI_USER_AGENT?.trim();
  if (userAgent) {
    headers['User-Agent'] = userAgent;
  }

  let postAttempted = false;
  try {
    if (await getSignStatus(headers) === '已签') {
      console.log(SKIPPED);
      return;
    }

    postAttempted = true;
    const postError = await request('POST', headers).then(() => null, (error) => error);
    if (await getSignStatus(headers) === '已签') {
      console.log(SIGNED);
      return;
    }
    throw postError ?? new Error('提交后页面仍显示「签到」，未确认成功。');
  } catch (error) {
    if (!(error instanceof BrowserVerificationError)) throw error;
  }

  console.log('HiFiNi 直连遇到站点验证，切换到 Chromium。');
  // 直连已经尝试提交时，浏览器只复查，避免再次提交。
  const { status, submitted } = await runInBrowser(cookie, !postAttempted);
  if (status !== '已签') {
    throw new Error('提交后浏览器仍显示「签到」，未确认成功。');
  }
  console.log(postAttempted || submitted ? SIGNED : SKIPPED);
}

main().catch((error) => {
  console.error(`HiFiNi 签到失败：${error.message}`);
  process.exitCode = 1;
});
