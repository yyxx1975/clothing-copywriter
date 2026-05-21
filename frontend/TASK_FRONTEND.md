# 任务包：门店启动页 + 移动端适配 + 拍照

## 项目位置
```
M:\clothing-copywriter\frontend\
```

## 技术栈
React 18 + TypeScript + Vite + Ant Design 5 + Tailwind CSS

## 任务1：启动页（门店选择 + 密码）

### 需求
打开网页首先看到启动页，**不直接进主界面**。

### 启动页内容
1. Logo + 标题："服装文案智能体"
2. 门店选择（三个按钮/卡片）：蜜町资阳 / 蜜町伍隍 / SEVEN ΛM
3. 密码输入框
4. "进入"按钮

### 密码验证
- 密码通过 `GET /api/auth?store_id=xxx&password=xxx` 验证
- 后端返回 `{"success": true/false}`
- 密码错误提示"密码错误"，正确则进入主界面
- 密码存后端 `.env` 文件，每家店可配不同密码：`PASSWORD_MIDIN_ZIYANG=xxx`

### 效果
选门店 → 输密码 → 点进入 → 进主界面（带出门店参数）

---

## 任务2：移动端响应式

### 需求
启动页和主界面都适配手机屏幕。

### 启动页
- 手机上全屏居中，卡片式布局
- 门店选择按钮竖排，大按钮（至少 48px 高），易触控
- 密码框和进入按钮宽度 100%

### 主界面（当前 App.tsx）
当前是左右两栏（lg:grid-cols-5），手机上改为一列从上到下：
1. 拍照/上传区
2. 生成按钮（大、醒目）
3. 文案结果 + 操作按钮
4. 款号匹配结果（如果有）

### 全局
- 所有按钮/输入框最小触摸区域 44px
- 字体不小于 14px
- 左右留边距（px-4）
- 不要 hover 态（手机上没 hover）

---

## 任务3：PWA 支持

### 需求
手机浏览器"添加到主屏幕"后像原生 App 一样打开。

### 需要做
1. 在 `frontend/public/` 放 `manifest.json`：
   - name: "服装文案智能体"
   - short_name: "文案助手"
   - display: "standalone"
   - start_url: "/"
   - icons: 可以用 SVG 或 emoji 图标（先用简单图标）
2. 在 `index.html` 的 `<head>` 加：
   - `<link rel="manifest" href="/manifest.json">`
   - `<meta name="theme-color" content="#4c6ef5">`
3. Service Worker（可选但建议）：简单缓存，离线也能显示页面

---

## 任务4：拍照功能

### 需求
在手机上点「拍照」直接调摄像头。

### 改 `frontend/src/components/Uploader.tsx`

在上传区加一个「📷 拍照」按钮：
```tsx
<button onClick={() => cameraInputRef.current?.click()}>
  📷 拍照
</button>
<input
  ref={cameraInputRef}
  type="file"
  accept="image/*"
  capture="environment"
  hidden
  onChange={handleFileChange}
/>
```

- `capture="environment"` 调后置摄像头
- 拍照后和选图走同一个 `handleFile` 逻辑（预览、上传）
- 电脑上点拍照显示文件选择器（浏览器默认行为）

---

## 交付物

修改以下文件（列表）：
- `frontend/public/manifest.json`（新增）
- `frontend/index.html`（加 manifest link）
- `frontend/src/App.tsx`（启动页 + 主界面路由 + 响应式布局）
- `frontend/src/components/Uploader.tsx`（加拍照按钮）
- `frontend/src/index.css`（移动端全局样式，如果需要）

不需要改：
- 后端文件（密码验证后端我已经做好了）
- api.ts（前端接口调用层，我已经加好了）

## 验收标准
1. 打开页面 → 看到启动页（不是直接进主界面）
2. 选门店 → 输密码 → 进主界面
3. 手机上所有按钮够大，布局不挤
4. 安卓 Chrome "添加到主屏幕" → 图标显示，打开像 App
5. 点拍照 → 调摄像头 → 拍照后预览
6. `npm run build` 零错误
