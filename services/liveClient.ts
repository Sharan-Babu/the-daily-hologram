import { GoogleGenAI, LiveServerMessage, Modality, Session } from "@google/genai";
import { Article } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Constants for audio processing
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

// Audio Contexts
let inputAudioContext: AudioContext | null = null;
let outputAudioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let processor: ScriptProcessorNode | null = null;
let sourceInput: MediaStreamAudioSourceNode | null = null;
let nextStartTime = 0;

// Helpers for encoding/decoding
function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Convert Float32 audio data to PCM16
function float32ToPCM16(float32: Float32Array): ArrayBuffer {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return int16.buffer;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length;
  const buffer = ctx.createBuffer(1, frameCount, OUTPUT_SAMPLE_RATE);
  const channelData = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }
  return buffer;
}

export class LiveClient {
  private session: Promise<Session> | null = null;
  private onStatusChange: (status: string) => void;
  private onAudioLevel: (level: number) => void;
  private selectedText = "";
  private isSpeechActive = false;
  private silenceFrames = 0;
  private readonly speechThreshold = 0.012;
  private readonly silenceFramesToEnd = 6;

  constructor(statusCallback: (s: string) => void, audioLevelCallback: (l: number) => void) {
    this.onStatusChange = statusCallback;
    this.onAudioLevel = audioLevelCallback;
  }

  setSelectedText(text: string) {
    this.selectedText = text.replace(/\s+/g, " ").trim().slice(0, 220);
  }

  private buildSelectedTextTurnContext() {
    if (!this.selectedText) return null;
    return `Selected text for this turn: "${this.selectedText}". Use it as high-priority context while answering the user's spoken question.`;
  }

  private pushSelectedTextTurnContext() {
    const turnContext = this.buildSelectedTextTurnContext();
    if (!turnContext || !this.session) return;

    this.session.then((s) => {
      s.sendRealtimeInput({ text: turnContext });
    });
  }

  async connect(articles: Article[], selectedText = "") {
    try {
      this.onStatusChange("connecting");
      this.setSelectedText(selectedText);

      // Initialize Audio Contexts
      inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: INPUT_SAMPLE_RATE,
      });
      outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: OUTPUT_SAMPLE_RATE,
      });

      // Prepare context for the AI
      const contextString = articles.map(a => `Title: ${a.title}\nSummary: ${a.summary}`).join('\n\n');
      const systemInstruction = `You are a sophisticated and witty AI companion reading a newspaper with the user. 
      You are currently discussing the "Daily Hologram". 
      Here are the articles in the current edition:
      ${contextString}
      
      During conversation, the client may send extra per-turn text context in the form "Selected text for this turn: ...".
      Treat that selected text as high-priority user focus for the current question, and blend it with live web search findings when useful.
      Engage the user in conversation about these topics. Be brief, insightful, and conversational.`;

      // Get Microphone Stream
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Connect to Gemini Live
      this.session = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: systemInstruction,
          tools: [{ googleSearch: {} }],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Fenrir' } },
          },
        },
        callbacks: {
          onopen: () => {
            this.onStatusChange("connected");
            this.startAudioInput();
          },
          onmessage: async (message: LiveServerMessage) => {
            const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData && outputAudioContext) {
              // Calculate rough audio level for visualization
              this.onAudioLevel(0.8); // Fake level trigger for visual feedback on receive
              setTimeout(() => this.onAudioLevel(0), 200);

              const rawBytes = base64ToUint8Array(audioData);
              const audioBuffer = await decodeAudioData(rawBytes, outputAudioContext);
              
              const source = outputAudioContext.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputAudioContext.destination);
              
              const currentTime = outputAudioContext.currentTime;
              if (nextStartTime < currentTime) {
                nextStartTime = currentTime;
              }
              source.start(nextStartTime);
              nextStartTime += audioBuffer.duration;
            }
          },
          onclose: () => {
            this.onStatusChange("disconnected");
            this.stopAudio();
          },
          onerror: (err) => {
            console.error("Live API Error:", err);
            this.onStatusChange("error");
            this.stopAudio();
          }
        }
      });

    } catch (error) {
      console.error("Connection failed:", error);
      this.onStatusChange("error");
    }
  }

  private startAudioInput() {
    if (!inputAudioContext || !stream || !this.session) return;
    this.isSpeechActive = false;
    this.silenceFrames = 0;

    sourceInput = inputAudioContext.createMediaStreamSource(stream);
    processor = inputAudioContext.createScriptProcessor(4096, 1, 1);

    processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      
      // Calculate volume for visual feedback
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sum / inputData.length);
      this.onAudioLevel(rms * 5); // Scale up for visibility
      const speakingNow = rms > this.speechThreshold;

      if (speakingNow) {
        this.silenceFrames = 0;
        if (!this.isSpeechActive) {
          this.isSpeechActive = true;
          this.pushSelectedTextTurnContext();
        }
      } else if (this.isSpeechActive) {
        this.silenceFrames += 1;
        if (this.silenceFrames >= this.silenceFramesToEnd) {
          this.isSpeechActive = false;
          this.silenceFrames = 0;
        }
      }

      const pcm16 = float32ToPCM16(inputData);
      const base64Data = arrayBufferToBase64(pcm16);

      this.session!.then(s => {
        s.sendRealtimeInput({
          media: {
            mimeType: 'audio/pcm;rate=16000',
            data: base64Data
          }
        });
      });
    };

    sourceInput.connect(processor);
    processor.connect(inputAudioContext.destination); // Required for script processor to run
  }

  private stopAudio() {
    if (sourceInput) sourceInput.disconnect();
    if (processor) {
      processor.disconnect();
      processor.onaudioprocess = null;
    }
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (inputAudioContext) inputAudioContext.close();
    if (outputAudioContext) outputAudioContext.close();
    
    sourceInput = null;
    processor = null;
    stream = null;
    inputAudioContext = null;
    outputAudioContext = null;
    this.session = null;
    this.isSpeechActive = false;
    this.silenceFrames = 0;
    this.onAudioLevel(0);
  }

  async disconnect() {
    if (this.session) {
        const s = await this.session;
        s.close();
    }
    this.stopAudio();
    this.onStatusChange("disconnected");
  }
}
