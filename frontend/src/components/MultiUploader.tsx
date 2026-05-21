import React, { useRef, useState, useCallback } from 'react';
import { message } from 'antd';
import { PictureOutlined, DeleteOutlined } from '@ant-design/icons';

interface FileItem {
  file: File;
  preview: string;
  id: string;
}

interface Props {
  files: FileItem[];
  loading: boolean;
  onChange: (files: FileItem[]) => void;
}

const MAX_FILES = 10;

const MultiUploader: React.FC<Props> = ({ files, loading, onChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const addFiles = useCallback(
    (newFiles: FileList | File[]) => {
      const remaining = MAX_FILES - files.length;
      if (remaining <= 0) {
        message.warning(`最多上传${MAX_FILES}张图片`);
        return;
      }
      const list = Array.from(newFiles).slice(0, remaining);
      const valid: FileItem[] = [];
      list.forEach((f) => {
        if (!f.type.startsWith('image/')) return;
        if (f.size > 20 * 1024 * 1024) return;
        valid.push({
          file: f,
          preview: URL.createObjectURL(f),
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        });
      });
      if (valid.length === 0) {
        message.warning('没有有效的图片文件（支持 JPG/PNG，单张不超过20MB）');
        return;
      }
      onChange([...files, ...valid]);
    },
    [files, onChange]
  );

  const removeFile = useCallback(
    (id: string) => {
      const item = files.find((f) => f.id === id);
      if (item) URL.revokeObjectURL(item.preview);
      onChange(files.filter((f) => f.id !== id));
    },
    [files, onChange]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  return (
    <div>
      {/* 上传区域 */}
      <div
        className={`relative border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all duration-200
          ${dragOver ? 'upload-dragover scale-[1.01]' : 'border-gray-200 hover:border-brand-400 hover:bg-gray-50'}
          ${loading ? 'pointer-events-none opacity-60' : ''}
        `}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={loading ? undefined : () => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/jpg"
          className="hidden"
          onChange={(e) => e.target.files && addFiles(e.target.files)}
        />
        <PictureOutlined className="text-2xl text-gray-300 mb-1" />
        <p className="text-sm text-gray-500">
          点击选择多张图片，或拖拽到此处
        </p>
        <p className="text-xs text-gray-400 mt-0.5">
          支持 JPG/PNG，最多{MAX_FILES}张，每张不超过20MB
        </p>
      </div>

      {/* 缩略图网格 */}
      {files.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-gray-400 mb-2">
            已选 {files.length} 张{files.length >= MAX_FILES ? '（已满）' : ''}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {files.map((item) => (
              <div key={item.id} className="relative group">
                <img
                  src={item.preview}
                  alt={item.file.name}
                  className="w-full h-20 object-cover rounded-lg border border-gray-200"
                />
                {!loading && (
                  <button
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-400 text-white rounded-full 
                               flex items-center justify-center hover:bg-red-500 shadow opacity-0 group-hover:opacity-100 transition"
                    onClick={(e) => { e.stopPropagation(); removeFile(item.id); }}
                  >
                    <DeleteOutlined style={{ fontSize: 10 }} />
                  </button>
                )}
                <p className="text-[10px] text-gray-400 truncate mt-0.5">{item.file.name}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default MultiUploader;
