import React, { useState, useEffect } from 'react';
import { credentialsApi, type Credential } from '../api/client';
import { CONNECTORS, CATEGORIES, getConnector } from '../data/connectors';
import { useStore } from '../store';
import toast from 'react-hot-toast';

export function CredentialManager() {
  const { credentials, setCredentials } = useStore();
  const [showAdd, setShowAdd] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [filterType, setFilterType] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    try { const r = await credentialsApi.list(); setCredentials(r.data); }
    catch (e: any) { toast.error(e.message); }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete credential "${name}"?`)) return;
    try { await credentialsApi.delete(id); setCredentials(credentials.filter(c => c.id !== id)); toast.success('Deleted'); }
    catch (e: any) { toast.error(e.message); }
  }

  async function handleTest(id: string) {
    setTesting(id);
    try {
      const r = await credentialsApi.test(id);
      if (r.data.valid) toast.success(`Valid! Fields: ${r.data.fields?.join(', ')}`);
      else toast.error(`Invalid: ${r.data.error}`);
    } catch (e: any) { toast.error(e.message); }
    finally { setTesting(null); }
  }

  const filtered = filterType ? credentials.filter(c => c.type === filterType) : credentials;
  const connectorTypes = [...new Set(CONNECTORS.filter(c => c.credentialSchema && c.credentialSchema.length > 0).map(c => c.type))];

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', background:'var(--bg)', overflow:'hidden' }}>
      {/* Header */}
      <div style={{ padding:'20px 28px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center', background:'var(--surface)' }}>
        <div>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:20 }}>Credentials</div>
          <div style={{ fontSize:11, color:'var(--text2)', marginTop:2 }}>Securely stored API keys and connection details (AES-256 encrypted)</div>
        </div>
        <button onClick={() => setShowAdd(true)} style={primaryBtn}>+ Add Credential</button>
      </div>

      {/* Filter + list */}
      <div style={{ flex:1, overflow:'auto', padding:24 }}>
        <div style={{ marginBottom:16, display:'flex', gap:8 }}>
          <select value={filterType} onChange={e => setFilterType(e.target.value)} style={{ ...selectStyle, width:200 }}>
            <option value="">All types</option>
            {connectorTypes.map(t => { const c = getConnector(t); return <option key={t} value={t}>{c?.icon} {c?.label || t}</option>; })}
          </select>
          <span style={{ fontSize:11, color:'var(--text3)', alignSelf:'center' }}>{filtered.length} credential{filtered.length !== 1 ? 's' : ''}</span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon="🔑" title="No credentials" subtitle="Add credentials to connect to external services." />
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(320px, 1fr))', gap:12 }}>
            {filtered.map(cred => {
              const connector = getConnector(cred.type);
              return (
                <div key={cred.id} style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:16, display:'flex', flexDirection:'column', gap:12 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <div style={{ width:36, height:36, borderRadius:8, background:(connector?.color || '#555') + '22', border:`1px solid ${connector?.color || '#555'}44`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, flexShrink:0 }}>
                      {connector?.icon || '🔑'}
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:14, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{cred.name}</div>
                      <div style={{ fontSize:10, color:'var(--text2)', marginTop:1 }}>{connector?.label || cred.type} {cred.isShared && <span style={{ color:'var(--green)', marginLeft:6 }}>● Shared</span>}</div>
                    </div>
                  </div>
                  <div style={{ display:'flex', gap:6 }}>
                    <button onClick={() => handleTest(cred.id)} disabled={testing === cred.id}
                      style={{ flex:1, padding:'6px', background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:5, color:'var(--text2)', cursor:'pointer', fontSize:10, fontFamily:"'IBM Plex Mono', monospace" }}>
                      {testing === cred.id ? '⟳ Testing...' : '⚡ Test'}
                    </button>
                    <button onClick={() => handleDelete(cred.id, cred.name)}
                      style={{ padding:'6px 10px', background:'var(--red-bg)', border:'1px solid var(--red)', borderRadius:5, color:'var(--red)', cursor:'pointer', fontSize:10, fontFamily:"'IBM Plex Mono', monospace" }}>
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add modal */}
      {showAdd && <AddCredentialModal onClose={() => setShowAdd(false)} onSaved={async () => { setShowAdd(false); await load(); }} />}
    </div>
  );
}

function AddCredentialModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [selectedType, setSelectedType] = useState('');
  const [name, setName] = useState('');
  const [isShared, setIsShared] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const connector = selectedType ? getConnector(selectedType) : null;
  const schema = connector?.credentialSchema || [];

  async function save() {
    if (!selectedType || !name) return toast.error('Name and type required');
    setSaving(true);
    try {
      await credentialsApi.create({ name, type: selectedType, data: fields, isShared });
      toast.success('Credential saved');
      onSaved();
    } catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  }

  const connectorsList = CONNECTORS.filter(c => c.credentialSchema && c.credentialSchema.length > 0);
  const byCategory = CATEGORIES.map(cat => ({
    ...cat,
    items: connectorsList.filter(c => c.category === cat.id),
  })).filter(cat => cat.items.length > 0);

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000 }}>
      <div style={{ background:'var(--surface)', border:'1px solid var(--border2)', borderRadius:14, width:520, maxHeight:'85vh', display:'flex', flexDirection:'column', animation:'fadeUp 0.2s ease' }}>
        <div style={{ padding:'18px 20px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:16 }}>Add Credential</div>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:18 }}>✕</button>
        </div>

        <div style={{ flex:1, overflow:'auto', padding:20 }}>
          {/* Type selector */}
          <div style={{ marginBottom:16 }}>
            <label style={labelStyle}>SERVICE</label>
            <select value={selectedType} onChange={e => { setSelectedType(e.target.value); setFields({}); }} style={{ ...selectStyle, width:'100%' }}>
              <option value="">— Select service —</option>
              {byCategory.map(cat => (
                <optgroup key={cat.id} label={`${cat.icon} ${cat.label}`}>
                  {cat.items.map(c => <option key={c.type} value={c.type}>{c.icon} {c.label}</option>)}
                </optgroup>
              ))}
            </select>
          </div>

          {selectedType && (
            <>
              <div style={{ marginBottom:16 }}>
                <label style={labelStyle}>CREDENTIAL NAME</label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder={`My ${connector?.label} Credential`}
                  style={{ ...inputSt, width:'100%' }} />
              </div>

              {schema.map(field => (
                <div key={field.name} style={{ marginBottom:14 }}>
                  <label style={labelStyle}>
                    {field.label.toUpperCase()} {field.required && <span style={{ color:'var(--red)' }}>*</span>}
                  </label>
                  <input
                    type={field.type === 'password' ? 'password' : 'text'}
                    value={fields[field.name] || ''}
                    onChange={e => setFields(p => ({ ...p, [field.name]: e.target.value }))}
                    style={{ ...inputSt, width:'100%' }}
                  />
                </div>
              ))}

              <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:4 }}>
                <input type="checkbox" id="shared" checked={isShared} onChange={e => setIsShared(e.target.checked)} />
                <label htmlFor="shared" style={{ fontSize:11, color:'var(--text2)', cursor:'pointer' }}>Share with all workflows in this tenant</label>
              </div>
            </>
          )}
        </div>

        <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border)', display:'flex', gap:8, justifyContent:'flex-end' }}>
          <button onClick={onClose} style={ghostBtn}>Cancel</button>
          <button onClick={save} disabled={saving || !selectedType || !name} style={primaryBtn}>
            {saving ? 'Saving...' : 'Save Credential'}
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) {
  return (
    <div style={{ textAlign:'center', padding:60, color:'var(--text3)' }}>
      <div style={{ fontSize:48, marginBottom:12 }}>{icon}</div>
      <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:16, color:'var(--text2)', marginBottom:6 }}>{title}</div>
      <div style={{ fontSize:12 }}>{subtitle}</div>
    </div>
  );
}

const primaryBtn: React.CSSProperties = { padding:'8px 18px', background:'var(--accent)', border:'none', borderRadius:7, color:'#fff', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600, cursor:'pointer', letterSpacing:'0.04em' };
const ghostBtn: React.CSSProperties = { padding:'8px 16px', background:'none', border:'1px solid var(--border2)', borderRadius:7, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, cursor:'pointer' };
const selectStyle: React.CSSProperties = { background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', padding:'7px 10px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 };
const inputSt: React.CSSProperties = { background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', padding:'7px 10px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, boxSizing:'border-box' };
const labelStyle: React.CSSProperties = { display:'block', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:5 };
