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
import { fetchRepoMetadata } from '../integrations/github/githubService.js';

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function safeRepoMeta(owner, repo, fallback) {
  try {
    return await fetchRepoMetadata(owner, repo);
  } catch {
    return {
      owner,
      repo,
      fullName: `${owner}/${repo}`,
      url: `https://github.com/${owner}/${repo}`,
      defaultBranch: 'main',
      ...fallback,
    };
  }
}

async function seed() {
  await connectDB();
  console.log('Wiping entire DevBoard database...');

  await Promise.all([
    Comment.deleteMany({}),
    Task.deleteMany({}),
    GitHubRepository.deleteMany({}),
    Activity.deleteMany({}),
    Project.deleteMany({}),
    Workspace.deleteMany({}),
    User.deleteMany({}),
  ]);

  console.log('Seeding software company demo data...');

  const passwordHash = await User.hashPassword('password123');
  const [john, sarah, alex, priya] = await User.create([
    {
      name: 'John Doe',
      email: 'john@devboard.dev',
      passwordHash,
      avatar: 'john-northstar-vp',
      roleTitle: 'VP of Engineering',
    },
    {
      name: 'Sarah Chen',
      email: 'sarah@devboard.dev',
      passwordHash,
      avatar: 'sarah-frontend-arch',
      roleTitle: 'Frontend Architect',
    },
    {
      name: 'Alex Rivera',
      email: 'alex@devboard.dev',
      passwordHash,
      avatar: 'alex-backend-staff',
      roleTitle: 'Staff Backend Engineer',
    },
    {
      name: 'Priya Nair',
      email: 'priya@devboard.dev',
      passwordHash,
      avatar: 'priya-devops-lead',
      roleTitle: 'DevOps & Release Lead',
    },
  ]);

  const [platformWs, toolingWs] = await Workspace.create([
    {
      name: 'Northstar Platform',
      description: 'Core web platform, design system, and data layer',
      owner: john._id,
      members: [
        { user: john._id, role: 'owner' },
        { user: sarah._id, role: 'admin' },
        { user: alex._id, role: 'maintainer' },
        { user: priya._id, role: 'developer' },
      ],
    },
    {
      name: 'Developer Tooling',
      description: 'Build pipeline, state management, and DX infrastructure',
      owner: john._id,
      members: [
        { user: john._id, role: 'owner' },
        { user: priya._id, role: 'admin' },
        { user: sarah._id, role: 'developer' },
        { user: alex._id, role: 'viewer' },
      ],
    },
  ]);

  // Fetch live metadata from GitHub for public repos that have active issues & PRs
  const [nextMeta, tailwindMeta, prismaMeta, viteMeta, queryMeta] = await Promise.all([
    safeRepoMeta('vercel', 'next.js', {
      description: 'The React Framework for the Web',
      stars: 130000,
      forks: 28000,
      openIssuesCount: 2800,
      language: 'JavaScript',
      defaultBranch: 'canary',
    }),
    safeRepoMeta('tailwindlabs', 'tailwindcss', {
      description: 'A utility-first CSS framework for rapid UI development.',
      stars: 86000,
      forks: 4400,
      openIssuesCount: 95,
      language: 'TypeScript',
      defaultBranch: 'main',
    }),
    safeRepoMeta('prisma', 'prisma', {
      description: 'Next-generation ORM for Node.js & TypeScript',
      stars: 41500,
      forks: 1700,
      openIssuesCount: 2400,
      language: 'TypeScript',
      defaultBranch: 'main',
    }),
    safeRepoMeta('vitejs', 'vite', {
      description: 'Next generation frontend tooling. It is fast!',
      stars: 72000,
      forks: 6600,
      openIssuesCount: 520,
      language: 'TypeScript',
      defaultBranch: 'main',
    }),
    safeRepoMeta('TanStack', 'query', {
      description: 'Powerful asynchronous state management for TS/JS, React, Solid, Vue, Svelte',
      stars: 44000,
      forks: 3100,
      openIssuesCount: 140,
      language: 'TypeScript',
      defaultBranch: 'main',
    }),
  ]);

  const [nextProj, tailwindProj, prismaProj, viteProj, queryProj] = await Project.create([
    {
      name: 'Next.js Web App',
      description: nextMeta.description,
      workspaceId: platformWs._id,
      status: 'active',
      repoFullName: nextMeta.fullName,
      color: '#3B82F6',
      createdBy: john._id,
    },
    {
      name: 'Tailwind Design System',
      description: tailwindMeta.description,
      workspaceId: platformWs._id,
      status: 'active',
      repoFullName: tailwindMeta.fullName,
      color: '#0EA5E9',
      createdBy: sarah._id,
    },
    {
      name: 'Prisma Data Layer',
      description: prismaMeta.description,
      workspaceId: platformWs._id,
      status: 'planning',
      repoFullName: prismaMeta.fullName,
      color: '#10B981',
      createdBy: alex._id,
    },
    {
      name: 'Vite Build Pipeline',
      description: viteMeta.description,
      workspaceId: toolingWs._id,
      status: 'active',
      repoFullName: viteMeta.fullName,
      color: '#6366F1',
      createdBy: priya._id,
    },
    {
      name: 'TanStack Data Sync',
      description: queryMeta.description,
      workspaceId: toolingWs._id,
      status: 'active',
      repoFullName: queryMeta.fullName,
      color: '#F59E0B',
      createdBy: sarah._id,
    },
  ]);

  await GitHubRepository.create([
    { ...nextMeta, projectId: nextProj._id, workspaceId: platformWs._id, syncedAt: daysAgo(0) },
    { ...tailwindMeta, projectId: tailwindProj._id, workspaceId: platformWs._id, syncedAt: daysAgo(0) },
    { ...prismaMeta, projectId: prismaProj._id, workspaceId: platformWs._id, syncedAt: daysAgo(1) },
    { ...viteMeta, projectId: viteProj._id, workspaceId: toolingWs._id, syncedAt: daysAgo(0) },
    { ...queryMeta, projectId: queryProj._id, workspaceId: toolingWs._id, syncedAt: daysAgo(1) },
  ]);

  const tasksPayload = [
    // Next.js Web App: 4 done, 1 review, 1 in-progress => 67%
    {
      title: 'Migrate App Router middleware to edge runtime',
      description: 'Verify latency reduction and cookie forwarding across edge regions.',
      projectId: nextProj._id,
      workspaceId: platformWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(12),
      updatedAt: daysAgo(5),
      createdBy: john._id,
    },
    {
      title: 'Configure image optimization remotePatterns',
      description: 'Allow CDN asset hostnames in next.config.ts.',
      projectId: nextProj._id,
      workspaceId: platformWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(10),
      updatedAt: daysAgo(4),
      createdBy: sarah._id,
    },
    {
      title: 'Audit SSR hydration warnings on dashboard',
      description: 'Ensure client-only timestamps render safely after mount.',
      projectId: nextProj._id,
      workspaceId: platformWs._id,
      assigneeId: alex._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(8),
      updatedAt: daysAgo(2),
      createdBy: john._id,
    },
    {
      title: 'Add strict Content-Security-Policy headers',
      description: 'Enforce script-src self and frame-ancestors none in production.',
      projectId: nextProj._id,
      workspaceId: platformWs._id,
      assigneeId: priya._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(6),
      updatedAt: daysAgo(1),
      createdBy: priya._id,
    },
    {
      title: 'Optimize route prefetching on Kanban links',
      description: 'Reduce redundant RSC payload fetches on hover.',
      projectId: nextProj._id,
      workspaceId: platformWs._id,
      assigneeId: sarah._id,
      status: 'review',
      priority: 'medium',
      dueDate: daysFromNow(1),
      createdAt: daysAgo(4),
      updatedAt: daysAgo(0),
      createdBy: sarah._id,
    },
    {
      title: 'Fix streaming suspense boundary fallback',
      description: 'Prevent skeleton flash on fast cached navigations.',
      projectId: nextProj._id,
      workspaceId: platformWs._id,
      assigneeId: john._id,
      status: 'in-progress',
      priority: 'high',
      dueDate: daysFromNow(2),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(0),
      createdBy: john._id,
    },

    // Tailwind Design System: 2 done, 1 review, 1 in-progress, 1 todo => 40%
    {
      title: 'Standardize graphite-cobalt surface tokens',
      description: 'Define #0A0A0C canvas and #121216 panel variables.',
      projectId: tailwindProj._id,
      workspaceId: platformWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(9),
      updatedAt: daysAgo(3),
      createdBy: sarah._id,
    },
    {
      title: 'Add focus-visible ring rules for keyboard nav',
      description: 'Ensure all interactive controls meet WCAG contrast.',
      projectId: tailwindProj._id,
      workspaceId: platformWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(7),
      updatedAt: daysAgo(2),
      createdBy: john._id,
    },
    {
      title: 'Refine responsive breakpoints on KPI grid',
      description: 'Keep 1px hairline dividers intact across 1, 2, and 4 columns.',
      projectId: tailwindProj._id,
      workspaceId: platformWs._id,
      assigneeId: priya._id,
      status: 'review',
      priority: 'medium',
      dueDate: daysFromNow(2),
      createdAt: daysAgo(4),
      updatedAt: daysAgo(1),
      createdBy: sarah._id,
    },
    {
      title: 'Implement Windows dark-mode select styling',
      description: 'Set explicit background-color and color on native option tags.',
      projectId: tailwindProj._id,
      workspaceId: platformWs._id,
      assigneeId: sarah._id,
      status: 'in-progress',
      priority: 'low',
      dueDate: daysFromNow(4),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(0),
      createdBy: sarah._id,
    },
    {
      title: 'Document spacing scale in component guide',
      description: 'Publish typography and button sizing tokens for engineering.',
      projectId: tailwindProj._id,
      workspaceId: platformWs._id,
      assigneeId: john._id,
      status: 'todo',
      priority: 'low',
      dueDate: daysFromNow(6),
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
      createdBy: john._id,
    },

    // Prisma Data Layer: 1 done, 1 in-progress, 2 todo => 25%
    {
      title: 'Benchmark connection pool limits under load',
      description: 'Test pgbouncer / Atlas connection pooling with 50 concurrent workers.',
      projectId: prismaProj._id,
      workspaceId: platformWs._id,
      assigneeId: alex._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(11),
      updatedAt: daysAgo(4),
      createdBy: alex._id,
    },
    {
      title: 'Add compound indexes for workspace queries',
      description: 'Speed up project and task filtering by workspaceId + status.',
      projectId: prismaProj._id,
      workspaceId: platformWs._id,
      assigneeId: alex._id,
      status: 'in-progress',
      priority: 'high',
      dueDate: daysFromNow(1),
      createdAt: daysAgo(5),
      updatedAt: daysAgo(0),
      createdBy: john._id,
    },
    {
      title: 'Automate migration dry-run check in CI',
      description: 'Block PR merges when schema drift is detected.',
      projectId: prismaProj._id,
      workspaceId: platformWs._id,
      assigneeId: priya._id,
      status: 'todo',
      priority: 'medium',
      dueDate: daysFromNow(5),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
      createdBy: priya._id,
    },
    {
      title: 'Implement soft-delete audit trail for workspaces',
      description: 'Log actor and timestamp before cascade cleanup.',
      projectId: prismaProj._id,
      workspaceId: platformWs._id,
      assigneeId: alex._id,
      status: 'todo',
      priority: 'low',
      dueDate: daysFromNow(8),
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
      createdBy: alex._id,
    },

    // Vite Build Pipeline (Developer Tooling): 4 done, 1 review => 80%
    {
      title: 'Upgrade Vite to v8 with Rolldown bundler',
      description: 'Verify production chunk sizes and build speed improvements.',
      projectId: viteProj._id,
      workspaceId: toolingWs._id,
      assigneeId: priya._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(14),
      updatedAt: daysAgo(6),
      createdBy: priya._id,
    },
    {
      title: 'Configure TypeScript project references',
      description: 'Separate tsconfig.app.json and tsconfig.node.json checks.',
      projectId: viteProj._id,
      workspaceId: toolingWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(10),
      updatedAt: daysAgo(5),
      createdBy: sarah._id,
    },
    {
      title: 'Enable gzip bundle size reporting in CI',
      description: 'Track JS/CSS regressions on every pull request.',
      projectId: viteProj._id,
      workspaceId: toolingWs._id,
      assigneeId: priya._id,
      status: 'done',
      priority: 'low',
      createdAt: daysAgo(7),
      updatedAt: daysAgo(3),
      createdBy: priya._id,
    },
    {
      title: 'Fail closed when VITE_API_URL lacks HTTPS in prod',
      description: 'Prevent accidental localhost fallback in production bundles.',
      projectId: viteProj._id,
      workspaceId: toolingWs._id,
      assigneeId: john._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(5),
      updatedAt: daysAgo(1),
      createdBy: john._id,
    },
    {
      title: 'Split Recharts vendor chunk for faster TTI',
      description: 'Lazy-load Analytics charts route.',
      projectId: viteProj._id,
      workspaceId: toolingWs._id,
      assigneeId: sarah._id,
      status: 'review',
      priority: 'medium',
      dueDate: daysFromNow(3),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(0),
      createdBy: sarah._id,
    },

    // TanStack Data Sync (Developer Tooling): 2 done, 1 in-progress, 1 todo => 50%
    {
      title: 'Configure global QueryClient retry & staleTime',
      description: 'Disable noisy window focus refetches for dashboard stability.',
      projectId: queryProj._id,
      workspaceId: toolingWs._id,
      assigneeId: sarah._id,
      status: 'done',
      priority: 'medium',
      createdAt: daysAgo(9),
      updatedAt: daysAgo(3),
      createdBy: sarah._id,
    },
    {
      title: 'Invalidate workspace queries on member role change',
      description: 'Ensure permissions update immediately after PATCH role.',
      projectId: queryProj._id,
      workspaceId: toolingWs._id,
      assigneeId: john._id,
      status: 'done',
      priority: 'high',
      createdAt: daysAgo(6),
      updatedAt: daysAgo(1),
      createdBy: john._id,
    },
    {
      title: 'Add optimistic updates for Kanban drag-and-drop',
      description: 'Update column state immediately while PATCH /status settles.',
      projectId: queryProj._id,
      workspaceId: toolingWs._id,
      assigneeId: sarah._id,
      status: 'in-progress',
      priority: 'high',
      dueDate: daysFromNow(2),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(0),
      createdBy: sarah._id,
    },
    {
      title: 'Cache GitHub PR & Issue extraction results',
      description: 'Avoid redundant GitHub API calls when switching tabs.',
      projectId: queryProj._id,
      workspaceId: toolingWs._id,
      assigneeId: priya._id,
      status: 'todo',
      priority: 'medium',
      dueDate: daysFromNow(5),
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
      createdBy: priya._id,
    },
  ];

  const createdTasks = await Task.create(tasksPayload);

  await Comment.create([
    {
      taskId: createdTasks[5]._id,
      userId: sarah._id,
      content: 'Reproduced the fallback flash on slow 3G throttling. Testing a deferred boundary now.',
      createdAt: daysAgo(1),
    },
    {
      taskId: createdTasks[5]._id,
      userId: john._id,
      content: 'Great catch — let us verify in agent-browser once deployed.',
      createdAt: daysAgo(0),
    },
    {
      taskId: createdTasks[12]._id,
      userId: alex._id,
      content: 'Added compound index on { workspaceId: 1, fullName: 1 } and verified explain() plan.',
      createdAt: daysAgo(0),
    },
  ]);

  await Activity.create([
    {
      workspaceId: platformWs._id,
      projectId: nextProj._id,
      userId: john._id,
      type: 'github_import',
      message: `Imported repository: ${nextMeta.fullName}`,
      createdAt: daysAgo(5),
    },
    {
      workspaceId: platformWs._id,
      projectId: tailwindProj._id,
      userId: sarah._id,
      type: 'github_import',
      message: `Imported repository: ${tailwindMeta.fullName}`,
      createdAt: daysAgo(4),
    },
    {
      workspaceId: platformWs._id,
      projectId: nextProj._id,
      userId: priya._id,
      type: 'task_completed',
      message: 'Task "Add strict Content-Security-Policy headers" completed',
      createdAt: daysAgo(1),
    },
    {
      workspaceId: platformWs._id,
      projectId: nextProj._id,
      userId: john._id,
      type: 'comment_added',
      message: 'New comment on "Fix streaming suspense boundary fallback"',
      createdAt: daysAgo(0),
    },
    {
      workspaceId: platformWs._id,
      userId: john._id,
      type: 'workspace_joined',
      message: 'Sarah Chen, Alex Rivera, and Priya Nair joined Northstar Platform',
      createdAt: daysAgo(6),
    },
    {
      workspaceId: toolingWs._id,
      projectId: viteProj._id,
      userId: priya._id,
      type: 'github_import',
      message: `Imported repository: ${viteMeta.fullName}`,
      createdAt: daysAgo(4),
    },
    {
      workspaceId: toolingWs._id,
      projectId: queryProj._id,
      userId: john._id,
      type: 'task_completed',
      message: 'Task "Invalidate workspace queries on member role change" completed',
      createdAt: daysAgo(1),
    },
  ]);

  console.log('Database wiped and seeded with software company demo data!');
  console.log('Accounts (password: password123):');
  console.log('  - john@devboard.dev  (Owner in both workspaces)');
  console.log('  - sarah@devboard.dev (Admin in Northstar Platform, Developer in Developer Tooling)');
  console.log('  - alex@devboard.dev  (Maintainer in Northstar Platform, Viewer in Developer Tooling)');
  console.log('  - priya@devboard.dev (Developer in Northstar Platform, Admin in Developer Tooling)');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
