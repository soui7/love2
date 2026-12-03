import { NextResponse } from "next/server";
import type { Song } from "@/types/quiz";

interface ITunesTrack {
  trackId: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  kind?: string;
}

interface ITunesSearchResponse {
  resultCount: number;
  results: ITunesTrack[];
}

const EXCLUDE_TITLE_PATTERNS = [
  /instrumental/i,
  /off\s*vocal/i,
  /karaoke/i,
  /カラオケ/,
  /インスト/,
  /\(tv\s*size\)/i,
];

function normalizeTitle(title: string): string {
  return title
    .replace(/\s*\(.*?\)\s*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export async function GET() {
  try {
    const url =
      "https://itunes.apple.com/search?term=%3DLOVE&country=JP&entity=song&limit=100";

    const res = await fetch(url, {
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "楽曲データの取得に失敗しました。", songs: [] },
        { status: 502 }
      );
    }

    const data = (await res.json()) as ITunesSearchResponse;
    const seenTitles = new Set<string>();
    const songs: Song[] = [];

    for (const item of data.results) {
      if (item.kind !== "song") continue;
      if (!item.trackName || !item.previewUrl || !item.artistName) continue;

      // =LOVE 本人名義の楽曲のみ抽出
      const artist = item.artistName.trim();
      if (artist !== "=LOVE" && artist !== "＝LOVE") continue;

      // インストやカラオケ音源を除外
      if (EXCLUDE_TITLE_PATTERNS.some((re) => re.test(item.trackName!))) {
        continue;
      }

      const key = normalizeTitle(item.trackName);
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);

      songs.push({
        id: item.trackId,
        title: item.trackName,
        album: item.collectionName ?? "=LOVE",
        previewUrl: item.previewUrl,
        artworkUrl: (item.artworkUrl100 ?? "").replace("100x100", "300x300"),
        releaseDate: item.releaseDate,
      });
    }

    return NextResponse.json({
      count: songs.length,
      songs,
      source: "itunes",
    });
  } catch (error) {
    console.error("Failed to fetch =LOVE songs:", error);
    return NextResponse.json(
      { error: "楽曲サーバーへの接続に失敗しました。", songs: [] },
      { status: 500 }
    );
  }
}
