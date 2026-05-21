# 服装文案智能体 · 代码审查报告

> 审查范围：`backend/main.py` (670行)、`frontend/src/` 全部组件和逻辑
> 审查维度：安全性 · 架构 · 错误处理 · 性能 · 可维护性 · 类型安全 · 门店易用性

---

## 目录

- [P0 — 必须修复](#p0--必须修复)
- [P1 — 建议修复](#p1--建议修复)
- [P2 — 后续优化](#p2--后续优化)
- [架构总评](#架构总评)

---

## P0 — 必须修复

### 1. antd.d.ts 将全部 Ant Design 类型退化为 `any`

**文件**: `frontend/src/antd.d.ts`

**问题**: 整个 Ant Design 类型声明文件将每个导出组件声明为 `any`，包括 `Button`、`message`、`Tabs`、`Drawer` 等 20+ 个组件。这意味着：

- 编译时不会检查 JSX props 是否正确（如 `Button` 的 `type`、`size`、`danger`）
- 重构 Ant Design 版本时无编译器报警
- `declare module 'antd'` 中的 `export default ConfigProvider` 与 antd v5（无 default export）不匹配

**建议**: 删除此文件。antd v5 自带完整的 TypeScript 定义。根本原因在 `tsconfig.json` 中需排查 `moduleResolution` 和 `types` 配置。

**影响**: ⚠️ 失去 TypeScript 的全部类型安全保障

---

### 2. API Key 全局变量协程竞争风险

**文件**: `backend/main.py:48`、`main.py:156`、`main.py:280`

**问题**: `DASHSCOPE_API_KEY` 是模块级全局变量，每次 API 调用前通过 `dashscope.api_key = DASHSCOPE_API_KEY` 重新赋值。在 uvicorn 单进程多协程模式下，如果两个请求同时到达，存在赋值竞争的代码坏味：

```python
# 协程A: dashscope.api_key = "key-xxx"
# 协程B: dashscope.api_key = "key-yyy"  # 覆盖
# 协程A: MultiModalConversation.call(...)  # 可能用了 key-yyy
```

虽然当前只有一个 Key 所以不会实际出错，但这是不安全的编码模式。

**建议**: 通过 `dashscope` 的初始化函数或环境变量在应用启动时设置一次（`@app.on_event("startup")`），而非每次调用前赋值。

**影响**: ⚠️ 潜在 key 覆盖，多 Key 场景下会出故障

---

## P1 — 建议修复

### 3. 后端缺少 MIME 类型校验和文件大小限制

**文件**: `backend/main.py:316-320`

**问题**: 前端 (`Uploader.tsx`) 限制了 20MB 和 `image/*` 类型，但后端 `/api/generate` 未做任何校验。直接调 API 可上传任意类型和大小的文件：

```python
# 当前后端逻辑
async def generate(file: UploadFile = File(...), ...):
    raw_bytes = await file.read()  # 无大小限制，可 OOM
    compressed = compress_image(raw_bytes)  # PIL 打开非图片会抛异常
```

**建议**:
```python
MAX_FILE_SIZE = 20 * 1024 * 1024
if not file.content_type or not file.content_type.startswith('image/'):
    raise HTTPException(400, "仅支持图片文件")
if file.size and file.size > MAX_FILE_SIZE:
    raise HTTPException(400, "文件大小超过 20MB 限制")
```

**影响**: 🟡 恶意请求可导致 OOM 或 500 错误

---

### 4. 知识库硬编码，扩展需改代码

**文件**: `backend/main.py:51-143`

**问题**: 店铺信息、文案风格、写作角度、禁用词全部硬编码在 Python 文件中。增加一家门店需要：

1. 修改 `main.py` 中的 `STORES` 字典
2. 重新 PyInstaller 打包
3. 重新分发 exe

**建议**: 将知识库移至外部 YAML/JSON 文件（如 `stores.json`、`prompts.yaml`），启动时加载。门店运营人员编辑配置文件即可新增分店或调整禁用词。

**影响**: 🟡 每次新增门店都需要技术介入

---

### 5. 后端单文件 670 行，职责未分离

**文件**: `backend/main.py`

**问题**: 单文件混合了以下 7 种职责：

| 职责 | 行数 |
|------|------|
| 常量定义（店铺/风格/角度） | 50-143 |
| Prompt 构建 + 禁用词逻辑 | 119-173 |
| 通义千问 VL API 调用 | 155-213 |
| 文案评估（规则 + AI） | 248-319 |
| FastAPI 路由（8 个端点） | 321-463 |
| SQLite 数据库操作 | 410-480 |
| 启动入口 + 静态文件服务 | 495-530 |

**建议**: 拆分为以下模块：

```
backend/
├── main.py          # 入口 + 生命周期
├── app.py           # FastAPI 应用 + 路由
├── knowledge.py     # 店铺/风格/角度知识库
├── prompts.py       # Prompt 构建 + 禁用词
├── generator.py     # 通义千问 VL 调用
├── evaluator.py     # 规则 + AI 评估
├── database.py      # SQLite CRUD
└── config.py        # 配置/常量
```

**影响**: 🟡 维护难度随功能增长指数上升

---

### 6. 视频抽帧阻塞 UI 主线程

**文件**: `frontend/src/components/VideoUploader.tsx:55-96`

**问题**: `extractFrames` 在 React 主线程上同步循环执行 `videoElement.seek()` + `canvas.drawImage()` + `canvas.toBlob()`。对于接近 60 秒的视频，这些操作累积可达数百毫秒，导致页面卡顿。

此外，`setExtractProgress` 在 async 函数内同步循环中更新，React 的状态批处理可能导致进度条在全部完成后才一次性刷新。

**建议**:
- 使用 `OffscreenCanvas` + `requestAnimationFrame` 抽帧
- 或 Web Worker 处理
- 每次 `setExtractProgress` 后添加 `await new Promise(r => setTimeout(r, 0))` 让出微任务队列

**影响**: 🟡 低配电脑上视频抽帧体验差

---

### 7. alert() 与 Ant Design message 混用

**文件**: `frontend/src/components/Uploader.tsx:26,29`、`MultiUploader.tsx:31,44`

**问题**: 部分错误提示使用原生 `alert()`，与 Ant Design 的 `message` / `modal` 系统 UI 风格不一致。在 AntD 项目中应统一使用 `message.warning()`。

```typescript
// 当前
alert('图片太大，请压缩到20MB以内');

// 建议
message.warning('图片太大，请压缩到20MB以内');
```

**影响**: 🟡 UI 风格不统一

---

### 8. saveHistory 错误被静默吞掉

**文件**: `frontend/src/App.tsx:120-126`、`App.tsx:136-147`

**问题**: `saveHistory` 的 catch 块是空的 `.catch(() => {})`。当后台写入失败时（磁盘满、数据库损坏），用户不会收到任何提示，以为文案已保存但实际上未持久化。

**建议**: `console.warn('历史记录保存失败', err)` 至少输出一条警告。

**影响**: 🟡 数据丢失时用户完全无感知

---

## P2 — 后续优化

### 9. 无 API 调用缓存

**文件**: `backend/main.py`（整体）

**问题**: 重复上传同一张图片会重复调用通义千问 VL API，消耗相同的时间和费用。门店上新时，店员可能对同一张图多次生成以挑选最佳文案。

**建议**: 添加简单的内容寻址缓存：

```python
cache_key = sha256(compressed_bytes + store_id + style_id).hexdigest()
if cache_key in cache and not expired:
    return cache[cache_key]
```

缓存有效期设为 1 小时。可使用 `diskcache` 或简单的内存 LRU。

**影响**: 🟢 节省 API 费用，提升响应速度

---

### 10. App.tsx 中三种结果面板内联渲染

**文件**: `frontend/src/App.tsx` return 部分

**问题**: 三种模式的结果面板渲染逻辑全部内联在 `mode === 'single' ? (...) : mode === 'batch' ? (...) : (...)` 中，约 200 行条件渲染代码。

**建议**: 提取为独立组件：

- `SingleResultPanel.tsx`
- `BatchResultPanel.tsx`
- `BatchFileResultPanel.tsx`

**影响**: 🟢 提升 App.tsx 可读性

---

### 11. 无持久化在线状态指示

**文件**: 前端全局

**问题**: 如果 API Key 配置错误或网络不可达，用户只收到短暂的 `message.error` toast。门店人员可能错过错误提示，以为是软件卡住了。

**建议**: 在界面顶部添加持久化状态指示条：

```
🟢 服务正常  |  🔴 API 连接失败 — 请检查网络和 API Key
```

可通过后端 `/api/health` 的定时轮询实现。

**影响**: 🟢 门店人员故障排查更直观

---

### 12. 数据库初始化无异常保护

**文件**: `backend/main.py:407-421`

**问题**: `init_db()` 没有 try/catch。如果 `EXE_DIR` 不可写（如门店电脑安装在 Program Files 目录或权限受限），数据库创建会直接让进程崩溃。

**建议**: 添加异常处理，fallback 到用户临时目录（`os.environ.get('APPDATA', tempfile.gettempdir())`）。

**影响**: 🟢 极端环境下的健壮性

---

### 13. Prompt 注入风险

**文件**: `backend/main.py:260-278`

**问题**: `/api/evaluate` 将用户提交的 `text` 直接拼入 AI 评估的 prompt。恶意用户可以编写操纵评估模型的文案内容，导致评分失真。

**建议**: 做长度截断（如 500 字上限）和花括号/特殊字符转义。

**影响**: 🟢 当前影响有限（门店内网工具），但作为产品发布需修复

---

### 14. build 脚本可能被 tsc 阻塞

**文件**: `frontend/package.json`

**问题**:
```json
"build": "tsc -b && vite build"
```
`tsc -b` 会执行 project reference build，如果 `tsconfig.tsbuildinfo` 损坏或存在类型错误，会阻塞生产构建。

**建议**:
```json
"build": "vite build"
"typecheck": "tsc --noEmit"
```
分离类型检查和生产构建，开发时用 `typecheck`，发布时用 `build`。

**影响**: 🟢 开发体验优化

---

## 架构总评

### 优点

| 维度 | 评价 |
|------|------|
| 🎯 **功能设计** | 四种生成模式覆盖门店多样场景，AI 质量自评有差异化创新 |
| 📦 **部署方案** | PyInstaller 打包 + 自动开浏览器 + `.env` 外置 + 数据库放 exe 同级，门店可直接用 |
| 🧩 **组件拆分** | 8 个前端组件职责单一，`services/api.ts` 分层解耦 |
| 🛡️ **错误处理** | 前后端 API 调用的 try/catch 覆盖较全面 |
| 🧠 **Prompt 工程** | 写作角度池 + 禁用词黑名单有效对抗千篇一律 |
| 💾 **内存管理** | `createObjectURL` 的 release 覆盖正确 |

### 风险点

| 优先级 | 问题 | 影响 |
|--------|------|------|
| 🔴 P0 | `antd.d.ts` 类型擦除 | 失去 TypeScript 全部价值 |
| 🔴 P0 | API Key 协程竞争 | 潜在 key 覆盖 |
| 🟡 P1 | 后端文件校验缺失 | OOM / 500 错误 |
| 🟡 P1 | 知识库硬编码 | 扩展需改代码打包 |
| 🟡 P1 | 后端单文件 670 行 | 维护成本递增 |
| 🟡 P1 | 视频抽帧阻塞主线程 | 低配电脑卡顿 |
| 🟢 P2 | 无 API 缓存、UI 小问题 | 体验优化 |

### 总结

**项目整体质量良好，功能设计贴合门店实际使用场景**。批处理/视频抽帧/AI自评/历史记录等功能点考虑周到，部署方案对非技术用户友好。主要风险集中在 `antd.d.ts` 导致的类型擦除（应直接删除该文件）和后端单文件的可维护性。建议优先解决 P0/P1 问题后再增加新功能。
