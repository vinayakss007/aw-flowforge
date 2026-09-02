import { describe, it } from 'node:test';
import assert from 'node:assert';
import Module from 'node:module';

// ─── Mocking ──────────────────────────────────────────────────────────────────
let ioredisConstructorCalled = 0;
let lastRedisConfig: any = null;

class MockIORedis {
  constructor(config: any) {
    ioredisConstructorCalled++;
    lastRedisConfig = config;
  }
  on(event: string, callback: Function) {}
  quit() {
    return Promise.resolve();
  }
}

// Intercept module loader to mock ioredis BEFORE importing lib/redis
const originalRequire = Module.prototype.require;
Module.prototype.require = function(id: string) {
    if (id === 'ioredis') {
        return MockIORedis;
    }
    // Typecast to avoid TS error with IArguments
    return originalRequire.apply(this, arguments as any);
};

// Now import the module to test (it will use the mocked ioredis)
const redisLib = require('../lib/redis');
const getRedisClient = redisLib.getRedisClient;
const createRedisConnection = redisLib.createRedisConnection;
const closeRedis = redisLib.closeRedis;

// Restore require early just to be safe
Module.prototype.require = originalRequire;

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('Redis Unit Tests', () => {

  it('should share redis client', async () => {
    ioredisConstructorCalled = 0;

    const client1 = getRedisClient();
    const client2 = getRedisClient();

    assert.strictEqual(client1, client2, 'Clients should be strictly equal');
    assert.strictEqual(ioredisConstructorCalled, 1, 'Constructor should only be called once');

    await closeRedis();
  });

  it('should create a redis connection', async () => {
    ioredisConstructorCalled = 0;
    const client = createRedisConnection();

    assert.strictEqual(ioredisConstructorCalled, 1, 'Constructor should be called');
    assert.strictEqual(lastRedisConfig.host, 'localhost', 'Default host should be localhost');
    assert.strictEqual(lastRedisConfig.port, 6379, 'Default port should be 6379');
    assert.strictEqual(lastRedisConfig.maxRetriesPerRequest, null, 'maxRetriesPerRequest should be null');
    assert.strictEqual(lastRedisConfig.enableReadyCheck, false, 'enableReadyCheck should be false');
    assert.strictEqual(lastRedisConfig.lazyConnect, false, 'lazyConnect should be false');

    await client.quit();
  });
});
