import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Button, message, Tabs, AutoComplete } from 'antd';
import { ThunderboltOutlined, ClockCircleOutlined } from '@ant-design/icons';
import LaunchPage from './components/LaunchPage';
import Uploader from './components/Uploader';
import MultiUploader from './components/MultiUploader';
import VideoUploader from './components/VideoUploader';
import type { FrameItem } from './components/VideoUploader';
import StoreSelector from './components/StoreSelector';
import StyleSelector from './components/StyleSelector';
import ResultCard from './components/ResultCard';
import EvaluationCard from './components/EvaluationCard';
import HistoryPanel from './components/HistoryPanel';
import {
  fetchStores,
  fetchStyles,
  generate,
  generateBatch,
  generateBatchFiles,
  evaluateText,
  saveHistory,
  searchProducts,
  type Store,
  type Style,
  type GenerateResult,
  type BatchResult,
  type EvalResult,
  type BatchFileResult,
  type Product,
  type HistoryItem,
} from './services/api';

const App: React.FC = () => {
  // ---------- 登录状态 ----------
  const [loggedIn, setLoggedIn] = useState(false);
  const [loginStoreId, setLoginStoreId] = useState('');
  const [loginStoreName, setLoginStoreName] = useState('');
  const [loginStoreTag, setLoginStoreTag] = useState('');

  const handleLogin = (storeId: string, storeName: string, storeTag: string) => {
    setLoginStoreId(storeId);
    setLoginStoreName(storeName);
    setLoginStoreTag(storeTag);
    setLoggedIn(true);
  };

  // ---------- 状态 ----------
  const [stores, setStores] = useState<Store[]>([]);
  const [styles, setStyles] = useState<Style[]>([]);
  const [storeId, setStoreId] = useState('midin-ziyang');
  const [styleId, setStyleId] = useState('xiaohongshu');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [batchStore, setBatchStore] = useState('');
  const [mode, setMode] = useState<'single' | 'batch' | 'batch-files' | 'video'>('single');
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [evalResult, setEvalResult] = useState<EvalResult | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [promoText, setPromoText] = useState('');

  // 批量多图状态
  const [batchFileItems, setBatchFileItems] = useState<any[]>([]);
  const [batchFileResults, setBatchFileResults] = useState<BatchFileResult | null>(null);
  const [batchFileLoading, setBatchFileLoading] = useState(false);

  // 视频模式状态
  const [videoFrames, setVideoFrames] = useState<FrameItem[]>([]);
  const [videoExtracting, setVideoExtracting] = useState(false);

  // 货品知识库状态
  const [productSearchText, setProductSearchText] = useState('');
  const [productOptions, setProductOptions] = useState<{ value: string; label: string }[]>([]);
  const [productInfo, setProductInfo] = useState<Product | null>(null);
  const [productId, setProductId] = useState('');

  // 登录后同步门店
  useEffect(() => {
    if (loggedIn && loginStoreId) {
      setStoreId(loginStoreId);
    }
  }, [loggedIn, loginStoreId]);

  // ---------- 初始化 ----------
  useEffect(() => {
    fetchStores()
      .then(setStores)
      .catch(() => message.error('获取店铺列表失败'));
    fetchStyles()
      .then(setStyles)
      .catch(() => message.error('获取文案风格失败'));
  }, []);

  // 预览URL管理
  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setPreviewUrl(null);
    }
  }, [file]);

  // ---------- 货品搜索 ----------
  const handleProductSearch = useCallback(async (val: string) => {
    if (!val || val.length < 1) {
      setProductOptions([]);
      return;
    }
    try {
      const res = await searchProducts(val);
      setProductOptions(
        res.items.map((p) => ({
          value: p.款号,
          label: `[${p.款号}] ${p.商品名} (${p.颜色}/${p.面料})`,
        }))
      );
    } catch {
      setProductOptions([]);
    }
  }, []);

  const handleProductSelect = useCallback((val: string) => {
    // 从 PRODUCTS 中匹配（通过 API 再查一次确保完整数据）
    searchProducts(val).then((res) => {
      const found = res.items.find((p) => p.款号 === val);
      if (found) {
        setProductInfo(found);
        setProductId(found.款号);
        setProductSearchText(`[${found.款号}] ${found.商品名}`);
      }
    });
  }, []);

  // ---------- 生成 ----------
  const handleGenerate = useCallback(async () => {
    const currentMode = modeRef.current;
    if (currentMode === 'single' || currentMode === 'batch') {
      if (!file) {
        message.warning('请先上传一张图片');
        return;
      }
    }
    setLoading(true);
    setResult(null);
    setBatchResults([]);
    setEvalResult(null);

    try {
      if (currentMode === 'single') {
        const res = await generate(file!, storeId, styleId, productId, promoText);
        setResult(res);
        message.success('文案生成完成！');

        // 自动评估
        setEvalLoading(true);
        try {
          const evalRes = await evaluateText(res.text, storeId, styleId);
          setEvalResult(evalRes);
        } catch {
          // 评估失败不影响主流程
        } finally {
          setEvalLoading(false);
        }
        // 自动保存历史记录
        try {
          if (!res?.text) return;
          const store = stores.find((s) => s.id === storeId);
          const style = styles.find((s) => s.id === styleId);
          saveHistory(
            res.text, storeId,
            store?.name || storeId,
            styleId,
            style?.name || styleId,
            res.angle
          ).catch((e) => console.warn('保存历史记录失败', e));
        } catch (e) { console.warn('保存历史记录失败', e); }
      } else if (mode === 'batch') {
        const res = await generateBatch(file!, storeId, productId, promoText);
        setBatchResults(res.results);
        setBatchStore(res.store);
        message.success('文案生成完成！');
        // 自动保存历史记录（每条）
        try {
          const store = stores.find((s) => s.id === storeId);
          res.results.forEach((r) => {
            if (!r?.text) return;
            saveHistory(
              r.text, storeId,
              store?.name || storeId,
              r.style_id, r.style,
              r.angle
            ).catch((e) => console.warn('保存历史记录失败', e));
          });
        } catch (e) { console.warn('保存历史记录失败', e); }
      } else {
        // batch-files 或 video: 批量生成
        const items = currentMode === 'video' ? videoFrames : batchFileItems;
        if (items.length === 0) {
          message.warning(currentMode === 'video' ? '请先上传视频并提取帧' : '请先上传图片');
          return;
        }
        setBatchFileLoading(true);
        setBatchFileResults(null);
        try {
          const files = items.map((item: any) => item.file);
          const res = await generateBatchFiles(files, storeId, styleId, productId, promoText);
          setBatchFileResults(res);
          message.success(`${res.total} 张图片文案全部生成完成！`);
        } catch (err2: any) {
          const msg2 = err2?.response?.data?.detail || err2.message || '生成失败';
          message.error(msg2);
        } finally {
          setBatchFileLoading(false);
        }
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || '生成失败';
      message.error(msg);
    } finally {
      setLoading(false);
    }
  }, [file, storeId, styleId, mode]);

  // ---------- 导出 ----------
  const exportResults = useCallback((items: { style: string; angle: string; text: string }[], title: string) => {
    // CSV 转义：双引号内的双引号加倍
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const header = '风格,写作角度,文案内容';
    const rows = items.map((r) => [esc(r.style), esc(r.angle), esc(r.text)].join(','));
    const csv = '\uFEFF' + header + '\n' + rows.join('\n'); // BOM for Excel UTF-8

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  // ---------- 渲染 ----------
  if (!loggedIn) {
    return <LaunchPage onEnter={handleLogin} />;
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(180deg, #fdfaf4 0%, #f5f0e8 50%, #e8dcc8 100%)' }}>
      {/* 顶栏 */}
      <header className="sticky top-0 z-10" style={{ background: 'rgba(253,250,244,0.85)', backdropFilter: 'blur(16px)', borderBottom: '1px solid #ebe3d6' }}>
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between">
          <h1 className="text-lg font-bold flex items-center gap-2 tracking-wide" style={{ color: '#4a4236' }}>
            <span className="text-xl">👗</span>
            服装文案智能体
            <span className="text-xs font-normal ml-1 px-2 py-0.5 rounded-full" style={{ background: '#f8f1e0', color: '#95774a' }}>v0.1</span>
          </h1>
          <button
            onClick={() => setHistoryOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-sm rounded-xl transition-all duration-200"
            style={{ background: '#fff', border: '1px solid #ebe3d6', color: '#736752' }}
          >
            <ClockCircleOutlined />
            历史记录
          </button>
        </div>
      </header>

      {/* 主内容 */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* 左侧：上传+配置 */}
          <div className="lg:col-span-2 space-y-5">
            {/* 上传区 */}
            {mode === 'batch-files' ? (
              <MultiUploader
                files={batchFileItems}
                loading={batchFileLoading}
                onChange={setBatchFileItems}
              />
            ) : mode === 'video' ? (
              <VideoUploader
                frames={videoFrames}
                loading={batchFileLoading}
                onFramesChange={setVideoFrames}
                onExtractStart={() => setVideoExtracting(true)}
                onExtractEnd={() => setVideoExtracting(false)}
              />
            ) : (
              <Uploader
                file={file}
                previewUrl={previewUrl}
                loading={loading}
                onFileChange={(f) => {
                  setFile(f);
                  setResult(null);
                  setBatchResults([]);
                }}
              />
            )}

            {/* 店铺选择 */}
            <div className="luxury-card p-4">
              <StoreSelector stores={stores} selected={storeId} onChange={setStoreId} />
            </div>

            {/* 文案风格 */}
            {mode !== 'batch' && (
              <div className="luxury-card p-4">
                <StyleSelector styles={styles} selected={styleId} onChange={setStyleId} />
              </div>
            )}

            {/* 当前活动 */}
            <div className="luxury-card p-4">
              <p className="text-xs font-medium mb-2 tracking-wider uppercase" style={{ color: '#bfb097' }}>
                当前活动 <span className="font-normal normal-case tracking-normal" style={{ color: '#a6987a' }}>（选填）</span>
              </p>
              <textarea
                value={promoText}
                onChange={(e) => setPromoText(e.target.value)}
                placeholder="例：国庆全场8折，满300送围巾..."
                className="w-full text-sm rounded-xl p-3 resize-none"
                style={{ border: '1px solid #ebe3d6', outline: 'none', color: '#4a4236', background: '#faf8f5' }}
                rows={2}
              />
            </div>

            {/* 模式切换 */}
            <div className="luxury-card p-4">
              <p className="text-xs font-medium mb-2 tracking-wider uppercase" style={{ color: '#bfb097' }}>生成模式</p>
              <Tabs
                activeKey={mode}
                onChange={(k: string) => {
                  setMode(k as 'single' | 'batch' | 'batch-files' | 'video');
                  setResult(null);
                  setBatchResults([]);
                  setBatchFileResults(null);
                  setEvalResult(null);
                  setVideoFrames([]);
                }}
                items={[
                  { key: 'single', label: '选风格生成' },
                  { key: 'batch', label: '一键出三种' },
                  { key: 'batch-files', label: '批量多图' },
                  { key: 'video', label: '视频抽帧' },
                ]}
                size="small"
              />
              <p className="text-xs mt-1" style={{ color: '#a6987a' }}>
                {mode === 'single' && '选择一种文案风格，精准生成'}
                {mode === 'batch' && '一次性生成小红书/详情页/促销三种文案'}
                {mode === 'batch-files' && '一次上传多张图片，每张生成一条文案'}
                {mode === 'video' && '上传服装展示视频，自动抽帧生成文案'}
              </p>
            </div>

            {/* 货品知识库 */}
            <div className="luxury-card p-4">
              <p className="text-xs font-medium mb-2 tracking-wider uppercase" style={{ color: '#bfb097' }}>
                货品信息 <span className="font-normal normal-case tracking-normal" style={{ color: '#a6987a' }}>（选填）</span>
              </p>
              <AutoComplete
                style={{ width: '100%' }}
                size="small"
                placeholder="搜索款号或商品名..."
                value={productSearchText}
                onChange={(val) => setProductSearchText(val)}
                onSearch={handleProductSearch}
                onSelect={(val) => handleProductSelect(val)}
                options={productOptions}
              />
              {productInfo && (
                <div className="mt-3 p-3 rounded-xl text-xs" style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold" style={{ color: '#675137' }}>{productInfo.款号}</span>
                    <button
                      onClick={() => { setProductInfo(null); setProductId(''); setProductSearchText(''); }}
                      style={{ color: '#a6987a', fontSize: 12 }}
                    >
                      清除
                    </button>
                  </div>
                  <span style={{ color: '#4a4236' }}>{productInfo.商品名}</span>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="px-2 py-0.5 rounded-full text-xs" style={{ background: '#fff', color: '#736752' }}>{productInfo.颜色}</span>
                    <span className="px-2 py-0.5 rounded-full text-xs" style={{ background: '#fff', color: '#736752' }}>{productInfo.面料}</span>
                    <span className="px-2 py-0.5 rounded-full text-xs" style={{ background: '#fff', color: '#736752' }}>{productInfo.版型}</span>
                  </div>
                </div>
              )}
            </div>

            {/* 生成按钮 */}
            <button
              onClick={handleGenerate}
              disabled={mode === 'batch-files' ? batchFileLoading : loading}
              className="w-full h-12 text-base font-semibold rounded-2xl transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
              style={{
                background: (mode === 'batch-files' ? batchFileLoading : loading)
                  ? 'linear-gradient(135deg, #d9ceba, #bfb097)'
                  : 'linear-gradient(135deg, #c8a96e 0%, #b3925a 100%)',
                color: '#fff',
                border: 'none',
                opacity: (mode === 'batch-files' ? batchFileLoading : loading) ? 0.7 : 1,
                boxShadow: '0 4px 20px rgba(179, 146, 90, 0.3)',
                letterSpacing: '0.04em',
              }}
            >
              {(mode === 'batch-files' ? batchFileLoading : loading) ? (
                <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : null}
              {mode === 'batch-files'
                ? batchFileLoading
                  ? `生成中 (${batchFileResults?.results?.length || 0}/${batchFileItems.length})`
                  : '批量生成文案'
                : loading
                ? '正在生成...'
                : '一键生成文案'}
            </button>
          </div>

          {/* 右侧：结果展示 */}
          <div className="lg:col-span-3 space-y-4">
            {mode === 'single' ? (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-medium" style={{ color: '#736752' }}>生成结果</h2>
                  {result && (
                    <span className="luxury-tag luxury-tag-warm">{result.angle}</span>
                  )}
                </div>
                <ResultCard
                  result={result}
                  loading={loading}
                  onRegenerate={handleGenerate}
                />

                {result && (
                  <div className="mt-4">
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-sm font-medium" style={{ color: '#736752' }}>AI 质量评估</span>
                      <span className="text-xs" style={{ color: '#a6987a' }}>（千问评分）</span>
                    </div>
                    <EvaluationCard result={evalResult} loading={evalLoading} />
                  </div>
                )}
              </div>
            ) : mode === 'batch' ? (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-medium" style={{ color: '#736752' }}>
                    三种风格文案 {batchStore && <span style={{ color: '#a6987a' }}>· {batchStore}</span>}
                  </h2>
                  {batchResults.length > 0 && (
                    <button
                      onClick={() => exportResults(batchResults.map(r => ({ style: r.style, angle: r.angle, text: r.text })), '三种风格文案')}
                      className="flex items-center gap-1 text-xs font-medium rounded-xl px-3 py-1.5 transition-all duration-200"
                      style={{ color: '#95774a', background: '#f8f1e0', border: '1px solid #e3cfa0' }}
                    >
                      导出全部
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {loading ? (
                    <div className="text-center py-12 rounded-2xl" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
                      <div className="w-10 h-10 rounded-full mx-auto mb-3 flex items-center justify-center"
                        style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
                        <div className="w-5 h-5 border-2 border-luxury-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                      <p style={{ color: '#a6987a', fontSize: 13 }}>正在生成三种风格...</p>
                    </div>
                  ) : batchResults.length > 0 ? (
                    batchResults.map((br, i) => (
                      <div key={i} className="rounded-2xl overflow-hidden" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
                        <div className="flex items-center gap-2 px-4 py-2.5"
                          style={{ background: 'linear-gradient(135deg, #fdfaf4, #faf8f5)', borderBottom: '1px solid #ebe3d6' }}>
                          <span className="luxury-tag luxury-tag-gold">{br.style}</span>
                          <span className="text-xs" style={{ color: '#a6987a' }}>{br.angle}</span>
                        </div>
                        <div className="px-4 py-3 text-sm whitespace-pre-wrap" style={{ color: '#4a4236', lineHeight: 1.8 }}>
                          {br.text}
                        </div>
                        <div className="px-4 py-2.5 flex gap-2" style={{ background: '#faf8f5', borderTop: '1px solid #ebe3d6' }}>
                          <button
                            onClick={() => { navigator.clipboard.writeText(br.text); message.success('已复制'); }}
                            className="px-4 py-1.5 text-xs font-medium rounded-xl transition-all duration-200 active:scale-95"
                            style={{ background: 'linear-gradient(135deg, #c8a96e, #b3925a)', color: '#fff', border: 'none' }}
                          >
                            复制
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-12 rounded-2xl" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
                      <div className="inline-flex items-center justify-center w-14 h-14 rounded-full mb-3"
                        style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
                        <span className="text-xl">📝</span>
                      </div>
                      <p style={{ color: '#a6987a', fontSize: 13 }}>上传图片后生成，三种风格一次搞定</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-medium" style={{ color: '#736752' }}>
                    批量结果 {batchFileResults && <span style={{ color: '#a6987a' }}>· {batchFileResults.store} · {batchFileResults.total}张</span>}
                  </h2>
                  {batchFileResults && batchFileResults.results.length > 0 && (
                    <button
                      onClick={() => exportResults(batchFileResults.results.map(r => ({ style: r.style, angle: r.angle, text: r.text })), '批量结果')}
                      className="flex items-center gap-1 text-xs font-medium rounded-xl px-3 py-1.5 transition-all duration-200"
                      style={{ color: '#95774a', background: '#f8f1e0', border: '1px solid #e3cfa0' }}
                    >
                      导出全部
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {batchFileLoading ? (
                    <div className="text-center py-12 rounded-2xl" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
                      <div className="w-10 h-10 rounded-full mx-auto mb-3 flex items-center justify-center"
                        style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
                        <div className="w-5 h-5 border-2 border-luxury-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                      <p style={{ color: '#a6987a', fontSize: 13 }}>
                        正在批量生成...
                        {batchFileResults?.results ? `（已完成 ${batchFileResults.results.length}）` : ''}
                      </p>
                    </div>
                  ) : batchFileResults && batchFileResults.results.length > 0 ? (
                    batchFileResults.results.map((item, i) => (
                      <div key={i} className="rounded-2xl overflow-hidden" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
                        <div className="flex items-center justify-between px-4 py-2.5"
                          style={{ background: 'linear-gradient(135deg, #fdfaf4, #faf8f5)', borderBottom: '1px solid #ebe3d6' }}>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium" style={{ color: '#4a4236' }}>{i + 1}. {item.filename}</span>
                            <span className="luxury-tag luxury-tag-gold">{item.style}</span>
                          </div>
                          <span className="text-xs" style={{ color: '#a6987a' }}>{item.angle}</span>
                        </div>
                        <div className="px-4 py-3 text-sm whitespace-pre-wrap" style={{ color: '#4a4236', lineHeight: 1.8 }}>
                          {item.text}
                        </div>
                        <div className="px-4 py-2.5 flex gap-2" style={{ background: '#faf8f5', borderTop: '1px solid #ebe3d6' }}>
                          <button
                            onClick={() => { navigator.clipboard.writeText(item.text); message.success('已复制'); }}
                            className="px-4 py-1.5 text-xs font-medium rounded-xl transition-all duration-200 active:scale-95"
                            style={{ background: 'linear-gradient(135deg, #c8a96e, #b3925a)', color: '#fff', border: 'none' }}
                          >
                            复制
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-12 rounded-2xl" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
                      <div className="inline-flex items-center justify-center w-14 h-14 rounded-full mb-3"
                        style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
                        <span className="text-xl">📁</span>
                      </div>
                      <p style={{ color: '#a6987a', fontSize: 13 }}>上传多张图片，一次性生成全部文案</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* 历史记录抽屉 */}
      <HistoryPanel
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        stores={stores}
        onSelect={(item) => {
          setResult({
            text: item.text,
            store: item.store_name,
            store_tag: item.store_name,
            style: item.style_name,
            angle: item.angle,
          });
          setStoreId(item.store_id);
          setStyleId(item.style_id);
          setMode('single');
          message.success('已加载历史记录');
        }}
      />

      {/* 底部信息 */}
      <footer className="text-center py-6">
        <span style={{ color: '#bfb097', fontSize: 11 }}>
          千问 VL Max · 豆包 · 本地 Ollama 三重路由
        </span>
      </footer>
    </div>
  );
};

export default App;
