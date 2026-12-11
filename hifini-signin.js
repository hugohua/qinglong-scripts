#!/usr/bin/env node
'use strict';

const SIGN_URL = 'https://hifini.com.cn/sg_sign.htm';
const SIGN_SCRIPT = /<script\b[^>]*>\s*var\s+sg_sign\s*=\s*\$\(\s*['"]#sg_sign['"]\s*\)\s*;([\s\S]*?)<\/script\s*>/i;
const SIGN_STATUS = /\bvar\s+s1\s*=\s*(['"])(已签|签到)\1\s*;/;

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
    throw new Error('站点返回了浏览器验证页。请重新复制签到页请求的完整 Cookie 和 User-Agent。');
  }
  if (response.status === 401 || response.headers.get('location')?.includes('user-login.htm')) {
    throw new Error('登录会话已失效，请登录后更新 HIFINI_COOKIE。');
  }
  if (!response.ok) {
    throw new Error(`${action}失败（HTTP ${response.status}）。`);
  }
  return body;
}

async function getSignStatus(headers) {
  const html = await request('GET', headers);
  const script = SIGN_SCRIPT.exec(html)?.[1] ?? '';
  const status = SIGN_STATUS.exec(script)?.[2];
  if (!status) {
    throw new Error('找不到签到状态。请确认 Cookie 有效，且浏览器的签到页能正常显示。');
  }
  return status;
}

async function main() {
  const cookie = process.env.HIFINI_COOKIE?.trim().replace(/^cookie:\s*/i, '');
  if (!cookie || !cookie.includes('=') || /[^\x20-\x7E]/.test(cookie)) {
    throw new Error('请将已登录签到页请求的完整 Cookie 配置到 HIFINI_COOKIE。');
  }

  const headers = { Cookie: cookie };
  const userAgent = process.env.HIFINI_USER_AGENT?.trim();
  if (userAgent) {
    headers['User-Agent'] = userAgent;
  }

  if (await getSignStatus(headers) === '已签') {
    console.log('HIFINI 今日已签到，跳过。');
    return;
  }

  // 提交超时也可能已经签到，复查页面即可确认，避免再次提交。
  const postError = await request('POST', headers).then(() => null, (error) => error);
  if (await getSignStatus(headers) === '已签') {
    console.log('HIFINI 签到成功，页面已显示「已签」。');
    return;
  }
  throw postError ?? new Error('提交后页面仍显示「签到」，未确认成功。');
}

main().catch((error) => {
  console.error(`HIFINI 签到失败：${error.message}`);
  process.exitCode = 1;
});
