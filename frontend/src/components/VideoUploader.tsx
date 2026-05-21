import React, { useRef, useState, useCallback } from 'react';
import { VideoCameraOutlined, DeleteOutlined, LoadingOutlined } from '@ant-design/icons';
import { message } from 'antd';

export interface FrameItem {
  file: File;
  preview: string;
  time: number;
  index: number;
}

interface Props {
  frames: FrameItem[];
  loading: boolean;
  onFramesChange: (frames: FrameItem[]) => void;
  onExtractStart: () => void;
  onExtractEnd: () => void;
}

const FRAME_OPTIONS = [3, 5, 8, 10];

const VideoUploader: React.FC<Props> = ({ frames, loading, onFramesChange, onExtractStart, onExtractEnd }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [frameCount, setFrameCount] = useState(5);
  const [dragOver, setDragOver] = useState(false);
  const cancelRef = useRef(false);

  const extractFrames = useCallback(async (file: File, count: number) => {
    setExtracting(true);
    onExtractStart();
    setExtractProgress(0);
    cancelRef.current = false;

    try {
      const videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.preload = 'metadata';
      const url = URL.createObjectURL(file);
      videoEl.src = url;

      await new Promise<void>((resolve, reject) => {
        videoEl.onloadedmetadata = () => resolve();
        videoEl.onerror = () => reject(new Error('视频加载失败'));
        setTimeout(() => reject(new Error('视频加载超时')), 30000);
      });

      const duration = videoEl.duration;
      if (duration < 0.5) {
        message.warning('视频太短，请上传至少1秒的视频');
        return;
      }

      const maxDuration = Math.min(duration, 60);
      const interval = maxDuration / count;
      const result: FrameItem[] = [];
      const startTime = Date.now();
      const TIMEOUT_MS = 15000;

      for (let i = 0; i < count; i++) {
        if (cancelRef.current) {
          message.info('已取消抽帧');
          break;
        }
        if (Date.now() - startTime > TIMEOUT_MS) {
          message.warning('抽帧超时，已提取部分帧');
          break;
        }

        const time = i * interval;
        videoEl.currentTime = time;

        await new Promise<void>((resolve) => {
          videoEl.onseeked = () => resolve();
        });

        await new Promise(r => setTimeout(r, 0));

        const canvas = document.createElement('canvas');
        let w = videoEl.videoWidth || 800;
        let h = videoEl.videoHeight || 600;
        if (w > 800) { h = h * (800 / w); w = 800; }
        if (h > 800) { w = w * (800 / h); h = 800; }
        canvas.width = Math.round(w);
        canvas.height = Math.round(h);

        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.85)
        );

        if (blob) {
          const fileName = `frame_${String(i + 1).padStart(2, '0')}.jpg`;
          const fileObj = new File([blob], fileName, { type: 'image/jpeg' });
          result.push({
            file: fileObj,
            preview: URL.createObjectURL(blob),
            time,
            index: i,
          });
        }

        setExtractProgress(((i + 1) / count) * 100);
      }

      URL.revokeObjectURL(url);
      onFramesChange(result);
      message.success(`成功提取 ${result.length} 帧`);
    } catch (err: any) {
      message.error(err.message || '视频抽帧失败');
    } finally {
      setExtracting(false);
      onExtractEnd();
    }
  }, [onFramesChange, onExtractStart, onExtractEnd, frameCount]);

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith('video/')) {
      message.warning('请上传视频文件（MP4/MOV/AVI）');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      message.warning('视频太大，请控制在500MB以内');
      return;
    }
    // 释放旧视频 URL
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    // 释放旧帧 URL
    frames.forEach((f) => URL.revokeObjectURL(f.preview));
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    onFramesChange([]);
  }, [onFramesChange, videoUrl, frames]);

  const removeFrame = useCallback((index: number) => {
    const item = frames.find((f) => f.index === index);
    if (item) URL.revokeObjectURL(item.preview);
    onFramesChange(frames.filter((f) => f.index !== index));
  }, [frames, onFramesChange]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, [handleFile]);

  return (
    <div className="space-y-3">
      {/* 视频上传 */}
      {!videoFile && (
        <div
          className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-200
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
            accept="video/mp4,video/quicktime,video/avi,video/x-msvideo"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
          <VideoCameraOutlined className="text-4xl text-gray-300 mb-2" />
          <p className="text-gray-500 text-sm mb-1">
            上传服装展示视频
          </p>
          <p className="text-gray-400 text-xs">支持 MP4/MOV/AVI，最长60秒，最大500MB</p>
        </div>
      )}

      {/* 视频预览 + 抽帧控制 */}
      {videoFile && videoUrl && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="relative">
            <video
              src={videoUrl}
              controls
              className="w-full max-h-48 object-contain bg-black"
              preload="metadata"
            />
          </div>

          {/* 抽帧控制 */}
          <div className="p-3 border-t border-gray-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-gray-500">
                {videoFile.name} ({(videoFile.size / 1024 / 1024).toFixed(1)}MB)
              </span>
              <button
                onClick={() => {
                  setVideoFile(null);
                  if (videoUrl) URL.revokeObjectURL(videoUrl);
                  setVideoUrl(null);
                  onFramesChange([]);
                }}
                className="text-xs text-red-400 hover:text-red-500"
              >
                换一个视频
              </button>
            </div>

            {/* 帧数选择 */}
            {frames.length === 0 && !extracting && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">抽取帧数：</span>
                <div className="flex gap-1">
                  {FRAME_OPTIONS.map((n) => (
                    <button
                      key={n}
                      onClick={() => setFrameCount(n)}
                      className={`px-3 py-1 text-xs rounded-lg border transition
                        ${frameCount === n
                          ? 'bg-brand-500 text-white border-brand-500'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-brand-300'
                        }`}
                    >
                      {n}帧
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => extractFrames(videoFile, frameCount)}
                  className="ml-auto px-4 py-1.5 text-xs text-white bg-brand-500 rounded-lg hover:bg-brand-600 transition"
                >
                  提取帧
                </button>
              </div>
            )}

            {/* 提取进度 */}
            {extracting && (
              <div className="flex items-center gap-2">
                <LoadingOutlined className="text-brand-500" />
                <span className="text-xs text-gray-500">正在提取帧... {Math.round(extractProgress)}%</span>
                <div className="flex-1 h-1 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-400 rounded-full transition-all duration-300"
                    style={{ width: `${extractProgress}%` }}
                  />
                </div>
                <button
                  onClick={() => { cancelRef.current = true; }}
                  className="text-xs text-red-400 hover:text-red-500 flex-shrink-0"
                >
                  取消
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 帧缩略图 */}
      {frames.length > 0 && (
        <div>
          <p className="text-xs text-gray-400 mb-2">
            已提取 {frames.length} 帧（点击×可删除不需要的帧）
          </p>
          <div className="grid grid-cols-4 gap-2">
            {frames.map((item) => (
              <div key={item.index} className="relative group">
                <img
                  src={item.preview}
                  alt={`帧 ${item.index + 1}`}
                  className="w-full h-20 object-cover rounded-lg border border-gray-200"
                />
                {!loading && (
                  <button
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-400 text-white rounded-full 
                               flex items-center justify-center hover:bg-red-500 shadow opacity-0 group-hover:opacity-100 transition"
                    onClick={() => removeFrame(item.index)}
                  >
                    <DeleteOutlined style={{ fontSize: 10 }} />
                  </button>
                )}
                <p className="text-[10px] text-gray-400 truncate mt-0.5">
                  帧 {item.index + 1} ({(item.time).toFixed(1)}s)
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoUploader;
