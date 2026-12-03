import { NextResponse } from "next/server";
import {
  consumeDailyPlay,
  getEntitlementState,
  isStripeConfigured,
  setPlanCookie,
} from "@/lib/entitlement";

export async function GET() {
  const state = await getEntitlementState();
  return NextResponse.json(state);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "consume" | "toggle_demo_pro" | "set_free";
    };

    if (body.action === "consume") {
      const result = await consumeDailyPlay();
      if (!result.allowed) {
        return NextResponse.json(
          {
            error: "本日の無料プレイ回数（3回）に達しました。",
            code: "DAILY_LIMIT_REACHED",
            state: result.state,
          },
          { status: 403 }
        );
      }
      return NextResponse.json({ ok: true, state: result.state });
    }

    if (body.action === "toggle_demo_pro") {
      // Stripe本番設定がまだない場合のみ、デモ用Pro切替を許可
      if (isStripeConfigured()) {
        return NextResponse.json(
          { error: "本番決済が有効なためデモ切替は無効です。" },
          { status: 400 }
        );
      }
      const current = await getEntitlementState();
      const nextPlan = current.plan === "pro" ? "free" : "pro";
      await setPlanCookie(nextPlan);
      const updated = await getEntitlementState();
      return NextResponse.json({ ok: true, state: updated });
    }

    if (body.action === "set_free") {
      await setPlanCookie("free");
      const updated = await getEntitlementState();
      return NextResponse.json({ ok: true, state: updated });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    console.error("Entitlement POST error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
