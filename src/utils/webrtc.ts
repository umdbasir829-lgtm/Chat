import { ChatMessage, CallType } from '../types';

export interface WebRTCCallbacks {
  onDataChannelOpen: () => void;
  onDataChannelClose: () => void;
  onMessageReceived: (message: ChatMessage) => void;
  onTypingStatus: (isTyping: boolean) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onIncomingCall: (callType: CallType, offer?: RTCSessionDescriptionInit) => void;
  onCallAccepted: (answer?: RTCSessionDescriptionInit) => void;
  onCallRejected: (reason?: string) => void;
  onCallEnded: () => void;
  onPeerMediaToggled: (mediaState: { isMuted?: boolean; isVideoOff?: boolean }) => void;
  onSendSignal: (payload: any) => void;
}

// Broad STUN servers pool for reliable cellular mobile NAT traversal
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.services.mozilla.com' },
    { urls: 'stun:stun.syncthing.net:3478' }
  ],
  iceCandidatePoolSize: 10
};

export class WebRTCManager {
  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteTracks: Map<string, MediaStreamTrack> = new Map();
  private callbacks: WebRTCCallbacks;
  private queuedCandidates: RTCIceCandidateInit[] = [];
  private currentFacingMode: 'user' | 'environment' = 'user';
  private pendingOffer: RTCSessionDescriptionInit | null = null;
  private isCaller = false;

  constructor(callbacks: WebRTCCallbacks) {
    this.callbacks = callbacks;
  }

  public initConnection(isInitiator: boolean) {
    this.cleanupPeerConnection();
    this.createPeerConnection();

    if (isInitiator) {
      try {
        this.dataChannel = this.pc!.createDataChannel('p2p_chat_channel', {
          ordered: true
        });
        this.setupDataChannel(this.dataChannel);
        this.createDataChannelOffer();
      } catch (err) {
        console.error('Failed to create data channel:', err);
      }
    } else {
      this.pc!.ondatachannel = (event) => {
        this.dataChannel = event.channel;
        this.setupDataChannel(this.dataChannel);
      };
    }
  }

  private createPeerConnection() {
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // Ignore
      }
    }

    this.pc = new RTCPeerConnection(ICE_SERVERS);
    this.remoteTracks.clear();

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.callbacks.onSendSignal({
          type: 'candidate',
          candidate: event.candidate.toJSON()
        });
      }
    };

    this.pc.ontrack = (event) => {
      console.log('Received remote media track:', event.track.kind, event.track.id);
      event.track.enabled = true;
      this.remoteTracks.set(event.track.id, event.track);

      // Create a FRESH MediaStream instance containing all active remote tracks so React triggers a re-render!
      const freshStream = new MediaStream(Array.from(this.remoteTracks.values()));
      this.callbacks.onRemoteStream(freshStream);
    };

    this.pc.onconnectionstatechange = () => {
      console.log('Peer Connection State:', this.pc?.connectionState);
    };

    this.pc.oniceconnectionstatechange = () => {
      console.log('ICE Connection State:', this.pc?.iceConnectionState);
    };
  }

  private setupDataChannel(channel: RTCDataChannel) {
    channel.onopen = () => {
      console.log('P2P DataChannel open');
      this.callbacks.onDataChannelOpen();
    };

    channel.onclose = () => {
      console.log('P2P DataChannel closed');
      this.callbacks.onDataChannelClose();
    };

    channel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'chat_message') {
          this.callbacks.onMessageReceived({
            ...data.message,
            isMe: false
          });
        } else if (data.type === 'typing') {
          this.callbacks.onTypingStatus(Boolean(data.isTyping));
        } else if (data.type === 'media_toggle') {
          this.callbacks.onPeerMediaToggled(data.mediaState);
        }
      } catch (err) {
        console.error('Error parsing data channel message', err);
      }
    };
  }

  private async createDataChannelOffer() {
    if (!this.pc) return;
    try {
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      this.callbacks.onSendSignal({
        type: 'offer',
        sdp: offer
      });
    } catch (err) {
      console.error('Failed to create data channel offer', err);
    }
  }

  public async startCall(callType: CallType): Promise<MediaStream> {
    this.isCaller = true;
    this.stopLocalMedia();
    const stream = await this.acquireMedia(callType);

    // Recreate fresh connection with media tracks
    this.createPeerConnection();

    stream.getTracks().forEach((track) => {
      this.pc?.addTrack(track, stream);
    });

    const offer = await this.pc!.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: callType === 'video'
    });
    await this.pc!.setLocalDescription(offer);

    this.callbacks.onSendSignal({
      type: 'call_request',
      callType,
      offer
    });

    return stream;
  }

  public async acceptIncomingCall(callType: CallType, offer?: RTCSessionDescriptionInit): Promise<MediaStream> {
    this.isCaller = false;
    const offerToUse = offer || this.pendingOffer;
    if (!offerToUse) {
      throw new Error('No offer found for incoming call');
    }

    this.stopLocalMedia();
    const stream = await this.acquireMedia(callType);

    this.createPeerConnection();

    stream.getTracks().forEach((track) => {
      this.pc?.addTrack(track, stream);
    });

    await this.pc!.setRemoteDescription(new RTCSessionDescription(offerToUse));

    // Flush any buffered ICE candidates
    while (this.queuedCandidates.length > 0) {
      const cand = this.queuedCandidates.shift();
      if (cand) {
        try {
          await this.pc!.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore stale candidate
        }
      }
    }

    const answer = await this.pc!.createAnswer();
    await this.pc!.setLocalDescription(answer);

    this.callbacks.onSendSignal({
      type: 'call_accept',
      answer
    });

    this.pendingOffer = null;
    return stream;
  }

  public async handleCallAcceptedByCaller(answer: RTCSessionDescriptionInit) {
    if (!this.pc) return;
    try {
      await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
      while (this.queuedCandidates.length > 0) {
        const cand = this.queuedCandidates.shift();
        if (cand) {
          try {
            await this.pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // Ignore stale candidate
          }
        }
      }
    } catch (err) {
      console.error('Failed to set remote answer on caller:', err);
    }
  }

  private async acquireMedia(callType: CallType): Promise<MediaStream> {
    const audioConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    };

    if (callType === 'video') {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: {
            facingMode: this.currentFacingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }
        });
        return this.localStream;
      } catch (videoErr) {
        console.warn('Video acquisition failed, falling back to audio-only', videoErr);
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: false
        });
        return this.localStream;
      }
    } else {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false
      });
      return this.localStream;
    }
  }

  public async handleSignal(payload: any) {
    try {
      switch (payload.type) {
        case 'chat_relay': {
          if (payload.message) {
            this.callbacks.onMessageReceived({
              ...payload.message,
              isMe: false
            });
          }
          break;
        }

        case 'offer': {
          if (!this.pc) this.createPeerConnection();
          await this.pc!.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          while (this.queuedCandidates.length > 0) {
            const cand = this.queuedCandidates.shift();
            if (cand) await this.pc!.addIceCandidate(new RTCIceCandidate(cand));
          }
          const answer = await this.pc!.createAnswer();
          await this.pc!.setLocalDescription(answer);
          this.callbacks.onSendSignal({
            type: 'answer',
            sdp: answer
          });
          break;
        }

        case 'answer': {
          if (this.pc && payload.sdp) {
            await this.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            while (this.queuedCandidates.length > 0) {
              const cand = this.queuedCandidates.shift();
              if (cand) await this.pc.addIceCandidate(new RTCIceCandidate(cand));
            }
          }
          break;
        }

        case 'candidate': {
          if (payload.candidate) {
            if (this.pc && this.pc.remoteDescription && this.pc.remoteDescription.type) {
              try {
                await this.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
              } catch {
                // Ignore candidate race
              }
            } else {
              this.queuedCandidates.push(payload.candidate);
            }
          }
          break;
        }

        case 'call_request': {
          this.pendingOffer = payload.offer || null;
          this.callbacks.onIncomingCall(payload.callType, payload.offer);
          break;
        }

        case 'call_accept': {
          if (payload.answer) {
            await this.handleCallAcceptedByCaller(payload.answer);
          }
          this.callbacks.onCallAccepted(payload.answer);
          break;
        }

        case 'call_reject': {
          this.stopLocalMedia();
          this.callbacks.onCallRejected(payload.reason);
          break;
        }

        case 'call_ended': {
          this.stopLocalMedia();
          this.callbacks.onCallEnded();
          break;
        }

        case 'peer_media_toggle': {
          this.callbacks.onPeerMediaToggled(payload.mediaState);
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('Error handling WebRTC signal:', err);
    }
  }

  public sendMessage(message: ChatMessage): boolean {
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        const payload = JSON.stringify({
          type: 'chat_message',
          message
        });
        // RTCDataChannel limit safeguard (keep under 64KB for direct channel)
        if (payload.length < 60000) {
          this.dataChannel.send(payload);
          return true;
        }
      } catch {
        return false;
      }
    }
    return false;
  }

  public sendTypingStatus(isTyping: boolean) {
    if (this.dataChannel && this.dataChannel.readyState === 'open') {
      try {
        this.dataChannel.send(
          JSON.stringify({
            type: 'typing',
            isTyping
          })
        );
      } catch {
        // Fallback
      }
    }
  }

  public async toggleCameraFacing(): Promise<MediaStream | null> {
    if (!this.localStream) return null;
    this.currentFacingMode = this.currentFacingMode === 'user' ? 'environment' : 'user';
    const oldTrack = this.localStream.getVideoTracks()[0];
    if (oldTrack) {
      oldTrack.stop();
      this.localStream.removeTrack(oldTrack);
    }

    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.currentFacingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (newTrack) {
        this.localStream.addTrack(newTrack);
        const senders = this.pc?.getSenders() || [];
        const videoSender = senders.find((s) => s.track?.kind === 'video');
        if (videoSender) {
          videoSender.replaceTrack(newTrack);
        }
      }
      return this.localStream;
    } catch (err) {
      console.error('Failed to flip camera:', err);
      return this.localStream;
    }
  }

  public async startScreenShare(): Promise<MediaStream | null> {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });
      const screenTrack = screenStream.getVideoTracks()[0];

      if (screenTrack && this.localStream) {
        const oldTrack = this.localStream.getVideoTracks()[0];
        if (oldTrack) {
          this.localStream.removeTrack(oldTrack);
          oldTrack.stop();
        }
        this.localStream.addTrack(screenTrack);
        const senders = this.pc?.getSenders() || [];
        const videoSender = senders.find((s) => s.track?.kind === 'video');
        if (videoSender) {
          videoSender.replaceTrack(screenTrack);
        }

        screenTrack.onended = () => {
          this.acquireMedia('video').then((stream) => {
            const camTrack = stream.getVideoTracks()[0];
            if (camTrack && this.localStream) {
              this.localStream.addTrack(camTrack);
              const sender = this.pc?.getSenders().find((s) => s.track?.kind === 'video');
              sender?.replaceTrack(camTrack);
            }
          });
        };
      }
      return this.localStream;
    } catch (err) {
      console.error('Screen sharing canceled or failed', err);
      return null;
    }
  }

  public toggleMute(muted: boolean) {
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
      this.callbacks.onSendSignal({
        type: 'peer_media_toggle',
        mediaState: { isMuted: muted }
      });
    }
  }

  public toggleVideo(videoOff: boolean) {
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach((track) => {
        track.enabled = !videoOff;
      });
      this.callbacks.onSendSignal({
        type: 'peer_media_toggle',
        mediaState: { isVideoOff: videoOff }
      });
    }
  }

  public stopLocalMedia() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        track.stop();
      });
      this.localStream = null;
    }
  }

  public cleanupPeerConnection() {
    this.stopLocalMedia();
    if (this.dataChannel) {
      try {
        this.dataChannel.close();
      } catch {
        // Ignore
      }
      this.dataChannel = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }
    this.remoteTracks.clear();
    this.queuedCandidates = [];
    this.pendingOffer = null;
  }

  public getLocalStream(): MediaStream | null {
    return this.localStream;
  }
}
