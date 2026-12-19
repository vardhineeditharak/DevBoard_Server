import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { fromNodeHeaders } from 'better-auth/node';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Activity } from '../models/Activity.js';
import { getBetterAuth } from '../config/betterAuth.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET environment variable must be set (minimum 16 characters)');
  }
  return secret;
}

async function provisionUserFromBetterAuth(baUser) {
  const email = baUser.email.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) return existing;

  const prefix = email.split('@')[0] || 'developer';
  const safeName = (baUser.name?.trim() || prefix).slice(0, 80);
  const displayName = safeName.length >= 2 ? safeName : `${safeName} User`;
  const randomPassword = crypto.randomBytes(32).toString('hex');
  const passwordHash = await User.hashPassword(randomPassword);
  const avatarSeed = `${prefix}-${crypto.randomBytes(3).toString('hex')}`;

  try {
    const user = await User.create({
      name: displayName,
      email,
      passwordHash,
      avatar: avatarSeed,
      onboardingCompleted: false,
    });

    const workspace = await Workspace.create({
      name: `${displayName.split(' ')[0]}'s Workspace`,
      description: 'Personal developer workspace',
      owner: user._id,
      members: [{ user: user._id, role: 'owner' }],
    });

    await Activity.create({
      workspaceId: workspace._id,
      userId: user._id,
      type: 'workspace_joined',
      message: `Created ${workspace.name}`,
    });

    return user;
  } catch (err) {
    if (err?.code === 11000) {
      return User.findOne({ email });
    }
    throw err;
  }
}

export async function protect(req, res, next) {
  try {
    const cookieToken = req.cookies?.devboard_token;
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

    const token = cookieToken || bearerToken;
    if (token) {
      const secret = getJwtSecret();
      const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });

      const user = await User.findById(decoded.id);
      if (!user) {
        return res.status(401).json({ success: false, message: 'User no longer exists' });
      }

      req.user = user;
      return next();
    }

    // Better Auth session bridge (Google / GitHub OAuth or /api/auth/* session)
    const betterAuth = getBetterAuth();
    if (betterAuth) {
      const session = await betterAuth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (session?.user?.email) {
        const user = await provisionUserFromBetterAuth(session.user);
        if (user) {
          req.user = user;
          req.betterAuthSession = session;
          return next();
        }
      }
    }

    return res.status(401).json({ success: false, message: 'Not authorized, missing token' });
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

export function signToken(userId) {
  const secret = getJwtSecret();
  return jwt.sign({ id: userId }, secret, { algorithm: 'HS256', expiresIn: '7d' });
}
