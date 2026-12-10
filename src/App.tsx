import { useState, useEffect, useRef, useCallback } from 'react';
import { WhatsAppHome } from './components/WhatsAppHome';
import { WhatsAppChatView } from './components/WhatsAppChatView';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { MyQRCodeModal } from './components/MyQRCodeModal';
import { QRScannerModal } from './components/QRScannerModal';
import { CallModal } from './components/CallModal';
import { IncomingCallDialog } from './components/IncomingCallDialog';
import { NotificationBanner } from './components/NotificationBanner';
import { PWAInstallModal } from './components/PWAInstallModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { WebRTCManager } from './utils/webrtc';
import { soundManager } from './utils/sound';
import { UserProfile, Contact, ChatMessage, CallState, CallType } from './types';
import { db } from './firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';

const DEFAULT_APK_WS_URL = 'wss://ais-pre-ljyjnayl3zjg6vstbgfwy7-910762661731.asia-northeast1.run.app/ws';

function getWebSocketUrl(): string {
  const envWsUrl = import.meta.env.VITE_WS_URL as string | undefined;
  if (envWsUrl && envWsUrl.trim()) {
    return envWsUrl.trim();
  }

  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ||
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:'
    );

  if (isCapacitorNative) {
    return DEFAULT_APK_WS_URL;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function getSavedProfile(): UserProfile | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('wa_user_profile');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function getSavedContacts(): Contact[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem('wa_contacts');
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function getSavedChat(username: string): ChatMessage[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(`wa_chat_${username}`);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveChat(username: string, messages: ChatMessage[]) {
  if (typeof window === 'undefined') return;
  const trimmed = messages.slice(-300);
  localStorage.setItem(`wa_chat_${username}`, JSON.stringify(trimmed));
}

function requestNotificationPermission() {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

async function showSystemNotification(title: string, body: string, icon?: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: icon || '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'wa-p2p-alert',
          renotify: true,
        } as NotificationOptions);
        return;
      }
    }
    new Notification(title, {
      body,
      icon: icon || '/pwa-192x192.png',
    });
  } catch {
    // Fallback ignored if restricted
  }
}

export default function App() {
  const [myProfile, setMyProfile] = useState<UserProfile | null>(getSavedProfile());
  const [showProfileSetup, setShowProfileSetup] = useState(!getSavedProfile());

  const [contacts, setContacts] = useState<Contact[]>(getSavedContacts());
  const [activeContact, setActiveContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isPeerTyping, setIsPeerTyping] = useState(false);

  // Online active users
  const [activeOnlineUsers, setActiveOnlineUsers] = useState<Array<{ username: string; nickname: string; avatarUrl?: string; isOnline: boolean }>>([]);
  const [isSearchingUser, setIsSearchingUser] = useState(false);
  const [searchUserError, setSearchUserError] = useState<string | null>(null);

  // Floating Notification Banner for foreground alerts
  const [notification, setNotification] = useState<{
    type: 'message' | 'call';
    senderUsername: string;
    senderNickname: string;
    senderAvatar?: string;
    content?: string;
    callType?: CallType;
  } | null>(null);

  // Calls
  const [callState, setCallState] = useState<CallState>({
    status: 'idle',
    type: 'audio',
    isCaller: false,
    targetUsername: '',
    targetNickname: '',
    targetAvatar: '',
    startTime: null,
    isMuted: false,
    isVideoOff: false,
    isScreenSharing: false,
  });
  const [incomingCallOffer, setIncomingCallOffer] = useState<RTCSessionDescriptionInit | null>(null);

  // Media
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  // Modals
  const [showMyQR, setShowMyQR] = useState(false);
  const [showScannerQR, setShowScannerQR] = useState(false);
  const [showPWAInstall, setShowPWAInstall] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  // Refs to prevent WebRTCManager teardown when activeContact or callState changes
  const wsRef = useRef<WebSocket | null>(null);
  const webrtcRef = useRef<WebRTCManager | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const activeContactRef = useRef<Contact | null>(activeContact);
  const callTargetRef = useRef<string>(callState.targetUsername);

  useEffect(() => {
    activeContactRef.current = activeContact;
  }, [activeContact]);

  useEffect(() => {
    callTargetRef.current = callState.targetUsername;
  }, [callState.targetUsername]);

  // Send message over WebSocket
  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const persistContacts = (updated: Contact[]) => {
    setContacts(updated);
    localStorage.setItem('wa_contacts', JSON.stringify(updated));
  };

  // Select Contact & Load Chat History
  const handleSelectContact = useCallback((contact: Contact) => {
    navigator.vibrate?.(8);
    setActiveContact(contact);
    const history = getSavedChat(contact.username);
    setMessages(history);
    setIsPeerTyping(false);

    // Reset unread count
    setContacts((prev) => {
      const idx = prev.findIndex((c) => c.username === contact.username);
      if (idx < 0) return prev;
      const updated = [...prev];
      updated[idx] = { ...updated[idx], unreadCount: 0 };
      localStorage.setItem('wa_contacts', JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Initialize WebRTC ONCE (uses refs so active calls are never interrupted by state updates)
  useEffect(() => {
    webrtcRef.current = new WebRTCManager({
      onDataChannelOpen: () => {},
      onDataChannelClose: () => {},
      onMessageReceived: () => {},
      onTypingStatus: (typing: boolean) => {
        setIsPeerTyping(typing);
      },
      onRemoteStream: (stream: MediaStream) => {
        console.log('Received remote media stream:', stream.getTracks());
        setRemoteStream(stream);
      },
      onIncomingCall: (callType: CallType, offer?: RTCSessionDescriptionInit) => {
        if (offer) setIncomingCallOffer(offer);
        setCallState((prev) => ({
          ...prev,
          status: 'incoming',
          type: callType,
          isCaller: false,
        }));
      },
      onCallAccepted: () => {
        soundManager.playCallConnected();
        setCallState((prev) => ({
          ...prev,
          status: 'connected',
          startTime: Date.now(),
        }));
      },
      onCallRejected: () => {
        soundManager.playCallEnded();
        webrtcRef.current?.stopLocalMedia();
        setCallState((prev) => ({
          ...prev,
          status: 'idle',
          startTime: null,
        }));
        setLocalStream(null);
        setRemoteStream(null);
        setIncomingCallOffer(null);
      },
      onCallEnded: () => {
        soundManager.playCallEnded();
        setCallState((prev) => ({
          ...prev,
          status: 'idle',
          startTime: null,
          isMuted: false,
          isVideoOff: false,
          isScreenSharing: false,
        }));
        setLocalStream(null);
        setRemoteStream(null);
        setIncomingCallOffer(null);
      },
      onPeerMediaToggled: () => {},
      onSendSignal: (signalPayload: unknown) => {
        const targetUser = callTargetRef.current || activeContactRef.current?.username;
        if (!targetUser) return;

        sendWs({
          type: 'signal',
          targetUsername: targetUser,
          payload: signalPayload,
        });
      },
    });

    return () => {
      webrtcRef.current?.cleanupPeerConnection();
    };
  }, [sendWs]);

  // Add Contact via Firestore lookup with WS fallback
  const handleAddContact = useCallback(async (rawUsername: string) => {
    const clean = rawUsername.trim().toLowerCase().replace(/[@\s]/g, '');
    if (!clean) return;

    const currentProfile = getSavedProfile();
    if (currentProfile && clean === currentProfile.username.toLowerCase()) {
      alert('আপনি নিজের ইউজারনেম ফ্রেন্ড হিসেবে যোগ করতে পারবেন না।');
      return;
    }

    setIsSearchingUser(true);
    setSearchUserError(null);

    try {
      const userDocRef = doc(db, 'users', clean);
      const userSnap = await getDoc(userDocRef);
      if (userSnap.exists()) {
        const foundUser = userSnap.data();
        const newOrUpdatedContact: Contact = {
          username: foundUser.username || clean,
          nickname: foundUser.nickname || clean,
          avatarUrl: foundUser.avatarUrl,
          isOnline: Boolean(foundUser.isOnline ?? true),
          lastMessage: '',
          lastMessageTimestamp: Date.now(),
        };

        setContacts((prev) => {
          const existingIndex = prev.findIndex((c) => c.username === clean);
          const updated = [...prev];
          if (existingIndex >= 0) {
            updated[existingIndex] = {
              ...updated[existingIndex],
              nickname: foundUser.nickname || clean,
              avatarUrl: foundUser.avatarUrl,
              isOnline: Boolean(foundUser.isOnline ?? true),
            };
          } else {
            updated.unshift(newOrUpdatedContact);
          }
          localStorage.setItem('wa_contacts', JSON.stringify(updated));
          return updated;
        });

        setIsSearchingUser(false);
        handleSelectContact(newOrUpdatedContact);
        return;
      }
    } catch (err) {
      console.warn('Firestore user lookup fallback to WS:', err);
    }

    sendWs({
      type: 'find_and_add_user',
      targetUsername: clean,
    });

    // Timeout fallback so it never stays stuck on "খোঁজা হচ্ছে..."
    setTimeout(() => {
      setIsSearchingUser((searching) => {
        if (searching) {
          const fallbackContact: Contact = {
            username: clean,
            nickname: clean,
            isOnline: true,
            lastMessage: '',
            lastMessageTimestamp: Date.now(),
          };
          setContacts((prev) => {
            const exists = prev.some((c) => c.username === clean);
            if (!exists) {
              const updated = [fallbackContact, ...prev];
              localStorage.setItem('wa_contacts', JSON.stringify(updated));
              return updated;
            }
            return prev;
          });
          handleSelectContact(fallbackContact);
          return false;
        }
        return searching;
      });
    }, 2500);
  }, [sendWs, handleSelectContact]);

  // Connect WebSocket
  useEffect(() => {
    let isMounted = true;
    let heartbeatId: number | null = null;

    const connectWebSocket = () => {
      const wsUrl = getWebSocketUrl();
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const saved = getSavedProfile();
        if (saved) {
          ws.send(
            JSON.stringify({
              type: 'register',
              peerId: localStorage.getItem('p2p_user_id') || 'peer_' + Date.now(),
              username: saved.username,
              nickname: saved.nickname,
              avatarUrl: saved.avatarUrl,
            })
          );
        }

        if (heartbeatId) clearInterval(heartbeatId);
        heartbeatId = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const data = JSON.parse(event.data);

          switch (data.type) {
            case 'registered': {
              setMyProfile({
                username: data.username,
                nickname: data.nickname,
                avatarUrl: data.avatarUrl,
              });

              ws.send(JSON.stringify({ type: 'get_active_users' }));

              const params = new URLSearchParams(window.location.search);
              const addTarget = params.get('add') || params.get('connect');
              if (addTarget && addTarget.toLowerCase() !== data.username.toLowerCase()) {
                setTimeout(() => {
                  handleAddContact(addTarget.toLowerCase());
                }, 250);
              }
              break;
            }

            case 'profile_updated': {
              setMyProfile({
                username: data.username,
                nickname: data.nickname,
                avatarUrl: data.avatarUrl,
              });
              localStorage.setItem(
                'wa_user_profile',
                JSON.stringify({ username: data.username, nickname: data.nickname, avatarUrl: data.avatarUrl })
              );
              break;
            }

            case 'active_users_list': {
              if (Array.isArray(data.users)) {
                setActiveOnlineUsers(data.users);
                const onlineMap = new Map<string, { nickname: string; avatarUrl?: string }>();
                for (const u of data.users) {
                  onlineMap.set(u.username, { nickname: u.nickname, avatarUrl: u.avatarUrl });
                }

                // Live-sync isOnline status on all contacts
                setContacts((prev) => {
                  let changed = false;
                  const updated = prev.map((c) => {
                    const onlineInfo = onlineMap.get(c.username);
                    const nowOnline = Boolean(onlineInfo);
                    const nextNick = onlineInfo?.nickname || c.nickname;
                    const nextAvatar = onlineInfo?.avatarUrl || c.avatarUrl;
                    if (c.isOnline !== nowOnline || c.nickname !== nextNick || c.avatarUrl !== nextAvatar) {
                      changed = true;
                      return { ...c, isOnline: nowOnline, nickname: nextNick, avatarUrl: nextAvatar };
                    }
                    return c;
                  });
                  if (changed) {
                    localStorage.setItem('wa_contacts', JSON.stringify(updated));
                  }
                  return changed ? updated : prev;
                });

                // Live-sync active chat header online/offline badge
                setActiveContact((curr) => {
                  if (!curr) return curr;
                  const onlineInfo = onlineMap.get(curr.username);
                  const nowOnline = Boolean(onlineInfo);
                  if (curr.isOnline !== nowOnline) {
                    return {
                      ...curr,
                      isOnline: nowOnline,
                      nickname: onlineInfo?.nickname || curr.nickname,
                      avatarUrl: onlineInfo?.avatarUrl || curr.avatarUrl,
                    };
                  }
                  return curr;
                });
              }
              break;
            }

            case 'user_found': {
              setIsSearchingUser(false);
              setSearchUserError(null);
              const foundUser = data.user;

              const newOrUpdatedContact: Contact = {
                username: foundUser.username,
                nickname: foundUser.nickname,
                avatarUrl: foundUser.avatarUrl,
                isOnline: Boolean(foundUser.isOnline ?? true),
                lastMessage: '',
                lastMessageTimestamp: Date.now(),
              };

              setContacts((prev) => {
                const existingIndex = prev.findIndex((c) => c.username === foundUser.username);
                const updated = [...prev];
                if (existingIndex >= 0) {
                  updated[existingIndex] = {
                    ...updated[existingIndex],
                    nickname: foundUser.nickname,
                    avatarUrl: foundUser.avatarUrl,
                    isOnline: Boolean(foundUser.isOnline ?? true),
                  };
                } else {
                  updated.unshift(newOrUpdatedContact);
                }
                localStorage.setItem('wa_contacts', JSON.stringify(updated));
                return updated;
              });

              handleSelectContact(newOrUpdatedContact);
              break;
            }

            case 'user_not_found': {
              setIsSearchingUser(false);
              setSearchUserError(data.message || 'ইউজার পাওয়া যায়নি।');
              break;
            }

            case 'friend_added_you': {
              const friend = data.friend;
              soundManager.playCallConnected();

              setContacts((prev) => {
                const existingIndex = prev.findIndex((c) => c.username === friend.username);
                const updated = [...prev];
                if (existingIndex >= 0) {
                  updated[existingIndex] = {
                    ...updated[existingIndex],
                    nickname: friend.nickname,
                    avatarUrl: friend.avatarUrl,
                    isOnline: true,
                  };
                } else {
                  updated.unshift({
                    username: friend.username,
                    nickname: friend.nickname,
                    avatarUrl: friend.avatarUrl,
                    isOnline: true,
                    lastMessage: 'আপনাকে ফ্রেন্ড লিস্টে যুক্ত করেছেন',
                    lastMessageTimestamp: Date.now(),
                  });
                }
                localStorage.setItem('wa_contacts', JSON.stringify(updated));
                return updated;
              });
              break;
            }

            case 'chat_message': {
              const sender = data.senderUsername;
              const incomingMsg: ChatMessage = {
                ...data.message,
                isMe: false,
                senderUsername: sender,
              };

              soundManager.playMessageReceived();
              navigator.vibrate?.(40);

              const currentActive = activeContactRef.current;
              const isChatOpen = Boolean(currentActive && currentActive.username === sender);

              const preview =
                incomingMsg.type === 'image'
                  ? '📷 ফটো'
                  : incomingMsg.type === 'audio'
                  ? '🎤 ভয়েস মেসেজ'
                  : incomingMsg.type === 'file'
                  ? '📄 ফাইল'
                  : incomingMsg.content || '';

              if (isChatOpen && !document.hidden) {
                setMessages((prev) => [...prev, incomingMsg]);
              } else {
                if (isChatOpen) {
                  setMessages((prev) => [...prev, incomingMsg]);
                }
                setNotification({
                  type: 'message',
                  senderUsername: sender,
                  senderNickname: data.senderNickname || sender,
                  senderAvatar: data.senderAvatar,
                  content: preview || 'নতুন বার্তা',
                });

                if (document.hidden) {
                  showSystemNotification(
                    data.senderNickname || sender,
                    preview || 'নতুন মেসেজ এসেছে',
                    data.senderAvatar
                  );
                }
              }

              const prevChat = getSavedChat(sender);
              saveChat(sender, [...prevChat, incomingMsg]);

              setContacts((prev) => {
                const existingIndex = prev.findIndex((c) => c.username === sender);
                const updated = [...prev];

                if (existingIndex >= 0) {
                  const target = updated[existingIndex];
                  updated[existingIndex] = {
                    ...target,
                    lastMessage: preview,
                    lastMessageTimestamp: incomingMsg.timestamp,
                    avatarUrl: data.senderAvatar || target.avatarUrl,
                    nickname: data.senderNickname || target.nickname,
                    isOnline: true,
                    unreadCount: isChatOpen ? 0 : (target.unreadCount || 0) + 1,
                  };
                } else {
                  updated.unshift({
                    username: sender,
                    nickname: data.senderNickname || sender,
                    avatarUrl: data.senderAvatar,
                    lastMessage: preview,
                    lastMessageTimestamp: incomingMsg.timestamp,
                    isOnline: true,
                    unreadCount: isChatOpen ? 0 : 1,
                  });
                }
                localStorage.setItem('wa_contacts', JSON.stringify(updated));
                return updated;
              });
              break;
            }

            case 'peer_typing': {
              if (activeContactRef.current && activeContactRef.current.username === data.senderUsername) {
                setIsPeerTyping(Boolean(data.isTyping));
              }
              break;
            }

            case 'signal': {
              if (data.payload?.type === 'call_request') {
                callTargetRef.current = data.senderUsername;
                navigator.vibrate?.([400, 200, 400, 200, 400]);
                setCallState((prev) => ({
                  ...prev,
                  status: 'incoming',
                  type: data.payload.callType,
                  isCaller: false,
                  targetUsername: data.senderUsername,
                  targetNickname: data.senderNickname || data.senderUsername,
                  targetAvatar: data.senderAvatar,
                }));
                if (data.payload.offer) {
                  setIncomingCallOffer(data.payload.offer);
                }

                setNotification({
                  type: 'call',
                  senderUsername: data.senderUsername,
                  senderNickname: data.senderNickname || data.senderUsername,
                  senderAvatar: data.senderAvatar,
                  callType: data.payload.callType,
                });

                if (document.hidden) {
                  showSystemNotification(
                    data.senderNickname || data.senderUsername,
                    data.payload.callType === 'video' ? 'ইনকামিং ভিডিও কল আসছে...' : 'ইনকামিং ভয়েস কল আসছে...',
                    data.senderAvatar
                  );
                }
              } else {
                webrtcRef.current?.handleSignal(data.payload);
              }
              break;
            }

            default:
              break;
          }
        } catch (err) {
          console.error('WS Error:', err);
        }
      };

      ws.onclose = () => {
        if (heartbeatId) clearInterval(heartbeatId);
        if (!isMounted) return;
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connectWebSocket();
        }, 1800);
      };
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      if (heartbeatId) clearInterval(heartbeatId);
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      wsRef.current?.close();
    };
  }, [handleAddContact, handleSelectContact]);

  // Save profile & update username/nickname on server and Firestore
  const handleSaveProfile = async (nickname: string, username: string, avatarUrl?: string) => {
    requestNotificationPermission();
    const oldProfile = getSavedProfile();
    const profile: UserProfile = { username, nickname, avatarUrl };
    setMyProfile(profile);
    localStorage.setItem('wa_user_profile', JSON.stringify(profile));
    setShowProfileSetup(false);

    // Save/sync to Firestore users collection
    try {
      await setDoc(doc(db, 'users', username), {
        username,
        nickname,
        avatarUrl: avatarUrl || '',
        isOnline: true,
        lastSeen: Date.now(),
        role: username.toLowerCase() === 'admin' ? 'admin' : 'user',
        createdAt: Date.now(),
      }, { merge: true });
    } catch (err) {
      console.warn('Failed to sync profile to Firestore:', err);
    }

    sendWs({
      type: 'register',
      peerId: localStorage.getItem('p2p_user_id') || 'peer_' + Date.now(),
      oldUsername: oldProfile?.username,
      username,
      nickname,
      avatarUrl,
    });
  };

  // Delete Contact
  const handleDeleteContact = (username: string) => {
    const updated = contacts.filter((c) => c.username !== username);
    persistContacts(updated);
    localStorage.removeItem(`wa_chat_${username}`);
    if (activeContact?.username === username) {
      setActiveContact(null);
    }
  };

  // Delete Single Message
  const handleDeleteMessage = (msgId: string) => {
    if (!activeContact) return;
    const updated = messages.filter((m) => m.id !== msgId);
    setMessages(updated);
    saveChat(activeContact.username, updated);
  };

  // Delete Multiple Messages (WhatsApp style selection delete)
  const handleDeleteMessages = (msgIds: string[]) => {
    if (!activeContact) return;
    const updated = messages.filter((m) => !msgIds.includes(m.id));
    setMessages(updated);
    saveChat(activeContact.username, updated);
  };

  // Send Message
  const handleSendMessage = (
    content: string,
    type: 'text' | 'image' | 'file' | 'audio' = 'text',
    fileMeta?: { fileName?: string; fileSize?: number; fileType?: string }
  ) => {
    if (!activeContact || !myProfile) return;
    requestNotificationPermission();

    const msgId = 'msg_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now();
    const newMsg: ChatMessage = {
      id: msgId,
      senderUsername: myProfile.username,
      targetUsername: activeContact.username,
      isMe: true,
      type,
      content,
      fileName: fileMeta?.fileName,
      fileSize: fileMeta?.fileSize,
      fileType: fileMeta?.fileType,
      timestamp: Date.now(),
      status: 'sent',
    };

    const updatedMessages = [...messages, newMsg];
    setMessages(updatedMessages);
    saveChat(activeContact.username, updatedMessages);
    soundManager.playMessageSent();

    sendWs({
      type: 'chat_message',
      targetUsername: activeContact.username,
      message: newMsg,
    });

    const preview =
      type === 'image'
        ? '📷 ফটো'
        : type === 'audio'
        ? '🎤 ভয়েস মেসেজ'
        : type === 'file'
        ? '📄 ফাইল'
        : content;

    setContacts((prev) => {
      const idx = prev.findIndex((c) => c.username === activeContact.username);
      if (idx < 0) return prev;
      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        lastMessage: preview,
        lastMessageTimestamp: Date.now(),
      };
      localStorage.setItem('wa_contacts', JSON.stringify(updated));
      return updated;
    });
  };

  const handleClearChat = () => {
    if (!activeContact) return;
    setMessages([]);
    localStorage.removeItem(`wa_chat_${activeContact.username}`);
    soundManager.playDestroySwoosh();

    setContacts((prev) => {
      const idx = prev.findIndex((c) => c.username === activeContact.username);
      if (idx < 0) return prev;
      const updated = [...prev];
      updated[idx] = { ...updated[idx], lastMessage: '' };
      localStorage.setItem('wa_contacts', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSendTyping = (isTyping: boolean) => {
    if (!activeContact) return;
    sendWs({
      type: 'typing',
      targetUsername: activeContact.username,
      isTyping,
    });
  };

  // Start Call
  const handleStartCall = async (type: CallType) => {
    if (!activeContact) return;
    requestNotificationPermission();

    const isFriendOnline =
      activeContact.isOnline ||
      activeOnlineUsers.some((u) => u.username === activeContact.username);

    if (!isFriendOnline) {
      alert(`"${activeContact.nickname}" বর্তমানে অফলাইনে আছেন। এই মুহূর্তে কল করা সম্ভব নয়।`);
      return;
    }

    // Set ref BEFORE starting WebRTC offer so signals have exact targetUsername
    callTargetRef.current = activeContact.username;

    try {
      const stream = await webrtcRef.current?.startCall(type);
      if (stream) setLocalStream(stream);

      setCallState({
        status: 'calling',
        type,
        isCaller: true,
        targetUsername: activeContact.username,
        targetNickname: activeContact.nickname,
        targetAvatar: activeContact.avatarUrl,
        startTime: null,
        isMuted: false,
        isVideoOff: false,
        isScreenSharing: false,
      });
    } catch {
      alert('মাইক্রোফোন বা ক্যামেরা পারমিশন পাওয়া যায়নি।');
    }
  };

  // Accept Incoming Call
  const handleAcceptCall = async () => {
    soundManager.stopRinging();
    navigator.vibrate?.(20);
    setNotification(null);
    callTargetRef.current = callState.targetUsername;

    try {
      const stream = await webrtcRef.current?.acceptIncomingCall(
        callState.type,
        incomingCallOffer || undefined
      );
      if (stream) setLocalStream(stream);

      setCallState((prev) => ({
        ...prev,
        status: 'connected',
        startTime: Date.now(),
      }));
      soundManager.playCallConnected();
    } catch {
      alert('কল গ্রহণ করতে সমস্যা হয়েছে।');
      handleRejectCall();
    }
  };

  const handleRejectCall = () => {
    soundManager.stopRinging();
    navigator.vibrate?.(15);
    setNotification(null);
    const target = callTargetRef.current || callState.targetUsername;
    if (target) {
      sendWs({
        type: 'signal',
        targetUsername: target,
        payload: {
          type: 'call_reject',
          reason: 'declined',
        },
      });
    }
    setCallState((prev) => ({ ...prev, status: 'idle' }));
    setIncomingCallOffer(null);
    callTargetRef.current = '';
  };

  const handleEndCall = () => {
    webrtcRef.current?.stopLocalMedia();
    navigator.vibrate?.(15);
    const target = callTargetRef.current || callState.targetUsername || activeContact?.username;
    if (target) {
      sendWs({
        type: 'signal',
        targetUsername: target,
        payload: {
          type: 'call_ended',
        },
      });
    }
    soundManager.playCallEnded();
    setCallState((prev) => ({
      ...prev,
      status: 'idle',
      startTime: null,
      isMuted: false,
      isVideoOff: false,
      isScreenSharing: false,
    }));
    setLocalStream(null);
    setRemoteStream(null);
    setIncomingCallOffer(null);
    callTargetRef.current = '';
  };

  const handleToggleMute = () => {
    const nextMuted = !callState.isMuted;
    webrtcRef.current?.toggleMute(nextMuted);
    setCallState((prev) => ({ ...prev, isMuted: nextMuted }));
  };

  const handleToggleVideo = () => {
    const nextVideoOff = !callState.isVideoOff;
    webrtcRef.current?.toggleVideo(nextVideoOff);
    setCallState((prev) => ({ ...prev, isVideoOff: nextVideoOff }));
  };

  const handleToggleCameraFacing = async () => {
    const newStream = await webrtcRef.current?.toggleCameraFacing();
    if (newStream) setLocalStream(newStream);
  };

  const handleToggleScreenShare = async () => {
    if (callState.isScreenSharing) {
      await webrtcRef.current?.startCall('video');
      setCallState((prev) => ({ ...prev, isScreenSharing: false }));
    } else {
      const screenStream = await webrtcRef.current?.startScreenShare();
      if (screenStream) {
        setLocalStream(screenStream);
        setCallState((prev) => ({ ...prev, isScreenSharing: true }));
      }
    }
  };

  return (
    <div className="fixed inset-0 w-full h-full flex flex-col bg-[#111b21] text-[#e9edef] overflow-hidden select-none font-sans">
      {/* Floating Notification Banner */}
      <NotificationBanner
        notification={notification}
        onClose={() => setNotification(null)}
        onClick={() => {
          if (!notification) return;
          if (notification.type === 'call') {
            setNotification(null);
          } else {
            const contactToOpen = contacts.find((c) => c.username === notification.senderUsername);
            if (contactToOpen) {
              handleSelectContact(contactToOpen);
            } else {
              handleAddContact(notification.senderUsername);
            }
            setNotification(null);
          }
        }}
      />

      {/* Active View: Either Chat View or WhatsApp Home Feed */}
      {activeContact && myProfile ? (
        <WhatsAppChatView
          contact={activeContact}
          messages={messages}
          isTyping={isPeerTyping}
          onBack={() => setActiveContact(null)}
          onSendMessage={handleSendMessage}
          onSendTyping={handleSendTyping}
          onStartCall={handleStartCall}
          onClearChat={handleClearChat}
          onDeleteContact={() => handleDeleteContact(activeContact.username)}
          onDeleteMessage={handleDeleteMessage}
          onDeleteMessages={handleDeleteMessages}
        />
      ) : myProfile ? (
        <WhatsAppHome
          myProfile={myProfile}
          contacts={contacts}
          activeOnlineUsers={activeOnlineUsers}
          onSelectContact={handleSelectContact}
          onAddContact={handleAddContact}
          onDeleteContact={handleDeleteContact}
          onOpenMyQR={() => setShowMyQR(true)}
          onOpenScanQR={() => setShowScannerQR(true)}
          onEditProfile={() => setShowProfileSetup(true)}
          onOpenAdminPanel={() => setShowAdminPanel(true)}
          isSearchingUser={isSearchingUser}
          searchUserError={searchUserError}
        />
      ) : null}

      {/* Admin Panel Modal */}
      <AdminPanelModal
        isOpen={showAdminPanel}
        onClose={() => setShowAdminPanel(false)}
        myProfile={myProfile!}
      />

      {/* PWA Install Modal */}
      <PWAInstallModal
        isOpen={showPWAInstall}
        onClose={() => setShowPWAInstall(false)}
      />

      {/* Profile Setup / Edit Modal */}
      <ProfileSetupModal
        isOpen={showProfileSetup}
        initialNickname={myProfile?.nickname}
        initialUsername={myProfile?.username}
        initialAvatar={myProfile?.avatarUrl}
        onSave={handleSaveProfile}
        onClose={myProfile ? () => setShowProfileSetup(false) : undefined}
        onOpenInstall={() => {
          setShowProfileSetup(false);
          setShowPWAInstall(true);
        }}
      />

      {/* My QR Code Card */}
      {myProfile && (
        <MyQRCodeModal
          isOpen={showMyQR}
          username={myProfile.username}
          nickname={myProfile.nickname}
          avatarUrl={myProfile.avatarUrl}
          onClose={() => setShowMyQR(false)}
        />
      )}

      {/* Live Camera QR Scanner */}
      <QRScannerModal
        isOpen={showScannerQR}
        onClose={() => setShowScannerQR(false)}
        onScanSuccess={(detectedCode) => {
          handleAddContact(detectedCode);
        }}
      />

      {/* Incoming Call Ringing */}
      <IncomingCallDialog
        isOpen={callState.status === 'incoming'}
        callerName={callState.targetNickname || 'বন্ধু'}
        callerAvatar={callState.targetAvatar}
        callType={callState.type}
        onAccept={handleAcceptCall}
        onReject={handleRejectCall}
      />

      {/* Active Voice/Video Call Overlay */}
      <CallModal
        callState={callState}
        remoteNickname={callState.targetNickname || 'বন্ধু'}
        remoteAvatar={callState.targetAvatar}
        localStream={localStream}
        remoteStream={remoteStream}
        onEndCall={handleEndCall}
        onToggleMute={handleToggleMute}
        onToggleVideo={handleToggleVideo}
        onToggleCameraFacing={handleToggleCameraFacing}
        onToggleScreenShare={handleToggleScreenShare}
      />
    </div>
  );
}
