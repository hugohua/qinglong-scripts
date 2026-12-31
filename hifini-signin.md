# HiFiNi 音乐磁场每日签到

从旧站迁移时，在 [www.hifiini.com 签到页](https://www.hifiini.com/sg_sign.htm) 登录并获取新 Cookie，填入 `HIFIINI_COOKIE`。原青龙任务可以继续运行 `hifini-signin.js`，原有的 User-Agent 和浏览器路径配置也可以沿用。

脚本先尝试带 Cookie 直连。遇到站点验证页时，改用 Chromium 打开网页。页面显示「已签」时直接退出，显示「签到」时提交一次，然后复查结果。直连已尝试提交时，Chromium 只复查页面。

## 获取 Cookie

1. 用已登录的 Chrome 打开签到页，打开开发者工具的「网络」面板后刷新。
2. 选中类型为 `document` 的 `sg_sign.htm` 请求，在「请求标头」中复制完整的 `Cookie` 值，填入 `HIFIINI_COOKIE`。同一请求中的 `User-Agent` 值可以填入 `HIFIINI_USER_AGENT`。
3. 若脚本提示会话失效，登录后重新复制请求标头。Cookie 相当于登录凭据，请存放在本地 `.env` 或青龙环境变量中。

## 本地运行

使用 Node.js 20.6 或更新版本。在仓库根目录的 `.env` 中加入以下配置，将示例值替换成浏览器复制的值。

```dotenv
HIFIINI_COOKIE='完整的 Cookie 值'
HIFIINI_USER_AGENT='请求标头中的 User-Agent 值'
```

```bash
node --env-file=.env hifini-signin.js
```

浏览器模式使用系统已有的 Chromium 或 Chrome。运行以下命令安装 Node.js 依赖。

```bash
npm install --no-save --package-lock=false playwright-core@1.60.0
```

浏览器默认路径是 `/usr/bin/chromium`。如果用 macOS 上的 Chrome，在 `.env` 中设置实际路径。

```dotenv
HIFIINI_BROWSER_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
```

## 青龙运行

将 `hifini-signin.js` 放入青龙脚本目录，在面板中添加同名环境变量。任务命令为 `task hifini-signin.js`，例如用 `10 8 * * *` 每天按面板时区运行一次。

在「依赖管理」的 Node.js 分类中安装 `playwright-core@1.60.0`。已安装 `/usr/bin/chromium` 的容器会直接使用这个路径。Chromium 仍显示需要人工验证时，可先在浏览器里完成站点要求的验证，再检查登录状态并更新 Cookie。
