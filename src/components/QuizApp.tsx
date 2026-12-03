"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Disc3,
  Flame,
  Lock,
  Music,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import { DURATION_OPTIONS, MODE_INFO } from "@/lib/plans";
import { UpgradeModal } from "@/components/UpgradeModal";
import type {
  AnswerRecord,
  EntitlementState,
  IntroDuration,
  QuizMode,
  QuizQuestion,
  Song,
} from "@/types/quiz";

type Screen = "home" | "playing" | "result";

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuestion(songs: Song[], usedIds: Set<number>): QuizQuestion | null {
  const candidates = songs.filter((s) => !usedIds.has(s.id));
  const pool = candidates.length > 0 ? candidates : songs;
  if (pool.length < 4) return null;

  const correct = pool[Math.floor(Math.random() * pool.length)];
  const distractors = shuffle(songs.filter((s) => s.id !== correct.id)).slice(
    0,
    3
  );
  const choices = shuffle([correct, ...distractors]);
  return { song: correct, choices };
}

export function QuizApp() {
  const [screen, setScreen] = useState<Screen>("home");
  const [songs, setSongs] = useState<Song[]>([]);
  const [songsLoading, setSongsLoading] = useState(true);
  const [songsError, setSongsError] = useState<string | null>(null);

  const [entitlement, setEntitlement] = useState<EntitlementState>({
    plan: "free",
    dailyPlaysUsed: 0,
    dailyLimit: 3,
    remainingPlays: 3,
    billingConfigured: false,
    isDemoMode: true,
  });

  const [mode, setMode] = useState<QuizMode>("standard");
  const [duration, setDuration] = useState<IntroDuration>(5);

  // Modal state
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | undefined>();

  // Playing state
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState<number | null>(5);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [timeLeftSec, setTimeLeftSec] = useState(60);

  // Audio playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const snippetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressRafRef = useRef<number | null>(null);
  const questionStartRef = useRef<number>(0);
  const usedIdsRef = useRef<Set<number>>(new Set());

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackElapsed, setPlaybackElapsed] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [playingPreviewId, setPlayingPreviewId] = useState<number | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  // 初期データ読み込み
  useEffect(() => {
    async function loadInitial() {
      try {
        const [songsRes, entRes] = await Promise.all([
          fetch("/api/songs"),
          fetch("/api/entitlement"),
        ]);

        if (songsRes.ok) {
          const data = (await songsRes.json()) as { songs: Song[] };
          setSongs(data.songs ?? []);
          if (!data.songs || data.songs.length < 4) {
            setSongsError("クイズに必要な楽曲数が取得できませんでした。");
          }
        } else {
          setSongsError("楽曲データの取得に失敗しました。");
        }

        if (entRes.ok) {
          const entData = (await entRes.json()) as EntitlementState;
          setEntitlement(entData);
        }
      } catch {
        setSongsError("ネットワークエラーが発生しました。");
      } finally {
        setSongsLoading(false);
      }
    }

    loadInitial();
  }, []);

  const stopAudio = useCallback(() => {
    if (snippetTimerRef.current) {
      clearTimeout(snippetTimerRef.current);
      snippetTimerRef.current = null;
    }
    if (progressRafRef.current) {
      cancelAnimationFrame(progressRafRef.current);
      progressRafRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setPlayingPreviewId(null);
  }, []);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  const playIntroSnippet = useCallback(
    (previewUrl: string, limitSeconds: number | null) => {
      stopAudio();
      const audio = new Audio(previewUrl);
      audioRef.current = audio;
      setAutoplayBlocked(false);
      setPlaybackElapsed(0);

      const startAt = performance.now();
      const updateProgress = () => {
        if (!audioRef.current || audioRef.current.paused) return;
        const elapsed = (performance.now() - startAt) / 1000;
        setPlaybackElapsed(elapsed);
        if (limitSeconds === null || elapsed < limitSeconds) {
          progressRafRef.current = requestAnimationFrame(updateProgress);
        }
      };

      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          progressRafRef.current = requestAnimationFrame(updateProgress);
          if (limitSeconds !== null) {
            snippetTimerRef.current = setTimeout(() => {
              audio.pause();
              setIsPlaying(false);
              setPlaybackElapsed(limitSeconds);
            }, limitSeconds * 1000);
          }
        })
        .catch(() => {
          setAutoplayBlocked(true);
          setIsPlaying(false);
        });
    },
    [stopAudio]
  );

  // タイムアタック用タイマー
  useEffect(() => {
    if (screen !== "playing" || mode !== "timeattack") return;
    if (timeLeftSec <= 0) {
      stopAudio();
      setScreen("result");
      return;
    }
    const id = setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [screen, mode, timeLeftSec, stopAudio]);

  const loadNextQuestion = useCallback(
    (currentSongs: Song[]) => {
      const nextQ = buildQuestion(currentSongs, usedIdsRef.current);
      if (!nextQ) {
        stopAudio();
        setScreen("result");
        return;
      }
      usedIdsRef.current.add(nextQ.song.id);
      setQuestion(nextQ);
      setSelectedId(null);
      questionStartRef.current = performance.now();
      playIntroSnippet(nextQ.song.previewUrl, duration);
    },
    [duration, playIntroSnippet, stopAudio]
  );

  async function handleStartQuiz() {
    if (songs.length < 4) return;

    // 権限・回数チェック
    const res = await fetch("/api/entitlement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "consume" }),
    });

    if (!res.ok) {
      const err = (await res.json()) as {
        error?: string;
        state?: EntitlementState;
      };
      if (err.state) setEntitlement(err.state);
      setUpgradeReason(
        err.error ?? "本日の無料プレイ上限に達しました。Proプランで無制限に遊べます！"
      );
      setUpgradeOpen(true);
      return;
    }

    const data = (await res.json()) as { state: EntitlementState };
    setEntitlement(data.state);

    usedIdsRef.current = new Set();
    setRecords([]);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setQuestionIndex(0);
    setTotalQuestions(MODE_INFO[mode].questionCount);
    setTimeLeftSec(60);
    setScreen("playing");
    loadNextQuestion(songs);
  }

  function handleSelectAnswer(choiceId: number) {
    if (!question || selectedId !== null) return;
    stopAudio();

    const timeTakenMs = performance.now() - questionStartRef.current;
    const isCorrect = choiceId === question.song.id;
    const durOpt = DURATION_OPTIONS.find((d) => d.seconds === duration);
    const mult = durOpt?.multiplier ?? 1;

    let points = 0;
    if (isCorrect) {
      const speedBonus = Math.max(0, Math.round((8000 - timeTakenMs) / 100));
      points = Math.round((100 + speedBonus) * mult);
      setScore((prev) => prev + points);
      setStreak((prev) => {
        const next = prev + 1;
        setMaxStreak((m) => Math.max(m, next));
        return next;
      });
    } else {
      setStreak(0);
    }

    setSelectedId(choiceId);
    setRecords((prev) => [
      ...prev,
      {
        song: question.song,
        selectedId: choiceId,
        isCorrect,
        points,
        timeTakenMs,
      },
    ]);

    // タイムアタック時は短く確認して自動で次へ
    if (mode === "timeattack") {
      setTimeout(() => {
        setQuestionIndex((i) => i + 1);
        loadNextQuestion(songs);
      }, 900);
    }
  }

  function handleAdvance() {
    const nextIdx = questionIndex + 1;
    if (totalQuestions !== null && nextIdx >= totalQuestions) {
      stopAudio();
      setScreen("result");
      return;
    }
    setQuestionIndex(nextIdx);
    loadNextQuestion(songs);
  }

  function handleSelectMode(nextMode: QuizMode) {
    if (MODE_INFO[nextMode].proOnly && entitlement.plan !== "pro") {
      setUpgradeReason(
        `「${MODE_INFO[nextMode].title}」は Pro プラン限定モードです。`
      );
      setUpgradeOpen(true);
      return;
    }
    setMode(nextMode);
  }

  function handleSelectDuration(nextDur: IntroDuration, proOnly: boolean) {
    if (proOnly && entitlement.plan !== "pro") {
      setUpgradeReason(`イントロ「${nextDur}秒」は Pro プラン限定です。`);
      setUpgradeOpen(true);
      return;
    }
    setDuration(nextDur);
  }

  const rankInfo = useMemo(() => {
    const total = records.length || 1;
    const correctCount = records.filter((r) => r.isCorrect).length;
    const ratio = correctCount / total;
    if (ratio >= 0.9) return { label: "イコラブ神推し！", color: "text-pink-600" };
    if (ratio >= 0.7) return { label: "沼落ち確定！", color: "text-rose-500" };
    if (ratio >= 0.4) return { label: "イコラブ博士候補！", color: "text-fuchsia-600" };
    return { label: "これからもっと聴こう！", color: "text-slate-600" };
  }, [records]);

  async function handleShare() {
    const correctCount = records.filter((r) => r.isCorrect).length;
    const text = `=LOVE イントロクイズ（${MODE_INFO[mode].title} / ${duration}秒）で ${records.length}問中 ${correctCount}問正解・${score}pt 獲得しました！ランク：${rankInfo.label} #イコラブ #イコラブイントロクイズ`;
    try {
      await navigator.clipboard.writeText(text);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      window.open(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
        "_blank"
      );
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/80 px-4 py-3 shadow-sm ring-1 ring-pink-100 backdrop-blur-sm">
        <button
          onClick={() => {
            stopAudio();
            setScreen("home");
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-sm">
            <Music className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-slate-900">
              =LOVE INTRO QUIZ
            </div>
            <div className="text-[11px] font-medium text-pink-500">
              イコラブ楽曲イントロクイズ
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {entitlement.plan === "free" && entitlement.remainingPlays !== null && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              本日残り {entitlement.remainingPlays} / {entitlement.dailyLimit} 回
            </span>
          )}
          <button
            onClick={() => {
              setUpgradeReason(undefined);
              setUpgradeOpen(true);
            }}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              entitlement.plan === "pro"
                ? "bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-sm"
                : "border border-pink-300 bg-pink-50 text-pink-700 hover:bg-pink-100"
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            {entitlement.plan === "pro" ? "Pro プラン" : "Proへアップグレード"}
          </button>
        </div>
      </header>

      {/* HOME SCREEN */}
      {screen === "home" && (
        <main className="flex-1 space-y-6">
          <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-pink-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pink-50 px-3 py-1 text-xs font-bold text-pink-600">
                <Sparkles className="h-3.5 w-3.5" />
                {songsLoading
                  ? "=LOVE の楽曲を読み込み中..."
                  : songsError
                  ? songsError
                  : `=LOVE 公式プレビュー ${songs.length} 曲収録`}
              </span>
              {entitlement.isDemoMode && (
                <span className="text-[11px] font-medium text-slate-400">
                  課金デモモード（Stripe連携対応済）
                </span>
              )}
            </div>

            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              イントロを聴いて、
              <span className="bg-gradient-to-r from-pink-500 to-rose-500 bg-clip-text text-transparent">
                =LOVE
              </span>
              の名曲を当てよう！
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              再生秒数が短いほど高得点！1秒イントロやタイムアタックでイコラブ愛を試そう。
            </p>

            {/* モード選択 */}
            <div className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. モードを選ぶ
              </h2>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                {(Object.keys(MODE_INFO) as QuizMode[]).map((mKey) => {
                  const info = MODE_INFO[mKey];
                  const locked = info.proOnly && entitlement.plan !== "pro";
                  const selected = mode === mKey;
                  return (
                    <button
                      key={mKey}
                      onClick={() => handleSelectMode(mKey)}
                      className={`relative rounded-2xl border p-4 text-left transition ${
                        selected
                          ? "border-pink-500 bg-pink-50/70 ring-2 ring-pink-200"
                          : "border-slate-200 bg-white hover:border-pink-200"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {info.title}
                        </span>
                        {locked ? (
                          <Lock className="h-4 w-4 text-pink-500" />
                        ) : info.proOnly ? (
                          <Crown className="h-4 w-4 text-pink-500" />
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{info.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 再生時間選択 */}
            <div className="mt-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                2. イントロ再生時間（難易度）
              </h2>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {DURATION_OPTIONS.map((opt) => {
                  const locked = opt.proOnly && entitlement.plan !== "pro";
                  const selected = duration === opt.seconds;
                  return (
                    <button
                      key={opt.seconds}
                      onClick={() => handleSelectDuration(opt.seconds, opt.proOnly)}
                      className={`flex flex-col items-center rounded-2xl border px-3 py-3 transition ${
                        selected
                          ? "border-pink-500 bg-pink-50/70 ring-2 ring-pink-200"
                          : "border-slate-200 bg-white hover:border-pink-200"
                      }`}
                    >
                      <div className="flex items-center gap-1 text-base font-extrabold text-slate-900">
                        {opt.label}
                        {locked && <Lock className="h-3.5 w-3.5 text-pink-500" />}
                      </div>
                      <span className="mt-0.5 text-[11px] font-semibold text-pink-600">
                        {opt.badge}（x{opt.multiplier}）
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={handleStartQuiz}
              disabled={songsLoading || songs.length < 4}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-4 text-base font-bold text-white shadow-lg shadow-pink-200 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-5 w-5 fill-current" />
              クイズスタート！
            </button>
          </section>
        </main>
      )}

      {/* PLAYING SCREEN */}
      {screen === "playing" && question && (
        <main className="flex-1 space-y-5">
          {/* Status bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-pink-100">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-pink-100 px-2.5 py-1 text-xs font-extrabold text-pink-700">
                Q{questionIndex + 1}
                {totalQuestions !== null ? ` / ${totalQuestions}` : ""}
              </span>
              {mode === "timeattack" && (
                <span className="flex items-center gap-1 text-sm font-bold text-rose-600">
                  <Timer className="h-4 w-4" />
                  {timeLeftSec}秒
                </span>
              )}
              {streak >= 2 && (
                <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-600">
                  <Flame className="h-3.5 w-3.5" />
                  {streak}連続正解
                </span>
              )}
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              {score.toLocaleString()} <span className="text-xs font-medium text-slate-500">pt</span>
            </div>
          </div>

          {/* Audio Player Card */}
          <div className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-pink-100">
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-pink-100 to-rose-100 ring-4 ring-pink-50">
              <Disc3
                className={`h-14 w-14 text-pink-500 ${
                  isPlaying ? "animate-spin-slow" : ""
                }`}
              />
            </div>

            {isPlaying ? (
              <div className="mt-4 flex h-6 items-end justify-center gap-1">
                <span className="animate-eq-1 h-5 w-1.5 origin-bottom rounded-full bg-pink-500" />
                <span className="animate-eq-2 h-6 w-1.5 origin-bottom rounded-full bg-rose-400" />
                <span className="animate-eq-3 h-4 w-1.5 origin-bottom rounded-full bg-pink-500" />
                <span className="animate-eq-4 h-6 w-1.5 origin-bottom rounded-full bg-rose-400" />
              </div>
            ) : (
              <div className="mt-4 h-6 text-xs font-medium text-slate-400">
                {autoplayBlocked
                  ? "下のボタンをタップして再生してください"
                  : selectedId === null
                  ? "この曲のタイトルは？"
                  : "解答済み"}
              </div>
            )}

            {/* Progress bar */}
            <div className="mx-auto mt-3 max-w-xs">
              <div className="h-2 overflow-hidden rounded-full bg-pink-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 transition-all duration-75"
                  style={{
                    width: `${Math.min(100, (playbackElapsed / duration) * 100)}%`,
                  }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-400">
                <span>{Math.min(playbackElapsed, duration).toFixed(1)}s</span>
                <span>{duration}.0s</span>
              </div>
            </div>

            {selectedId === null && (
              <button
                onClick={() => playIntroSnippet(question.song.previewUrl, duration)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50 px-4 py-2 text-xs font-bold text-pink-700 transition hover:bg-pink-100"
              >
                <Volume2 className="h-4 w-4" />
                もう一度聴く（{duration}秒）
              </button>
            )}
          </div>

          {/* Choices */}
          <div className="grid gap-3 sm:grid-cols-2">
            {question.choices.map((choice, idx) => {
              const isSelected = selectedId === choice.id;
              const isCorrectChoice = choice.id === question.song.id;
              const revealed = selectedId !== null;

              let btnStyle =
                "border-slate-200 bg-white text-slate-800 hover:border-pink-300 hover:bg-pink-50/40";
              if (revealed) {
                if (isCorrectChoice) {
                  btnStyle =
                    "border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200";
                } else if (isSelected) {
                  btnStyle =
                    "border-rose-400 bg-rose-50 text-rose-900 ring-2 ring-rose-200";
                } else {
                  btnStyle = "border-slate-100 bg-slate-50 text-slate-400";
                }
              }

              return (
                <button
                  key={choice.id}
                  disabled={revealed}
                  onClick={() => handleSelectAnswer(choice.id)}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left font-bold transition ${btnStyle}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-extrabold text-slate-600">
                      {["A", "B", "C", "D"][idx]}
                    </span>
                    <span className="text-sm leading-snug">{choice.title}</span>
                  </div>
                  {revealed && isCorrectChoice && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  )}
                  {revealed && isSelected && !isCorrectChoice && (
                    <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Answer Reveal Card */}
          {selectedId !== null && mode !== "timeattack" && (
            <div className="flex flex-col items-center justify-between gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pink-100 sm:flex-row">
              <div className="flex items-center gap-4">
                {question.song.artworkUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={question.song.artworkUrl}
                    alt={question.song.title}
                    className="h-16 w-16 rounded-xl object-cover shadow-sm"
                  />
                )}
                <div>
                  <div className="text-xs font-bold text-pink-600">
                    {selectedId === question.song.id ? "正解！🎉" : "残念…！"}
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {question.song.title}
                  </div>
                  <div className="text-xs text-slate-500">{question.song.album}</div>
                </div>
              </div>

              <div className="flex w-full gap-2 sm:w-auto">
                <button
                  onClick={() => playIntroSnippet(question.song.previewUrl, null)}
                  className="flex-1 rounded-xl border border-pink-200 bg-pink-50 px-4 py-2.5 text-xs font-bold text-pink-700 hover:bg-pink-100 sm:flex-none"
                >
                  試聴(30秒)
                </button>
                <button
                  onClick={handleAdvance}
                  className="flex-1 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:brightness-105 sm:flex-none"
                >
                  {totalQuestions !== null && questionIndex + 1 >= totalQuestions
                    ? "結果を見る"
                    : "次の問題へ →"}
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* RESULT SCREEN */}
      {screen === "result" && (
        <main className="flex-1 space-y-6">
          <section className="rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-pink-100">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-pink-50 text-pink-500">
              <Trophy className="h-9 w-9" />
            </div>
            <div className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              Quiz Result
            </div>
            <h2 className={`mt-1 text-2xl font-extrabold ${rankInfo.color}`}>
              {rankInfo.label}
            </h2>

            <div className="mt-5 grid grid-cols-3 gap-3 rounded-2xl bg-pink-50/60 p-4">
              <div>
                <div className="text-xs font-medium text-slate-500">スコア</div>
                <div className="mt-0.5 text-xl font-extrabold text-slate-900">
                  {score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">正解数</div>
                <div className="mt-0.5 text-xl font-extrabold text-slate-900">
                  {records.filter((r) => r.isCorrect).length} / {records.length}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">最大連続</div>
                <div className="mt-0.5 text-xl font-extrabold text-slate-900">
                  {maxStreak}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                onClick={handleShare}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <Share2 className="h-4 w-4" />
                {shareCopied ? "コピーしました！" : "結果をシェア"}
              </button>
              <button
                onClick={() => {
                  stopAudio();
                  setScreen("home");
                }}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-6 py-3 text-sm font-bold text-white shadow-md shadow-pink-200 transition hover:brightness-105"
              >
                <RotateCcw className="h-4 w-4" />
                もう一度遊ぶ
              </button>
            </div>
          </section>

          {/* Song Breakdown */}
          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pink-100">
            <h3 className="mb-3 text-sm font-bold text-slate-800">出題された楽曲</h3>
            <div className="space-y-2.5">
              {records.map((rec, i) => (
                <div
                  key={`${rec.song.id}-${i}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3"
                >
                  <div className="flex items-center gap-3">
                    {rec.song.artworkUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rec.song.artworkUrl}
                        alt={rec.song.title}
                        className="h-11 w-11 rounded-lg object-cover"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        {rec.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-500" />
                        )}
                        {rec.song.title}
                      </div>
                      <div className="text-xs text-slate-400">{rec.song.album}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (playingPreviewId === rec.song.id) {
                        stopAudio();
                      } else {
                        playIntroSnippet(rec.song.previewUrl, null);
                        setPlayingPreviewId(rec.song.id);
                      }
                    }}
                    className="rounded-full bg-pink-50 px-3 py-1.5 text-xs font-bold text-pink-600 hover:bg-pink-100"
                  >
                    {playingPreviewId === rec.song.id ? "停止" : "聴く"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </main>
      )}

      <UpgradeModal
        isOpen={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        entitlement={entitlement}
        onEntitlementChange={setEntitlement}
        reason={upgradeReason}
      />
    </div>
  );
}
