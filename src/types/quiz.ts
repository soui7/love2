export type PlanId = "free" | "pro";

export type QuizMode = "standard" | "challenge" | "timeattack";

export type IntroDuration = 1 | 3 | 5 | 10;

export interface Song {
  id: number;
  title: string;
  album: string;
  previewUrl: string;
  artworkUrl: string;
  releaseDate?: string;
}

export interface EntitlementState {
  plan: PlanId;
  dailyPlaysUsed: number;
  dailyLimit: number | null; // null = unlimited
  remainingPlays: number | null;
  billingConfigured: boolean;
  isDemoMode: boolean;
}

export interface QuizQuestion {
  song: Song;
  choices: Song[];
}

export interface AnswerRecord {
  song: Song;
  selectedId: number | null;
  isCorrect: boolean;
  points: number;
  timeTakenMs: number;
}
