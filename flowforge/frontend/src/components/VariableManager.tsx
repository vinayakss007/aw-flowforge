import React, { useState, useEffect } from 'react';
import { variablesApi, type Variable } from '../api/client';
import { useStore } from '../store';
import toast from 'react-hot-toast';

export function VariableManager() {
  const { variables, setVariables } = useStore();
  const [showAdd, setShowAdd] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    try { const r = await variablesApi.list(); setVariables(r.data); }
    catch (e: any) { toast.error(e.message); }
  }

  async function handleDelete(id: string, key: string) {
    if (!confirm(`Delete variable "${key}"?`)) return;
    try { await variablesApi.delete(id); setVariables(variables.filter(v => v.id !== id)); toast.success('Deleted'); }
    catch (e: any) { toast.error(e.message); }
  }

  async function saveEdit(id: string) {
    try { await variablesApi.update(id, { value: editValue }); await load(); setEditId(null); toast.success('Updated'); }
    catch (e: any) { toast.error(e.message); }
  }

  const tenantVars = variables.filter(v => v.scope === 'tenant');
  const workflowVars = variables.filter(v => v.scope === 'workflow');

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', background:'var(--bg)', overflow:'hidden' }}>
      <div style={{ padding:'20px 28px', borderBottom:'1px solid var(--border)', background:'var(--surface)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:20 }}>Variables</div>
          <div style={{ fontSize:11, color:'var(--text2)', marginTop:2 }}>Reusable values accessible in all workflows via $env.KEY or $vars.KEY</div>
        </div>
        <button onClick={() => setShowAdd(true)} style={primaryBtn}>+ Add Variable</button>
      </div>

      <div style={{ flex:1, overflow:'auto', padding:24 }}>
        <VarSection
          title="Tenant Variables" subtitle="Available across all workflows"
          vars={tenantVars} editId={editId} editValue={editValue}
          onEdit={(v: any) => { setEditId(v.id); setEditValue(v.value === '••••••••' ? '' : v.value); }}
          onSaveEdit={saveEdit}
          onCancelEdit={() => setEditId(null)}
          onEditValueChange={setEditValue}
          onDelete={handleDelete}
        />
        <VarSection
          title="Workflow Variables" subtitle="Scoped to a specific workflow"
          vars={workflowVars} editId={editId} editValue={editValue}
          onEdit={(v: any) => { setEditId(v.id); setEditValue(v.value === '••••••••' ? '' : v.value); }}
          onSaveEdit={saveEdit}
          onCancelEdit={() => setEditId(null)}
          onEditValueChange={setEditValue}
          onDelete={handleDelete}
        />
      </div>

      {showAdd && <AddVariableModal onClose={() => setShowAdd(false)} onSaved={async () => { setShowAdd(false); await load(); }} />}
    </div>
  );
}

function VarSection({ title, subtitle, vars, editId, editValue, onEdit, onSaveEdit, onCancelEdit, onEditValueChange, onDelete }: any) {
  return (
    <div style={{ marginBottom:32 }}>
      <div style={{ marginBottom:12 }}>
        <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:15 }}>{title}</div>
        <div style={{ fontSize:11, color:'var(--text3)' }}>{subtitle}</div>
      </div>

      {vars.length === 0 ? (
        <div style={{ padding:'16px 0', color:'var(--text3)', fontSize:11 }}>No {title.toLowerCase()} yet.</div>
      ) : (
        <div style={{ border:'1px solid var(--border)', borderRadius:10, overflow:'hidden' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ background:'var(--surface2)' }}>
                {['KEY','VALUE','SECRET','SCOPE',''].map(h => (
                  <th key={h} style={{ padding:'8px 14px', textAlign:'left', fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.1em', borderBottom:'1px solid var(--border)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {vars.map((v: Variable, i: number) => (
                <tr key={v.id} style={{ background: i % 2 ? 'var(--surface2)' : 'var(--surface)', borderBottom:'1px solid var(--border)' }}>
                  <td style={{ padding:'10px 14px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, color:'var(--cyan)' }}>{v.key}</td>
                  <td style={{ padding:'10px 14px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, maxWidth:280 }}>
                    {editId === v.id ? (
                      <input value={editValue} onChange={e => onEditValueChange(e.target.value)}
                        type={v.isSecret ? 'password' : 'text'}
                        style={{ background:'var(--surface3)', border:'1px solid var(--accent)', borderRadius:4, color:'var(--text)', padding:'4px 8px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, width:200 }} />
                    ) : (
                      <span style={{ color: v.isSecret ? 'var(--text3)' : 'var(--text)' }}>{v.value}</span>
                    )}
                  </td>
                  <td style={{ padding:'10px 14px' }}>
                    {v.isSecret ? <span style={{ fontSize:9, color:'var(--orange)', background:'var(--orange-bg)', padding:'2px 6px', borderRadius:4 }}>SECRET</span> : '—'}
                  </td>
                  <td style={{ padding:'10px 14px', fontSize:10, color:'var(--text3)' }}>{v.scope}</td>
                  <td style={{ padding:'10px 14px', display:'flex', gap:6, justifyContent:'flex-end' }}>
                    {editId === v.id ? (
                      <>
                        <button onClick={() => onSaveEdit(v.id)} style={{ ...actionBtn, background:'var(--green)', color:'#000', borderColor:'var(--green)' }}>Save</button>
                        <button onClick={onCancelEdit} style={actionBtn}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => onEdit(v)} style={actionBtn}>Edit</button>
                        <button onClick={() => onDelete(v.id, v.key)} style={{ ...actionBtn, color:'var(--red)', borderColor:'var(--red)' }}>Del</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AddVariableModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [isSecret, setIsSecret] = useState(false);
  const [scope, setScope] = useState<'tenant'|'workflow'>('tenant');
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!key || !value) return toast.error('Key and value required');
    setSaving(true);
    try { await variablesApi.create({ key, value, isSecret, scope }); toast.success('Variable created'); onSaved(); }
    catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000 }}>
      <div style={{ background:'var(--surface)', border:'1px solid var(--border2)', borderRadius:14, width:420, animation:'fadeUp 0.2s ease' }}>
        <div style={{ padding:'18px 20px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:16 }}>Add Variable</div>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:18 }}>✕</button>
        </div>
        <div style={{ padding:20 }}>
          {[['KEY', key, setKey, 'MY_API_KEY', 'text'], ['VALUE', value, setValue, 'my-secret-value', isSecret ? 'password' : 'text']].map(([label, val, setVal, placeholder, type]) => (
            <div key={label as string} style={{ marginBottom:14 }}>
              <label style={labelSt}>{label as string}</label>
              <input value={val as string} onChange={e => (setVal as any)(e.target.value)} type={type as string}
                placeholder={placeholder as string} style={{ ...inpSt, width:'100%' }} />
            </div>
          ))}
          <div style={{ marginBottom:14 }}>
            <label style={labelSt}>SCOPE</label>
            <select value={scope} onChange={e => setScope(e.target.value as any)} style={{ ...inpSt, width:'100%' }}>
              <option value="tenant">Tenant (all workflows)</option>
              <option value="workflow">Workflow (specific workflow)</option>
            </select>
          </div>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <input type="checkbox" id="secret" checked={isSecret} onChange={e => setIsSecret(e.target.checked)} />
            <label htmlFor="secret" style={{ fontSize:11, color:'var(--text2)', cursor:'pointer' }}>Secret (masked in UI)</label>
          </div>
        </div>
        <div style={{ padding:'12px 20px', borderTop:'1px solid var(--border)', display:'flex', gap:8, justifyContent:'flex-end' }}>
          <button onClick={onClose} style={ghostBt}>Cancel</button>
          <button onClick={save} disabled={saving} style={primaryBtn}>{saving ? 'Saving...' : 'Save Variable'}</button>
        </div>
      </div>
    </div>
  );
}

const primaryBtn: React.CSSProperties = { padding:'8px 18px', background:'var(--accent)', border:'none', borderRadius:7, color:'#fff', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600, cursor:'pointer' };
const ghostBt: React.CSSProperties = { padding:'8px 16px', background:'none', border:'1px solid var(--border2)', borderRadius:7, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, cursor:'pointer' };
const actionBtn: React.CSSProperties = { background:'none', border:'1px solid var(--border2)', borderRadius:4, color:'var(--text2)', cursor:'pointer', fontSize:9, padding:'3px 8px', fontFamily:"'IBM Plex Mono', monospace" };
const inpSt: React.CSSProperties = { background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', padding:'7px 10px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, boxSizing:'border-box' };
const labelSt: React.CSSProperties = { display:'block', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:6 };
