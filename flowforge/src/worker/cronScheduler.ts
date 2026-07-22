// src/worker/cronScheduler.ts
import cron from 'node-cron';
import { db } from '../lib/db';
import { enqueueExecution } from '../queue/queueManager';
import type { WorkflowDefinition, ExecutionJobData } from '../types/workflow';

const scheduledJobs = new Map<string, cron.ScheduledTask>();

/**
 * Start all active cron workflows.
 * Call on worker startup and when new cron workflows are created.
 */
export async function startCronScheduler() {
  console.log('[Cron] Loading cron workflows...');

  const workflows = await db.workflow.findMany({
    where: { triggerType: 'cron', isActive: true, cronExpr: { not: null } },
    include: { tenant: true },
  });

  for (const wf of workflows) {
    scheduleWorkflow(wf);
  }

  console.log(`[Cron] Scheduled ${workflows.length} cron workflows`);
}

export function scheduleWorkflow(wf: {
  id: string;
  tenantId: string;
  cronExpr: string | null;
  definition: any;
  tenant: { isActive: boolean };
}) {
  if (!wf.cronExpr || !cron.validate(wf.cronExpr)) {
    console.warn(`[Cron] Invalid cron expression for workflow ${wf.id}: "${wf.cronExpr}"`);
    return;
  }

  // Cancel existing if re-scheduling
  if (scheduledJobs.has(wf.id)) {
    scheduledJobs.get(wf.id)!.stop();
  }

  const task = cron.schedule(wf.cronExpr, async () => {
    if (!wf.tenant.isActive) return;

    console.log(`[Cron] Triggering workflow ${wf.id}`);

    try {
      const execution = await db.execution.create({
        data: {
          tenantId: wf.tenantId,
          workflowId: wf.id,
          status: 'QUEUED',
          trigger: 'cron',
          inputData: { triggeredAt: new Date().toISOString() },
        },
      });

      const jobData: ExecutionJobData = {
        executionId: execution.id,
        tenantId: wf.tenantId,
        workflowId: wf.id,
        definition: wf.definition as WorkflowDefinition,
        inputData: { triggeredAt: new Date().toISOString() },
        trigger: 'cron',
      };

      await enqueueExecution(wf.tenantId, jobData);
    } catch (err: any) {
      console.error(`[Cron] Failed to trigger workflow ${wf.id}:`, err.message);
    }
  });

  scheduledJobs.set(wf.id, task);
  console.log(`[Cron] Scheduled workflow ${wf.id} with expr: ${wf.cronExpr}`);
}

export function unscheduleWorkflow(workflowId: string) {
  const task = scheduledJobs.get(workflowId);
  if (task) {
    task.stop();
    scheduledJobs.delete(workflowId);
    console.log(`[Cron] Unscheduled workflow ${workflowId}`);
  }
}
