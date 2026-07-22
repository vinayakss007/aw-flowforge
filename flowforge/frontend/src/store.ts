// src/store.ts
import { create } from 'zustand';
import type { Workflow, Execution, Credential, Workspace, Variable } from './api/client';

interface AppStore {
  // Auth
  apiKey: string;
  setApiKey: (key: string) => void;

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

  // UI state
  view: 'canvas' | 'dashboard' | 'credentials' | 'variables' | 'workspaces';
  setView: (v: AppStore['view']) => void;
  sidebarTab: 'workflows' | 'executions' | 'settings';
  setSidebarTab: (tab: 'workflows' | 'executions' | 'settings') => void;
  rightPanel: 'node-config' | 'execution-detail' | 'connector-browser' | null;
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
  apiKey: localStorage.getItem('ff_api_key') || 'ff_demo_acme_key_1234',
  setApiKey: (key) => { localStorage.setItem('ff_api_key', key); set({ apiKey: key }); },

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
  isRunning: false,
  setIsRunning: (isRunning) => set({ isRunning }),
  showTestRunner: false,
  setShowTestRunner: (showTestRunner) => set({ showTestRunner }),
}));
