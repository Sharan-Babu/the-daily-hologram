import React, { useEffect, useRef, useState } from 'react';
import { LiveClient } from '../services/liveClient';
import { Article } from '../types';

interface LiveCompanionProps {
  articles: Article[];
  selectedText?: string;
}

export const LiveCompanion: React.FC<LiveCompanionProps> = ({ articles, selectedText = '' }) => {
  const FOCUS_PREVIEW_MAX_CHARS = 120;
  const [status, setStatus] = useState<string>('disconnected');
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const clientRef = useRef<LiveClient | null>(null);

  useEffect(() => {
    clientRef.current = new LiveClient(
      (s) => setStatus(s),
      (l) => setAudioLevel(l)
    );
    return () => {
      clientRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    clientRef.current?.setSelectedText(selectedText);
  }, [selectedText]);

  const toggleConnection = () => {
    if (status === 'connected' || status === 'connecting') {
      clientRef.current?.disconnect();
    } else {
      clientRef.current?.connect(articles, selectedText);
    }
  };

  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';
  const hasFocusText = selectedText.trim().length > 0;
  const focusPreview = hasFocusText && selectedText.length > FOCUS_PREVIEW_MAX_CHARS
    ? `${selectedText.slice(0, FOCUS_PREVIEW_MAX_CHARS).trimEnd()}...`
    : selectedText;

  return (
    <div className="absolute bottom-6 right-6 z-50 flex flex-col items-end gap-2">
      {isConnected && (
         <div className="bg-stone-900 text-white text-xs px-3 py-1 rounded-lg shadow-lg mb-2 max-w-[200px] animate-fade-in">
           Tap the mic to disconnect. I'm ready to chat about the news!
         </div>
      )}

      {hasFocusText && (
        <div className="bg-stone-700/90 text-stone-100 text-[10px] px-2.5 py-1.5 rounded max-w-[240px] leading-snug shadow">
          <div className="uppercase tracking-wide text-stone-300 mb-0.5">Focus</div>
          <div className="break-words">{focusPreview}</div>
        </div>
      )}
      
      <button
        onClick={toggleConnection}
        className={`
          relative flex items-center justify-center w-16 h-16 rounded-full shadow-2xl transition-all duration-300
          ${isConnected ? 'bg-red-500 hover:bg-red-600' : 'bg-stone-800 hover:bg-stone-700'}
          ${isConnecting ? 'animate-pulse' : ''}
        `}
      >
        {/* Audio Visualizer Ring */}
        {isConnected && (
          <span 
            className="absolute inset-0 rounded-full border-2 border-white opacity-50 transition-all duration-75"
            style={{ 
              transform: `scale(${1 + Math.min(audioLevel, 1) * 0.5})` 
            }}
          />
        )}
        
        {/* Icon */}
        <div className="text-white">
          {isConnected ? (
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
               <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
             </svg>
          ) : isConnecting ? (
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 animate-spin">
               <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
             </svg>
          ) : (
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
             </svg>
          )}
        </div>
      </button>
      
      <div className={`text-xs font-bold uppercase tracking-wider ${isConnected ? 'text-green-500' : 'text-stone-500'}`}>
        {status === 'connected' ? 'Live' : status === 'disconnected' ? 'AI Companion' : status}
      </div>
    </div>
  );
};
