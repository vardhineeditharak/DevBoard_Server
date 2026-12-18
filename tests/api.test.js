import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { parseGitHubRepoInput } from '../src/integrations/github/githubService.js';

let mongoServer;
let token;
let otherToken;
let workspaceId;
let projectId;
let taskId;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test_jwt_secret_at_least_16_chars_long';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('DevBoard API Integration & Security Tests', () => {
  it('GET /api/health returns ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects unauthenticated requests to protected routes with 401', async () => {
    const res = await request(app).get('/api/projects');
    expect(res.status).toBe(401);
  });

  it('enforces minimum password length on registration', async () => {
    const weak = await request(app).post('/api/auth/register').send({
      name: 'Weak User',
      email: 'weak@devboard.dev',
      password: '123',
    });
    expect(weak.status).toBe(400);
  });

  it('POST /api/auth/register sets HttpOnly cookie & creates default workspace', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'test@devboard.dev',
      password: 'password123',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.includes('devboard_token=') && c.includes('HttpOnly'))).toBe(true);
    token = res.body.token;

    const otherRes = await request(app).post('/api/auth/register').send({
      name: 'Other User',
      email: 'other@devboard.dev',
      password: 'password123',
    });
    expect(otherRes.status).toBe(201);
    otherToken = otherRes.body.token;
  });

  it('GET /api/workspaces lists user workspaces', async () => {
    const res = await request(app)
      .get('/api/workspaces')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    workspaceId = res.body.data[0]._id;
  });

  it('POST /api/projects creates a project and blocks unauthorized workspace queries', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'DevBoard Core',
        description: 'Main platform',
        workspaceId,
        status: 'active',
      });
    expect(res.status).toBe(201);
    projectId = res.body.data._id;

    const forbidden = await request(app)
      .get(`/api/projects?workspaceId=${workspaceId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(forbidden.status).toBe(403);

    const regexSearch = await request(app)
      .get('/api/projects?search=(test[123')
      .set('Authorization', `Bearer ${token}`);
    expect(regexSearch.status).toBe(200);
  });

  it('enforces RBAC: developer cannot delete owner project', async () => {
    const inviteRes = await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'other@devboard.dev', role: 'developer' });
    expect(inviteRes.status).toBe(200);

    const deleteAttempt = await request(app)
      .delete(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(deleteAttempt.status).toBe(403);
  });

  it('POST /api/tasks, PATCH status, and creator/admin delete guard work', async () => {
    const createRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Implement Kanban drag-and-drop',
        projectId,
        priority: 'high',
      });
    expect(createRes.status).toBe(201);
    taskId = createRes.body.data._id;

    // Regular member (not creator) cannot delete owner's task
    const memberDelete = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(memberDelete.status).toBe(403);

    const statusRes = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'done' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('done');
  });

  it('GET /api/dashboard/stats returns aggregated metrics with range support', async () => {
    const res = await request(app)
      .get('/api/dashboard/stats?range=30D')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.stats.totalProjects).toBe(1);
    expect(res.body.data.stats.completedTasks).toBe(1);
    expect(res.body.data.chartData.length).toBe(10);
  });

  it('POST /api/auth/demo creates/logs in demo user and sets HttpOnly cookie', async () => {
    const res = await request(app).post('/api/auth/demo');
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('john@devboard.dev');
    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.includes('devboard_token=') && c.includes('HttpOnly'))).toBe(true);
  });

  it('parseGitHubRepoInput extracts owner/repo from any GitHub URL format', () => {
    expect(parseGitHubRepoInput('https://github.com/facebook/react')).toEqual({ owner: 'facebook', repo: 'react' });
    expect(parseGitHubRepoInput('https://github.com/facebook/react/issues/123')).toEqual({ owner: 'facebook', repo: 'react' });
    expect(parseGitHubRepoInput('https://github.com/vercel/next.js/pulls')).toEqual({ owner: 'vercel', repo: 'next.js' });
    expect(parseGitHubRepoInput('github.com/expressjs/express/tree/master')).toEqual({ owner: 'expressjs', repo: 'express' });
    expect(parseGitHubRepoInput('nodejs/node')).toEqual({ owner: 'nodejs', repo: 'node' });
    expect(parseGitHubRepoInput('not-a-valid-url')).toBeNull();
  });

  it('supports per-workspace member creation, role updates, and owner-only workspace delete', async () => {
    // Regular developer cannot create a new account in the workspace
    const memberCreateFail = await request(app)
      .post(`/api/workspaces/${workspaceId}/create-member`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({
        name: 'Blocked User',
        email: 'blocked@devboard.dev',
        password: 'password123',
        role: 'developer',
      });
    expect(memberCreateFail.status).toBe(403);

    // Owner creates a new user directly in this workspace with admin role
    const createMemberRes = await request(app)
      .post(`/api/workspaces/${workspaceId}/create-member`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Workspace Admin',
        email: 'admin@devboard.dev',
        password: 'password123',
        roleTitle: 'Tech Lead',
        role: 'admin',
      });
    expect(createMemberRes.status).toBe(201);
    const createdMember = createMemberRes.body.data.members.find(
      (m) => m.user.email === 'admin@devboard.dev'
    );
    expect(createdMember.role).toBe('admin');

    // Owner updates that member's role to maintainer, then viewer (read-only)
    const updateRoleRes = await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${createdMember.user._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'maintainer' });
    expect(updateRoleRes.status).toBe(200);
    const updatedMember = updateRoleRes.body.data.members.find(
      (m) => m.user.email === 'admin@devboard.dev'
    );
    expect(updatedMember.role).toBe('maintainer');

    // Viewer cannot create tasks (read-only)
    await request(app)
      .patch(`/api/workspaces/${workspaceId}/members/${createdMember.user._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'viewer' });
    const viewerLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@devboard.dev',
      password: 'password123',
    });
    const viewerTaskFail = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${viewerLogin.body.token}`)
      .send({ title: 'Viewer blocked task', projectId });
    expect(viewerTaskFail.status).toBe(403);

    // Non-owner cannot delete workspace
    const nonOwnerDelete = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(nonOwnerDelete.status).toBe(404);

    // Owner can delete workspace
    const ownerDelete = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(ownerDelete.status).toBe(200);
  });

  it('POST /api/auth/change-password and DELETE /api/auth/me work with password verification', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Settings Tester',
      email: 'settings@devboard.dev',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    const userToken = reg.body.token;

    const wrongChange = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ currentPassword: 'WrongPassword', newPassword: 'NewPassword123' });
    expect(wrongChange.status).toBe(401);

    const okChange = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ currentPassword: 'Password123', newPassword: 'NewPassword123' });
    expect(okChange.status).toBe(200);

    const wrongDelete = await request(app)
      .delete('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ password: 'Password123' });
    expect(wrongDelete.status).toBe(401);

    const okDelete = await request(app)
      .delete('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ password: 'NewPassword123' });
    expect(okDelete.status).toBe(200);
  });

  it('POST /api/auth/logout clears session cookie', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    const cookies = res.headers['set-cookie'] || [];
    expect(cookies.some((c) => c.includes('devboard_token=;'))).toBe(true);
  });
});
