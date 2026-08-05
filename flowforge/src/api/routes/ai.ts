import { Router } from 'express';
import { z } from 'zod';
import axios from 'axios';
import { tenantAuth } from '../middleware/auth';
import { db } from '../../lib/db';

const router = Router();

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'deepseek-v4-flash-free';

function envBaseUrl() { return process.env.AI_COPILOT_BASE_URL || DEFAULT_BASE_URL; }
function envModel() { return process.env.AI_COPILOT_MODEL || DEFAULT_MODEL; }
function envLowTaskModel() { return process.env.AI_COPILOT_LOW_TASK_MODEL || ''; }
function envFallbackModel() { return process.env.AI_COPILOT_FALLBACK_MODEL || ''; }
function envFallbackBaseUrl() { return process.env.AI_COPILOT_FALLBACK_BASE_URL || ''; }

function getKey(tenantKey?: string | null) {
  return tenantKey || process.env.AI_COPILOT_API_KEY || process.env.OPENAI_API_KEY;
}

function requireKey(tenantKey?: string | null) {
  const key = getKey(tenantKey);
  if (!key) throw Object.assign(new Error('AI Copilot not configured — set AI_COPILOT_API_KEY'), { status: 503 });
  return key;
}

async function getTenantSettings(tenantId: string) {
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: {
      aiApiKey: true,
      aiBaseUrl: true,
      aiModel: true,
      aiLowTaskModel: true,
      aiFallbackModel: true,
      aiFallbackBaseUrl: true,
    },
  });
  return tenant;
}

async function callLLM(
  system: string,
  user: string,
  json = true,
  opts?: {
    key?: string | null;
    baseUrl?: string | null;
    model?: string | null;
    signal?: AbortSignal;
  },
): Promise<string> {
  const key = requireKey(opts?.key);
  const baseUrl = (opts?.baseUrl || envBaseUrl()).replace(/\/$/, '');
  const model = opts?.model || envModel();
  if (!model) throw Object.assign(new Error('AI Copilot model is not configured'), { status: 503 });
  let res;
  try {
    res = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature: 0.3,
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      },
      {
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
        signal: opts?.signal,
      }
    );
  } catch (err: any) {
    if (err.response?.data) {
      const detail = typeof err.response.data === 'string' ? err.response.data : JSON.stringify(err.response.data);
      throw Object.assign(new Error(`LLM API error (${err.response.status}): ${detail}`), { status: 502 });
    }
    if (err.code === 'ECONNABORTED') throw Object.assign(new Error('LLM API request timed out'), { status: 504 });
    throw Object.assign(new Error(`LLM API request failed: ${err.message}`), { status: 502 });
  }
  return res.data.choices[0].message.content;
}

async function callLLMWithFallback(
  system: string,
  user: string,
  json = true,
  settings: Awaited<ReturnType<typeof getTenantSettings>>,
  taskType: 'default' | 'low' = 'default',
): Promise<string> {
  const primaryModel = taskType === 'low'
    ? (settings?.aiLowTaskModel || settings?.aiModel || envLowTaskModel() || envModel())
    : (settings?.aiModel || envModel());
  const primaryBaseUrl = settings?.aiBaseUrl || envBaseUrl();
  const primaryKey = settings?.aiApiKey || null;

  const fallbackModel = settings?.aiFallbackModel || envFallbackModel();
  const fallbackBaseUrl = settings?.aiFallbackBaseUrl || envFallbackBaseUrl();

  // Try primary
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const result = await callLLM(system, user, json, {
      key: primaryKey,
      baseUrl: primaryBaseUrl,
      model: primaryModel,
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    return result;
  } catch (primaryErr) {
    // If fallback is configured, try it
    if (fallbackModel && fallbackBaseUrl) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 25000);
        const result = await callLLM(system, user, json, {
          key: primaryKey,
          baseUrl: fallbackBaseUrl,
          model: fallbackModel,
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        return result;
      } catch (fallbackErr) {
        throw Object.assign(
          new Error(`AI Copilot primary and fallback both failed: ${(primaryErr as Error).message}`),
          { status: 502 },
        );
      }
    }
    throw primaryErr;
  }
}

const NODE_REGISTRY_CTX = `
AVAILABLE NODE TYPES — Use these to build workflows. Each node type has specific config fields.

--- Triggers (start workflows) ---
1. trigger: Starts a workflow. Config: triggerType ("manual"|"webhook"|"cron"), webhookPath (string), cronExpr (string), webhookSecret (string)

--- Core Logic ---
2. http_request: Make HTTP calls. Config: method (GET|POST|PUT|PATCH|DELETE), url (string), headers (object), body (any), queryParams (object), timeout (number, ms), autoPaginate (boolean), sslVerify (boolean), graphqlQuery (string), graphqlVariables (object), soapBody (string), soapAction (string), responseParsing ("json"|"text"|"auto")
3. transform: Transform data with JSONata expression. Config: expression (string, JSONata syntax)
4. condition: Branch logic. Config: expression (string, JS expression returning boolean), trueBranch (label), falseBranch (label)
5. code: Run custom JS. Config: code (string, JavaScript code with access to input via 'input' variable), sandbox (boolean)
6. template: Render template with Handlebars. Config: template (string, Handlebars template string)

--- Data Flow ---
7. loop: Iterate over array. Config: inputPath (string, dot path to array), maxIterations (number), itemVar (string, variable name for current item)
8. split: Parallel execution. Config: branches (number, how many parallel paths)
9. merge: Merge parallel branches. Config: strategy ("append"|"merge-deep"|"first"|"waitAll")
10. delay: Pause execution. Config: duration (number, ms) or cronExpr (string)
11. set_variable: Set workflow variable. Config: key (string), value (any), scope ("workflow"|"global")
12. get_variable: Get workflow variable. Config: key (string), scope ("workflow"|"global")
13. filter: Filter array items. Config: inputPath (string), expression (string, JS boolean expression)
14. aggregate: Aggregate array data. Config: operation ("count"|"sum"|"avg"|"min"|"max"|"group"|"flatten"|"unique"|"sort"), field (string), inputPath (string)

--- Integration ---
15. sub_workflow: Run another workflow. Config: workflowId (string), inputMapping (object), waitForCompletion (boolean)
16. error_handler: Catch errors from previous nodes. Config: maxRetries (number), retryDelayMs (number), fallbackOutput (any)
17. webhook_response: Send HTTP response. Config: statusCode (number), body (any), headers (object)
18. output: Define workflow output. Config: fields (array of {key, path})

--- Communication & Notifications ---
19. slack: Send Slack message. Config: channel (string), text (string), blocks (array), action ("message"|"channel_create"|"file_upload"), token (credential ref)
20. discord: Send Discord message. Config: webhookUrl (string), content (string), embeds (array), username (string)
21. gmail: Gmail integration. Config: action ("send"|"get"), to (string), subject (string), body (string), query (string for get)
22. sendgrid: Send email via SendGrid. Config: to (string), from (string), subject (string), templateId (string), dynamicData (object)
23. twilio: Twilio SMS/call. Config: action ("sms"|"call"), to (string), from (string), message (string), twiml (string for call)
24. telegram: Send Telegram message. Config: chatId (string), text (string), parseMode ("HTML"|"Markdown")

--- Productivity ---
25. notion: Notion CRUD. Config: action ("create"|"query"|"update"), databaseId (string), properties (object), filter (object)
26. airtable: Airtable CRUD. Config: action ("create"|"read"|"update"|"delete"), baseId (string), tableName (string), record (object), formula (string)
27. google_sheets: Google Sheets. Config: action ("read"|"append"|"update"|"clear"), spreadsheetId (string), range (string), values (array)
28. google_drive: Google Drive. Config: action ("upload"|"get"|"list"|"delete"|"share"), fileName (string), mimeType (string), folderId (string)

--- Development ---
29. jira: Jira integration. Config: action ("createIssue"|"updateIssue"|"searchIssues"), project (string), summary (string), issueType (string), description (string), jql (string)
30. linear: Linear integration. Config: action ("createIssue"|"searchIssues"), teamId (string), title (string), description (string)
31. github: GitHub integration. Config: action ("issues"|"pulls"|"repos"|"releases"|"branches"|"actions"), owner (string), repo (string), title (string), body (string), state ("open"|"closed")
32. gitlab: GitLab integration. Config: action ("issues"|"mergeRequests"), projectId (string|number), title (string), description (string)

--- AI & ML ---
33. openai: OpenAI API. Config: action ("chat"|"embeddings"|"images"|"moderation"|"transcription"), model (string), prompt (string), maxTokens (number), temperature (number)
34. anthropic_ai: Anthropic Claude. Config: action ("messages"), model (string, default "claude-sonnet-4-5"), prompt (string), maxTokens (number)
35. ai_agent: Autonomous AI agent with tool calling. Config: provider ("openai"|"anthropic"), model (string), systemPrompt (string), userMessage (string), temperature (number), maxTokens (number), maxIterations (number), tools (array of HTTP tool defs), enableBuiltinTools (boolean), responseFormat ("text"|"json")
36. ai_agent_chain: Chain multiple AI agents. Config: agents (array of {provider, model, userMessage, systemPrompt, tools}), passFullHistory (boolean)
37. rag_node: RAG search. Config: action ("embed"|"search"), text (string), vectorDb ("pinecone"|"http"), indexName (string), topK (number)

--- Advanced ---
38. hitl_approval: Human-in-the-loop approval. Config: approverEmail (string), message (string), timeoutHours (number), approvalBranch (label), rejectionBranch (label)
39. mcp_client: MCP client. Config: serverUrl (string), toolName (string), arguments (object)
40. postgres: PostgreSQL queries. Config: action ("query"|"execute"), connectionString (credential ref), sql (string), params (array)
41. mysql: MySQL queries. Config: action ("query"|"execute"), connectionString (credential ref), sql (string), params (array)
42. mongodb: MongoDB operations. Config: action ("find"|"insert"|"update"|"delete"), connectionString (credential ref), database (string), collection (string), filter (object), document (object)
43. redis: Redis operations. Config: action ("get"|"set"|"delete"|"publish"), connectionString (credential ref), key (string), value (string), channel (string for publish)
44. supabase: Supabase operations. Config: action ("select"|"insert"|"update"|"rpc"), url (string), table (string), apiKey (credential ref), query (object), body (object)
45. aws_s3: AWS S3 operations. Config: action ("upload"|"get"|"list"|"delete"), bucket (string), key (string), region (string), accessKeyId (credential ref), secretAccessKey (credential ref), body (any, string or buffer)
46. stripe: Stripe integration. Config: action ("customers"|"payments"|"subscriptions"|"invoices"), apiKey (credential ref), data (object)
47. hubspot: HubSpot CRM. Config: action ("contacts"|"deals"|"companies"), apiKey (credential ref), properties (object), search (string)
48. salesforce: Salesforce CRM. Config: action ("query"|"create"|"update"|"delete"), instanceUrl (string), apiVersion (string), soqlQuery (string), object (string), record (object)
49. shopify: Shopify integration. Config: action ("products"|"orders"), store (string), apiKey (credential ref), password (credential ref)

--- Platform Features ---
50. embed_sdk: Embeddable widget to trigger workflows from external sites. Config: allowedOrigins (array of strings), rateLimit (number)
51. template_library: Browse and use pre-built workflow templates. Templates have name, description, category, tags, definition.
52. event_mesh: Redis pub/sub event bus. Config: channel (string), event (string), payload (object)
53. distributed_tracing: OpenTelemetry trace IDs propagated across API calls and execution steps.
54. multi_region: Region-aware tenant routing. Tenant has region field (default "us-east").
55. connector_marketplace: 25+ connectors available. Browse by category (ai, communication, crm, database, dev-tools, file-storage, marketing, payments, productivity, social).
56. real_time_collaboration: Real-time collaborative editing with Redis-backed presence tracking.
57. advanced_rbac: Role-based access control. Roles: owner, admin, member, viewer. Permissions: read, write, delete, admin, execute, manage_members.
58. performance_optimizations: Redis-backed response cache for http_request. Config: cacheTtl (seconds).
59. data_streaming: SSE streaming for real-time execution progress. GET /api/v1/executions/:executionId/stream.
`;

const generateSchema = z.object({
  prompt: z.string().min(3).describe('Natural language description of the workflow'),
});

router.post('/generate', tenantAuth, async (req, res, next) => {
  try {
    const { prompt } = generateSchema.parse(req.body);
    const settings = await getTenantSettings(req.tenant.id);
    const system = `You are FlowForge Copilot, an AI workflow generator. You have access to 59+ node types covering triggers, logic, integrations, AI, databases, and more.

RULES:
1. Analyze the user's description carefully — identify the trigger, actions, conditions, and data flow they need
2. Choose the MOST APPROPRIATE node types from the available list — prefer specific integrations over generic ones (e.g., use "slack" not "http_request" for Slack)
3. Set CONCRETE, MEANINGFUL config values — use realistic names, URLs, fields, etc. Don't use placeholders. Extract details from the user's prompt (names, channels, emails, etc.)
4. Connect nodes with edges in a logical top-to-bottom flow
5. Add appropriate error handling and data transformation where needed
6. Include an explanation of what the workflow does

TEMPLATE SYNTAX (for interpolating data between nodes):
- Use {{ $input.fieldName }} to reference output from the previous node (NOT $json)
- Use {{ $vars.key }} to reference workflow variables
- Use {{ $env.VAR_NAME }} to reference environment variables
- Use {{ $executionId }} for the current execution ID
- Example: "Hello {{ $input.name }}, your email is {{ $input.email }}"

${NODE_REGISTRY_CTX}

Output ONLY valid JSON with this exact format:
{
  "nodes": [
    { "id": "node-0", "type": "...", "name": "...", "config": { relevant config fields }, "position": { "x": 250, "y": 50 } }
  ],
  "edges": [
    { "id": "edge-0", "source": "node-0", "target": "node-1" }
  ],
  "explanation": "Clear explanation of what this workflow does and how it works"
}

Position nodes vertically with 200px spacing (y: 50, 250, 450, ...). Center them at x: 250.
Each node MUST have a unique id ("node-0", "node-1", ...), a valid type from the list above, a descriptive name, and a config object with appropriate fields.`;
    const content = await callLLMWithFallback(system, prompt, true, settings);
    const parsed = JSON.parse(content);
    res.json({
      definition: { nodes: parsed.nodes || [], edges: parsed.edges || [] },
      explanation: parsed.explanation || '',
    });
  } catch (err) { next(err); }
});

const configureSchema = z.object({
  nodeType: z.string(),
  intent: z.string().min(3).describe('What the user wants this node to do'),
  workflowContext: z.string().optional().describe('Optional description of the surrounding workflow'),
});

router.post('/configure', tenantAuth, async (req, res, next) => {
  try {
    const { nodeType, intent, workflowContext } = configureSchema.parse(req.body);
    const settings = await getTenantSettings(req.tenant.id);
    const system = `You are FlowForge Copilot, an AI that suggests node configuration.
${NODE_REGISTRY_CTX}
Given a node type and user intent, suggest configuration values for that node.
Output JSON: { "config": {...}, "explanation": "..." }
Include only fields relevant to the intent. Set sensible defaults.`;
    const user = `Node type: ${nodeType}\nIntent: ${intent}${workflowContext ? `\nWorkflow: ${workflowContext}` : ''}`;
    const content = await callLLMWithFallback(system, user, true, settings, 'low');
    res.json(JSON.parse(content));
  } catch (err) { next(err); }
});

const diagnoseSchema = z.object({
  errorMsg: z.string(),
  nodeType: z.string().optional(),
  workflowConfig: z.any().optional(),
});

router.post('/diagnose', tenantAuth, async (req, res, next) => {
  try {
    const { errorMsg, nodeType, workflowConfig } = diagnoseSchema.parse(req.body);
    const settings = await getTenantSettings(req.tenant.id);
    const system = `You are FlowForge Copilot, an AI that diagnoses workflow execution errors.
Given an error message and optional context, explain:
1. What caused the error (in plain English)
2. How to fix it (specific, actionable steps)
3. How to prevent it in the future

Output JSON: { "cause": "...", "fix": "...", "prevention": "..." }`;
    const ctx = nodeType ? `\nNode type: ${nodeType}` : '';
    const wf = workflowConfig ? `\nNode config: ${JSON.stringify(workflowConfig)}` : '';
    const content = await callLLMWithFallback(system, `Error: ${errorMsg}${ctx}${wf}`, true, settings, 'low');
    res.json(JSON.parse(content));
  } catch (err) { next(err); }
});

const optimizeSchema = z.object({
  nodes: z.array(z.any()),
  edges: z.array(z.any()),
});

router.post('/optimize', tenantAuth, async (req, res, next) => {
  try {
    const { nodes, edges } = optimizeSchema.parse(req.body);
    const settings = await getTenantSettings(req.tenant.id);
    const system = `You are FlowForge Copilot, an AI that optimizes workflows.
${NODE_REGISTRY_CTX}
Analyze the workflow and suggest specific improvements:
1. Performance bottlenecks
2. Error handling improvements
3. Alternative approaches
4. Best practices

Output JSON: { "suggestions": [{ "type": "performance"|"reliability"|"simplification"|"best_practice", "title": "...", "description": "..." }] }`;
    const content = await callLLMWithFallback(system, JSON.stringify({ nodes, edges }), true, settings, 'low');
    res.json(JSON.parse(content));
  } catch (err) { next(err); }
});

// ─── Test AI Connection ─────────────────────────────────────────────────────

const testSchema = z.object({
  model: z.string().optional(),
  baseUrl: z.string().optional(),
});

router.post('/test', tenantAuth, async (req, res, next) => {
  try {
    const { model, baseUrl } = testSchema.parse(req.body);
    const settings = await getTenantSettings(req.tenant.id);
    const key = getKey(settings?.aiApiKey);
    if (!key) {
      res.status(400).json({ ok: false, error: 'No API key configured — set one in AI Copilot Settings or via AI_COPILOT_API_KEY env var' });
      return;
    }
    const testModel = model || settings?.aiModel || envModel() || DEFAULT_MODEL;
    if (!testModel) {
      res.status(400).json({ ok: false, error: 'No model configured' });
      return;
    }
    const testBaseUrl = baseUrl || settings?.aiBaseUrl || envBaseUrl() || DEFAULT_BASE_URL;
    if (!testBaseUrl) {
      res.status(400).json({ ok: false, error: 'No base URL configured' });
      return;
    }
    const start = Date.now();
    await callLLM('Reply with just the word: ok', 'test', false, {
      key,
      baseUrl: testBaseUrl,
      model: testModel,
    });
    res.json({ ok: true, latencyMs: Date.now() - start, model: testModel, baseUrl: testBaseUrl });
  } catch (err) {
    res.status(502).json({ ok: false, error: (err as Error).message });
  }
});

// ─── AI Settings (tenant-specific, platform-wide) ──────────────────────────

const settingsSchema = z.object({
  aiApiKey: z.string().nullable().optional().describe('OpenAI-compatible API key for AI Copilot'),
  aiBaseUrl: z.string().nullable().optional().describe('Base URL for primary LLM provider (OpenAI-compatible)'),
  aiModel: z.string().nullable().optional().describe('Primary model for main tasks'),
  aiLowTaskModel: z.string().nullable().optional().describe('Cheaper/faster model for low-priority tasks (configure, diagnose, optimize)'),
  aiFallbackModel: z.string().nullable().optional().describe('Fallback model if primary provider fails'),
  aiFallbackBaseUrl: z.string().nullable().optional().describe('Base URL for fallback provider'),
});

router.get('/settings', tenantAuth, async (req, res, next) => {
  try {
    const settings = await getTenantSettings(req.tenant.id);
    res.json({
      aiApiKey: settings?.aiApiKey || null,
      aiBaseUrl: settings?.aiBaseUrl || envBaseUrl(),
      aiModel: settings?.aiModel || envModel(),
      aiLowTaskModel: settings?.aiLowTaskModel || envLowTaskModel(),
      aiFallbackModel: settings?.aiFallbackModel || envFallbackModel(),
      aiFallbackBaseUrl: settings?.aiFallbackBaseUrl || envFallbackBaseUrl(),
    });
  } catch (err) { next(err); }
});

router.put('/settings', tenantAuth, async (req, res, next) => {
  try {
    const data = settingsSchema.parse(req.body);
    await db.tenant.update({
      where: { id: req.tenant.id },
      data: {
        aiApiKey: data.aiApiKey || null,
        aiBaseUrl: data.aiBaseUrl || null,
        aiModel: data.aiModel || null,
        aiLowTaskModel: data.aiLowTaskModel || null,
        aiFallbackModel: data.aiFallbackModel || null,
        aiFallbackBaseUrl: data.aiFallbackBaseUrl || null,
      },
    });
    res.json({
      aiApiKey: data.aiApiKey || null,
      aiBaseUrl: data.aiBaseUrl || envBaseUrl(),
      aiModel: data.aiModel || envModel(),
      aiLowTaskModel: data.aiLowTaskModel || envLowTaskModel(),
      aiFallbackModel: data.aiFallbackModel || envFallbackModel(),
      aiFallbackBaseUrl: data.aiFallbackBaseUrl || envFallbackBaseUrl(),
    });
  } catch (err) { next(err); }
});

export default router;
