import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { GitHubRepository } from '../models/GitHubRepository.js';
import { Activity } from '../models/Activity.js';
import { Notification } from '../models/Notification.js';
import { signToken } from '../middleware/auth.js';
import { fromNodeHeaders } from 'better-auth/node';
import {
  getBetterAuth,
  getBetterAuthInfraStatus,
  getConfiguredSocialProviders,
} from '../config/betterAuth.js';
import { parseGitHubRepoInput, fetchRepoMetadata } from '../integrations/github/githubService.js';
import {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  changePasswordSchema,
  deleteAccountSchema,
  onboardingSchema,
} from '../validators/schemas.js';

const STARTER_TEMPLATES = {
  'web-app': {
    name: 'Web Application',
    description: 'Core frontend product, routing, and release checklist',
    color: '#0B6E69',
    tasks: [
      {
        title: 'Finalize responsive app shell and navigation',
        status: 'in-progress',
        priority: 'high',
        labels: ['ui', 'feature'],
        subtasks: [
          { title: 'Verify mobile drawer breakpoints', completed: false },
          { title: 'Check keyboard focus order', completed: false },
        ],
      },
      {
        title: 'Configure error boundaries and loading fallbacks',
        status: 'todo',
        priority: 'medium',
        labels: ['perf', 'ui'],
        subtasks: [],
      },
      {
        title: 'Set up production CSP and security headers',
        status: 'todo',
        priority: 'high',
        labels: ['security'],
        subtasks: [],
      },
    ],
  },
  'api-service': {
    name: 'API Service',
    description: 'Backend REST endpoints, validation, and observability',
    color: '#434C5C',
    tasks: [
      {
        title: 'Add Zod request validation on all mutating routes',
        status: 'in-progress',
        priority: 'high',
        labels: ['api', 'security'],
        subtasks: [
          { title: 'Audit POST and PATCH payloads', completed: false },
        ],
      },
      {
        title: 'Expose database readiness health endpoint',
        status: 'todo',
        priority: 'medium',
        labels: ['api', 'infra'],
        subtasks: [],
      },
      {
        title: 'Write integration test suite for auth and RBAC',
        status: 'todo',
        priority: 'high',
        labels: ['testing', 'security'],
        subtasks: [],
      },
    ],
  },
  'design-system': {
    name: 'Design System',
    description: 'Shared color tokens, typography scale, and reusable controls',
    color: '#9A5B0A',
    tasks: [
      {
        title: 'Define light and dark semantic color tokens',
        status: 'in-progress',
        priority: 'high',
        labels: ['ui', 'docs'],
        subtasks: [
          { title: 'Verify WCAG AA text contrast', completed: false },
        ],
      },
      {
        title: 'Document button, input, and modal spacing rules',
        status: 'todo',
        priority: 'medium',
        labels: ['docs', 'ui'],
        subtasks: [],
      },
      {
        title: 'Audit empty and error states across views',
        status: 'todo',
        priority: 'low',
        labels: ['ui'],
        subtasks: [],
      },
    ],
  },
};

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    roleTitle: user.roleTitle,
    onboardingCompleted: user.onboardingCompleted !== false,
  };
}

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
      onboardingCompleted: false,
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
      message: `Created ${workspace.name}`,
    });

    const token = signToken(user._id);
    setAuthCookie(res, token);
    res.status(201).json({
      success: true,
      token,
      user: serializeUser(user),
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
      onboardingCompleted: true,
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
        color: '#0B6E69',
        createdBy: user._id,
      },
      {
        name: 'Node.js',
        description: 'Node.js JavaScript runtime and core modules.',
        workspaceId: workspace._id,
        status: 'active',
        repoFullName: 'nodejs/node',
        color: '#434C5C',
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
      user: serializeUser(user),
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
      user: serializeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res) {
  try {
    const betterAuth = getBetterAuth();
    if (betterAuth) {
      await betterAuth.api.signOut({ headers: fromNodeHeaders(req.headers) });
    }
  } catch {
    // Ignore when no Better Auth session cookie is active
  }
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('devboard_token', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  });
  res.json({ success: true, message: 'Logged out successfully' });
}

export async function getSocialProvidersStatus(req, res) {
  res.json({
    success: true,
    data: getConfiguredSocialProviders(),
  });
}

export async function getMe(req, res) {
  res.json({
    success: true,
    user: serializeUser(req.user),
  });
}

export async function getInfraStatus(req, res) {
  res.json({
    success: true,
    data: getBetterAuthInfraStatus(),
  });
}

export async function completeOnboarding(req, res, next) {
  try {
    const data = onboardingSchema.parse(req.body || {});
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (data.skip) {
      user.onboardingCompleted = true;
      await user.save();
      return res.json({
        success: true,
        user: serializeUser(user),
      });
    }

    if (data.name !== undefined) user.name = data.name;
    if (data.roleTitle !== undefined) user.roleTitle = data.roleTitle;
    if (data.avatar !== undefined) user.avatar = data.avatar;

    // Locate or create the user's primary owned workspace
    let workspace = await Workspace.findOne({ owner: user._id }).sort('createdAt');
    if (!workspace) {
      workspace = await Workspace.create({
        name: data.workspaceName || `${user.name.split(' ')[0]}'s Workspace`,
        description: data.workspaceDescription || 'Primary engineering workspace',
        owner: user._id,
        members: [{ user: user._id, role: 'owner' }],
      });
    } else if (data.workspaceName || data.workspaceDescription !== undefined) {
      if (data.workspaceName) workspace.name = data.workspaceName;
      if (data.workspaceDescription !== undefined) {
        workspace.description = data.workspaceDescription;
      }
      await workspace.save();
    }

    let createdProject = null;
    let githubWarning = null;

    // Optional starter project template
    if (data.template && data.template !== 'blank') {
      const tpl = STARTER_TEMPLATES[data.template];
      if (tpl) {
        createdProject = await Project.create({
          name: tpl.name,
          description: tpl.description,
          workspaceId: workspace._id,
          status: 'active',
          color: tpl.color,
          createdBy: user._id,
        });
        await Task.insertMany(
          tpl.tasks.map((task, idx) => ({
            ...task,
            projectId: createdProject._id,
            workspaceId: workspace._id,
            assigneeId: user._id,
            order: idx,
            createdBy: user._id,
          }))
        );
        await Activity.create({
          workspaceId: workspace._id,
          projectId: createdProject._id,
          userId: user._id,
          type: 'project_created',
          message: `Created starter project: ${createdProject.name}`,
        });
      }
    }

    // Optional GitHub repo import (best-effort; never blocks onboarding completion)
    if (data.repoUrl && data.repoUrl.trim()) {
      const parsed = parseGitHubRepoInput(data.repoUrl.trim());
      if (!parsed) {
        githubWarning = 'GitHub link format was not recognized; you can import it later from GitHub.';
      } else {
        try {
          const meta = await fetchRepoMetadata(parsed.owner, parsed.repo);
          const existingRepo = await GitHubRepository.findOne({
            workspaceId: workspace._id,
            fullName: meta.fullName,
          });
          if (!existingRepo) {
            const targetProject =
              createdProject ||
              (await Project.create({
                name: meta.repo,
                description: meta.description || `Imported from ${meta.fullName}`,
                workspaceId: workspace._id,
                status: 'active',
                repoFullName: meta.fullName,
                color: '#0B6E69',
                createdBy: user._id,
              }));
            if (!targetProject.repoFullName) {
              targetProject.repoFullName = meta.fullName;
              await targetProject.save();
            }
            createdProject = targetProject;
            await GitHubRepository.create({
              ...meta,
              projectId: targetProject._id,
              workspaceId: workspace._id,
              syncedAt: new Date(),
            });
            await Activity.create({
              workspaceId: workspace._id,
              projectId: targetProject._id,
              userId: user._id,
              type: 'github_import',
              message: `Imported repository: ${meta.fullName}`,
            });
          }
        } catch {
          githubWarning = 'Could not reach GitHub right now; you can import the repo after setup.';
        }
      }
    }

    user.onboardingCompleted = true;
    await user.save();

    res.json({
      success: true,
      user: serializeUser(user),
      workspace,
      project: createdProject,
      githubWarning,
    });
  } catch (err) {
    next(err);
  }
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
      { returnDocument: 'after' }
    );
    res.json({
      success: true,
      user: serializeUser(updated),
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
      Notification.deleteMany({ $or: [{ recipientId: user._id }, { workspaceId: { $in: ownedIds } }] }),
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
