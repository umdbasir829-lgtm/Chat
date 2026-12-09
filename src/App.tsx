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
import { WebRTCManager } from './utils/webrtc';
import { soundManager } from './utils/sound';
import { UserProfile, Contact, ChatMessage, CallState, CallType } from './types';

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

  // Floating Notification Banner for background/foreground alerts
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

  // WebSocket & WebRTC Refs
  const wsRef = useRef<WebSocket | null>(null);
  const webrtcRef = useRef<WebRTCManager | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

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

  // WebRTC Signal handler to send to target friend
  const handleSendSignal = useCallback(
    (signalPayload: any) => {
      const targetUser = callState.targetUsername || activeContact?.username;
      if (!targetUser) return;

      sendWs({
        type: 'signal',
        targetUsername: targetUser,
        payload: signalPayload,
      });
    },
    [callState.targetUsername, activeContact, sendWs]
  );

  // WebRTC callbacks
  const handleDataChannelOpen = useCallback(() => {}, []);
  const handleDataChannelClose = useCallback(() => {}, []);
  const handleMessageReceived = useCallback((_msg: ChatMessage) => {}, []);

  const handleTypingStatus = useCallback((typing: boolean) => {
    setIsPeerTyping(typing);
  }, []);

  const handleRemoteStream = useCallback((stream: MediaStream) => {
    console.log('Received remote media stream in App:', stream.getTracks());
    setRemoteStream(stream);
  }, []);

  const handleIncomingCall = useCallback(
    (callType: CallType, offer?: RTCSessionDescriptionInit) => {
      if (offer) setIncomingCallOffer(offer);
      setCallState((prev) => ({
        ...prev,
        status: 'incoming',
        type: callType,
        isCaller: false,
      }));
    },
    []
  );

  const handleCallAccepted = useCallback((_answer?: RTCSessionDescriptionInit) => {
    soundManager.playCallConnected();
    setCallState((prev) => ({
      ...prev,
      status: 'connected',
      startTime: Date.now(),
    }));
  }, []);

  const handleCallRejected = useCallback((_reason?: string) => {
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
  }, []);

  const handleCallEnded = useCallback(() => {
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
  }, []);

  const handlePeerMediaToggled = useCallback((_mediaState: any) => {}, []);

  // Initialize WebRTC
  useEffect(() => {
    webrtcRef.current = new WebRTCManager({
      onDataChannelOpen: handleDataChannelOpen,
      onDataChannelClose: handleDataChannelClose,
      onMessageReceived: handleMessageReceived,
      onTypingStatus: handleTypingStatus,
      onRemoteStream: handleRemoteStream,
      onIncomingCall: handleIncomingCall,
      onCallAccepted: handleCallAccepted,
      onCallRejected: handleCallRejected,
      onCallEnded: handleCallEnded,
      onPeerMediaToggled: handlePeerMediaToggled,
      onSendSignal: handleSendSignal,
    });

    return () => {
      webrtcRef.current?.cleanupPeerConnection();
    };
  }, [
    handleDataChannelOpen,
    handleDataChannelClose,
    handleMessageReceived,
    handleTypingStatus,
    handleRemoteStream,
    handleIncomingCall,
    handleCallAccepted,
    handleCallRejected,
    handleCallEnded,
    handlePeerMediaToggled,
    handleSendSignal,
  ]);

  // Connect WebSocket
  useEffect(() => {
    let isMounted = true;

    const connectWebSocket = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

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
                }, 300);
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
              }
              break;
            }

            case 'user_found': {
              setIsSearchingUser(false);
              setSearchUserError(null);
              const foundUser = data.user;

              setContacts((prev) => {
                const existingIndex = prev.findIndex((c) => c.username === foundUser.username);
                let updated = [...prev];
                if (existingIndex >= 0) {
                  updated[existingIndex] = {
                    ...updated[existingIndex],
                    nickname: foundUser.nickname,
                    avatarUrl: foundUser.avatarUrl,
                    isOnline: true,
                  };
                  handleSelectContact(updated[existingIndex]);
                } else {
                  const newContact: Contact = {
                    username: foundUser.username,
                    nickname: foundUser.nickname,
                    avatarUrl: foundUser.avatarUrl,
                    isOnline: true,
                    lastMessage: '',
                    lastMessageTimestamp: Date.now(),
                  };
                  updated.unshift(newContact);
                  handleSelectContact(newContact);
                }
                localStorage.setItem('wa_contacts', JSON.stringify(updated));
                return updated;
              });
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
                let updated = [...prev];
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
              const incomingMsg = {
                ...data.message,
                isMe: false,
                senderUsername: sender,
              };

              soundManager.playMessageReceived();

              // Update messages if active chat is open with sender
              setActiveContact((currentActive) => {
                if (currentActive && currentActive.username === sender) {
                  setMessages((prev) => [...prev, incomingMsg]);
                } else {
                  // Show floating top notification banner if chat is not open!
                  setNotification({
                    type: 'message',
                    senderUsername: sender,
                    senderNickname: data.senderNickname || sender,
                    senderAvatar: data.senderAvatar,
                    content: incomingMsg.content || 'নতুন বার্তা',
                  });
                }
                return currentActive;
              });

              const prevChat = getSavedChat(sender);
              saveChat(sender, [...prevChat, incomingMsg]);

              setContacts((prev) => {
                const existingIndex = prev.findIndex((c) => c.username === sender);
                let updated = [...prev];
                const preview =
                  incomingMsg.type === 'image'
                    ? '📷 ফটো'
                    : incomingMsg.type === 'audio'
                    ? '🎤 ভয়েস মেসেজ'
                    : incomingMsg.type === 'file'
                    ? '📄 ফাইল'
                    : incomingMsg.content || '';

                if (existingIndex >= 0) {
                  const target = updated[existingIndex];
                  updated[existingIndex] = {
                    ...target,
                    lastMessage: preview,
                    lastMessageTimestamp: incomingMsg.timestamp,
                    avatarUrl: data.senderAvatar || target.avatarUrl,
                    nickname: data.senderNickname || target.nickname,
                    unreadCount: (activeContact?.username === sender ? 0 : (target.unreadCount || 0) + 1),
                  };
                } else {
                  updated.unshift({
                    username: sender,
                    nickname: data.senderNickname || sender,
                    avatarUrl: data.senderAvatar,
                    lastMessage: preview,
                    lastMessageTimestamp: incomingMsg.timestamp,
                    isOnline: true,
                    unreadCount: 1,
                  });
                }
                localStorage.setItem('wa_contacts', JSON.stringify(updated));
                return updated;
              });
              break;
            }

            case 'peer_typing': {
              setActiveContact((currentActive) => {
                if (currentActive && currentActive.username === data.senderUsername) {
                  setIsPeerTyping(Boolean(data.isTyping));
                }
                return currentActive;
              });
              break;
            }

            case 'signal': {
              if (data.payload?.type === 'call_request') {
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

                // Show top notification banner for call
                setNotification({
                  type: 'call',
                  senderUsername: data.senderUsername,
                  senderNickname: data.senderNickname || data.senderUsername,
                  senderAvatar: data.senderAvatar,
                  callType: data.payload.callType,
                });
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
        if (!isMounted) return;
        reconnectTimeoutRef.current = window.setTimeout(() => {
          connectWebSocket();
        }, 2000);
      };
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      wsRef.current?.close();
    };
  }, []);

  // Save profile & update username/nickname on server
  const handleSaveProfile = (nickname: string, username: string, avatarUrl?: string) => {
    const oldProfile = getSavedProfile();
    const profile: UserProfile = { username, nickname, avatarUrl };
    setMyProfile(profile);
    localStorage.setItem('wa_user_profile', JSON.stringify(profile));
    setShowProfileSetup(false);

    sendWs({
      type: 'register',
      peerId: localStorage.getItem('p2p_user_id') || 'peer_' + Date.now(),
      oldUsername: oldProfile?.username,
      username,
      nickname,
      avatarUrl,
    });
  };

  // Add Contact via server lookup
  const handleAddContact = (rawUsername: string) => {
    const clean = rawUsername.trim().toLowerCase().replace(/[@\s]/g, '');
    if (!clean) return;

    if (myProfile && clean === myProfile.username.toLowerCase()) {
      alert('আপনি নিজের ইউজারনেম ফ্রেন্ড হিসেবে যোগ করতে পারবেন না।');
      return;
    }

    setIsSearchingUser(true);
    setSearchUserError(null);

    sendWs({
      type: 'find_and_add_user',
      targetUsername: clean,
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

  // Select Contact & Load Chat History
  const handleSelectContact = (contact: Contact) => {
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
  };

  // Send Message
  const handleSendMessage = (
    content: string,
    type: 'text' | 'image' | 'file' | 'audio' = 'text',
    fileMeta?: { fileName?: string; fileSize?: number; fileType?: string }
  ) => {
    if (!activeContact || !myProfile) return;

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

    if (!activeContact.isOnline) {
      alert(`"${activeContact.nickname}" বর্তমানে অফলাইনে আছেন। এই মুহূর্তে কল করা সম্ভব নয়।`);
      return;
    }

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
    setNotification(null);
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
    setNotification(null);
    if (callState.targetUsername) {
      sendWs({
        type: 'signal',
        targetUsername: callState.targetUsername,
        payload: {
          type: 'call_reject',
          reason: 'declined',
        },
      });
    }
    setCallState((prev) => ({ ...prev, status: 'idle' }));
    setIncomingCallOffer(null);
  };

  const handleEndCall = () => {
    webrtcRef.current?.stopLocalMedia();
    const target = callState.targetUsername || activeContact?.username;
    if (target) {
      sendWs({
        type: 'signal',
        targetUsername: target,
        payload: {
          type: 'call_ended',
        },
      });
    }
    handleCallEnded();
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
    <div className="fixed inset-0 w-screen h-full flex flex-col bg-[#111b21] text-[#e9edef] overflow-hidden select-none font-sans">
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
          onOpenInstall={() => setShowPWAInstall(true)}
          isSearchingUser={isSearchingUser}
          searchUserError={searchUserError}
        />
      ) : null}

      {/* PWA Install Modal */}
      <PWAInstallModal
        isOpen={showPWAInstall}
        onClose={() => setShowPWAInstall(false)}
      />

      {/* Profile Setup / Edit Modal (Allows editing Username & Name) */}
      <ProfileSetupModal
        isOpen={showProfileSetup}
        initialNickname={myProfile?.nickname}
        initialUsername={myProfile?.username}
        initialAvatar={myProfile?.avatarUrl}
        onSave={handleSaveProfile}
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
        callType={callState.type}
        onAccept={handleAcceptCall}
        onReject={handleRejectCall}
      />

      {/* Active Voice/Video Call Overlay (WhatsApp Call UI) */}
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
