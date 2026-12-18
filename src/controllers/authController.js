import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Activity } from '../models/Activity.js';
import { signToken } from '../middleware/auth.js';
import { registerSchema, loginSchema, updateProfileSchema } from '../validators/schemas.js';

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('devboard_token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export async function register(req, res, next) {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    const passwordHash = await User.hashPassword(data.password);
    const randomSeed = `${data.email.split('@')[0]}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
      avatar: randomSeed,
    });

    // Create a default personal workspace for new users
    const workspace = await Workspace.create({
      name: `${user.name.split(' ')[0]}'s Workspace`,
      description: 'Personal developer workspace',
      owner: user._id,
      members: [{ user: user._id, role: 'owner' }],
    });

    await Activity.create({
      workspaceId: workspace._id,
      userId: user._id,
      type: 'workspace_joined',
      message: `You joined the ${workspace.name} workspace`,
    });

    const token = signToken(user._id);
    setAuthCookie(res, token);
    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        roleTitle: user.roleTitle,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    const user = await User.findOne({ email: data.email }).select('+passwordHash');
    if (!user || !(await user.comparePassword(data.password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const token = signToken(user._id);
    setAuthCookie(res, token);
    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        roleTitle: user.roleTitle,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res) {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('devboard_token', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  });
  res.json({ success: true, message: 'Logged out successfully' });
}

export async function getMe(req, res) {
  res.json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      avatar: req.user.avatar,
      roleTitle: req.user.roleTitle,
    },
  });
}

export async function updateProfile(req, res, next) {
  try {
    const data = updateProfileSchema.parse(req.body);
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.roleTitle !== undefined ? { roleTitle: data.roleTitle } : {}),
        ...(data.avatar !== undefined ? { avatar: data.avatar } : {}),
      },
      { new: true }
    );
    res.json({
      success: true,
      user: {
        id: updated._id,
        name: updated.name,
        email: updated.email,
        avatar: updated.avatar,
        roleTitle: updated.roleTitle,
      },
    });
  } catch (err) {
    next(err);
  }
}
