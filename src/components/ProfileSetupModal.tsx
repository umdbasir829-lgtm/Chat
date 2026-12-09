import React, { useState, useRef } from 'react';
import { Camera, Check, User, Smartphone, X } from 'lucide-react';

interface ProfileSetupModalProps {
  isOpen: boolean;
  initialNickname?: string;
  initialUsername?: string;
  initialAvatar?: string;
  onSave: (nickname: string, username: string, avatarUrl?: string) => void;
  onClose?: () => void;
  onOpenInstall?: () => void;
}

// 6 colorful default SVG avatars
const PRESET_AVATARS = [
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%2300a884"/><circle cx="50" cy="40" r="20" fill="%23ffffff"/><path d="M20,85 C25,65 75,65 80,85" fill="%23ffffff"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%233b82f6"/><circle cx="50" cy="40" r="20" fill="%23ffffff"/><path d="M20,85 C25,65 75,65 80,85" fill="%23ffffff"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%238b5cf6"/><circle cx="50" cy="40" r="20" fill="%23ffffff"/><path d="M20,85 C25,65 75,65 80,85" fill="%23ffffff"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23ec4899"/><circle cx="50" cy="40" r="20" fill="%23ffffff"/><path d="M20,85 C25,65 75,65 80,85" fill="%23ffffff"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%23f59e0b"/><circle cx="50" cy="40" r="20" fill="%23ffffff"/><path d="M20,85 C25,65 75,65 80,85" fill="%23ffffff"/></svg>',
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="%2306b6d4"/><circle cx="50" cy="40" r="20" fill="%23ffffff"/><path d="M20,85 C25,65 75,65 80,85" fill="%23ffffff"/></svg>',
];

export const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({
  isOpen,
  initialNickname = '',
  initialUsername = '',
  initialAvatar = '',
  onSave,
  onClose,
  onOpenInstall,
}) => {
  const [nickname, setNickname] = useState(initialNickname || '');
  const [username, setUsername] = useState(
    initialUsername || 'user_' + Math.random().toString(36).substring(2, 7)
  );
  const [avatarUrl, setAvatarUrl] = useState<string>(initialAvatar || PRESET_AVATARS[0]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 180;
          canvas.height = 180;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 180, 180);
            const optimized = canvas.toDataURL('image/jpeg', 0.85);
            setAvatarUrl(optimized);
          }
        };
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) return;
    const cleanUser = username.trim().toLowerCase().replace(/[@\s]/g, '').replace(/[^a-z0-9_-]/g, '') || 'user';
    onSave(nickname.trim(), cleanUser, avatarUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <div className="wa-pop w-full max-w-sm bg-[#111b21] border border-[#222e35] rounded-3xl p-6 shadow-2xl text-center relative text-[#e9edef]">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="wa-press absolute top-4 right-4 p-2 text-[#8696a0] hover:text-white hover:bg-[#202c33] rounded-full"
            title="বন্ধ করুন"
            aria-label="বন্ধ করুন"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <h2 className="text-xl font-bold mb-1 text-white">প্রোফাইল তৈরি করুন</h2>
        <p className="text-xs text-[#8696a0] mb-5">
          আপনার নাম ও প্রোফাইল ছবি নির্বাচন করুন
        </p>

        {/* Hidden File Input */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handlePhotoUpload}
          accept="image/*"
          className="hidden"
        />

        {/* Main Avatar Display & Camera Button */}
        <div
          className="wa-press relative mx-auto w-24 h-24 mb-3 group cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
          title="গ্যালারি বা ক্যামেরা থেকে ছবি দিন"
        >
          <div className="w-24 h-24 rounded-full overflow-hidden bg-[#202c33] border-3 border-[#00a884] flex items-center justify-center shadow-lg">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <User className="w-12 h-12 text-[#8696a0]" />
            )}
          </div>
          <button
            type="button"
            className="wa-press absolute bottom-0 right-0 p-2 bg-[#00a884] hover:bg-[#008f6f] text-white rounded-full shadow-md"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Preset Avatars Picker */}
        <div className="mb-5">
          <span className="text-[11px] text-[#8696a0] block mb-2">
            অথবা যেকোনো একটি অবতার সিলেক্ট করুন:
          </span>
          <div className="flex items-center justify-center gap-2">
            {PRESET_AVATARS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setAvatarUrl(preset)}
                className={`wa-press w-9 h-9 rounded-full overflow-hidden border-2 ${
                  avatarUrl === preset ? 'border-white scale-110 shadow-md shadow-[#00a884]/40' : 'border-transparent opacity-75 hover:opacity-100'
                }`}
              >
                <img src={preset} alt={`Preset ${idx}`} className="w-full h-full" />
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-left">
          <div>
            <label className="block text-xs font-semibold text-[#8696a0] mb-1">
              আপনার পুরো নাম:
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="যেমন: বাসির আহমেদ"
              maxLength={30}
              required
              autoFocus
              className="w-full bg-[#202c33] border border-[#2a3942] focus:border-[#00a884] rounded-xl px-4 py-3 text-white text-sm outline-none placeholder:text-[#8696a0]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#8696a0] mb-1">
              ইউজারনেম (সহজ ছোট নাম, বন্ধুরা এটি দিয়ে খুঁজবে):
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#00a884] font-bold">
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[@\s]/g, '').replace(/[^a-z0-9_-]/g, ''))}
                placeholder="username"
                maxLength={20}
                required
                className="w-full bg-[#202c33] border border-[#2a3942] focus:border-[#00a884] rounded-xl pl-8 pr-4 py-2.5 text-sm text-white font-mono outline-none placeholder:text-[#8696a0]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!nickname.trim()}
            className="wa-press w-full min-h-[46px] mt-2 flex items-center justify-center gap-2 py-3 px-4 bg-[#00a884] hover:bg-[#008f6f] disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-lg"
          >
            <Check className="w-4 h-4" />
            <span>হোমে প্রবেশ করুন</span>
          </button>
        </form>

        {onOpenInstall && (
          <button
            type="button"
            onClick={onOpenInstall}
            className="wa-press w-full mt-3 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#202c33] hover:bg-[#2a3942] border border-[#2a3942] text-[#00a884] font-semibold text-xs rounded-xl"
          >
            <Smartphone className="w-4 h-4" />
            <span>মোবাইলে অ্যাপ ইনস্টল করুন</span>
          </button>
        )}
      </div>
    </div>
  );
};
