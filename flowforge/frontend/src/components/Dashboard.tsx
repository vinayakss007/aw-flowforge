import React, { useState, useEffect } from 'react';
import { workflowsApi, executionsApi, type QueueStats } from '../api/client';
import { useStore } from '../store';
import { formatDistanceToNow } from 'date-fns';
import { Hexagon, Play, Clock, CheckCircle2, XCircle, Timer, Folder, Key, DollarSign } from 'lucide-react';

const STATUS_COLOR: Record<string, string> = {
  SUCCESS:'text-emerald-400', FAILED:'text-red-500', RUNNING:'text-blue-500',
  QUEUED:'text-orange-400', CANCELLED:'text-slate-500', TIMEOUT:'text-red-500',
};
const STATUS_BG: Record<string, string> = {
  SUCCESS:'bg-emerald-400', FAILED:'bg-red-500', RUNNING:'bg-blue-500',
  QUEUED:'bg-orange-400', CANCELLED:'bg-slate-500', TIMEOUT:'bg-red-500',
};

export function Dashboard() {
  const { setActiveWorkflow, setView, workflows, executions } = useStore();
  const [stats, setStats] = useState({ total:0, active:0, success:0, failed:0, running:0 });
  const [queueStats, setQueueStats] = useState<QueueStats | null>(null);
  const [recent, setRecent] = useState<any[]>([]);

  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);

  async function load() {
    try {
      const [wf, ex, qs] = await Promise.all([
        workflowsApi.list({ limit: 50 }),
        executionsApi.list({ limit: 20 }),
        executionsApi.queueStats().catch(() => ({ data: null })),
      ]);
      const exList = ex.data.data;
      setRecent(exList);
      setStats({
        total: wf.data.total,
        active: wf.data.data.filter((w: any) => w.isActive).length,
        success: exList.filter((e: any) => e.status === 'SUCCESS').length,
        failed: exList.filter((e: any) => e.status === 'FAILED').length,
        running: exList.filter((e: any) => ['RUNNING','QUEUED'].includes(e.status)).length,
      });
      if (qs.data) setQueueStats(qs.data);
    } catch {}
  }

  const avgDuration = recent.filter(e => e.durationMs && e.status === 'SUCCESS').reduce((acc, e, _, arr) => acc + e.durationMs / arr.length, 0);

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)] p-6 md:p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-bold text-3xl tracking-tight text-white mb-1">Dashboard</h1>
        <p className="text-sm text-slate-400">Live overview of your automation engine</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        {[
          { label:'Total Workflows', value: workflows.length || stats.total, color:'text-blue-500', bar:'bg-blue-500', icon: <Hexagon size={24} /> },
          { label:'Active Workflows', value: stats.active, color:'text-emerald-400', bar:'bg-emerald-400', icon: <Play size={24} /> },
          { label:'Running Now', value: stats.running, color:'text-orange-400', bar:'bg-orange-400', icon: <Clock size={24} />, pulse: stats.running > 0 },
          { label:'Success (last 20)', value: stats.success, color:'text-emerald-400', bar:'bg-emerald-400', icon: <CheckCircle2 size={24} /> },
          { label:'Failed (last 20)', value: stats.failed, color:'text-red-500', bar:'bg-red-500', icon: <XCircle size={24} /> },
          { label:'Avg Duration', value: avgDuration ? `${Math.round(avgDuration)}ms` : '—', color:'text-slate-300', bar:'bg-slate-700', icon: <Timer size={24} /> },
        ].map(card => (
          <div key={card.label} className="bg-slate-900 border border-slate-800 rounded-xl p-5 relative overflow-hidden shadow-sm hover:shadow-md transition-shadow">
            <div className={`mb-3 ${card.color} ${card.pulse ? 'animate-pulse' : ''}`}>{card.icon}</div>
            <div className={`font-black text-2xl mb-1 ${card.color}`}>{card.value}</div>
            <div className="text-xs text-slate-400 font-medium">{card.label}</div>
            <div className={`absolute bottom-0 left-0 right-0 height-[2px] opacity-30 ${card.bar}`} style={{ height: 2 }} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Queue stats */}
        {queueStats && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
            <h2 className="text-xs font-mono font-bold tracking-widest text-slate-400 mb-5">QUEUE STATUS</h2>
            <div className="flex flex-col gap-3">
              {[
                { label:'Waiting', value: queueStats.waiting, color:'text-orange-400' },
                { label:'Active', value: queueStats.active, color:'text-blue-500' },
                { label:'Delayed', value: queueStats.delayed, color:'text-slate-400' },
                { label:'Completed', value: queueStats.completed, color:'text-emerald-400' },
                { label:'Failed', value: queueStats.failed, color:'text-red-500' },
              ].map(row => (
                <div key={row.label} className="flex justify-between items-center">
                  <span className="text-sm text-slate-300">{row.label}</span>
                  <span className={`font-mono text-sm font-semibold ${row.color}`}>{row.value}</span>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-5 border-t border-slate-800">
              <div className="flex justify-between mb-2">
                <span className="text-[10px] font-bold text-slate-500 tracking-wider">BACKPRESSURE</span>
                <span className={`text-[10px] font-bold ${queueStats.backpressurePct > 80 ? 'text-red-500' : 'text-slate-400'}`}>{queueStats.backpressurePct}%</span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-500 ${queueStats.backpressurePct > 80 ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${queueStats.backpressurePct}%` }} />
              </div>
            </div>
          </div>
        )}

        {/* Quick actions */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col">
          <h2 className="text-xs font-mono font-bold tracking-widest text-slate-400 mb-5">QUICK ACTIONS</h2>
          <div className="flex flex-col gap-3 flex-1">
            {[
              { label:'View Canvas', icon: <Hexagon size={18} />, action: () => setView('canvas'), color:'text-blue-500', hover:'hover:border-blue-500/50 hover:bg-blue-500/10' },
              { label:'Manage Credentials', icon: <Key size={18} />, action: () => setView('credentials'), color:'text-orange-400', hover:'hover:border-orange-400/50 hover:bg-orange-400/10' },
              { label:'Manage Workspaces', icon: <Folder size={18} />, action: () => setView('workspaces'), color:'text-purple-400', hover:'hover:border-purple-400/50 hover:bg-purple-400/10' },
              { label:'Variables', icon: <DollarSign size={18} />, action: () => setView('variables'), color:'text-cyan-400', hover:'hover:border-cyan-400/50 hover:bg-cyan-400/10' },
            ].map(action => (
              <button key={action.label} onClick={action.action}
                className={`w-full flex items-center gap-3 p-3 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer text-left transition-all ${action.hover}`}
              >
                <span className={`${action.color} w-6 flex justify-center`}>{action.icon}</span>
                <span className="font-semibold text-sm text-slate-200">{action.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Recent executions */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm">
        <h2 className="text-xs font-mono font-bold tracking-widest text-slate-400 mb-5">RECENT EXECUTIONS</h2>
        {recent.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-sm border border-dashed border-slate-800 rounded-lg">No executions yet. Run a workflow to see results here.</div>
        ) : (
          <div className="border border-slate-800 rounded-lg overflow-hidden flex flex-col">
            {recent.slice(0, 10).map((ex, i) => (
              <div key={ex.id} className={`flex items-center p-3 gap-4 ${i < 9 ? 'border-b border-slate-800' : ''} ${i % 2 ? 'bg-slate-950/50' : 'bg-transparent'} hover:bg-slate-800/50 transition-colors`}>
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_BG[ex.status] || 'bg-slate-600'} ${ex.status === 'RUNNING' ? 'animate-pulse shadow-[0_0_8px_currentColor]' : ''}`} />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-slate-200 truncate">{ex.workflow?.name || ex.workflowId.slice(0,12)}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{ex.trigger} &middot; {formatDistanceToNow(new Date(ex.createdAt), { addSuffix: true })}</div>
                </div>
                <span className={`text-[10px] font-mono font-bold ${STATUS_COLOR[ex.status] || 'text-slate-400'}`}>{ex.status}</span>
                {ex.durationMs && <span className="text-[10px] text-slate-500 font-mono w-12 text-right">{ex.durationMs}ms</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
