# DevBoard — Backend API

Express.js, Node.js, and MongoDB (Mongoose) REST API powering **DevBoard — Developer Productivity & Project Workspace**.

## Features

- **Authentication**: JWT authentication with `bcryptjs` password hashing (`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me`).
- **Workspaces**: Create, update, delete workspaces and invite members by email (`/api/workspaces`).
- **Projects**: Workspace-scoped project CRUD with status filtering, regex-escaped search, task completion progress, and cascade deletion (`/api/projects`).
- **Tasks & Comments**: Task CRUD, Kanban status updates (`PATCH /api/tasks/:id/status`), workspace-member assignee validation, and task comments (`/api/tasks`).
- **GitHub Integration**: Read-only GitHub REST API proxy to import public repositories by URL or username, fetch open issues, pull requests, and commits, sync metadata, and convert GitHub issues into DevBoard tasks (`/api/github`).
- **Dashboard Analytics**: Aggregated workspace metrics, upcoming deadlines, recent activity feed, and `7D`/`30D`/`90D` task velocity series (`GET /api/dashboard/stats`).

## Tech Stack

- **Runtime & Framework**: Node.js, Express.js (ESM)
- **Database & ODM**: MongoDB, Mongoose
- **Security & Validation**: `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `cors`
- **Testing**: Vitest, Supertest, `mongodb-memory-server`

## Folder Structure

```text
server/
├── src/
│   ├── config/          # MongoDB connection (db.js)
│   ├── controllers/     # Route handlers (auth, workspace, project, task, github, dashboard)
│   ├── integrations/    # GitHub REST API service
│   ├── middleware/      # JWT protection & centralized error handling
│   ├── models/          # Mongoose schemas (User, Workspace, Project, Task, Comment, Activity, GitHubRepository)
│   ├── routes/          # Express route definitions
│   ├── utils/           # Regex helper and database seed script
│   ├── validators/      # Zod request validation schemas
│   ├── app.js           # Express app configuration
│   └── server.js        # Server entry point
├── tests/
│   └── api.test.js      # Integration & authorization tests
├── .env.example
└── package.json
```

## Setup & Running Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your values:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb://127.0.0.1:27017/devboard
   JWT_SECRET=your_jwt_secret_here
   CLIENT_URL=http://localhost:5173
   # Optional: increase GitHub API rate limits
   GITHUB_TOKEN=
   ```

3. **Seed demo data (optional)**
   ```bash
   npm run seed
   ```
   Demo credentials: `john@devboard.dev` / `password123`

4. **Start the server**
   ```bash
   npm run dev      # Watch mode (development)
   npm start        # Production mode
   ```

## Testing

Run the integration and security test suite (uses an in-memory MongoDB instance):
```bash
npm test
```
