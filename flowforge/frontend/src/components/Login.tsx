import React, { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import toast from 'react-hot-toast';

// Create a singleton Supabase client. In a real app these should be env vars.
const SUPABASE_URL = (import.meta as any).env.VITE_SUPABASE_URL || 'https://example.supabase.co';
const SUPABASE_KEY = (import.meta as any).env.VITE_SUPABASE_ANON_KEY || 'fake-key';
export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login'|'signup'>('login');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { error, data } = mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

      if (error) throw error;

      if (mode === 'signup' && !data.session) {
        toast.success('Check your email for the confirmation link');
      } else if (data.session) {
        // We manually stash it for our api client interceptor
        localStorage.setItem('sb-auth-token', JSON.stringify(data.session));
      }
    } catch (err: any) {
      toast.error(err.message || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ height:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'var(--bg)' }}>
      <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:32, width:360, boxShadow:'0 10px 30px rgba(0,0,0,0.5)' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', marginBottom:24 }}>
          <div style={{ width:42, height:42, background:'var(--accent)', borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center', fontSize:20, fontWeight:800, fontFamily:"'Anybody', sans-serif", boxShadow:'0 0 16px var(--glow)' }}>F</div>
        </div>
        <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:22, textAlign:'center', marginBottom:8 }}>{mode === 'login' ? 'Welcome back' : 'Create an account'}</div>
        <div style={{ fontSize:12, color:'var(--text3)', textAlign:'center', marginBottom:24 }}>Sign in to FlowForge Enterprise</div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom:16 }}>
            <label style={{ display:'block', fontSize:10, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:6 }}>EMAIL</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              style={{ width:'100%', padding:'10px 12px', background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:13, boxSizing:'border-box' }}
            />
          </div>
          <div style={{ marginBottom:24 }}>
            <label style={{ display:'block', fontSize:10, color:'var(--text2)', fontFamily:"'IBM Plex Mono', monospace", fontWeight:600, letterSpacing:'0.1em', marginBottom:6 }}>PASSWORD</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              style={{ width:'100%', padding:'10px 12px', background:'var(--surface2)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:13, boxSizing:'border-box' }}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            style={{ width:'100%', padding:'12px', background:'var(--accent)', border:'none', borderRadius:8, color:'#fff', cursor:loading ? 'wait' : 'pointer', fontFamily:"'Anybody', sans-serif", fontSize:14, fontWeight:700, marginBottom:16 }}
          >
            {loading ? 'Processing...' : (mode === 'login' ? 'Sign In' : 'Sign Up')}
          </button>
        </form>

        <div style={{ textAlign:'center', fontSize:11, color:'var(--text2)' }}>
          {mode === 'login' ? "Don't have an account? " : "Already have an account? "}
          <span
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
            style={{ color:'var(--accent)', cursor:'pointer', fontWeight:600 }}
          >
            {mode === 'login' ? 'Sign up' : 'Log in'}
          </span>
        </div>
      </div>
    </div>
  );
}
