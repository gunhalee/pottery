export type InstagramMediaItem = {
  caption: string | null;
  id: string;
  mediaType: string;
  mediaUrl: string | null;
  permalink: string | null;
  thumbnailUrl: string | null;
  timestamp: string | null;
  username: string | null;
};

export type InstagramCredential = {
  accessToken: string;
  expiresAt: string | null;
  instagramUserId: string;
  nextRefreshAt: string;
  refreshedAt: string | null;
  tokenIssuedAt: string;
  tokenType: string;
};

export type InstagramTokenRefreshSummary = {
  attempted: boolean;
  error?: string;
  expiresAt?: string;
  refreshed: boolean;
};

export type InstagramMediaUpsertSummary = {
  inserted: number;
  unchanged: number;
  updated: number;
};

export type InstagramSyncSummary = InstagramMediaUpsertSummary & {
  instagramUserId: string;
  scanned: number;
  tokenRefresh: InstagramTokenRefreshSummary;
};
