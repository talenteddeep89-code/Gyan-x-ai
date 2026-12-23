import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, RefreshCw, Smartphone, X } from 'lucide-react';
import type { ImageAttachment } from '../types/chat';

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (image: ImageAttachment) => void;
}

async function compressCapturedFile(file: File): Promise<ImageAttachment> {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read photo.'));
    reader.readAsDataURL(file);
  });

  if (file.size < 450 * 1024 && allowedMimes.includes(file.type)) {
    return {
      mimeType: file.type,
      data: rawDataUrl.split(',')[1] || '',
      name: file.name || `camera-${Date.now()}.jpg`,
    };
  }

  return new Promise<ImageAttachment>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          mimeType: 'image/jpeg',
          data: rawDataUrl.split(',')[1] || '',
          name: file.name || `camera-${Date.now()}.jpg`,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.88);
      resolve({
        mimeType: 'image/jpeg',
        data: compressed.split(',')[1] || '',
        name: file.name || `camera-${Date.now()}.jpg`,
      });
    };
    img.onerror = () => {
      resolve({
        mimeType: 'image/jpeg',
        data: rawDataUrl.split(',')[1] || '',
        name: file.name || `camera-${Date.now()}.jpg`,
      });
    };
    img.src = rawDataUrl;
  });
}

export const CameraModal: React.FC<CameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isStarting, setIsStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [capturedThumbs, setCapturedThumbs] = useState<ImageAttachment[]>([]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setErrorMsg(null);
      setIsStarting(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setIsStarting(false);
        setErrorMsg(
          'Live webcam stream is unavailable here. Use "Device Camera" below to take a photo directly.'
        );
        return;
      }

      let stream: MediaStream | null = null;
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          // Fallback to generic camera constraint for laptops/older webviews
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.onloadedmetadata = () => {
            video
              .play()
              .then(() => {
                setVideoReady(true);
                setIsStarting(false);
              })
              .catch(() => {
                setVideoReady(true);
                setIsStarting(false);
              });
          };
          if (video.readyState >= 2) {
            await video.play().catch(() => {});
            setVideoReady(true);
            setIsStarting(false);
          }
        } else {
          setIsStarting(false);
        }
      } catch (err) {
        setIsStarting(false);
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          setErrorMsg(
            'Camera access was blocked. Allow camera permission in browser settings or tap "Device Camera" below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMsg(
            'No live camera detected. Tap "Device Camera" or "Gallery" below to pick a photo.'
          );
        } else {
          setErrorMsg(
            'Could not start live camera preview. Tap "Device Camera" below to snap a photo directly.'
          );
        }
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (isOpen) {
      setCapturedThumbs([]);
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode, startCamera, stopCamera]);

  if (!isOpen) return null;

  const addCapturedPhoto = (img: ImageAttachment) => {
    onCapture(img);
    setCapturedThumbs((prev) => [...prev, img]);
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 180);
  };

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1600;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] || '';

    addCapturedPhoto({
      mimeType: 'image/jpeg',
      data: base64,
      name: `camera-scan-${Date.now()}.jpg`,
    });
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    for (const file of files.slice(0, 8)) {
      if (file.type.startsWith('image/')) {
        const compressed = await compressCapturedFile(file);
        addCapturedPhoto(compressed);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-sky-400/20 bg-[#0B1120] text-slate-100 shadow-2xl">
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileInput}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileInput}
          className="hidden"
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-sky-400" />
            <h2 id="camera-modal-title" className="text-sm font-semibold">
              Live Camera Scanner
            </h2>
            {capturedThumbs.length > 0 && (
              <span className="text-xs text-sky-400 font-medium tabular-nums">
                · {capturedThumbs.length} ready
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
              }
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
              aria-label="Switch front or rear camera"
              title="Switch camera"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div className="relative aspect-[4/3] w-full bg-black flex items-center justify-center overflow-hidden">
          {errorMsg ? (
            <div className="px-6 text-center space-y-4">
              <p className="text-sm text-slate-200 leading-relaxed">{errorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Open Device Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Choose Photo</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              {isStarting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/65">
                  <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
                  <span className="text-xs text-slate-200">Starting camera...</span>
                </div>
              )}
              {shutterFlash && (
                <div className="pointer-events-none absolute inset-0 bg-white/60 transition-opacity" />
              )}
            </>
          )}
        </div>

        {/* Captured Photo Strip */}
        {capturedThumbs.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto border-t border-white/10 bg-white/[0.03] px-4 py-2 custom-scrollbar">
            {capturedThumbs.map((thumb, idx) => (
              <img
                key={idx}
                src={`data:${thumb.mimeType};base64,${thumb.data}`}
                alt={`Captured ${idx + 1}`}
                className="h-12 w-12 shrink-0 rounded-lg object-cover border border-sky-400/40"
              />
            ))}
          </div>
        )}

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Done
            </button>
            <button
              type="button"
              onClick={() => nativeCameraInputRef.current?.click()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
              title="Open phone camera app directly"
            >
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              <span>Device Camera</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSnap}
            disabled={Boolean(errorMsg) || !videoReady}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Capture Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
