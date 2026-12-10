import { env } from '../config/env';
import { OAuthProviderId } from '@kore-base/shared';

export interface OAuthUserProfile {
  provider: OAuthProviderId;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}

export function isOAuthProviderConfigured(provider: OAuthProviderId): boolean {
  if (provider === 'google') {
    return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  }
  return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
}

export function buildOAuthAuthorizationUrl(params: {
  provider: OAuthProviderId;
  state: string;
  codeChallenge: string;
}): string {
  if (params.provider === 'google') {
    const query = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      response_type: 'code',
      scope: 'openid email profile',
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
  }

  const query = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: env.GITHUB_REDIRECT_URI,
    scope: 'read:user user:email',
    state: params.state,
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
  });
  return `https://github.com/login/oauth/authorize?${query.toString()}`;
}

export async function exchangeOAuthCodeForProfile(params: {
  provider: OAuthProviderId;
  code: string;
  codeVerifier: string;
}): Promise<OAuthUserProfile> {
  if (params.provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
        code: params.code,
        code_verifier: params.codeVerifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok) {
      throw new Error('Google OAuth token exchange failed');
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new Error('Missing Google access token');
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!profileRes.ok) {
      throw new Error('Failed to fetch Google userinfo');
    }
    const profile = (await profileRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!profile.email || profile.email_verified !== true) {
      throw new Error('Google account email is missing or not verified');
    }
    return {
      provider: 'google',
      email: profile.email.trim().toLowerCase(),
      emailVerified: true,
      name: (profile.name || profile.email.split('@')[0]).trim().slice(0, 120),
      avatarUrl: typeof profile.picture === 'string' ? profile.picture : null,
    };
  }

  // GitHub OAuth 2.0 + PKCE
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: env.GITHUB_REDIRECT_URI,
      code: params.code,
      code_verifier: params.codeVerifier,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!tokenRes.ok) {
    throw new Error('GitHub OAuth token exchange failed');
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Missing GitHub access token');
  }

  const ghHeaders = {
    Authorization: `Bearer ${tokenJson.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'kore-base-oauth',
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch('https://api.github.com/user', { headers: ghHeaders, signal: AbortSignal.timeout(10000) }),
    fetch('https://api.github.com/user/emails', {
      headers: ghHeaders,
      signal: AbortSignal.timeout(10000),
    }),
  ]);
  if (!userRes.ok || !emailsRes.ok) {
    throw new Error('Failed to fetch GitHub profile or emails');
  }

  const ghUser = (await userRes.json()) as { name?: string; login?: string; avatar_url?: string };
  const ghEmails = (await emailsRes.json()) as Array<{
    email: string;
    primary: boolean;
    verified: boolean;
  }>;
  const primaryVerified =
    ghEmails.find((e) => e.primary && e.verified) || ghEmails.find((e) => e.verified);

  if (!primaryVerified?.email) {
    throw new Error('GitHub account has no verified email address');
  }

  return {
    provider: 'github',
    email: primaryVerified.email.trim().toLowerCase(),
    emailVerified: true,
    name: (ghUser.name || ghUser.login || primaryVerified.email.split('@')[0]).trim().slice(0, 120),
    avatarUrl: typeof ghUser.avatar_url === 'string' ? ghUser.avatar_url : null,
  };
}
