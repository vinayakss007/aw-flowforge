import React, { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { Sidebar } from './components/Sidebar';
import { Canvas } from './components/Canvas';
import { Dashboard } from './components/Dashboard';
import { CredentialManager } from './components/CredentialManager';
import { WorkspaceManager } from './components/WorkspaceManager';
import { VariableManager } from './components/VariableManager';
import { Login, supabase } from './components/Login';
import { usersApi } from './api/client';
import { useStore } from './store';

const NAV_ITEMS = [
  { id:'canvas',      icon:'⬡', label:'Canvas' },
  { id:'dashboard',   icon:'◈', label:'Dashboard' },
  { id:'credentials', icon:'🔑', label:'Credentials' },
  { id:'workspaces',  icon:'📁', label:'Workspaces' },
  { id:'variables',   icon:'$', label:'Variables' },
] as const;

export default function App() {
  const { view, setView, session, setSession, activeTenantId, setActiveTenantId } = useStore();
  const [showSettings, setShowSettings] = useState(false);
  const [tenants, setTenants] = useState<any[]>([]);

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, [setSession]);

  React.useEffect(() => {
    if (session) {
      usersApi.getProfile().then(data => {
        setTenants(data.tenants || []);
        if (!activeTenantId && data.tenants && data.tenants.length > 0) {
          setActiveTenantId(data.tenants[0].id);
        }
      }).catch(console.error);
    }
  }, [session, activeTenantId, setActiveTenantId]);

  if (!session) return <Login />;

  return (
    <div style={{ height:'100vh', display:'flex', flexDirection:'column', background:'var(--bg)' }}>
      <Toaster position="top-right" toastOptions={{ style:{ background:'var(--surface2)', color:'var(--text)', border:'1px solid var(--border2)', fontFamily:"'IBM Plex Mono', monospace", fontSize:12 }, success:{ iconTheme:{ primary:'var(--green)', secondary:'var(--bg)' } }, error:{ iconTheme:{ primary:'var(--red)', secondary:'var(--bg)' } } }} />

      {showSettings && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000 }}>
          <div style={{ background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:12, padding:24, width:420, animation:'fadeUp 0.2s ease' }}>
            <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:16, marginBottom:18 }}>Settings</div>
            <div style={{ fontSize:13, color:'var(--text)', marginBottom:24 }}>Logged in as: <strong>{session?.user?.email}</strong></div>
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end' }}>
              <button onClick={() => setShowSettings(false)} style={{ padding:'7px 16px', background:'none', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text2)', cursor:'pointer', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 }}>Close</button>
              <button onClick={() => { supabase.auth.signOut(); setShowSettings(false); }} style={{ padding:'7px 16px', background:'var(--red)', border:'none', borderRadius:6, color:'#fff', cursor:'pointer', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600 }}>Log Out</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
        {/* Left nav rail */}
        <div style={{ width:54, background:'var(--surface)', borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column', alignItems:'center', padding:'10px 0', flexShrink:0 }}>
          {/* Tenant Switcher */}
          {tenants.length > 0 && (
            <select
              value={activeTenantId || ''}
              onChange={e => setActiveTenantId(e.target.value)}
              title="Switch Tenant"
              style={{ width:38, padding:'4px', background:'var(--surface2)', color:'var(--text)', border:'1px solid var(--border2)', borderRadius:6, marginBottom:16, fontSize:10, fontFamily:"'Anybody', sans-serif", cursor:'pointer', appearance:'none', textAlign:'center' }}
            >
              {tenants.map(t => (
                <option key={t.id} value={t.id}>{t.name.slice(0, 2).toUpperCase()}</option>
              ))}
            </select>
          )}

          {/* Logo */}
          <div style={{ width:34, height:34, background:'var(--accent)', borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', fontSize:16, fontWeight:800, fontFamily:"'Anybody', sans-serif", marginBottom:18, boxShadow:'0 0 12px var(--glow)', flexShrink:0 }}>F</div>

          {/* Nav items */}
          {NAV_ITEMS.map(item => (
            <button key={item.id} onClick={() => setView(item.id)} title={item.label}
              style={{ width:38, height:38, borderRadius:8, border:'none', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', fontSize:16, marginBottom:4, background: view===item.id ? 'var(--accent)' : 'transparent', color: view===item.id ? '#fff' : 'var(--text2)', transition:'all 0.15s', fontFamily:'monospace' }}
              onMouseEnter={e => { if(view!==item.id) e.currentTarget.style.background='var(--surface2)'; }}
              onMouseLeave={e => { if(view!==item.id) e.currentTarget.style.background='transparent'; }}>
              {item.icon}
            </button>
          ))}

          <div style={{ flex:1 }} />

          {/* Settings */}
          <button onClick={() => setShowSettings(true)} title="Settings"
            style={{ width:38, height:38, borderRadius:8, border:'none', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14, background:'transparent', color:'var(--text3)', marginBottom:6 }}>
            ⚙
          </button>
        </div>

        {/* Sidebar only on canvas view */}
        {view === 'canvas' && <Sidebar />}

        {/* Main content area */}
        <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
          {view === 'canvas'      && <Canvas />}
          {view === 'dashboard'   && <Dashboard />}
          {view === 'credentials' && <CredentialManager />}
          {view === 'workspaces'  && <WorkspaceManager />}
          {view === 'variables'   && <VariableManager />}
        </div>
      </div>

      {/* Status bar */}
      <div style={{ height:22, background:'var(--surface)', borderTop:'1px solid var(--border)', display:'flex', alignItems:'center', padding:'0 14px', gap:14, fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", flexShrink:0 }}>
        <span style={{ color:'var(--green)' }}>● CONNECTED</span>
        <span>TENANT: {activeTenantId?.slice(0,8)}…</span>
        <span style={{ flex:1 }} />
        <span>FlowForge v2.0</span>
        <span>·</span>
        <span>30+ Connectors</span>
        <span>·</span>
        <span>Multi-tenant</span>
      </div>
    </div>
  );
}
