import React, { useState, useRef, useEffect } from 'react';
import { executionsApi, api } from '../api/client';
import { useStore } from '../store';
import { fetchEventSource } from '@microsoft/fetch-event-source';
import toast from 'react-hot-toast';

interface Props {
  workflowId: string;
  workflowName: string;
  onClose: () => void;
}

interface TestResult {
  executionId: string;
  status: string;
  steps: any[];
  output: any;
  error?: string;
  durationMs?: number;
}

export function TestRunner({ workflowId, workflowName, onClose }: Props) {
  const { setLiveExecutionId, setLiveExecutionSteps } = useStore();
  const [inputJson, setInputJson] = useState('{\n  \n}');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const abortCtrlRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (abortCtrlRef.current) abortCtrlRef.current.abort();
      setLiveExecutionId(null);
      setLiveExecutionSteps([]);
    };
  }, []);

  async function runTest() {
    let inputData: any = {};
    try { inputData = JSON.parse(inputJson); } catch { return toast.error('Invalid JSON input'); }

    setRunning(true);
    setResult(null);
    setLiveExecutionSteps([]);

    try {
      const res = await executionsApi.run(workflowId, inputData);
      const execId = res.data.executionId;
      setLiveExecutionId(execId);

      abortCtrlRef.current = new AbortController();

      const authStr = localStorage.getItem('sb-auth-token');
      let token = '';
      if (authStr) {
        try { const session = JSON.parse(authStr); token = session?.access_token || ''; } catch {}
      }
      const tenantId = localStorage.getItem('ff_tenant_id') || '';

      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (tenantId) headers['X-Tenant-Id'] = tenantId;

      await fetchEventSource(`${api.defaults.baseURL}/api/v1/executions/${execId}/stream`, {
        method: 'GET',
        headers,
        signal: abortCtrlRef.current.signal,
        onmessage(ev) {
          try {
            const payload = JSON.parse(ev.data);
            if (payload.type === 'update' && payload.execution) {
              const data = payload.execution;
              setResult({
                executionId: execId,
                status: data.status,
                steps: data.stepLogs || [],
                output: data.outputData,
                error: data.errorMsg,
                durationMs: data.durationMs,
              });
              setLiveExecutionSteps(data.stepLogs || []);
            } else if (payload.type === 'done') {
              setRunning(false);
              if (payload.status === 'SUCCESS') toast.success('Test passed ✓');
              else toast.error(`Test ${payload.status?.toLowerCase() || 'failed'}`);
              if (abortCtrlRef.current) abortCtrlRef.current.abort();
            }
          } catch (err) {
             console.error("Error parsing SSE data", err);
          }
        },
        onerror(err) {
          console.error("SSE Error", err);
          setRunning(false);
          throw err; // Stop retrying
        }
      });
    } catch (e: any) {
      toast.error(e.message || 'Execution failed');
      setRunning(false);
    }
  }

  const STATUS_COLOR: Record<string, string> = {
    SUCCESS: '#1ed97a', FAILED: '#f75656', RUNNING: '#3d8bff',
    QUEUED: '#f5a342', CANCELLED: '#7a8aaa', TIMEOUT: '#f75656',
    PENDING: '#7a8aaa', SKIPPED: '#3d4d6a',
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.75)', display:'flex', alignItems:'flex-end', justifyContent:'center', zIndex:500, padding:'0 0 0 0' }}>
      <div style={{ background:'var(--surface)', borderTop:'1px solid var(--border2)', width:'100%', maxWidth:'100vw', height:'62vh', display:'flex', flexDirection:'column', animation:'slideUp 0.25s ease' }}>
        {/* Header */}
        <div style={{ padding:'12px 20px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <div style={{ width:8, height:8, borderRadius:'50%', background: running ? 'var(--accent)' : result?.status === 'SUCCESS' ? 'var(--green)' : result?.status === 'FAILED' ? 'var(--red)' : 'var(--text3)', animation: running ? 'blink 0.8s ease infinite' : 'none' }} />
            <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:15 }}>
              Test Runner — {workflowName}
            </div>
            {result?.durationMs && (
              <span style={{ fontSize:10, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace" }}>{result.durationMs}ms</span>
            )}
          </div>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:18 }}>✕</button>
        </div>

        <div style={{ flex:1, display:'grid', gridTemplateColumns:'280px 1fr 1fr', overflow:'hidden' }}>
          {/* Input panel */}
          <div style={{ borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column' }}>
            <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border)', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.1em' }}>INPUT DATA (JSON)</div>
            <textarea
              value={inputJson}
              onChange={e => setInputJson(e.target.value)}
              style={{ flex:1, background:'var(--surface2)', border:'none', color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, padding:12, resize:'none', outline:'none', lineHeight:1.6 }}
              placeholder='{"key": "value"}'
            />
            <div style={{ padding:10, borderTop:'1px solid var(--border)' }}>
              <button
                onClick={runTest}
                disabled={running}
                style={{ width:'100%', padding:'9px', background: running ? 'var(--surface3)' : 'var(--accent)', border:'none', borderRadius:6, color: running ? 'var(--text2)' : '#fff', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:700, cursor: running ? 'not-allowed' : 'pointer', letterSpacing:'0.06em', display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}
              >
                {running ? (
                  <><span style={{ animation:'spin 0.8s linear infinite', display:'inline-block' }}>↻</span> Running...</>
                ) : (
                  <>▶ Run Test</>
                )}
              </button>
            </div>
          </div>

          {/* Steps panel */}
          <div style={{ borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column', overflow:'hidden' }}>
            <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border)', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.1em' }}>
              EXECUTION STEPS {result?.steps?.length ? `(${result.steps.length})` : ''}
            </div>
            <div style={{ flex:1, overflowY:'auto' }}>
              {!result && !running && (
                <div style={{ padding:24, textAlign:'center', color:'var(--text3)', fontSize:11 }}>Press Run Test to start</div>
              )}
              {running && !result && (
                <div style={{ padding:24, textAlign:'center', color:'var(--text3)', fontSize:11 }}>
                  <div style={{ animation:'spin 1s linear infinite', display:'inline-block', fontSize:20, marginBottom:8 }}>↻</div>
                  <div>Waiting for results...</div>
                </div>
              )}
              {result?.steps.map((step, i) => (
                <div
                  key={step.id}
                  onClick={() => setActiveStep(activeStep === step.id ? null : step.id)}
                  style={{
                    padding:'10px 14px', cursor:'pointer',
                    background: activeStep === step.id ? 'var(--surface3)' : i % 2 ? 'var(--surface2)' : 'transparent',
                    borderBottom:'1px solid var(--border)',
                    transition:'background 0.1s',
                  }}
                >
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span style={{
                      width:7, height:7, borderRadius:'50%', flexShrink:0,
                      background: STATUS_COLOR[step.status] || 'var(--text3)',
                      animation: step.status === 'RUNNING' ? 'blink 0.8s ease infinite' : 'none',
                    }} />
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:600, fontSize:12, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{step.nodeName}</div>
                      <div style={{ fontSize:9, color:'var(--text3)', marginTop:1, display:'flex', gap:8 }}>
                        <span style={{ color: STATUS_COLOR[step.status] || 'var(--text3)' }}>{step.status}</span>
                        <span>{step.nodeType}</span>
                        {step.durationMs && <span>{step.durationMs}ms</span>}
                        {step.retryCount > 0 && <span style={{ color:'var(--orange)' }}>retried {step.retryCount}×</span>}
                      </div>
                    </div>
                    <span style={{ fontSize:9, color:'var(--text3)' }}>{activeStep === step.id ? '▲' : '▼'}</span>
                  </div>

                  {activeStep === step.id && (
                    <div style={{ marginTop:10 }}>
                      {step.errorMsg && (
                        <div style={{ background:'var(--red-bg)', border:'1px solid var(--red)', borderRadius:5, padding:'6px 10px', fontSize:10, color:'var(--red)', fontFamily:"'IBM Plex Mono', monospace", marginBottom:6 }}>
                          {step.errorMsg}
                        </div>
                      )}
                      {step.outputData && (
                        <pre style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:5, padding:8, fontSize:9, color:'var(--green)', fontFamily:"'IBM Plex Mono', monospace", overflow:'auto', maxHeight:120, whiteSpace:'pre-wrap', wordBreak:'break-all' }}>
                          {JSON.stringify(step.outputData, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Output panel */}
          <div style={{ display:'flex', flexDirection:'column', overflow:'hidden' }}>
            <div style={{ padding:'10px 14px', borderBottom:'1px solid var(--border)', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.1em', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <span>OUTPUT / RESULT</span>
              {result?.status && (
                <span style={{ color: STATUS_COLOR[result.status] || 'var(--text2)', fontWeight:600 }}>{result.status}</span>
              )}
            </div>
            <div style={{ flex:1, overflowY:'auto', padding:12 }}>
              {!result ? (
                <div style={{ color:'var(--text3)', fontSize:11, textAlign:'center', paddingTop:32 }}>Output will appear here</div>
              ) : result.error ? (
                <div style={{ background:'var(--red-bg)', border:'1px solid var(--red)', borderRadius:8, padding:14, fontSize:11, color:'var(--red)', fontFamily:"'IBM Plex Mono', monospace", lineHeight:1.6 }}>
                  <div style={{ fontWeight:600, marginBottom:6 }}>ERROR</div>
                  {result.error}
                </div>
              ) : (
                <>
                  <div style={{ fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.08em', marginBottom:8 }}>FINAL OUTPUT</div>
                  <pre style={{ background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:8, padding:14, fontSize:11, color:'var(--green)', fontFamily:"'IBM Plex Mono', monospace", overflow:'auto', whiteSpace:'pre-wrap', wordBreak:'break-all', lineHeight:1.6 }}>
                    {JSON.stringify(result.output, null, 2)}
                  </pre>
                  {result.status === 'SUCCESS' && (
                    <div style={{ marginTop:10, padding:10, background:'var(--green-bg)', border:'1px solid var(--green)', borderRadius:6, fontSize:10, color:'var(--green)', fontFamily:"'IBM Plex Mono', monospace", display:'flex', alignItems:'center', gap:6 }}>
                      ✓ Workflow completed successfully in {result.durationMs}ms
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
      `}</style>
    </div>
  );
}
