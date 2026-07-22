// src/components/WorkflowNode.tsx
import React, { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { getConnector } from '../data/connectors';

// ─── Colours + icons for every node type ─────────────────────────────────────
const CORE_META: Record<string, { color: string; icon: string; label: string; hasTrue?: boolean }> = {
  trigger:      { color:'#3d8bff', icon:'▶',   label:'TRIGGER' },
  http_request: { color:'#1ed97a', icon:'⟳',   label:'HTTP' },
  transform:    { color:'#f5a342', icon:'⇄',   label:'TRANSFORM' },
  condition:    { color:'#9d7af5', icon:'◈',   label:'CONDITION', hasTrue:true },
  delay:        { color:'#42d8f5', icon:'◷',   label:'DELAY' },
  code:         { color:'#f5d742', icon:'</>',  label:'CODE' },
  output:       { color:'#f75656', icon:'◉',   label:'OUTPUT' },
  loop:         { color:'#f5a342', icon:'↻',   label:'LOOP' },
  merge:        { color:'#9d7af5', icon:'⇉',   label:'MERGE' },
  split:        { color:'#9d7af5', icon:'⇇',   label:'SPLIT' },
  error_handler:{ color:'#f75656', icon:'⚠',   label:'ERROR' },
  sub_workflow: { color:'#9d7af5', icon:'⬡',   label:'SUB-FLOW' },
  wait:         { color:'#42d8f5', icon:'⏸',   label:'WAIT' },
  set_variable: { color:'#42d8f5', icon:'$=',  label:'SET VAR' },
  get_variable: { color:'#42d8f5', icon:'$?',  label:'GET VAR' },
  note:         { color:'#f5d742', icon:'📌',  label:'NOTE' },
};

const STATUS_COLOR: Record<string, string> = {
  idle:'transparent', running:'#3d8bff', success:'#1ed97a', failed:'#f75656', skipped:'#7a8aaa', waiting:'#f5a342',
};

function getNodeMeta(type: string) {
  if (CORE_META[type]) return { ...CORE_META[type], isConnector: false };
  const c = getConnector(type);
  if (c) return { color: c.color, icon: c.icon, label: c.label.toUpperCase().slice(0, 10), isConnector: true };
  return { color:'#7a8aaa', icon:'●', label: type.toUpperCase().slice(0, 10), isConnector: false };
}

function getConfigPreview(type: string, cfg: any): string {
  if (!cfg) return '—';
  const t = (s: string, n = 26) => s.length > n ? s.slice(0, n) + '…' : s;
  // Core nodes
  if (type === 'trigger')      return cfg.type || 'manual';
  if (type === 'http_request') return `${cfg.method || 'GET'} ${t(cfg.url || '', 22)}`;
  if (type === 'transform')    return t(cfg.expression || '$', 28);
  if (type === 'condition')    return t(cfg.expression || '', 28);
  if (type === 'delay')        return `${cfg.duration || 0}${cfg.unit || 'ms'}`;
  if (type === 'code')         return t((cfg.code || '').split('\n')[0], 28);
  if (type === 'output')       return cfg.label || 'output';
  if (type === 'loop')         return cfg.inputPath || '$';
  if (type === 'set_variable') return cfg.name ? `${cfg.name} = ${t(cfg.value || '', 14)}` : '—';
  if (type === 'get_variable') return cfg.name || '—';
  if (type === 'note')         return t(cfg.text || '', 28);
  if (type === 'sub_workflow') return t(cfg.workflowId || '—', 28);
  // Connectors
  if (cfg.action) return t(cfg.action.replace(/_/g, ' '), 28);
  return '';
}

export const WorkflowNode = memo(function WorkflowNode({ data, selected }: NodeProps) {
  const d = data as any;
  const status: string = d.status || 'idle';
  const { color, icon, label, isConnector, hasTrue } = getNodeMeta(d.type);
  const isTrigger  = d.type === 'trigger';
  const isOutput   = d.type === 'output';
  const isCondition = d.type === 'condition' || hasTrue;
  const isNote     = d.type === 'note';
  const statusBg   = STATUS_COLOR[status] || 'transparent';
  const continueOnFail = d.continueOnFail;
  const retryOnFail    = d.retryOnFail;

  if (isNote) {
    return (
      <div style={{ background: (d.config?.color || '#f5d742') + '22', border:`2px dashed ${d.config?.color || '#f5d742'}66`, borderRadius:8, padding:'10px 14px', minWidth:160, maxWidth:240 }}>
        <div style={{ fontSize:9, color:d.config?.color || '#f5d742', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:4 }}>📌 NOTE</div>
        <div style={{ fontSize:11, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", lineHeight:1.5, whiteSpace:'pre-wrap' }}>{d.config?.text || 'Double-click to edit'}</div>
      </div>
    );
  }

  return (
    <div style={{
      background:'var(--surface2)',
      border:`1px solid ${selected ? color : 'var(--border2)'}`,
      borderRadius:9,
      minWidth:174,
      maxWidth:210,
      overflow:'hidden',
      boxShadow: selected
        ? `0 0 0 1.5px ${color}, 0 6px 24px ${color}22`
        : status === 'running'
        ? `0 0 18px #3d8bff44`
        : '0 2px 12px rgba(0,0,0,0.4)',
      transition:'border-color 0.15s, box-shadow 0.15s',
      cursor:'pointer',
      position:'relative',
    }}>
      {/* Top status bar */}
      <div style={{ height:3, background:statusBg, opacity: status === 'idle' ? 0 : 1, transition:'background 0.3s, opacity 0.3s' }} />

      {/* Left accent strip */}
      <div style={{ position:'absolute', left:0, top:3, bottom:0, width:3, background:color, opacity:0.7 }} />

      {/* Input handle (all except trigger) */}
      {!isTrigger && <Handle type="target" position={Position.Left} style={{ left:-6, width:10, height:10 }} />}

      <div style={{ padding:'9px 12px 9px 15px' }}>
        {/* Type badge row */}
        <div style={{ display:'flex', alignItems:'center', gap:5, marginBottom:5 }}>
          {isConnector ? (
            <span style={{ fontSize:12, lineHeight:1 }}>{icon}</span>
          ) : (
            <span style={{ fontSize:10, color, fontFamily:"'IBM Plex Mono', monospace", fontWeight:700, letterSpacing:'0.05em' }}>{icon}</span>
          )}
          <span style={{ fontSize:8, color, fontFamily:"'IBM Plex Mono', monospace", fontWeight:700, letterSpacing:'0.14em', opacity:0.85 }}>
            {label}
          </span>
          <div style={{ flex:1 }} />
          {/* Status indicators */}
          {status === 'running' && <span style={{ width:6, height:6, borderRadius:'50%', background:'#3d8bff', flexShrink:0, animation:'blink 0.8s ease infinite' }} />}
          {status === 'success' && <span style={{ color:'#1ed97a', fontSize:10 }}>✓</span>}
          {status === 'failed'  && <span style={{ color:'#f75656', fontSize:10 }}>✗</span>}
          {status === 'waiting' && <span style={{ color:'#f5a342', fontSize:10 }}>⏸</span>}
          {/* Flags */}
          {continueOnFail && <span title="Continue on fail" style={{ fontSize:8, color:'#f5a342', opacity:0.7 }}>↷</span>}
          {retryOnFail    && <span title="Retry on fail"    style={{ fontSize:8, color:'#42d8f5', opacity:0.7 }}>↻</span>}
        </div>

        {/* Node name */}
        <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:13, color:'var(--text)', lineHeight:1.2, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginBottom:4 }}>
          {d.name}
        </div>

        {/* Config preview */}
        <div style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:9, color:'var(--text3)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', lineHeight:1.4 }}>
          {getConfigPreview(d.type, d.config)}
        </div>
      </div>

      {/* Output handles */}
      {isCondition ? (
        <>
          <Handle type="source" position={Position.Right} id="true"
            style={{ top:'32%', right:-6, width:10, height:10, background:'#1ed97a44', borderColor:'#1ed97a' }} />
          <Handle type="source" position={Position.Right} id="false"
            style={{ top:'68%', right:-6, width:10, height:10, background:'#f7565644', borderColor:'#f75656' }} />
          {/* Labels */}
          <div style={{ position:'absolute', right:14, top:'26%', fontSize:8, color:'#1ed97a', fontFamily:"'IBM Plex Mono', monospace", fontWeight:700, pointerEvents:'none' }}>T</div>
          <div style={{ position:'absolute', right:14, top:'62%', fontSize:8, color:'#f75656', fontFamily:"'IBM Plex Mono', monospace", fontWeight:700, pointerEvents:'none' }}>F</div>
        </>
      ) : !isOutput && (
        <Handle type="source" position={Position.Right} style={{ right:-6, width:10, height:10 }} />
      )}
    </div>
  );
});
