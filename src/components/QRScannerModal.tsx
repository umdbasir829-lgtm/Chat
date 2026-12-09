import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { X, Camera, SwitchCamera, Upload, AlertCircle } from 'lucide-react';
import { soundManager } from '../utils/sound';

interface QRScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (code: string) => void;
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({
  isOpen,
  onClose,
  onScanSuccess,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async (mode: 'environment' | 'user') => {
    stopCamera();
    setErrorMessage(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
      }
      setHasCameraPermission(true);
      requestAnimationFrame(scanQRCode);
    } catch (err: unknown) {
      console.warn('Camera access error:', err);
      setHasCameraPermission(false);
      setErrorMessage('ক্যামেরা পারমিশন পাওয়া যায়নি। নিচে থেকে কিউআর ছবি আপলোড করতে পারেন।');
    }
  };

  useEffect(() => {
    if (isOpen) {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen, facingMode]);

  const extractCode = (rawText: string): string => {
    let clean = rawText.trim();
    try {
      if (clean.startsWith('http://') || clean.startsWith('https://')) {
        const url = new URL(clean);
        const param = url.searchParams.get('add') || url.searchParams.get('connect') || url.searchParams.get('code');
        if (param) {
          clean = param;
        }
      }
    } catch {
      // fallback regex
    }

    const match = clean.match(/(?:add|connect|code)=([A-Za-z0-9_-]+)/i);
    if (match && match[1]) {
      clean = match[1];
    }
    return clean.trim().toLowerCase().replace(/[@\s]/g, '');
  };

  const scanQRCode = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });

        if (code && code.data) {
          const parsedCode = extractCode(code.data);
          if (parsedCode) {
            soundManager.playCallConnected();
            stopCamera();
            onScanSuccess(parsedCode);
            onClose();
            return;
          }
        }
      }
    }

    animationFrameRef.current = requestAnimationFrame(scanQRCode);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imgData.data, imgData.width, imgData.height);
          if (code && code.data) {
            const parsedCode = extractCode(code.data);
            soundManager.playCallConnected();
            onScanSuccess(parsedCode);
            onClose();
          } else {
            alert('ছবিতে কোনো কিউআর কোড শনাক্ত করা যায়নি।');
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleCameraFacing = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="wa-pop relative w-full max-w-md bg-[#111b21] border border-[#2a3942] rounded-3xl p-6 shadow-2xl flex flex-col items-center">
        <button
          type="button"
          onClick={onClose}
          className="wa-press absolute top-4 right-4 p-2 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
          aria-label="বন্ধ করুন"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-4">
          <div className="flex items-center justify-center gap-2 text-[#00a884] mb-1">
            <Camera className="w-5 h-5" />
            <h3 className="text-lg font-bold text-white">কিউআর কোড স্ক্যানার</h3>
          </div>
          <p className="text-xs text-[#8696a0]">
            বন্ধুর ডিভাইসের কিউআর কোডের সামনে ক্যামেরা ধরুন
          </p>
        </div>

        <div className="relative w-full aspect-square max-w-[280px] rounded-2xl overflow-hidden border-2 border-[#00a884]/70 bg-black shadow-inner flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />

          <div className="absolute inset-8 border-2 border-dashed border-[#00a884]/80 rounded-xl pointer-events-none" />

          {hasCameraPermission === false && (
            <div className="absolute inset-0 bg-[#0b141a]/95 flex flex-col items-center justify-center p-4 text-center">
              <AlertCircle className="w-8 h-8 text-amber-400 mb-2" />
              <p className="text-xs text-[#e9edef] mb-3">{errorMessage}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 mt-5 w-full">
          <button
            type="button"
            onClick={toggleCameraFacing}
            className="wa-press flex-1 flex items-center justify-center gap-2 py-2.5 px-3 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] rounded-xl text-xs font-semibold border border-[#2a3942]"
          >
            <SwitchCamera className="w-4 h-4 text-[#00a884]" />
            <span>ক্যামেরা বদলান</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="wa-press flex-1 flex items-center justify-center gap-2 py-2.5 px-3 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-xl text-xs font-semibold shadow-md"
          >
            <Upload className="w-4 h-4" />
            <span>ছবি থেকে স্ক্যান</span>
          </button>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
};
