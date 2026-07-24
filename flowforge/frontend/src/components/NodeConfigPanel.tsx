import React, { useState, useEffect } from 'react';
import { getConnector, type ConnectorField } from '../data/connectors';
import { credentialsApi, rpcApi, type Credential } from '../api/client';
import { useStore } from '../store';
import toast from 'react-hot-toast';

interface Props {
  nodeId: string;
  nodeData: any;
  onUpdate: (nodeId: string, data: any) => void;
  onClose: () => void;
}

export function NodeConfigPanel({ nodeId, nodeData, onUpdate, onClose }: Props) {
  const [name, setName] = useState(nodeData.name || '');
  const [config, setConfig] = useState<Record<string, any>>(nodeData.config || {});
  const [continueOnFail, setContinueOnFail] = useState(nodeData.continueOnFail || false);
  const [retryOnFail, setRetryOnFail] = useState(nodeData.retryOnFail || false);
  const [maxRetries, setMaxRetries] = useState(nodeData.maxRetries || 3);
  const [credentialId, setCredentialId] = useState(nodeData.credentialId || '');
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [notes, setNotes] = useState(nodeData.notes || '');
  const [activeTab, setActiveTab] = useState<'params'|'settings'|'notes'|'data'>('params');
  const { liveExecutionSteps } = useStore();

  const connector = getConnector(nodeData.type);
  const selectedAction = connector?.actions?.find(a => a.id === config.action);

  useEffect(() => {
    credentialsApi.list().then(r => {
      setCredentials(r.data.filter(c => c.type === nodeData.type));
    }).catch(() => {});
  }, [nodeData.type]);

  function save() {
    onUpdate(nodeId, { name, config, continueOnFail, retryOnFail, maxRetries, credentialId, notes });
    toast.success('Node updated');
  }

  async function testAction() {
    try {
      const toastId = toast.loading('Executing action...');
      const res = await rpcApi.execute({
        nodeType: nodeData.type,
        action: config.action,
        credentialId,
        params: config.params || {}
      });
      toast.success('Action executed successfully', { id: toastId });
      console.log('Action result:', res.data);
      // We could store the result in state and show it, but for now a console log + toast is enough
    } catch (e: any) {
      toast.error(e.message, { id: e.message });
    }
  }

  function setParam(key: string, value: any) {
    setConfig(prev => {
      const params = { ...(prev.params || {}), [key]: value };
      return { ...prev, params };
    });
  }

  const isConnector = connector && connector.actions.length > 0;

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%' }}>
      {/* Header */}
      <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:18 }}>{connector?.icon || '⬡'}</span>
          <div>
            <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:13 }}>{connector?.label || nodeData.type}</div>
            <div style={{ fontSize:9, color:'var(--text3)', letterSpacing:'0.1em' }}>{nodeData.type.toUpperCase()}</div>
          </div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:16 }}>✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display:'flex', borderBottom:'1px solid var(--border)' }}>
        {(['params','settings','notes','data'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={{
            flex:1, padding:'8px 0', background:'none', border:'none',
            borderBottom: activeTab===tab ? '2px solid var(--accent)' : '2px solid transparent',
            color: activeTab===tab ? 'var(--text)' : 'var(--text2)',
            cursor:'pointer', fontSize:10, fontFamily:"'IBM Plex Mono', monospace",
            fontWeight:600, letterSpacing:'0.08em', textTransform:'uppercase',
          }}>
            {tab}
          </button>
        ))}
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:14 }}>
        {activeTab === 'params' && (
          <>
            {/* Node name */}
            <Field label="Node Name">
              <input value={name} onChange={e => setName(e.target.value)}
                style={inputStyle} placeholder="Node name..." />
            </Field>

            {/* Credential selector (connector nodes) */}
            {isConnector && connector.credentialSchema && connector.credentialSchema.length > 0 && (
              <Field label="Credential">
                <select value={credentialId} onChange={e => setCredentialId(e.target.value)} style={inputStyle}>
                  <option value="">— Select credential —</option>
                  {credentials.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {credentials.length === 0 && (
                  <div style={{ fontSize:9, color:'var(--orange)', marginTop:4 }}>
                    No {connector.label} credentials saved. Add one in the Credentials view.
                  </div>
                )}
              </Field>
            )}

            {/* Action selector for connectors */}
            {isConnector && (
              <Field label="Action">
                <select
                  value={config.action || ''}
                  onChange={e => setConfig(prev => ({ ...prev, action: e.target.value, params: {} }))}
                  style={inputStyle}
                >
                  <option value="">— Select action —</option>
                  {connector.actions.map(a => (
                    <option key={a.id} value={a.id}>{a.label}</option>
                  ))}
                </select>
              </Field>
            )}

            {/* Core node type specific fields */}
            {!isConnector && <CoreNodeFields type={nodeData.type} config={config} onChange={setConfig} />}

            {/* Connector action fields */}
            {isConnector && selectedAction && selectedAction.fields.map(field => (
              <ConnectorFieldInput
                key={field.name}
                field={field}
                value={(config.params || {})[field.name]}
                onChange={v => setParam(field.name, v)}
              />
            ))}
          </>
        )}

        {activeTab === 'settings' && (
          <>
            <div style={{ fontSize:10, color:'var(--text2)', marginBottom:12, letterSpacing:'0.05em' }}>ERROR HANDLING</div>
            <ToggleField label="Continue on Fail" description="Execute next nodes even if this node fails" value={continueOnFail} onChange={setContinueOnFail} />
            <ToggleField label="Retry on Fail" description="Retry this node if it fails" value={retryOnFail} onChange={setRetryOnFail} />
            {retryOnFail && (
              <Field label="Max Retries">
                <input type="number" value={maxRetries} onChange={e => setMaxRetries(Number(e.target.value))} min={1} max={10} style={{ ...inputStyle, width:80 }} />
              </Field>
            )}
          </>
        )}

        {activeTab === 'notes' && (
          <Field label="Node Notes">
            <textarea value={notes} onChange={e => setNotes(e.target.value)}
              rows={8} placeholder="Add notes about this node..."
              style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace" }} />
          </Field>
        )}

          {activeTab === 'data' && (() => {
            const step = liveExecutionSteps.find(s => s.nodeId === nodeId);
            if (!step) {
              return <div style={{ fontSize:10, color:'var(--text3)', textAlign:'center', marginTop:20 }}>No live data available. Run the workflow to see execution inputs and outputs.</div>;
            }
            return (
              <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
                <div>
                  <div style={{ fontSize:10, fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, color:'var(--text2)', marginBottom:6 }}>INPUT DATA</div>
                  <pre style={{ margin:0, background:'var(--surface2)', padding:12, borderRadius:6, fontSize:9, color:'var(--cyan)', overflowX:'auto', border:'1px solid var(--border2)', fontFamily:"'IBM Plex Mono', monospace", whiteSpace:'pre-wrap' }}>
                    {JSON.stringify(step.inputData, null, 2)}
                  </pre>
                </div>
                <div>
                  <div style={{ fontSize:10, fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, color:'var(--text2)', marginBottom:6 }}>OUTPUT DATA</div>
                  <pre style={{ margin:0, background:'var(--surface2)', padding:12, borderRadius:6, fontSize:9, color: step.status === 'FAILED' ? 'var(--red)' : 'var(--green)', overflowX:'auto', border:'1px solid var(--border2)', fontFamily:"'IBM Plex Mono', monospace", whiteSpace:'pre-wrap' }}>
                    {step.status === 'FAILED' ? step.errorMsg : JSON.stringify(step.outputData, null, 2)}
                  </pre>
                </div>
              </div>
            );
          })()}
      </div>

      {/* Save */}
      <div style={{ padding:'10px 14px', borderTop:'1px solid var(--border)', display:'flex', gap:10 }}>
        {isConnector && selectedAction && credentialId && (
          <button onClick={testAction} style={{
            flex:1, padding:'8px', background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6,
            color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600,
            cursor:'pointer', letterSpacing:'0.05em',
          }}>
            Test Action
          </button>
        )}
        <button onClick={save} style={{
          flex:1, padding:'8px', background:'var(--accent)', border:'none', borderRadius:6,
          color:'#fff', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600,
          cursor:'pointer', letterSpacing:'0.05em',
        }}>
          Save Changes
        </button>
      </div>
    </div>
  );
}

// ─── Core node field editors ──────────────────────────────────────────────────
function CoreNodeFields({ type, config, onChange }: { type: string; config: any; onChange: (c: any) => void }) {
  function set(key: string, val: any) { onChange((p: any) => ({ ...p, [key]: val })); }

  if (type === 'trigger') return (
    <>
      <Field label="Trigger Type">
        <select value={config.type || 'manual'} onChange={e => set('type', e.target.value)} style={inputStyle}>
          <option value="manual">Manual</option>
          <option value="webhook">Webhook</option>
          <option value="cron">Cron Schedule</option>
        </select>
      </Field>
      {config.type === 'cron' && (
        <Field label="Cron Expression">
          <input value={config.cronExpr || ''} onChange={e => set('cronExpr', e.target.value)} style={inputStyle} placeholder="0 * * * *" />
          <div style={{ fontSize:9, color:'var(--text3)', marginTop:4 }}>e.g. "0 9 * * 1-5" = 9am Mon-Fri</div>
        </Field>
      )}
      <Field label="Sample Input Data (JSON)">
        <textarea value={typeof config.sampleData === 'object' ? JSON.stringify(config.sampleData, null, 2) : (config.sampleData || '{}')}
          onChange={e => { try { set('sampleData', JSON.parse(e.target.value)); } catch {} }}
          rows={5} style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace" }} />
      </Field>
    </>
  );

  if (type === 'http_request') return (
    <>
      <Field label="Method">
        <select value={config.method || 'GET'} onChange={e => set('method', e.target.value)} style={inputStyle}>
          {['GET','POST','PUT','PATCH','DELETE'].map(m => <option key={m}>{m}</option>)}
        </select>
      </Field>
      <Field label="URL">
        <input value={config.url || ''} onChange={e => set('url', e.target.value)} style={inputStyle} placeholder="https://api.example.com/{{ $input.id }}" />
      </Field>
      <Field label="Headers (JSON)">
        <textarea value={typeof config.headers === 'object' ? JSON.stringify(config.headers, null, 2) : '{}'} onChange={e => { try { set('headers', JSON.parse(e.target.value)); } catch {} }} rows={3} style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace" }} />
      </Field>
      <Field label="Body (JSON)">
        <textarea value={config.body ? JSON.stringify(config.body, null, 2) : ''} onChange={e => { try { set('body', JSON.parse(e.target.value)); } catch { set('body', e.target.value); } }} rows={5} style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace" }} />
      </Field>
      <Field label="Timeout (ms)">
        <input type="number" value={config.timeout || 10000} onChange={e => set('timeout', Number(e.target.value))} style={{ ...inputStyle, width:120 }} />
      </Field>
      <ToggleField label="Return Full Response" description="Include status, headers, etc." value={config.returnFullResponse || false} onChange={v => set('returnFullResponse', v)} />
    </>
  );

  if (type === 'transform') return (
    <Field label="JSONata Expression">
      <textarea value={config.expression || '$'} onChange={e => set('expression', e.target.value)} rows={6}
        style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace" }}
        placeholder={'{ "name": $.user.name, "email": $.user.email }'} />
      <div style={{ fontSize:9, color:'var(--text3)', marginTop:4 }}>Uses JSONata syntax. Access input with $.</div>
    </Field>
  );

  if (type === 'condition') return (
    <>
      <Field label="Condition Expression">
        <input value={config.expression || ''} onChange={e => set('expression', e.target.value)} style={inputStyle} placeholder="$input.status === 200" />
        <div style={{ fontSize:9, color:'var(--text3)', marginTop:4 }}>Returns true/false. Access input with $input.</div>
      </Field>
      <div style={{ marginTop:12, padding:10, background:'var(--surface3)', borderRadius:6, fontSize:10, color:'var(--text2)' }}>
        <div style={{ marginBottom:4, color:'var(--green)' }}>✓ TRUE branch → connect from top handle</div>
        <div style={{ color:'var(--red)' }}>✗ FALSE branch → connect from bottom handle</div>
      </div>
    </>
  );

  if (type === 'delay') return (
    <div style={{ display:'flex', gap:8 }}>
      <Field label="Duration">
        <input type="number" value={config.duration || 1000} onChange={e => set('duration', Number(e.target.value))} style={{ ...inputStyle, width:100 }} />
      </Field>
      <Field label="Unit">
        <select value={config.unit || 'ms'} onChange={e => set('unit', e.target.value)} style={{ ...inputStyle, width:90 }}>
          <option value="ms">ms</option>
          <option value="s">seconds</option>
          <option value="m">minutes</option>
          <option value="h">hours</option>
        </select>
      </Field>
    </div>
  );

  if (type === 'code') return (
    <Field label="JavaScript Code">
      <textarea value={config.code || 'return $input;'} onChange={e => set('code', e.target.value)} rows={12}
        style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 }}
        placeholder={'// Available: $input, $vars, $env, $executionId\nreturn { ...($input as any), processed: true };'} />
      <div style={{ fontSize:9, color:'var(--text3)', marginTop:4 }}>Sandboxed. Must return a value. Async/await supported.</div>
    </Field>
  );

  if (type === 'loop') return (
    <>
      <Field label="Array Path (JSONata)">
        <input value={config.inputPath || '$'} onChange={e => set('inputPath', e.target.value)} style={inputStyle} placeholder="$.items or $" />
        <div style={{ fontSize:9, color:'var(--text3)', marginTop:4 }}>Path to the array in $input to iterate over</div>
      </Field>
      <Field label="Max Iterations">
        <input type="number" value={config.maxIterations || 1000} onChange={e => set('maxIterations', Number(e.target.value))} style={{ ...inputStyle, width:120 }} />
      </Field>
    </>
  );

  if (type === 'set_variable' || type === 'get_variable') return (
    <>
      <Field label="Variable Name">
        <input value={config.name || ''} onChange={e => set('name', e.target.value)} style={inputStyle} placeholder="myVariable" />
      </Field>
      {type === 'set_variable' && (
        <Field label="Value (expression)">
          <input value={config.value || ''} onChange={e => set('value', e.target.value)} style={inputStyle} placeholder="$input.result" />
        </Field>
      )}
      {type === 'get_variable' && (
        <Field label="Default Value">
          <input value={config.defaultValue || ''} onChange={e => set('defaultValue', e.target.value)} style={inputStyle} placeholder="null" />
        </Field>
      )}
    </>
  );

  if (type === 'sub_workflow') return (
    <Field label="Workflow ID">
      <input value={config.workflowId || ''} onChange={e => set('workflowId', e.target.value)} style={inputStyle} placeholder="workflow-id" />
    </Field>
  );

  if (type === 'note') return (
    <Field label="Note Text">
      <textarea value={config.text || ''} onChange={e => set('text', e.target.value)} rows={6}
        style={{ ...inputStyle, resize:'vertical' }} placeholder="Add a note..." />
    </Field>
  );

  if (type === 'output') return (
    <Field label="Label">
      <input value={config.label || ''} onChange={e => set('label', e.target.value)} style={inputStyle} placeholder="Result" />
    </Field>
  );

  return <div style={{ color:'var(--text3)', fontSize:11 }}>No configuration required.</div>;
}

// ─── Connector field renderer ─────────────────────────────────────────────────
function ConnectorFieldInput({ field, value, onChange }: { field: ConnectorField; value: any; onChange: (v: any) => void }) {
  const displayValue = value !== undefined ? value : (field.default !== undefined ? field.default : '');

  if (field.type === 'select') return (
    <Field label={field.label} required={field.required} description={field.description}>
      <select value={displayValue} onChange={e => onChange(e.target.value)} style={inputStyle}>
        <option value="">— Select —</option>
        {field.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );

  if (field.type === 'text' || field.type === 'expression') return (
    <Field label={field.label} required={field.required} description={field.description}>
      <textarea value={displayValue} onChange={e => onChange(e.target.value)} rows={3}
        placeholder={field.placeholder || ''}
        style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 }} />
    </Field>
  );

  if (field.type === 'json') return (
    <Field label={field.label} required={field.required} description={field.description}>
      <textarea value={typeof displayValue === 'object' ? JSON.stringify(displayValue, null, 2) : (displayValue || '')}
        onChange={e => { try { onChange(JSON.parse(e.target.value)); } catch { onChange(e.target.value); } }}
        rows={4} placeholder="{}" style={{ ...inputStyle, resize:'vertical', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 }} />
    </Field>
  );

  if (field.type === 'boolean') return (
    <ToggleField label={field.label} description={field.description} value={!!displayValue} onChange={onChange} />
  );

  if (field.type === 'number') return (
    <Field label={field.label} required={field.required} description={field.description}>
      <input type="number" value={displayValue} onChange={e => onChange(Number(e.target.value))}
        placeholder={field.placeholder} style={{ ...inputStyle, width:140 }} />
    </Field>
  );

  return (
    <Field label={field.label} required={field.required} description={field.description}>
      <input value={displayValue} onChange={e => onChange(e.target.value)}
        placeholder={field.placeholder || ''} style={inputStyle} />
    </Field>
  );
}

// ─── Field wrapper ────────────────────────────────────────────────────────────
function Field({ label, required, description, children }: { label: string; required?: boolean; description?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom:14 }}>
      <div style={{ fontSize:10, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.06em', marginBottom:5, display:'flex', gap:4, alignItems:'center' }}>
        {label.toUpperCase()}
        {required && <span style={{ color:'var(--red)', fontSize:9 }}>*</span>}
      </div>
      {children}
      {description && <div style={{ fontSize:9, color:'var(--text3)', marginTop:3 }}>{description}</div>}
    </div>
  );
}

function ToggleField({ label, description, value, onChange }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div style={{ marginBottom:14, display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
      <div>
        <div style={{ fontSize:11, color:'var(--text)', fontFamily:"'Anybody', sans-serif", fontWeight:600 }}>{label}</div>
        {description && <div style={{ fontSize:9, color:'var(--text3)', marginTop:2 }}>{description}</div>}
      </div>
      <div
        onClick={() => onChange(!value)}
        style={{
          width:34, height:18, borderRadius:9, cursor:'pointer', flexShrink:0,
          background: value ? 'var(--accent)' : 'var(--surface3)',
          border:`1px solid ${value ? 'var(--accent)' : 'var(--border2)'}`,
          position:'relative', transition:'all 0.2s',
        }}
      >
        <div style={{
          width:12, height:12, borderRadius:'50%', background:'#fff',
          position:'absolute', top:2, left: value ? 18 : 2,
          transition:'left 0.2s',
        }} />
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width:'100%', padding:'7px 10px',
  background:'var(--surface3)', border:'1px solid var(--border2)',
  borderRadius:6, color:'var(--text)',
  fontFamily:"'IBM Plex Mono', monospace", fontSize:11,
  boxSizing:'border-box',
};
