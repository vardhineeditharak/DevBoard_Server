import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/authRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import githubRoutes from './routes/githubRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { getBetterAuthHandler } from './config/betterAuth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

// Required behind Render / reverse proxies so express-rate-limit & secure cookies work
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  })
);

// Mount Better Auth + @better-auth/infra (dash & sentinel) at /api/auth/* BEFORE express.json()
// so Better Auth receives raw request streams (Express 5 *splat syntax), while passing through
// DevBoard's existing explicit /api/auth/* JSON endpoints untouched.
const DEVBOARD_AUTH_PATHS = new Set([
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/demo',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/change-password',
  '/api/auth/onboarding',
  '/api/auth/infra-status',
  '/api/auth/providers',
]);

app.all('/api/auth/*splat', (req, res, next) => {
  const normalizedPath = req.path.replace(/\/+$/, '');
  if (DEVBOARD_AUTH_PATHS.has(normalizedPath)) {
    return next();
  }
  const handler = getBetterAuthHandler();
  if (!handler) {
    return res.status(503).json({
      success: false,
      message: 'Better Auth service is initializing',
    });
  }
  return handler(req, res, next);
});

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.get('/', (req, res) => {
  res.json({ success: true, status: 'ok', service: 'devboard-api' });
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'ok', service: 'devboard-api' });
});

app.use('/api/auth', authRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/github', githubRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
