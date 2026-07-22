// src/types/workflow.ts

export type CoreNodeType =
  | 'trigger' | 'http_request' | 'transform' | 'condition'
  | 'delay' | 'code' | 'output' | 'loop' | 'merge' | 'split'
  | 'error_handler' | 'sub_workflow' | 'wait' | 'set_variable'
  | 'get_variable' | 'note';

export type ConnectorNodeType =
  | 'slack' | 'discord' | 'gmail' | 'sendgrid' | 'twilio' | 'telegram'
  | 'notion' | 'airtable' | 'google_sheets' | 'google_drive'
  | 'jira' | 'linear' | 'trello' | 'asana'
  | 'github' | 'gitlab' | 'openai' | 'anthropic_ai' | 'aws_s3' | 'aws_lambda'
  | 'postgres' | 'mysql' | 'mongodb' | 'redis_node' | 'elasticsearch' | 'supabase'
  | 'stripe' | 'hubspot' | 'salesforce' | 'shopify'
  | 'twitter' | 'rss_feed' | 'typeform' | 'calendly';

export type NodeType = CoreNodeType | ConnectorNodeType;

export interface NodePosition { x: number; y: number; }

export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  position: NodePosition;
  config: Record<string, any>;
  credentialId?: string;
  continueOnFail?: boolean;
  retryOnFail?: boolean;
  maxRetries?: number;
  notes?: string;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  label?: string;
}

export interface WorkflowDefinition {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  variables?: Record<string, unknown>;
}

export interface ExecutionJobData {
  executionId: string;
  tenantId: string;
  workflowId: string;
  definition: WorkflowDefinition;
  inputData: Record<string, unknown>;
  trigger: string;
}

export interface NodeContext {
  $input: unknown;
  $env: Record<string, string>;
  $executionId: string;
  $tenantId: string;
  $vars: Record<string, unknown>;
  $credentials: Record<string, any>;
}

export type ConnectorCategory =
  | 'communication' | 'productivity' | 'developer' | 'database'
  | 'finance' | 'crm' | 'social' | 'ai' | 'storage';

export interface ConnectorMeta {
  type: ConnectorNodeType;
  label: string;
  icon: string;
  color: string;
  category: ConnectorCategory;
  actions: ConnectorAction[];
  credentialSchema?: CredentialField[];
}

export interface ConnectorAction {
  id: string;
  label: string;
  description?: string;
  fields: ConnectorField[];
}

export interface ConnectorField {
  name: string;
  label: string;
  type: 'string' | 'text' | 'number' | 'boolean' | 'select' | 'json' | 'expression';
  required?: boolean;
  default?: unknown;
  options?: { label: string; value: string }[];
  placeholder?: string;
  description?: string;
}

export interface CredentialField {
  name: string;
  label: string;
  type: 'string' | 'password' | 'select';
  required?: boolean;
  default?: unknown;
  options?: { label: string; value: string }[];
}
