export type AssistantMode = 'general' | 'homework' | 'math' | 'coding' | 'writing';

export type ResponseDepth = 'fast' | 'balanced' | 'deep' | 'bilingual';

export type TransformAction = 'hindi' | 'english' | 'hinglish' | 'simplify' | 'deep';

export type LanguageOption =
  | 'auto'
  | 'hi'
  | 'en'
  | 'hinglish'
  | 'bn'
  | 'ta'
  | 'te'
  | 'mr'
  | 'gu'
  | 'es'
  | 'fr';

export interface WebSource {
  title: string;
  uri: string;
}

export interface ImageAttachment {
  mimeType: string;
  data: string;
  name?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  attachment?: ImageAttachment;
  attachments?: ImageAttachment[];
  sources?: WebSource[];
  queries?: string[];
  mode?: AssistantMode;
  isError?: boolean;
  instantLabel?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  mode: AssistantMode;
  messages: ChatMessage[];
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface FlashcardItem {
  front: string;
  back: string;
}

export interface StudyDeck {
  title: string;
  flashcards: FlashcardItem[];
  questions: QuizQuestion[];
}

export const WELCOME_MESSAGE =
  'नमस्ते! मैं Gyan X AI हूँ। आज मैं आपकी क्या मदद कर सकता हूँ?';

export const RESPONSE_DEPTH_OPTIONS: Array<{
  id: ResponseDepth;
  label: string;
}> = [
  { id: 'balanced', label: 'Balanced' },
  { id: 'fast', label: 'Ultra Fast' },
  { id: 'deep', label: 'Deep Expert' },
  { id: 'bilingual', label: 'HI + EN Dual' },
];

export const MODE_OPTIONS: Array<{
  id: AssistantMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'general',
    label: 'All-in-One',
    shortLabel: 'General',
    description: 'General knowledge, live web search, and everyday questions',
  },
  {
    id: 'homework',
    label: 'Homework Helper',
    shortLabel: 'Homework',
    description: 'Step-by-step guidance for Science, English, History & Maths',
  },
  {
    id: 'math',
    label: 'Math Solver',
    shortLabel: 'Math',
    description: 'Detailed equations, proofs, and step-by-step calculations',
  },
  {
    id: 'coding',
    label: 'Coding Assistant',
    shortLabel: 'Coding',
    description: 'Write, explain, and debug code across languages',
  },
  {
    id: 'writing',
    label: 'AI Writing',
    shortLabel: 'Writing',
    description: 'Stories, essays, scripts, emails, and creative drafts',
  },
];

export const LANGUAGE_OPTIONS: Array<{
  id: LanguageOption;
  label: string;
  speechLang: string;
}> = [
  { id: 'auto', label: 'Auto (Hindi / English)', speechLang: 'hi-IN' },
  { id: 'hi', label: 'हिन्दी (Hindi)', speechLang: 'hi-IN' },
  { id: 'en', label: 'English', speechLang: 'en-IN' },
  { id: 'hinglish', label: 'Hinglish', speechLang: 'en-IN' },
  { id: 'bn', label: 'বাংলা (Bengali)', speechLang: 'bn-IN' },
  { id: 'ta', label: 'தமிழ் (Tamil)', speechLang: 'ta-IN' },
  { id: 'te', label: 'తెలుగు (Telugu)', speechLang: 'te-IN' },
  { id: 'mr', label: 'मराठी (Marathi)', speechLang: 'mr-IN' },
  { id: 'gu', label: 'ગુજરાતી (Gujarati)', speechLang: 'gu-IN' },
  { id: 'es', label: 'Español', speechLang: 'es-ES' },
  { id: 'fr', label: 'Français', speechLang: 'fr-FR' },
];
