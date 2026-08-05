// src/components/Canvas.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReactFlow, Background, Controls, MiniMap,
  addEdge, useNodesState, useEdgesState,
  BackgroundVariant, type Connection, type Edge, type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useStore } from '../store';
import { WorkflowNode } from './WorkflowNode';
import { ConnectorBrowser } from './ConnectorBrowser';
import { NodeConfigPanel } from './NodeConfigPanel';
import { TestRunner } from './TestRunner';
import { RightPanel } from './RightPanel';
import { workflowsApi, versionsApi } from '../api/client';
import { getConnector } from '../data/connectors';
import toast from 'react-hot-toast';

const NODE_TYPES = { workflowNode: WorkflowNode };

const NODE_DEFAULTS: Record<string, any> = {
  trigger:       { type: 'manual', sampleData: {} },
  http_request:  { url: 'https://api.example.com', method: 'GET', headers: {}, returnFullResponse: false },
  transform:     { expression: '$' },
  condition:     { expression: '$input.value > 0' },
  delay:         { duration: 1000, unit: 'ms' },
  code:          { code: '// Available: $input, $vars, $env\nreturn $input;', language: 'javascript' },
  loop:          { inputPath: '$', maxIterations: 1000 },
  merge:         { mode: 'append' },
  set_variable:  { name: '', value: '', scope: 'execution' },
  get_variable:  { name: '', scope: 'execution' },
  error_handler: { continueExecution: true },
  sub_workflow:  { workflowId: '' },
  note:          { text: 'Add a note...', color: '#f5d742' },
  output:        { label: 'Result' },
};

let _idCounter = 0;
const uid = () => `node-${Date.now()}-${++_idCounter}`;
const eid = () => `edge-${Date.now()}-${++_idCounter}`;

function toFlowNode(n: any, stepStatuses: Map<string, string>): Node {
  return {
    id: n.id, type: 'workflowNode', position: n.position,
    data: {
      type: n.type, name: n.name, config: n.config,
      status: stepStatuses.get(n.id) || 'idle',
      credentialId: n.credentialId, continueOnFail: n.continueOnFail,
      retryOnFail: n.retryOnFail, maxRetries: n.maxRetries, notes: n.notes,
    },
  };
}

function toFlowEdge(e: any): Edge {
  return {
    id: e.id, source: e.source, target: e.target,
    sourceHandle: e.sourceHandle || e.label || undefined,
    label: e.label, animated: false,
    style: { stroke: 'var(--border2)', strokeWidth: 2 },
    labelStyle: { fill: 'var(--text3)', fontSize: 9, fontFamily: "'IBM Plex Mono', monospace" },
    labelBgStyle: { fill: 'var(--surface)', fillOpacity: 0.85 },
  };
}

export function Canvas() {
  const {
    activeWorkflow, setActiveWorkflow,
    setSelectedExecution, rightPanel, setRightPanel,
    selectedNodeData, setSelectedNodeData, selectedNodeId, setSelectedNodeId,
    showTestRunner, setShowTestRunner,
  } = useStore();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [saving, setSaving]               = useState(false);
  const [stepStatuses, setStepStatuses]   = useState<Map<string, string>>(new Map());
  const [showBrowser, setShowBrowser]     = useState(false);
  const saveTimeout = useRef<any>(null);

  // Load workflow into canvas when it changes
  useEffect(() => {
    if (!activeWorkflow) { setNodes([]); setEdges([]); return; }
    const sm = new Map<string, string>();
    setStepStatuses(sm);
    setNodes((activeWorkflow.definition.nodes || []).map(n => toFlowNode(n, sm)));
    setEdges((activeWorkflow.definition.edges || []).map(toFlowEdge));
  }, [activeWorkflow?.id]);

  // Debounced auto-save on canvas changes
  useEffect(() => {
    if (!activeWorkflow || nodes.length === 0) return;
    clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(autoSave, 1800);
    return () => clearTimeout(saveTimeout.current);
  }, [nodes, edges]);

  async function autoSave() {
    if (!activeWorkflow) return;
    setSaving(true);
    try {
      const definition = {
        nodes: nodes.map(n => ({
          id: n.id, type: (n.data as any).type, name: (n.data as any).name,
          position: n.position, config: (n.data as any).config,
          credentialId: (n.data as any).credentialId,
          continueOnFail: (n.data as any).continueOnFail,
          retryOnFail: (n.data as any).retryOnFail,
          maxRetries: (n.data as any).maxRetries,
          notes: (n.data as any).notes,
        })),
        edges: edges.map(e => ({
          id: e.id, source: e.source, target: e.target,
          sourceHandle: e.sourceHandle,
          label: (e.label as string) || (e.sourceHandle as string) || undefined,
        })),
      };
      const res = await workflowsApi.update(activeWorkflow.id, { definition });
      setActiveWorkflow(res.data);
    } catch {} finally { setSaving(false); }
  }

  const onConnect = useCallback((params: Connection) => {
    setEdges(eds => addEdge({
      ...params, id: eid(),
      style: { stroke: 'var(--border2)', strokeWidth: 2 },
      labelStyle: { fill: 'var(--text3)', fontSize: 9 },
    }, eds));
  }, [setEdges]);

  function addNode(type: string, label: string) {
    const id = uid();
    const connector = getConnector(type);
    const cfg = NODE_DEFAULTS[type] ?? (connector ? { action: connector.actions[0]?.id || '', params: {} } : {});
    const newNode: Node = {
      id, type: 'workflowNode',
      position: { x: 200 + Math.random() * 240, y: 140 + Math.random() * 120 },
      data: { type, name: label, config: cfg, status: 'idle' },
    };
    setNodes(nds => [...nds, newNode]);
    setShowBrowser(false);
    toast.success(`Added ${label}`);
  }

  function onNodeClick(_: any, node: Node) {
    setSelectedNodeId(node.id);
    setSelectedNodeData(node.data);
    setRightPanel('node-config');
  }

  function onNodeUpdate(nodeId: string, updates: any) {
    setNodes(nds => nds.map(n => n.id === nodeId ? { ...n, data: { ...n.data, ...updates } } : n));
    if (selectedNodeId === nodeId) setSelectedNodeData((p: any) => ({ ...p, ...updates }));
  }

  async function saveVersion() {
    if (!activeWorkflow) return;
    const notes = prompt('Version notes (optional):') || undefined;
    try {
      await autoSave();
      const r = await versionsApi.save(activeWorkflow.id, notes);
      toast.success(`Version ${(r.data as any).version} saved`);
    } catch (e: any) { toast.error(e.message); }
  }

  async function toggleActive() {
    if (!activeWorkflow) return;
    try {
      const res = await workflowsApi.update(activeWorkflow.id, { isActive: !activeWorkflow.isActive });
      setActiveWorkflow(res.data);
      toast.success(res.data.isActive ? 'Activated' : 'Deactivated');
    } catch (e: any) { toast.error(e.message); }
  }

  function onPaneClick() {
    if (rightPanel === 'node-config') setRightPanel(null);
  }

  // ── Empty state ──────────────────────────────────────────────────────────────
  if (!activeWorkflow) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16, background: 'var(--bg)' }}>
        <div style={{ fontSize: 56, opacity: 0.3 }}>⬡</div>
        <div style={{ fontFamily: "'Anybody', sans-serif", fontSize: 20, fontWeight: 800, color: 'var(--text2)' }}>Select a workflow</div>
        <div style={{ fontSize: 12, color: 'var(--text3)' }}>or create one from the sidebar</div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
      {/* Connector browser overlay */}
      {showBrowser && (
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 330, background: 'var(--surface)', borderRight: '1px solid var(--border)', zIndex: 50, display: 'flex', flexDirection: 'column', boxShadow: '6px 0 24px rgba(0,0,0,0.5)', animation: 'fadeUp 0.15s ease' }}>
          <ConnectorBrowser onAdd={addNode} onClose={() => setShowBrowser(false)} />
        </div>
      )}

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {/* Toolbar */}
        <div style={{ height: 46, borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', padding: '0 14px', gap: 8, flexShrink: 0 }}>
          <div style={{ fontFamily: "'Anybody', sans-serif", fontWeight: 800, fontSize: 14, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {activeWorkflow.name}
          </div>
          {/* Active badge */}
          <span
            onClick={toggleActive}
            title={activeWorkflow.isActive ? 'Click to deactivate' : 'Click to activate'}
            style={{ fontSize: 9, color: activeWorkflow.isActive ? 'var(--green)' : 'var(--text3)', background: 'var(--surface2)', padding: '2px 7px', borderRadius: 4, fontFamily: "'IBM Plex Mono', monospace", cursor: 'pointer', letterSpacing: '0.06em', border: `1px solid ${activeWorkflow.isActive ? 'var(--green)33' : 'var(--border)'}` }}>
            {activeWorkflow.isActive ? '● ACTIVE' : '○ INACTIVE'}
          </span>
          <span style={{ fontSize: 9, color: 'var(--text3)', fontFamily: "'IBM Plex Mono', monospace" }}>v{activeWorkflow.version || 1}</span>
          {saving && <span style={{ fontSize: 9, color: 'var(--text3)', animation: 'blink 1s ease infinite' }}>saving…</span>}

          <div style={{ flex: 1 }} />

          {/* Toolbar buttons */}
          {[
            { label: '✨ Copilot', action: () => setRightPanel(rightPanel === 'copilot' ? null : 'copilot'), primary: false },
            { label: '+ Node', action: () => setShowBrowser(!showBrowser), primary: false },
            { label: '⊞ Version', action: saveVersion, primary: false },
            { label: '▶ Test', action: () => { setShowTestRunner(true); autoSave(); }, primary: true },
          ].map(btn => (
            <button key={btn.label} onClick={btn.action} style={{
              padding: '6px 14px', borderRadius: 6, cursor: 'pointer',
              fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, fontWeight: 600,
              letterSpacing: '0.04em', border: 'none', transition: 'opacity 0.1s',
              background: btn.primary ? 'var(--accent)' : 'var(--surface2)',
              color: btn.primary ? '#fff' : 'var(--text)',
              boxShadow: btn.primary ? '0 0 10px var(--glow)' : 'none',
            }}
              onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
              onMouseLeave={e => (e.currentTarget.style.opacity = '1')}>
              {btn.label}
            </button>
          ))}
        </div>

        {/* React Flow canvas */}
        <div style={{ flex: 1 }}>
          <ReactFlow
            nodes={nodes} edges={edges}
            onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
            onConnect={onConnect} onNodeClick={onNodeClick} onPaneClick={onPaneClick}
            nodeTypes={NODE_TYPES}
            fitView fitViewOptions={{ padding: 0.25 }}
            minZoom={0.15} maxZoom={2.5}
            deleteKeyCode="Delete"
            defaultEdgeOptions={{ style: { stroke: 'var(--border2)', strokeWidth: 2 } }}
          >
            <Background variant={BackgroundVariant.Dots} gap={26} size={1} color="var(--border)" />
            <Controls style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }} />
            <MiniMap
              nodeColor={n => {
                const c = getConnector((n.data as any)?.type);
                const coreColors: Record<string, string> = {
                  trigger: '#3d8bff', http_request: '#1ed97a', transform: '#f5a342',
                  condition: '#9d7af5', delay: '#42d8f5', code: '#f5d742',
                  output: '#f75656', loop: '#f5a342', error_handler: '#f75656',
                };
                return c?.color || coreColors[(n.data as any)?.type] || '#3d4d6a';
              }}
              maskColor="rgba(8,10,15,0.8)"
              style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}
            />
          </ReactFlow>
        </div>
      </div>

      {/* Node config panel */}
      {rightPanel === 'node-config' && selectedNodeId && selectedNodeData && (
        <div style={{ width: 340, background: 'var(--surface)', borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', flexShrink: 0, overflow: 'hidden' }}>
          <NodeConfigPanel
            nodeId={selectedNodeId} nodeData={selectedNodeData}
            onUpdate={onNodeUpdate} onClose={() => setRightPanel(null)}
          />
        </div>
      )}

      {/* Execution detail panel */}
      {rightPanel === 'execution-detail' && (
        <div style={{ width: 350, background: 'var(--surface)', borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', flexShrink: 0, overflow: 'hidden' }}>
          <RightPanel />
        </div>
      )}

      {/* Test runner */}
      {showTestRunner && activeWorkflow && (
        <TestRunner
          workflowId={activeWorkflow.id}
          workflowName={activeWorkflow.name}
          onClose={() => setShowTestRunner(false)}
        />
      )}
    </div>
  );
}
