import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, X, Sparkles, Loader2, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import { copilotApi, workflowsApi, type CopilotGenerateResult, type CopilotConfigureResult, type CopilotDiagnoseResult, type CopilotOptimizeResult, type Workflow } from '../api/client';
import { useStore } from '../store';
import toast from 'react-hot-toast';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  type?: 'generate' | 'configure' | 'diagnose' | 'optimize' | 'text';
  data?: any;
}

export function CopilotPanel() {
  const { activeWorkflow, setRightPanel, setActiveWorkflow, workflows, setWorkflows } = useStore();
  const [messages, setMessages] = useState<Message[]>([
    { id: 'welcome', role: 'assistant', text: 'Hi! I\'m the FlowForge Copilot. I can help you:\n\n• **Generate workflows** from natural language ("Send a Slack message when a GitHub issue is labeled urgent")\n• **Configure nodes** ("Set up an HTTP request to get users from my API")\n• **Diagnose errors** ("This failed with 401")\n• **Optimize** your workflow for performance & reliability\n\nWhat would you like to do?', type: 'text' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const promptLower = text.toLowerCase();

      if (promptLower.includes('diagnos') || promptLower.includes('error') || promptLower.includes('fail') || promptLower.includes('bug')) {
        await handleDiagnose(text);
      } else if (promptLower.includes('optimize') || promptLower.includes('improve') || promptLower.includes('speed up') || promptLower.includes('slow')) {
        await handleOptimize(text);
      } else if (promptLower.includes('configure') || promptLower.includes('set up') || promptLower.includes('config') || promptLower.includes('node config')) {
        await handleConfigure(text);
      } else {
        await handleGenerate(text);
      }
    } catch (err: any) {
      setMessages(prev => [...prev, {
        id: `a-${Date.now()}`, role: 'assistant', text: `Error: ${err.message}`, type: 'text',
      }]);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerate(prompt: string) {
    const res = await copilotApi.generateWorkflow(prompt);
    const data = res.data;
    setMessages(prev => [...prev, {
      id: `a-${Date.now()}`, role: 'assistant', text: data.explanation || 'Here\'s the generated workflow:', type: 'generate', data: { nodes: data.nodes, edges: data.edges, variables: data.variables },
    }]);
  }

  async function handleConfigure(intent: string) {
    const nodeType = guessNodeType(intent);
    const res = await copilotApi.configureNode(nodeType, intent);
    const data = res.data;
    setMessages(prev => [...prev, {
      id: `a-${Date.now()}`, role: 'assistant',
      text: data.explanation || `Suggested config for **${nodeType}**:`,
      type: 'configure', data: { nodeType, config: data.config },
    }]);
  }

  async function handleDiagnose(text: string) {
    const errorMsg = text.replace(/diagnos(e|is)/i, '').trim() || 'Unknown error';
    const res = await copilotApi.diagnoseError(errorMsg);
    const data = res.data;
    setMessages(prev => [...prev, {
      id: `a-${Date.now()}`, role: 'assistant',
      text: `**🔍 Diagnosis**\n\n**Cause:** ${data.cause}\n\n**Fix:** ${data.fix}\n\n**Prevention:** ${data.prevention}`,
      type: 'diagnose', data,
    }]);
  }

  async function handleOptimize(text: string) {
    if (!activeWorkflow?.definition) {
      setMessages(prev => [...prev, {
        id: `a-${Date.now()}`, role: 'assistant', text: 'Please open a workflow first so I can analyze and optimize it.', type: 'text',
      }]);
      return;
    }
    const { nodes, edges } = activeWorkflow.definition;
    const res = await copilotApi.optimizeWorkflow(nodes, edges);
    const data = res.data;
    const suggestions = data.suggestions.map((s: any) =>
      `**${s.type.toUpperCase()}:** ${s.title}\n${s.description}`
    ).join('\n\n');
    setMessages(prev => [...prev, {
      id: `a-${Date.now()}`, role: 'assistant',
      text: `**🚀 Optimization Suggestions**\n\n${suggestions}`,
      type: 'optimize', data,
    }]);
  }

  function guessNodeType(intent: string): string {
    const lower = intent.toLowerCase();
    if (lower.includes('http') || lower.includes('api') || lower.includes('fetch') || lower.includes('request')) return 'http_request';
    if (lower.includes('slack')) return 'slack';
    if (lower.includes('email') || lower.includes('gmail') || lower.includes('sendgrid')) return 'gmail';
    if (lower.includes('github')) return 'github';
    if (lower.includes('gitlab')) return 'gitlab';
    if (lower.includes('notion')) return 'notion';
    if (lower.includes('airtable')) return 'airtable';
    if (lower.includes('sheet') || lower.includes('google sheet')) return 'google_sheets';
    if (lower.includes('drive') || lower.includes('google drive')) return 'google_drive';
    if (lower.includes('jira')) return 'jira';
    if (lower.includes('linear')) return 'linear';
    if (lower.includes('postgres') || lower.includes('sql')) return 'postgres';
    if (lower.includes('mysql')) return 'mysql';
    if (lower.includes('mongo')) return 'mongodb';
    if (lower.includes('redis')) return 'redis_node';
    if (lower.includes('s3') || lower.includes('aws')) return 'aws_s3';
    if (lower.includes('stripe')) return 'stripe';
    if (lower.includes('hubspot')) return 'hubspot';
    if (lower.includes('salesforce')) return 'salesforce';
    if (lower.includes('shopify')) return 'shopify';
    if (lower.includes('notion')) return 'notion';
    if (lower.includes('openai') || lower.includes('gpt') || lower.includes('chatgpt')) return 'openai';
    if (lower.includes('claude') || lower.includes('anthropic')) return 'anthropic_ai';
    if (lower.includes('discord')) return 'discord';
    if (lower.includes('twilio') || lower.includes('sms')) return 'twilio';
    if (lower.includes('telegram')) return 'telegram';
    if (lower.includes('transform') || lower.includes('jsonata')) return 'transform';
    if (lower.includes('condition') || lower.includes('if ')) return 'condition';
    if (lower.includes('filter')) return 'filter';
    if (lower.includes('loop') || lower.includes('iterate')) return 'loop';
    if (lower.includes('code') || lower.includes('javascript') || lower.includes('script')) return 'code';
    if (lower.includes('template')) return 'template';
    if (lower.includes('delay') || lower.includes('wait')) return 'delay';
    if (lower.includes('sub workflow') || lower.includes('subworkflow')) return 'sub_workflow';
    if (lower.includes('webhook')) return 'trigger';
    if (lower.includes('cron') || lower.includes('schedule')) return 'trigger';
    return 'http_request';
  }

  async function applyGeneratedWorkflow(definition: { nodes: any[]; edges: any[] }) {
    try {
      if (activeWorkflow) {
        const updated: Workflow = { ...activeWorkflow, definition };
        setActiveWorkflow(updated);
        setWorkflows(workflows.map(w => w.id === updated.id ? updated : w));

        toast.success('Workflow updated on canvas! Save to persist.');
      } else {
        const res = await workflowsApi.create({ name: 'Untitled Workflow', definition, isActive: true, triggerType: 'manual' });
        const created = res.data;
        setActiveWorkflow(created);
        setWorkflows([...workflows, created]);

        toast.success('New workflow created and applied to canvas!');
      }
    } catch {
      toast.error('Failed to apply workflow to canvas.');
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  const typeIcons: Record<string, React.ReactNode> = {
    generate: <Sparkles size={14} />,
    configure: <Bot size={14} />,
    diagnose: <AlertTriangle size={14} />,
    optimize: <Sparkles size={14} />,
  };

  return (
    <div style={{
      width: 380, background: 'var(--bg-0)',
      borderLeft: '1px solid var(--line-1)',
      display: 'flex', flexDirection: 'column', flexShrink: 0,
      animation: 'fadeIn 0.15s ease',
      overflow: 'hidden',
    }}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div style={{
        height: 46, flexShrink: 0,
        borderBottom: '1px solid var(--line-1)',
        background: 'var(--bg-1)',
        display: 'flex', alignItems: 'center',
        padding: '0 14px', gap: 8,
      }}>
        <div style={{
          width: 26, height: 26, borderRadius: 6,
          background: 'linear-gradient(135deg, #7c5cff, #a78bfa)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 10px rgba(124,92,255,0.4)',
        }}>
          <Bot size={13} color="#fff" strokeWidth={2.5} />
        </div>
        <span style={{ fontWeight: 700, fontSize: 13, fontFamily: 'var(--ui)', color: 'var(--fg-1)', flex: 1 }}>
          Copilot
        </span>
        <button onClick={() => setRightPanel(null)}
          style={{ width: 28, height: 28, padding: 0, background: 'transparent', border: 'none', color: 'var(--fg-3)', cursor: 'pointer', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <X size={14} strokeWidth={2} />
        </button>
      </div>

      {/* ── Messages ───────────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {messages.map(msg => (
          <div key={msg.id} style={{
            display: 'flex', flexDirection: 'column', gap: 4,
            alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
          }}>
            {msg.role === 'assistant' && msg.type && msg.type !== 'text' && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 9, color: 'var(--fg-3)', fontFamily: 'var(--mono)', letterSpacing: '0.06em',
                textTransform: 'uppercase',
              }}>
                {typeIcons[msg.type]} {msg.type}
              </div>
            )}
            <div style={{
              maxWidth: '90%',
              padding: '8px 12px',
              borderRadius: 10,
              fontSize: 12, lineHeight: 1.5,
              background: msg.role === 'user' ? 'var(--brand)' : 'var(--bg-2)',
              color: msg.role === 'user' ? '#fff' : 'var(--fg-1)',
              border: msg.role === 'user' ? 'none' : '1px solid var(--line-1)',
              whiteSpace: 'pre-wrap',
            }}>
              {renderMessageText(msg.text)}
            </div>

            {/* Apply button for generated workflows */}
            {msg.type === 'generate' && msg.data && (
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button onClick={() => applyGeneratedWorkflow(msg.data)}
                  style={{
                    padding: '4px 10px', background: 'var(--brand)', border: 'none',
                    borderRadius: 6, color: '#fff', cursor: 'pointer',
                    fontSize: 10, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4,
                  }}>
                  <Sparkles size={10} /> Apply to Canvas
                </button>
              </div>
            )}

            {/* Apply for configure */}
            {msg.type === 'configure' && msg.data && (
              <div style={{ fontSize: 10, color: 'var(--fg-3)', padding: '4px 0' }}>
                Config for <strong>{msg.data.nodeType}</strong>: {JSON.stringify(msg.data.config)}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--fg-3)', fontSize: 11, padding: '4px 0' }}>
            <Loader2 size={12} className="spin" />
            Thinking...
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* ── Input ──────────────────────────────────────────────────────── */}
      <div style={{
        padding: '10px 12px',
        borderTop: '1px solid var(--line-1)',
        background: 'var(--bg-1)',
      }}>
        <div style={{
          display: 'flex', gap: 6,
          background: 'var(--bg-2)',
          border: '1px solid var(--line-2)',
          borderRadius: 10,
          padding: '4px 4px 4px 12px',
        }}>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe your workflow..."
            rows={1}
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              color: 'var(--fg-1)', fontFamily: 'var(--ui)', fontSize: 12,
              resize: 'none', padding: '6px 0',
              lineHeight: 1.4,
            }}
          />
          <button onClick={send} disabled={loading || !input.trim()}
            style={{
              width: 32, height: 32, padding: 0,
              background: loading || !input.trim() ? 'var(--bg-3)' : 'var(--brand)',
              border: 'none', borderRadius: 8,
              color: loading || !input.trim() ? 'var(--fg-3)' : '#fff',
              cursor: loading || !input.trim() ? 'default' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
            {loading ? <Loader2 size={13} className="spin" /> : <Send size={13} strokeWidth={2.5} />}
          </button>
        </div>
        <div style={{ fontSize: 9, color: 'var(--fg-4)', marginTop: 6, textAlign: 'center' }}>
          AI Copilot — results may vary. Requires AI_COPILOT_API_KEY.
        </div>
      </div>
    </div>
  );
}

function renderMessageText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}
