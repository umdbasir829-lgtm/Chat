import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Phone,
  Video,
  MoreVertical,
  Paperclip,
  Image as ImageIcon,
  Camera,
  Mic,
  Square,
  Send,
  Smile,
  Check,
  CheckCheck,
  User,
  Trash2,
  FileText,
  Download,
  X,
  Copy,
  CheckSquare,
  Square as SquareIcon
} from 'lucide-react';
import { Contact, ChatMessage, CallType } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { ContactProfileModal } from './ContactProfileModal';

interface WhatsAppChatViewProps {
  contact: Contact;
  messages: ChatMessage[];
  isTyping: boolean;
  onBack: () => void;
  onSendMessage: (
    content: string,
    type?: 'text' | 'image' | 'file' | 'audio',
    fileMeta?: { fileName?: string; fileSize?: number; fileType?: string }
  ) => void;
  onSendTyping: (isTyping: boolean) => void;
  onStartCall: (callType: CallType) => void;
  onClearChat: () => void;
  onDeleteContact: () => void;
  onDeleteMessage?: (msgId: string) => void;
  onDeleteMessages?: (msgIds: string[]) => void;
}

// Compress image on canvas before sending
function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDimension = 1280;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const WhatsAppChatView: React.FC<WhatsAppChatViewProps> = ({
  contact,
  messages,
  isTyping,
  onBack,
  onSendMessage,
  onSendTyping,
  onStartCall,
  onClearChat,
  onDeleteContact,
  onDeleteMessage,
  onDeleteMessages,
}) => {
  const [inputText, setInputText] = useState('');
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [audioRecordingDuration, setAudioRecordingDuration] = useState(0);
  const [showMenu, setShowMenu] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);

  // Profile modal & message action modal
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [selectedMessageForAction, setSelectedMessageForAction] = useState<ChatMessage | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // WhatsApp Message Multi-Selection Mode
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);

  // In-app confirm modals
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showSelectedDeleteConfirm, setShowSelectedDeleteConfirm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);

    onSendTyping(true);
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      onSendTyping(false);
    }, 1500);
  };

  const handleSend = () => {
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim(), 'text');
    setInputText('');
    onSendTyping(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressedDataUrl = await compressImage(file);
      onSendMessage(compressedDataUrl, 'image', {
        fileName: file.name,
        fileSize: Math.round((compressedDataUrl.length * 3) / 4),
        fileType: 'image/jpeg',
      });
    } catch (err) {
      console.error(err);
      alert('ছবি পাঠাতে সমস্যা হয়েছে।');
    } finally {
      e.target.value = '';
      setShowAttachMenu(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      alert('ফাইলের আকার সর্বোচ্চ ৮ মেগাবাইট (8MB) হতে হবে।');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSendMessage(reader.result, 'file', {
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || 'application/octet-stream',
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
    setShowAttachMenu(false);
  };

  const startRecordingAudio = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());

        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            onSendMessage(reader.result, 'audio', {
              fileName: `voice_${Date.now()}.webm`,
              fileSize: audioBlob.size,
              fileType: 'audio/webm',
            });
          }
        };
        reader.readAsDataURL(audioBlob);
      };

      mediaRecorder.start();
      setIsRecordingAudio(true);
      setAudioRecordingDuration(0);

      recordingTimerRef.current = window.setInterval(() => {
        setAudioRecordingDuration((prev) => prev + 1);
      }, 1000);
    } catch {
      alert('মাইক্রোফোন পারমিশন প্রয়োজন।');
    }
  };

  const stopRecordingAudio = () => {
    if (mediaRecorderRef.current && isRecordingAudio) {
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const cancelRecordingAudio = () => {
    if (mediaRecorderRef.current && isRecordingAudio) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      setIsRecordingAudio(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const toggleMessageSelection = (msgId: string) => {
    setSelectedMessageIds((prev) => {
      if (prev.includes(msgId)) {
        const next = prev.filter((id) => id !== msgId);
        if (next.length === 0) {
          setIsSelectionMode(false);
        }
        return next;
      } else {
        return [...prev, msgId];
      }
    });
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const emojis = ['👍', '❤️', '😂', '🔥', '👋', '🙏', '👌', '⚡', '🎉', '😊', '😍', '👏'];

  return (
    <div className="fixed inset-0 z-30 flex flex-col w-screen h-full bg-[#0b141a] text-[#e9edef] overflow-hidden select-none font-sans">
      {/* Hidden File Inputs */}
      <input type="file" ref={imageInputRef} onChange={handleImageSelect} accept="image/*" className="hidden" />
      <input type="file" ref={cameraInputRef} onChange={handleImageSelect} accept="image/*" capture="environment" className="hidden" />
      <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" />

      {/* Top Header - WhatsApp Style or Selection Mode Toolbar */}
      {isSelectionMode ? (
        <header className="h-16 pt-safe px-4 bg-[#202c33] flex items-center justify-between border-b border-[#2a3942] shrink-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedMessageIds([]);
              }}
              className="wa-press p-2 text-[#aebac1] hover:text-white rounded-full hover:bg-[#2a3942]"
              title="বন্ধ করুন"
              aria-label="বন্ধ করুন"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-sm font-bold text-white tracking-wide">
              {selectedMessageIds.length} টি সিলেক্টেড
            </h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const textContents = messages
                  .filter((m) => selectedMessageIds.includes(m.id) && m.type === 'text' && m.content)
                  .map((m) => m.content)
                  .join('\n');
                if (textContents) {
                  navigator.clipboard.writeText(textContents);
                  alert('সিলেক্টেড টেক্সট কপি করা হয়েছে!');
                }
                setIsSelectionMode(false);
                setSelectedMessageIds([]);
              }}
              className="wa-press p-2.5 text-[#aebac1] hover:text-white hover:bg-[#2a3942] rounded-full flex items-center gap-1.5 text-xs font-semibold"
              title="কপি করুন"
              aria-label="কপি করুন"
            >
              <Copy className="w-5 h-5 text-[#00a884]" />
            </button>

            <button
              type="button"
              onClick={() => setShowSelectedDeleteConfirm(true)}
              className="wa-press p-2.5 text-[#aebac1] hover:text-rose-400 hover:bg-[#2a3942] rounded-full flex items-center gap-1.5 text-xs font-semibold"
              title="ডিলিট করুন"
              aria-label="ডিলিট করুন"
            >
              <Trash2 className="w-5 h-5 text-rose-400" />
            </button>
          </div>
        </header>
      ) : (
        <header className="h-16 pt-safe px-2 sm:px-4 bg-[#202c33] flex items-center justify-between border-b border-[#2a3942] shrink-0 z-20">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="wa-press p-2 text-[#aebac1] hover:text-white rounded-full hover:bg-[#2a3942]"
              title="ফিরে যান"
              aria-label="ফিরে যান"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            {/* Clickable Profile Avatar & Name */}
            <div
              onClick={() => setShowProfileModal(true)}
              className="wa-press flex items-center gap-2.5 min-w-0 cursor-pointer group"
              title="প্রোফাইল দেখুন"
            >
              <div className="relative w-10 h-10 rounded-full overflow-hidden bg-[#111b21] border border-[#2a3942] flex items-center justify-center shrink-0">
                {contact.avatarUrl ? (
                  <img src={contact.avatarUrl} alt={contact.nickname} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-5 h-5 text-[#8696a0]" />
                )}
                {contact.isOnline && (
                  <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#00a884] rounded-full border border-[#202c33]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-white truncate leading-tight group-hover:text-[#00a884]">
                  {contact.nickname}
                </h2>
                <div className="text-[11px] text-[#8696a0] truncate leading-tight flex items-center gap-1">
                  {isTyping ? (
                    <span className="text-[#00a884] font-medium animate-pulse">টাইপ করছেন...</span>
                  ) : contact.isOnline ? (
                    <span className="text-[#00a884]">অনলাইন</span>
                  ) : (
                    <span>অফলাইন</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onStartCall('audio')}
              className="wa-press p-2.5 text-[#aebac1] hover:text-white hover:bg-[#2a3942] rounded-full"
              title="ভয়েস কল"
              aria-label="ভয়েস কল"
            >
              <Phone className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onStartCall('video')}
              className="wa-press p-2.5 text-[#aebac1] hover:text-white hover:bg-[#2a3942] rounded-full"
              title="ভিডিও কল"
              aria-label="ভিডিও কল"
            >
              <Video className="w-5 h-5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMenu(!showMenu)}
                className="wa-press p-2.5 text-[#aebac1] hover:text-white hover:bg-[#2a3942] rounded-full"
                title="মেনু"
                aria-label="মেনু"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {showMenu && (
                <div className="wa-pop absolute top-12 right-0 w-48 bg-[#202c33] border border-[#2a3942] rounded-2xl p-1.5 shadow-2xl z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      setShowProfileModal(true);
                    }}
                    className="wa-press w-full flex items-center gap-2.5 px-3 py-2.5 text-xs text-[#e9edef] hover:bg-[#111b21] rounded-xl text-left"
                  >
                    <User className="w-4 h-4 text-[#00a884]" />
                    <span>ভিউ প্রোফাইল</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      setShowClearConfirm(true);
                    }}
                    className="wa-press w-full flex items-center gap-2.5 px-3 py-2.5 text-xs text-[#e9edef] hover:bg-[#111b21] rounded-xl text-left"
                  >
                    <Trash2 className="w-4 h-4 text-amber-400" />
                    <span>চ্যাট মুছুন (Clear)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      setShowDeleteConfirm(true);
                    }}
                    className="wa-press w-full flex items-center gap-2.5 px-3 py-2.5 text-xs text-rose-400 hover:bg-[#111b21] rounded-xl text-left"
                  >
                    <X className="w-4 h-4" />
                    <span>ফ্রেন্ড ডিলিট করুন</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Messages Scroll Feed */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 bg-[#0b141a]">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center text-[#8696a0] text-xs">
            <div className="w-12 h-12 rounded-full bg-[#202c33] flex items-center justify-center mb-2 text-[#00a884]">
              <User className="w-6 h-6" />
            </div>
            <span>{contact.nickname}-এর সাথে সরাসরি চ্যাট বা কল করুন</span>
          </div>
        )}

        {messages.map((msg) => {
          const isSelected = selectedMessageIds.includes(msg.id);
          return (
            <div
              key={msg.id}
              onClick={() => {
                if (isSelectionMode) {
                  toggleMessageSelection(msg.id);
                } else {
                  setSelectedMessageForAction(msg);
                }
              }}
              className={`flex items-center gap-2.5 ${msg.isMe ? 'justify-end' : 'justify-start'} cursor-pointer group`}
              title="মেসেজে ক্লিক করে সিলেক্ট বা অপশন খুলুন"
            >
              {isSelectionMode && (
                <div className={`p-1 rounded-lg shrink-0 ${isSelected ? 'text-[#00a884]' : 'text-[#8696a0]'}`}>
                  {isSelected ? <CheckSquare className="w-5 h-5 fill-[#00a884]/20" /> : <SquareIcon className="w-5 h-5" />}
                </div>
              )}

              <div
                className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-sm relative transition-all ${
                  isSelected ? 'ring-2 ring-[#00a884] bg-[#2a3942]' : msg.isMe ? 'bg-[#005c4b] text-white rounded-tr-none' : 'bg-[#202c33] text-[#e9edef] rounded-tl-none'
                }`}
              >
                {/* Text */}
                {msg.type === 'text' && (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {msg.content}
                  </p>
                )}

                {/* Image */}
                {msg.type === 'image' && msg.content && (
                  <div className="space-y-1">
                    <img
                      src={msg.content}
                      alt={msg.fileName || 'Photo'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isSelectionMode) {
                          toggleMessageSelection(msg.id);
                        } else {
                          setSelectedImagePreview(msg.content || null);
                        }
                      }}
                      className="max-h-72 rounded-xl cursor-pointer hover:opacity-95 object-cover w-full"
                    />
                    {msg.fileName && (
                      <div className="text-[10px] opacity-75 truncate">{msg.fileName}</div>
                    )}
                  </div>
                )}

                {/* File */}
                {msg.type === 'file' && (
                  <div className="flex items-center gap-3 p-2 bg-black/20 rounded-xl">
                    <div className="p-2 bg-white/10 rounded-lg shrink-0">
                      <FileText className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{msg.fileName || 'File'}</div>
                      <div className="text-[10px] opacity-75">{formatFileSize(msg.fileSize)}</div>
                    </div>
                    {msg.content && (
                      <a
                        href={msg.content}
                        download={msg.fileName || 'download'}
                        className="p-1.5 hover:bg-white/20 rounded-lg transition-colors shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Download className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                )}

                {/* Audio Voice Note */}
                {msg.type === 'audio' && msg.content && (
                  <div className="py-1" onClick={(e) => e.stopPropagation()}>
                    <audio src={msg.content} controls className="h-9 max-w-[210px] sm:max-w-[240px]" />
                  </div>
                )}

                {/* WhatsApp Message Status Ticks:
                    - Single gray tick = Sent / Pending
                    - Double blue ticks = Delivered & Read */}
                <div
                  className={`flex items-center gap-1 mt-0.5 text-[10px] ${
                    msg.isMe ? 'text-[#8696a0] justify-end' : 'text-[#8696a0] justify-start'
                  }`}
                >
                  <span>{formatTime(msg.timestamp)}</span>
                  {msg.isMe && (
                    <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb] inline" />
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Peer Typing Indicator */}
        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-[#00a884] italic py-1">
            <span className="flex gap-1 items-center">
              <span className="w-1.5 h-1.5 bg-[#00a884] rounded-full animate-bounce" />
              <span className="w-1.5 h-1.5 bg-[#00a884] rounded-full animate-bounce [animation-delay:0.2s]" />
              <span className="w-1.5 h-1.5 bg-[#00a884] rounded-full animate-bounce [animation-delay:0.4s]" />
            </span>
            <span>{contact.nickname} টাইপ করছেন...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Floating Attachment Menu */}
      {showAttachMenu && (
        <div className="wa-pop absolute bottom-16 left-12 bg-[#202c33] border border-[#2a3942] rounded-2xl p-2 shadow-2xl z-40 flex flex-col gap-1 w-44">
          <button
            type="button"
            onClick={() => {
              imageInputRef.current?.click();
              setShowAttachMenu(false);
            }}
            className="wa-press flex items-center gap-2 px-3 py-2.5 text-xs text-white hover:bg-[#111b21] rounded-xl text-left"
          >
            <ImageIcon className="w-4 h-4 text-[#00a884]" />
            <span>গ্যালারি ছবি</span>
          </button>
          <button
            type="button"
            onClick={() => {
              cameraInputRef.current?.click();
              setShowAttachMenu(false);
            }}
            className="wa-press flex items-center gap-2 px-3 py-2.5 text-xs text-white hover:bg-[#111b21] rounded-xl text-left"
          >
            <Camera className="w-4 h-4 text-[#3b82f6]" />
            <span>ক্যামেরা ছবি</span>
          </button>
          <button
            type="button"
            onClick={() => {
              fileInputRef.current?.click();
              setShowAttachMenu(false);
            }}
            className="wa-press flex items-center gap-2 px-3 py-2.5 text-xs text-white hover:bg-[#111b21] rounded-xl text-left"
          >
            <Paperclip className="w-4 h-4 text-[#8b5cf6]" />
            <span>ফাইল / ডকুমেন্ট</span>
          </button>
        </div>
      )}

      {/* Floating Emoji Bar */}
      {showEmojiPicker && (
        <div className="wa-pop absolute bottom-16 inset-x-3 sm:left-4 sm:right-auto sm:w-80 bg-[#202c33] border border-[#2a3942] rounded-2xl p-2.5 shadow-2xl z-30 flex flex-wrap gap-2">
          <div className="w-full flex items-center justify-between text-xs text-[#8696a0] mb-1">
            <span>ইমোজি</span>
            <button type="button" onClick={() => setShowEmojiPicker(false)} className="wa-press text-[#8696a0] hover:text-white p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
          {emojis.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setInputText((prev) => prev + emoji);
                setShowEmojiPicker(false);
              }}
              className="wa-press text-xl p-1.5 hover:bg-[#111b21] rounded-lg"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Input Bar - Guaranteed Mobile Fit with Instant Press Response */}
      <div className="p-2 sm:p-2.5 bg-[#202c33] border-t border-[#2a3942] shrink-0 pb-safe z-20">
        {isRecordingAudio ? (
          <div className="flex items-center justify-between gap-3 bg-[#111b21] border border-rose-800/80 rounded-2xl px-4 py-2.5 shadow-xl">
            <div className="flex items-center gap-2.5 text-rose-400 text-xs font-bold">
              <div className="w-3 h-3 bg-rose-500 rounded-full animate-ping" />
              <span>রেকর্ড হচ্ছে... {audioRecordingDuration}s</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelRecordingAudio}
                className="wa-press min-h-[40px] px-4 bg-[#202c33] hover:bg-[#2a3942] border border-[#2f3d45] text-[#e9edef] text-xs font-semibold rounded-xl"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={stopRecordingAudio}
                className="wa-press min-h-[40px] px-5 bg-[#00a884] hover:bg-[#008f6f] text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-1.5"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>পাঠান</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 w-full max-w-full">
            <div className="flex-1 min-w-0 flex items-center bg-[#2a3942] rounded-3xl px-3 py-1.5 gap-1.5 shadow-inner">
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className="wa-press p-1.5 text-[#8696a0] hover:text-white rounded-full shrink-0"
                title="ইমোজি"
                aria-label="ইমোজি"
              >
                <Smile className="w-5 h-5" />
              </button>

              <input
                type="text"
                value={inputText}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="একটি বার্তা লিখুন..."
                className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-[#8696a0] outline-none py-1.5"
              />

              <button
                type="button"
                onClick={() => setShowAttachMenu(!showAttachMenu)}
                className="wa-press p-1.5 text-[#8696a0] hover:text-white rounded-full shrink-0"
                title="ফাইল ও ছবি"
                aria-label="ফাইল পাঠান"
              >
                <Paperclip className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="wa-press p-1.5 text-[#8696a0] hover:text-white rounded-full shrink-0 hidden xs:block"
                title="ক্যামেরা"
                aria-label="ক্যামেরা"
              >
                <Camera className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={inputText.trim() ? handleSend : startRecordingAudio}
              className="wa-press w-12 h-12 rounded-full bg-[#00a884] hover:bg-[#008f6f] text-white flex items-center justify-center shrink-0 shadow-lg"
              title={inputText.trim() ? 'বার্তা পাঠান' : 'ভয়েস রেকর্ড'}
              aria-label={inputText.trim() ? 'বার্তা পাঠান' : 'ভয়েস রেকর্ড'}
            >
              {inputText.trim() ? <Send className="w-5 h-5 ml-0.5" /> : <Mic className="w-5 h-5" />}
            </button>
          </div>
        )}
      </div>

      {/* Contact Profile Info Modal */}
      <ContactProfileModal
        isOpen={showProfileModal}
        contact={contact}
        onClose={() => setShowProfileModal(false)}
        onStartCall={onStartCall}
      />

      {/* Message Action Modal with WhatsApp Select Option */}
      {selectedMessageForAction && (
        <div
          onClick={() => setSelectedMessageForAction(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="wa-pop w-full max-w-xs bg-[#111b21] border border-[#2a3942] rounded-3xl p-5 shadow-2xl text-[#e9edef] relative text-center"
          >
            <button
              type="button"
              onClick={() => setSelectedMessageForAction(null)}
              className="wa-press absolute top-3 right-3 p-1.5 text-[#8696a0] hover:text-white rounded-full bg-[#202c33]"
            >
              <X className="w-4 h-4" />
            </button>

            <h3 className="text-sm font-bold text-white mb-4">মেসেজ অপশন</h3>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  const mId = selectedMessageForAction.id;
                  setSelectedMessageForAction(null);
                  setIsSelectionMode(true);
                  setSelectedMessageIds([mId]);
                }}
                className="wa-press w-full flex items-center justify-center gap-2.5 py-3 px-4 bg-[#202c33] hover:bg-[#2a3942] border border-[#2f3d45] text-white text-xs font-bold rounded-xl shadow-md"
              >
                <CheckSquare className="w-4 h-4 text-[#00a884]" />
                <span>মেসেজ সিলেক্ট করুন (Select)</span>
              </button>

              {selectedMessageForAction.type === 'text' && selectedMessageForAction.content && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(selectedMessageForAction.content || '');
                    setCopiedMsgId(selectedMessageForAction.id);
                    setTimeout(() => {
                      setCopiedMsgId(null);
                      setSelectedMessageForAction(null);
                    }, 900);
                  }}
                  className="wa-press w-full flex items-center justify-center gap-2.5 py-3 px-4 bg-[#202c33] hover:bg-[#2a3942] border border-[#2f3d45] text-white text-xs font-semibold rounded-xl shadow-md"
                >
                  {copiedMsgId ? <Check className="w-4 h-4 text-[#00a884]" /> : <Copy className="w-4 h-4 text-[#00a884]" />}
                  <span>{copiedMsgId ? 'কপি হয়েছে!' : 'টেক্সট কপি করুন'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (onDeleteMessage) {
                    onDeleteMessage(selectedMessageForAction.id);
                  }
                  setSelectedMessageForAction(null);
                }}
                className="wa-press w-full flex items-center justify-center gap-2.5 py-3 px-4 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-200 hover:text-white text-xs font-bold rounded-xl shadow-md"
              >
                <Trash2 className="w-4 h-4 text-rose-400" />
                <span>এই মেসেজটি মুছুন</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox for Previewing Images */}
      {selectedImagePreview && (
        <div
          onClick={() => setSelectedImagePreview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90"
        >
          <div className="wa-pop relative max-w-3xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSelectedImagePreview(null)}
              className="wa-press absolute -top-10 right-0 p-2 text-[#aebac1] hover:text-white"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={selectedImagePreview}
              alt="Preview"
              className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* Confirm Deletion of Selected Messages */}
      <ConfirmModal
        isOpen={showSelectedDeleteConfirm}
        title="সিলেক্টেড মেসেজ মুছুন"
        message={`আপনি কি এই ${selectedMessageIds.length}টি মেসেজ মুছে ফেলতে চান?`}
        confirmText="মুছে ফেলুন"
        onConfirm={() => {
          setShowSelectedDeleteConfirm(false);
          if (onDeleteMessages) {
            onDeleteMessages(selectedMessageIds);
          }
          setSelectedMessageIds([]);
          setIsSelectionMode(false);
        }}
        onCancel={() => setShowSelectedDeleteConfirm(false)}
      />

      <ConfirmModal
        isOpen={showClearConfirm}
        title="চ্যাট মুছে ফেলুন"
        message="আপনি কি এই চ্যাটের সমস্ত মেসেজ মুছে ফেলতে চান?"
        confirmText="সব মুছুন"
        onConfirm={() => {
          setShowClearConfirm(false);
          onClearChat();
        }}
        onCancel={() => setShowClearConfirm(false)}
      />

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title="ফ্রেন্ড ডিলিট করুন"
        message={`আপনি কি "${contact.nickname}" কে ফ্রেন্ড লিস্ট থেকে ডিলিট করতে চান?`}
        confirmText="ডিলিট"
        onConfirm={() => {
          setShowDeleteConfirm(false);
          onDeleteContact();
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
};
