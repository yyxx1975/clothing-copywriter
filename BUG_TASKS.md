# BUG 修复记录

> 自检发现并修复的 12 个严重 BUG，按修复时间顺序记录。

---

## 第一轮：代码审查 + 自检修复（已全部完成）

### #1 — knowledge.py JSON 损坏导致启动崩溃

- **文件**: `backend/knowledge.py:14`
- **风险**: 💥 崩溃
- **现象**: 门店人员手误编辑 `stores.json` 多了一个逗号 → `json.JSONDecodeError` → 服务完全无法启动
- **修复**: `load_json()` 内加 `try/except json.JSONDecodeError`，损坏时打印错误并返回空默认值
- **提交**: 2026-05-21

### #2 — config.py PORT 环境变量非数字崩溃

- **文件**: `backend/config.py:19`
- **风险**: 💥 崩溃
- **现象**: `.env` 中 `PORT=` 或 `PORT=abc` → `int()` 抛 `ValueError` → 服务无法启动
- **修复**: `int()` 加 `try/except ValueError`，无效时 fallback 到 9527
- **提交**: 2026-05-21

### #3 — 写作角度池为空时 random.choice 崩溃

- **文件**: `backend/generator.py:36`（实际调用在 `main.py` 路由中）
- **风险**: 💥 崩溃
- **现象**: `angles.json` 缺失或内容为空数组 → `random.choice([])` → `IndexError`
- **修复**: 3 个上传路由入口都加了 `if not WRITING_ANGLES: raise HTTPException(500, ...)`
- **提交**: 2026-05-21

### #4 — EVALUATE_DIMENSIONS 为空时除零崩溃

- **文件**: `backend/evaluator.py:161`
- **风险**: 💥 崩溃
- **现象**: `evaluate_dimensions.json` 缺失或为空数组 → `len(EVALUATE_DIMENSIONS) == 0` → `ZeroDivisionError`
- **修复**: `evaluate_text()` 开头加空值保护，维度为空时直接返回规则分
- **提交**: 2026-05-21

### #5 — 店铺地址为 null 时 None[:6] 切片崩溃

- **文件**: `backend/evaluator.py:83`
- **风险**: 💥 崩溃
- **现象**: `stores.json` 中某店铺 `"address": null` → `store.get("address", "")` 仍返回 `None` → `None[:6]` → `TypeError`
- **修复**: 改为 `addr = store.get("address"); has_address = bool(addr) and addr[:6] in text`
- **提交**: 2026-05-21

### #6 — batch-files 缺少 style_id 校验

- **文件**: `backend/main.py:149-158`
- **风险**: 💥 崩溃
- **现象**: 前端传了无效 `style_id` → `STYLES[style_id]` → `KeyError`，而同文件的 generate/generate-batch 都做了校验
- **修复**: `generate_batch_files` 入口补充 `if style_id not in STYLES: raise HTTPException(400, ...)`
- **提交**: 2026-05-21

### #7 — API 返回值结构异常崩溃

- **文件**: `backend/generator.py:97`
- **风险**: 💥 崩溃
- **现象**: 网络超时/API限流时 `response.output.choices[0].message.content[0]["text"]` 的深层属性链任一环节出错 → `AttributeError`/`IndexError`/`KeyError`
- **修复**: 用 `try/except (AttributeError, IndexError, KeyError, TypeError)` 包裹，记录具体错误
- **提交**: 2026-05-21

### #8 — SQLite 多线程并发写崩溃

- **文件**: `backend/database.py:20-36`
- **风险**: 💥 崩溃 / 📉 数据不一致
- **现象**: FastAPI 多线程处理请求，同时写入 `history.db` → `sqlite3.ProgrammingError("SQLite objects created in a thread can only be used in that same thread")` 或 `database is locked`
- **修复**: 
  - 启用 WAL 模式（`PRAGMA journal_mode=WAL`）
  - 所有连接使用 `check_same_thread=False`
  - 写操作加 `threading.Lock`（save/delete/clear）
- **提交**: 2026-05-21

### #9 — 视频抽帧帧数选择不生效

- **文件**: `frontend/src/components/VideoUploader.tsx:53`
- **风险**: ⚠️ 功能异常
- **现象**: 用户选择 8 帧后点击「提取帧」，`useCallback` 的依赖数组中没有 `frameCount`，传入的始终是初始值 5
- **修复**: `frameCount` 加入 `useCallback` 依赖数组
- **提交**: 2026-05-21

### #10 — 视频 Blob URL 内存泄漏

- **文件**: `frontend/src/components/VideoUploader.tsx:131`
- **风险**: 📈 内存泄漏
- **现象**: 每次上传新视频或提取新帧时创建 blob URL，从不撤销旧的。多次操作后浏览器内存持续增长
- **修复**: `handleFile` 入口先 `if (videoUrl) URL.revokeObjectURL(videoUrl)`，同时释放旧帧的 preview URL
- **提交**: 2026-05-21

### #11 — 快速切换模式+点击生成触发闭包竞态

- **文件**: `frontend/src/App.tsx:73`
- **风险**: ⚠️ 功能异常
- **现象**: 用户切换到「批量多图」后立即点击生成，`handleGenerate` 闭包中捕获的还是旧 `mode` 值，走了错误分支
- **修复**: 使用 `useRef` 镜像 `mode`，`handleGenerate` 内部读 `modeRef.current` 而非闭包中的 `mode`
- **提交**: 2026-05-21

### #12 — 文案为空时 saveHistory 致数据丢失

- **文件**: `frontend/src/App.tsx:100-103`
- **风险**: 📉 数据丢失
- **现象**: 后端返回异常格式导致 `res.text` 为 `undefined`，前端仍传给 `FormData` → SQLite NOT NULL 约束违反 → 500 错误，记录丢失
- **修复**: 两处 `saveHistory` 前加 `if (!res?.text) return;` / `if (!r?.text) return;`
- **提交**: 2026-05-21

---

## 备注

- 所有 BUG 修复后已通过回归测试（health / generate / evaluate / history）
- exe 已重新打包：`dist/服装文案智能体/服装文案智能体.exe`
- 后续新 BUG 发现后追加到本文件
