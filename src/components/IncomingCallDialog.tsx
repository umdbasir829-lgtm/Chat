import React, { useEffect } from 'react';
import { Phone, Video, PhoneOff } from 'lucide-react';
import { CallType } from '../types';
import { soundManager } from '../utils/sound';

interface IncomingCallDialogProps {
  isOpen: boolean;
  callerName: string;
  callType: CallType;
  onAccept: () => void;
  onReject: () => void;
}

export const IncomingCallDialog: React.FC<IncomingCallDialogProps> = ({
  isOpen,
  callerName,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in zoom-in-95 duration-200">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-700/80 rounded-3xl p-6 shadow-2xl text-center relative overflow-hidden">
        {/* Glow backdrop */}
        <div className="absolute -top-12 -left-12 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Pulsing Avatar */}
        <div className="relative mx-auto my-4 w-24 h-24 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-cyan-500/20 animate-ping opacity-75" />
          <div className="absolute inset-2 rounded-full bg-cyan-500/30 animate-pulse" />
          <div className="relative w-20 h-20 rounded-full bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-white shadow-lg">
            {callType === 'video' ? (
              <Video className="w-10 h-10 text-white" />
            ) : (
              <Phone className="w-10 h-10 text-white" />
            )}
          </div>
        </div>

        <div className="mb-2">
          <span className="text-xs uppercase tracking-wider text-cyan-400 font-semibold">
            {callType === 'video' ? 'ইনকামিং ভিডিও কল' : 'ইনকামিং ফোন কল'}
          </span>
          <h3 className="text-xl font-bold text-white mt-1">
            {callerName || 'আপনার বন্ধু'}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            সরাসরি পিটুপি এনক্রিপ্টেড কল আসছে...
          </p>
        </div>

        {/* Buttons */}
        <div className="grid grid-cols-2 gap-4 mt-8">
          <button
            onClick={() => {
              soundManager.stopRinging();
              onReject();
            }}
            className="flex flex-col items-center justify-center gap-1.5 py-3 px-4 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white rounded-2xl active:scale-95 transition-all group"
          >
            <div className="w-12 h-12 rounded-full bg-rose-600 group-hover:bg-rose-700 flex items-center justify-center text-white shadow-md">
              <PhoneOff className="w-6 h-6" />
            </div>
            <span className="text-xs font-semibold">কেটে দিন</span>
          </button>

          <button
            onClick={() => {
              soundManager.stopRinging();
              onAccept();
            }}
            className="flex flex-col items-center justify-center gap-1.5 py-3 px-4 bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white rounded-2xl active:scale-95 transition-all group"
          >
            <div className="w-12 h-12 rounded-full bg-emerald-600 group-hover:bg-emerald-700 flex items-center justify-center text-white shadow-md animate-bounce">
              {callType === 'video' ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
            </div>
            <span className="text-xs font-semibold">রিসিভ করুন</span>
          </button>
        </div>
      </div>
    </div>
  );
};
