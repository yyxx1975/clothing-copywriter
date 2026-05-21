"""
products.json 生成器
支持从多种数据源导入货品信息：
  1. 蜜町商品导入模板 (.xls)
  2. SEVEN ΛM 退货/进货 CSV (.xlsx)
用法: python sync_products.py <数据源文件>
"""

import json
import os
import sys
from pathlib import Path

# products.json 输出路径（同时写入 knowledge 和 data 目录）
BASE = Path(__file__).parent
OUTPUT_PATHS = [
    BASE / "knowledge" / "products.json",
    BASE / "data" / "products.json",
]


def load_midin_template(filepath: str) -> dict:
    """从蜜町商品导入模板 (.xls) 导入货品"""
    import xlrd

    products = {}
    workbook = xlrd.open_workbook(filepath)
    sheet = workbook.sheet_by_index(0)

    for r in range(1, sheet.nrows):
        货号 = str(sheet.cell_value(r, 0)).strip()
        if not 货号 or 货号 == "ceshi01":
            continue

        name = str(sheet.cell_value(r, 5) or "").strip()
        color = str(sheet.cell_value(r, 2) or "").strip()
        fabric = str(sheet.cell_value(r, 13) or "").strip()
        cat1 = str(sheet.cell_value(r, 9) or "").strip()
        cat2 = str(sheet.cell_value(r, 10) or "").strip()
        brand = str(sheet.cell_value(r, 8) or "").strip()
        season = str(sheet.cell_value(r, 7) or "").strip()
        year_val = sheet.cell_value(r, 6)
        year = str(int(year_val)) if year_val else ""

        # 从货号解析产地
        origin = ""
        for ch in 货号:
            if ch in ("H", "G"):
                origin = {"H": "杭州", "G": "广州"}.get(ch, "")
                break

        products[货号] = {
            "款号": 货号,
            "商品名": name or "未知商品",
            "品类": cat2 or cat1 or "",
            "品牌": brand or "蜜町",
            "颜色": color,
            "面料": fabric,
            "年份": year,
            "季节": season,
            "产地": origin,
        }

    return products


def load_midin_stock(filepath: str) -> dict:
    """从蜜町库存模板 (.xls) 导入货品（补充颜色信息）"""
    import xlrd

    products = {}
    workbook = xlrd.open_workbook(filepath)
    sheet = workbook.sheet_by_index(0)

    for r in range(1, sheet.nrows):
        货号 = str(sheet.cell_value(r, 0)).strip()
        color = str(sheet.cell_value(r, 1) or "").strip()
        stock = sheet.cell_value(r, 4) if r < sheet.nrows else 0

        if not 货号 or 货号 == "ceshi01":
            continue

        products[货号] = {
            "款号": 货号,
            "颜色": color,
            "库存": int(stock) if stock else 0,
        }

    return products


def load_seven_am_csv(filepath: str) -> dict:
    """从 SEVEN ΛM 商品资料 CSV 导入货品"""
    import csv
    from collections import OrderedDict

    products = OrderedDict()
    with open(filepath, "r", encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        for i, row in enumerate(reader):
            if i == 0:
                continue
            code = row[0].strip().rstrip("\t") if len(row) > 0 else ""
            if not code:
                continue

            name = (row[1] or "").strip().rstrip("\t") if len(row) > 1 else ""
            color = (row[3] or "").strip().rstrip("\t") if len(row) > 3 else ""
            brand = (row[11] or "").strip().replace("\xa0", "") if len(row) > 11 else ""
            season = (row[13] or "").strip().rstrip("\t") if len(row) > 13 else ""
            cat = (row[14] or "").strip().rstrip("\t") if len(row) > 14 else ""
            year_val = (row[18] or "").strip().rstrip("\t") if len(row) > 18 else ""
            fabric = (row[22] or "").strip().rstrip("\t") if len(row) > 22 else ""

            # 同一款号只保留第一条（按尺码去重）
            if code not in products:
                products[code] = {
                    "款号": code,
                    "商品名": name or "未知商品",
                    "品类": cat,
                    "品牌": brand or "SEVEN ΛM服饰",
                    "颜色": color,
                    "面料": fabric,
                    "年份": year_val,
                    "季节": season,
                    "产地": "",
                }

    return dict(products)


def load_midin_csv(filepath: str) -> dict:
    """从蜜町商品 CSV 导入货品"""
    import csv
    from collections import OrderedDict

    products = OrderedDict()
    with open(filepath, "r", encoding="gbk") as f:
        reader = csv.reader(f)
        for i, row in enumerate(reader):
            if i == 0:
                continue
            code = row[0].strip() if len(row) > 0 else ""
            if not code:
                continue

            name = (row[5] or "").strip() if len(row) > 5 else ""
            color = (row[2] or "").strip() if len(row) > 2 else ""
            brand = (row[8] or "").strip() if len(row) > 8 else ""
            season = (row[7] or "").strip() if len(row) > 7 else ""
            cat2 = (row[10] or "").strip() if len(row) > 10 else ""
            cat1 = (row[9] or "").strip() if len(row) > 9 else ""
            cat = cat2 or cat1
            year_val = (row[6] or "").strip() if len(row) > 6 else ""
            fabric = (row[13] or "").strip() if len(row) > 13 else ""

            # 同一款号只保留第一条（按尺码去重）
            if code not in products:
                products[code] = {
                    "款号": code,
                    "商品名": name or "未知商品",
                    "品类": cat,
                    "品牌": brand or "蜜町MiDin",
                    "颜色": color,
                    "面料": fabric,
                    "年份": year_val,
                    "季节": season,
                    "产地": "",
                }

    return dict(products)


def load_seven_am_xlsx(filepath: str) -> dict:
    """从 SEVEN ΛM 退货/进货表 (.xlsx) 导入货品"""
    import zipfile
    import xml.etree.ElementTree as ET

    products = {}

    with zipfile.ZipFile(filepath) as z:
        # 读共享字符串
        strings_xml = z.read("xl/sharedStrings.xml")
        root = ET.fromstring(strings_xml)
        ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        strings = [
            si.find(".//s:t", ns).text if si.find(".//s:t", ns) is not None else ""
            for si in root.findall(".//s:si", ns)
        ]

        # 读 sheet1
        sheet_xml = z.read("xl/worksheets/sheet1.xml")
        sheet_root = ET.fromstring(sheet_xml)
        rows = sheet_root.findall(".//s:row", ns)

        for idx, row in enumerate(rows):
            if idx == 0:
                continue  # 跳过表头
            cells = row.findall(".//s:c", ns)
            row_data = []
            for cell in cells:
                v = cell.find("s:v", ns)
                cell_type = cell.get("t", "")
                if v is not None:
                    if cell_type == "s":
                        row_data.append(strings[int(v.text)])
                    else:
                        row_data.append(v.text or "")
                else:
                    row_data.append("")

            if len(row_data) < 14:
                continue

            code = row_data[0].strip()
            name = (row_data[2] or "").strip()
            cat = (row_data[13] or "").strip()
            season = (row_data[12] or "").strip()
            brand = (row_data[10] or "").strip()

            if not code or not name:
                continue

            # 从货号解析年份
            year = ""
            if code.startswith("SΛ"):
                # SΛ25D11000235 → 25
                yr = code[2:4]
                if yr.isdigit():
                    year = f"20{yr}"

            products[code] = {
                "款号": code,
                "商品名": name,
                "品类": cat,
                "品牌": brand.replace("\xa0", "").strip(),
                "颜色": "",
                "面料": "",
                "年份": year,
                "季节": season,
                "产地": "",
            }

    return products


def merge_products(existing: dict, new: dict) -> dict:
    """合并新旧数据，新数据覆盖旧数据"""
    merged = dict(existing)
    for k, v in new.items():
        if k in merged:
            merged[k].update(v)
        else:
            merged[k] = v
    return merged


def main():
    if len(sys.argv) < 2:
        print("用法: python sync_products.py <数据文件>")
        print("支持: .xls (蜜町模板)  .xlsx (SEVEN ΛM 退货表)")
        sys.exit(1)

    filepath = sys.argv[1]
    if not os.path.exists(filepath):
        print(f"文件不存在: {filepath}")
        sys.exit(1)

    # 检测文件类型（读文件头魔数）
    with open(filepath, "rb") as f:
        magic = f.read(4)

    ext = os.path.splitext(filepath)[1].lower()

    # xlsx/docx 本质是 ZIP（PK\x03\x04）
    if magic[:2] == b"PK":
        print("检测到 SEVEN ΛM 数据表 (ZIP/xlsx)")
        new_products = load_seven_am_xlsx(filepath)
    elif ext == ".csv":
        # 区分蜜町CSV和SEVEN ΛM CSV（读第一行判断）
        import csv as csv_mod
        with open(filepath, "r", encoding="gbk") as f:
            first_row = next(csv_mod.reader(f))
        if "供应商" in first_row and "颜色" in first_row:
            print("检测到蜜町商品资料 (CSV)")
            new_products = load_midin_csv(filepath)
        else:
            print("检测到 SEVEN ΛM 商品资料 (CSV)")
            new_products = load_seven_am_csv(filepath)
    elif ext == ".xls":
        # 区分蜜町商品模板（21列）和库存模板（6列）
        import xlrd
        temp_book = xlrd.open_workbook(filepath)
        temp_sheet = temp_book.sheet_by_index(0)
        ncols = temp_sheet.ncols
        if ncols >= 15:
            print("检测到蜜町商品模板 (.xls)")
            new_products = load_midin_template(filepath)
        else:
            print("检测到蜜町库存模板 (.xls)")
            new_products = load_midin_stock(filepath)
    else:
        print(f"不支持的文件格式: {ext} (魔数: {magic.hex()})")
        sys.exit(1)

    print(f"导入 {len(new_products)} 条货品")

    # 读取已有数据
    existing = {}
    if OUTPUT_PATH.exists():
        with open(OUTPUT_PATH, "r", encoding="utf-8") as f:
            existing = json.load(f)
        print(f"已有知识库 {len(existing)} 条")

    # 合并
    merged = merge_products(existing, new_products)
    print(f"合并后共 {len(merged)} 条")

    # 按款号排序写入（写入两个目录）
    sorted_items = sorted(merged.items(), key=lambda x: x[0])
    for path in OUTPUT_PATHS:
        path.parent.mkdir(exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(dict(sorted_items), f, ensure_ascii=False, indent=2)
        print(f"已写入: {path}")


if __name__ == "__main__":
    main()
