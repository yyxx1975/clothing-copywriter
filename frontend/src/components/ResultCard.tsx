import React, { useState } from 'react';
import { CopyOutlined, ReloadOutlined, EditOutlined, CheckOutlined } from '@ant-design/icons';
import { message } from 'antd';
import type { GenerateResult } from '../services/api';

interface Props {
  result: GenerateResult | null;
  loading: boolean;
  onRegenerate: () => void;
}

const ResultCard: React.FC<Props> = ({ result, loading, onRegenerate }) => {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');

  if (!result && !loading) {
    return (
      <div className="text-center py-12 px-6 rounded-2xl" style={{ background: '#fff', border: '1px solid #ebe3d6' }}>
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full mb-4"
          style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
          <span className="text-2xl">👗</span>
        </div>
        <p style={{ color: '#a6987a', fontSize: 14 }}>上传图片后点击生成，文案会显示在这里</p>
      </div>
    );
  }

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success('已复制到剪贴板');
    } catch {
      message.error('复制失败，请手动复制');
    }
  };

  const handleEdit = () => {
    if (!editing && result) {
      setEditText(result.text);
    }
    setEditing(!editing);
  };

  const displayText = editing ? editText : result?.text || '';

  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: '#fff', border: '1px solid #ebe3d6', boxShadow: '0 2px 12px rgba(103,81,55,0.04)' }}>
      {/* 头部标签 */}
      {result && (
        <div className="flex items-center gap-2 px-5 py-3"
          style={{ background: 'linear-gradient(135deg, #fdfaf4, #faf8f5)', borderBottom: '1px solid #ebe3d6' }}>
          <span className="luxury-tag luxury-tag-gold">{result.store_tag}</span>
          <span className="luxury-tag luxury-tag-rose">{result.style}</span>
          <span className="luxury-tag luxury-tag-warm">{result.angle}</span>
        </div>
      )}

      {/* 文案内容 */}
      <div className="px-5 py-5 min-h-[120px]">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-4">
            <div className="w-10 h-10 rounded-full flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg, #f8f1e0, #f0e2c4)' }}>
              <div className="w-5 h-5 border-2 border-luxury-500 border-t-transparent rounded-full animate-spin" />
            </div>
            <p style={{ color: '#a6987a', fontSize: 13 }}>
              正在生成文案...
            </p>
          </div>
        ) : editing ? (
          <textarea
            className="w-full min-h-[160px] p-3 rounded-xl text-sm resize-y"
            style={{
              border: '1px solid #ebe3d6',
              outline: 'none',
              color: '#4a4236',
              lineHeight: 1.7,
            }}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />
        ) : (
          <div className="text-sm whitespace-pre-wrap" style={{ color: '#4a4236', lineHeight: 1.8 }}>
            {displayText}
          </div>
        )}
      </div>

      {/* 操作按钮 */}
      <div className="px-5 py-3 flex items-center gap-2"
        style={{ background: '#faf8f5', borderTop: '1px solid #ebe3d6' }}>
        <button
          onClick={onRegenerate}
          disabled={loading}
          className="flex items-center gap-1.5 px-3.5 py-2 text-sm rounded-xl transition-all duration-200"
          style={{
            background: '#fff',
            border: '1px solid #ebe3d6',
            color: '#736752',
            opacity: loading ? 0.4 : 1,
          }}
        >
          <ReloadOutlined className={loading ? 'animate-spin' : ''} />
          换一条
        </button>

        {!loading && result && (
          <>
            <button
              onClick={handleEdit}
              className="flex items-center gap-1.5 px-3.5 py-2 text-sm rounded-xl transition-all duration-200"
              style={{ background: '#fff', border: '1px solid #ebe3d6', color: '#736752' }}
            >
              {editing ? <CheckOutlined /> : <EditOutlined />}
              {editing ? '完成' : '编辑'}
            </button>
            <button
              onClick={() => handleCopy(displayText)}
              className="flex items-center gap-1.5 px-5 py-2 text-sm font-medium rounded-xl transition-all duration-200 active:scale-95"
              style={{
                background: 'linear-gradient(135deg, #c8a96e, #b3925a)',
                color: '#fff',
                border: 'none',
                boxShadow: '0 2px 8px rgba(179,146,90,0.25)',
              }}
            >
              <CopyOutlined />
              复制文案
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default ResultCard;
