"use client";

import { useState } from "react";
import { Check, Crown, Sparkles, X } from "lucide-react";
import { PLANS } from "@/lib/plans";
import type { EntitlementState } from "@/types/quiz";

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  entitlement: EntitlementState;
  onEntitlementChange: (next: EntitlementState) => void;
  reason?: string;
}

export function UpgradeModal({
  isOpen,
  onClose,
  entitlement,
  onEntitlementChange,
  reason,
}: UpgradeModalProps) {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleCheckout() {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST" });
      const data = (await res.json()) as {
        mode?: string;
        url?: string;
        message?: string;
        error?: string;
      };

      if (data.url) {
        window.location.href = data.url;
        return;
      }

      if (data.mode === "demo") {
        setNotice(
          data.message ??
            "現在デモモードです。下のボタンからProプランを体験できます。"
        );
      } else if (data.error) {
        setNotice(data.error);
      }
    } catch {
      setNotice("通信エラーが発生しました。");
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleDemoPro() {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/entitlement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_demo_pro" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        state?: EntitlementState;
        error?: string;
      };
      if (data.ok && data.state) {
        onEntitlementChange(data.state);
        onClose();
      } else if (data.error) {
        setNotice(data.error);
      }
    } catch {
      setNotice("プラン切替に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-pink-100">
        <div className="bg-gradient-to-r from-pink-500 via-rose-500 to-fuchsia-500 px-6 py-5 text-white">
          <button
            onClick={onClose}
            aria-label="閉じる"
            className="absolute right-4 top-4 rounded-full bg-white/20 p-1.5 text-white transition hover:bg-white/30"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-pink-100">
            <Crown className="h-4 w-4" />
            =LOVE Intro Quiz Pro
          </div>
          <h2 className="mt-1 text-2xl font-bold">推しまくりプランにアップグレード</h2>
          {reason && (
            <p className="mt-2 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-medium text-white">
              {reason}
            </p>
          )}
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {(["free", "pro"] as const).map((planId) => {
              const plan = PLANS[planId];
              const isCurrent = entitlement.plan === planId;
              const isPro = planId === "pro";

              return (
                <div
                  key={planId}
                  className={`rounded-2xl border p-4 ${
                    isPro
                      ? "border-pink-300 bg-pink-50/60 shadow-sm"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {plan.name}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                        現在
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-pink-600">
                    {plan.priceLabel}
                  </div>
                  <ul className="mt-3 space-y-2 text-xs text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pink-500" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {notice && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
              {notice}
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            {entitlement.plan !== "pro" && (
              <button
                onClick={handleCheckout}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-pink-200 transition hover:brightness-105 disabled:opacity-60"
              >
                <Crown className="h-4 w-4" />
                {loading
                  ? "処理中..."
                  : entitlement.billingConfigured
                  ? "StripeでProにアップグレード"
                  : "Stripe決済へ進む（未設定時はデモ案内）"}
              </button>
            )}

            {entitlement.isDemoMode && (
              <button
                onClick={handleToggleDemoPro}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-pink-300 bg-pink-50 px-5 py-3 text-sm font-bold text-pink-700 transition hover:bg-pink-100 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {entitlement.plan === "pro"
                  ? "デモ用：Freeプランに戻す"
                  : "デモ用：今すぐProプランを体験する"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
