import React, { useEffect, useState } from 'react';
import { Download, X, Smartphone, Check } from 'lucide-react';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<any | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      onClose();
    }
  };

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div onClick={(e) => e.stopPropagation()} className="wa-pop w-full max-w-sm bg-[#111b21] border border-[#2a3942] rounded-3xl p-6 shadow-2xl text-center text-[#e9edef] relative">
        <button
          type="button"
          onClick={onClose}
          className="wa-press absolute top-4 right-4 p-1.5 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#00a884]/20 text-[#00a884] flex items-center justify-center mb-3">
          <Smartphone className="w-7 h-7" />
        </div>

        <h3 className="text-base font-bold text-white mb-1.5">মোবাইলে অ্যাপ ইনস্টল করুন</h3>
        <p className="text-xs text-[#8696a0] mb-5 leading-relaxed">
          হোয়াটসঅ্যাপের মতো সরাসরি হোম স্ক্রিনে অ্যাপটি ইনস্টল করুন এবং ইনস্ট্যান্ট নোটিফিকেশন পান।
        </p>

        {isInstalled ? (
          <div className="p-3 bg-[#00a884]/20 border border-[#00a884]/40 rounded-xl text-xs text-[#00a884] font-semibold flex items-center justify-center gap-2">
            <Check className="w-4 h-4" />
            <span>অ্যাপটি ইতিমধ্যে ইনস্টল করা আছে!</span>
          </div>
        ) : deferredPrompt ? (
          <button
            type="button"
            onClick={handleInstallClick}
            className="wa-press w-full py-3 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>এখনই ইনস্টল করুন</span>
          </button>
        ) : isIOS ? (
          <div className="text-left bg-[#202c33] p-3.5 rounded-2xl border border-[#2a3942] text-xs text-[#8696a0] space-y-2">
            <p className="font-semibold text-white">আইফোন (iOS) এ ইনস্টল করার নিয়ম:</p>
            <p>১. Safari ব্রাউজারের নিচের <strong>Share</strong> (শেয়ার) আইকনে ট্যাপ করুন।</p>
            <p>২. স্ক্রোল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।</p>
          </div>
        ) : (
          <div className="text-left bg-[#202c33] p-3.5 rounded-2xl border border-[#2a3942] text-xs text-[#8696a0] space-y-2">
            <p className="font-semibold text-white">ব্রাউজার মেনু থেকে ইনস্টল করুন:</p>
            <p>আপনার ব্রাউজারের মেনু (⋮ বা ⋯) এ ক্লিক করে <strong>"Install App"</strong> বা <strong>"Add to Home Screen"</strong> অপশনটি সিলেক্ট করুন।</p>
          </div>
        )}
      </div>
    </div>
  );
};
