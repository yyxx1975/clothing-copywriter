"""文案生成模块：图片处理 + Prompt 构建 + 通义千问 VL 调用"""

import base64
import random
import re
from io import BytesIO

from PIL import Image
import dashscope
from dashscope import MultiModalConversation

from config import DASHSCOPE_API_KEY, ENABLE_LOCAL_MODEL, OLLAMA_URL, OLLAMA_MODEL
from knowledge import STORES, STYLES, WRITING_ANGLES, BANNED_WORDS, PRODUCTS, FABRICS, COLLARS, SILHOUETTES, CATEGORY_TEMPLATES, classify_category


def _match_fabric(raw_fabric: str) -> dict:
    """从原始面料成分（如 50.3%绵羊毛 25.3%腈纶）中提取知识库命中的面料"""
    if not raw_fabric:
        return {}
    # 先精确匹配（原始串可能就是 羊毛 这种简单值）
    if raw_fabric in FABRICS:
        return FABRICS[raw_fabric]
    # 遍历知识库的每一个面料名，看是否出现在原始成分中
    matched = []
    for name, info in FABRICS.items():
        if name in raw_fabric:
            matched.append((name, info))
    if not matched:
        return {}
    # 如果有多个命中，取成分占比最高的优先
    best = matched[0][1]
    # 合并多个面料的关键信息
    visual = []
    tactile = []
    keywords = set()
    for _, info in matched:
        if info.get("视觉特征"):
            visual.append(info["视觉特征"])
        if info.get("触感体感"):
            tactile.append(info["触感体感"])
        if info.get("表达方向", {}).get("效果展示"):
            keywords.update(info["表达方向"]["效果展示"])
    return {
        "视觉特征": "；".join(visual[:3]),
        "触感体感": "；".join(tactile[:3]),
        "表达方向": {"效果展示": list(keywords)[:6]},
        # 品类适配取第一个命中的
        "品类适配": matched[0][1].get("品类适配", {}),
        "_matched_names": [n for n, _ in matched],
    }


def compress_image(image_bytes: bytes, max_size: int = 1024) -> bytes:
    """压缩图片到指定最大尺寸，减少API传输量"""
    img = Image.open(BytesIO(image_bytes))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    w, h = img.size
    if w > max_size or h > max_size:
        ratio = max_size / max(w, h)
        img = img.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def build_prompt(store_id: str, style_id: str, angle: dict, product_id: str = "", promo_text: str = "") -> str:
    """构建发送给大模型的提示词"""
    store = STORES.get(store_id, STORES.get("midin-ziyang", {}))
    style = STYLES.get(style_id, {})

    if not store or not style:
        return ""

    # 如果传了款号，注入货品精确信息
    product_info = ""
    if product_id and product_id in PRODUCTS:
        p = PRODUCTS[product_id]
        info_lines = [
            f"- 款号：{p.get('款号', '')}",
            f"- 商品名：{p.get('商品名', '')}",
            f"- 品类：{p.get('品类', '')}",
            f"- 颜色：{p.get('颜色', '')}",
            f"- 面料：{p.get('面料', '')}",
            f"- 版型：{p.get('版型', '')}",
        ]
        if p.get('领型'):
            info_lines.append(f"- 领型：{p['领型']}")
        if p.get('袖型'):
            info_lines.append(f"- 袖型：{p['袖型']}")
        if p.get('裙长') or p.get('裤长'):
            info_lines.append(f"- 长度：{p.get('裙长') or p.get('裤长', '')}")
        if p.get('适用场景'):
            info_lines.append(f"- 适用场景：{'/'.join(p['适用场景'])}")
        if p.get('风格标签'):
            info_lines.append(f"- 风格标签：{'/'.join(p['风格标签'])}")
        if p.get('详情描述'):
            info_lines.append(f"- 商品详情：{p['详情描述']}")
        product_info = "\n".join(info_lines)

    # 服装专业知识注入
    knowledge_blocks = []
    category_guide = ""
    if product_id and product_id in PRODUCTS:
        prod = PRODUCTS[product_id]
        cat_raw = prod.get("品类", "")
        fabric_raw = prod.get("面料", "")
        prod_name = prod.get("商品名", "")

        # 品类模糊归类
        template_key = classify_category(cat_raw, prod_name)
        tmpl = CATEGORY_TEMPLATES.get(template_key, {}) if template_key else {}

        # 品类指导（必提维度 + 调性 + 场景）
        if tmpl:
            bits = []
            if tmpl.get("必提维度"):
                bits.append(f"必须重点描述：{'、'.join(tmpl['必提维度'])}")
            if tmpl.get("选提维度"):
                bits.append(f"如适用可提：{'、'.join(tmpl['选提维度'])}")
            if tmpl.get("调性关键词"):
                bits.append(f"整体调性：{'、'.join(tmpl['调性关键词'])}")
            if tmpl.get("常见场景"):
                bits.append(f"适用场景：{'/'.join(tmpl['常见场景'])}")
            category_guide = "\n".join(bits)

        # 面料知识（成分解析匹配）
        fabric_knowledge = _match_fabric(fabric_raw)
        if fabric_knowledge:
            names = fabric_knowledge.get("_matched_names", [])
            lines = [f"面料成分：{fabric_raw}", f"  匹配知识库：{'、'.join(names)}"]
            if fabric_knowledge.get("视觉特征"):
                lines.append(f"  视觉：{fabric_knowledge['视觉特征']}")
            if fabric_knowledge.get("触感体感"):
                lines.append(f"  触感：{fabric_knowledge['触感体感']}")
            cat_adapt = fabric_knowledge.get("品类适配", {})
            for ck in [template_key, cat_raw]:
                if ck in cat_adapt:
                    lines.append(f"  写法：{cat_adapt[ck]}")
                    break
            if fabric_knowledge.get("表达方向", {}).get("效果展示"):
                kw = fabric_knowledge["表达方向"]["效果展示"]
                lines.append(f"  文案关键词：{'、'.join(kw[:6])}")
            knowledge_blocks.append("\n".join(lines))

    # 活动信息：优先使用传入的促销文字，其次使用店铺默认活动
    active_promo = promo_text if promo_text else store.get('current_promo', '')

    prompt_parts = [f"""你是一位在{store.get('name', '')}（{store.get('city', '')}）工作了3年的店员，性格开朗，眼光好，经常帮顾客搭配衣服。

【店铺信息】
- 店名：{store.get('name', '')} · {store.get('city', '')}
- 地址：{store.get('address', '')}
- 营业时间：{store.get('hours', '')}
- 定位：{store.get('positioning', '')}
- 价格区间：{store.get('price_range', '')}
- 会员折扣：{store.get('member_discount', '')}
- 当前活动：{active_promo}
"""]

    if product_info:
        prompt_parts.append(f"""
【货品信息】（请基于以下精确信息撰写，不要编造）
{product_info}
""")

    if knowledge_blocks:
        prompt_parts.append(f"""
【服装专业知识】（请基于以下专业知识撰写文案，不要编造）
{chr(10).join(knowledge_blocks)}
""")

    prompt_parts.append(f"""【写作要求】
1. 风格：{style.get('name', '')} —— {style.get('desc', '')}
2. 角度：采用「{angle.get('name', '')}」角度来写 —— {angle.get('instruction', '')}
3. 语气：像真人店员在推荐，亲切但不做作，不要机械化的"这款衣服很漂亮"式描述
4. 长度：{style_id}模式下80-200字
5. 店名和地址自然地融入文案中，不要生硬地罗列""")
    if category_guide:
        prompt_parts.append(f"""
【品类指导】（本条单品属于「{template_key}」品类，请按以下方向组织内容）
{category_guide}
""")
    prompt_parts.append(f"""
【禁止使用以下套路词汇】

【禁止使用以下套路词汇】
{', '.join(BANNED_WORDS) if BANNED_WORDS else '无'}

【任务】
请仔细观察这张图片中的服装（款式、颜色、面料、设计细节、整体风格），然后按要求生成文案。
""")

    prompt = "\n".join(prompt_parts)
    return prompt


def post_process(text: str) -> str:
    """后处理：检查禁用词，微调结果"""
    for word in BANNED_WORDS:
        if word in text:
            text = text.replace(word, "**")
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def call_qwen_vl(image_base64: str, prompt: str) -> str:
    """调用通义千问VL API"""
    messages = [
        {
            "role": "user",
            "content": [
                {"image": f"data:image/jpeg;base64,{image_base64}"},
                {"text": prompt},
            ],
        }
    ]
    response = MultiModalConversation.call(
        model="qwen-vl-max",
        messages=messages,
        max_tokens=1024,
        temperature=0.9,
        top_p=0.9,
        seed=random.randint(1, 99999),
    )

    if response.status_code == 200:
        try:
            content = response.output.choices[0].message.content[0]["text"]
        except (AttributeError, IndexError, KeyError, TypeError) as e:
            raise RuntimeError(f"API返回值结构异常: {e}")
        return post_process(content)
    else:
        raise RuntimeError(
            f"API调用失败: status={response.status_code}, msg={response.message}"
        )


def call_ollama(image_base64: str, prompt: str) -> str:
    """调用本地 Ollama 模型（qwen2-vl）"""
    import requests
    url = f"{OLLAMA_URL}/api/generate"
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "images": [image_base64],
        "stream": False,
        "options": {"temperature": 0.7},
    }
    resp = requests.post(url, json=payload, timeout=60)
    if resp.status_code == 200:
        data = resp.json()
        text = data.get("response", "")
        if text:
            return post_process(text)
        raise RuntimeError("Ollama 返回空响应")
    raise RuntimeError(f"Ollama 返回错误: status={resp.status_code}")


async def call_qwen_vl_async(image_base64: str, prompt: str) -> str:
    """异步调用：先试本地 Ollama，失败则走通义千问 API"""
    import asyncio
    loop = asyncio.get_event_loop()

    if ENABLE_LOCAL_MODEL:
        try:
            return await loop.run_in_executor(None, call_ollama, image_base64, prompt)
        except Exception as e:
            print(f"[INFO] 本地模型不可用，切换到云端: {e}")
    else:
        print("[INFO] 本地模型已禁用，直接走云端")

    # fallback 到通义千问 API
    return await loop.run_in_executor(None, call_qwen_vl, image_base64, prompt)
