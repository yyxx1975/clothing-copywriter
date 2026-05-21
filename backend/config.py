"""配置模块：环境检测 + .env 加载 + 全局常量"""

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

# 环境检测（兼容 PyInstaller 打包）
if getattr(sys, 'frozen', False):
    BASE_DIR = Path(sys._MEIPASS)
    EXE_DIR = Path(sys.executable).parent
else:
    BASE_DIR = Path(__file__).parent
    EXE_DIR = BASE_DIR

# 加载环境变量（优先 exe 同级，其次源码目录）
env_loaded = False
for env_dir in [EXE_DIR, BASE_DIR]:
    env_path = env_dir / ".env"
    if env_path.exists():
        load_dotenv(env_path)
        env_loaded = True
        break

if not env_loaded:
    print("[警告] 未找到 .env 文件，请创建并配置 DASHSCOPE_API_KEY")

DASHSCOPE_API_KEY = os.getenv("DASHSCOPE_API_KEY", "")

# 门店密码（前端启动页验证，必须在 .env 中配置，否则无法登录）
PASSWORD_MIDIN_ZIYANG = os.getenv("PASSWORD_MIDIN_ZIYANG", "")
PASSWORD_MIDIN_WUHUANG = os.getenv("PASSWORD_MIDIN_WUHUANG", "")
PASSWORD_SEVEN_AM = os.getenv("PASSWORD_SEVEN_AM", "")

# 本地模型配置
ENABLE_LOCAL_MODEL = os.getenv("ENABLE_LOCAL_MODEL", "true").lower() in ("true", "1", "yes")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2-vl:7b")

PORT_STR = os.getenv("PORT", "9527")
try:
    PORT = int(PORT_STR)
except ValueError:
    print(f"[警告] PORT 环境变量无效: {PORT_STR!r}，使用默认 9527")
    PORT = 9527
