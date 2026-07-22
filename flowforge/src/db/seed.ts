// src/db/seed.ts
import 'dotenv/config';
import { db } from '../lib/db';

async function seed() {
  console.log('[Seed] Seeding database...');

  // Create demo tenants
  const tenant1 = await db.tenant.upsert({
    where: { slug: 'acme-corp' },
    update: {},
    create: {
      name: 'Acme Corporation',
      slug: 'acme-corp',
      apiKey: 'ff_demo_acme_key_1234',
      maxConcurrentExecutions: 20,
      maxWorkflows: 100,
      rateLimitPerMinute: 200,
    },
  });

  const tenant2 = await db.tenant.upsert({
    where: { slug: 'startup-xyz' },
    update: {},
    create: {
      name: 'Startup XYZ',
      slug: 'startup-xyz',
      apiKey: 'ff_demo_startup_key_5678',
      maxConcurrentExecutions: 5,
      maxWorkflows: 20,
      rateLimitPerMinute: 60,
    },
  });

  console.log('[Seed] Tenants created:', tenant1.slug, tenant2.slug);

  // Demo workflow: HTTP fetch → transform → output
  await db.workflow.upsert({
    where: { id: 'demo-workflow-001' },
    update: {},
    create: {
      id: 'demo-workflow-001',
      tenantId: tenant1.id,
      name: 'Fetch GitHub Stars',
      description: 'Fetches repo info and extracts star count',
      triggerType: 'manual',
      isActive: true,
      definition: {
        nodes: [
          {
            id: 'node-1',
            type: 'trigger',
            name: 'Start',
            position: { x: 100, y: 200 },
            config: { type: 'manual', sampleData: { repo: 'microsoft/vscode' } },
          },
          {
            id: 'node-2',
            type: 'http_request',
            name: 'Fetch Repo',
            position: { x: 380, y: 200 },
            config: {
              url: 'https://api.github.com/repos/{{ $input.repo }}',
              method: 'GET',
              headers: { 'User-Agent': 'FlowForge/1.0' },
            },
          },
          {
            id: 'node-3',
            type: 'transform',
            name: 'Extract Stars',
            position: { x: 660, y: 200 },
            config: {
              expression: '{ "repo": data.full_name, "stars": data.stargazers_count, "language": data.language }',
            },
          },
          {
            id: 'node-4',
            type: 'output',
            name: 'Result',
            position: { x: 940, y: 200 },
            config: { label: 'Final Output' },
          },
        ],
        edges: [
          { id: 'e1', source: 'node-1', target: 'node-2' },
          { id: 'e2', source: 'node-2', target: 'node-3' },
          { id: 'e3', source: 'node-3', target: 'node-4' },
        ],
      },
    },
  });

  // Demo workflow: condition branching
  await db.workflow.upsert({
    where: { id: 'demo-workflow-002' },
    update: {},
    create: {
      id: 'demo-workflow-002',
      tenantId: tenant1.id,
      name: 'Score Classifier',
      description: 'Routes based on score value',
      triggerType: 'manual',
      isActive: true,
      definition: {
        nodes: [
          {
            id: 'n1', type: 'trigger', name: 'Input',
            position: { x: 80, y: 200 },
            config: { type: 'manual', sampleData: { score: 85 } },
          },
          {
            id: 'n2', type: 'condition', name: 'Score > 70?',
            position: { x: 350, y: 200 },
            config: { expression: '$input.score > 70' },
          },
          {
            id: 'n3', type: 'output', name: 'High Score',
            position: { x: 620, y: 100 },
            config: { label: 'PASS' },
          },
          {
            id: 'n4', type: 'output', name: 'Low Score',
            position: { x: 620, y: 320 },
            config: { label: 'FAIL' },
          },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2' },
          { id: 'e2', source: 'n2', target: 'n3', label: 'true' },
          { id: 'e3', source: 'n2', target: 'n4', label: 'false' },
        ],
      },
    },
  });

  console.log('[Seed] Demo workflows created');
  console.log('[Seed] Done!');
  console.log('');
  console.log('API Keys:');
  console.log(`  Acme Corp:   ff_demo_acme_key_1234`);
  console.log(`  Startup XYZ: ff_demo_startup_key_5678`);
}

seed()
  .catch(console.error)
  .finally(() => db.$disconnect());
