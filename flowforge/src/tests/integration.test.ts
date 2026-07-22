// src/tests/integration.test.ts
// Integration test suite — run with: npx ts-node src/tests/integration.test.ts
import axios from 'axios';

const BASE = process.env.API_URL || 'http://localhost:3000';
const API_KEY = process.env.TEST_API_KEY || 'ff_demo_acme_key_1234';
const ADMIN_KEY = process.env.ADMIN_KEY || 'your_api_secret_here';

const api = axios.create({
  baseURL: BASE,
  headers: { 'X-Api-Key': API_KEY, 'Content-Type': 'application/json' },
  validateStatus: () => true,
});

const admin = axios.create({
  baseURL: BASE,
  headers: { 'X-Admin-Key': ADMIN_KEY, 'Content-Type': 'application/json' },
  validateStatus: () => true,
});

// ─── Test runner ──────────────────────────────────────────────────────────────
let passed = 0; let failed = 0;
const results: { name: string; ok: boolean; msg?: string }[] = [];

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ name, ok: true });
    passed++;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (err: any) {
    results.push({ name, ok: false, msg: err.message });
    failed++;
    process.stdout.write(`  ✗ ${name}: ${err.message}\n`);
  }
}

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

function assertStatus(actual: number, expected: number, body?: any) {
  if (actual !== expected) throw new Error(`Expected HTTP ${expected}, got ${actual}. Body: ${JSON.stringify(body)?.slice(0, 200)}`);
}

// ─── Sleep helper ─────────────────────────────────────────────────────────────
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ─── Test IDs (shared across tests) ──────────────────────────────────────────
let workflowId: string;
let executionId: string;
let credentialId: string;
let workspaceId: string;
let variableId: string;

async function runAll() {
  console.log('\n🧪 FlowForge Integration Tests\n');
  console.log(`  Target: ${BASE}`);
  console.log(`  API Key: ${API_KEY}\n`);

  // ── Health ──────────────────────────────────────────────────────────────────
  console.log('Health');
  await test('GET /health returns 200', async () => {
    const r = await axios.get(`${BASE}/health`);
    assertStatus(r.status, 200);
    assert(r.data.status === 'ok', 'status should be ok');
    assert(typeof r.data.version === 'string', 'should have version');
  });

  // ── Auth ────────────────────────────────────────────────────────────────────
  console.log('\nAuth');
  await test('Rejects missing API key', async () => {
    const r = await axios.get(`${BASE}/api/v1/workflows`, { validateStatus: () => true });
    assertStatus(r.status, 401);
  });
  await test('Rejects invalid API key', async () => {
    const r = await axios.get(`${BASE}/api/v1/workflows`, { headers:{ 'X-Api-Key':'bad_key' }, validateStatus: () => true });
    assertStatus(r.status, 401);
  });
  await test('Accepts valid API key', async () => {
    const r = await api.get('/api/v1/workflows');
    assertStatus(r.status, 200);
  });

  // ── Workflows CRUD ──────────────────────────────────────────────────────────
  console.log('\nWorkflows');
  await test('List workflows', async () => {
    const r = await api.get('/api/v1/workflows');
    assertStatus(r.status, 200);
    assert(Array.isArray(r.data.data), 'should have data array');
    assert(typeof r.data.total === 'number', 'should have total');
  });

  await test('Create workflow', async () => {
    const r = await api.post('/api/v1/workflows', {
      name: 'Test Workflow',
      description: 'Integration test workflow',
      triggerType: 'manual',
      definition: {
        nodes: [
          { id:'n1', type:'trigger', name:'Start', position:{ x:0, y:0 }, config:{ type:'manual', sampleData:{ value:42 } } },
          { id:'n2', type:'transform', name:'Double', position:{ x:280, y:0 }, config:{ expression:'{ "result": $.value * 2 }' } },
          { id:'n3', type:'condition', name:'Check', position:{ x:560, y:0 }, config:{ expression:'$input.result > 50' } },
          { id:'n4', type:'output', name:'High', position:{ x:840, y:-80 }, config:{ label:'High Result' } },
          { id:'n5', type:'output', name:'Low', position:{ x:840, y:80 }, config:{ label:'Low Result' } },
        ],
        edges: [
          { id:'e1', source:'n1', target:'n2' },
          { id:'e2', source:'n2', target:'n3' },
          { id:'e3', source:'n3', target:'n4', label:'true' },
          { id:'e4', source:'n3', target:'n5', label:'false' },
        ],
      },
    });
    assertStatus(r.status, 201);
    assert(typeof r.data.id === 'string', 'should return id');
    assert(r.data.name === 'Test Workflow', 'should return correct name');
    workflowId = r.data.id;
  });

  await test('Get workflow by ID', async () => {
    const r = await api.get(`/api/v1/workflows/${workflowId}`);
    assertStatus(r.status, 200);
    assert(r.data.id === workflowId, 'should return correct workflow');
    assert(r.data.definition.nodes.length === 5, 'should have 5 nodes');
  });

  await test('Update workflow name', async () => {
    const r = await api.put(`/api/v1/workflows/${workflowId}`, { name:'Test Workflow (Updated)' });
    assertStatus(r.status, 200);
    assert(r.data.name === 'Test Workflow (Updated)', 'name should be updated');
  });

  await test('Rejects invalid workflow (no definition)', async () => {
    const r = await api.post('/api/v1/workflows', { name:'Bad', triggerType:'manual' });
    assertStatus(r.status, 400);
  });

  await test('404 for unknown workflow', async () => {
    const r = await api.get('/api/v1/workflows/does-not-exist');
    assertStatus(r.status, 404);
  });

  // ── Executions ──────────────────────────────────────────────────────────────
  console.log('\nExecutions');
  await test('Run workflow (manual trigger)', async () => {
    const r = await api.post(`/api/v1/executions/workflows/${workflowId}/run`, {
      inputData: { value: 42 },
    });
    assertStatus(r.status, 202);
    assert(typeof r.data.executionId === 'string', 'should return executionId');
    assert(r.data.status === 'QUEUED', 'should start as QUEUED');
    executionId = r.data.executionId;
  });

  await test('List executions', async () => {
    const r = await api.get('/api/v1/executions');
    assertStatus(r.status, 200);
    assert(Array.isArray(r.data.data), 'should have data array');
  });

  await test('Get execution by ID', async () => {
    const r = await api.get(`/api/v1/executions/${executionId}`);
    assertStatus(r.status, 200);
    assert(r.data.id === executionId, 'should return correct execution');
  });

  await test('Execution completes (within 15s)', async () => {
    // Poll until done or timeout
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const r = await api.get(`/api/v1/executions/${executionId}`);
      if (['SUCCESS','FAILED','CANCELLED'].includes(r.data.status)) {
        assert(r.data.status === 'SUCCESS', `Execution should succeed, got: ${r.data.status}. Error: ${r.data.errorMsg}`);
        assert(Array.isArray(r.data.stepLogs), 'should have step logs');
        assert(r.data.stepLogs.length >= 2, 'should have at least 2 step logs');
        return;
      }
      await sleep(1000);
    }
    throw new Error('Execution did not complete within 15 seconds');
  });

  await test('Condition branch executed correctly', async () => {
    const r = await api.get(`/api/v1/executions/${executionId}`);
    // value=42, doubled=84 > 50, so "High" output branch should run
    const steps = r.data.stepLogs || [];
    const highStep = steps.find((s: any) => s.nodeName === 'High');
    const lowStep  = steps.find((s: any) => s.nodeName === 'Low');
    assert(highStep && highStep.status === 'SUCCESS', 'High branch should succeed (84 > 50)');
    assert(!lowStep || lowStep.status === 'SKIPPED', 'Low branch should not run');
  });

  await test('Filter executions by status', async () => {
    const r = await api.get('/api/v1/executions?status=SUCCESS');
    assertStatus(r.status, 200);
    r.data.data.forEach((e: any) => {
      assert(e.status === 'SUCCESS', `All should be SUCCESS, got ${e.status}`);
    });
  });

  await test('Cancel a queued execution', async () => {
    // Spin up another execution, cancel it immediately
    const run = await api.post(`/api/v1/executions/workflows/${workflowId}/run`, { inputData:{ value:1 } });
    const newExecId = run.data.executionId;
    const cancel = await api.post(`/api/v1/executions/${newExecId}/cancel`);
    assertStatus(cancel.status, 200);
    assert(cancel.data.success === true, 'should confirm cancellation');
  });

  // ── Credentials ─────────────────────────────────────────────────────────────
  console.log('\nCredentials');
  await test('Create credential', async () => {
    const r = await api.post('/api/v1/credentials', {
      name: 'Test Slack Cred',
      type: 'slack',
      data: { botToken: 'xoxb-test-token-123' },
      isShared: false,
    });
    assertStatus(r.status, 201);
    assert(typeof r.data.id === 'string', 'should return id');
    assert(!r.data.data, 'should not return encrypted data');
    credentialId = r.data.id;
  });

  await test('List credentials (no sensitive data)', async () => {
    const r = await api.get('/api/v1/credentials');
    assertStatus(r.status, 200);
    r.data.forEach((c: any) => {
      assert(!c.data, 'should never return raw credential data');
    });
  });

  await test('Test credential decryption', async () => {
    const r = await api.post(`/api/v1/credentials/${credentialId}/test`);
    assertStatus(r.status, 200);
    assert(r.data.valid === true, 'should successfully decrypt');
    assert(Array.isArray(r.data.fields), 'should return field names');
    assert(r.data.fields.includes('botToken'), 'should have botToken field');
  });

  await test('Update credential', async () => {
    const r = await api.put(`/api/v1/credentials/${credentialId}`, { name:'Renamed Slack Cred' });
    assertStatus(r.status, 200);
    assert(r.data.name === 'Renamed Slack Cred', 'name should be updated');
  });

  // ── Workspaces ──────────────────────────────────────────────────────────────
  console.log('\nWorkspaces');
  await test('Create workspace', async () => {
    const r = await api.post('/api/v1/workspaces', {
      name: 'Test Workspace',
      description: 'For integration tests',
      color: '#3d8bff',
      icon: '🧪',
    });
    assertStatus(r.status, 201);
    assert(typeof r.data.id === 'string', 'should return id');
    workspaceId = r.data.id;
  });

  await test('List workspaces', async () => {
    const r = await api.get('/api/v1/workspaces');
    assertStatus(r.status, 200);
    assert(Array.isArray(r.data), 'should return array');
  });

  await test('Add workflow to workspace', async () => {
    const r = await api.post(`/api/v1/workspaces/${workspaceId}/workflows/${workflowId}`);
    assertStatus(r.status, 201);
  });

  await test('Get workflows in workspace', async () => {
    const r = await api.get(`/api/v1/workspaces/${workspaceId}/workflows`);
    assertStatus(r.status, 200);
    assert(Array.isArray(r.data), 'should return array');
    assert(r.data.some((w: any) => w.id === workflowId), 'workflow should be in workspace');
  });

  await test('Remove workflow from workspace', async () => {
    const r = await api.delete(`/api/v1/workspaces/${workspaceId}/workflows/${workflowId}`);
    assertStatus(r.status, 204);
  });

  // ── Variables ───────────────────────────────────────────────────────────────
  console.log('\nVariables');
  await test('Create variable', async () => {
    const r = await api.post('/api/v1/variables', {
      key: 'TEST_VAR',
      value: 'hello-world',
      isSecret: false,
      scope: 'tenant',
    });
    assertStatus(r.status, 201);
    assert(r.data.key === 'TEST_VAR', 'key should match');
    variableId = r.data.id;
  });

  await test('Create secret variable (masked in response)', async () => {
    const r = await api.post('/api/v1/variables', {
      key: 'SECRET_TOKEN',
      value: 'super-secret-value',
      isSecret: true,
      scope: 'tenant',
    });
    assertStatus(r.status, 201);
    assert(r.data.value === '••••••••', 'secret value should be masked');
  });

  await test('List variables', async () => {
    const r = await api.get('/api/v1/variables');
    assertStatus(r.status, 200);
    assert(Array.isArray(r.data), 'should return array');
  });

  await test('Update variable', async () => {
    const r = await api.put(`/api/v1/variables/${variableId}`, { value:'updated-value' });
    assertStatus(r.status, 200);
    assert(r.data.value === 'updated-value', 'value should be updated');
  });

  // ── Workflow Versions ───────────────────────────────────────────────────────
  console.log('\nVersioning');
  await test('Save workflow version', async () => {
    const r = await api.post(`/api/v1/workflows/${workflowId}/versions`, { notes:'Integration test snapshot' });
    assertStatus(r.status, 201);
    assert(typeof r.data.version === 'number', 'should return version number');
  });

  await test('List workflow versions', async () => {
    const r = await api.get(`/api/v1/workflows/${workflowId}/versions`);
    assertStatus(r.status, 200);
    assert(Array.isArray(r.data), 'should return array');
    assert(r.data.length >= 1, 'should have at least 1 version');
  });

  // ── Webhooks ────────────────────────────────────────────────────────────────
  console.log('\nWebhooks');
  await test('Create webhook-triggered workflow', async () => {
    const r = await api.post('/api/v1/workflows', {
      name: 'Webhook Test',
      triggerType: 'webhook',
      definition: {
        nodes: [
          { id:'wh1', type:'trigger', name:'Webhook', position:{ x:0, y:0 }, config:{ type:'webhook' } },
          { id:'wh2', type:'output', name:'Out', position:{ x:280, y:0 }, config:{ label:'webhook out' } },
        ],
        edges: [{ id:'we1', source:'wh1', target:'wh2' }],
      },
    });
    assertStatus(r.status, 201);
    assert(typeof r.data.webhookPath === 'string', 'should generate webhook path');

    // Trigger via webhook endpoint
    const webhookR = await axios.post(`${BASE}/webhook/${r.data.webhookPath}`, { event:'test', data:{ hello:'world' } }, { validateStatus:() => true });
    assertStatus(webhookR.status, 202);
    assert(typeof webhookR.data.executionId === 'string', 'webhook should trigger execution');

    // Cleanup
    await api.delete(`/api/v1/workflows/${r.data.id}`);
  });

  // ── Queue stats ─────────────────────────────────────────────────────────────
  console.log('\nQueue');
  await test('Get queue stats', async () => {
    const r = await api.get('/api/v1/executions/queue/stats');
    assertStatus(r.status, 200);
    assert(typeof r.data.waiting === 'number', 'should have waiting count');
    assert(typeof r.data.active === 'number', 'should have active count');
    assert(typeof r.data.backpressurePct === 'number', 'should have backpressure %');
  });

  // ── Cleanup ─────────────────────────────────────────────────────────────────
  console.log('\nCleanup');
  await test('Delete credential', async () => {
    const r = await api.delete(`/api/v1/credentials/${credentialId}`);
    assertStatus(r.status, 204);
  });
  await test('Delete workspace', async () => {
    const r = await api.delete(`/api/v1/workspaces/${workspaceId}`);
    assertStatus(r.status, 204);
  });
  await test('Delete variable', async () => {
    const r = await api.delete(`/api/v1/variables/${variableId}`);
    assertStatus(r.status, 204);
  });
  await test('Delete test workflow', async () => {
    const r = await api.delete(`/api/v1/workflows/${workflowId}`);
    assertStatus(r.status, 204);
  });

  // ── Summary ─────────────────────────────────────────────────────────────────
  const total = passed + failed;
  console.log(`\n${'─'.repeat(50)}`);
  console.log(`Results: ${passed}/${total} passed`);
  if (failed > 0) {
    console.log(`\nFailed tests:`);
    results.filter(r => !r.ok).forEach(r => console.log(`  ✗ ${r.name}: ${r.msg}`));
  }
  console.log(`\n${failed === 0 ? '✅ All tests passed!' : '❌ Some tests failed.'}`);
  process.exit(failed > 0 ? 1 : 0);
}

runAll().catch(err => {
  console.error('Fatal test error:', err.message);
  process.exit(1);
});
