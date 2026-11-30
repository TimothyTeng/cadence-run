/**
 * Spotify login: Authorization Code + PKCE (no client secret on the phone).
 * Tokens live in the device keychain via expo-secure-store.
 */
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { create } from 'zustand';

WebBrowser.maybeCompleteAuthSession();

export const SPOTIFY_CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '';

export const discovery: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.spotify.com/authorize',
  tokenEndpoint: 'https://accounts.spotify.com/api/token',
};

export const SCOPES = [
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
  'user-library-read',
  'user-library-modify',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
];

/** Must match a Redirect URI registered in the Spotify developer dashboard. */
export const redirectUri = AuthSession.makeRedirectUri({ scheme: 'cadencerun', path: 'callback' });

const KEY = 'spotify_tokens';

type Tokens = { accessToken: string; refreshToken: string | null; expiresAt: number };

type AuthState = {
  ready: boolean;
  connected: boolean;
  tokens: Tokens | null;
  init: () => Promise<void>;
  save: (t: Tokens) => Promise<void>;
  signOut: () => Promise<void>;
};

export const useSpotifyAuth = create<AuthState>((set) => ({
  ready: false,
  connected: false,
  tokens: null,
  init: async () => {
    const raw = await SecureStore.getItemAsync(KEY);
    const tokens = raw ? (JSON.parse(raw) as Tokens) : null;
    set({ ready: true, tokens, connected: !!tokens });
  },
  save: async (tokens) => {
    await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
    set({ tokens, connected: true });
  },
  signOut: async () => {
    await SecureStore.deleteItemAsync(KEY);
    set({ tokens: null, connected: false });
  },
}));

function fromResponse(r: AuthSession.TokenResponse, previousRefresh: string | null): Tokens {
  return {
    accessToken: r.accessToken,
    // Spotify may omit a new refresh token; keep the old one then.
    refreshToken: r.refreshToken ?? previousRefresh,
    expiresAt: Date.now() + (r.expiresIn ?? 3600) * 1000,
  };
}

let refreshing: Promise<string | null> | null = null;

/** A valid access token, refreshing it if it expires within a minute. Null if signed out. */
export async function getAccessToken(force = false): Promise<string | null> {
  const { tokens, save, signOut } = useSpotifyAuth.getState();
  if (!tokens) return null;
  if (!force && tokens.expiresAt - Date.now() > 60_000) return tokens.accessToken;
  if (!tokens.refreshToken) {
    await signOut();
    return null;
  }
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const r = await AuthSession.refreshAsync(
          { clientId: SPOTIFY_CLIENT_ID, refreshToken: tokens.refreshToken! },
          discovery,
        );
        const next = fromResponse(r, tokens.refreshToken);
        await save(next);
        return next.accessToken;
      } catch (e) {
        // invalid_grant: refresh token revoked or older than 6 months → sign in again.
        if (String(e).includes('invalid_grant')) await signOut();
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

/** Hook for the "Connect Spotify" button. */
export function useSpotifyLogin() {
  const [error, setError] = useState<string | null>(null);
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: SPOTIFY_CLIENT_ID,
      scopes: SCOPES,
      redirectUri,
      usePKCE: true,
      responseType: AuthSession.ResponseType.Code,
    },
    discovery,
  );

  const responseError = response?.type === 'error' ? (response.error?.message ?? 'Spotify sign-in failed') : null;

  useEffect(() => {
    if (response?.type !== 'success' || !request?.codeVerifier) return;
    AuthSession.exchangeCodeAsync(
      {
        clientId: SPOTIFY_CLIENT_ID,
        code: response.params.code,
        redirectUri,
        extraParams: { code_verifier: request.codeVerifier },
      },
      discovery,
    )
      .then((r) => useSpotifyAuth.getState().save(fromResponse(r, null)))
      .catch((e) => setError(String(e)));
  }, [response, request]);

  return {
    canLogin: !!request && !!SPOTIFY_CLIENT_ID,
    missingClientId: !SPOTIFY_CLIENT_ID,
    login: () => {
      setError(null);
      return promptAsync();
    },
    error: error ?? responseError,
  };
}
