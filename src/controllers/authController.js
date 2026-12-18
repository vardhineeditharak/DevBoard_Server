import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { GitHubRepository } from '../models/GitHubRepository.js';
import { Activity } from '../models/Activity.js';
import { signToken } from '../middleware/auth.js';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from '../validators/schemas.js';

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
      ...(data.roleTitle ? { roleTitle: data.roleTitle } : {}),
    });

    // Create a default personal workspace for new users
    const workspace = await Workspace.create({
      name: data.workspaceName || `${user.name.split(' ')[0]}'s Workspace`,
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

async function ensureDemoAccount() {
  let user = await User.findOne({ email: 'john@devboard.dev' }).select('+passwordHash');
  if (!user) {
    const passwordHash = await User.hashPassword('password123');
    user = await User.create({
      name: 'John Doe',
      email: 'john@devboard.dev',
      passwordHash,
      roleTitle: 'Staff Engineer',
    });

    const workspace = await Workspace.create({
      name: 'DevBoard Core',
      description: 'Core engineering product & API workspace',
      owner: user._id,
      members: [{ user: user._id, role: 'owner' }],
    });

    const [reactProj, nodeProj] = await Project.create([
      {
        name: 'React',
        description: 'The library for web and native user interfaces.',
        workspaceId: workspace._id,
        status: 'active',
        repoFullName: 'facebook/react',
        color: '#3B82F6',
        createdBy: user._id,
      },
      {
        name: 'Node.js',
        description: 'Node.js JavaScript runtime and core modules.',
        workspaceId: workspace._id,
        status: 'active',
        repoFullName: 'nodejs/node',
        color: '#10B981',
        createdBy: user._id,
      },
    ]);

    await Task.create([
      {
        title: 'Fix mobile Kanban column overflow',
        description: 'Ensure horizontal scroll and touch drag sensors work smoothly.',
        projectId: reactProj._id,
        workspaceId: workspace._id,
        assigneeId: user._id,
        status: 'in-progress',
        priority: 'high',
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        createdBy: user._id,
      },
      {
        title: 'Refactor JWT verification middleware',
        description: 'Centralize token parsing and add unit coverage.',
        projectId: nodeProj._id,
        workspaceId: workspace._id,
        assigneeId: user._id,
        status: 'todo',
        priority: 'medium',
        createdBy: user._id,
      },
      {
        title: 'Implement API caching',
        description: 'Cache GitHub repository metadata in MongoDB.',
        projectId: reactProj._id,
        workspaceId: workspace._id,
        assigneeId: user._id,
        status: 'done',
        priority: 'medium',
        createdBy: user._id,
      },
    ]);

    await Activity.create({
      workspaceId: workspace._id,
      projectId: reactProj._id,
      userId: user._id,
      type: 'workspace_joined',
      message: 'Initialized DevBoard Core demo workspace',
    });
  }
  return user;
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    let user = await User.findOne({ email: data.email }).select('+passwordHash');

    if (
      !user &&
      process.env.ENABLE_DEMO_LOGIN !== 'false' &&
      data.email === 'john@devboard.dev' &&
      data.password === 'password123'
    ) {
      user = await ensureDemoAccount();
    }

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

export async function demoLogin(req, res, next) {
  try {
    if (process.env.ENABLE_DEMO_LOGIN === 'false') {
      return res.status(403).json({ success: false, message: 'Demo login is disabled' });
    }

    const user = await ensureDemoAccount();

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

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    const { password } = deleteAccountSchema.parse(req.body);
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Incorrect password' });
    }

    const ownedWorkspaces = await Workspace.find({ owner: user._id }).select('_id');
    const ownedIds = ownedWorkspaces.map((w) => w._id);
    const ownedTasks = await Task.find({ workspaceId: { $in: ownedIds } }).select('_id');
    const ownedTaskIds = ownedTasks.map((t) => t._id);

    await Promise.all([
      Comment.deleteMany({ taskId: { $in: ownedTaskIds } }),
      Task.deleteMany({ workspaceId: { $in: ownedIds } }),
      Project.deleteMany({ workspaceId: { $in: ownedIds } }),
      GitHubRepository.deleteMany({ workspaceId: { $in: ownedIds } }),
      Activity.deleteMany({ workspaceId: { $in: ownedIds } }),
      Workspace.deleteMany({ _id: { $in: ownedIds } }),
      Workspace.updateMany(
        { 'members.user': user._id },
        { $pull: { members: { user: user._id } } }
      ),
      User.deleteOne({ _id: user._id }),
    ]);

    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie('devboard_token', {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
    });

    res.json({ success: true, message: 'Account deleted permanently' });
  } catch (err) {
    next(err);
  }
}
