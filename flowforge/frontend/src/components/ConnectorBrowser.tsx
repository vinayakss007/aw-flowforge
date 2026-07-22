import React, { useState } from 'react';
import { CONNECTORS, CATEGORIES, type ConnectorMeta } from '../data/connectors';

interface Props {
  onAdd: (type: string, name: string) => void;
  onClose: () => void;
}

export function ConnectorBrowser({ onAdd, onClose }: Props) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');

  const filtered = CONNECTORS.filter(c => {
    const matchSearch = !search || c.label.toLowerCase().includes(search.toLowerCase()) || c.category.includes(search.toLowerCase());
    const matchCat = activeCategory === 'all' || c.category === activeCategory;
    return matchSearch && matchCat;
  });

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%' }}>
      {/* Header */}
      <div style={{ padding:'14px 16px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <div>
          <div style={{ fontFamily:"'Anybody', sans-serif", fontWeight:800, fontSize:14 }}>Add Node</div>
          <div style={{ fontSize:10, color:'var(--text2)', marginTop:2 }}>{CONNECTORS.length} nodes available</div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text2)', cursor:'pointer', fontSize:18 }}>✕</button>
      </div>

      {/* Search */}
      <div style={{ padding:'10px 12px', borderBottom:'1px solid var(--border)' }}>
        <input
          autoFocus
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search nodes..."
          style={{ width:'100%', padding:'7px 10px', background:'var(--surface3)', border:'1px solid var(--border2)', borderRadius:6, color:'var(--text)', fontFamily:"'IBM Plex Mono', monospace", fontSize:11 }}
        />
      </div>

      {/* Category tabs */}
      <div style={{ display:'flex', gap:4, padding:'8px 12px', flexWrap:'wrap', borderBottom:'1px solid var(--border)' }}>
        <CatTab id="all" label="All" icon="⬡" active={activeCategory==='all'} onClick={setActiveCategory} count={CONNECTORS.length} />
        {CATEGORIES.map(cat => (
          <CatTab key={cat.id} id={cat.id} label={cat.label} icon={cat.icon}
            active={activeCategory===cat.id}
            onClick={setActiveCategory}
            count={CONNECTORS.filter(c=>c.category===cat.id).length}
          />
        ))}
      </div>

      {/* Node list */}
      <div style={{ flex:1, overflowY:'auto', padding:'8px 10px' }}>
        {filtered.length === 0 && (
          <div style={{ textAlign:'center', padding:24, color:'var(--text3)', fontSize:12 }}>No nodes found</div>
        )}
        {CATEGORIES.filter(cat => activeCategory === 'all' || cat.id === activeCategory).map(cat => {
          const nodes = filtered.filter(c => c.category === cat.id);
          if (!nodes.length) return null;
          return (
            <div key={cat.id} style={{ marginBottom:12 }}>
              <div style={{ fontSize:9, color:'var(--text3)', letterSpacing:'0.12em', fontWeight:600, marginBottom:5, paddingLeft:4 }}>
                {cat.icon} {cat.label.toUpperCase()}
              </div>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:4 }}>
                {nodes.map(c => (
                  <NodeCard key={c.type} connector={c} onAdd={() => onAdd(c.type, c.label)} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CatTab({ id, label, icon, active, onClick, count }: any) {
  return (
    <button
      onClick={() => onClick(id)}
      style={{
        padding:'3px 8px', borderRadius:4, border:'none', cursor:'pointer',
        background: active ? 'var(--accent)' : 'var(--surface3)',
        color: active ? '#fff' : 'var(--text2)',
        fontSize:10, fontFamily:"'IBM Plex Mono', monospace",
        transition:'all 0.1s',
      }}
    >
      {icon} {label}
    </button>
  );
}

function NodeCard({ connector, onAdd }: { connector: ConnectorMeta; onAdd: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onClick={onAdd}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding:'8px 10px', borderRadius:6, cursor:'pointer',
        background: hover ? 'var(--surface3)' : 'var(--surface2)',
        border:`1px solid ${hover ? connector.color + '44' : 'var(--border)'}`,
        transition:'all 0.1s',
        display:'flex', alignItems:'center', gap:8,
      }}
    >
      <span style={{
        width:28, height:28, borderRadius:6, flexShrink:0,
        background: connector.color + '22',
        border:`1px solid ${connector.color}44`,
        display:'flex', alignItems:'center', justifyContent:'center',
        fontSize:14,
      }}>{connector.icon}</span>
      <div style={{ minWidth:0 }}>
        <div style={{ fontSize:11, fontFamily:"'Anybody', sans-serif", fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
          {connector.label}
        </div>
        {connector.actions.length > 0 && (
          <div style={{ fontSize:9, color:'var(--text3)', marginTop:1 }}>
            {connector.actions.length} action{connector.actions.length !== 1 ? 's' : ''}
          </div>
        )}
      </div>
    </div>
  );
}
