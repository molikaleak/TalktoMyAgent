import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const RAILWAY_GQL = 'https://backboard.railway.com/graphql/v2';
const TOKEN = (process.env.RAILWAY_API_TOKEN || process.env.RAILWAY_TOKEN || '').trim();
const PROJECT_ID = process.env.RAILWAY_PROJECT_ID || '56207ab9-d3d8-4eaa-a8fc-db438f5e894b';
const ENVIRONMENT_ID = process.env.RAILWAY_ENVIRONMENT_ID || 'b4a479d6-5a5c-4517-9aeb-2cda37ca8d65';
const WEB_SERVICE_ID = process.env.RAILWAY_WEB_SERVICE_ID || '50621e75-56e7-4da9-8041-9c8d3f925021';

if (!TOKEN) {
  console.error('Missing RAILWAY_API_TOKEN (or RAILWAY_TOKEN) environment variable.');
  console.error('Create a Railway Account or Project Token at https://railway.com/account/tokens and run:');
  console.error('  RAILWAY_API_TOKEN=<token> npm run railway:provision');
  process.exit(1);
}

async function gql(query, variables = {}) {
  const res = await fetch(RAILWAY_GQL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.errors?.length) {
    const msg = json.errors?.map((e) => e.message).join('; ') || `HTTP ${res.status}`;
    throw new Error(`Railway GraphQL error: ${msg}`);
  }
  return json.data;
}

async function main() {
  console.log(`Inspecting Railway project ${PROJECT_ID}...`);
  const projectData = await gql(
    `query($projectId: String!) {
      project(id: $projectId) {
        id
        name
        services {
          edges {
            node { id name }
          }
        }
      }
    }`,
    { projectId: PROJECT_ID }
  );

  const services = projectData.project?.services?.edges?.map((e) => e.node) || [];
  console.log('Existing services:', services.map((s) => `${s.name} (${s.id})`).join(', ') || 'none');

  const webVarsData = await gql(
    `query($projectId: String!, $environmentId: String!, $serviceId: String!) {
      variables(projectId: $projectId, environmentId: $environmentId, serviceId: $serviceId)
    }`,
    { projectId: PROJECT_ID, environmentId: ENVIRONMENT_ID, serviceId: WEB_SERVICE_ID }
  );
  const webVars = webVarsData.variables || {};

  // 1. Idempotently provision PostgreSQL (talktomyagent-postgres)
  let pgService = services.find((s) => /postgres/i.test(s.name));
  if (!pgService) {
    console.log('Creating PostgreSQL database service (talktomyagent-postgres)...');
    const createdPg = await gql(
      `mutation($input: ServiceCreateInput!) {
        serviceCreate(input: $input) { id name }
      }`,
      {
        input: {
          projectId: PROJECT_ID,
          environmentId: ENVIRONMENT_ID,
          name: 'talktomyagent-postgres',
          source: { image: 'postgres:16-alpine' },
        },
      }
    );
    pgService = createdPg.serviceCreate;

    await gql(
      `mutation($input: VolumeCreateInput!) {
        volumeCreate(input: $input) { id }
      }`,
      {
        input: {
          projectId: PROJECT_ID,
          environmentId: ENVIRONMENT_ID,
          serviceId: pgService.id,
          mountPath: '/var/lib/postgresql/data',
        },
      }
    );

    const pgPassword = crypto.randomBytes(20).toString('hex');
    await gql(
      `mutation($input: VariableCollectionUpsertInput!) {
        variableCollectionUpsert(input: $input)
      }`,
      {
        input: {
          projectId: PROJECT_ID,
          environmentId: ENVIRONMENT_ID,
          serviceId: pgService.id,
          variables: {
            POSTGRES_USER: 'postgres',
            POSTGRES_PASSWORD: pgPassword,
            POSTGRES_DB: 'railway',
            PGDATA: '/var/lib/postgresql/data/pgdata',
            DATABASE_URL: `postgresql://postgres:${pgPassword}@\${{${pgService.name}.RAILWAY_PRIVATE_DOMAIN}}:5432/railway`,
          },
        },
      }
    );

    await gql(
      `mutation($environmentId: String!, $serviceId: String!) {
        serviceInstanceDeploy(environmentId: $environmentId, serviceId: $serviceId)
      }`,
      { environmentId: ENVIRONMENT_ID, serviceId: pgService.id }
    );
    console.log(`PostgreSQL provisioned: ${pgService.name} (${pgService.id})`);
  } else {
    console.log(`PostgreSQL already exists: ${pgService.name} (${pgService.id})`);
  }

  const dbRef = `\${{${pgService.name}.DATABASE_URL}}`;

  // 2. Idempotently provision Dedicated MCP Backend Service (talktomyagent-mcp-api)
  let mcpService = services.find((s) => /mcp/i.test(s.name));
  if (!mcpService) {
    console.log('Creating Dedicated MCP Backend Service (talktomyagent-mcp-api)...');
    const createdMcp = await gql(
      `mutation($input: ServiceCreateInput!) {
        serviceCreate(input: $input) { id name }
      }`,
      {
        input: {
          projectId: PROJECT_ID,
          environmentId: ENVIRONMENT_ID,
          name: 'talktomyagent-mcp-api',
          source: { repo: 'molikaleak/TalktoMyAgent' },
        },
      }
    );
    mcpService = createdMcp.serviceCreate;
    console.log(`Dedicated MCP Service created: ${mcpService.name} (${mcpService.id})`);
  } else {
    console.log(`Dedicated MCP Service already exists: ${mcpService.name} (${mcpService.id})`);
  }

  const sharedKeys = [
    'TELEGRAM_888UP_BOT_TOKEN',
    'TELEGRAM_888UP_CHAT_ID',
    'TELEGRAM_RECIPIENT_NAME',
    'SUPERADMIN_EMAIL',
    'SUPERADMIN_PASSWORD',
  ];
  const mcpVariables = {
    SERVICE_ROLE: 'mcp',
    DATABASE_URL: dbRef,
    PUBLIC_BASE_URL: 'https://khmer24agent.site',
  };
  for (const key of sharedKeys) {
    if (webVars[key]) mcpVariables[key] = webVars[key];
  }

  await gql(
    `mutation($input: VariableCollectionUpsertInput!) {
      variableCollectionUpsert(input: $input)
    }`,
    {
      input: {
        projectId: PROJECT_ID,
        environmentId: ENVIRONMENT_ID,
        serviceId: mcpService.id,
        variables: mcpVariables,
      },
    }
  );

  let mcpDomain = '';
  try {
    const dom = await gql(
      `mutation($input: ServiceDomainCreateInput!) {
        serviceDomainCreate(input: $input) { domain }
      }`,
      {
        input: {
          environmentId: ENVIRONMENT_ID,
          serviceId: mcpService.id,
        },
      }
    );
    mcpDomain = dom.serviceDomainCreate?.domain || '';
  } catch (err) {
    console.log('Note checking MCP public domain:', err.message);
  }

  await gql(
    `mutation($environmentId: String!, $serviceId: String!) {
      serviceInstanceDeploy(environmentId: $environmentId, serviceId: $serviceId)
    }`,
    { environmentId: ENVIRONMENT_ID, serviceId: mcpService.id }
  );

  // 3. Wire DATABASE_URL & PUBLIC_BASE_URL into Web Service and redeploy
  await gql(
    `mutation($input: VariableCollectionUpsertInput!) {
      variableCollectionUpsert(input: $input)
    }`,
    {
      input: {
        projectId: PROJECT_ID,
        environmentId: ENVIRONMENT_ID,
        serviceId: WEB_SERVICE_ID,
        variables: {
          DATABASE_URL: dbRef,
          PUBLIC_BASE_URL: 'https://khmer24agent.site',
        },
      },
    }
  );

  await gql(
    `mutation($environmentId: String!, $serviceId: String!) {
      serviceInstanceDeploy(environmentId: $environmentId, serviceId: $serviceId)
    }`,
    { environmentId: ENVIRONMENT_ID, serviceId: WEB_SERVICE_ID }
  );

  console.log('\nRailway Provisioning Complete:');
  console.log(`  PostgreSQL Service : ${pgService.name} (${pgService.id})`);
  console.log(`  MCP Backend Service: ${mcpService.name} (${mcpService.id})${mcpDomain ? ` -> https://${mcpDomain}` : ''}`);
  console.log(`  Web Portal Service : ${WEB_SERVICE_ID} wired with DATABASE_URL & PUBLIC_BASE_URL=https://khmer24agent.site`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
