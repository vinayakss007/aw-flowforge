import React, { useState, useEffect } from 'react';
import { workflowsApi, executionsApi, type QueueStats } from '../api/client';
import { useStore } from '../store';
import { formatDistanceToNow } from 'date-fns';

const STATUS_COLOR: Record<string, string> = {
  SUCCESS:'var(--green)', FAILED:'var(--red)', RUNNING:'var(--accent)',
  QUEUED:'var(--orange)', CANCELLED:'var(--text3)', TIMEOUT:'var(--red)',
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
    <div style={{ flex:1, overflowY:'auto', background:'var(--bg)', padding:'24px 28px' }}>
      {/* Header */}
      <div style={{ marginBottom:24 }}>
        <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:22 }}>Dashboard</div>
        <div style={{ fontSize:11, color:'var(--text2)', marginTop:2 }}>Live overview of your automation engine</div>
      </div>

      {/* Stat cards */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(170px, 1fr))', gap:12, marginBottom:28 }}>
        {[
          { label:'Total Workflows', value: workflows.length || stats.total, color:'var(--accent)', icon:'⬡' },
          { label:'Active Workflows', value: stats.active, color:'var(--green)', icon:'▶' },
          { label:'Running Now', value: stats.running, color:'var(--orange)', icon:'◷', pulse: stats.running > 0 },
          { label:'Success (last 20)', value: stats.success, color:'var(--green)', icon:'✓' },
          { label:'Failed (last 20)', value: stats.failed, color:'var(--red)', icon:'✗' },
          { label:'Avg Duration', value: avgDuration ? `${Math.round(avgDuration)}ms` : '—', color:'var(--text2)', icon:'⏱' },
        ].map(card => (
          <div key={card.label} style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:'16px 18px', position:'relative', overflow:'hidden' }}>
            <div style={{ fontSize:24, color:card.color, marginBottom:8, animation: (card as any).pulse ? 'blink 1.2s ease infinite' : 'none' }}>{card.icon}</div>
            <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:26, color:card.color }}>{card.value}</div>
            <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>{card.label}</div>
            <div style={{ position:'absolute', bottom:0, left:0, right:0, height:2, background:card.color, opacity:0.3 }} />
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20, marginBottom:24 }}>
        {/* Queue stats */}
        {queueStats && (
          <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:18 }}>
            <div style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:10, color:'var(--text2)', letterSpacing:'0.08em', marginBottom:14 }}>QUEUE STATUS</div>
            {[
              { label:'Waiting', value: queueStats.waiting, color:'var(--orange)' },
              { label:'Active', value: queueStats.active, color:'var(--accent)' },
              { label:'Delayed', value: queueStats.delayed, color:'var(--text2)' },
              { label:'Completed', value: queueStats.completed, color:'var(--green)' },
              { label:'Failed', value: queueStats.failed, color:'var(--red)' },
            ].map(row => (
              <div key={row.label} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                <span style={{ fontSize:11, color:'var(--text2)' }}>{row.label}</span>
                <span style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:12, color:row.color, fontWeight:600 }}>{row.value}</span>
              </div>
            ))}
            <div style={{ marginTop:12 }}>
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                <span style={{ fontSize:9, color:'var(--text3)' }}>BACKPRESSURE</span>
                <span style={{ fontSize:9, color: queueStats.backpressurePct > 80 ? 'var(--red)' : 'var(--text2)' }}>{queueStats.backpressurePct}%</span>
              </div>
              <div style={{ height:4, background:'var(--surface3)', borderRadius:2 }}>
                <div style={{ height:'100%', borderRadius:2, width:`${queueStats.backpressurePct}%`, background: queueStats.backpressurePct > 80 ? 'var(--red)' : 'var(--accent)', transition:'width 0.5s ease' }} />
              </div>
            </div>
          </div>
        )}

        {/* Quick actions */}
        <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:18 }}>
          <div style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:10, color:'var(--text2)', letterSpacing:'0.08em', marginBottom:14 }}>QUICK ACTIONS</div>
          {[
            { label:'View Canvas', icon:'⬡', action: () => setView('canvas'), color:'var(--accent)' },
            { label:'Manage Credentials', icon:'🔑', action: () => setView('credentials'), color:'var(--orange)' },
            { label:'Manage Workspaces', icon:'📁', action: () => setView('workspaces'), color:'var(--purple)' },
            { label:'Variables', icon:'$', action: () => setView('variables'), color:'var(--cyan)' },
          ].map(action => (
            <button key={action.label} onClick={action.action}
              style={{ width:'100%', display:'flex', alignItems:'center', gap:10, padding:'10px 12px', background:'var(--surface2)', border:'1px solid var(--border)', borderRadius:8, cursor:'pointer', marginBottom:6, color:'var(--text)', textAlign:'left', transition:'border-color 0.1s' }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = action.color)}
              onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
            >
              <span style={{ color:action.color, fontSize:16, width:20, textAlign:'center' }}>{action.icon}</span>
              <span style={{ fontFamily:"'Anybody', sans-serif", fontWeight:600, fontSize:12 }}>{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Recent executions */}
      <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:10, padding:18 }}>
        <div style={{ fontFamily:"'IBM Plex Mono', monospace", fontSize:10, color:'var(--text2)', letterSpacing:'0.08em', marginBottom:14 }}>RECENT EXECUTIONS</div>
        {recent.length === 0 ? (
          <div style={{ textAlign:'center', padding:20, color:'var(--text3)', fontSize:11 }}>No executions yet. Run a workflow to see results here.</div>
        ) : (
          <div style={{ border:'1px solid var(--border)', borderRadius:8, overflow:'hidden' }}>
            {recent.slice(0, 10).map((ex, i) => (
              <div key={ex.id} style={{ display:'flex', alignItems:'center', padding:'10px 14px', borderBottom: i < 9 ? '1px solid var(--border)' : 'none', background: i % 2 ? 'var(--surface2)' : 'transparent', gap:12 }}>
                <span style={{ width:8, height:8, borderRadius:'50%', background: STATUS_COLOR[ex.status] || 'var(--text3)', flexShrink:0, boxShadow: ex.status === 'RUNNING' ? `0 0 6px ${STATUS_COLOR[ex.status]}` : 'none', animation: ex.status === 'RUNNING' ? 'blink 0.8s ease infinite' : 'none' }} />
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:600, fontSize:12, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{ex.workflow?.name || ex.workflowId.slice(0,12)}</div>
                  <div style={{ fontSize:9, color:'var(--text3)', marginTop:1 }}>{ex.trigger} · {formatDistanceToNow(new Date(ex.createdAt), { addSuffix: true })}</div>
                </div>
                <span style={{ fontSize:10, color: STATUS_COLOR[ex.status] || 'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600 }}>{ex.status}</span>
                {ex.durationMs && <span style={{ fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace" }}>{ex.durationMs}ms</span>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
