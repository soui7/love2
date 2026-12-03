import { NextResponse } from "next/server";
import Stripe from "stripe";
import { isStripeConfigured } from "@/lib/entitlement";

export async function POST(req: Request) {
  if (!isStripeConfigured()) {
    return NextResponse.json({
      mode: "demo",
      message:
        "Stripe環境変数が未設定のためデモモードです。Vercelデプロイ後に STRIPE_SECRET_KEY 等を設定すると実際の決済画面へ遷移します。",
    });
  }

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const origin =
      req.headers.get("origin") ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000";

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price: process.env.STRIPE_PRICE_ID!,
          quantity: 1,
        },
      ],
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancel`,
      // TODO(vercel-billing): ユーザー認証導入後は client_reference_id に userId を渡す
      // client_reference_id: userId,
    });

    return NextResponse.json({
      mode: "stripe",
      url: session.url,
    });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json(
      { error: "決済セッションの作成に失敗しました。" },
      { status: 500 }
    );
  }
}
