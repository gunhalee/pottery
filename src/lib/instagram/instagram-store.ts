import "server-only";

import { unstable_cache } from "next/cache";
import { z } from "zod";
import { publicCacheTags } from "@/lib/cache/public-cache-tags";
import type {
  InstagramMediaItem,
  InstagramMediaUpsertSummary,
} from "./instagram-model";
import { getSupabasePublicReadClient } from "@/lib/supabase/read-client";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

type ExistingInstagramMediaRow = {
  caption: string | null;
  instagram_user_id: string;
  media_id: string;
  media_type: string;
  media_url: string | null;
  permalink: string | null;
  published_at: string | null;
  thumbnail_url: string | null;
  username: string | null;
};

const instagramMediaRowSchema = z.object({
  caption: z.string().nullable(),
  instagram_user_id: z.string(),
  media_id: z.string(),
  media_type: z.string(),
  media_url: z.string().nullable(),
  permalink: z.string().nullable(),
  published_at: z.string().nullable(),
  thumbnail_url: z.string().nullable(),
  username: z.string().nullable(),
});
const instagramMediaRowsSchema = z.array(instagramMediaRowSchema);

export async function getCachedInstagramMediaItems({
  instagramUserId,
  limit,
}: {
  instagramUserId: string;
  limit: number;
}) {
  return readInstagramMediaItemsCached(instagramUserId, limit);
}

export async function upsertInstagramMediaItems({
  instagramUserId,
  items,
}: {
  instagramUserId: string;
  items: InstagramMediaItem[];
}): Promise<InstagramMediaUpsertSummary> {
  if (items.length === 0) {
    return {
      inserted: 0,
      unchanged: 0,
      updated: 0,
    };
  }

  const existingRows = await readExistingInstagramMediaRows({
    instagramUserId,
    mediaIds: items.map((item) => item.id),
  });
  const existingByMediaId = new Map(
    existingRows.map((row) => [row.media_id, row]),
  );
  const rowsToUpsert = items.filter((item) => {
    const existing = existingByMediaId.get(item.id);
    return !existing || !isSameInstagramMedia(existing, item);
  });

  if (rowsToUpsert.length > 0) {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.from("instagram_media_posts").upsert(
      rowsToUpsert.map((item) =>
        toInstagramMediaRow({
          instagramUserId,
          item,
        }),
      ),
      {
        onConflict: "instagram_user_id,media_id",
      },
    );

    if (error) {
      throw new Error(`Instagram media upsert failed: ${error.message}`);
    }
  }

  const inserted = rowsToUpsert.filter(
    (item) => !existingByMediaId.has(item.id),
  ).length;

  return {
    inserted,
    unchanged: items.length - rowsToUpsert.length,
    updated: rowsToUpsert.length - inserted,
  };
}

const readInstagramMediaItemsCached = unstable_cache(
  (instagramUserId: string, limit: number) =>
    readInstagramMediaItemsFromSupabase({
      instagramUserId,
      limit,
    }),
  ["published-instagram-media-items"],
  {
    revalidate: 3600,
    tags: [publicCacheTags.instagram],
  },
);

async function readInstagramMediaItemsFromSupabase({
  instagramUserId,
  limit,
}: {
  instagramUserId: string;
  limit: number;
}) {
  const supabase = getSupabasePublicReadClient();
  const { data, error } = await supabase
    .from("instagram_media_posts")
    .select(
      `
        instagram_user_id,
        media_id,
        caption,
        media_type,
        media_url,
        thumbnail_url,
        permalink,
        published_at,
        username
      `,
    )
    .eq("instagram_user_id", instagramUserId)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) {
    if (isMissingInstagramMediaTableError(error)) {
      return [];
    }

    throw new Error(`Instagram media query failed: ${error.message}`);
  }

  return instagramMediaRowsSchema
    .parse(data ?? [])
    .map(fromInstagramMediaRow);
}

async function readExistingInstagramMediaRows({
  instagramUserId,
  mediaIds,
}: {
  instagramUserId: string;
  mediaIds: string[];
}) {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("instagram_media_posts")
    .select(
      `
        instagram_user_id,
        media_id,
        caption,
        media_type,
        media_url,
        thumbnail_url,
        permalink,
        published_at,
        username
      `,
    )
    .eq("instagram_user_id", instagramUserId)
    .in("media_id", [...new Set(mediaIds)]);

  if (error) {
    throw new Error(`Instagram existing media query failed: ${error.message}`);
  }

  return (data ?? []) as unknown as ExistingInstagramMediaRow[];
}

function toInstagramMediaRow({
  instagramUserId,
  item,
}: {
  instagramUserId: string;
  item: InstagramMediaItem;
}) {
  const now = new Date().toISOString();

  return {
    caption: item.caption,
    fetched_at: now,
    instagram_user_id: instagramUserId,
    media_id: item.id,
    media_type: item.mediaType,
    media_url: item.mediaUrl,
    permalink: item.permalink,
    published_at: item.timestamp,
    thumbnail_url: item.thumbnailUrl,
    updated_at: now,
    username: item.username,
  };
}

function fromInstagramMediaRow(
  row: z.infer<typeof instagramMediaRowSchema>,
): InstagramMediaItem {
  return {
    caption: row.caption,
    id: row.media_id,
    mediaType: row.media_type,
    mediaUrl: row.media_url,
    permalink: row.permalink,
    thumbnailUrl: row.thumbnail_url,
    timestamp: row.published_at,
    username: row.username,
  };
}

function isSameInstagramMedia(
  existing: ExistingInstagramMediaRow,
  item: InstagramMediaItem,
) {
  return (
    existing.caption === item.caption &&
    existing.media_type === item.mediaType &&
    existing.media_url === item.mediaUrl &&
    existing.thumbnail_url === item.thumbnailUrl &&
    existing.permalink === item.permalink &&
    normalizeTimestamp(existing.published_at) ===
      normalizeTimestamp(item.timestamp) &&
    existing.username === item.username
  );
}

function normalizeTimestamp(value: string | null) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

function isMissingInstagramMediaTableError(error: {
  code?: string;
  message?: string;
}) {
  return (
    error.code === "42P01" ||
    error.message?.includes("instagram_media_posts") === true
  );
}
