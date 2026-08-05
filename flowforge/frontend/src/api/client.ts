// src/api/client.ts
import axios from 'axios';

const BASE = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || 'http://localhost:3000';

export const api = axios.create({ baseURL: BASE, headers: { 'Content-Type': 'application/json' } });

api.interceptors.request.use((config) => {
  const authStr = localStorage.getItem('sb-auth-token');
  if (authStr) {
    try {
      const session = JSON.parse(authStr);
      if (session?.access_token) {
        config.headers['Authorization'] = `Bearer ${session.access_token}`;
      }
    } catch {}
  }
  const tenantId = localStorage.getItem('ff_tenant_id');
  if (tenantId) config.headers['X-Tenant-Id'] = tenantId;
  return config;
});
api.interceptors.response.use(r => r, err => {
  const msg = err.response?.data?.error || err.message;
  return Promise.reject(new Error(msg));
});

// ─── Types ────────────────────────────────────────────────────────────────────
export interface Workflow {
  id: string; name: string; description?: string; isActive: boolean;
  triggerType: 'manual' | 'webhook' | 'cron'; cronExpr?: string; webhookPath?: string;
  definition: { nodes: any[]; edges: any[] }; version?: number; tags?: string[];
  createdAt: string; updatedAt: string; _count?: { executions: number };
}
export interface Execution {
  id: string; workflowId: string;
  status: 'QUEUED'|'RUNNING'|'SUCCESS'|'FAILED'|'CANCELLED'|'TIMEOUT'|'WAITING';
  trigger: string; inputData?: any; outputData?: any; errorMsg?: string;
  startedAt?: string; finishedAt?: string; durationMs?: number; retryCount?: number;
  createdAt: string; stepLogs?: StepLog[]; workflow?: { name: string };
}
export interface StepLog {
  id: string; nodeId: string; nodeName: string; nodeType: string;
  status: 'PENDING'|'RUNNING'|'SUCCESS'|'FAILED'|'SKIPPED';
  inputData?: any; outputData?: any; errorMsg?: string; durationMs?: number; retryCount?: number;
}
export interface Credential {
  id: string; name: string; type: string; isShared: boolean; createdAt: string; updatedAt?: string;
}
export interface Workspace {
  id: string; name: string; description?: string; color?: string; icon?: string;
  createdAt: string; _count?: { workflows: number };
}
export interface Variable {
  id: string; key: string; value: string; isSecret: boolean; scope: string; workflowId?: string; createdAt: string;
}
export interface QueueStats {
  tenantId: string; waiting: number; active: number; delayed: number; failed: number; completed: number; backpressurePct: number;
}

// ─── APIs ─────────────────────────────────────────────────────────────────────
export const workflowsApi = {
  list: (p?: any) => api.get<{ data: Workflow[]; total: number }>('/api/v1/workflows', { params: p }),
  get: (id: string) => api.get<Workflow>(`/api/v1/workflows/${id}`),
  create: (data: Partial<Workflow>) => api.post<Workflow>('/api/v1/workflows', data),
  update: (id: string, data: Partial<Workflow>) => api.put<Workflow>(`/api/v1/workflows/${id}`, data),
  delete: (id: string) => api.delete(`/api/v1/workflows/${id}`),
};
export const executionsApi = {
  run: (wfId: string, inputData?: any) => api.post<{ executionId: string; status: string }>(`/api/v1/executions/workflows/${wfId}/run`, { inputData }),
  list: (p?: any) => api.get<{ data: Execution[]; total: number }>('/api/v1/executions', { params: p }),
  get: (id: string) => api.get<Execution>(`/api/v1/executions/${id}`),
  cancel: (id: string) => api.post(`/api/v1/executions/${id}/cancel`),
  queueStats: () => api.get<QueueStats>('/api/v1/executions/queue/stats'),
};
export const credentialsApi = {
  list: () => api.get<Credential[]>('/api/v1/credentials'),
  create: (data: { name: string; type: string; data: Record<string,unknown>; isShared?: boolean }) => api.post<Credential>('/api/v1/credentials', data),
  update: (id: string, data: any) => api.put<Credential>(`/api/v1/credentials/${id}`, data),
  delete: (id: string) => api.delete(`/api/v1/credentials/${id}`),
  test: (id: string) => api.post<{ valid: boolean; fields?: string[]; error?: string }>(`/api/v1/credentials/${id}/test`),
};
export const workspacesApi = {
  list: () => api.get<Workspace[]>('/api/v1/workspaces'),
  create: (data: { name: string; description?: string; color?: string; icon?: string }) => api.post<Workspace>('/api/v1/workspaces', data),
  update: (id: string, data: any) => api.put<Workspace>(`/api/v1/workspaces/${id}`, data),
  delete: (id: string) => api.delete(`/api/v1/workspaces/${id}`),
  getWorkflows: (id: string) => api.get<Workflow[]>(`/api/v1/workspaces/${id}/workflows`),
  addWorkflow: (wsId: string, wfId: string) => api.post(`/api/v1/workspaces/${wsId}/workflows/${wfId}`),
  removeWorkflow: (wsId: string, wfId: string) => api.delete(`/api/v1/workspaces/${wsId}/workflows/${wfId}`),
};
export const variablesApi = {
  list: (p?: any) => api.get<Variable[]>('/api/v1/variables', { params: p }),
  create: (data: any) => api.post<Variable>('/api/v1/variables', data),
  update: (id: string, data: any) => api.put<Variable>(`/api/v1/variables/${id}`, data),
  delete: (id: string) => api.delete(`/api/v1/variables/${id}`),
};
export const versionsApi = {
  list: (wfId: string) => api.get(`/api/v1/workflows/${wfId}/versions`),
  save: (wfId: string, notes?: string) => api.post(`/api/v1/workflows/${wfId}/versions`, { notes }),
  restore: (wfId: string, verId: string) => api.post(`/api/v1/workflows/${wfId}/versions/${verId}/restore`),
};

export const usersApi = {
  getProfile: () => api.get('/api/v1/users/profile').then(res => res.data),
};

export const rpcApi = {
  execute: (data: any) => api.post('/api/v1/rpc', data),
};

export interface CopilotGenerateResult {
  nodes: any[];
  edges: any[];
  variables: Record<string, any>;
  explanation: string;
}

export interface CopilotConfigureResult {
  config: any;
  explanation: string;
}

export interface CopilotDiagnoseResult {
  cause: string;
  fix: string;
  prevention: string;
}

export interface CopilotOptimizeSuggestion {
  type: 'performance' | 'reliability' | 'simplification' | 'best_practice';
  title: string;
  description: string;
}

export interface CopilotOptimizeResult {
  suggestions: CopilotOptimizeSuggestion[];
}

export const copilotApi = {
  generateWorkflow: (prompt: string) =>
    api.post<CopilotGenerateResult>('/api/v1/ai/generate', { prompt }),
  configureNode: (nodeType: string, intent: string, workflowContext?: string) =>
    api.post<CopilotConfigureResult>('/api/v1/ai/configure', { nodeType, intent, workflowContext }),
  diagnoseError: (errorMsg: string, nodeType?: string, workflowConfig?: any) =>
    api.post<CopilotDiagnoseResult>('/api/v1/ai/diagnose', { errorMsg, nodeType, workflowConfig }),
  optimizeWorkflow: (nodes: any[], edges: any[]) =>
    api.post<CopilotOptimizeResult>('/api/v1/ai/optimize', { nodes, edges }),
};
