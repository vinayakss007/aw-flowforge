// src/store.ts
import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import type { Workflow, Execution, Credential, Workspace, Variable } from './api/client';

interface AppStore {
  // Auth
  session: Session | null;
  setSession: (session: Session | null) => void;
  activeTenantId: string | null;
  setActiveTenantId: (id: string | null) => void;

  // Workflows
  workflows: Workflow[];
  setWorkflows: (wf: Workflow[]) => void;
  activeWorkflow: Workflow | null;
  setActiveWorkflow: (wf: Workflow | null) => void;

  // Executions
  executions: Execution[];
  setExecutions: (ex: Execution[]) => void;

  // Workspaces
  workspaces: Workspace[];
  setWorkspaces: (ws: Workspace[]) => void;
  activeWorkspace: Workspace | null;
  setActiveWorkspace: (ws: Workspace | null) => void;

  // Credentials
  credentials: Credential[];
  setCredentials: (c: Credential[]) => void;

  // Variables
  variables: Variable[];
  setVariables: (v: Variable[]) => void;

  liveExecutionId: string | null;
  setLiveExecutionId: (id: string | null) => void;
  liveExecutionSteps: any[];
  setLiveExecutionSteps: (steps: any[]) => void;

  // UI state
  view: 'canvas' | 'dashboard' | 'credentials' | 'variables' | 'workspaces';
  setView: (v: AppStore['view']) => void;
  sidebarTab: 'workflows' | 'executions' | 'settings';
  setSidebarTab: (tab: 'workflows' | 'executions' | 'settings') => void;
  rightPanel: 'node-config' | 'execution-detail' | 'connector-browser' | 'copilot' | null;
  setRightPanel: (p: AppStore['rightPanel']) => void;
  selectedNodeId: string | null;
  setSelectedNodeId: (id: string | null) => void;
  selectedNodeData: any | null;
  setSelectedNodeData: (d: any | null) => void;
  selectedExecution: Execution | null;
  setSelectedExecution: (ex: Execution | null) => void;
  isRunning: boolean;
  setIsRunning: (v: boolean) => void;
  showTestRunner: boolean;
  setShowTestRunner: (v: boolean) => void;
}

export const useStore = create<AppStore>((set) => ({
  session: null,
  setSession: (session) => set({ session }),
  activeTenantId: localStorage.getItem('ff_tenant_id') || null,
  setActiveTenantId: (id) => {
    if (id) localStorage.setItem('ff_tenant_id', id);
    else localStorage.removeItem('ff_tenant_id');
    set({ activeTenantId: id });
  },

  workflows: [],
  setWorkflows: (workflows) => set({ workflows }),
  activeWorkflow: null,
  setActiveWorkflow: (activeWorkflow) => set({ activeWorkflow }),

  executions: [],
  setExecutions: (executions) => set({ executions }),

  workspaces: [],
  setWorkspaces: (workspaces) => set({ workspaces }),
  activeWorkspace: null,
  setActiveWorkspace: (activeWorkspace) => set({ activeWorkspace }),

  credentials: [],
  setCredentials: (credentials) => set({ credentials }),

  variables: [],
  setVariables: (variables) => set({ variables }),

  view: 'canvas',
  setView: (view) => set({ view }),
  sidebarTab: 'workflows',
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  rightPanel: null,
  setRightPanel: (rightPanel) => set({ rightPanel }),
  selectedNodeId: null,
  setSelectedNodeId: (selectedNodeId) => set({ selectedNodeId }),
  selectedNodeData: null,
  setSelectedNodeData: (selectedNodeData) => set({ selectedNodeData }),
  selectedExecution: null,
  setSelectedExecution: (selectedExecution) => set({ selectedExecution }),
  liveExecutionId: null,
  setLiveExecutionId: (liveExecutionId) => set({ liveExecutionId }),
  liveExecutionSteps: [],
  setLiveExecutionSteps: (liveExecutionSteps) => set({ liveExecutionSteps }),
  isRunning: false,
  setIsRunning: (isRunning) => set({ isRunning }),
  showTestRunner: false,
  setShowTestRunner: (showTestRunner) => set({ showTestRunner }),
}));
