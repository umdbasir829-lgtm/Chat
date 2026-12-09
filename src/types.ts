export type CallType = 'audio' | 'video';

export type CallStatus = 'idle' | 'calling' | 'incoming' | 'connected' | 'ended';

export interface UserProfile {
  username: string;
  nickname: string;
  avatarUrl?: string;
}

export interface Contact {
  username: string;
  nickname: string;
  avatarUrl?: string;
  lastMessage?: string;
  lastMessageTimestamp?: number;
  unreadCount?: number;
  isOnline?: boolean;
}

export interface ChatMessage {
  id: string;
  senderUsername: string;
  targetUsername: string;
  senderNickname?: string;
  senderAvatar?: string;
  isMe: boolean;
  type: 'text' | 'image' | 'file' | 'audio';
  content?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  timestamp: number;
  status?: 'sending' | 'sent' | 'delivered' | 'read';
}

export interface CallState {
  status: CallStatus;
  type: CallType;
  isCaller: boolean;
  targetUsername: string;
  targetNickname: string;
  targetAvatar?: string;
  startTime: number | null;
  isMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing: boolean;
}

export interface RemotePeerInfo {
  id: string;
  code: string;
  nickname: string;
}
