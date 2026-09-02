// src/connectors/executor.ts
// Executes connector nodes by calling real external APIs

import axios from 'axios';
import type { WorkflowNode, NodeContext } from '../types/workflow';
import { getConnector } from './registry';
import { interpolate } from '../worker/nodeExecutors';

export interface ConnectorResult {
  output: unknown;
}

async function ip(v: unknown, ctx: NodeContext) { return await interpolate(v, ctx); }

/**
 * Execute a connector node.
 */
export async function executeConnector(node: WorkflowNode, ctx: NodeContext): Promise<ConnectorResult> {
  const cfg = node.config as any;
  const action = cfg.action as string;
  const params = (cfg.params || {}) as Record<string, unknown>;
  const creds = ctx.$credentials;

  // Interpolate all param values
  const p: Record<string, any> = {};
  for (const [k, v] of Object.entries(params)) {
    p[k] = await interpolate(v, ctx);
  }

  switch (node.type) {
    // ── SLACK ───────────────────────────────────────────────────────────────
    case 'slack': {
      const token = creds.botToken;
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
      if (action === 'send_message') {
        const r = await axios.post('https://slack.com/api/chat.postMessage', { channel: p.channel, text: p.text, blocks: p.blocks, username: p.username, icon_emoji: p.icon_emoji }, { headers: h });
        return { output: r.data };
      }
      if (action === 'create_channel') {
        const r = await axios.post('https://slack.com/api/conversations.create', { name: p.name, is_private: p.is_private }, { headers: h });
        return { output: r.data };
      }
      if (action === 'get_user') {
        const r = await axios.get(`https://slack.com/api/users.info?user=${p.user}`, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── DISCORD ─────────────────────────────────────────────────────────────
    case 'discord': {
      if (action === 'send_message') {
        const r = await axios.post(`https://discord.com/api/v10/channels/${p.channelId}/messages`,
          { content: p.content, embeds: p.embeds },
          { headers: { Authorization: `Bot ${creds.botToken}`, 'Content-Type': 'application/json' } });
        return { output: r.data };
      }
      if (action === 'webhook') {
        const r = await axios.post(p.webhookUrl, { content: p.content, username: p.username, embeds: p.embeds });
        return { output: r.data };
      }
      break;
    }

    // ── SENDGRID ─────────────────────────────────────────────────────────────
    case 'sendgrid': {
      if (action === 'send_email') {
        const body: any = { personalizations: [{ to: [{ email: p.to }] }], from: { email: p.from }, subject: p.subject };
        if (p.html) body.content = [{ type: 'text/html', value: p.html }];
        if (p.templateId) { body.template_id = p.templateId; body.dynamic_template_data = p.dynamicTemplateData; }
        const r = await axios.post('https://api.sendgrid.com/v3/mail/send', body,
          { headers: { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' } });
        return { output: { statusCode: r.status, sent: true } };
      }
      break;
    }

    // ── TWILIO ───────────────────────────────────────────────────────────────
    case 'twilio': {
      const auth = { username: creds.accountSid, password: creds.authToken };
      if (action === 'send_sms') {
        const fd = new URLSearchParams({ To: p.to, From: p.from, Body: p.body });
        const r = await axios.post(`https://api.twilio.com/2010-04-01/Accounts/${creds.accountSid}/Messages.json`,
          fd, { auth, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        return { output: r.data };
      }
      break;
    }

    // ── TELEGRAM ─────────────────────────────────────────────────────────────
    case 'telegram': {
      if (action === 'send_message') {
        const r = await axios.post(`https://api.telegram.org/bot${creds.botToken}/sendMessage`,
          { chat_id: p.chatId, text: p.text, parse_mode: p.parseMode });
        return { output: r.data };
      }
      break;
    }

    // ── NOTION ───────────────────────────────────────────────────────────────
    case 'notion': {
      const h = { Authorization: `Bearer ${creds.apiKey}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' };
      if (action === 'create_page') {
        const body: any = { parent: {}, properties: p.properties || {} };
        if (p.parentId?.includes('-')) { body.parent = { database_id: p.parentId }; }
        else { body.parent = { page_id: p.parentId }; }
        body.properties.title = { title: [{ text: { content: p.title } }] };
        const r = await axios.post('https://api.notion.com/v1/pages', body, { headers: h });
        return { output: r.data };
      }
      if (action === 'query_database') {
        const body: any = { filter: p.filter, sorts: p.sorts, page_size: p.pageSize || 10 };
        const r = await axios.post(`https://api.notion.com/v1/databases/${p.databaseId}/query`, body, { headers: h });
        return { output: r.data };
      }
      if (action === 'update_page') {
        const r = await axios.patch(`https://api.notion.com/v1/pages/${p.pageId}`, { properties: p.properties }, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── AIRTABLE ─────────────────────────────────────────────────────────────
    case 'airtable': {
      const h = { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' };
      const base = `https://api.airtable.com/v0/${p.baseId}/${encodeURIComponent(p.tableId)}`;
      if (action === 'list_records') {
        const params: any = { maxRecords: p.maxRecords || 100 };
        if (p.filterByFormula) params.filterByFormula = p.filterByFormula;
        const r = await axios.get(base, { headers: h, params });
        return { output: r.data };
      }
      if (action === 'create_record') {
        const r = await axios.post(base, { fields: p.fields }, { headers: h });
        return { output: r.data };
      }
      if (action === 'update_record') {
        const r = await axios.patch(`${base}/${p.recordId}`, { fields: p.fields }, { headers: h });
        return { output: r.data };
      }
      if (action === 'delete_record') {
        const r = await axios.delete(`${base}/${p.recordId}`, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── GOOGLE SHEETS ────────────────────────────────────────────────────────
    case 'google_sheets': {
      // Exchange refresh token for access token
      const tokenRes = await axios.post('https://oauth2.googleapis.com/token', {
        client_id: creds.clientId, client_secret: creds.clientSecret,
        refresh_token: creds.refreshToken, grant_type: 'refresh_token',
      });
      const accessToken = tokenRes.data.access_token;
      const h = { Authorization: `Bearer ${accessToken}` };
      const baseUrl = `https://sheets.googleapis.com/v4/spreadsheets/${p.spreadsheetId}`;
      if (action === 'read_rows') {
        const r = await axios.get(`${baseUrl}/values/${encodeURIComponent(p.range)}`, { headers: h });
        return { output: r.data };
      }
      if (action === 'append_rows') {
        const r = await axios.post(`${baseUrl}/values/${encodeURIComponent(p.range)}:append?valueInputOption=RAW`,
          { values: p.values }, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── JIRA ─────────────────────────────────────────────────────────────────
    case 'jira': {
      const auth = Buffer.from(`${creds.email}:${creds.apiToken}`).toString('base64');
      const h = { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json', Accept: 'application/json' };
      const jiraBase = `https://${creds.domain}/rest/api/3`;
      if (action === 'create_issue') {
        const body = { fields: { project: { key: p.project }, summary: p.summary, description: p.description ? { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: p.description }] }] } : undefined, issuetype: { name: p.issueType || 'Task' }, priority: p.priority ? { name: p.priority } : undefined, labels: p.labels } };
        const r = await axios.post(`${jiraBase}/issue`, body, { headers: h });
        return { output: r.data };
      }
      if (action === 'search_issues') {
        const r = await axios.get(`${jiraBase}/search?jql=${encodeURIComponent(p.jql)}&maxResults=${p.maxResults || 20}`, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── LINEAR ───────────────────────────────────────────────────────────────
    case 'linear': {
      const h = { Authorization: creds.apiKey, 'Content-Type': 'application/json' };
      if (action === 'create_issue') {
        const mutation = `mutation { issueCreate(input: { teamId: "${p.teamId}", title: "${p.title}", description: "${p.description || ''}", priority: ${p.priority || 0} }) { success issue { id identifier title } } }`;
        const r = await axios.post('https://api.linear.app/graphql', { query: mutation }, { headers: h });
        return { output: r.data.data };
      }
      break;
    }

    // ── GITHUB ───────────────────────────────────────────────────────────────
    case 'github': {
      const h = { Authorization: `token ${creds.token}`, Accept: 'application/vnd.github.v3+json', 'Content-Type': 'application/json' };
      if (action === 'create_issue') {
        const r = await axios.post(`https://api.github.com/repos/${p.owner}/${p.repo}/issues`, { title: p.title, body: p.body, labels: p.labels, assignees: p.assignees }, { headers: h });
        return { output: r.data };
      }
      if (action === 'create_pr') {
        const r = await axios.post(`https://api.github.com/repos/${p.owner}/${p.repo}/pulls`, { title: p.title, body: p.body, head: p.head, base: p.base || 'main', draft: p.draft }, { headers: h });
        return { output: r.data };
      }
      if (action === 'get_repo') {
        const r = await axios.get(`https://api.github.com/repos/${p.owner}/${p.repo}`, { headers: h });
        return { output: r.data };
      }
      if (action === 'trigger_workflow') {
        const r = await axios.post(`https://api.github.com/repos/${p.owner}/${p.repo}/actions/workflows/${p.workflowId}/dispatches`, { ref: p.ref || 'main', inputs: p.inputs || {} }, { headers: h });
        return { output: { triggered: true, status: r.status } };
      }
      break;
    }

    // ── OPENAI ───────────────────────────────────────────────────────────────
    case 'openai': {
      const h = { Authorization: `Bearer ${creds.apiKey}`, 'Content-Type': 'application/json' };
      if (action === 'chat_completion') {
        type OpenAIMessageRole = 'system' | 'user' | 'assistant';
        interface OpenAIMessage {
          role: OpenAIMessageRole;
          content: string;
        }
        interface OpenAIChatRequestBody {
          model: string;
          messages: OpenAIMessage[];
          max_tokens: number;
          temperature: number;
          response_format?: { type: 'json_object' };
        }
        const msgs: OpenAIMessage[] = [];
        if (p.systemPrompt) msgs.push({ role: 'system', content: String(p.systemPrompt) });
        msgs.push({ role: 'user', content: String(p.userMessage) });
        const body: OpenAIChatRequestBody = { model: String(p.model || 'gpt-4o'), messages: msgs, max_tokens: Number(p.maxTokens || 1000), temperature: Number(p.temperature ?? 0.7) };
        if (p.responseFormat === 'json_object') body.response_format = { type: 'json_object' };
        const r = await axios.post('https://api.openai.com/v1/chat/completions', body, { headers: h });
        const content = r.data.choices[0].message.content;
        return { output: p.responseFormat === 'json_object' ? JSON.parse(content) : content };
      }
      if (action === 'embed_text') {
        const r = await axios.post('https://api.openai.com/v1/embeddings', { input: p.input, model: p.model || 'text-embedding-3-small' }, { headers: h });
        return { output: r.data };
      }
      if (action === 'generate_image') {
        const r = await axios.post('https://api.openai.com/v1/images/generations', { prompt: p.prompt, model: p.model || 'dall-e-3', n: 1, size: p.size || '1024x1024', quality: p.quality || 'standard' }, { headers: h });
        return { output: r.data.data[0] };
      }
      break;
    }

    // ── ANTHROPIC ────────────────────────────────────────────────────────────
    case 'anthropic_ai': {
      const h = { 'x-api-key': creds.apiKey, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' };
      if (action === 'message') {
        const body: any = { model: p.model || 'claude-sonnet-4-5', max_tokens: p.maxTokens || 1000, messages: [{ role: 'user', content: p.userMessage }] };
        if (p.systemPrompt) body.system = p.systemPrompt;
        const r = await axios.post('https://api.anthropic.com/v1/messages', body, { headers: h });
        return { output: r.data.content[0].text };
      }
      break;
    }

    // ── STRIPE ───────────────────────────────────────────────────────────────
    case 'stripe': {
      const h = { Authorization: `Bearer ${creds.secretKey}`, 'Content-Type': 'application/x-www-form-urlencoded' };
      if (action === 'create_customer') {
        const fd = new URLSearchParams({ email: p.email, name: p.name || '' });
        const r = await axios.post('https://api.stripe.com/v1/customers', fd, { headers: h });
        return { output: r.data };
      }
      if (action === 'create_payment_intent') {
        const fd = new URLSearchParams({ amount: String(p.amount), currency: p.currency || 'usd' });
        if (p.customerId) fd.append('customer', p.customerId);
        const r = await axios.post('https://api.stripe.com/v1/payment_intents', fd, { headers: h });
        return { output: r.data };
      }
      if (action === 'retrieve_customer') {
        const r = await axios.get(`https://api.stripe.com/v1/customers/${p.customerId}`, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── HUBSPOT ──────────────────────────────────────────────────────────────
    case 'hubspot': {
      const h = { Authorization: `Bearer ${creds.privateAppToken}`, 'Content-Type': 'application/json' };
      if (action === 'create_contact') {
        const props: any = { email: p.email };
        if (p.firstName) props.firstname = p.firstName;
        if (p.lastName) props.lastname = p.lastName;
        if (p.phone) props.phone = p.phone;
        if (p.company) props.company = p.company;
        const r = await axios.post('https://api.hubapi.com/crm/v3/objects/contacts', { properties: props }, { headers: h });
        return { output: r.data };
      }
      if (action === 'search_contacts') {
        const r = await axios.post('https://api.hubapi.com/crm/v3/objects/contacts/search', { query: p.query, limit: p.limit || 10 }, { headers: h });
        return { output: r.data };
      }
      if (action === 'create_deal') {
        const props: any = { dealname: p.dealName, amount: p.amount, dealstage: p.stage };
        const r = await axios.post('https://api.hubapi.com/crm/v3/objects/deals', { properties: props }, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── RSS FEED ─────────────────────────────────────────────────────────────
    case 'rss_feed': {
      if (action === 'read_feed') {
        const r = await axios.get(p.url, { headers: { Accept: 'application/rss+xml, application/xml, text/xml' } });
        // Basic XML parsing - return raw for now
        return { output: { raw: r.data.slice(0, 5000), url: p.url } };
      }
      break;
    }

    // ── SHOPIFY ──────────────────────────────────────────────────────────────
    case 'shopify': {
      const h = { 'X-Shopify-Access-Token': creds.accessToken, 'Content-Type': 'application/json' };
      const base = `https://${creds.shop}/admin/api/2024-01`;
      if (action === 'get_products') {
        const r = await axios.get(`${base}/products.json?limit=${p.limit || 10}&status=${p.status || 'active'}`, { headers: h });
        return { output: r.data };
      }
      if (action === 'get_order') {
        const r = await axios.get(`${base}/orders/${p.orderId}.json`, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── SUPABASE ─────────────────────────────────────────────────────────────
    case 'supabase': {
      const h = { apikey: creds.serviceRoleKey, Authorization: `Bearer ${creds.serviceRoleKey}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
      const base = `${creds.url}/rest/v1`;
      if (action === 'select') {
        const filter = p.filter ? Object.entries(p.filter as any).map(([k,v]) => `${k}=eq.${v}`).join('&') : '';
        const url = `${base}/${p.table}?select=${p.select || '*'}&limit=${p.limit || 10}${filter ? '&' + filter : ''}`;
        const r = await axios.get(url, { headers: h });
        return { output: r.data };
      }
      if (action === 'insert') {
        const r = await axios.post(`${base}/${p.table}`, p.data, { headers: h });
        return { output: r.data };
      }
      if (action === 'rpc') {
        const r = await axios.post(`${base}/rpc/${p.fn}`, p.params || {}, { headers: h });
        return { output: r.data };
      }
      break;
    }

    // ── TELEGRAM ─────────────────────────────────────────────────────────────
    case 'typeform': {
      const h = { Authorization: `Bearer ${creds.apiToken}` };
      if (action === 'get_responses') {
        const r = await axios.get(`https://api.typeform.com/forms/${p.formId}/responses?page_size=${p.pageSize || 10}`, { headers: h });
        return { output: r.data };
      }
      if (action === 'list_forms') {
        const r = await axios.get('https://api.typeform.com/forms', { headers: h });
        return { output: r.data };
      }
      break;
    }
  }

  throw new Error(`Unknown action "${action}" for connector "${node.type}"`);
}
