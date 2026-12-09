import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  SwitchCamera,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  AlertCircle
} from 'lucide-react';
import { CallState } from '../types';

interface CallModalProps {
  callState: CallState;
  remoteNickname: string;
  remoteAvatar?: string;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onToggleCameraFacing: () => void;
  onToggleScreenShare: () => void;
}

export const CallModal: React.FC<CallModalProps> = ({
  callState,
  remoteNickname,
  remoteAvatar,
  localStream,
  remoteStream,
  onEndCall,
  onToggleMute,
  onToggleVideo,
  onToggleCameraFacing,
  onToggleScreenShare,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const [callDuration, setCallDuration] = useState('00:00');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [audioLevel, setAudioLevel] = useState<number[]>([15, 25, 45, 30, 60, 40, 20]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Bind local stream
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.play().catch(() => {});
    }
  }, [localStream]);

  // Bind remote stream with professional WhatsApp media autoplay handlers
  useEffect(() => {
    if (!remoteStream) return;

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play().catch((err) => {
        console.warn('Video play prevented:', err);
      });
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play().catch((err) => {
        console.warn('Audio play prevented by browser autoplay:', err);
        setAudioAutoplayBlocked(true);
      });
    }

    // Audio frequency meter
    let audioCtx: AudioContext | null = null;
    let animId: number | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx && remoteStream.getAudioTracks().length > 0) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(remoteStream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          analyser.getByteFrequencyData(dataArray);
          const levels = [
            Math.max(10, (dataArray[1] || 0) / 2.5),
            Math.max(18, (dataArray[2] || 0) / 2.5),
            Math.max(24, (dataArray[4] || 0) / 2.5),
            Math.max(30, (dataArray[6] || 0) / 2.5),
            Math.max(24, (dataArray[8] || 0) / 2.5),
            Math.max(18, (dataArray[10] || 0) / 2.5),
            Math.max(10, (dataArray[12] || 0) / 2.5),
          ];
          setAudioLevel(levels);
          animId = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }
    } catch {
      // Fallback
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
      audioCtx?.close().catch(() => {});
    };
  }, [remoteStream]);

  // Timer
  useEffect(() => {
    if (callState.status !== 'connected' || !callState.startTime) {
      setCallDuration('00:00');
      return;
    }

    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - (callState.startTime || Date.now())) / 1000);
      const minutes = Math.floor(elapsed / 60).toString().padStart(2, '0');
      const seconds = (elapsed % 60).toString().padStart(2, '0');
      setCallDuration(`${minutes}:${seconds}`);
    }, 1000);

    return () => clearInterval(interval);
  }, [callState.status, callState.startTime]);

  const handleUnblockAudio = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.play().then(() => {
        setAudioAutoplayBlocked(false);
      }).catch(console.error);
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const toggleSpeaker = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = !isSpeakerMuted;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = !isSpeakerMuted;
    }
    setIsSpeakerMuted(!isSpeakerMuted);
  };

  if (callState.status === 'idle' || callState.status === 'incoming') {
    return null;
  }

  const isVideo = callState.type === 'video';

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#0b141a] text-white select-none h-[100dvh] w-screen overflow-hidden font-sans"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {audioAutoplayBlocked && (
        <div className="absolute top-16 inset-x-4 z-40 bg-[#00a884] text-white p-3 rounded-2xl flex items-center justify-between shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>হোয়াটসঅ্যাপ অডিও শুনতে এখানে ট্যাপ করুন</span>
          </div>
          <button
            onClick={handleUnblockAudio}
            className="px-3 py-1 bg-white text-[#0b141a] font-bold text-xs rounded-xl"
          >
            অডিও চালু
          </button>
        </div>
      )}

      {/* WhatsApp Call Header */}
      <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <span>{remoteNickname || 'বন্ধু'}</span>
            <span className="text-xs font-normal text-[#8696a0]">
              ({isVideo ? 'হোয়াটসঅ্যাপ ভিডিও কল' : 'হোয়াটসঅ্যাপ ভয়েস কল'})
            </span>
          </h2>
          <div className="text-xs text-[#00a884] font-mono font-medium flex items-center gap-1.5 mt-0.5">
            {callState.status === 'calling' ? (
              <span className="animate-pulse text-amber-300">রিং হচ্ছে...</span>
            ) : (
              <span>{callDuration}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isVideo && (
            <button
              onClick={toggleFullscreen}
              className="p-2.5 rounded-full bg-[#202c33]/80 text-white backdrop-blur-md"
              title="ফুলস্ক্রিন"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Main View Area */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-[#0b141a]">
        {isVideo ? (
          <div className="relative w-full h-full flex items-center justify-center">
            {/* Remote Video */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover md:object-contain bg-black"
            />

            {callState.status === 'calling' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b141a]/90 backdrop-blur-sm z-10 p-4 text-center">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-[#202c33] border-3 border-[#00a884] flex items-center justify-center mb-4 shadow-xl">
                  {remoteAvatar ? (
                    <img src={remoteAvatar} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Video className="w-10 h-10 text-[#00a884]" />
                  )}
                </div>
                <div className="text-xl font-bold text-white mb-1">{remoteNickname}</div>
                <div className="text-xs text-[#00a884] animate-pulse">ভিডিও সংযোগ তৈরি হচ্ছে...</div>
              </div>
            )}

            {/* Local Video PiP */}
            <div className="absolute top-20 right-4 w-28 h-40 md:w-44 md:h-64 rounded-2xl overflow-hidden border-2 border-[#2a3942] shadow-2xl bg-black z-20">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${callState.isVideoOff ? 'hidden' : 'block'}`}
              />
              {callState.isVideoOff && (
                <div className="w-full h-full flex flex-col items-center justify-center bg-[#202c33] text-[#8696a0] p-2 text-center text-xs">
                  <VideoOff className="w-6 h-6 mb-1 text-[#8696a0]" />
                  <span>ক্যামেরা বন্ধ</span>
                </div>
              )}
              <div className="absolute bottom-1.5 left-2 text-[10px] bg-black/60 px-1.5 py-0.5 rounded text-white backdrop-blur-xs">
                আপনি
              </div>
            </div>
          </div>
        ) : (
          /* WhatsApp Voice Call UI */
          <div className="flex flex-col items-center justify-center text-center p-6 max-w-sm mx-auto">
            <div className="relative mb-6">
              {callState.status === 'connected' && (
                <>
                  <div className="absolute -inset-4 rounded-full bg-[#00a884]/15 animate-ping duration-1000 opacity-60" />
                  <div className="absolute -inset-8 rounded-full bg-[#00a884]/10 animate-pulse duration-1500" />
                </>
              )}
              <div className="relative w-32 h-32 rounded-full overflow-hidden bg-[#202c33] border-3 border-[#00a884] flex items-center justify-center shadow-2xl">
                {remoteAvatar ? (
                  <img src={remoteAvatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-4xl font-bold text-white">
                    {remoteNickname ? remoteNickname.charAt(0).toUpperCase() : 'U'}
                  </span>
                )}
              </div>
            </div>

            <h3 className="text-2xl font-bold text-white mb-1">{remoteNickname || 'বন্ধু'}</h3>
            <div className="text-sm text-[#00a884] mb-6 font-mono font-medium">
              {callState.status === 'calling' ? 'রিং হচ্ছে...' : `হোয়াটসঅ্যাপ কল · ${callDuration}`}
            </div>

            {/* Sound Wave Equalizer */}
            {callState.status === 'connected' && (
              <div className="flex items-center justify-center gap-2 h-14 mb-4">
                {audioLevel.map((height, idx) => (
                  <div
                    key={idx}
                    className="w-2 bg-gradient-to-t from-[#00a884] to-[#53bdeb] rounded-full transition-all duration-75"
                    style={{
                      height: `${Math.min(52, Math.max(8, height))}px`
                    }}
                  />
                ))}
              </div>
            )}

            <div className="text-xs text-[#8696a0] max-w-xs leading-relaxed">
              এনক্রিপ্টেড হোয়াটসঅ্যাপ ভয়েস কল সক্রিয়
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom WhatsApp Call Action Bar */}
      <div className="pb-safe p-4 z-30 flex items-center justify-center bg-gradient-to-t from-black/90 to-transparent">
        <div className="flex items-center gap-2 sm:gap-3 p-2.5 bg-[#202c33] border border-[#2a3942] rounded-2xl shadow-2xl">
          {/* Mute Mic */}
          <button
            type="button"
            onClick={onToggleMute}
            className={`wa-press min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl ${
              callState.isMuted
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                : 'bg-[#2a3942] hover:bg-[#32424c] text-white'
            }`}
            title="মাইক টগল"
            aria-label="মাইক"
          >
            {callState.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Video Toggle */}
          {isVideo && (
            <button
              type="button"
              onClick={onToggleVideo}
              className={`wa-press min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl ${
                callState.isVideoOff
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                  : 'bg-[#2a3942] hover:bg-[#32424c] text-white'
              }`}
              title="ক্যামেরা টগল"
              aria-label="ক্যামেরা"
            >
              {callState.isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
          )}

          {/* Switch Camera */}
          {isVideo && (
            <button
              type="button"
              onClick={onToggleCameraFacing}
              className="wa-press min-w-[48px] min-h-[48px] flex items-center justify-center bg-[#2a3942] hover:bg-[#32424c] text-white rounded-xl"
              title="ক্যামেরা পরিবর্তন"
              aria-label="ক্যামেরা পরিবর্তন"
            >
              <SwitchCamera className="w-5 h-5" />
            </button>
          )}

          {/* Screen Share */}
          {isVideo && (
            <button
              type="button"
              onClick={onToggleScreenShare}
              className="wa-press min-w-[48px] min-h-[48px] hidden sm:flex items-center justify-center bg-[#2a3942] hover:bg-[#32424c] text-white rounded-xl"
              title="স্ক্রিন শেয়ার"
              aria-label="স্ক্রিন শেয়ার"
            >
              <Maximize2 className="w-5 h-5" />
            </button>
          )}

          {/* Speaker Mute */}
          <button
            type="button"
            onClick={toggleSpeaker}
            className={`wa-press min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl ${
              isSpeakerMuted
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'bg-[#2a3942] hover:bg-[#32424c] text-white'
            }`}
            title="স্পিকার"
            aria-label="স্পিকার"
          >
            {isSpeakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          {/* Hang Up (Red WhatsApp Call End Button) */}
          <button
            type="button"
            onClick={onEndCall}
            className="wa-press min-w-[54px] min-h-[48px] px-3 flex items-center justify-center bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-lg ml-1"
            title="কল শেষ করুন"
            aria-label="কল শেষ"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
