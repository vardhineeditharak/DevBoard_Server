import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';

let mongoServer;
let token;
let otherToken;
let workspaceId;
let projectId;
let taskId;

beforeAll(async () => {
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

  it('POST /api/auth/register creates user & default workspace', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      email: 'test@devboard.dev',
      password: 'password123',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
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

    // Cross-user workspace query must be rejected
    const forbidden = await request(app)
      .get(`/api/projects?workspaceId=${workspaceId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(forbidden.status).toBe(403);

    // Regex special characters in search must not throw 500
    const regexSearch = await request(app)
      .get('/api/projects?search=(test[123')
      .set('Authorization', `Bearer ${token}`);
    expect(regexSearch.status).toBe(200);
  });

  it('POST /api/tasks, PATCH status, and cross-user IDOR protection work', async () => {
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

    // Another user cannot read or mutate this task
    const otherRead = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherRead.status).toBe(403);

    const otherStatus = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ status: 'done' });
    expect(otherStatus.status).toBe(403);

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
});
