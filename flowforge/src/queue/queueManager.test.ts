import test from 'node:test';
import assert from 'node:assert';
import proxyquire from 'proxyquire';

test('getQueueEvents attaches error listener', async (t) => {
  let errorListener: Function | null = null;

  class MockQueueEvents {
    constructor(public name: string, public opts: any) {}
    on(event: string, fn: Function) {
      if (event === 'error') {
        errorListener = fn;
      }
    }
    close() {}
  }

  // Use proxyquire to mock 'bullmq' and internal modules
  const { getQueueEvents, closeAllQueues } = proxyquire('./queueManager', {
    'bullmq': {
      QueueEvents: MockQueueEvents,
      Queue: class {
        constructor() {}
        on() {}
        close() {}
      }
    },
    '../lib/redis': {
      createRedisConnection: () => ({}),
      getRedisClient: () => ({})
    }
  });

  const tenantId = 'test-tenant';
  const events = getQueueEvents(tenantId);

  assert.ok(errorListener !== null, 'Should have an error listener attached');

  // Verify it handles the error without crashing
  if (errorListener) {
    const originalConsoleError = console.error;
    let loggedMessage = '';
    console.error = (...args: any[]) => { loggedMessage = args.join(' '); };

    (errorListener as Function)(new Error('Test error'));

    console.error = originalConsoleError;
    assert.match(loggedMessage, /\[QueueEvents:test-tenant\] Error: Test error/, 'Should log the error correctly');
  }

  await closeAllQueues();
});
