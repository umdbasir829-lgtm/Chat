import React from 'react';
import { X, User, AtSign, Shield, Phone, Video } from 'lucide-react';
import { Contact } from '../types';

interface ContactProfileModalProps {
  isOpen: boolean;
  contact: Contact | null;
  onClose: () => void;
  onStartCall: (type: 'audio' | 'video') => void;
}

export const ContactProfileModal: React.FC<ContactProfileModalProps> = ({
  isOpen,
  contact,
  onClose,
  onStartCall,
}) => {
  if (!isOpen || !contact) return null;

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div onClick={(e) => e.stopPropagation()} className="wa-pop relative w-full max-w-sm bg-[#111b21] border border-[#2a3942] rounded-3xl p-6 shadow-2xl text-center text-[#e9edef]">
        <button
          type="button"
          onClick={onClose}
          className="wa-press absolute top-4 right-4 p-2 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
          aria-label="বন্ধ করুন"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Big Avatar */}
        <div className="relative mx-auto w-28 h-28 rounded-full overflow-hidden bg-[#202c33] border-3 border-[#00a884] mb-3 flex items-center justify-center shadow-xl">
          {contact.avatarUrl ? (
            <img src={contact.avatarUrl} alt={contact.nickname} className="w-full h-full object-cover" />
          ) : (
            <User className="w-14 h-14 text-[#8696a0]" />
          )}
        </div>

        <h3 className="text-xl font-bold text-white mb-1">{contact.nickname}</h3>
        <div className="text-xs text-[#00a884] font-mono font-medium mb-4 flex items-center justify-center gap-1">
          <AtSign className="w-3.5 h-3.5" />
          <span>{contact.username}</span>
        </div>

        {/* Status Pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#202c33] border border-[#2a3942] text-xs mb-6">
          <span className={`w-2.5 h-2.5 rounded-full ${contact.isOnline ? 'bg-[#00a884]' : 'bg-[#8696a0]'}`} />
          <span className={contact.isOnline ? 'text-[#00a884] font-medium' : 'text-[#8696a0]'}>
            {contact.isOnline ? 'অনলাইন (Online)' : 'অফলাইন (Offline)'}
          </span>
        </div>

        {/* Call Actions */}
        <div className="grid grid-cols-2 gap-3 mb-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartCall('audio');
            }}
            className="wa-press flex items-center justify-center gap-2 py-3 px-4 bg-[#202c33] hover:bg-[#2a3942] text-[#00a884] text-xs font-bold rounded-2xl border border-[#2a3942]"
          >
            <Phone className="w-4 h-4" />
            <span>ভয়েস কল</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartCall('video');
            }}
            className="wa-press flex items-center justify-center gap-2 py-3 px-4 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold rounded-2xl shadow-md"
          >
            <Video className="w-4 h-4" />
            <span>ভিডিও কল</span>
          </button>
        </div>

        <div className="pt-4 mt-2 border-t border-[#222e35] text-[11px] text-[#8696a0] flex items-center justify-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-[#00a884]" />
          <span>এন্ড-টু-এন্ড পিটুপি এনক্রিপ্টেড চ্যাট</span>
        </div>
      </div>
    </div>
  );
};
