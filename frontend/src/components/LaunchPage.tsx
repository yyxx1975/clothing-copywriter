import React, { useState } from 'react';
import { Input, Button, message } from 'antd';
import { EyeInvisibleOutlined, EyeTwoTone, LockOutlined } from '@ant-design/icons';

interface Props {
  onEnter: (storeId: string, storeName: string, storeTag: string) => void;
}

const stores = [
  { id: 'midin-ziyang', name: '蜜町MiDin（达高店）', subtitle: '', tag: '蜜町达高', icon: '' },
  { id: 'midin-wuhuang', name: '蜜町MiDin（伍隍店）', subtitle: '', tag: '蜜町伍隍', icon: '' },
  { id: 'seven-am', name: 'SEVEN ΛM（达高店）', subtitle: '', tag: 'SEVEN ΛM', icon: '' },
];

const LaunchPage: React.FC<Props> = ({ onEnter }) => {
  const [selected, setSelected] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEnter = async () => {
    if (!selected) {
      message.warning('请选择门店');
      return;
    }
    if (!password) {
      message.warning('请输入密码');
      return;
    }
    setLoading(true);
    try {
      const form = new FormData();
      form.append('store_id', selected);
      form.append('password', password);
      const res = await fetch('/api/auth', { method: 'POST', body: form });
      const data = await res.json();
      if (data.success) {
        const store = stores.find((s) => s.id === selected);
        onEnter(selected, store?.name || '', store?.tag || '');
        message.success('欢迎！');
      } else {
        message.error(data.error || '密码错误');
      }
    } catch {
      message.error('网络连接失败，请检查网络');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center px-5 py-10"
      style={{ background: 'linear-gradient(160deg, #fdfaf4 0%, #f5f0e8 40%, #e8dcc8 100%)' }}>
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl mb-5"
            style={{
              background: 'linear-gradient(135deg, #f8f1e0 0%, #f0e2c4 100%)',
              boxShadow: '0 4px 20px rgba(200, 169, 110, 0.15)',
            }}>
            <span className="text-4xl">👗</span>
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: '#4a4236', letterSpacing: '0.04em' }}>
            服装文案智能体
          </h1>
          <p className="text-sm" style={{ color: '#a6987a' }}>
            拍照即出文案 · 门店专用
          </p>
        </div>

        {/* 门店选择 */}
        <div className="mb-6">
          <p className="text-xs font-medium mb-3 text-center tracking-wider uppercase" style={{ color: '#bfb097' }}>
            选择门店
          </p>
          <div className="flex flex-col gap-2.5">
            {stores.map((s) => {
              const active = selected === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSelected(s.id)}
                  className="w-full px-6 py-5 text-left transition-all duration-200 rounded-2xl"
                  style={{
                    background: active
                      ? 'linear-gradient(135deg, #c8a96e 0%, #b3925a 100%)'
                      : '#fff',
                    color: active ? '#fff' : '#4a4236',
                    border: active ? 'none' : '1px solid #ebe3d6',
                    boxShadow: active
                      ? '0 4px 16px rgba(179, 146, 90, 0.3)'
                      : '0 1px 2px rgba(103, 81, 55, 0.03)',
                    transform: active ? 'scale(1.02)' : 'scale(1)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-xl flex-shrink-0 flex items-center justify-center text-xs font-bold tracking-wider"
                      style={{
                        background: active ? 'rgba(255,255,255,0.2)' : '#f5f0e8',
                        color: active ? '#fff' : '#8b7a62',
                        border: active ? 'none' : '1px solid #e8ddd0',
                      }}
                    >
                      {s.id === 'seven-am' ? 'SΛ' : 'MD'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-lg font-semibold leading-tight">{s.name}</div>

                    </div>
                    {active && (
                      <div className="ml-auto w-5 h-5 rounded-full bg-white/30 flex items-center justify-center">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 密码（选择门店后展开） */}
        <div
          className="transition-all duration-400 overflow-hidden mb-5"
          style={{
            maxHeight: selected ? '80px' : '0',
            opacity: selected ? 1 : 0,
            transform: selected ? 'translateY(0)' : 'translateY(-10px)',
          }}
        >
          <Input.Password
            size="large"
            placeholder="请输入门店密码"
            prefix={<LockOutlined style={{ color: '#bfb097' }} />}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onPressEnter={handleEnter}
            iconRender={(visible) => (visible ? <EyeTwoTone /> : <EyeInvisibleOutlined />)}
            className="h-12 text-base"
            style={{
              borderRadius: 14,
              border: '1px solid #ebe3d6',
              background: '#fff',
            }}
          />
        </div>

        {/* 进入按钮 */}
        <button
          onClick={handleEnter}
          disabled={loading}
          className="w-full h-14 text-lg font-semibold rounded-2xl transition-all duration-200 flex items-center justify-center gap-2"
          style={{
            background: 'linear-gradient(135deg, #c8a96e 0%, #b3925a 100%)',
            color: '#fff',
            border: 'none',
            opacity: loading ? 0.7 : 1,
            boxShadow: '0 4px 16px rgba(179, 146, 90, 0.3)',
            letterSpacing: '0.05em',
          }}
        >
          {loading ? (
            <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : null}
          进入系统
        </button>

        <p className="text-xs text-center mt-5" style={{ color: '#bfb097' }}>
          如需修改密码，请联系管理员
        </p>
      </div>
    </div>
  );
};

export default LaunchPage;
