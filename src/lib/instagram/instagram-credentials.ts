import "server-only";

import { z } from "zod";
import { getInstagramBootstrapCredential } from "./instagram-config";
import type { InstagramCredential } from "./instagram-model";
import {
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

const credentialRowSchema = z.object({
  access_token: z.string().min(1),
  expires_at: z.string().nullable(),
  instagram_user_id: z.string().min(1),
  next_refresh_at: z.string(),
  refreshed_at: z.string().nullable(),
  token_issued_at: z.string(),
  token_type: z.string().min(1),
});

const credentialId = "primary";
const initialTokenLifetimeDays = 60;
const refreshIntervalDays = 30;

export async function readInstagramCredential() {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("instagram_credentials")
    .select(
      `
        access_token,
        expires_at,
        instagram_user_id,
        next_refresh_at,
        refreshed_at,
        token_issued_at,
        token_type
      `,
    )
    .eq("id", credentialId)
    .maybeSingle();

  if (error) {
    if (isMissingInstagramCredentialTableError(error)) {
      return null;
    }

    throw new Error(`Instagram credential query failed: ${error.message}`);
  }

  return data ? fromCredentialRow(credentialRowSchema.parse(data)) : null;
}

export async function readInstagramCredentialOrEnvironment() {
  const stored = isSupabaseConfigured()
    ? await readInstagramCredential()
    : null;

  if (stored) {
    return stored;
  }

  const bootstrap = getInstagramBootstrapCredential();

  if (!bootstrap) {
    return null;
  }

  return createInitialCredential(bootstrap);
}

export async function getOrBootstrapInstagramCredential() {
  const stored = await readInstagramCredential();

  if (stored) {
    return stored;
  }

  const bootstrap = getInstagramBootstrapCredential();

  if (!bootstrap) {
    throw new Error(
      "INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_USER_ID are required to bootstrap Instagram automation.",
    );
  }

  const credential = createInitialCredential(bootstrap);
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase.from("instagram_credentials").upsert(
    {
      access_token: credential.accessToken,
      expires_at: credential.expiresAt,
      id: credentialId,
      instagram_user_id: credential.instagramUserId,
      next_refresh_at: credential.nextRefreshAt,
      refreshed_at: credential.refreshedAt,
      token_issued_at: credential.tokenIssuedAt,
      token_type: credential.tokenType,
    },
    {
      onConflict: "id",
    },
  );

  if (error) {
    throw new Error(`Instagram credential bootstrap failed: ${error.message}`);
  }

  return credential;
}

export function isInstagramTokenRefreshDue(
  credential: InstagramCredential,
  now = new Date(),
) {
  const nextRefreshAt = new Date(credential.nextRefreshAt).getTime();

  return !Number.isFinite(nextRefreshAt) || nextRefreshAt <= now.getTime();
}

export async function saveRefreshedInstagramCredential({
  accessToken,
  expiresIn,
  instagramUserId,
  tokenType,
}: {
  accessToken: string;
  expiresIn: number;
  instagramUserId: string;
  tokenType: string;
}) {
  const now = new Date();
  const refreshed: InstagramCredential = {
    accessToken,
    expiresAt: addSeconds(now, expiresIn).toISOString(),
    instagramUserId,
    nextRefreshAt: addDays(now, refreshIntervalDays).toISOString(),
    refreshedAt: now.toISOString(),
    tokenIssuedAt: now.toISOString(),
    tokenType,
  };
  const supabase = getSupabaseAdminClient();
  const { error } = await supabase
    .from("instagram_credentials")
    .update({
      access_token: refreshed.accessToken,
      expires_at: refreshed.expiresAt,
      next_refresh_at: refreshed.nextRefreshAt,
      refreshed_at: refreshed.refreshedAt,
      token_issued_at: refreshed.tokenIssuedAt,
      token_type: refreshed.tokenType,
    })
    .eq("id", credentialId)
    .eq("instagram_user_id", instagramUserId);

  if (error) {
    throw new Error(`Instagram credential refresh save failed: ${error.message}`);
  }

  return refreshed;
}

function createInitialCredential({
  accessToken,
  instagramUserId,
}: {
  accessToken: string;
  instagramUserId: string;
}): InstagramCredential {
  const now = new Date();

  return {
    accessToken,
    expiresAt: addDays(now, initialTokenLifetimeDays).toISOString(),
    instagramUserId,
    nextRefreshAt: addDays(now, refreshIntervalDays).toISOString(),
    refreshedAt: null,
    tokenIssuedAt: now.toISOString(),
    tokenType: "bearer",
  };
}

function fromCredentialRow(
  row: z.infer<typeof credentialRowSchema>,
): InstagramCredential {
  return {
    accessToken: row.access_token,
    expiresAt: row.expires_at,
    instagramUserId: row.instagram_user_id,
    nextRefreshAt: row.next_refresh_at,
    refreshedAt: row.refreshed_at,
    tokenIssuedAt: row.token_issued_at,
    tokenType: row.token_type,
  };
}

function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1_000);
}

function addSeconds(date: Date, seconds: number) {
  return new Date(date.getTime() + seconds * 1_000);
}

function isMissingInstagramCredentialTableError(error: {
  code?: string;
  message?: string;
}) {
  return (
    error.code === "42P01" ||
    error.message?.includes("instagram_credentials") === true
  );
}
