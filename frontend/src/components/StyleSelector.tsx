import React from 'react';
import type { Style } from '../services/api';

interface Props {
  styles: Style[];
  selected: string;
  onChange: (id: string) => void;
}

const STYLE_ICONS: Record<string, string> = {
  xiaohongshu: '📱',
  detail: '📋',
  promo: '🔥',
  douyin: '🎬',
  moments: '💬',
};

const StyleSelector: React.FC<Props> = ({ styles, selected, onChange }) => {
  return (
    <div>
      <p className="text-xs font-medium mb-3 tracking-wider uppercase" style={{ color: '#bfb097' }}>
        文案风格
      </p>
      <div className="space-y-2">
        {styles.map((s) => {
          const active = selected === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onChange(s.id)}
              className="w-full p-3.5 text-left transition-all duration-200 rounded-xl"
              style={{
                background: active
                  ? 'linear-gradient(135deg, #fdfaf4, #f8f1e0)'
                  : '#fff',
                border: active ? '1.5px solid #c8a96e' : '1px solid #ebe3d6',
                minHeight: 56,
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center transition-all"
                  style={{
                    border: active ? '2px solid #c8a96e' : '2px solid #d9ceba',
                    background: active ? '#c8a96e' : 'transparent',
                  }}
                >
                  {active && (
                    <span className="w-2 h-2 rounded-full" style={{ background: '#fff' }} />
                  )}
                </span>
                <span className="flex-shrink-0 text-lg">{STYLE_ICONS[s.id] || '📝'}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium" style={{ color: active ? '#675137' : '#4a4236' }}>
                    {s.name}
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: '#a6987a' }}>
                    {s.desc}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default StyleSelector;
