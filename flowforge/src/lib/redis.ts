// src/lib/redis.ts
import IORedis from 'ioredis';
import dotenv from 'dotenv';
dotenv.config();

const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null, // Required by BullMQ
  enableReadyCheck: false,
  lazyConnect: false,
};

// Separate connections for BullMQ (it needs dedicated connections)
export function createRedisConnection() {
  return new IORedis(redisConfig);
}

// Shared connection for general use (backpressure checks, rate limiting)
let sharedClient: IORedis | null = null;

export function getRedisClient(): IORedis {
  if (!sharedClient) {
    sharedClient = new IORedis(redisConfig);
    sharedClient.on('error', (err) => {
      console.error('[Redis] Connection error:', err.message);
    });
    sharedClient.on('connect', () => {
      console.log('[Redis] Connected');
    });
  }
  return sharedClient;
}

export async function closeRedis() {
  if (sharedClient) {
    await sharedClient.quit();
    sharedClient = null;
  }
}
