import { Worker } from 'bullmq';
import { startWorkerForTenant, __clearWorkerRegistryForTest } from '../worker';

// Mock dependencies
jest.mock('bullmq');
jest.mock('../../lib/db', () => ({
  db: {
    tenant: {
      findMany: jest.fn().mockResolvedValue([]),
    },
    execution: {
      findUnique: jest.fn(),
    },
    $disconnect: jest.fn(),
  },
}));

describe('startWorkerForTenant', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    if (typeof __clearWorkerRegistryForTest === 'function') {
      __clearWorkerRegistryForTest();
    }
  });

  it('should instantiate a Worker for a new tenant with correct queue name', () => {
    startWorkerForTenant('tenant-1');

    expect(Worker).toHaveBeenCalledTimes(1);
    expect(Worker).toHaveBeenCalledWith(
      'flowforge:tenant-1:executions',
      expect.any(Function),
      expect.objectContaining({
        connection: expect.any(Object),
        concurrency: expect.any(Number),
      })
    );
  });

  it('should not instantiate a new Worker if one is already registered for the tenant', () => {
    startWorkerForTenant('tenant-1');
    startWorkerForTenant('tenant-1');

    // Worker should only be instantiated once due to registry deduplication
    expect(Worker).toHaveBeenCalledTimes(1);
  });

  it('should instantiate a new Worker for a different tenant', () => {
    startWorkerForTenant('tenant-1');
    startWorkerForTenant('tenant-2');

    expect(Worker).toHaveBeenCalledTimes(2);
    expect(Worker).toHaveBeenNthCalledWith(
      1,
      'flowforge:tenant-1:executions',
      expect.any(Function),
      expect.any(Object)
    );
    expect(Worker).toHaveBeenNthCalledWith(
      2,
      'flowforge:tenant-2:executions',
      expect.any(Function),
      expect.any(Object)
    );
  });
});
