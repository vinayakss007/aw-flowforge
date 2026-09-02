import cron from 'node-cron';
import { db } from '../lib/db';
import { enqueueExecution } from '../queue/queueManager';
import { startCronScheduler, scheduleWorkflow, unscheduleWorkflow } from './cronScheduler';

// Mock dependencies
jest.mock('node-cron', () => ({
  validate: jest.fn(),
  schedule: jest.fn(),
}));

jest.mock('../lib/db', () => ({
  db: {
    workflow: {
      findMany: jest.fn(),
    },
    execution: {
      create: jest.fn(),
    },
  },
}));

jest.mock('../queue/queueManager', () => ({
  enqueueExecution: jest.fn(),
}));

describe('cronScheduler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('startCronScheduler', () => {
    it('should fetch active cron workflows and schedule them', async () => {
      const mockWorkflows = [
        { id: 'wf1', tenantId: 't1', cronExpr: '* * * * *', definition: {}, tenant: { isActive: true } },
        { id: 'wf2', tenantId: 't2', cronExpr: '0 * * * *', definition: {}, tenant: { isActive: true } },
      ];

      (db.workflow.findMany as jest.Mock).mockResolvedValue(mockWorkflows);
      (cron.validate as jest.Mock).mockReturnValue(true);
      const mockTask = { stop: jest.fn() };
      (cron.schedule as jest.Mock).mockReturnValue(mockTask);

      await startCronScheduler();

      expect(db.workflow.findMany).toHaveBeenCalledWith({
        where: { triggerType: 'cron', isActive: true, cronExpr: { not: null } },
        include: { tenant: true },
      });

      expect(cron.schedule).toHaveBeenCalledTimes(2);
      expect(cron.schedule).toHaveBeenCalledWith('* * * * *', expect.any(Function));
      expect(cron.schedule).toHaveBeenCalledWith('0 * * * *', expect.any(Function));
    });
  });

  describe('scheduleWorkflow', () => {
    it('should ignore workflows with invalid cron expressions', () => {
      (cron.validate as jest.Mock).mockReturnValue(false);

      const wf = { id: 'wf_invalid', tenantId: 't1', cronExpr: 'invalid', definition: {}, tenant: { isActive: true } };
      scheduleWorkflow(wf);

      expect(cron.validate).toHaveBeenCalledWith('invalid');
      expect(cron.schedule).not.toHaveBeenCalled();
    });

    it('should ignore workflows with missing cron expressions', () => {
      const wf = { id: 'wf_missing', tenantId: 't1', cronExpr: null, definition: {}, tenant: { isActive: true } };
      scheduleWorkflow(wf);

      expect(cron.validate).not.toHaveBeenCalled();
      expect(cron.schedule).not.toHaveBeenCalled();
    });

    it('should correctly schedule a valid workflow', () => {
      (cron.validate as jest.Mock).mockReturnValue(true);
      const mockTask = { stop: jest.fn() };
      (cron.schedule as jest.Mock).mockReturnValue(mockTask);

      const wf = { id: 'wf_valid', tenantId: 't1', cronExpr: '* * * * *', definition: {}, tenant: { isActive: true } };
      scheduleWorkflow(wf);

      expect(cron.schedule).toHaveBeenCalledWith('* * * * *', expect.any(Function));
    });

    it('should cancel existing scheduled task if rescheduling the same workflow', () => {
      (cron.validate as jest.Mock).mockReturnValue(true);
      const mockTask1 = { stop: jest.fn() };
      const mockTask2 = { stop: jest.fn() };

      (cron.schedule as jest.Mock).mockReturnValueOnce(mockTask1).mockReturnValueOnce(mockTask2);

      const wf = { id: 'wf_reschedule', tenantId: 't1', cronExpr: '* * * * *', definition: {}, tenant: { isActive: true } };

      // First schedule
      scheduleWorkflow(wf);
      expect(cron.schedule).toHaveBeenCalledTimes(1);

      // Second schedule for the same id
      scheduleWorkflow(wf);

      expect(mockTask1.stop).toHaveBeenCalled(); // It should stop the previous task
      expect(cron.schedule).toHaveBeenCalledTimes(2);
    });

    describe('scheduled task execution', () => {
      it('should not enqueue execution if tenant is inactive', async () => {
        (cron.validate as jest.Mock).mockReturnValue(true);
        (cron.schedule as jest.Mock).mockReturnValue({ stop: jest.fn() });

        const wf = { id: 'wf_inactive_tenant', tenantId: 't1', cronExpr: '* * * * *', definition: {}, tenant: { isActive: false } };
        scheduleWorkflow(wf);

        // Extract the scheduled callback
        const scheduledCallback = (cron.schedule as jest.Mock).mock.calls[0][1];

        await scheduledCallback();

        expect(db.execution.create).not.toHaveBeenCalled();
        expect(enqueueExecution).not.toHaveBeenCalled();
      });

      it('should successfully create and enqueue an execution', async () => {
        (cron.validate as jest.Mock).mockReturnValue(true);
        (cron.schedule as jest.Mock).mockReturnValue({ stop: jest.fn() });

        const mockExecution = { id: 'exec_123' };
        (db.execution.create as jest.Mock).mockResolvedValue(mockExecution);

        const wf = { id: 'wf_execute', tenantId: 't1', cronExpr: '* * * * *', definition: { foo: 'bar' }, tenant: { isActive: true } };
        scheduleWorkflow(wf);

        // Extract the scheduled callback
        const scheduledCallback = (cron.schedule as jest.Mock).mock.calls[0][1];

        await scheduledCallback();

        expect(db.execution.create).toHaveBeenCalledWith({
          data: {
            tenantId: 't1',
            workflowId: 'wf_execute',
            status: 'QUEUED',
            trigger: 'cron',
            inputData: { triggeredAt: expect.any(String) },
          },
        });

        expect(enqueueExecution).toHaveBeenCalledWith('t1', {
          executionId: 'exec_123',
          tenantId: 't1',
          workflowId: 'wf_execute',
          definition: { foo: 'bar' },
          inputData: { triggeredAt: expect.any(String) },
          trigger: 'cron',
        });
      });

      it('should handle and swallow errors during execution creation', async () => {
        (cron.validate as jest.Mock).mockReturnValue(true);
        (cron.schedule as jest.Mock).mockReturnValue({ stop: jest.fn() });

        (db.execution.create as jest.Mock).mockRejectedValue(new Error('DB connection failed'));
        const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

        const wf = { id: 'wf_error', tenantId: 't1', cronExpr: '* * * * *', definition: {}, tenant: { isActive: true } };
        scheduleWorkflow(wf);

        // Extract the scheduled callback
        const scheduledCallback = (cron.schedule as jest.Mock).mock.calls[0][1];

        // This should not throw
        await scheduledCallback();

        expect(db.execution.create).toHaveBeenCalled();
        expect(enqueueExecution).not.toHaveBeenCalled();
        expect(consoleErrorSpy).toHaveBeenCalledWith('[Cron] Failed to trigger workflow wf_error:', 'DB connection failed');

        consoleErrorSpy.mockRestore();
      });
    });
  });

  describe('unscheduleWorkflow', () => {
    it('should stop and remove a scheduled task', () => {
      (cron.validate as jest.Mock).mockReturnValue(true);
      const mockTask = { stop: jest.fn() };
      (cron.schedule as jest.Mock).mockReturnValue(mockTask);

      const wf = { id: 'wf_unschedule', tenantId: 't1', cronExpr: '* * * * *', definition: {}, tenant: { isActive: true } };

      scheduleWorkflow(wf);

      unscheduleWorkflow('wf_unschedule');
      expect(mockTask.stop).toHaveBeenCalled();

      // If we schedule again, it shouldn't try to cancel since it's removed
      scheduleWorkflow(wf);
      expect(mockTask.stop).toHaveBeenCalledTimes(1); // Not called a second time because the map entry was deleted
    });

    it('should safely ignore unscheduling an unknown workflow', () => {
      // Shouldn't throw
      unscheduleWorkflow('unknown_wf');
    });
  });
});
