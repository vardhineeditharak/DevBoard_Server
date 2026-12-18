import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Activity } from '../models/Activity.js';
import { GitHubRepository } from '../models/GitHubRepository.js';

async function seed() {
  await connectDB();
  console.log('Seeding DevBoard database...');

  await Promise.all([
    User.deleteMany({ email: 'john@devboard.dev' }),
  ]);

  const passwordHash = await User.hashPassword('password123');
  const user = await User.create({
    name: 'John Doe',
    email: 'john@devboard.dev',
    passwordHash,
    roleTitle: 'Staff Engineer',
  });

  const workspace = await Workspace.create({
    name: 'DevBoard Workspace',
    description: 'Core engineering & open-source tracking workspace',
    owner: user._id,
    members: [{ user: user._id, role: 'owner' }],
  });

  const [reactProj, nodeProj, expressProj] = await Project.create([
    {
      name: 'React',
      description: 'The library for web and native user interfaces',
      workspaceId: workspace._id,
      status: 'active',
      repoFullName: 'facebook/react',
      color: '#3B82F6',
      createdBy: user._id,
    },
    {
      name: 'Node.js',
      description: 'Node.js JavaScript runtime',
      workspaceId: workspace._id,
      status: 'active',
      repoFullName: 'nodejs/node',
      color: '#10B981',
      createdBy: user._id,
    },
    {
      name: 'Express',
      description: 'Fast, unopinionated, minimalist web framework for node.',
      workspaceId: workspace._id,
      status: 'planning',
      repoFullName: 'expressjs/express',
      color: '#8B5CF6',
      createdBy: user._id,
    },
  ]);

  await GitHubRepository.create([
    {
      projectId: reactProj._id,
      workspaceId: workspace._id,
      owner: 'facebook',
      repo: 'react',
      fullName: 'facebook/react',
      description: 'The library for web and native user interfaces.',
      url: 'https://github.com/facebook/react',
      stars: 20300,
      forks: 5200,
      openIssuesCount: 842,
      language: 'JavaScript',
      defaultBranch: 'main',
    },
    {
      projectId: nodeProj._id,
      workspaceId: workspace._id,
      owner: 'nodejs',
      repo: 'node',
      fullName: 'nodejs/node',
      description: 'Node.js JavaScript runtime',
      url: 'https://github.com/nodejs/node',
      stars: 101000,
      forks: 28000,
      openIssuesCount: 1200,
      language: 'JavaScript',
      defaultBranch: 'main',
    },
    {
      projectId: expressProj._id,
      workspaceId: workspace._id,
      owner: 'expressjs',
      repo: 'express',
      fullName: 'expressjs/express',
      description: 'Fast, unopinionated, minimalist web framework for node.',
      url: 'https://github.com/expressjs/express',
      stars: 64000,
      forks: 18000,
      openIssuesCount: 165,
      language: 'JavaScript',
      defaultBranch: 'master',
    },
  ]);

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const nextWeek = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);

  await Task.create([
    {
      title: 'Fix mobile layout issues',
      description: 'Responsive sidebar and Kanban column overflow on mobile viewports.',
      projectId: reactProj._id,
      workspaceId: workspace._id,
      assigneeId: user._id,
      status: 'in-progress',
      priority: 'high',
      dueDate: now,
      createdBy: user._id,
    },
    {
      title: 'Update API documentation',
      description: 'Document all GitHub sync and task endpoints.',
      projectId: expressProj._id,
      workspaceId: workspace._id,
      assigneeId: user._id,
      status: 'todo',
      priority: 'medium',
      dueDate: tomorrow,
      createdBy: user._id,
    },
    {
      title: 'Refactor authentication logic',
      description: 'Extract JWT verification and workspace membership guards.',
      projectId: nodeProj._id,
      workspaceId: workspace._id,
      assigneeId: user._id,
      status: 'review',
      priority: 'low',
      dueDate: nextWeek,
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
    {
      title: 'Configure database indexes',
      description: 'Add compound indexes for workspaceId and fullName.',
      projectId: nodeProj._id,
      workspaceId: workspace._id,
      assigneeId: user._id,
      status: 'done',
      priority: 'high',
      createdBy: user._id,
    },
  ]);

  await Activity.create([
    {
      workspaceId: workspace._id,
      projectId: reactProj._id,
      userId: user._id,
      type: 'github_import',
      message: 'Imported repository: facebook/react',
    },
    {
      workspaceId: workspace._id,
      projectId: reactProj._id,
      userId: user._id,
      type: 'task_completed',
      message: 'Task "Implement API caching" completed',
    },
    {
      workspaceId: workspace._id,
      projectId: expressProj._id,
      userId: user._id,
      type: 'project_created',
      message: 'Created new project: Express',
    },
    {
      workspaceId: workspace._id,
      userId: user._id,
      type: 'workspace_joined',
      message: 'You joined the DevBoard workspace',
    },
  ]);

  console.log('Seed complete! Demo login: john@devboard.dev / password123');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
