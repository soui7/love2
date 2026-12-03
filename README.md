# =LOVE イントロクイズ (Vercel + Stripe 課金対応設計)

**=LOVE（イコールラブ）** の公式プレビュー音源（iTunes Search API）を使ったイントロクイズ Web アプリです。
**Next.js (App Router + TypeScript + Tailwind CSS)** で構築されており、そのまま **Vercel** にデプロイして、後から **Stripe 課金システム** を有効化できる構成になっています。

## 主な機能

- **公式楽曲プレビュー取得 (`/api/songs`)**:
  - iTunes Search API から `=LOVE` 本人名義の楽曲を自動取得（Instrumental / Off vocal は自動除外）。
  - Next.js のキャッシュ（`revalidate: 3600`）により高速動作。
- **クイズモード & 難易度**:
  - **Free プラン**: 1日3回まで / スタンダード（5問） / イントロ 5秒・10秒
  - **Pro プラン**: プレイ回数無制限 / 10問チャレンジ / 60秒タイムアタック / イントロ 1秒・3秒
- **課金システム対応アーキテクチャ**:
  - `/api/entitlement`: プラン判定・日次プレイ回数制限をサーバー側で管理。
  - `/api/stripe/checkout`: Stripe Checkout セッション作成 API（環境変数未設定時はデモモードとして動作）。
  - `/api/stripe/webhook`: Stripe Webhook 受信 API（署名検証実装済み）。

---

## ローカルでの起動方法

※ Node.js (v18以上、推奨 v20/v22) が必要です。

```bash
npm install
npm run dev
```

ブラウザで `http://localhost:3000` を開くとプレイできます。
Stripe 環境変数が未設定の間は **デモモード** として動作し、画面右上の「Proへアップグレード」モーダルから **「デモ用：今すぐProプランを体験する」** をクリックして全モードを試せます。

---

## Vercel へのデプロイ & 本番課金の有効化手順

1. **GitHub にプッシュ & Vercel にインポート**
   - このプロジェクトを GitHub リポジトリにプッシュし、Vercel の「Add New Project」からインポートしてデプロイします。
2. **Stripe で商品（Pro プラン）を作成**
   - Stripe ダッシュボードでサブスクリプション商品（例：月額 ¥500）を作成し、`Price ID` (`price_...`) を控えます。
3. **Vercel の Environment Variables を設定**
   - `STRIPE_SECRET_KEY` (`sk_live_...` または `sk_test_...`)
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_live_...` または `pk_test_...`)
   - `STRIPE_PRICE_ID` (`price_...`)
   - `STRIPE_WEBHOOK_SECRET` (`whsec_...`)
4. **Stripe Webhook の登録**
   - Stripe ダッシュボードの Webhook エンドポイントに `https://<あなたのドメイン>.vercel.app/api/stripe/webhook` を登録します。
5. **（本番運用の仕上げ）認証 & DB の接続**
   - 現在は MVP として Cookie ベースで状態管理しています。
   - `src/lib/entitlement.ts` と `src/app/api/stripe/webhook/route.ts` の `TODO(vercel-billing)` 箇所に、**Clerk / NextAuth**（ログイン）と **Vercel KV (Upstash Redis) / Supabase**（課金状態の永続化）を接続すると本番課金が完成します。
