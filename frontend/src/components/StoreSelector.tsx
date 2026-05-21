import React from 'react';
import type { Store } from '../services/api';

interface Props {
  stores: Store[];
  selected: string;
  onChange: (id: string) => void;
}

const STORE_ICONS: Record<string, string> = {
  'midin-ziyang': '🌸',
  'midin-wuhuang': '🏘️',
  'seven-am': '✨',
};

const StoreSelector: React.FC<Props> = ({ stores, selected, onChange }) => {
  return (
    <div>
      <p className="text-xs font-medium mb-3 tracking-wider uppercase" style={{ color: '#bfb097' }}>
        当前门店
      </p>
      <div className="flex flex-col gap-2">
        {stores.map((s) => {
          const active = selected === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onChange(s.id)}
              className="w-full px-4 py-3 text-left transition-all duration-200 rounded-xl"
              style={{
                background: active
                  ? 'linear-gradient(135deg, #fdfaf4, #f8f1e0)'
                  : '#fff',
                border: active ? '1.5px solid #c8a96e' : '1px solid #ebe3d6',
                boxShadow: active
                  ? '0 2px 8px rgba(200, 169, 110, 0.12)'
                  : 'none',
              }}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-base flex-shrink-0">{STORE_ICONS[s.id] || '🏪'}</span>
                <span className="text-sm font-medium" style={{ color: active ? '#675137' : '#736752' }}>
                  {s.name}
                </span>
                {active && (
                  <span className="ml-auto w-4 h-4 rounded-full flex items-center justify-center"
                    style={{ background: '#c8a96e' }}>
                    <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default StoreSelector;
