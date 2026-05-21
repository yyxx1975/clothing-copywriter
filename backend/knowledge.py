"""知识库模块：从 JSON 文件加载店铺/风格/角度/禁用词等数据"""

import json
from pathlib import Path

from config import BASE_DIR, EXE_DIR

KNOWLEDGE_DIR = BASE_DIR / "knowledge"

# products.json 放在可写位置（exe 同级），不存在时从 BASE_DIR 复制
PRODUCTS_DIR = EXE_DIR / "data"
PRODUCTS_DIR.mkdir(exist_ok=True)
PRODUCTS_PATH = PRODUCTS_DIR / "products.json"
if not PRODUCTS_PATH.exists():
    src = KNOWLEDGE_DIR / "products.json"
    if src.exists():
        import shutil
        shutil.copy2(src, PRODUCTS_PATH)
        print(f"  已复制 products.json 到可写目录: {PRODUCTS_PATH}")


def _default_for(filename: str) -> any:
    """返回各知识库文件的空默认值"""
    if filename in ("angles.json", "banned_words.json", "evaluate_dimensions.json"):
        return []
    if filename == "products.json":
        return {}
    return {}


def load_json(filename: str) -> any:
    """从 knowledge 目录（或可写目录）加载 JSON 文件"""
    # products.json 优先从可写目录加载
    if filename == "products.json" and PRODUCTS_PATH.exists():
        path = PRODUCTS_PATH
    else:
        path = KNOWLEDGE_DIR / filename
    if not path.exists():
        print(f"[警告] 知识库文件不存在: {path}")
        return _default_for(filename)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as e:
        print(f"[错误] 知识库文件损坏: {path} — {e}")
        return _default_for(filename)


# 加载所有知识库
STORES = load_json("stores.json")
STYLES = load_json("styles.json")
WRITING_ANGLES = load_json("angles.json")
BANNED_WORDS = load_json("banned_words.json")
EVALUATE_DIMENSIONS = load_json("evaluate_dimensions.json")
PRODUCTS = load_json("products.json")  # 货品知识库，key=款号

# 服装专业知识库
FABRICS = load_json("fabrics.json")       # 面料术语
COLLARS = load_json("collars.json")       # 领型术语
SILHOUETTES = load_json("silhouettes.json")  # 版型术语
CATEGORY_TEMPLATES = load_json("category_templates.json")  # 品类模板


# ---------- 品类模糊归类引擎（替代穷举映射表）----------
def classify_category(cat_name: str, product_name: str = "") -> str:
    """根据品类名（+商品名兜底）自动归类到模板，未命中进通用"""
    if not cat_name:
        return "通用"
    name = cat_name.strip()

    # 精确命中品类模板
    if name in CATEGORY_TEMPLATES:
        return name

    # 裙类
    if "连衣裙" in name:
        return "连衣裙"
    if "裙" in name:
        # 明确是半身裙
        if any(kw in name for kw in ["半身", "半裙", "短裙", "皮裙", "牛仔半裙"]):
            return "半身裙"
        # 品类名就叫"裙"，走二级判断
        if name == "裙":
            if product_name:
                if "连衣" in product_name or "吊带" in product_name:
                    return "连衣裙"
                if "半身" in product_name or "短" in product_name:
                    return "半身裙"
            return "半身裙"  # 默认
        # 其他含"裙"的（如"裙装"）→半身裙
        return "半身裙"

    # 裤装类
    if "裤" in name:
        return "裤装"
    if name == "牛仔":
        return "裤装"

    # 外套类
    outer_keywords = ["外套", "大衣", "风衣", "羽绒", "鹅绒", "棉服",
                       "皮毛", "皮草", "派克", "防晒", "防嗮",
                       "皮衣", "双面呢", "呢外套", "呢大衣"]
    for kw in outer_keywords:
        if kw in name:
            return "外套"
    # "马甲/马夹"先判断前缀
    if "马甲" in name or "马夹" in name:
        if any(p in name for p in ["羽绒", "皮草", "颗粒绒", "牛仔"]):
            return "外套"
        return "上衣"

    # 上衣类
    top_keywords = ["上衣", "T恤", "衬衫", "卫衣",
                     "开衫", "小衫", "背心", "两件套", "套装",
                     "美背", "吊带", "丝绒", "西服"]
    for kw in top_keywords:
        if kw in name:
            return "上衣"

    # 配件类
    acc_keywords = ["包", "帽", "围巾", "饰品", "配饰", "鞋", "袜",
                     "内衣", "披肩", "背带", "方丝巾", "围脖"]
    for kw in acc_keywords:
        if kw in name:
            return "配件"

    # 二级判断：用商品名再走一次归类
    if product_name:
        return classify_category(product_name, product_name="")

    return "通用"

if not STORES:
    print("[警告] stores.json 加载为空，请检查知识库文件")
if not STYLES:
    print("[警告] styles.json 加载为空")
if not WRITING_ANGLES:
    print("[警告] angles.json 加载为空")
