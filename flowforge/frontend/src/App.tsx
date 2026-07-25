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
import { Hexagon, LayoutDashboard, Key, Folder, DollarSign, Settings, LogOut } from 'lucide-react';

const NAV_ITEMS = [
  { id:'canvas',      icon: <Hexagon size={18} />, label:'Canvas' },
  { id:'dashboard',   icon: <LayoutDashboard size={18} />, label:'Dashboard' },
  { id:'credentials', icon: <Key size={18} />, label:'Credentials' },
  { id:'workspaces',  icon: <Folder size={18} />, label:'Workspaces' },
  { id:'variables',   icon: <DollarSign size={18} />, label:'Variables' },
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
    <div className="flex flex-col h-screen text-slate-200 bg-[var(--bg)] font-sans">
      <Toaster position="top-right" toastOptions={{ style:{ background:'var(--surface2)', color:'var(--text)', border:'1px solid var(--border2)', fontFamily:"'IBM Plex Mono', monospace", fontSize:12 }, success:{ iconTheme:{ primary:'var(--green)', secondary:'var(--bg)' } }, error:{ iconTheme:{ primary:'var(--red)', secondary:'var(--bg)' } } }} />

      {showSettings && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[1000]">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 w-[420px] shadow-2xl animate-fade-up">
            <div className="font-bold text-lg mb-4 tracking-tight">Settings</div>
            <div className="text-sm text-slate-300 mb-6">Logged in as: <strong className="text-slate-100">{session?.user?.email}</strong></div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowSettings(false)} className="px-4 py-2 bg-transparent border border-slate-700 rounded-lg text-slate-300 hover:bg-slate-800 transition-colors text-xs font-mono">Close</button>
              <button onClick={() => { supabase.auth.signOut(); setShowSettings(false); }} className="px-4 py-2 bg-red-600 hover:bg-red-700 border-none rounded-lg text-white font-semibold flex items-center gap-2 text-xs font-mono transition-colors"><LogOut size={14}/> Log Out</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Left nav rail */}
        <div className="w-16 bg-slate-950 border-r border-slate-800 flex flex-col items-center py-4 flex-shrink-0 z-10">
          {/* Tenant Switcher */}
          {tenants.length > 0 && (
            <select
              value={activeTenantId || ''}
              onChange={e => setActiveTenantId(e.target.value)}
              title="Switch Tenant"
              className="w-10 p-1 bg-slate-800 text-slate-300 border border-slate-700 rounded-lg mb-4 text-[10px] font-bold cursor-pointer appearance-none text-center hover:bg-slate-700 transition-colors"
            >
              {tenants.map(t => (
                <option key={t.id} value={t.id}>{t.name.slice(0, 2).toUpperCase()}</option>
              ))}
            </select>
          )}

          {/* Logo */}
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-lg font-black mb-6 shadow-[0_0_15px_rgba(37,99,235,0.4)] flex-shrink-0 text-white">F</div>

          {/* Nav items */}
          <div className="flex flex-col gap-2">
            {NAV_ITEMS.map(item => (
              <button key={item.id} onClick={() => setView(item.id)} title={item.label}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 ${view === item.id ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`}
              >
                {item.icon}
              </button>
            ))}
          </div>

          <div className="flex-1" />

          {/* Settings */}
          <button onClick={() => setShowSettings(true)} title="Settings"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-300 hover:bg-slate-800 transition-all duration-200 mb-2">
            <Settings size={20} />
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
