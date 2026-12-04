# 让对方在手机上下载安装 Slate

先说结论，避免白折腾：

| 系统 | 能"下载安装"吗 | 怎么做 | 成本 |
|---|---|---|---|
| **安卓** | 可以，对方点链接下载 APK 安装 | PWABuilder 用你的线上网址一键生成 | 免费 |
| **iPhone** | 不能下载安装包 | 只能"Safari → 分享 → 添加到主屏幕"，图标、全屏、无地址栏，体感接近原生 App | 免费 |

iOS 的安装包（.ipa）必须有苹果开发者账号（99 美元/年）签名，或者用 TestFlight 分发（同样需要该账号）。学生项目不建议走这条，**"添加到主屏幕"对 iPhone 用户已经够用**。

---

## 一、先决条件：网站必须先上线

App 只是个壳，打开后仍然访问你的网站。所以先把 Slate 部署到 Render，拿到 `https://slate-xxx.onrender.com`。
本地 `localhost` 是生成不了可安装 App 的（手机也访问不到）。

项目已经具备 PWA 条件（这一步已经做好）：

- `manifest.webmanifest`：名称、图标、`display: standalone`（去掉浏览器地址栏）
- `icons/`：192 / 512 / maskable 多尺寸，安卓和 iOS 都能取到
- `sw.js` + 注册逻辑：满足浏览器"可安装"判定，并给断网时兜底
- `index.html`：`apple-touch-icon`、`theme-color`、`apple-mobile-web-app-capable`

验证是否合格：手机 Chrome 打开你的网址，等页面加载完，如果底部弹出"添加到主屏幕"或"安装应用"，说明条件齐了。

---

## 二、安卓：生成 APK（推荐，零安装环境）

用微软的 [PWABuilder](https://www.pwabuilder.com)，它把网页包成一个 TWA（Trusted Web Activity）APK，本质是"原生壳 + 你的网页"。

1. 打开 <https://www.pwabuilder.com>，输入你的 Render 网址，点 Start
2. 它会自动体检：manifest、Service Worker、图标、HTTPS 都通过才继续（我们已满足）
3. 点 `Package for stores` → 选 **Android**
4. 签名方式选 `None`（它会现场给你生成一个自签名 key），点下载
5. 得到一个 `.apk` + 一个 `signing_key.zip`（**这个 key 一定要留着**，以后更新版本要用同一个签）
6. 把 APK 传到网盘或直接发文件给对方

对方怎么装：

- 安卓手机上点开 APK，会提示"未知来源应用"→ 允许一次 → 安装
- 装好后桌面出现 Slate 图标，点开是全屏应用，看不到地址栏

**注意**：TWA 壳里访问的是线上网址，所以网站休眠时，App 打开也会等冷启动那几十秒。

---

## 三、iPhone：添加到主屏幕

1. 用 **Safari**（必须 Safari，微信内置浏览器不行）打开网址
2. 点底部"分享"按钮 → 往下滑找到 **"添加到主屏幕"**
3. 名字默认 Slate，点"添加"

结果：桌面出现图标，点开全屏打开、没有地址栏、有自己的切换卡片，和 App 的差别只剩"没有推送通知"（iOS 上的 Web 推送 16.4 之后支持，但需要用户主动授权，且必须已安装到主屏幕）。

---

## 四、如果不想用 PWABuilder

本地用 Capacitor 自己打 APK（工作量大一些，需要 JDK 17 + Android SDK）：

```bash
cd web
npm i @capacitor/core @capacitor/cli @capacitor/android
npx cap init Slate com.slate.app --web-dir=dist
npm run build
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

代价：Android SDK 一两 GB、Gradle 首次构建要下依赖；好处是能改原生层（比如接系统推送、改启动图）。

---

## 五、上架应用商店（可选）

- **Google Play**：一次性 25 美元注册费，AAB 包上传，审核几天
- **国内应用商店**（华为、小米、OPPO、vivo、应用宝）：需要企业资质或软件著作权，个人开发者通道审核严格，学生项目一般不上这条

对"发给同学用"来说，**APK 直发 + iOS 加主屏**已经是最省事且足够体面的组合。
