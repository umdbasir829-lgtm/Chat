import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

app.use(express.json({ limit: '20mb' }));
app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  next();
});

interface PeerSession {
  peerId: string;
  username: string; // unique handle e.g. "basir99"
  nickname: string; // display name e.g. "Basir Ahmed"
  avatarUrl?: string;
  ws: WebSocket | null;
  isAlive: boolean;
  isOnline: boolean;
  lastActive: number;
  pendingMessages: any[];
  pendingSignals: any[];
}

// In-memory persistent registry for the server process lifecycle
const usernameToSession = new Map<string, PeerSession>();
const peerIdToUsername = new Map<string, string>();

const wss = new WebSocketServer({ server, path: '/ws' });

function normalizeUsername(u: string): string {
  return String(u || '').trim().toLowerCase().replace(/[@\s]/g, '').replace(/[^a-z0-9_-]/g, '').slice(0, 20);
}

function sendToWs(ws: WebSocket | null, message: Record<string, unknown>): boolean {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
    return true;
  }
  return false;
}

function broadcastActiveUsers() {
  const activeList: Array<{ username: string; nickname: string; avatarUrl?: string; isOnline: boolean }> = [];
  for (const session of usernameToSession.values()) {
    if (session.isOnline) {
      activeList.push({
        username: session.username,
        nickname: session.nickname,
        avatarUrl: session.avatarUrl,
        isOnline: true
      });
    }
  }

  const payload = {
    type: 'active_users_list',
    users: activeList
  };

  for (const session of usernameToSession.values()) {
    if (session.ws && session.ws.readyState === WebSocket.OPEN) {
      sendToWs(session.ws, payload);
    }
  }
}

wss.on('connection', (ws: WebSocket) => {
  let boundUsername: string | null = null;

  ws.on('message', (rawData) => {
    try {
      const data = JSON.parse(rawData.toString());

      switch (data.type) {
        case 'register': {
          const peerId = String(data.peerId || 'peer_' + Date.now().toString(36));
          let username = normalizeUsername(String(data.username || ''));
          const nickname = String(data.nickname || 'User').trim().slice(0, 35);
          const avatarUrl = typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined;

          if (!username) {
            username = 'user_' + Math.random().toString(36).substring(2, 7);
          }

          let session = usernameToSession.get(username);

          if (session) {
            session.ws = ws;
            session.isOnline = true;
            session.isAlive = true;
            session.lastActive = Date.now();
            if (nickname) session.nickname = nickname;
            if (avatarUrl) session.avatarUrl = avatarUrl;
          } else {
            session = {
              peerId,
              username,
              nickname,
              avatarUrl,
              ws,
              isAlive: true,
              isOnline: true,
              lastActive: Date.now(),
              pendingMessages: [],
              pendingSignals: []
            };
            usernameToSession.set(username, session);
          }

          peerIdToUsername.set(peerId, username);
          boundUsername = username;

          console.log(`Registered user: @${session.username} (${session.nickname})`);

          // Confirm registration with actual stored values
          sendToWs(ws, {
            type: 'registered',
            username: session.username,
            nickname: session.nickname,
            avatarUrl: session.avatarUrl,
          });

          // Deliver pending messages if any
          if (session.pendingMessages.length > 0) {
            const msgs = [...session.pendingMessages];
            session.pendingMessages = [];
            for (const m of msgs) {
              sendToWs(ws, m);
            }
          }

          // Broadcast presence update
          broadcastActiveUsers();
          break;
        }

        case 'update_profile': {
          if (!boundUsername) return;
          const session = usernameToSession.get(boundUsername);
          if (!session) return;

          if (typeof data.nickname === 'string' && data.nickname.trim()) {
            session.nickname = data.nickname.trim().slice(0, 35);
          }
          if (typeof data.avatarUrl === 'string') {
            session.avatarUrl = data.avatarUrl;
          }

          sendToWs(ws, {
            type: 'profile_updated',
            username: session.username,
            nickname: session.nickname,
            avatarUrl: session.avatarUrl,
          });

          broadcastActiveUsers();
          break;
        }

        case 'find_and_add_user': {
          const target = normalizeUsername(String(data.targetUsername || ''));
          const targetSession = usernameToSession.get(target);

          if (targetSession) {
            // Send full profile back to requester (User A)
            sendToWs(ws, {
              type: 'user_found',
              user: {
                username: targetSession.username,
                nickname: targetSession.nickname,
                avatarUrl: targetSession.avatarUrl,
                isOnline: targetSession.isOnline
              }
            });

            // Also notify the target (User B) so User A immediately appears on User B's screen too!
            if (boundUsername) {
              const mySession = usernameToSession.get(boundUsername);
              if (mySession && targetSession.ws && targetSession.ws.readyState === WebSocket.OPEN) {
                sendToWs(targetSession.ws, {
                  type: 'friend_added_you',
                  friend: {
                    username: mySession.username,
                    nickname: mySession.nickname,
                    avatarUrl: mySession.avatarUrl,
                    isOnline: mySession.isOnline
                  }
                });
              }
            }
          } else {
            sendToWs(ws, {
              type: 'user_not_found',
              targetUsername: target,
              message: `ইউজারনেম "@${target}" খুঁজে পাওয়া যায়নি। অনুগ্রহ করে বানান চেক করুন বা কিউআর কোড স্ক্যান করুন।`
            });
          }
          break;
        }

        case 'get_active_users': {
          const activeList: Array<{ username: string; nickname: string; avatarUrl?: string; isOnline: boolean }> = [];
          for (const session of usernameToSession.values()) {
            if (session.username !== boundUsername && session.isOnline) {
              activeList.push({
                username: session.username,
                nickname: session.nickname,
                avatarUrl: session.avatarUrl,
                isOnline: true
              });
            }
          }
          sendToWs(ws, {
            type: 'active_users_list',
            users: activeList
          });
          break;
        }

        case 'chat_message': {
          if (!boundUsername) return;
          const senderSession = usernameToSession.get(boundUsername);
          const targetUsername = normalizeUsername(String(data.targetUsername || ''));

          if (!targetUsername) return;
          const targetSession = usernameToSession.get(targetUsername);

          const payload = {
            type: 'chat_message',
            senderUsername: boundUsername,
            senderNickname: senderSession?.nickname || boundUsername,
            senderAvatar: senderSession?.avatarUrl,
            targetUsername,
            message: data.message
          };

          if (targetSession && targetSession.ws && targetSession.ws.readyState === WebSocket.OPEN) {
            sendToWs(targetSession.ws, payload);
            sendToWs(ws, {
              type: 'message_delivered',
              messageId: data.message?.id,
              targetUsername
            });
          } else if (targetSession) {
            targetSession.pendingMessages.push(payload);
            if (targetSession.pendingMessages.length > 100) {
              targetSession.pendingMessages.shift();
            }
          }
          break;
        }

        case 'typing': {
          if (!boundUsername) return;
          const targetUsername = normalizeUsername(String(data.targetUsername || ''));
          const targetSession = usernameToSession.get(targetUsername);

          if (targetSession && targetSession.ws) {
            sendToWs(targetSession.ws, {
              type: 'peer_typing',
              senderUsername: boundUsername,
              isTyping: Boolean(data.isTyping)
            });
          }
          break;
        }

        case 'signal': {
          if (!boundUsername) return;
          const targetUsername = normalizeUsername(String(data.targetUsername || ''));
          const targetSession = usernameToSession.get(targetUsername);

          if (targetSession && targetSession.ws && targetSession.ws.readyState === WebSocket.OPEN) {
            sendToWs(targetSession.ws, {
              type: 'signal',
              senderUsername: boundUsername,
              senderNickname: usernameToSession.get(boundUsername)?.nickname || boundUsername,
              senderAvatar: usernameToSession.get(boundUsername)?.avatarUrl,
              payload: data.payload
            });
          }
          break;
        }

        case 'ping': {
          if (boundUsername) {
            const session = usernameToSession.get(boundUsername);
            if (session) {
              session.isAlive = true;
              session.isOnline = true;
            }
          }
          sendToWs(ws, { type: 'pong' });
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('WS Error:', err);
    }
  });

  ws.on('close', () => {
    if (!boundUsername) return;
    const session = usernameToSession.get(boundUsername);
    if (!session) return;

    session.isOnline = false;
    session.ws = null;
    broadcastActiveUsers();
  });

  ws.on('error', () => {
    ws.close();
  });
});

// Periodic heartbeat
const interval = setInterval(() => {
  for (const session of usernameToSession.values()) {
    if (session.ws && session.ws.readyState === WebSocket.OPEN) {
      if (!session.isAlive) {
        session.ws.terminate();
        session.isOnline = false;
      } else {
        session.isAlive = false;
        sendToWs(session.ws, { type: 'ping' });
      }
    }
  }
}, 25000);

wss.on('close', () => {
  clearInterval(interval);
});

// REST Health Check & active users list
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    totalUsers: usernameToSession.size,
    timestamp: Date.now()
  });
});

// Mount Vite or serve static dist
async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist/index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`WhatsApp P2P Server listening on port ${PORT}`);
  });
}

startServer();
