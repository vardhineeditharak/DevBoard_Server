import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Activity } from '../models/Activity.js';
import { signToken } from '../middleware/auth.js';
import { registerSchema, loginSchema, updateProfileSchema } from '../validators/schemas.js';

export async function register(req, res, next) {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: data.email });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    const passwordHash = await User.hashPassword(data.password);
    const user = await User.create({
      name: data.name,
      email: data.email,
      passwordHash,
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
