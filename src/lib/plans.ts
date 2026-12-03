import type { IntroDuration, PlanId, QuizMode } from "@/types/quiz";

export interface PlanConfig {
  id: PlanId;
  name: string;
  priceLabel: string;
  dailyLimit: number | null;
  allowedModes: QuizMode[];
  allowedDurations: IntroDuration[];
  features: string[];
}

export const PLANS: Record<PlanId, PlanConfig> = {
  free: {
    id: "free",
    name: "Free プラン",
    priceLabel: "¥0",
    dailyLimit: 3,
    allowedModes: ["standard"],
    allowedDurations: [5, 10],
    features: [
      "1日 3回までプレイ可能",
      "スタンダードモード（5問）",
      "イントロ再生 5秒 / 10秒",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro プラン（推しまくり）",
    priceLabel: "¥500 / 月",
    dailyLimit: null,
    allowedModes: ["standard", "challenge", "timeattack"],
    allowedDurations: [1, 3, 5, 10],
    features: [
      "プレイ回数 無制限",
      "10問チャレンジ & 60秒タイムアタック解放",
      "超上級 1秒 / 上級 3秒 イントロ解放",
      "今後の新曲・ツアー別パック優先対応",
    ],
  },
};

export const MODE_INFO: Record<
  QuizMode,
  {
    title: string;
    subtitle: string;
    questionCount: number | null;
    proOnly: boolean;
  }
> = {
  standard: {
    title: "スタンダード",
    subtitle: "まずは定番の5問に挑戦！",
    questionCount: 5,
    proOnly: false,
  },
  challenge: {
    title: "10問チャレンジ",
    subtitle: "幅広い楽曲から10問出題",
    questionCount: 10,
    proOnly: true,
  },
  timeattack: {
    title: "タイムアタック",
    subtitle: "60秒間で何問正解できるか勝負！",
    questionCount: null,
    proOnly: true,
  },
};

export const DURATION_OPTIONS: Array<{
  seconds: IntroDuration;
  label: string;
  badge: string;
  proOnly: boolean;
  multiplier: number;
}> = [
  { seconds: 10, label: "10秒", badge: "やさしめ", proOnly: false, multiplier: 1.0 },
  { seconds: 5, label: "5秒", badge: "標準", proOnly: false, multiplier: 1.5 },
  { seconds: 3, label: "3秒", badge: "上級", proOnly: true, multiplier: 2.0 },
  { seconds: 1, label: "1秒", badge: "超上級", proOnly: true, multiplier: 3.0 },
];
