import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 60000, // 通义千问VL可能需要较长时间
});

export interface Store {
  id: string;
  name: string;
  tag: string;
}

export interface Style {
  id: string;
  name: string;
  desc: string;
}

export interface GenerateResult {
  text: string;
  store: string;
  store_tag: string;
  style: string;
  angle: string;
}

export interface BatchResult {
  style: string;
  style_id: string;
  angle: string;
  text: string;
}

export interface BatchGenerateResult {
  store: string;
  store_tag: string;
  results: BatchResult[];
}

/** 获取店铺列表 */
export async function fetchStores(): Promise<Store[]> {
  const res = await api.get('/stores');
  return res.data;
}

/** 获取文案风格列表 */
export async function fetchStyles(): Promise<Style[]> {
  const res = await api.get('/styles');
  return res.data;
}

/** 单条生成 */
export async function generate(
  file: File,
  storeId: string,
  styleId: string,
  productId: string = '',
  promoText: string = ''
): Promise<GenerateResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('store_id', storeId);
  form.append('style_id', styleId);
  if (productId) form.append('product_id', productId);
  if (promoText) form.append('promo_text', promoText);
  const res = await api.post('/generate', form);
  return res.data.data;
}

/** 批量生成（3种风格） */
export async function generateBatch(
  file: File,
  storeId: string,
  productId: string = '',
  promoText: string = ''
): Promise<BatchGenerateResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('store_id', storeId);
  if (productId) form.append('product_id', productId);
  if (promoText) form.append('promo_text', promoText);
  const res = await api.post('/generate-batch', form);
  return res.data.data;
}

// ---------- 评估接口 ----------

export interface EvalDimension {
  id: string;
  name: string;
  score: number;
  max: number;
  reason: string;
}

export interface EvalRuleDetail {
  item: string;
  status: string;
  msg: string;
}

export interface EvalResult {
  total_score: number;
  rule_score: number;
  ai_score: number;
  dimensions: EvalDimension[];
  highlights: string[];
  improvements: string[];
  overall_comment: string;
  rule_details: EvalRuleDetail[];
}

export interface EvalResponse {
  success: boolean;
  data: EvalResult;
}

// ---------- 批量多图接口 ----------

export interface BatchFileItem {
  filename: string;
  text: string;
  style: string;
  style_id: string;
  angle: string;
}

export interface BatchFileResult {
  store: string;
  store_tag: string;
  total: number;
  results: BatchFileItem[];
}

/** 批量上传多张图片，每张生成文案 */
export async function generateBatchFiles(
  files: File[],
  storeId: string,
  styleId: string,
  productId: string = '',
  promoText: string = ''
): Promise<BatchFileResult> {
  const form = new FormData();
  files.forEach((f) => form.append('files', f));
  form.append('store_id', storeId);
  form.append('style_id', styleId);
  if (productId) form.append('product_id', productId);
  if (promoText) form.append('promo_text', promoText);
  const res = await api.post('/generate-batch-files', form, { timeout: 300000 });
  return res.data.data;
}

/** 评估文案质量 */
export async function evaluateText(
  text: string,
  storeId: string,
  styleId: string
): Promise<EvalResult> {
  const form = new FormData();
  form.append('text', text);
  form.append('store_id', storeId);
  form.append('style_id', styleId);
  const res = await api.post('/evaluate', form, { timeout: 30000 });
  return res.data.data;
}

// ---------- 货品知识库接口 ----------

export interface Product {
  款号: string;
  品类: string;
  商品名: string;
  颜色: string;
  面料: string;
  版型: string;
  领型?: string;
  袖型?: string;
  裙长?: string;
  裤长?: string;
  适用场景?: string[];
  风格标签?: string[];
  库存?: number;
  售价?: number;
  详情描述?: string;
}

export interface ProductListData {
  items: Product[];
  total: number;
}

/** 按款号/商品名搜索货品 */
export async function searchProducts(keyword: string = ''): Promise<ProductListData> {
  const res = await api.get('/products', { params: { keyword } });
  return res.data.data;
}

// ---------- 历史记录接口 ----------

export interface HistoryItem {
  id: number;
  text: string;
  store_id: string;
  store_name: string;
  style_id: string;
  style_name: string;
  angle: string;
  thumbnail: string;
  created_at: string;
}

export interface HistoryListData {
  items: HistoryItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

/** 获取历史记录列表 */
export async function fetchHistory(
  page: number = 1,
  pageSize: number = 20,
  storeId: string = '',
  keyword: string = ''
): Promise<HistoryListData> {
  const res = await api.get('/history', {
    params: { page, page_size: pageSize, store_id: storeId, keyword },
  });
  return res.data.data;
}

/** 保存历史记录 */
export async function saveHistory(
  text: string,
  storeId: string,
  storeName: string,
  styleId: string,
  styleName: string,
  angle: string = '',
  thumbnail: string = ''
): Promise<{ id: number }> {
  const form = new FormData();
  form.append('text', text);
  form.append('store_id', storeId);
  form.append('store_name', storeName);
  form.append('style_id', styleId);
  form.append('style_name', styleName);
  form.append('angle', angle);
  form.append('thumbnail', thumbnail);
  const res = await api.post('/history', form);
  return res.data.data;
}

/** 删除单条历史记录 */
export async function deleteHistory(id: number): Promise<void> {
  await api.delete(`/history/${id}`);
}

/** 清空全部历史记录 */
export async function clearHistory(): Promise<void> {
  await api.delete('/history');
}
