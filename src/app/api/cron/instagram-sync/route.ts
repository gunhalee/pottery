import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { publicCacheTags } from "@/lib/cache/public-cache-tags";
import { normalizeInstagramLimit } from "@/lib/instagram/instagram-config";
import { syncInstagramMedia } from "@/lib/instagram/instagram-sync";
import {
  failCronRun,
  finishCronRun,
  startCronRun,
} from "@/lib/ops/cron-run-log";
import {
  consumeRateLimit,
  getClientIp,
  rateLimitHeaders,
} from "@/lib/security/rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const cronRateLimit = {
  limit: 20,
  windowMs: 10 * 60_000,
};

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!cronSecret) {
    return Response.json(
      {
        error: "CRON_SECRET is required.",
        ok: false,
      },
      { status: 500 },
    );
  }

  const rateLimit = await consumeRateLimit({
    key: getClientIp(request.headers),
    limit: cronRateLimit.limit,
    namespace: "cron-instagram-sync",
    windowMs: cronRateLimit.windowMs,
  });

  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: "Too many cron requests.",
        ok: false,
      },
      {
        headers: rateLimitHeaders(rateLimit),
        status: 429,
      },
    );
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return Response.json(
      {
        error: "Unauthorized",
        ok: false,
      },
      { status: 401 },
    );
  }

  if (!isSupabaseConfigured()) {
    return Response.json(
      {
        error: "Supabase is not configured.",
        ok: false,
      },
      { status: 503 },
    );
  }

  const limit = normalizeInstagramLimit(
    request.nextUrl.searchParams.get("limit"),
  );
  const requestSummary = {
    limit,
  };
  const cronRun = await startCronRun({
    jobName: "instagram_sync",
    summary: requestSummary,
    triggerSource: "vercel-cron",
  });

  try {
    const summary = await syncInstagramMedia({ limit });

    if (summary.inserted > 0 || summary.updated > 0) {
      revalidateTag(publicCacheTags.instagram, "max");
    }

    await finishCronRun(cronRun, {
      request: requestSummary,
      summary,
    });

    return Response.json({
      cronRunId: cronRun.id,
      ok: true,
      summary,
    });
  } catch (error) {
    await failCronRun(cronRun, error, requestSummary);

    return Response.json(
      {
        cronRunId: cronRun.id,
        error:
          error instanceof Error
            ? error.message
            : "Instagram sync failed.",
        ok: false,
      },
      { status: 500 },
    );
  }
}
