import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, QrCode, Share2, User } from 'lucide-react';

interface MyQRCodeModalProps {
  isOpen: boolean;
  username: string;
  nickname: string;
  avatarUrl?: string;
  onClose: () => void;
}

export const MyQRCodeModal: React.FC<MyQRCodeModalProps> = ({
  isOpen,
  username,
  nickname,
  avatarUrl,
  onClose,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);

  const inviteUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${window.location.pathname}?add=${encodeURIComponent(username)}`
    : '';

  useEffect(() => {
    if (isOpen && username) {
      QRCode.toDataURL(inviteUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: '#111b21',
          light: '#ffffff'
        }
      })
        .then(setQrUrl)
        .catch(console.error);
    }
  }, [isOpen, username, inviteUrl]);

  if (!isOpen) return null;

  const handleCopyUsername = () => {
    navigator.clipboard.writeText(`@${username}`);
    setCopiedUsername(true);
    setTimeout(() => setCopiedUsername(false), 2000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div onClick={(e) => e.stopPropagation()} className="wa-pop relative w-full max-w-sm bg-[#111b21] border border-[#222e35] rounded-3xl p-6 shadow-2xl text-center text-[#e9edef]">
        <button
          type="button"
          onClick={onClose}
          className="wa-press absolute top-4 right-4 p-2 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
          aria-label="বন্ধ করুন"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Profile Card Header */}
        <div className="flex flex-col items-center mt-2 mb-4">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-[#202c33] border-2 border-[#00a884] mb-2 flex items-center justify-center shadow-md">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <User className="w-8 h-8 text-[#8696a0]" />
            )}
          </div>
          <h3 className="text-lg font-bold text-white">{nickname}</h3>
          <span className="text-xs text-[#00a884] font-mono font-medium">@{username}</span>
        </div>

        {/* QR Code Container */}
        <div className="flex justify-center mb-4">
          {qrUrl ? (
            <div className="p-3 bg-white rounded-2xl shadow-lg">
              <img src={qrUrl} alt="QR Code" className="w-48 h-48 block" />
            </div>
          ) : (
            <div className="w-48 h-48 bg-[#202c33] rounded-2xl flex items-center justify-center text-xs text-[#8696a0] animate-pulse">
              কিউআর কোড তৈরি হচ্ছে...
            </div>
          )}
        </div>

        <p className="text-xs text-[#8696a0] mb-5">
          আপনার বন্ধু তাদের মোবাইল ক্যামেরা দিয়ে স্ক্যান করলেই সরাসরি আপনার সাথে যুক্ত হয়ে যাবেন।
        </p>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyUsername}
            className="wa-press min-h-[42px] flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] text-xs font-semibold rounded-xl border border-[#2f3d45]"
          >
            {copiedUsername ? <Check className="w-4 h-4 text-[#00a884]" /> : <Copy className="w-4 h-4 text-[#00a884]" />}
            <span>{copiedUsername ? 'কপি হয়েছে!' : 'ইউজারনেম কপি'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="wa-press min-h-[42px] flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold rounded-xl shadow-md"
          >
            {copiedLink ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            <span>{copiedLink ? 'লিংক কপি হয়েছে!' : 'ইনভাইট লিংক'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
