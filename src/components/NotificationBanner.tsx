import React from 'react';
import { User, Phone, Video, MessageSquare, X } from 'lucide-react';

interface NotificationBannerProps {
  notification: {
    type: 'message' | 'call';
    senderUsername: string;
    senderNickname: string;
    senderAvatar?: string;
    content?: string;
    callType?: 'audio' | 'video';
  } | null;
  onClose: () => void;
  onClick: () => void;
}

export const NotificationBanner: React.FC<NotificationBannerProps> = ({
  notification,
  onClose,
  onClick,
}) => {
  if (!notification) return null;

  return (
    <div className="fixed top-3 inset-x-3 sm:inset-x-auto sm:right-4 sm:max-w-sm z-50 animate-in slide-in-from-top-4 duration-200">
      <div
        onClick={onClick}
        className="bg-[#202c33] border border-[#2a3942] rounded-2xl p-3.5 shadow-2xl flex items-center gap-3 cursor-pointer hover:bg-[#2a3942] transition-colors text-white relative"
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="absolute top-2 right-2 p-1 text-[#8696a0] hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-12 h-12 rounded-full overflow-hidden bg-[#111b21] border border-[#00a884] flex items-center justify-center shrink-0">
          {notification.senderAvatar ? (
            <img src={notification.senderAvatar} alt="" className="w-full h-full object-cover" />
          ) : (
            <User className="w-6 h-6 text-[#8696a0]" />
          )}
        </div>

        <div className="min-w-0 flex-1 pr-4">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-xs font-bold text-white truncate">
              {notification.senderNickname}
            </span>
            <span className="text-[10px] text-[#00a884] font-mono">
              @{notification.senderUsername}
            </span>
          </div>

          <p className="text-xs text-[#8696a0] truncate flex items-center gap-1.5">
            {notification.type === 'call' ? (
              <>
                {notification.callType === 'video' ? <Video className="w-3.5 h-3.5 text-[#00a884]" /> : <Phone className="w-3.5 h-3.5 text-[#00a884]" />}
                <span className="text-white font-medium">
                  {notification.callType === 'video' ? 'ইনকামিং ভিডিও কল...' : 'ইনকামিং ভয়েস কল...'}
                </span>
              </>
            ) : (
              <>
                <MessageSquare className="w-3.5 h-3.5 text-[#00a884]" />
                <span className="truncate">{notification.content || 'নতুন বার্তা'}</span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
