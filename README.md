<div align="center">
  <img src="https://raw.githubusercontent.com/vardhineeditharak/DevBoard_Client/master/public/favicon.svg" alt="DevBoard Logo" width="84" height="84" />
  <h1>DevBoard — Backend API</h1>
  <p><strong>Express 5 &amp; MongoDB REST API powering DevBoard</strong></p>
  <p>
    Secure, workspace-isolated backend featuring JWT &amp; Better Auth sessions, Google/GitHub OAuth, RBAC, rate limiting, and a read-only GitHub REST API proxy.
  </p>

  <p>
    <a href="https://dev-board-rho.vercel.app">
      <img src="https://img.shields.io/badge/Live_Demo-Vercel-111318?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
    </a>
    <a href="https://github.com/vardhineeditharak/DevBoard_Server">
      <img src="https://img.shields.io/badge/Server_Repo-GitHub-36B5AD?style=for-the-badge&logo=github&logoColor=white" alt="Server Repo" />
    </a>
    <a href="https://github.com/vardhineeditharak/DevBoard_Client">
      <img src="https://img.shields.io/badge/Client_Repo-GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="Client Repo" />
    </a>
  </p>
</div>

---

## Tech Stack

<p>
  <img src="https://img.shields.io/badge/Node.js_20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Mongoose_9-880000?style=for-the-badge&logo=mongoose&logoColor=white" alt="Mongoose" />
  <img src="https://img.shields.io/badge/Better_Auth-111318?style=for-the-badge&logo=auth0&logoColor=white" alt="Better Auth" />
  <img src="https://img.shields.io/badge/JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white" alt="JWT" />
  <img src="https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white" alt="Zod" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black" alt="Render" />
</p>

Additional packages: `@better-auth/infra`, `bcryptjs`, `cookie-parser`, `cors`, `dotenv`, `express-rate-limit`, `helmet`, `morgan`, `supertest`, `mongodb-memory-server`.

> **Looking for the frontend client?** See [DevBoard_Client](https://github.com/vardhineeditharak/DevBoard_Client) (React 19, TypeScript, Vite 8, Tailwind CSS v4).

---

## Features & Functionality

- **Authentication & Better Auth Infra**
  - JWT + `HttpOnly` cookie sessions with `bcryptjs` password hashing (`/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/onboarding`).
  - **Better Auth** + **`@better-auth/infra`** (`dash` & `sentinel`) mounted at `/api/auth` with isolated `ba_user`, `ba_session`, `ba_account`, and `ba_verification` collections sharing the active Mongoose MongoDB client.
  - Optional **Google & GitHub OAuth** social sign-in using database-backed OAuth state (`storeStateStrategy: 'database'`) and `SameSite=None; Secure` cookies on HTTPS.
  - Auth endpoints protected with `express-rate-limit` and `sentinel` credential-stuffing checks.
- **Workspaces & RBAC**: Create, update, delete workspaces, invite members with workspace-scoped roles, and remove members (`/api/workspaces`).
- **Projects**: Strictly workspace-scoped CRUD with status filtering, regex-escaped search, completion progress, and cascade deletion (`/api/projects`).
- **Tasks & Comments**: Task CRUD, Kanban status/order updates (`PATCH /api/tasks/:id/status`), labels, subtasks, due dates, workspace-member assignee validation, and comments (`/api/tasks`).
- **GitHub Integration (Read-Only)**: Import public repositories by URL or username search, fetch issues/PRs/commits, sync metadata, and convert GitHub issues into DevBoard tasks using server-authoritative metadata and encoded path parameters (`/api/github`).
- **Dashboard & Notifications**: Aggregated KPIs, upcoming deadlines, activity feed, `7D`/`30D`/`90D` velocity metrics (`GET /api/dashboard/stats`), and in-app notifications (`/api/notifications`).

---

## Application Architecture

```mermaid
flowchart TB
  Req["HTTP Request"] --> MW["Helmet · CORS · Rate Limit · Auth"]
  MW --> BA["Better Auth (/api/auth/*)"]
  MW --> Routes["Express 5 Routers"]
  Routes --> Val["Zod Validators"]
  Val --> Ctrl["Controllers"]
  Ctrl --> Models["Mongoose 9 Models"]
  Ctrl --> GH["GitHub REST Service"]
  Models --> Mongo[("MongoDB Atlas")]
  BA --> Mongo
```

### Folder Structure

```text
server/
├── src/
│   ├── config/          # MongoDB (db.js) & Better Auth (betterAuth.js)
│   ├── controllers/     # auth, workspace, project, task, github, dashboard, notification
│   ├── integrations/    # GitHub REST API client
│   ├── middleware/      # Session/JWT auth guard & centralized error handler
│   ├── models/          # User, Workspace, Project, Task, Comment, Activity, Notification, GitHubRepository
│   ├── routes/          # Express route definitions
│   ├── utils/           # Seed script, regex escape, notification helper
│   ├── validators/      # Zod request validation schemas
│   ├── app.js           # Express app configuration & middleware
│   └── server.js        # Server entry point
├── tests/
│   └── api.test.js      # Integration, auth & security tests
├── .env.example
└── package.json
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/devboard
JWT_SECRET=your_jwt_secret_here
CLIENT_URL=http://localhost:5173

# Better Auth + @better-auth/infra (dash & sentinel)
BETTER_AUTH_URL=http://localhost:5000
BETTER_AUTH_SECRET=your_better_auth_secret_min_32_chars
BETTER_AUTH_API_KEY=your_better_auth_infra_api_key

# Optional: OAuth Social Sign-In
# Callback URLs:
#   <BETTER_AUTH_URL>/api/auth/callback/google
#   <BETTER_AUTH_URL>/api/auth/callback/github
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=

# Optional: increase GitHub API rate limit from 60 to 5,000 req/hr
GITHUB_TOKEN=
```

---

## Setup & Running Locally

```bash
git clone https://github.com/vardhineeditharak/DevBoard_Server.git
cd DevBoard_Server
npm install
cp .env.example .env
npm run seed    # Optional: populate demo data
npm run dev     # Watch mode (development)
npm start       # Production mode
```

### Testing

Runs the integration, auth, Better Auth infra, and security test suite against an in-memory MongoDB instance:

```bash
npm test
```

---

## Screenshots / Demo

- **Live Demo**: https://dev-board-rho.vercel.app

| Dashboard | Kanban Board |
| :---: | :---: |
| ![DevBoard Dashboard](https://raw.githubusercontent.com/vardhineeditharak/DevBoard_Client/master/public/screenshots/dashboard.png) | ![DevBoard Kanban Board](https://raw.githubusercontent.com/vardhineeditharak/DevBoard_Client/master/public/screenshots/kanban.png) |

| GitHub Integration | Login |
| :---: | :---: |
| ![DevBoard GitHub Integration](https://raw.githubusercontent.com/vardhineeditharak/DevBoard_Client/master/public/screenshots/github.png) | ![DevBoard Login](https://raw.githubusercontent.com/vardhineeditharak/DevBoard_Client/master/public/screenshots/login.png) |

---

## Deployment (Render)

- **Build command**: `npm install`
- **Start command**: `npm start`
- Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_API_KEY`, `CLIENT_URL=https://dev-board-rho.vercel.app`, and `BETTER_AUTH_URL=https://<your-render-service>.onrender.com` (no trailing slash).
- Ensure MongoDB Atlas Network Access allows Render's outbound IPs.

## Known Limitations

- GitHub synchronization is **read-only** (no write operations to external repositories).
- Unauthenticated GitHub API requests are capped at 60 requests/hour unless `GITHUB_TOKEN` is configured.

## Future Scope

- **GitHub Issue Management (Write-Back)**: Add authenticated proxy endpoints to create, close/reopen, edit, and comment on GitHub issues using the signed-in user's GitHub OAuth (`public_repo` / `repo`) token, gated by workspace and repository permissions.
- **Real-Time Updates**: Broadcast task and notification changes via Socket.IO.
- **Sprint Management**: Sprint entities, burndown metrics, and email digest notifications.
