import React, { useEffect } from 'react';
import { Phone, Video, PhoneOff, User } from 'lucide-react';
import { CallType } from '../types';
import { soundManager } from '../utils/sound';

interface IncomingCallDialogProps {
  isOpen: boolean;
  callerName: string;
  callerAvatar?: string;
  callType: CallType;
  onAccept: () => void;
  onReject: () => void;
}

export const IncomingCallDialog: React.FC<IncomingCallDialogProps> = ({
  isOpen,
  callerName,
  callerAvatar,
  callType,
  onAccept,
  onReject,
}) => {
  useEffect(() => {
    if (isOpen) {
      soundManager.startRinging();
    } else {
      soundManager.stopRinging();
    }
    return () => {
      soundManager.stopRinging();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0b141a] text-white p-6 pt-safe pb-safe select-none wa-pop">
      {/* Top Caller Info */}
      <div className="flex flex-col items-center text-center mt-10 sm:mt-16">
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#202c33] border border-[#2a3942] text-[11px] font-semibold text-[#00a884] mb-6">
          {callType === 'video' ? <Video className="w-3.5 h-3.5" /> : <Phone className="w-3.5 h-3.5" />}
          <span>{callType === 'video' ? 'হোয়াটসঅ্যাপ ভিডিও কল' : 'হোয়াটসঅ্যাপ ভয়েস কল'}</span>
        </div>

        {/* Caller Avatar with Pulsing Emerald Ring */}
        <div className="relative mb-6 w-32 h-32 flex items-center justify-center">
          <div className="absolute -inset-4 rounded-full bg-[#00a884]/20 animate-ping" />
          <div className="absolute -inset-2 rounded-full bg-[#00a884]/30 animate-pulse" />
          <div className="relative w-28 h-28 rounded-full overflow-hidden bg-[#202c33] border-3 border-[#00a884] flex items-center justify-center shadow-2xl">
            {callerAvatar ? (
              <img src={callerAvatar} alt={callerName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-14 h-14 text-[#8696a0]" />
            )}
          </div>
        </div>

        <h3 className="text-2xl font-bold text-white tracking-tight">
          {callerName || 'বন্ধু'}
        </h3>
        <p className="text-xs text-[#8696a0] mt-1.5 animate-pulse">
          কল আসছে...
        </p>
      </div>

      {/* Bottom WhatsApp Decline & Accept Buttons */}
      <div className="w-full max-w-xs mx-auto grid grid-cols-2 gap-8 mb-8 sm:mb-12">
        <button
          type="button"
          onClick={() => {
            soundManager.stopRinging();
            onReject();
          }}
          className="wa-press flex flex-col items-center justify-center gap-2.5 group"
        >
          <div className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center text-white shadow-xl shadow-rose-600/30">
            <PhoneOff className="w-7 h-7" />
          </div>
          <span className="text-xs font-semibold text-rose-300">কেটে দিন</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.stopRinging();
            onAccept();
          }}
          className="wa-press flex flex-col items-center justify-center gap-2.5 group"
        >
          <div className="w-16 h-16 rounded-full bg-[#00a884] hover:bg-[#00c896] flex items-center justify-center text-white shadow-xl shadow-[#00a884]/40 animate-bounce">
            {callType === 'video' ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
          </div>
          <span className="text-xs font-bold text-[#00a884]">রিসিভ করুন</span>
        </button>
      </div>
    </div>
  );
};
