"""
服装文案智能体 · 后端服务
FastAPI 路由 + 启动入口
"""

import os
import sys
import base64
import random
import webbrowser
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse

import dashscope

# 模块导入
from config import BASE_DIR, EXE_DIR, DASHSCOPE_API_KEY, PORT, PASSWORD_MIDIN_ZIYANG, PASSWORD_MIDIN_WUHUANG, PASSWORD_SEVEN_AM
from knowledge import STORES, STYLES, WRITING_ANGLES, PRODUCTS, PRODUCTS_PATH, FABRICS, COLLARS, SILHOUETTES, CATEGORY_TEMPLATES
from generator import compress_image, build_prompt, call_qwen_vl, call_qwen_vl_async
from evaluator import evaluate_text_async
from database import init_db, get_history, save_history, delete_history, clear_all_history

# ---------- FastAPI 应用 ----------
app = FastAPI(title="服装文案智能体 API", version="0.1.0")

# 统一设置 API Key
if DASHSCOPE_API_KEY:
    dashscope.api_key = DASHSCOPE_API_KEY

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 初始化数据库
init_db()

# ============================================================
#  API 接口
# ============================================================

PASSWORD_MAP = {
    "midin-ziyang": PASSWORD_MIDIN_ZIYANG,
    "midin-wuhuang": PASSWORD_MIDIN_WUHUANG,
    "seven-am": PASSWORD_SEVEN_AM,
}


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "0.1.0"}


@app.post("/api/auth")
async def auth(store_id: str = Form(""), password: str = Form("")):
    """门店登录验证"""
    if store_id not in PASSWORD_MAP:
        return JSONResponse(content={"success": False, "error": "无效的门店"})
    if password == PASSWORD_MAP[store_id]:
        store = STORES.get(store_id, {})
        return JSONResponse(content={
            "success": True,
            "data": {
                "store_id": store_id,
                "store_name": store.get("name", ""),
                "store_tag": store.get("tag", ""),
            },
        })
    return JSONResponse(content={"success": False, "error": "密码错误"})


@app.get("/api/stores")
def get_stores():
    return JSONResponse(content=[
        {"id": sid, "name": s["name"], "tag": s["tag"]}
        for sid, s in STORES.items()
    ])


@app.get("/api/styles")
def get_styles():
    return JSONResponse(content=[
        {"id": sid, "name": s["name"], "desc": s["desc"]}
        for sid, s in STYLES.items()
    ])


@app.get("/api/products")
def search_products(keyword: str = "", brand: str = ""):
    """按款号或商品名搜索货品（可选按品牌筛选）"""
    if not PRODUCTS:
        return JSONResponse(content={"success": True, "data": {"items": [], "total": 0}})

    items = []
    keyword_lower = keyword.strip().lower()
    brand_lower = brand.strip().lower() if brand else ""

    for pid, p in PRODUCTS.items():
        # 品牌筛选
        if brand_lower:
            p_brand = (p.get("品牌", "") or "").lower().strip()
            if brand_lower not in p_brand and p_brand not in brand_lower:
                continue
        if not keyword_lower:
            items.append(p)
        elif keyword_lower in pid.lower() or keyword_lower in p.get("商品名", "").lower():
            items.append(p)
        elif keyword_lower in p.get("品类", "").lower():
            items.append(p)

    # 按款号排序
    items.sort(key=lambda x: x.get("款号", ""))

    return JSONResponse(content={
        "success": True,
        "data": {
            "items": items,
            "total": len(items),
        },
    })


def _save_products():
    """将内存中的 PRODUCTS 写回文件"""
    import json as json_mod
    sorted_items = sorted(PRODUCTS.items(), key=lambda x: x[0])
    with open(PRODUCTS_PATH, "w", encoding="utf-8") as f:
        json_mod.dump(dict(sorted_items), f, ensure_ascii=False, indent=2)


@app.post("/api/products")
async def add_product(data: dict):
    """添加或更新一个商品"""
    code = data.get("款号", "").strip()
    if not code:
        raise HTTPException(400, "款号不能为空")
    PRODUCTS[code] = data
    _save_products()
    return JSONResponse(content={"success": True, "data": {"款号": code}})


@app.post("/api/products/batch-delete")
def _match_products_for_delete(
    year_before="", year_after="", brand="", keyword=""
):
    """根据条件筛选要删除的商品编码列表"""
    matched = []
    for pid, p in list(PRODUCTS.items()):
        match = False
        year_str = (p.get("年份") or "").strip()
        if year_before and year_str:
            try:
                if int(year_str) <= int(year_before):
                    match = True
            except ValueError:
                pass
        if year_after and year_str and not match:
            try:
                if int(year_str) >= int(year_after):
                    match = True
            except ValueError:
                pass
        if brand and not match:
            if brand.lower() in (p.get("品牌") or "").lower():
                match = True
        if keyword and not match:
            kw = keyword.lower()
            if (kw in pid.lower() or
                kw in (p.get("商品名") or "").lower() or
                kw in (p.get("品类") or "").lower()):
                match = True
        if match:
            matched.append(pid)
    return matched


@app.post("/api/products/batch-delete-preview")
def batch_delete_preview(
    year_before: str = "",
    year_after: str = "",
    brand: str = "",
    keyword: str = "",
):
    """预览将要删除的商品（不实际删除）"""
    matched = _match_products_for_delete(year_before, year_after, brand, keyword)
    # 检查其中是否有库存 > 0 的
    has_stock = []
    for pid in matched:
        p = PRODUCTS.get(pid, {})
        if p.get("库存") and int(p.get("库存", 0)) > 0:
            has_stock.append(pid)
    return JSONResponse(content={
        "success": True,
        "data": {
            "匹配总数": len(matched),
            "其中有库存的": len(has_stock),
            "有库存的款号": has_stock[:20],
            "示例": matched[:10],
        },
    })


@app.post("/api/products/batch-delete")
def batch_delete_products(
    year_before: str = "",
    year_after: str = "",
    brand: str = "",
    keyword: str = "",
    force: bool = False,
):
    """按条件批量删除商品
    例: POST /api/products/batch-delete?year_before=2021
        POST /api/products/batch-delete?brand=蜜町MiDin
        POST /api/products/batch-delete?keyword=鞋
        POST /api/products/batch-delete?year_before=2021&force=true  强制删除（忽略库存）
    """
    codes_to_delete = _match_products_for_delete(year_before, year_after, brand, keyword)

    if not codes_to_delete:
        return JSONResponse(content={"success": True, "data": {"删除": 0, "保留": len(PRODUCTS)}})

    # 检查库存保护（非强制模式）
    if not force:
        has_stock = []
        for pid in codes_to_delete:
            p = PRODUCTS.get(pid, {})
            if p.get("库存") and int(p.get("库存", 0)) > 0:
                has_stock.append(pid)
        if has_stock:
            return JSONResponse(content={
                "success": False,
                "error": f"其中有 {len(has_stock)} 款还有库存，无法删除。如需强制删除请加 force=true 参数",
                "data": {"有库存的款号": has_stock[:20]},
            })

    for pid in codes_to_delete:
        del PRODUCTS[pid]
    _save_products()

    return JSONResponse(content={
        "success": True,
        "data": {
            "删除": len(codes_to_delete),
            "保留": len(PRODUCTS),
        },
    })


@app.delete("/api/products/{code}")
def delete_product(code: str):
    """删除一个商品"""
    code = code.strip()
    if code in PRODUCTS:
        del PRODUCTS[code]
        _save_products()
        return JSONResponse(content={"success": True})
    raise HTTPException(404, f"款号 {code} 不存在")


@app.get("/api/products/count")
def count_products():
    """获取商品总数"""
    return JSONResponse(content={"success": True, "data": {"total": len(PRODUCTS)}})


@app.post("/api/generate")
async def generate(
    file: UploadFile = File(...),
    store_id: str = Form("midin-ziyang"),
    style_id: str = Form("xiaohongshu"),
    product_id: str = Form(""),
    promo_text: str = Form(""),
):
    if not WRITING_ANGLES:
        raise HTTPException(500, "写作角度池为空，请检查知识库")
    if store_id not in STORES:
        raise HTTPException(400, f"无效的店铺ID: {store_id}")
    if style_id not in STYLES:
        raise HTTPException(400, f"无效的文案风格: {style_id}")

    MAX_FILE_SIZE = 20 * 1024 * 1024
    if file.size and file.size > MAX_FILE_SIZE:
        raise HTTPException(400, "文件大小超过 20MB 限制")
    if file.content_type and not file.content_type.startswith('image/'):
        raise HTTPException(400, "仅支持图片文件")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(400, "上传文件为空")

    compressed = compress_image(raw_bytes)
    image_b64 = base64.b64encode(compressed).decode("utf-8")
    angle = random.choice(WRITING_ANGLES)
    prompt = build_prompt(store_id, style_id, angle, product_id, promo_text)

    try:
        text = await call_qwen_vl_async(image_b64, prompt)
    except Exception as e:
        print(f"[ERROR] 文案生成失败:", e)
        raise HTTPException(500, "文案生成失败，请检查网络和API Key配置")

    store = STORES[store_id]
    style = STYLES[style_id]
    return JSONResponse(content={
        "success": True,
        "data": {
            "text": text,
            "store": store["name"],
            "store_tag": store["tag"],
            "style": style["name"],
            "angle": angle["name"],
        },
    })


@app.post("/api/generate-batch")
async def generate_batch(
    file: UploadFile = File(...),
    store_id: str = Form("midin-ziyang"),
    product_id: str = Form(""),
    promo_text: str = Form(""),
):
    if not WRITING_ANGLES:
        raise HTTPException(500, "写作角度池为空，请检查知识库")
    if store_id not in STORES:
        raise HTTPException(400, f"无效的店铺ID: {store_id}")

    MAX_FILE_SIZE = 20 * 1024 * 1024
    if file.size and file.size > MAX_FILE_SIZE:
        raise HTTPException(400, "文件大小超过 20MB 限制")
    if file.content_type and not file.content_type.startswith('image/'):
        raise HTTPException(400, "仅支持图片文件")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(400, "上传文件为空")

    compressed = compress_image(raw_bytes)
    image_b64 = base64.b64encode(compressed).decode("utf-8")
    results = []

    for sid in ["xiaohongshu", "detail", "promo"]:
        angle = random.choice(WRITING_ANGLES)
        prompt = build_prompt(store_id, sid, angle, product_id, promo_text)
        try:
            text = await call_qwen_vl_async(image_b64, prompt)
        except Exception as e:
            print(f"[ERROR] 批量生成失败:", e)
            text = "[生成失败]"

        results.append({
            "style": STYLES[sid]["name"],
            "style_id": sid,
            "angle": angle["name"],
            "text": text,
        })

    store = STORES[store_id]
    return JSONResponse(content={
        "success": True,
        "data": {
            "store": store["name"],
            "store_tag": store["tag"],
            "results": results,
        },
    })


@app.post("/api/generate-batch-files")
async def generate_batch_files(
    files: list[UploadFile] = File(...),
    store_id: str = Form("midin-ziyang"),
    style_id: str = Form("xiaohongshu"),
    product_id: str = Form(""),
    promo_text: str = Form(""),
):
    if not WRITING_ANGLES:
        raise HTTPException(500, "写作角度池为空，请检查知识库")
    if style_id not in STYLES:
        raise HTTPException(400, f"无效的文案风格: {style_id}")
    if not files:
        raise HTTPException(400, "请至少上传一张图片")
    if len(files) > 10:
        raise HTTPException(400, "单次最多上传10张图片")

    store = STORES.get(store_id, {})
    results = []

    for file in files:
        MAX_FILE_SIZE = 20 * 1024 * 1024
        if file.size and file.size > MAX_FILE_SIZE:
            continue
        if file.content_type and not file.content_type.startswith('image/'):
            continue
        raw_bytes = await file.read()
        if not raw_bytes:
            continue

        compressed = compress_image(raw_bytes)
        image_b64 = base64.b64encode(compressed).decode("utf-8")
        angle = random.choice(WRITING_ANGLES)
        prompt = build_prompt(store_id, style_id, angle, product_id, promo_text)

        try:
            text = await call_qwen_vl_async(image_b64, prompt)
        except Exception as e:
            print(f"[ERROR] 多图生成失败:", e)
            text = "[生成失败]"

        results.append({
            "filename": file.filename or "未知文件",
            "text": text,
            "style": STYLES[style_id]["name"],
            "style_id": style_id,
            "angle": angle["name"],
        })

    return JSONResponse(content={
        "success": True,
        "data": {
            "store": store.get("name", ""),
            "store_tag": store.get("tag", ""),
            "total": len(results),
            "results": results,
        },
    })


@app.post("/api/evaluate")
async def evaluate(
    text: str = Form(...),
    store_id: str = Form("midin-ziyang"),
    style_id: str = Form("xiaohongshu"),
):
    if not text or len(text.strip()) < 5:
        raise HTTPException(400, "文案内容太短，无法评估")
    try:
        result = await evaluate_text_async(text.strip(), store_id, style_id)
        return JSONResponse(content={"success": True, "data": result})
    except Exception as e:
        print(f"[ERROR] 评估失败:", e)
        raise HTTPException(500, "评估失败，请稍后重试")


# ---------- 图片匹配款号 ----------

def _match_products(category: str, color: str, top_k: int = 5, brand: str = "") -> list:
    """根据识别的品类、颜色和品牌匹配 products.json"""
    if not category and not color:
        return []

    cat_lower = category.lower().strip() if category else ""
    color_lower = color.lower().strip() if color else ""
    brand_lower = brand.lower().strip() if brand else ""
    scored = []

    for pid, p in PRODUCTS.items():
        # 品牌筛选
        if brand_lower:
            p_brand = (p.get("品牌", "") or "").lower().strip()
            if brand_lower not in p_brand and p_brand not in brand_lower:
                continue
        score = 0
        p_cat = (p.get("品类", "") or "").lower().strip()
        p_color = (p.get("颜色", "") or "").lower().strip()

        # 品类匹配（模糊）
        if cat_lower and p_cat:
            if cat_lower == p_cat:
                score += 50
            elif cat_lower in p_cat or p_cat in cat_lower:
                score += 40

        # 颜色匹配（模糊）
        if color_lower and p_color:
            if color_lower == p_color:
                score += 40
            elif color_lower in p_color or p_color in color_lower:
                score += 30

        if score > 0:
            scored.append((score, pid, p))

    scored.sort(key=lambda x: -x[0])
    return [
        {
            "款号": pid,
            "商品名": p.get("商品名", ""),
            "品类": p.get("品类", ""),
            "颜色": p.get("颜色", ""),
            "面料": p.get("面料", ""),
            "置信度": min(100, s),
        }
        for s, pid, p in scored[:top_k]
    ]


@app.post("/api/match-product")
async def match_product(file: UploadFile = File(...), store_id: str = Form("")):
    """
    上传图片 → VL识别品类+颜色 → 匹配 products.json（按门店品牌筛选）→ 返回候选款号
    """
    # 获取门店品牌
    brand_filter = ""
    if store_id and store_id in STORES:
        brand_filter = STORES[store_id].get("brand", "")
    MAX_FILE_SIZE = 20 * 1024 * 1024
    if file.size and file.size > MAX_FILE_SIZE:
        raise HTTPException(400, "文件大小超过 20MB 限制")
    if file.content_type and not file.content_type.startswith('image/'):
        raise HTTPException(400, "仅支持图片文件")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(400, "上传文件为空")

    compressed = compress_image(raw_bytes)
    image_b64 = base64.b64encode(compressed).decode("utf-8")

    # 调用千问VL识别
    identify_prompt = """请仔细观察这张图片中的服装，从以下维度识别并输出JSON：

1. category：品类（连衣裙/半身裙/上衣/外套/裤子/毛织上衣/羽绒服/衬衫等）
2. color：颜色
3. fabric：面料（雪纺/真丝/纯棉/亚麻/羊毛/牛仔/蕾丝/针织/毛呢/聚酯纤维等，不确定就留空）
4. silhouette：版型（A字型/H型/X型/Oversize/修身/阔腿/鱼尾/茧型等，不确定就留空）
5. collar：领型（V领/圆领/方领/翻领/西装领/娃娃领/POLO领/立领/荡领等，不确定就留空）

只输出JSON，不要其他内容：
{"category": "品类", "color": "颜色", "fabric": "面料", "silhouette": "版型", "collar": "领型"}"""

    try:
        import asyncio
        loop = asyncio.get_event_loop()
        result_text = await loop.run_in_executor(None, call_qwen_vl, image_b64, identify_prompt)
    except Exception as e:
        print(f"[ERROR] 识别失败:", e)
        raise HTTPException(500, "图片识别失败")

    # 解析识别结果
    import json as json_mod
    category = ""
    color = ""
    try:
        json_start = result_text.find("{")
        json_end = result_text.rfind("}") + 1
        if json_start >= 0 and json_end > json_start:
            parsed = json_mod.loads(result_text[json_start:json_end])
            category = parsed.get("category", "")
            color = parsed.get("color", "")
            fabric_identified = parsed.get("fabric", "")
            silhouette_identified = parsed.get("silhouette", "")
            collar_identified = parsed.get("collar", "")
    except (json_mod.JSONDecodeError, ValueError):
        pass

    # 查询知识库
    fabric_knowledge = FABRICS.get(fabric_identified, {})
    silhouette_knowledge = SILHOUETTES.get(silhouette_identified, {})
    collar_knowledge = COLLARS.get(collar_identified, {})

    # 匹配 products.json（按门店品牌筛选）
    matches = _match_products(category, color, top_k=5, brand=brand_filter)

    return JSONResponse(content={
        "success": True,
        "data": {
            "识别品类": category,
            "识别颜色": color,
            "识别面料": fabric_identified,
            "识别版型": silhouette_identified,
            "识别领型": collar_identified,
            "面料知识": {
                "效果关键词": fabric_knowledge.get("表达方向", {}).get("效果展示", [])[:4],
                "搭配关键词": fabric_knowledge.get("表达方向", {}).get("搭配建议", [])[:3],
                "品类适配": fabric_knowledge.get("品类适配", {}).get(category, "") if category else "",
            } if fabric_knowledge else {},
            "版型知识": {
                "修饰效果": silhouette_knowledge.get("修饰效果", ""),
                "效果关键词": silhouette_knowledge.get("表达方向", {}).get("效果展示", [])[:3],
            } if silhouette_knowledge else {},
            "匹配数": len(matches),
            "候选": matches,
        },
    })


# ---------- 历史记录路由 ----------

@app.get("/api/history")
def get_history_route(page: int = 1, page_size: int = 20, store_id: str = "", keyword: str = ""):
    data = get_history(page, page_size, store_id, keyword)
    return JSONResponse(content={"success": True, "data": data})


@app.post("/api/history")
async def save_history_route(
    text: str = Form(...),
    store_id: str = Form(...),
    store_name: str = Form(...),
    style_id: str = Form(...),
    style_name: str = Form(...),
    angle: str = Form(""),
    thumbnail: str = Form(""),
):
    record_id = save_history(text, store_id, store_name, style_id, style_name, angle, thumbnail)
    return JSONResponse(content={"success": True, "data": {"id": record_id}})


@app.delete("/api/history/{record_id}")
def delete_history_route(record_id: int):
    delete_history(record_id)
    return JSONResponse(content={"success": True})


@app.delete("/api/history")
def clear_history_route():
    clear_all_history()
    return JSONResponse(content={"success": True})


# ---------- 静态文件服务（前端页面）----------
STATIC_DIR = BASE_DIR / "static"
if STATIC_DIR.exists():
    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"error": "Not found"}, status_code=404)
        file_path = STATIC_DIR / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(str(file_path))
        return FileResponse(str(STATIC_DIR / "index.html"))

    print(f"  前端页面: http://localhost:{PORT}/")


# ---------- 启动 ----------
def main():
    """启动入口（供 PyInstaller 打包使用）"""
    import uvicorn
    try:
        webbrowser.open(f"http://localhost:{PORT}/")
    except Exception:
        pass
    print(f"[服装文案智能体] 启动中...")
    print(f"  店铺数: {len(STORES)} | 文案风格: {len(STYLES)} | 写作角度池: {len(WRITING_ANGLES)}")
    uvicorn.run(app, host="0.0.0.0", port=PORT)


if __name__ == "__main__":
    main()
