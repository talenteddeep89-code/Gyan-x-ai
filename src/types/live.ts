export type LiveVoiceGender = 'male' | 'female';

export interface LiveVoiceOption {
  id: string;
  name: string;
  gender: LiveVoiceGender;
  vibe: string;
  description: string;
}

export const LIVE_VOICE_OPTIONS: LiveVoiceOption[] = [
  {
    id: 'Puck',
    name: 'Aarav (Puck)',
    gender: 'male',
    vibe: 'Funny & Energetic',
    description: 'Witty, lively best friend who loves jokes & playful banter',
  },
  {
    id: 'Zephyr',
    name: 'Ananya (Zephyr)',
    gender: 'female',
    vibe: 'Warm & Expressive',
    description: 'Cheerful, natural & quick-witted everyday companion',
  },
  {
    id: 'Fenrir',
    name: 'Kabir (Fenrir)',
    gender: 'male',
    vibe: 'Bold & Dramatic',
    description: 'Punchy storytelling energy with epic one-liners',
  },
  {
    id: 'Kore',
    name: 'Diya (Kore)',
    gender: 'female',
    vibe: 'Clear & Friendly',
    description: 'Sweet, smart & expressive conversational tone',
  },
  {
    id: 'Charon',
    name: 'Rohan (Charon)',
    gender: 'male',
    vibe: 'Calm & Deep',
    description: 'Laid-back, dry humor & soothing for late-night talks',
  },
  {
    id: 'Aoede',
    name: 'Meera (Aoede)',
    gender: 'female',
    vibe: 'Lively & Playful',
    description: 'Breezy, laughing warmth & bright Indian flow',
  },
];

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export type LiveEngineMode = 'realtime-ws' | 'turn-stream';

export interface LiveCaptionItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  isPartial?: boolean;
}
