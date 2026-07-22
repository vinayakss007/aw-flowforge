import React, { useState, useEffect } from 'react';
import { workspacesApi, workflowsApi, type Workspace, type Workflow } from '../api/client';
import { useStore } from '../store';
import toast from 'react-hot-toast';

const COLORS = ['#3d8bff','#1ed97a','#f5a342','#9d7af5','#f75656','#42d8f5','#f5d742','#ff6b8a'];
const ICONS  = ['📁','🚀','⚡','🔬','💼','🎯','🛠️','📊','🌐','🔒'];

export function WorkspaceManager() {
  const { workspaces, setWorkspaces } = useStore();
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState<Workspace | null>(null);
  const [wsWorkflows, setWsWorkflows] = useState<Workflow[]>([]);
  const [allWorkflows, setAllWorkflows] = useState<Workflow[]>([]);

  useEffect(() => { load(); }, []);
  useEffect(() => { if (selected) loadWsWorkflows(); }, [selected]);

  async function load() {
    try {
      const [ws, wf] = await Promise.all([workspacesApi.list(), workflowsApi.list({ limit: 100 })]);
      setWorkspaces(ws.data);
      setAllWorkflows(wf.data.data);
    } catch (e: any) { toast.error(e.message); }
  }

  async function loadWsWorkflows() {
    if (!selected) return;
    try { const r = await workspacesApi.getWorkflows(selected.id); setWsWorkflows(r.data); }
    catch { setWsWorkflows([]); }
  }

  async function deleteWorkspace(ws: Workspace) {
    if (!confirm(`Delete workspace "${ws.name}"?`)) return;
    try { await workspacesApi.delete(ws.id); await load(); if (selected?.id === ws.id) setSelected(null); toast.success('Deleted'); }
    catch (e: any) { toast.error(e.message); }
  }

  async function addToWorkspace(wfId: string) {
    if (!selected) return;
    try { await workspacesApi.addWorkflow(selected.id, wfId); await loadWsWorkflows(); toast.success('Added to workspace'); }
    catch (e: any) { toast.error(e.message); }
  }

  async function removeFromWorkspace(wfId: string) {
    if (!selected) return;
    try { await workspacesApi.removeWorkflow(selected.id, wfId); await loadWsWorkflows(); toast.success('Removed'); }
    catch (e: any) { toast.error(e.message); }
  }

  const wsWfIds = new Set(wsWorkflows.map(w => w.id));
  const available = allWorkflows.filter(w => !wsWfIds.has(w.id));

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', background:'var(--bg)', overflow:'hidden' }}>
      <div style={{ padding:'20px 28px', borderBottom:'1px solid var(--border)', background:'var(--surface)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:20 }}>Workspaces</div>
          <div style={{ fontSize:11, color:'var(--text2)', marginTop:2 }}>Organize workflows into folders and projects</div>
        </div>
        <button onClick={() => setShowAdd(true)} style={primaryBtn}>+ New Workspace</button>
      </div>

      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
        {/* Workspace list */}
        <div style={{ width:280, borderRight:'1px solid var(--border)', overflowY:'auto', padding:12 }}>
          {workspaces.length === 0 ? (
            <div style={{ textAlign:'center', padding:32, color:'var(--text3)', fontSize:11 }}>No workspaces yet</div>
          ) : workspaces.map(ws => (
            <WorkspaceCard
              key={ws.id} ws={ws}
              isSelected={selected?.id === ws.id}
              onClick={() => setSelected(ws)}
              onDelete={() => deleteWorkspace(ws)}
            />
          ))}
        </div>

        {/* Workspace detail */}
        <div style={{ flex:1, overflowY:'auto', padding:24 }}>
          {!selected ? (
            <div style={{ textAlign:'center', paddingTop:60, color:'var(--text3)' }}>
              <div style={{ fontSize:36, marginBottom:12 }}>📁</div>
              <div style={{ fontSize:14, color:'var(--text2)' }}>Select a workspace</div>
            </div>
          ) : (
            <>
              <div style={{ marginBottom:20, display:'flex', alignItems:'center', gap:14 }}>
                <div style={{ width:48, height:48, borderRadius:12, background:(selected.color || '#3d8bff') + '22', border:`2px solid ${selected.color || '#3d8bff'}44`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:24 }}>
                  {selected.icon || '📁'}
                </div>
                <div>
                  <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:18 }}>{selected.name}</div>
                  {selected.description && <div style={{ fontSize:12, color:'var(--text2)', marginTop:2 }}>{selected.description}</div>}
                </div>
              </div>

              {/* Workflows in this workspace */}
              <div style={{ marginBottom:16, fontSize:11, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.08em' }}>
                WORKFLOWS IN THIS WORKSPACE ({wsWorkflows.length})
              </div>
              {wsWorkflows.map(wf => (
                <div key={wf.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 14px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:8, marginBottom:6 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <span style={{ width:8, height:8, borderRadius:'50%', background: wf.isActive ? 'var(--green)' : 'var(--text3)', flexShrink:0 }} />
                    <div>
                      <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:600, fontSize:13 }}>{wf.name}</div>
                      <div style={{ fontSize:9, color:'var(--text3)' }}>{wf.triggerType}</div>
                    </div>
                  </div>
                  <button onClick={() => removeFromWorkspace(wf.id)} style={{ background:'none', border:'1px solid var(--border)', borderRadius:5, color:'var(--text2)', cursor:'pointer', fontSize:10, padding:'4px 8px', fontFamily:"'IBM Plex Mono', monospace" }}>
                    Remove
                  </button>
                </div>
              ))}

              {/* Add workflows */}
              {available.length > 0 && (
                <>
                  <div style={{ marginTop:20, marginBottom:10, fontSize:11, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", letterSpacing:'0.08em' }}>
                    ADD WORKFLOWS
                  </div>
                  {available.map(wf => (
                    <div key={wf.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'8px 12px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:8, marginBottom:4, opacity:0.8 }}>
                      <div style={{ fontFamily:"'Anybody', sans-serif", fontSize:12 }}>{wf.name}</div>
                      <button onClick={() => addToWorkspace(wf.id)} style={{ background:'var(--surface3)', border:'1px solid var(--border2)', borderRadius:5, color:'var(--text)', cursor:'pointer', fontSize:10, padding:'4px 8px', fontFamily:"'IBM Plex Mono', monospace" }}>
                        + Add
                      </button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {showAdd && <AddWorkspaceModal onClose={() => setShowAdd(false)} onSaved={async () => { setShowAdd(false); await load(); }} />}
    </div>
  );
}

function WorkspaceCard({ ws, isSelected, onClick, onDelete }: { ws: Workspace; isSelected: boolean; onClick: () => void; onDelete: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <div onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ padding:'10px 12px', borderRadius:8, marginBottom:4, cursor:'pointer', display:'flex', alignItems:'center', gap:10, background: isSelected ? 'var(--surface2)' : hover ? 'var(--surface2)' : 'transparent', border:`1px solid ${isSelected ? 'var(--border2)' : 'transparent'}`, transition:'all 0.1s' }}>
      <span style={{ fontSize:18, flexShrink:0 }}>{ws.icon || '📁'}</span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:600, fontSize:13, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ws.name}</div>
        <div style={{ fontSize:9, color:'var(--text3)' }}>{ws._count?.workflows || 0} workflows</div>
      </div>
      {hover && (
        <button onClick={e => { e.stopPropagation(); onDelete(); }} style={{ background:'none', border:'none', color:'var(--red)', cursor:'pointer', fontSize:12, opacity:0.7 }}>✕</button>
      )}
    </div>
  );
}

function AddWorkspaceModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [icon, setIcon] = useState(ICONS[0]);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name) return toast.error('Name required');
    setSaving(true);
    try { await workspacesApi.create({ name, description, color, icon }); toast.success('Workspace created'); onSaved(); }
    catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000 }}>
      <div style={{ background:'var(--surface)', border:'1px solid var(--border2)', borderRadius:14, width:420, animation:'fadeUp 0.2s ease' }}>
        <div style={{ padding:'18px 20px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:16 }}>New Workspace</div>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:18 }}>✕</button>
        </div>
        <div style={{ padding:20 }}>
          <div style={{ marginBottom:14 }}>
            <label style={labelSt}>NAME</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="My Workspace" style={{ ...inpSt, width:'100%' }} />
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={labelSt}>DESCRIPTION (optional)</label>
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="What this workspace is for..." style={{ ...inpSt, width:'100%' }} />
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={labelSt}>COLOR</label>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
              {COLORS.map(c => (
                <div key={c} onClick={() => setColor(c)} style={{ width:24, height:24, borderRadius:6, background:c, cursor:'pointer', border: color===c ? '2px solid white' : '2px solid transparent', boxSizing:'border-box' }} />
              ))}
            </div>
          </div>
          <div style={{ marginBottom:14 }}>
            <label style={labelSt}>ICON</label>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
              {ICONS.map(ic => (
                <div key={ic} onClick={() => setIcon(ic)} style={{ width:32, height:32, borderRadius:6, background: icon===ic ? 'var(--accent)' : 'var(--surface3)', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', fontSize:16, border:`1px solid ${icon===ic ? 'var(--accent)' : 'var(--border)'}` }}>{ic}</div>
              ))}
            </div>
          </div>
        </div>
        <div style={{ padding:'12px 20px', borderTop:'1px solid var(--border)', display:'flex', gap:8, justifyContent:'flex-end' }}>
          <button onClick={onClose} style={ghostBt}>Cancel</button>
          <button onClick={save} disabled={saving} style={primaryBtn}>{saving ? 'Creating...' : 'Create Workspace'}</button>
        </div>
      </div>
    </div>
  );
}

const primaryBtn: React.CSSProperties = { padding:'8px 18px', background:'var(--accent)', border:'none', borderRadius:7, color:'#fff', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600, cursor:'pointer' };
const ghostBt: React.CSSProperties = { padding:'8px 16px', background:'none', border:'1px solid var(--border2)', borderRadius:7, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, cursor:'pointer' };
const inpSt: React.CSSProperties = { background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', padding:'7px 10px', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, boxSizing:'border-box' };
const labelSt: React.CSSProperties = { display:'block', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:6 };
