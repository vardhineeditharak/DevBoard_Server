import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
  roleTitle: z.string().trim().min(2).max(80).optional(),
  workspaceName: z.string().trim().min(2).max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(100),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  roleTitle: z.string().trim().min(2).max(80).optional(),
  avatar: z.string().trim().max(120).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: z.string().min(8).max(100),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(100),
});

export const onboardingSchema = z.object({
  skip: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  roleTitle: z.string().trim().min(2).max(80).optional(),
  avatar: z.string().trim().max(120).optional(),
  workspaceName: z.string().trim().min(2).max(80).optional(),
  workspaceDescription: z.string().trim().max(300).optional(),
  template: z.enum(['blank', 'web-app', 'api-service', 'design-system']).default('blank'),
  repoUrl: z.string().trim().max(250).optional(),
});

export const workspaceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
});

const ASSIGNABLE_ROLE = z.enum(['admin', 'maintainer', 'developer', 'viewer']);

export const addMemberSchema = z.object({
  email: z.string().trim().email().max(120),
  role: ASSIGNABLE_ROLE.default('developer'),
});

export const createMemberSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
  roleTitle: z.string().trim().min(2).max(80).optional(),
  role: ASSIGNABLE_ROLE.default('developer'),
});

export const updateMemberRoleSchema = z.object({
  role: ASSIGNABLE_ROLE,
});

export const projectSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  workspaceId: z.string().min(1),
  status: z.enum(['planning', 'active', 'completed', 'archived']).optional(),
  color: z.string().max(20).optional(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(3000).optional(),
  projectId: z.string().min(1),
  assigneeId: z.string().nullable().optional(),
  status: z.enum(['todo', 'in-progress', 'review', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  dueDate: z.string().nullable().optional(),
  labels: z
    .array(z.string().trim().min(1).max(24))
    .max(8)
    .optional(),
  subtasks: z
    .array(
      z.object({
        _id: z.string().optional(),
        title: z.string().trim().min(1).max(140),
        completed: z.boolean().default(false),
      })
    )
    .max(30)
    .optional(),
  githubIssueNumber: z.number().int().positive().nullable().optional(),
  githubIssueUrl: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || /^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/i.test(v), {
      message: 'Must be a valid GitHub issue URL',
    })
    .optional(),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export const githubImportSchema = z.object({
  repoUrl: z.string().trim().min(3).max(250),
  workspaceId: z.string().min(1),
  projectId: z.string().optional(),
});

export const githubExtractSchema = z.object({
  repoUrl: z.string().trim().min(3).max(250),
});

export const convertIssueSchema = z.object({
  issueNumber: z.number().int().positive(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});
