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
    <div className="w-[280px] bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 overflow-hidden z-10 shadow-lg">
      {/* Tabs */}
      <div className="flex border-b border-slate-800 shrink-0">
        {(['workflows', 'executions'] as const).map(tab => (
          <button key={tab} onClick={() => setSidebarTab(tab)}
            className={`flex-1 py-3 text-[10px] font-mono font-bold tracking-widest uppercase transition-colors border-b-2 ${sidebarTab === tab ? 'border-blue-500 text-slate-100' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── WORKFLOWS TAB ────────────────────────────────────────────────────── */}
      {sidebarTab === 'workflows' && (
        <>
          <div className="p-3 shrink-0">
            <button onClick={createWorkflow} className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-mono text-xs font-bold rounded-lg mb-3 transition-colors shadow-md flex items-center justify-center gap-2">
              + New Workflow
            </button>
            {/* Search */}
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search workflows..."
              className="w-full py-1.5 px-3 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 font-mono text-[11px] mb-2 focus:outline-none focus:border-blue-500 transition-colors"
            />
            {/* Filter row */}
            <div className="flex gap-2">
              <select value={sortBy} onChange={e => setSortBy(e.target.value as any)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg text-slate-300 py-1 px-2 font-mono text-[10px] focus:outline-none focus:border-blue-500 appearance-none cursor-pointer">
                <option value="updated">Recent</option>
                <option value="name">A–Z</option>
                <option value="runs">Most runs</option>
              </select>
              {allTags.length > 0 && (
                <select value={filterTag} onChange={e => setFilterTag(e.target.value)} className="flex-1 bg-slate-950 border border-slate-800 rounded-lg text-slate-300 py-1 px-2 font-mono text-[10px] focus:outline-none focus:border-blue-500 appearance-none cursor-pointer">
                  <option value="">All tags</option>
                  {allTags.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
            </div>
          </div>

          {/* Workflow list */}
          <div className="flex-1 overflow-y-auto px-2 pb-2">
            {loading ? (
              <div className="text-center py-6 text-slate-500 text-xs font-mono">Loading…</div>
            ) : filteredWf.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-[11px] font-mono px-4 border border-dashed border-slate-800 mx-2 rounded-lg">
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
          <div className="px-4 py-2.5 border-t border-slate-800 text-[10px] text-slate-500 font-mono flex justify-between bg-slate-950/50">
            <span>{filteredWf.length} / {workflows.length} workflows</span>
            <span>{workflows.filter(w => w.isActive).length} active</span>
          </div>
        </>
      )}

      {/* ── EXECUTIONS TAB ───────────────────────────────────────────────────── */}
      {sidebarTab === 'executions' && (
        <>
          <div className="p-3 shrink-0">
            <div className="flex gap-2 mb-1">
              <select value={exFilter} onChange={e => { setExFilter(e.target.value); setExPage(1); }} className="flex-1 bg-slate-950 border border-slate-800 rounded-lg text-slate-300 py-1.5 px-2 font-mono text-[11px] focus:outline-none focus:border-blue-500 appearance-none cursor-pointer">
                <option value="">All statuses</option>
                {['QUEUED','RUNNING','SUCCESS','FAILED','CANCELLED'].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <button onClick={loadExecutions} className="px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 transition-colors">↻</button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-2">
            {loading ? (
              <div className="text-center py-6 text-slate-500 text-xs font-mono">Loading…</div>
            ) : executions.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-[11px] font-mono border border-dashed border-slate-800 mx-2 rounded-lg">No executions yet.</div>
            ) : (
              executions.map(ex => (
                <ExecutionItem key={ex.id} ex={ex}
                  onClick={() => { setSelectedExecution(ex); setRightPanel('execution-detail'); }} />
              ))
            )}
          </div>

          {/* Pagination */}
          {exPages > 1 && (
            <div className="p-2 border-t border-slate-800 flex items-center justify-center gap-3 bg-slate-950/50">
              <button disabled={exPage <= 1} onClick={() => setExPage(p => p - 1)} className="px-3 py-1 bg-slate-800 disabled:opacity-50 border border-slate-700 rounded text-slate-300 hover:bg-slate-700 transition-colors">→</button>
              <span className="text-[10px] text-slate-400 font-mono">{exPage} / {exPages}</span>
              <button disabled={exPage >= exPages} onClick={() => setExPage(p => p + 1)} className="px-3 py-1 bg-slate-800 disabled:opacity-50 border border-slate-700 rounded text-slate-300 hover:bg-slate-700 transition-colors">→</button>
            </div>
          )}

          <div className="px-4 py-2.5 border-t border-slate-800 text-[10px] text-slate-500 font-mono bg-slate-950/50">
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
      className={`p-2.5 rounded-lg mb-1 cursor-pointer transition-all relative border ${isActive ? 'bg-slate-800 border-slate-700' : hover ? 'bg-slate-900/50 border-transparent' : 'bg-transparent border-transparent'}`}
    >
      <div className="flex items-start gap-2">
        {/* Active dot */}
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1 ${wf.isActive ? 'bg-emerald-400' : 'bg-slate-600'}`} />

        <div className="flex-1 min-w-0">
          <div className="font-bold text-xs truncate text-slate-200">
            {wf.name}
          </div>
          <div className="text-[9px] text-slate-400 mt-1 flex gap-2 font-mono">
            <span style={{ color: TRIGGER_COLOR[wf.triggerType] || 'var(--text3)' }}>{wf.triggerType}</span>
            {wf._count && <span>{wf._count.executions} runs</span>}
            <span className="text-slate-500">v{wf.version || 1}</span>
          </div>
          {/* Tags */}
          {(wf.tags || []).length > 0 && (
            <div className="flex gap-1 mt-1.5 flex-wrap">
              {(wf.tags || []).slice(0, 3).map(tag => (
                <span key={tag} className="text-[8px] bg-slate-800 border border-slate-700 rounded px-1 text-slate-400 font-mono">{tag}</span>
              ))}
            </div>
          )}
        </div>

        {/* Context menu trigger */}
        {hover && (
          <div className="relative">
            <button
              onClick={e => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
              className="bg-transparent border-none text-slate-400 cursor-pointer text-sm px-1 hover:text-slate-200"
            >⋯</button>
            {menuOpen && (
              <div className="absolute right-0 top-full bg-slate-800 border border-slate-700 rounded-lg p-1 z-50 min-w-[130px] shadow-xl">
                {[
                  { label:'Duplicate', action: onDuplicate, color:'text-slate-200' },
                  { label:'Delete',    action: onDelete,    color:'text-red-500' },
                ].map(item => (
                  <div key={item.label} onClick={item.action}
                    className={`px-3 py-1.5 cursor-pointer rounded font-bold text-[11px] ${item.color} hover:bg-slate-700 transition-colors`}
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
  return (
    <div onClick={onClick} className="p-2 rounded-lg mb-1 cursor-pointer bg-transparent hover:bg-slate-900/50 border border-transparent transition-all group">
      <div className="flex items-center gap-2">
        <span className={`w-1.5 h-1.5 rounded-full shrink-0`} style={{ background: STATUS_COLORS[ex.status] || 'var(--text2)', boxShadow: ex.status === 'RUNNING' ? `0 0 7px ${STATUS_COLORS[ex.status]}` : 'none', animation: ex.status === 'RUNNING' ? 'blink 0.8s ease infinite' : 'none' }} />
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-bold truncate text-slate-200 group-hover:text-white transition-colors">
            {ex.workflow?.name || ex.workflowId.slice(0,14)}
          </div>
          <div className="text-[9px] text-slate-400 mt-0.5 flex gap-2 font-mono">
            <span style={{ color: STATUS_COLORS[ex.status] || 'var(--text2)' }}>{ex.status}</span>
            {ex.durationMs && <span>{ex.durationMs}ms</span>}
            {(ex.retryCount || 0) > 0 && <span className="text-orange-400">↻{ex.retryCount}</span>}
            <span className="text-slate-500">{formatDistanceToNow(new Date(ex.createdAt), { addSuffix:true })}</span>
          </div>
        </div>
        <span className="text-[9px] text-slate-500 font-mono">{ex.trigger}</span>
      </div>
    </div>
  );
}

const selStyle: React.CSSProperties = { background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:5, color:'var(--text)', padding:'5px 7px', fontFamily:"'IBM Plex Mono', monospace", fontSize:10, boxSizing:'border-box' };
const pgBtn: React.CSSProperties = { padding:'4px 10px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:5, color:'var(--text2)', cursor:'pointer', fontSize:12, fontFamily:"'IBM Plex Mono', monospace" };
