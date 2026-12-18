import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Comment } from '../models/Comment.js';
import { Activity } from '../models/Activity.js';
import { GitHubRepository } from '../models/GitHubRepository.js';

const DEMO_EMAILS = ['john@devboard.dev', 'sarah@devboard.dev', 'alex@devboard.dev'];

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function seed() {
  await connectDB();
  console.log('Seeding DevBoard database...');

  // Clean previous demo data idempotently
  const existingUsers = await User.find({ email: { $in: DEMO_EMAILS } }).select('_id');
  const existingUserIds = existingUsers.map((u) => u._id);

  if (existingUserIds.length > 0) {
    const existingWorkspaces = await Workspace.find({ owner: { $in: existingUserIds } }).select('_id');
    const wsIds = existingWorkspaces.map((w) => w._id);
    const existingTasks = await Task.find({ workspaceId: { $in: wsIds } }).select('_id');
    const taskIds = existingTasks.map((t) => t._id);

    await Promise.all([
      Comment.deleteMany({ taskId: { $in: taskIds } }),
      Task.deleteMany({ workspaceId: { $in: wsIds } }),
      Project.deleteMany({ workspaceId: { $in: wsIds } }),
      GitHubRepository.deleteMany({ workspaceId: { $in: wsIds } }),
      Activity.deleteMany({ workspaceId: { $in: wsIds } }),
      Workspace.deleteMany({ _id: { $in: wsIds } }),
      User.deleteMany({ _id: { $in: existingUserIds } }),
    ]);
  }

  const passwordHash = await User.hashPassword('password123');
  const [john, sarah, alex] = await User.create([
    {
      name: 'John Doe',
      email: 'john@devboard.dev',
      passwordHash,
      roleTitle: 'Staff Engineer',
    },
    {
      name: 'Sarah Chen',
      email: 'sarah@devboard.dev',
      passwordHash,
      roleTitle: 'Frontend Lead',
    },
    {
      name: 'Alex Rivera',
      email: 'alex@devboard.dev',
      passwordHash,
      roleTitle: 'Backend Engineer',
    },
  ]);

  const [coreWs, ossWs] = await Workspace.create([
    {
      name: 'DevBoard Core',
      description: 'Core engineering product & API workspace',
      owner: john._id,
      members: [
        { user: john._id, role: 'owner' },
        { user: sarah._id, role: 'admin' },
        { user: alex._id, role: 'member' },
      ],
    },
    {
      name: 'Open Source Mirrors',
      description: 'Upstream framework tracking and issue triage',
      owner: john._id,
      members: [
        { user: john._id, role: 'owner' },
        { user: sarah._id, role: 'member' },
      ],
    },
  ]);

  const [reactProj, nodeProj, expressProj, viteProj, apiProj] = await Project.create([
    {
      name: 'React',
      description: 'The library for web and native user interfaces.',
      workspaceId: coreWs._id,
      status: 'active',
      repoFullName: 'facebook/react',
      color: '#3B82F6',
      createdBy: john._id,
    },
    {
      name: 'Node.js',
      description: 'Node.js JavaScript runtime and core modules.',
      workspaceId: coreWs._id,
      status: 'active',
      repoFullName: 'nodejs/node',
      color: '#10B981',
      createdBy: john._id,
    },
    {
      name: 'Express',
      description: 'Fast, unopinionated, minimalist web framework for Node.js.',
      workspaceId: coreWs._id,
      status: 'planning',
      repoFullName: 'expressjs/express',
      color: '#6366F1',
      createdBy: alex._id,
    },
    {
      name: 'Vite',
      description: 'Next generation frontend tooling and bundler.',
      workspaceId: ossWs._id,
      status: 'active',
      repoFullName: 'vitejs/vite',
      color: '#0EA5E9',
      createdBy: sarah._id,
    },
    {
      name: 'DevBoard Platform',
      description: 'Internal API gateway, auth middleware, and Kanban telemetry.',
      workspaceId: coreWs._id,
      status: 'active',
      repoFullName: '',
      color: '#F59E0B',
      createdBy: john._id,
    },
  ]);

  await GitHubRepository.create([
    {
      projectId: reactProj._id,
      workspaceId: coreWs._id,
      owner: 'facebook',
      repo: 'react',
      fullName: 'facebook/react',
      description: 'The library for web and native user interfaces.',
      url: 'https://github.com/facebook/react',
      stars: 231400,
      forks: 47200,
      openIssuesCount: 842,
      language: 'JavaScript',
      defaultBranch: 'main',
      syncedAt: daysAgo(0),
    },
    {
      projectId: nodeProj._id,
      workspaceId: coreWs._id,
      owner: 'nodejs',
      repo: 'node',
      fullName: 'nodejs/node',
      description: 'Node.js JavaScript runtime',
      url: 'https://github.com/nodejs/node',
      stars: 109200,
      forks: 30400,
      openIssuesCount: 1200,
      language: 'JavaScript',
      defaultBranch: 'main',
      syncedAt: daysAgo(0),
    },
    {
      projectId: expressProj._id,
      workspaceId: coreWs._id,
      owner: 'expressjs',
      repo: 'express',
      fullName: 'expressjs/express',
      description: 'Fast, unopinionated, minimalist web framework for node.',
      url: 'https://github.com/expressjs/express',
      stars: 66100,
      forks: 17400,
      openIssuesCount: 165,
      language: 'JavaScript',
      defaultBranch: 'master',
      syncedAt: daysAgo(1),
    },
    {
      projectId: viteProj._id,
      workspaceId: ossWs._id,
      owner: 'vitejs',
      repo: 'vite',
      fullName: 'vitejs/vite',
      description: 'Next generation frontend tooling. It is fast!',
      url: 'https://github.com/vitejs/vite',
      stars: 70400,
      forks: 6400,
      openIssuesCount: 510,
      language: 'TypeScript',
      defaultBranch: 'main',
      syncedAt: daysAgo(1),
    },
  ]);

  const taskPayloads = [
    // React tasks
    {
      title: 'Fix mobile Kanban column overflow',
      description: 'Ensure horizontal scroll and touch drag sensors work smoothly below 768px.',
      projectId: reactProj._id,
      workspaceId: coreWs._id,
      assigneeId: sarah._id,
      status: 'in-progress',
      priority: 'high',
      dueDate: daysFromNow(0),
      createdAt: daysAgo(4),
      updatedAt: daysAgo(1),
      createdBy: john._id,
    },
    {
      title: 'Audit Suspense fallback transitions',
      description: 'Prevent layout shift when lazy-loaded GitHub repository tabs mount.',
      projectId: reactProj._id,
      workspaceId: coreWs._id,
      assigneeId: sarah._id,
      status: 'todo',
      priority: 'medium',
      dueDate: daysFromNow(3),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
      createdBy: sarah._id,
    },
    {
      title: 'Implement TanStack Query cache invalidation',
      description: 'Invalidate dashboard stats and project progress immediately after task moves.',
      projectId: reactProj._id,
      workspaceId: coreWs._id,
      assigneeId: john._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(6),
      updatedAt: daysAgo(1),
      createdBy: john._id,
    },
    {
      title: 'Add keyboard shortcut for global search',
      description: 'Pressing "/" focuses the header search bar when not typing in an input.',
      projectId: reactProj._id,
      workspaceId: coreWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'low',
      createdAt: daysAgo(10),
      updatedAt: daysAgo(3),
      createdBy: sarah._id,
    },

    // Node.js tasks
    {
      title: 'Enforce workspace membership on task routes',
      description: 'Verify requester belongs to task.workspaceId before read, update, or comment.',
      projectId: nodeProj._id,
      workspaceId: coreWs._id,
      assigneeId: alex._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(8),
      updatedAt: daysAgo(2),
      createdBy: john._id,
    },
    {
      title: 'Escape regex characters in search queries',
      description: 'Sanitize search query strings before constructing MongoDB $regex filters.',
      projectId: nodeProj._id,
      workspaceId: coreWs._id,
      assigneeId: alex._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(12),
      updatedAt: daysAgo(5),
      createdBy: alex._id,
    },
    {
      title: 'Refactor JWT verification middleware',
      description: 'Centralize token parsing and add unit coverage for expired signatures.',
      projectId: nodeProj._id,
      workspaceId: coreWs._id,
      assigneeId: john._id,
      status: 'review',
      priority: 'medium',
      dueDate: daysFromNow(2),
      createdAt: daysAgo(5),
      updatedAt: daysAgo(1),
      createdBy: john._id,
    },
    {
      title: 'Add rate-limit headers for GitHub proxy',
      description: 'Surface remaining GitHub API quota in response metadata.',
      projectId: nodeProj._id,
      workspaceId: coreWs._id,
      assigneeId: alex._id,
      status: 'todo',
      priority: 'low',
      dueDate: daysFromNow(7),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(3),
      createdBy: john._id,
    },

    // Express tasks
    {
      title: 'Update REST API endpoint documentation',
      description: 'Document query parameters for filtering tasks by projectId, status, and priority.',
      projectId: expressProj._id,
      workspaceId: coreWs._id,
      assigneeId: alex._id,
      status: 'todo',
      priority: 'medium',
      dueDate: daysFromNow(1),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(2),
      createdBy: alex._id,
    },
    {
      title: 'Standardize Zod validation error payloads',
      description: 'Return field paths and readable validation messages on 400 responses.',
      projectId: expressProj._id,
      workspaceId: coreWs._id,
      assigneeId: john._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(15),
      updatedAt: daysAgo(6),
      createdBy: john._id,
    },
    {
      title: 'Cascade-delete comments when removing projects',
      description: 'Ensure orphaned comments and activity logs are cleaned up on workspace/project delete.',
      projectId: expressProj._id,
      workspaceId: coreWs._id,
      assigneeId: alex._id,
      status: 'in-progress',
      priority: 'high',
      dueDate: daysFromNow(2),
      createdAt: daysAgo(4),
      updatedAt: daysAgo(0),
      createdBy: john._id,
    },

    // Vite tasks
    {
      title: 'Configure route-based code splitting',
      description: 'Lazy-load Recharts analytics bundle to reduce initial main chunk size.',
      projectId: viteProj._id,
      workspaceId: ossWs._id,
      assigneeId: sarah._id,
      status: 'todo',
      priority: 'medium',
      dueDate: daysFromNow(5),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
      createdBy: sarah._id,
    },
    {
      title: 'Verify Tailwind v4 production CSS purge',
      description: 'Audit built stylesheet output for unused utility classes.',
      projectId: viteProj._id,
      workspaceId: ossWs._id,
      assigneeId: john._id,
      status: 'done',
      priority: 'low',
      createdAt: daysAgo(20),
      updatedAt: daysAgo(14),
      createdBy: john._id,
    },

    // DevBoard Platform tasks
    {
      title: 'Design graphite-cobalt design tokens',
      description: 'Align dashboard surfaces, hairline borders, and tabular numeric typography.',
      projectId: apiProj._id,
      workspaceId: coreWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(5),
      updatedAt: daysAgo(0),
      createdBy: sarah._id,
    },
    {
      title: 'Implement 7D/30D/90D velocity aggregation',
      description: 'Bucket created and completed tasks by real MongoDB timestamps.',
      projectId: apiProj._id,
      workspaceId: coreWs._id,
      assigneeId: john._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(6),
      updatedAt: daysAgo(0),
      createdBy: john._id,
    },
    {
      title: 'Add duplicate guard for issue-to-task conversion',
      description: 'Prevent importing the same GitHub issue number twice into one project.',
      projectId: apiProj._id,
      workspaceId: coreWs._id,
      assigneeId: alex._id,
      status: 'review',
      priority: 'medium',
      dueDate: daysFromNow(4),
      createdAt: daysAgo(1),
      updatedAt: daysAgo(0),
      createdBy: alex._id,
    },
  ];

  const createdTasks = await Task.create(taskPayloads);

  // Add realistic comments to the first few tasks
  await Comment.create([
    {
      taskId: createdTasks[0]._id,
      userId: sarah._id,
      content: 'Adjusted PointerSensor activation distance to 8px so card taps open details reliably.',
      createdAt: daysAgo(1),
    },
    {
      taskId: createdTasks[0]._id,
      userId: john._id,
      content: 'Looks much smoother on narrow viewports. Ready for final QA check.',
      createdAt: daysAgo(0),
    },
    {
      taskId: createdTasks[6]._id,
      userId: alex._id,
      content: 'Verified 401 and 403 paths with Supertest + mongodb-memory-server.',
      createdAt: daysAgo(1),
    },
    {
      taskId: createdTasks[10]._id,
      userId: john._id,
      content: 'Confirmed both workspace and project deletions purge child comments and GitHub mirrors.',
      createdAt: daysAgo(0),
    },
  ]);

  await Activity.create([
    {
      workspaceId: coreWs._id,
      projectId: reactProj._id,
      userId: john._id,
      type: 'github_import',
      message: 'Imported repository: facebook/react',
      createdAt: daysAgo(4),
    },
    {
      workspaceId: coreWs._id,
      projectId: nodeProj._id,
      userId: john._id,
      type: 'github_import',
      message: 'Imported repository: nodejs/node',
      createdAt: daysAgo(3),
    },
    {
      workspaceId: coreWs._id,
      projectId: apiProj._id,
      userId: sarah._id,
      type: 'task_completed',
      message: 'Task "Design graphite-cobalt design tokens" completed',
      createdAt: daysAgo(1),
    },
    {
      workspaceId: coreWs._id,
      projectId: reactProj._id,
      userId: sarah._id,
      type: 'comment_added',
      message: 'New comment on "Fix mobile Kanban column overflow"',
      createdAt: daysAgo(1),
    },
    {
      workspaceId: coreWs._id,
      projectId: expressProj._id,
      userId: alex._id,
      type: 'project_created',
      message: 'Created new project: Express',
      createdAt: daysAgo(2),
    },
    {
      workspaceId: ossWs._id,
      projectId: viteProj._id,
      userId: sarah._id,
      type: 'github_import',
      message: 'Imported repository: vitejs/vite',
      createdAt: daysAgo(1),
    },
    {
      workspaceId: coreWs._id,
      userId: john._id,
      type: 'workspace_joined',
      message: 'Sarah Chen and Alex Rivera joined DevBoard Core',
      createdAt: daysAgo(5),
    },
  ]);

  console.log('Seed complete!');
  console.log('Demo accounts (password: password123):');
  console.log('  - john@devboard.dev');
  console.log('  - sarah@devboard.dev');
  console.log('  - alex@devboard.dev');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
