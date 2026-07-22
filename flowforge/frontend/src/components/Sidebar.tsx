// src/components/Sidebar.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { useStore } from '../store';
import { workflowsApi, executionsApi, type Workflow, type Execution } from '../api/client';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';

const STATUS_COLORS: Record<string, string> = {
  QUEUED:'#f5a342', RUNNING:'#3d8bff', SUCCESS:'#1ed97a',
  FAILED:'#f75656', CANCELLED:'#7a8aaa', TIMEOUT:'#f75656',
};

const TRIGGER_COLOR: Record<string, string> = {
  manual:'var(--text3)', webhook:'var(--green)', cron:'var(--orange)',
};

export function Sidebar() {
  const {
    sidebarTab, setSidebarTab,
    workflows, setWorkflows,
    activeWorkflow, setActiveWorkflow,
    executions, setExecutions,
    setSelectedExecution, setRightPanel,
    workspaces,
  } = useStore();

  const [loading, setLoading]     = useState(false);
  const [search, setSearch]       = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterWs, setFilterWs]   = useState('');
  const [sortBy, setSortBy]       = useState<'updated'|'name'|'runs'>('updated');
  const [exPage, setExPage]       = useState(1);
  const [exTotal, setExTotal]     = useState(0);
  const [exFilter, setExFilter]   = useState('');

  useEffect(() => {
    if (sidebarTab === 'workflows') loadWorkflows();
    if (sidebarTab === 'executions') loadExecutions();
  }, [sidebarTab]);

  useEffect(() => {
    if (sidebarTab === 'executions') loadExecutions();
  }, [exPage, exFilter]);

  async function loadWorkflows() {
    setLoading(true);
    try {
      const r = await workflowsApi.list({ limit: 100 });
      setWorkflows(r.data.data);
    } catch (e: any) { toast.error(e.message); }
    finally { setLoading(false); }
  }

  async function loadExecutions() {
    setLoading(true);
    try {
      const params: any = { limit: 15, page: exPage };
      if (exFilter) params.status = exFilter;
      const r = await executionsApi.list(params);
      setExecutions(r.data.data);
      setExTotal(r.data.total);
    } catch (e: any) { toast.error(e.message); }
    finally { setLoading(false); }
  }

  async function createWorkflow() {
    const name = prompt('Workflow name:');
    if (!name) return;
    try {
      const res = await workflowsApi.create({
        name, triggerType: 'manual',
        definition: {
          nodes: [{ id:'node-trigger', type:'trigger', name:'Start', position:{ x:80, y:200 }, config:{ type:'manual', sampleData:{} } }],
          edges: [],
        },
      });
      setWorkflows([res.data, ...workflows]);
      setActiveWorkflow(res.data);
      toast.success('Workflow created');
    } catch (e: any) { toast.error(e.message); }
  }

  async function duplicateWorkflow(wf: Workflow, e: React.MouseEvent) {
    e.stopPropagation();
    try {
      const res = await workflowsApi.create({
        ...wf,
        id: undefined as any,
        name: `${wf.name} (copy)`,
        isActive: false,
        webhookPath: undefined,
      });
      setWorkflows([res.data, ...workflows]);
      toast.success('Duplicated');
    } catch (e: any) { toast.error(e.message); }
  }

  async function deleteWorkflow(wf: Workflow, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm(`Delete "${wf.name}"?`)) return;
    try {
      await workflowsApi.delete(wf.id);
      setWorkflows(workflows.filter(w => w.id !== wf.id));
      if (activeWorkflow?.id === wf.id) setActiveWorkflow(null);
      toast.success('Deleted');
    } catch (e: any) { toast.error(e.message); }
  }

  // Collect all unique tags
  const allTags = [...new Set(workflows.flatMap(w => w.tags || []))];

  // Filter + sort workflows
  let filteredWf = workflows.filter(wf => {
    const matchSearch = !search || wf.name.toLowerCase().includes(search.toLowerCase());
    const matchTag    = !filterTag || (wf.tags || []).includes(filterTag);
    return matchSearch && matchTag;
  });
  if (sortBy === 'name')    filteredWf = [...filteredWf].sort((a, b) => a.name.localeCompare(b.name));
  if (sortBy === 'updated') filteredWf = [...filteredWf].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  if (sortBy === 'runs')    filteredWf = [...filteredWf].sort((a, b) => (b._count?.executions || 0) - (a._count?.executions || 0));

  const exPages = Math.ceil(exTotal / 15);

  return (
    <div style={{ width:262, background:'var(--surface)', borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column', flexShrink:0, overflow:'hidden' }}>
      {/* Tabs */}
      <div style={{ display:'flex', borderBottom:'1px solid var(--border)', flexShrink:0 }}>
        {(['workflows', 'executions'] as const).map(tab => (
          <button key={tab} onClick={() => setSidebarTab(tab)} style={{
            flex:1, padding:'10px 0', background:'none', border:'none',
            borderBottom: sidebarTab===tab ? '2px solid var(--accent)' : '2px solid transparent',
            color: sidebarTab===tab ? 'var(--text)' : 'var(--text2)',
            cursor:'pointer', fontSize:10, fontFamily:"'IBM Plex Mono', monospace",
            fontWeight:600, letterSpacing:'0.08em', textTransform:'uppercase',
          }}>{tab}</button>
        ))}
      </div>

      {/* ── WORKFLOWS TAB ────────────────────────────────────────────────────── */}
      {sidebarTab === 'workflows' && (
        <>
          <div style={{ padding:'10px 10px 6px', flexShrink:0 }}>
            <button onClick={createWorkflow} style={{ width:'100%', padding:'7px 12px', background:'var(--accent)', border:'none', borderRadius:6, color:'#fff', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600, cursor:'pointer', letterSpacing:'0.04em', marginBottom:8, boxShadow:'0 0 8px var(--glow)' }}>
              + New Workflow
            </button>
            {/* Search */}
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search workflows..." style={{ width:'100%', padding:'6px 10px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:5, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:10, boxSizing:'border-box', marginBottom:6 }} />
            {/* Filter row */}
            <div style={{ display:'flex', gap:5 }}>
              <select value={sortBy} onChange={e => setSortBy(e.target.value as any)}
                style={{ flex:1, ...selStyle }}>
                <option value="updated">Recent</option>
                <option value="name">A–Z</option>
                <option value="runs">Most runs</option>
              </select>
              {allTags.length > 0 && (
                <select value={filterTag} onChange={e => setFilterTag(e.target.value)} style={{ flex:1, ...selStyle }}>
                  <option value="">All tags</option>
                  {allTags.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
            </div>
          </div>

          {/* Workflow list */}
          <div style={{ flex:1, overflowY:'auto', padding:'4px 8px 8px' }}>
            {loading ? (
              <div style={{ textAlign:'center', padding:20, color:'var(--text3)', fontSize:11 }}>Loading…</div>
            ) : filteredWf.length === 0 ? (
              <div style={{ textAlign:'center', padding:24, color:'var(--text3)', fontSize:11 }}>
                {search ? 'No workflows match your search.' : 'No workflows yet. Create one to start.'}
              </div>
            ) : (
              filteredWf.map(wf => (
                <WorkflowItem
                  key={wf.id} wf={wf}
                  isActive={activeWorkflow?.id === wf.id}
                  onClick={() => setActiveWorkflow(wf)}
                  onDelete={e => deleteWorkflow(wf, e)}
                  onDuplicate={e => duplicateWorkflow(wf, e)}
                />
              ))
            )}
          </div>

          {/* Footer stats */}
          <div style={{ padding:'8px 12px', borderTop:'1px solid var(--border)', fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", display:'flex', justifyContent:'space-between' }}>
            <span>{filteredWf.length} / {workflows.length} workflows</span>
            <span>{workflows.filter(w => w.isActive).length} active</span>
          </div>
        </>
      )}

      {/* ── EXECUTIONS TAB ───────────────────────────────────────────────────── */}
      {sidebarTab === 'executions' && (
        <>
          <div style={{ padding:'10px 10px 6px', flexShrink:0 }}>
            <div style={{ display:'flex', gap:5, marginBottom:6 }}>
              <select value={exFilter} onChange={e => { setExFilter(e.target.value); setExPage(1); }} style={{ flex:1, ...selStyle }}>
                <option value="">All statuses</option>
                {['QUEUED','RUNNING','SUCCESS','FAILED','CANCELLED'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <button onClick={loadExecutions} style={{ padding:'5px 8px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:5, color:'var(--text2)', cursor:'pointer', fontSize:12 }}>↻</button>
            </div>
          </div>

          <div style={{ flex:1, overflowY:'auto', padding:'0 8px 8px' }}>
            {loading ? (
              <div style={{ textAlign:'center', padding:20, color:'var(--text3)' }}>Loading…</div>
            ) : executions.length === 0 ? (
              <div style={{ textAlign:'center', padding:24, color:'var(--text3)', fontSize:11 }}>No executions yet.</div>
            ) : (
              executions.map(ex => (
                <ExecutionItem key={ex.id} ex={ex}
                  onClick={() => { setSelectedExecution(ex); setRightPanel('execution-detail'); }} />
              ))
            )}
          </div>

          {/* Pagination */}
          {exPages > 1 && (
            <div style={{ padding:'8px 12px', borderTop:'1px solid var(--border)', display:'flex', alignItems:'center', gap:6, justifyContent:'center' }}>
              <button disabled={exPage <= 1} onClick={() => setExPage(p => p - 1)} style={pgBtn}>←</button>
              <span style={{ fontSize:10, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace" }}>{exPage} / {exPages}</span>
              <button disabled={exPage >= exPages} onClick={() => setExPage(p => p + 1)} style={pgBtn}>→</button>
            </div>
          )}

          <div style={{ padding:'6px 12px', borderTop:'1px solid var(--border)', fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace" }}>
            {exTotal} total executions
          </div>
        </>
      )}
    </div>
  );
}

// ─── Workflow item ────────────────────────────────────────────────────────────
function WorkflowItem({ wf, isActive, onClick, onDelete, onDuplicate }: {
  wf: Workflow; isActive: boolean; onClick: () => void;
  onDelete: (e: React.MouseEvent) => void; onDuplicate: (e: React.MouseEvent) => void;
}) {
  const [hover, setHover] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setMenuOpen(false); }}
      style={{ padding:'9px 10px', borderRadius:7, marginBottom:3, cursor:'pointer', background: isActive ? 'var(--surface3)' : hover ? 'var(--surface2)' : 'transparent', border:`1px solid ${isActive ? 'var(--border2)' : 'transparent'}`, transition:'all 0.1s', position:'relative' }}
    >
      <div style={{ display:'flex', alignItems:'flex-start', gap:6 }}>
        {/* Active dot */}
        <span style={{ width:6, height:6, borderRadius:'50%', background: wf.isActive ? 'var(--green)' : 'var(--text3)', flexShrink:0, marginTop:4 }} />

        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:700, fontSize:12, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', color:'var(--text)' }}>
            {wf.name}
          </div>
          <div style={{ fontSize:9, color:'var(--text2)', marginTop:2, display:'flex', gap:8, fontFamily:"'IBM Plex Mono', monospace" }}>
            <span style={{ color: TRIGGER_COLOR[wf.triggerType] || 'var(--text3)' }}>{wf.triggerType}</span>
            {wf._count && <span>{wf._count.executions} runs</span>}
            <span style={{ color:'var(--text3)' }}>v{wf.version || 1}</span>
          </div>
          {/* Tags */}
          {(wf.tags || []).length > 0 && (
            <div style={{ display:'flex', gap:3, marginTop:4, flexWrap:'wrap' }}>
              {(wf.tags || []).slice(0, 3).map(tag => (
                <span key={tag} style={{ fontSize:8, background:'var(--surface3)', border:'1px solid var(--border2)', borderRadius:3, padding:'1px 5px', color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace" }}>{tag}</span>
              ))}
            </div>
          )}
        </div>

        {/* Context menu trigger */}
        {hover && (
          <div style={{ position:'relative' }}>
            <button
              onClick={e => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
              style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:14, padding:'0 2px', lineHeight:1 }}
            >⋯</button>
            {menuOpen && (
              <div style={{ position:'absolute', right:0, top:'100%', background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:7, padding:4, zIndex:100, minWidth:130, boxShadow:'0 8px 24px rgba(0,0,0,0.4)' }}>
                {[
                  { label:'Duplicate', action: onDuplicate, color:'var(--text)' },
                  { label:'Delete',    action: onDelete,    color:'var(--red)' },
                ].map(item => (
                  <div key={item.label} onClick={item.action}
                    style={{ padding:'7px 10px', cursor:'pointer', borderRadius:5, fontSize:11, color:item.color, fontFamily:"'Anybody', sans-serif", fontWeight:600 }}
                    onMouseEnter={e => (e.currentTarget.style.background='var(--surface3)')}
                    onMouseLeave={e => (e.currentTarget.style.background='transparent')}
                  >{item.label}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Execution item ───────────────────────────────────────────────────────────
function ExecutionItem({ ex, onClick }: { ex: Execution; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  const color = STATUS_COLORS[ex.status] || 'var(--text2)';
  return (
    <div onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ padding:'8px 10px', borderRadius:7, marginBottom:3, cursor:'pointer', background: hover ? 'var(--surface2)' : 'transparent', border:'1px solid transparent', transition:'all 0.1s' }}>
      <div style={{ display:'flex', alignItems:'center', gap:7 }}>
        <span style={{ width:7, height:7, borderRadius:'50%', background:color, flexShrink:0,
          boxShadow: ex.status === 'RUNNING' ? `0 0 7px ${color}` : 'none',
          animation: ex.status === 'RUNNING' ? 'blink 0.8s ease infinite' : 'none' }} />
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:11, fontFamily:"'Anybody', sans-serif", fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
            {ex.workflow?.name || ex.workflowId.slice(0,14)}
          </div>
          <div style={{ fontSize:9, color:'var(--text2)', marginTop:1, display:'flex', gap:7, fontFamily:"'IBM Plex Mono', monospace" }}>
            <span style={{ color }}>{ex.status}</span>
            {ex.durationMs && <span>{ex.durationMs}ms</span>}
            {(ex.retryCount || 0) > 0 && <span style={{ color:'var(--orange)' }}>↻{ex.retryCount}</span>}
            <span style={{ color:'var(--text3)' }}>{formatDistanceToNow(new Date(ex.createdAt), { addSuffix:true })}</span>
          </div>
        </div>
        <span style={{ fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace" }}>{ex.trigger}</span>
      </div>
    </div>
  );
}

const selStyle: React.CSSProperties = { background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:5, color:'var(--text)', padding:'5px 7px', fontFamily:"'IBM Plex Mono', monospace", fontSize:10, boxSizing:'border-box' };
const pgBtn: React.CSSProperties = { padding:'4px 10px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:5, color:'var(--text2)', cursor:'pointer', fontSize:12, fontFamily:"'IBM Plex Mono', monospace" };
