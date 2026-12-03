import { NextResponse } from "next/server";
import Stripe from "stripe";

/**
 * Stripe Webhook 受信エンドポイント (Vercel Serverless Function)
 *
 * Vercel上で Stripe Dashboard の Webhook URL に
 * `https://<your-domain>.vercel.app/api/stripe/webhook` を登録してください。
 */
export async function POST(req: Request) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secretKey || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured." },
      { status: 501 }
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await req.text();
  const stripe = new Stripe(secretKey);

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      // TODO(vercel-billing): session.client_reference_id や session.customer を使って
      // Vercel KV / Upstash Redis / Supabase に Pro 権限を保存する
      console.log("Checkout completed:", session.id, session.customer);
      break;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      // TODO(vercel-billing): subscription.status に応じて Pro 権限を更新/剥奪する
      console.log("Subscription updated:", subscription.id, subscription.status);
      break;
    }
    default:
      break;
  }

  return NextResponse.json({ received: true });
}
