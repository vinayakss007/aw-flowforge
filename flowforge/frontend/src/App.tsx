import React, { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { Sidebar } from './components/Sidebar';
import { Canvas } from './components/Canvas';
import { Dashboard } from './components/Dashboard';
import { CredentialManager } from './components/CredentialManager';
import { WorkspaceManager } from './components/WorkspaceManager';
import { VariableManager } from './components/VariableManager';
import { useStore } from './store';

const NAV_ITEMS = [
  { id:'canvas',      icon:'⬡', label:'Canvas' },
  { id:'dashboard',   icon:'◈', label:'Dashboard' },
  { id:'credentials', icon:'🔑', label:'Credentials' },
  { id:'workspaces',  icon:'📁', label:'Workspaces' },
  { id:'variables',   icon:'$', label:'Variables' },
] as const;

export default function App() {
  const { view, setView, apiKey, setApiKey } = useStore();
  const [showSettings, setShowSettings] = useState(false);
  const [keyInput, setKeyInput] = useState(apiKey);

  return (
    <div style={{ height:'100vh', display:'flex', flexDirection:'column', background:'var(--bg)' }}>
      <Toaster position="top-right" toastOptions={{ style:{ background:'var(--surface2)', color:'var(--text)', border:'1px solid var(--border2)', fontFamily:"'IBM Plex Mono', monospace", fontSize:12 }, success:{ iconTheme:{ primary:'var(--green)', secondary:'var(--bg)' } }, error:{ iconTheme:{ primary:'var(--red)', secondary:'var(--bg)' } } }} />

      {showSettings && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000 }}>
          <div style={{ background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:12, padding:24, width:420, animation:'fadeUp 0.2s ease' }}>
            <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:16, marginBottom:18 }}>Settings</div>
            <label style={{ display:'block', fontSize:9, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:6 }}>API KEY</label>
            <input value={keyInput} onChange={e => setKeyInput(e.target.value)}
              style={{ width:'100%', padding:'9px 12px', background:'var(--surface3)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:12, marginBottom:16, boxSizing:'border-box' }}
              placeholder="ff_..." />
            <div style={{ background:'var(--surface3)', borderRadius:8, padding:12, marginBottom:16 }}>
              <div style={{ fontSize:9, color:'var(--text3)', fontFamily:"'IBM Plex Mono', monospace", marginBottom:8, letterSpacing:'0.08em' }}>DEMO KEYS</div>
              {['ff_demo_acme_key_1234', 'ff_demo_startup_key_5678'].map(k => (
                <div key={k} onClick={() => setKeyInput(k)} style={{ fontSize:10, color:'var(--accent)', cursor:'pointer', fontFamily:"'IBM Plex Mono', monospace", padding:'4px 6px', borderRadius:4 }}
                  onMouseEnter={e => (e.currentTarget.style.background='var(--surface2)')}
                  onMouseLeave={e => (e.currentTarget.style.background='transparent')}>
                  {k}
                </div>
              ))}
            </div>
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end' }}>
              <button onClick={() => setShowSettings(false)} style={{ padding:'7px 16px', background:'none', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text2)', cursor:'pointer', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 }}>Cancel</button>
              <button onClick={() => { setApiKey(keyInput); setShowSettings(false); }} style={{ padding:'7px 16px', background:'var(--accent)', border:'none', borderRadius:6, color:'#fff', cursor:'pointer', fontFamily:"'IBM Plex Mono', monospace", fontSize:11, fontWeight:600 }}>Save</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>
        {/* Left nav rail */}
        <div style={{ width:54, background:'var(--surface)', borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column', alignItems:'center', padding:'10px 0', flexShrink:0 }}>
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
        <span>API: {apiKey.slice(0,20)}…</span>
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
