import React, { useEffect, useState, useCallback } from 'react';
import { Drawer, Input, Select, Button, Empty, Popconfirm, Pagination, message, Spin } from 'antd';
import {
  DeleteOutlined,
  SearchOutlined,
  ClockCircleOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import {
  fetchHistory,
  deleteHistory,
  clearHistory,
  type HistoryItem,
  type Store,
} from '../services/api';

interface Props {
  open: boolean;
  onClose: () => void;
  stores: Store[];
  onSelect: (item: HistoryItem) => void;
}

const PAGE_SIZE = 15;

const HistoryPanel: React.FC<Props> = ({ open, onClose, stores, onSelect }) => {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [storeFilter, setStoreFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchHistory(page, PAGE_SIZE, storeFilter, keyword);
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
    } catch {
      message.error('加载历史记录失败');
    } finally {
      setLoading(false);
    }
  }, [page, storeFilter, keyword]);

  useEffect(() => {
    if (open) loadData();
  }, [open, loadData]);

  // 搜索防抖
  const handleSearch = (value: string) => {
    setKeyword(value);
    setPage(1);
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteHistory(id);
      message.success('已删除');
      loadData();
    } catch {
      message.error('删除失败');
    }
  };

  const handleClear = async () => {
    try {
      await clearHistory();
      message.success('已清空全部');
      setPage(1);
      loadData();
    } catch {
      message.error('清空失败');
    }
  };

  const handleSelect = (item: HistoryItem) => {
    onSelect(item);
    onClose();
  };

  const formatTime = (t: string) => {
    try {
      const d = new Date(t + 'Z');
      const now = new Date();
      const diff = now.getTime() - d.getTime();
      if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
      if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
      return d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
    } catch {
      return t;
    }
  };

  return (
    <Drawer
      title={
        <div className="flex items-center gap-2">
          <ClockCircleOutlined />
          <span>历史记录</span>
          {total > 0 && <span className="text-xs text-gray-400 font-normal">（{total}条）</span>}
        </div>
      }
      placement="right"
      width={420}
      open={open}
      onClose={onClose}
      extra={
        total > 0 ? (
          <Popconfirm title="确定清空全部历史记录？" onConfirm={handleClear} okText="确定" cancelText="取消">
            <Button size="small" danger icon={<DeleteOutlined />}>
              清空
            </Button>
          </Popconfirm>
        ) : undefined
      }
    >
      {/* 搜索和筛选 */}
      <div className="space-y-2 mb-4">
        <Input
          placeholder="搜索文案内容..."
          prefix={<SearchOutlined className="text-gray-300" />}
          allowClear
          onChange={(e) => {
            if (!e.target.value) handleSearch('');
          }}
          onPressEnter={(e) => handleSearch((e.target as HTMLInputElement).value)}
          size="small"
        />
        <Select
          placeholder="全部店铺"
          allowClear
          size="small"
          style={{ width: '100%' }}
          value={storeFilter || undefined}
          onChange={(val) => { setStoreFilter(val || ''); setPage(1); }}
          options={stores.map((s) => ({ value: s.id, label: s.name }))}
        />
      </div>

      {/* 列表 */}
      <div className="space-y-2">
        {loading ? (
          <div className="text-center py-10"><Spin /></div>
        ) : items.length === 0 ? (
          <Empty
            image={<InboxOutlined className="text-4xl text-gray-200" />}
            description={
              <span className="text-xs text-gray-400">
                {keyword || storeFilter ? '没有匹配的记录' : '还没有历史记录\n生成文案后自动保存'}
              </span>
            }
          />
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex gap-3 p-3 rounded-xl border border-gray-100 hover:border-brand-200 
                         hover:bg-brand-50/30 cursor-pointer transition group"
              onClick={() => handleSelect(item)}
            >
              {/* 缩略图 */}
              <div className="flex-shrink-0 w-14 h-14 rounded-lg bg-gray-100 overflow-hidden">
                {item.thumbnail ? (
                  <img
                    src={`data:image/jpeg;base64,${item.thumbnail}`}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-lg">👗</div>
                )}
              </div>

              {/* 内容 */}
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-700 leading-relaxed line-clamp-2">
                  {item.text}
                </p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span className="px-1.5 py-0.5 bg-brand-50 text-brand-600 text-[10px] rounded">
                    {item.store_name?.includes('·') ? item.store_name.split('·')[0] : item.store_name}
                  </span>
                  <span className="px-1.5 py-0.5 bg-orange-50 text-orange-500 text-[10px] rounded">
                    {item.style_name}
                  </span>
                  <span className="text-[10px] text-gray-400 ml-auto">
                    {formatTime(item.created_at)}
                  </span>
                </div>
              </div>

              {/* 删除按钮 */}
              <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition self-center">
                <Popconfirm
                  title="删除这条记录？"
                  onConfirm={(e) => { e?.stopPropagation(); handleDelete(item.id); }}
                  onCancel={(e) => e?.stopPropagation()}
                  okText="删除"
                  cancelText="取消"
                >
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Popconfirm>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 分页 */}
      {totalPages > 1 && (
        <div className="mt-4 text-center">
          <Pagination
            current={page}
            total={total}
            pageSize={PAGE_SIZE}
            size="small"
            onChange={(p) => setPage(p)}
            showSizeChanger={false}
          />
        </div>
      )}
    </Drawer>
  );
};

export default HistoryPanel;
