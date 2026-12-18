import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET environment variable must be set (minimum 16 characters)');
  }
  return secret;
}

export async function protect(req, res, next) {
  try {
    const cookieToken = req.cookies?.devboard_token;
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

    const token = cookieToken || bearerToken;
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized, missing token' });
    }

    const secret = getJwtSecret();
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User no longer exists' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

export function signToken(userId) {
  const secret = getJwtSecret();
  return jwt.sign({ id: userId }, secret, { algorithm: 'HS256', expiresIn: '7d' });
}
