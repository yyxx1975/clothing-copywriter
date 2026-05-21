# 服装文案智能体 — 部署指南

## 方案一：门店电脑跑 exe（已打包）

```
M:\clothing-copywriter\dist\服装文案智能体\服装文案智能体.exe
```

双击启动 → 浏览器打开 http://localhost:9527 即可使用。
密码：123456

更新：找我打新包替换即可。

## 方案二：GitHub 仓库（推荐，方便更新）

### 第一步：建 GitHub 仓库
1. 打开 https://github.com
2. 点绿色 New 按钮
3. 仓库名：`clothing-copywriter`
4. **不要勾任何初始化选项**（不要 README、不要 .gitignore）
5. 点击 Create repository

### 第二步：把地址发给我
建好后复制 git 地址（如 `https://github.com/你的名字/clothing-copywriter.git`）
我直接推送代码 + 配好自动打包。

### 第三步：门店电脑运行
```bash
# 装 Python（一次）
从 python.org 下载安装，安装时勾选 "Add to PATH"

# 下载代码（一次）
git clone https://github.com/你的名字/clothing-copywriter.git
cd clothing-copywriter

# 安装依赖（一次）
pip install -r requirements.txt

# 配置密码
# 复制 .env.example 为 .env，填入 API Key 和密码

# 启动
python backend/main.py

# 以后更新
git pull
# 如果依赖有变化则 pip install -r requirements.txt
```

### 附录：门店需要什么
- Windows 电脑（Win10+）
- Python 3.12+（装一次）
- 通义千问 API Key（已配好）
- 浏览器（Chrome/Edge）
