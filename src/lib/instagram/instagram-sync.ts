import "server-only";

import {
  getOrBootstrapInstagramCredential,
  isInstagramTokenRefreshDue,
  saveRefreshedInstagramCredential,
} from "./instagram-credentials";
import {
  getInstagramApiVersion,
  getInstagramSyncLimit,
} from "./instagram-config";
import {
  fetchInstagramMediaItems,
  refreshInstagramLongLivedToken,
} from "./instagram-graph";
import type {
  InstagramCredential,
  InstagramSyncSummary,
  InstagramTokenRefreshSummary,
} from "./instagram-model";
import { upsertInstagramMediaItems } from "./instagram-store";

export async function syncInstagramMedia({
  limit = getInstagramSyncLimit(),
}: {
  limit?: number;
} = {}): Promise<InstagramSyncSummary> {
  const initialCredential = await getOrBootstrapInstagramCredential();
  const { credential, summary: tokenRefresh } =
    await refreshCredentialWhenDue(initialCredential);
  const mediaItems = await fetchInstagramMediaItems({
    accessToken: credential.accessToken,
    apiVersion: getInstagramApiVersion(),
    limit,
    userId: credential.instagramUserId,
  });
  const upsertSummary = await upsertInstagramMediaItems({
    instagramUserId: credential.instagramUserId,
    items: mediaItems,
  });

  return {
    instagramUserId: credential.instagramUserId,
    scanned: mediaItems.length,
    tokenRefresh,
    ...upsertSummary,
  };
}

async function refreshCredentialWhenDue(
  credential: InstagramCredential,
): Promise<{
  credential: InstagramCredential;
  summary: InstagramTokenRefreshSummary;
}> {
  if (!isInstagramTokenRefreshDue(credential)) {
    return {
      credential,
      summary: {
        attempted: false,
        refreshed: false,
      },
    };
  }

  try {
    const refreshedToken = await refreshInstagramLongLivedToken(
      credential.accessToken,
    );
    const refreshedCredential = await saveRefreshedInstagramCredential({
      accessToken: refreshedToken.accessToken,
      expiresIn: refreshedToken.expiresIn,
      instagramUserId: credential.instagramUserId,
      tokenType: refreshedToken.tokenType,
    });

    return {
      credential: refreshedCredential,
      summary: {
        attempted: true,
        expiresAt: refreshedCredential.expiresAt ?? undefined,
        refreshed: true,
      },
    };
  } catch (error) {
    return {
      credential,
      summary: {
        attempted: true,
        error:
          error instanceof Error
            ? error.message
            : "Instagram token refresh failed.",
        refreshed: false,
      },
    };
  }
}
