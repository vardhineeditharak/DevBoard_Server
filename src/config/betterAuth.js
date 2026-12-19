import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { toNodeHandler } from 'better-auth/node';
import { dash, sentinel } from '@better-auth/infra';

let cachedAuth = null;
let cachedHandler = null;
let ephemeralSecret = null;

function resolveBetterAuthSecret() {
  if (process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_SECRET.length >= 16) {
    return process.env.BETTER_AUTH_SECRET;
  }
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('BETTER_AUTH_SECRET environment variable must be set in production (minimum 16 characters)');
  }
  if (!ephemeralSecret) {
    console.warn(
      'Generating ephemeral BETTER_AUTH_SECRET for this process. Set BETTER_AUTH_SECRET in your environment for horizontal scalability.'
    );
    ephemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralSecret;
}

function getTrustedOrigins(baseURL) {
  const origins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (baseURL && !origins.includes(baseURL)) {
    origins.push(baseURL);
  }
  return origins;
}

function getSocialProviders() {
  const providers = {};
  if (process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    providers.google = {
      clientId: process.env.GOOGLE_CLIENT_ID.trim(),
      clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    };
  }
  if (process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()) {
    providers.github = {
      clientId: process.env.GITHUB_CLIENT_ID.trim(),
      clientSecret: process.env.GITHUB_CLIENT_SECRET.trim(),
    };
  }
  return providers;
}

/**
 * Lazily creates and caches the Better Auth instance bound to the active
 * Mongoose connection's native MongoDB driver client/db so we share a single pool.
 * Uses prefixed `ba_*` collections to stay isolated from DevBoard's Mongoose models.
 */
export function getBetterAuth() {
  if (cachedAuth) return cachedAuth;
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return null;
  }

  const db = mongoose.connection.db;
  const client = mongoose.connection.getClient();
  const infraApiKey = process.env.BETTER_AUTH_API_KEY?.trim() || undefined;
  const baseURL = (process.env.BETTER_AUTH_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');
  const isHttps = baseURL.startsWith('https://') || (process.env.NODE_ENV === 'production' && !baseURL.startsWith('http://localhost'));

  cachedAuth = betterAuth({
    secret: resolveBetterAuthSecret(),
    baseURL,
    basePath: '/api/auth',
    trustedOrigins: getTrustedOrigins(baseURL),
    database: mongodbAdapter(db, {
      client,
      usePlural: false,
    }),
    user: {
      modelName: 'ba_user',
    },
    session: {
      modelName: 'ba_session',
    },
    account: {
      modelName: 'ba_account',
      storeStateStrategy: 'database',
    },
    verification: {
      modelName: 'ba_verification',
    },
    advanced: {
      useSecureCookies: isHttps,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? 'none' : 'lax',
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    socialProviders: getSocialProviders(),
    plugins: [
      dash({
        apiKey: infraApiKey,
        activityTracking: {
          enabled: true,
        },
      }),
      sentinel({
        apiKey: infraApiKey,
        security: {
          credentialStuffing: {
            enabled: true,
            thresholds: { challenge: 3, block: 5 },
          },
          botBlocking: { action: 'challenge' },
        },
      }),
    ],
  });

  cachedHandler = toNodeHandler(cachedAuth);
  return cachedAuth;
}

export function getBetterAuthHandler() {
  if (!cachedHandler) {
    getBetterAuth();
  }
  return cachedHandler;
}

export function resetBetterAuthCache() {
  cachedAuth = null;
  cachedHandler = null;
}

export function getConfiguredSocialProviders() {
  return {
    google: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
    ),
    github: Boolean(
      process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
    ),
  };
}

export function getBetterAuthInfraStatus() {
  return {
    mounted: true,
    basePath: '/api/auth',
    configured: Boolean(process.env.BETTER_AUTH_API_KEY?.trim()),
    plugins: ['dash', 'sentinel'],
    providers: getConfiguredSocialProviders(),
  };
}
