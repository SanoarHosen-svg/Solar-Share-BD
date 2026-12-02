import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { docClient } from './config/database';
import { errorHandler } from './middleware/errorHandler';
import { sendError } from './utils/response';

// Import route modules (added incrementally as features are built)
import { solarRouter } from './handlers/solar/routes';
import { subscriptionRouter } from './handlers/subscription/routes';
import { reviewRouter } from './handlers/review/routes';
import { favoriteRouter } from './handlers/favorite/routes';
import { paymentRouter } from './handlers/payment/routes';
import { payoutRouter } from './handlers/payout/routes';
import { notificationRouter } from './handlers/notification/routes';
import { messageRouter } from './handlers/message/routes';
import { disputeRouter } from './handlers/dispute/routes';
import { reportRouter } from './handlers/report/routes';
import { dashboardRouter } from './handlers/dashboard/routes';
import { adminRouter } from './handlers/admin/routes';
import { authRouter } from './handlers/auth/routes';

const app = express();

// ─── Global Middleware ───────────────────────────────────────
const allowedOrigins = new Set([
  env.frontendUrl,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
].filter((origin): origin is string => Boolean(origin)));
app.use(cors({
  origin(origin, callback) {
    // Permit non-browser clients (health checks, curl) and explicit web origins only.
    callback(null, !origin || allowedOrigins.has(origin));
  },
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Health Check ────────────────────────────────────────────
app.get('/health', async (_req, res, next) => {
  try {
    await docClient.healthCheck();
    res.json({ status: 'ok', storage: env.databaseUrl ? 'postgres' : 'sqlite', timestamp: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
});

// ─── API Routes ──────────────────────────────────────────────
app.use('/auth', authRouter);
app.use('/solar', solarRouter);
app.use('/subscriptions', subscriptionRouter);
app.use('/reviews', reviewRouter);
app.use('/favorites', favoriteRouter);
app.use('/payments', paymentRouter);
app.use('/provider', payoutRouter);
app.use('/notifications', notificationRouter);
app.use('/conversations', messageRouter);
app.use('/disputes', disputeRouter);
app.use('/reports', reportRouter);
app.use('/', dashboardRouter); // /provider/dashboard, /customer/dashboard
app.use('/admin', adminRouter);

// ─── 404 Handler ─────────────────────────────────────────────
app.use((_req, res) => {
  sendError(res, 404, 'NOT_FOUND', 'The requested endpoint does not exist');
});

// ─── Global Error Handler ────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ────────────────────────────────────────────
if (require.main === module) {
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`SolarShare backend running on port ${env.port}`);
    console.log(`Environment: ${env.nodeEnv}`);
    console.log(`Storage: SQLite (${env.localDatabasePath})`);
    console.log('Authentication: JWT (email + password)');
  });
}

export { app };
