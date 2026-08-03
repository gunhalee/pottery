import { NextResponse } from "next/server";
import {
  getInstagramApiVersion,
  normalizeInstagramLimit,
} from "@/lib/instagram/instagram-config";
import { readInstagramCredentialOrEnvironment } from "@/lib/instagram/instagram-credentials";
import { fetchInstagramMediaItems } from "@/lib/instagram/instagram-graph";
import { getCachedInstagramMediaItems } from "@/lib/instagram/instagram-store";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const defaultLimit = 9;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = normalizeInstagramLimit(
    url.searchParams.get("limit"),
    defaultLimit,
  );
  const credential = await readInstagramCredentialOrEnvironment();

  if (!credential) {
    return NextResponse.json(
      {
        items: [],
        ok: false,
        reason: "instagram_not_configured",
      },
      { status: 503 },
    );
  }

  if (isSupabaseConfigured()) {
    try {
      const cachedItems = await getCachedInstagramMediaItems({
        instagramUserId: credential.instagramUserId,
        limit,
      });

      if (cachedItems.length > 0) {
        return createMediaResponse(cachedItems, "supabase");
      }
    } catch (error) {
      console.error(
        error instanceof Error
          ? `Instagram cache read failed: ${error.message}`
          : "Instagram cache read failed.",
      );
    }
  }

  try {
    const liveItems = await fetchInstagramMediaItems({
      accessToken: credential.accessToken,
      apiVersion: getInstagramApiVersion(),
      limit,
      userId: credential.instagramUserId,
    });

    return createMediaResponse(liveItems, "graph_fallback");
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Instagram feed request failed.",
        items: [],
        ok: false,
      },
      { status: 502 },
    );
  }
}

function createMediaResponse(
  items: Awaited<ReturnType<typeof fetchInstagramMediaItems>>,
  source: "graph_fallback" | "supabase",
) {
  return NextResponse.json(
    {
      items,
      ok: true,
      source,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800",
      },
    },
  );
}
