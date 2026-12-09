import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'ডিলিট করুন',
  cancelText = 'বাতিল',
  isDanger = true,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div onClick={onCancel} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div onClick={(e) => e.stopPropagation()} className="wa-pop w-full max-w-xs sm:max-w-sm bg-[#111b21] border border-[#2a3942] rounded-3xl p-5 sm:p-6 shadow-2xl text-center text-[#e9edef] relative">
        <button
          type="button"
          onClick={onCancel}
          className="wa-press absolute top-4 right-4 p-1.5 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
          aria-label="বন্ধ করুন"
        >
          <X className="w-4 h-4" />
        </button>

        <div className={`mx-auto w-12 h-12 rounded-2xl flex items-center justify-center mb-3 ${
          isDanger ? 'bg-rose-500/15 text-rose-400' : 'bg-[#00a884]/15 text-[#00a884]'
        }`}>
          {isDanger ? <Trash2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
        </div>

        <h3 className="text-base font-bold text-white mb-1.5">{title}</h3>
        <p className="text-xs text-[#8696a0] mb-5 leading-relaxed">{message}</p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="wa-press min-h-[42px] py-2.5 px-3 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] text-xs font-semibold rounded-xl border border-[#2f3d45]"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`wa-press min-h-[42px] py-2.5 px-3 text-white text-xs font-bold rounded-xl shadow-md ${
              isDanger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-[#00a884] hover:bg-[#008f6f]'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
