import dotenv from 'dotenv';
import path from 'path';
import { randomBytes } from 'node:crypto';

// Load .env file from backend root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  // If set, use managed PostgreSQL. When unset, use local SQLite for development.
  databaseUrl: process.env.DATABASE_URL,
  localDatabasePath: path.resolve(__dirname, '../../data', process.env.DATABASE_FILE || 'solarshare.sqlite'),
  localCollectionPrefix: 'solarshare',
  frontendUrl: process.env.FRONTEND_URL,

  // App
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // Business
  platformCommissionPercent: parseFloat(process.env.PLATFORM_COMMISSION_PERCENT || '10'),
  taxPercent: parseFloat(process.env.TAX_PERCENT || '0'),

  // Payment
  paymentProvider: (process.env.PAYMENT_PROVIDER || 'MOCK') as 'MOCK' | 'RAZORPAY' | 'STRIPE',

  // Auth
  // Generate an ephemeral local-development key when one is not configured.
  // Production must always receive its key through the environment.
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : randomBytes(32).toString('hex')),
  adminBootstrapKey: process.env.ADMIN_BOOTSTRAP_KEY,
  jwtExpiresInSeconds: parseInt(process.env.JWT_EXPIRES_IN || String(7 * 24 * 60 * 60), 10),
};

if (env.nodeEnv === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

/**
 * Returns a namespace for a local document collection.
 * e.g., tableName('solar') => 'solarshare-solar'
 */
export function tableName(entity: string): string {
  return `${env.localCollectionPrefix}-${entity}`;
}
