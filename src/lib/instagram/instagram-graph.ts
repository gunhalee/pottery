import "server-only";

import type { InstagramMediaItem } from "./instagram-model";

type InstagramMediaResponse = {
  data?: InstagramMediaRow[];
  error?: InstagramGraphErrorPayload;
};

type InstagramAccountResponse = {
  error?: InstagramGraphErrorPayload;
  id?: string;
  instagram_business_account?: {
    id?: string;
    username?: string;
  };
};

type InstagramAccountsResponse = {
  data?: Array<{
    id: string;
    instagram_business_account?: {
      id?: string;
      username?: string;
    };
    name?: string;
  }>;
  error?: InstagramGraphErrorPayload;
};

type InstagramMediaRow = {
  caption?: string;
  children?: {
    data?: InstagramMediaChildRow[];
  };
  id: string;
  media_type?: string;
  media_url?: string;
  permalink?: string;
  thumbnail_url?: string;
  timestamp?: string;
  username?: string;
};

type InstagramMediaChildRow = {
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
};

type InstagramGraphErrorPayload = {
  code?: number;
  message?: string;
  type?: string;
};

type GraphFetchResult<TPayload> = {
  ok: boolean;
  payload: TPayload;
  status: number;
};

type ResolveInstagramUserResult =
  | {
      ok: true;
      userId: string;
    }
  | {
      ok: false;
      payload: InstagramAccountResponse | InstagramAccountsResponse;
    };

type FetchInstagramMediaInput = {
  accessToken: string;
  apiVersion: string;
  limit: number;
  userId: string;
};

type RefreshInstagramTokenResponse = {
  access_token?: string;
  error?: InstagramGraphErrorPayload;
  expires_in?: number;
  token_type?: string;
};

const mediaFields = [
  "id",
  "caption",
  "children{media_type,media_url,thumbnail_url}",
  "media_type",
  "media_url",
  "permalink",
  "thumbnail_url",
  "timestamp",
  "username",
].join(",");

export class InstagramGraphError extends Error {
  code?: number;
  status: number;

  constructor(
    message: string,
    {
      code,
      status,
    }: {
      code?: number;
      status: number;
    },
  ) {
    super(message);
    this.name = "InstagramGraphError";
    this.code = code;
    this.status = status;
  }
}

export async function fetchInstagramMediaItems(
  input: FetchInstagramMediaInput,
): Promise<InstagramMediaItem[]> {
  const instagramLoginResult = await fetchInstagramLoginMedia(input);

  if (instagramLoginResult.ok) {
    return normalizeMediaResponse(instagramLoginResult.payload);
  }

  const facebookMediaResult = await fetchFacebookInstagramMedia(input);

  if (facebookMediaResult.ok) {
    return normalizeMediaResponse(facebookMediaResult.payload);
  }

  if (isPageMediaEdgeError(facebookMediaResult.payload)) {
    const resolvedUser = await resolveInstagramBusinessUser({
      accessToken: input.accessToken,
      apiVersion: input.apiVersion,
      configuredId: input.userId,
    });

    if (resolvedUser.ok) {
      const resolvedMediaResult = await fetchFacebookInstagramMedia({
        ...input,
        userId: resolvedUser.userId,
      });

      if (resolvedMediaResult.ok) {
        return normalizeMediaResponse(resolvedMediaResult.payload);
      }

      throw createInstagramGraphError(
        resolvedMediaResult.payload.error,
        resolvedMediaResult.status,
      );
    }

    throw createInstagramGraphError(
      resolvedUser.payload.error,
      facebookMediaResult.status,
    );
  }

  const preferredError =
    instagramLoginResult.payload.error ?? facebookMediaResult.payload.error;

  throw createInstagramGraphError(
    preferredError,
    instagramLoginResult.payload.error
      ? instagramLoginResult.status
      : facebookMediaResult.status,
  );
}

export async function refreshInstagramLongLivedToken(accessToken: string) {
  const refreshUrl = new URL(
    "https://graph.instagram.com/refresh_access_token",
  );
  refreshUrl.searchParams.set("grant_type", "ig_refresh_token");
  refreshUrl.searchParams.set("access_token", accessToken);

  const result = await fetchGraphJson<RefreshInstagramTokenResponse>(refreshUrl);
  const refreshedToken = result.payload.access_token?.trim();
  const expiresIn = result.payload.expires_in;

  if (
    !result.ok ||
    !refreshedToken ||
    !Number.isFinite(expiresIn) ||
    !expiresIn
  ) {
    throw createInstagramGraphError(result.payload.error, result.status);
  }

  return {
    accessToken: refreshedToken,
    expiresIn,
    tokenType: result.payload.token_type?.trim() || "bearer",
  };
}

async function fetchInstagramLoginMedia({
  accessToken,
  apiVersion,
  limit,
  userId,
}: FetchInstagramMediaInput) {
  const graphUrl = new URL(
    `https://graph.instagram.com/${apiVersion}/${encodeURIComponent(userId)}/media`,
  );
  setMediaQuery(graphUrl, accessToken, limit);

  return fetchGraphJson<InstagramMediaResponse>(graphUrl);
}

async function fetchFacebookInstagramMedia({
  accessToken,
  apiVersion,
  limit,
  userId,
}: FetchInstagramMediaInput) {
  const graphUrl = new URL(
    `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(userId)}/media`,
  );
  setMediaQuery(graphUrl, accessToken, limit);

  return fetchGraphJson<InstagramMediaResponse>(graphUrl);
}

function setMediaQuery(url: URL, accessToken: string, limit: number) {
  url.searchParams.set("access_token", accessToken);
  url.searchParams.set("fields", mediaFields);
  url.searchParams.set("limit", String(limit));
}

async function resolveInstagramBusinessUser({
  accessToken,
  apiVersion,
  configuredId,
}: {
  accessToken: string;
  apiVersion: string;
  configuredId: string;
}): Promise<ResolveInstagramUserResult> {
  const pageAccountResult = await fetchInstagramAccountFromPage({
    accessToken,
    apiVersion,
    pageId: configuredId,
  });
  const pageInstagramUserId =
    pageAccountResult.payload.instagram_business_account?.id;

  if (pageAccountResult.ok && pageInstagramUserId) {
    return {
      ok: true,
      userId: pageInstagramUserId,
    };
  }

  const accountsResult = await fetchInstagramAccounts({
    accessToken,
    apiVersion,
  });
  const accountInstagramUserId = accountsResult.payload.data?.find((page) =>
    Boolean(page.instagram_business_account?.id),
  )?.instagram_business_account?.id;

  if (accountsResult.ok && accountInstagramUserId) {
    return {
      ok: true,
      userId: accountInstagramUserId,
    };
  }

  return {
    ok: false,
    payload: accountsResult.ok
      ? {
          error: {
            message:
              "Instagram Business Account could not be resolved from the configured ID or /me/accounts.",
          },
        }
      : accountsResult.payload,
  };
}

async function fetchInstagramAccountFromPage({
  accessToken,
  apiVersion,
  pageId,
}: {
  accessToken: string;
  apiVersion: string;
  pageId: string;
}) {
  const graphUrl = new URL(
    `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(pageId)}`,
  );
  graphUrl.searchParams.set("access_token", accessToken);
  graphUrl.searchParams.set(
    "fields",
    "instagram_business_account{id,username}",
  );

  return fetchGraphJson<InstagramAccountResponse>(graphUrl);
}

async function fetchInstagramAccounts({
  accessToken,
  apiVersion,
}: {
  accessToken: string;
  apiVersion: string;
}) {
  const graphUrl = new URL(
    `https://graph.facebook.com/${apiVersion}/me/accounts`,
  );
  graphUrl.searchParams.set("access_token", accessToken);
  graphUrl.searchParams.set(
    "fields",
    "id,name,instagram_business_account{id,username}",
  );
  graphUrl.searchParams.set("limit", "25");

  return fetchGraphJson<InstagramAccountsResponse>(graphUrl);
}

async function fetchGraphJson<TPayload>(
  url: URL,
): Promise<GraphFetchResult<TPayload>> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
  });
  const payload = (await response.json().catch(() => ({}))) as TPayload;

  return {
    ok: response.ok,
    payload,
    status: response.status,
  };
}

function normalizeMediaResponse(payload: InstagramMediaResponse) {
  return (payload.data ?? []).map(normalizeMediaRow);
}

function normalizeMediaRow(row: InstagramMediaRow): InstagramMediaItem {
  const childImage = getFirstChildImage(row);

  return {
    caption: row.caption ?? null,
    id: row.id,
    mediaType: row.media_type ?? "UNKNOWN",
    mediaUrl: row.media_url ?? null,
    permalink: row.permalink ?? null,
    thumbnailUrl: row.thumbnail_url ?? row.media_url ?? childImage,
    timestamp: row.timestamp ?? null,
    username: row.username ?? null,
  };
}

function getFirstChildImage(row: InstagramMediaRow) {
  return (
    row.children?.data
      ?.map((child) => child.thumbnail_url ?? child.media_url ?? null)
      .find((src): src is string => Boolean(src)) ?? null
  );
}

function isPageMediaEdgeError(payload: InstagramMediaResponse) {
  return (payload.error?.message ?? "").includes("nonexisting field (media)");
}

function createInstagramGraphError(
  payload: InstagramGraphErrorPayload | undefined,
  status: number,
) {
  return new InstagramGraphError(
    payload?.message ?? "Instagram Graph API request failed.",
    {
      code: payload?.code,
      status,
    },
  );
}
