// src/components/RightPanel.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../store';
import { executionsApi, type Execution, type StepLog } from '../api/client';
import toast from 'react-hot-toast';
import { formatDistanceToNow, format } from 'date-fns';

const STATUS_COLORS: Record<string, string> = {
  QUEUED:'#f5a342', RUNNING:'#3d8bff', SUCCESS:'#1ed97a',
  FAILED:'#f75656', CANCELLED:'#7a8aaa', TIMEOUT:'#f75656',
  PENDING:'#7a8aaa', SKIPPED:'#3d4d6a', WAITING:'#f5a342',
};

import { CopilotPanel } from './CopilotPanel';

export function RightPanel() {
  const { rightPanel, setRightPanel, selectedExecution, setSelectedExecution } = useStore();

  if (rightPanel === 'copilot') {
    return <CopilotPanel />;
  }

  if (!rightPanel || rightPanel !== 'execution-detail' || !selectedExecution) return null;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%' }}>
      <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
        <span style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:10, fontWeight:600, letterSpacing:'0.12em', color:'var(--text2)' }}>EXECUTION DETAIL</span>
        <button onClick={() => { setRightPanel(null); setSelectedExecution(null); }}
          style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:16 }}>✕</button>
      </div>
      <div style={{ flex:1, overflowY:'auto' }}>
        <ExecutionDetail executionId={selectedExecution.id} />
      </div>
    </div>
  );
}

function ExecutionDetail({ executionId }: { executionId: string }) {
  const [execution, setExecution] = useState<Execution | null>(null);
  const [loading, setLoading]     = useState(true);
  const [activeTab, setActiveTab] = useState<'steps'|'io'|'meta'>('steps');
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const pollRef = useRef<any>(null);

  useEffect(() => {
    load();
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [executionId]);

  async function load() {
    setLoading(true);
    try {
      const res = await executionsApi.get(executionId);
      setExecution(res.data);
      if (['QUEUED','RUNNING'].includes(res.data.status)) startPolling();
    } catch (e: any) { toast.error(e.message); }
    finally { setLoading(false); }
  }

  function startPolling() {
    if (pollRef.current) return;
    pollRef.current = setInterval(async () => {
      try {
        const res = await executionsApi.get(executionId);
        setExecution(res.data);
        if (!['QUEUED','RUNNING'].includes(res.data.status)) {
          clearInterval(pollRef.current); pollRef.current = null;
        }
      } catch { clearInterval(pollRef.current); pollRef.current = null; }
    }, 1200);
  }

  async function cancel() {
    setCancelling(true);
    try { await executionsApi.cancel(executionId); await load(); toast.success('Cancellation requested'); }
    catch (e: any) { toast.error(e.message); }
    finally { setCancelling(false); }
  }

  if (loading || !execution) {
    return <div style={{ padding:20, textAlign:'center', color:'var(--text3)' }}>Loading…</div>;
  }

  const statusColor = STATUS_COLORS[execution.status] || 'var(--text2)';
  const steps = execution.stepLogs || [];
  const successCount = steps.filter(s => s.status === 'SUCCESS').length;
  const failCount    = steps.filter(s => s.status === 'FAILED').length;

  return (
    <div>
      {/* Status header */}
      <div style={{ margin:'12px 14px', background:'var(--surface2)', borderRadius:9, border:`1px solid ${statusColor}33`, overflow:'hidden' }}>
        <div style={{ height:3, background:statusColor }} />
        <div style={{ padding:'12px 14px' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <span style={{ width:8, height:8, borderRadius:'50%', background:statusColor, boxShadow: execution.status==='RUNNING' ? `0 0 8px ${statusColor}` : 'none', animation: execution.status==='RUNNING' ? 'blink 0.8s ease infinite' : 'none' }} />
              <span style={{ color:statusColor, fontWeight:700, fontSize:12, fontFamily:"'IBM Plex Mono', monospace" }}>{execution.status}</span>
            </div>
            {['QUEUED','RUNNING'].includes(execution.status) && (
              <button onClick={cancel} disabled={cancelling} style={{ background:'var(--red-bg)', border:'1px solid var(--red)', color:'var(--red)', borderRadius:5, padding:'3px 9px', cursor:'pointer', fontSize:10, fontFamily:"'IBM Plex Mono', monospace" }}>
                {cancelling ? '…' : 'Cancel'}
              </button>
            )}
          </div>

          {/* Quick stats */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
            {[
              { label:'Duration', value: execution.durationMs ? `${execution.durationMs}ms` : '—' },
              { label:'Trigger', value: execution.trigger },
              { label:'Steps', value: `${successCount}✓ ${failCount > 0 ? failCount+'✗' : ''}` },
              { label:'Started', value: execution.startedAt ? formatDistanceToNow(new Date(execution.startedAt), { addSuffix:true }) : '—' },
            ].map(({ label, value }) => (
              <div key={label}>
                <div style={{ fontSize:8, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.08em' }}>{label}</div>
                <div style={{ fontSize:11, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", marginTop:2 }}>{value}</div>
              </div>
            ))}
          </div>

          {/* ID */}
          <div style={{ marginTop:8, fontSize:8, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace" }}>
            ID: {executionId}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display:'flex', borderBottom:'1px solid var(--border)', marginBottom:0, flexShrink:0 }}>
        {(['steps','io','meta'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={{
            flex:1, padding:'7px 0', background:'none', border:'none',
            borderBottom: activeTab===tab ? '2px solid var(--accent)' : '2px solid transparent',
            color: activeTab===tab ? 'var(--text)' : 'var(--text2)',
            cursor:'pointer', fontSize:9, fontFamily:"'IBM Plex Mono', monospace",
            fontWeight:600, letterSpacing:'0.08em', textTransform:'uppercase',
          }}>{tab}</button>
        ))}
      </div>

      <div style={{ padding:'10px 12px' }}>
        {/* ── STEPS TAB ────────────────────────────────────────────────────── */}
        {activeTab === 'steps' && (
          <>
            {/* Progress bar */}
            {steps.length > 0 && (
              <div style={{ marginBottom:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:8, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", marginBottom:3 }}>
                  <span>PROGRESS</span>
                  <span>{successCount}/{steps.length}</span>
                </div>
                <div style={{ height:4, background:'var(--surface3)', borderRadius:2 }}>
                  <div style={{ height:'100%', borderRadius:2, width:`${steps.length ? (successCount/steps.length)*100 : 0}%`, background:'var(--green)', transition:'width 0.5s ease' }} />
                </div>
              </div>
            )}

            {steps.length === 0 ? (
              <div style={{ textAlign:'center', padding:16, color:'var(--text3)', fontSize:11 }}>No steps recorded yet.</div>
            ) : (
              steps.map((step, i) => (
                <StepItem key={step.id} step={step} index={i}
                  isExpanded={activeStep === step.id}
                  onToggle={() => setActiveStep(activeStep === step.id ? null : step.id)} />
              ))
            )}
          </>
        )}

        {/* ── INPUT/OUTPUT TAB ─────────────────────────────────────────────── */}
        {activeTab === 'io' && (
          <>
            <JsonBlock label="INPUT" data={execution.inputData} color="var(--cyan)" />
            <JsonBlock label="OUTPUT" data={execution.outputData} color="var(--green)" />
            {execution.errorMsg && (
              <div style={{ marginTop:10 }}>
                <div style={{ fontSize:9, color:'var(--red)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.1em', marginBottom:5 }}>ERROR</div>
                <div style={{ background:'var(--red-bg)', border:'1px solid var(--red)', borderRadius:7, padding:10, fontSize:10, color:'var(--red)', fontFamily:"'IBM Plex Mono', monospace", lineHeight:1.6 }}>
                  {execution.errorMsg}
                </div>
              </div>
            )}
          </>
        )}

        {/* ── META TAB ─────────────────────────────────────────────────────── */}
        {activeTab === 'meta' && (
          <div style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:10 }}>
            {[
              { label:'Execution ID', value: executionId },
              { label:'Workflow ID',  value: execution.workflowId },
              { label:'Status',       value: execution.status },
              { label:'Trigger',      value: execution.trigger },
              { label:'Retry count',  value: execution.retryCount || 0 },
              { label:'Created',      value: format(new Date(execution.createdAt), 'yyyy-MM-dd HH:mm:ss') },
              { label:'Started',      value: execution.startedAt ? format(new Date(execution.startedAt), 'yyyy-MM-dd HH:mm:ss') : '—' },
              { label:'Finished',     value: execution.finishedAt ? format(new Date(execution.finishedAt), 'yyyy-MM-dd HH:mm:ss') : '—' },
              { label:'Duration',     value: execution.durationMs ? `${execution.durationMs}ms` : '—' },
            ].map(({ label, value }) => (
              <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'6px 0', borderBottom:'1px solid var(--border)' }}>
                <span style={{ color:'var(--text3)' }}>{label}</span>
                <span style={{ color:'var(--text)', maxWidth:170, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', textAlign:'right' }}>{String(value)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StepItem({ step, index, isExpanded, onToggle }: { step: StepLog; index: number; isExpanded: boolean; onToggle: () => void }) {
  const color = STATUS_COLORS[step.status] || 'var(--text2)';
  return (
    <div style={{ marginBottom:5, borderRadius:7, overflow:'hidden', border:'1px solid var(--border)' }}>
      <div onClick={onToggle} style={{ padding:'8px 10px', cursor:'pointer', display:'flex', alignItems:'center', gap:8, background: isExpanded ? 'var(--surface3)' : 'var(--surface2)' }}>
        {/* Step number */}
        <span style={{ width:18, height:18, borderRadius:4, background:'var(--surface3)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:8, color:'var(--text3)', flexShrink:0, fontFamily:"'IBM Plex Mono', monospace", fontWeight:700 }}>{index+1}</span>
        {/* Status dot */}
        <span style={{ width:7, height:7, borderRadius:'50%', background:color, flexShrink:0, animation: step.status==='RUNNING' ? 'blink 0.8s ease infinite' : 'none', boxShadow: step.status==='RUNNING' ? `0 0 6px ${color}` : 'none' }} />
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:12, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{step.nodeName}</div>
          <div style={{ fontSize:8, color:'var(--text3)', display:'flex', gap:7, fontFamily:"'IBM Plex Mono', monospace', marginTop:1" }}>
            <span style={{ color }}>{step.status}</span>
            <span>{step.nodeType}</span>
            {step.durationMs && <span>{step.durationMs}ms</span>}
            {(step.retryCount || 0) > 0 && <span style={{ color:'var(--orange)' }}>↻{step.retryCount}</span>}
          </div>
        </div>
        <span style={{ fontSize:9, color:'var(--text3)' }}>{isExpanded ? '▲' : '▼'}</span>
      </div>

      {isExpanded && (
        <div style={{ padding:'10px 12px', background:'var(--surface)', borderTop:'1px solid var(--border)' }}>
          {step.errorMsg && (
            <div style={{ background:'var(--red-bg)', border:'1px solid var(--red)', borderRadius:6, padding:'7px 10px', fontSize:10, color:'var(--red)', fontFamily:"'IBM Plex Mono', monospace", marginBottom:8, lineHeight:1.5 }}>
              {step.errorMsg}
            </div>
          )}
          <JsonBlock label="INPUT"  data={step.inputData}  color="var(--cyan)"  compact />
          <JsonBlock label="OUTPUT" data={step.outputData} color="var(--green)" compact />
        </div>
      )}
    </div>
  );
}

function JsonBlock({ label, data, color, compact }: { label: string; data: any; color: string; compact?: boolean }) {
  const [collapsed, setCollapsed] = useState(compact || false);
  if (data === null || data === undefined) return null;
  const json = JSON.stringify(data, null, 2);
  return (
    <div style={{ marginBottom:10 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
        <span style={{ fontSize:9, color, fontFamily:"'IBM Plex Mono', monospace", fontWeight:700, letterSpacing:'0.1em' }}>{label}</span>
        <button onClick={() => setCollapsed(c => !c)} style={{ background:'none', border:'none', color:'var(--text3)', cursor:'pointer', fontSize:9, fontFamily:"'IBM Plex Mono', monospace" }}>
          {collapsed ? 'expand' : 'collapse'}
        </button>
      </div>
      {!collapsed && (
        <pre style={{ background:'var(--surface2)', border:`1px solid ${color}22`, borderRadius:6, padding:'8px 10px', fontSize:9, color, fontFamily:"'IBM Plex Mono', monospace", overflow:'auto', maxHeight:180, whiteSpace:'pre-wrap', wordBreak:'break-all', lineHeight:1.6, margin:0 }}>
          {json}
        </pre>
      )}
    </div>
  );
}
