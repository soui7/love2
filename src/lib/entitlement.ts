import { cookies } from "next/headers";
import { PLANS } from "@/lib/plans";
import type { EntitlementState, PlanId } from "@/types/quiz";

const COOKIE_PLAN = "eqlove_plan";
const COOKIE_PLAYS = "eqlove_daily_plays";
const COOKIE_DATE = "eqlove_play_date";

function getTodayJst(): string {
  // 日本時間 (JST) で日付リセット
  const now = new Date();
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

export function isStripeConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY &&
      process.env.STRIPE_PRICE_ID &&
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  );
}

/**
 * ユーザーの課金状態（Entitlement）と本日のプレイ回数を取得する。
 *
 * TODO(vercel-billing): 本番運用時は Cookie 単体ではなく、
 * 認証ユーザーIDに紐づく Vercel KV / Upstash Redis / Supabase から
 * Stripe Subscription の有効状態と日次プレイ回数を取得する実装に差し替えてください。
 */
export async function getEntitlementState(): Promise<EntitlementState> {
  const cookieStore = await cookies();
  const today = getTodayJst();

  const rawPlan = cookieStore.get(COOKIE_PLAN)?.value;
  const plan: PlanId = rawPlan === "pro" ? "pro" : "free";

  const savedDate = cookieStore.get(COOKIE_DATE)?.value;
  const rawPlays = Number(cookieStore.get(COOKIE_PLAYS)?.value ?? "0");
  const dailyPlaysUsed = savedDate === today && Number.isFinite(rawPlays) ? rawPlays : 0;

  const limit = PLANS[plan].dailyLimit;
  const remainingPlays = limit === null ? null : Math.max(0, limit - dailyPlaysUsed);

  return {
    plan,
    dailyPlaysUsed,
    dailyLimit: limit,
    remainingPlays,
    billingConfigured: isStripeConfigured(),
    isDemoMode: !isStripeConfigured(),
  };
}

export async function consumeDailyPlay(): Promise<{
  allowed: boolean;
  state: EntitlementState;
}> {
  const current = await getEntitlementState();
  if (current.plan === "pro") {
    return { allowed: true, state: current };
  }

  const limit = current.dailyLimit ?? 3;
  if (current.dailyPlaysUsed >= limit) {
    return { allowed: false, state: current };
  }

  const cookieStore = await cookies();
  const today = getTodayJst();
  const nextPlays = current.dailyPlaysUsed + 1;

  cookieStore.set(COOKIE_DATE, today, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 2,
  });
  cookieStore.set(COOKIE_PLAYS, String(nextPlays), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 2,
  });

  return {
    allowed: true,
    state: {
      ...current,
      dailyPlaysUsed: nextPlays,
      remainingPlays: Math.max(0, limit - nextPlays),
    },
  };
}

export async function setPlanCookie(plan: PlanId): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_PLAN, plan, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
