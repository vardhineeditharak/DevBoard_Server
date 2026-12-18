import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(6).max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  roleTitle: z.string().trim().min(2).max(80).optional(),
});

export const workspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
});

export const addMemberSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(['admin', 'member']).default('member'),
});

export const projectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  workspaceId: z.string().min(1),
  status: z.enum(['planning', 'active', 'completed', 'archived']).optional(),
  color: z.string().optional(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(3000).optional(),
  projectId: z.string().min(1),
  assigneeId: z.string().nullable().optional(),
  status: z.enum(['todo', 'in-progress', 'review', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  dueDate: z.string().nullable().optional(),
  githubIssueNumber: z.number().nullable().optional(),
  githubIssueUrl: z.string().optional(),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export const githubImportSchema = z.object({
  repoUrl: z.string().trim().min(3),
  workspaceId: z.string().min(1),
  projectId: z.string().optional(),
});

export const convertIssueSchema = z.object({
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().max(3000).optional(),
  issueNumber: z.number().int().positive(),
  issueUrl: z.string().url(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});
