"""文案评估模块：规则评分 + AI评分"""

import json

import dashscope
from dashscope import Generation

from config import DASHSCOPE_API_KEY
from knowledge import STORES, STYLES, BANNED_WORDS, EVALUATE_DIMENSIONS

RULE_SCORE_WEIGHT = 0.4
AI_SCORE_WEIGHT = 0.6


def rule_based_score(text: str, store_id: str) -> dict:
    """规则评分：检查基本功"""
    score = 40
    details = []

    # 1. 禁用词检查
    banned_found = [w for w in BANNED_WORDS if w in text]
    if banned_found:
        score -= len(banned_found) * 5
        details.append({"item": "禁用词", "status": "warning", "msg": f'包含禁用词：{"、".join(banned_found[:3])}'})
    else:
        details.append({"item": "禁用词", "status": "pass", "msg": "未发现套路化词汇"})

    # 2. 字数检查
    length = len(text)
    if 80 <= length <= 300:
        details.append({"item": "字数", "status": "pass", "msg": f"{length}字，长度合适"})
    elif length < 80:
        score -= 5
        details.append({"item": "字数", "status": "warning", "msg": f"仅{length}字，偏短"})
    else:
        score -= 5
        details.append({"item": "字数", "status": "warning", "msg": f"{length}字，偏长"})

    # 3. 店铺信息
    store = STORES.get(store_id, {})
    has_store_name = store.get("name", "") in text
    addr = store.get("address")
    has_address = bool(addr) and addr[:6] in text
    has_promo = any(kw in text for kw in ["减", "折", "券", "送", "满"]) if store.get("current_promo") else False

    info_score = 0
    if has_store_name:
        info_score += 5
        details.append({"item": "店名", "status": "pass", "msg": "包含店铺名"})
    else:
        details.append({"item": "店名", "status": "tip", "msg": "建议加入店铺名称"})

    if has_address:
        info_score += 5
        details.append({"item": "地址", "status": "pass", "msg": "包含地址信息"})
    else:
        details.append({"item": "地址", "status": "tip", "msg": "建议自然融入地址"})

    if has_promo:
        info_score += 5
        details.append({"item": "活动", "status": "pass", "msg": "包含优惠活动"})
    else:
        details.append({"item": "活动", "status": "tip", "msg": "建议提及当前活动"})

    score += info_score

    # 4. Emoji 检查
    emoji_count = sum(1 for c in text if ord(c) > 0x1F000)
    if 1 <= emoji_count <= 5:
        details.append({"item": "表情符号", "status": "pass", "msg": f"使用了{emoji_count}个emoji，恰到好处"})
    elif emoji_count == 0:
        details.append({"item": "表情符号", "status": "tip", "msg": "建议适当添加emoji增加亲和力"})
    else:
        score -= 3
        details.append({"item": "表情符号", "status": "warning", "msg": f"emoji过多（{emoji_count}个），建议控制在1-5个"})

    return {"score": max(0, min(40, score)), "details": details}


def ai_based_evaluation(text: str, store_id: str, style_id: str) -> dict:
    """AI评分：调用通义千问评估文案质量"""
    store = STORES.get(store_id, {})
    style = STYLES.get(style_id, {})

    prompt = f"""你是一位专业的电商文案评审专家。请评估下面这段女装文案的质量。

【店铺】{store.get('name', '')} · {store.get('city', '')}
【目标风格】{style.get('name', '')} — {style.get('desc', '')}

【文案内容】
{text}

请从以下5个维度分别打分（1-10分），并给出亮点和改进建议：

1. 创意性：文案是否有新意，避免套路化表达
2. 真实感：语气像不像真人店员推荐，是否自然亲切
3. 营销力：有没有让人想买的冲动，优惠信息是否突出
4. 完整度：店铺名、地址、活动等信息是否自然融入
5. 风格匹配：是否符合"{style.get('name', '')}"的风格定位

以JSON格式输出，不要包含其他内容：
{{
  "dimensions": {{
    "creativity": {{"score": 分数, "reason": "理由"}},
    "authenticity": {{"score": 分数, "reason": "理由"}},
    "persuasion": {{"score": 分数, "reason": "理由"}},
    "completeness": {{"score": 分数, "reason": "理由"}},
    "style_match": {{"score": 分数, "reason": "理由"}}
  }},
  "highlights": ["亮点1", "亮点2", "亮点3"],
  "improvements": ["改进建议1", "改进建议2"],
  "overall_comment": "综合评价一句话"
}}
"""

    response = Generation.call(
        model="qwen-turbo-latest",
        messages=[{"role": "user", "content": prompt}],
        max_tokens=1024,
        temperature=0.3,
        seed=42,
        result_format="message",
    )

    if response.status_code == 200:
        content = response.output.choices[0].message.content
        try:
            json_start = content.find("{")
            json_end = content.rfind("}") + 1
            if json_start >= 0 and json_end > json_start:
                return json.loads(content[json_start:json_end])
        except (json.JSONDecodeError, ValueError):
            pass
        return {"raw": content}
    else:
        return {"error": f"评估失败: {response.message}"}


def evaluate_text(text: str, store_id: str, style_id: str) -> dict:
    """综合评估：规则评分 + AI评分"""
    rule_result = rule_based_score(text, store_id)
    rule_score = rule_result["score"]

    # 保护：EVALUATE_DIMENSIONS 为空时不执行 AI 评分
    if not EVALUATE_DIMENSIONS:
        return {
            "total_score": round(rule_score, 1),
            "rule_score": rule_score,
            "ai_score": 0,
            "dimensions": [],
            "highlights": [],
            "improvements": [],
            "overall_comment": "评估维度未配置",
            "rule_details": rule_result["details"],
        }

    ai_raw = ai_based_evaluation(text, store_id, style_id)
    ai_score = 0
    dimensions = []

    if "dimensions" in ai_raw:
        dims = ai_raw["dimensions"]
        for d in EVALUATE_DIMENSIONS:
            did = d["id"]
            if did in dims:
                s = dims[did].get("score", 5)
                reason = dims[did].get("reason", "")
                ai_score += s
                dimensions.append({
                    "id": did,
                    "name": d["name"],
                    "score": s,
                    "max": 10,
                    "reason": reason,
                })
        ai_score = (ai_score / len(EVALUATE_DIMENSIONS)) * 6

    total = round(rule_score * RULE_SCORE_WEIGHT + ai_score * AI_SCORE_WEIGHT, 1)

    return {
        "total_score": total,
        "rule_score": rule_score,
        "ai_score": round(ai_score, 1),
        "dimensions": dimensions,
        "highlights": ai_raw.get("highlights", []),
        "improvements": ai_raw.get("improvements", []),
        "overall_comment": ai_raw.get("overall_comment", ""),
        "rule_details": rule_result["details"],
    }


async def evaluate_text_async(text: str, store_id: str, style_id: str) -> dict:
    """异步综合评估（放到线程池，避免阻塞事件循环）"""
    import asyncio
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, evaluate_text, text, store_id, style_id)
