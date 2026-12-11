# HIFINI 每日签到

脚本使用 Node.js 自带的 `fetch`。每次运行先检查右上角的签到状态。页面显示「已签」时直接退出，显示「签到」时提交一次，然后重新读取页面确认结果。签到接口和状态页都在 [HIFINI 签到页](https://hifini.com.cn/sg_sign.htm)。

## 获取 Cookie

1. 用已登录的 Chrome 打开签到页，打开开发者工具的「网络」面板后刷新。
2. 选中类型为 `document` 的 `sg_sign.htm` 请求，在「请求标头」中复制完整的 `Cookie` 值，填入 `HIFINI_COOKIE`。同一请求中的 `User-Agent` 值可以填入 `HIFINI_USER_AGENT`。
3. 若脚本提示浏览器验证或会话失效，先在浏览器打开签到页，确认能看到签到状态，再复制新的请求标头。Cookie 相当于登录凭据，请存放在本地 `.env` 或青龙环境变量中。

## 本地运行

使用 Node.js 20.6 或更新版本。在仓库根目录的 `.env` 中加入以下配置，将示例值替换成浏览器复制的值。

```dotenv
HIFINI_COOKIE='完整的 Cookie 值'
HIFINI_USER_AGENT='请求标头中的 User-Agent 值'
```

```bash
node --env-file=.env hifini-signin.js
```

## 青龙运行

将 `hifini-signin.js` 放入青龙脚本目录，在面板中添加同名环境变量。任务命令为 `task hifini-signin.js`，例如用 `10 8 * * *` 每天按面板时区运行一次。
