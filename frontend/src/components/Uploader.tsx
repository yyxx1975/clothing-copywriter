import React, { useRef, useState, useCallback } from 'react';
import { message } from 'antd';
import { CameraOutlined, UploadOutlined, DeleteOutlined, PictureOutlined } from '@ant-design/icons';

interface Props {
  file: File | null;
  previewUrl: string | null;
  loading: boolean;
  onFileChange: (file: File | null) => void;
}

const Uploader: React.FC<Props> = ({ file, previewUrl, loading, onFileChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = useCallback(
    (f: File) => {
      if (!f.type.startsWith('image/')) {
        message.warning('请上传图片文件（JPG/PNG）');
        return;
      }
      if (f.size > 20 * 1024 * 1024) {
        message.warning('图片太大，请压缩到20MB以内');
        return;
      }
      onFileChange(f);
    },
    [onFileChange]
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  const onClick = () => inputRef.current?.click();
  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
  };

  return (
    <div
      className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-200
        ${dragOver ? 'upload-dragover scale-[1.01]' : 'border-gray-200 hover:border-brand-400 hover:bg-gray-50'}
        ${loading ? 'pointer-events-none opacity-60' : ''}
      `}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      onClick={loading ? undefined : onClick}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg"
        className="hidden"
        onChange={onInputChange}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={onInputChange}
      />

      {previewUrl ? (
        <div className="relative inline-block">
          <img
            src={previewUrl}
            alt="预览"
            className="max-h-56 rounded-lg object-contain mx-auto shadow-sm"
          />
          {!loading && (
            <button
              className="absolute -top-2 -right-2 w-7 h-7 bg-red-400 text-white rounded-full 
                         flex items-center justify-center hover:bg-red-500 shadow transition"
              onClick={(e) => { e.stopPropagation(); onFileChange(null); }}
            >
              <DeleteOutlined style={{ fontSize: 12 }} />
            </button>
          )}
          <p className="text-xs text-gray-400 mt-2">{file?.name}</p>
        </div>
      ) : (
        <div className="py-4">
          <PictureOutlined className="text-4xl text-gray-300 mb-3" />
          <p className="text-gray-500 text-sm mb-1">
            拖拽图片到此处，或<span className="text-brand-500 font-medium">点击上传</span>
          </p>
          <p className="text-gray-400 text-xs mb-3">支持 JPG / PNG，单张不超过 20MB</p>
          <div className="flex justify-center gap-3">
            <button
              className="flex items-center gap-1.5 px-4 py-2 text-sm text-brand-600 bg-brand-50
                         rounded-lg hover:bg-brand-100 active:bg-brand-200 transition"
              onClick={(e) => { e.stopPropagation(); cameraRef.current?.click(); }}
              style={{ minHeight: 44, minWidth: 44 }}
            >
              <CameraOutlined />
              拍照
            </button>
            <button
              className="flex items-center gap-1.5 px-4 py-2 text-sm text-gray-600 bg-gray-100
                         rounded-lg hover:bg-gray-200 active:bg-gray-300 transition md:hidden"
              onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}
              style={{ minHeight: 44, minWidth: 44 }}
            >
              <UploadOutlined />
              选图
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Uploader;
