import "server-only";

const defaultApiVersion = "v24.0";
const defaultSyncLimit = 36;
const maximumSyncLimit = 100;

export function getInstagramApiVersion() {
  return (
    process.env.INSTAGRAM_API_VERSION?.trim() || defaultApiVersion
  ).replace(/^\/+|\/+$/g, "");
}

export function getInstagramBootstrapCredential() {
  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  const instagramUserId = process.env.INSTAGRAM_USER_ID?.trim();

  if (!accessToken || !instagramUserId) {
    return null;
  }

  return {
    accessToken,
    instagramUserId,
  };
}

export function getInstagramSyncLimit() {
  const parsed = Number(process.env.INSTAGRAM_SYNC_LIMIT);

  if (!Number.isFinite(parsed)) {
    return defaultSyncLimit;
  }

  return Math.min(
    maximumSyncLimit,
    Math.max(1, Math.floor(parsed)),
  );
}

export function normalizeInstagramLimit(
  value: string | null,
  fallback = defaultSyncLimit,
) {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(
    maximumSyncLimit,
    Math.max(1, Math.floor(parsed)),
  );
}
