import github from '@/data/github.json';

// /openapi.json: the machine-readable surfaces of this site as an OpenAPI
// 3.1 document, the same list /machines shows. One GET per surface, no
// authentication anywhere, schemas only where the shape is known. The
// three GitHub-hosted surfaces name their own server on the operation.
export const dynamic = 'force-static';

const SITE = 'https://sagarbudhathoki.com';
const RAW = 'https://raw.githubusercontent.com/sbmagar13/sbmagar13.github.io';
const API = 'https://api.github.com/repos/sbmagar13/sbmagar13.github.io';
const RESUME_SCHEMA = 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json';

const RAW_SERVER = [{ url: RAW, description: 'Raw files from branches of the site repository' }];
const API_SERVER = [{ url: API, description: "GitHub's REST API for the site repository, sixty unauthenticated requests an hour per address" }];

function ok(description: string, mediaType: string, schema?: unknown) {
  return {
    '200': {
      description,
      content: { [mediaType]: schema ? { schema } : {} },
    },
  };
}

export async function GET() {
  const sha = (github as { build?: { sha?: string } }).build?.sha?.slice(0, 7) ?? 'dev';

  const doc = {
    openapi: '3.1.0',
    info: {
      title: 'sagarbudhathoki.com, for machines',
      version: sha,
      summary: 'Every surface of the site that a program is meant to read.',
      description:
        'The machine-readable surfaces of a static personal site: the search index, the resume as JSON and plain text, the build version, the sitemap, the feed, the service worker, the Kubernetes manifest, and the probe and deploy logs it keeps on GitHub. No keys, no login.',
      contact: { name: 'Sagar Budhathoki', email: 'sagar@sagarbudhathoki.com', url: `${SITE}/machines/` },
    },
    servers: [{ url: SITE, description: 'The site, on GitHub Pages behind Fastly' }],
    paths: {
      '/search.json': {
        get: {
          operationId: 'getSearchIndex',
          summary: 'The search index behind the Cmd K palette',
          description:
            'One row for every page, game, tool, glossary term, port, status code, exit code, fact and post. Built at export time.',
          responses: ok('The index', 'application/json', { $ref: '#/components/schemas/SearchIndex' }),
        },
      },
      '/resume.json': {
        get: {
          operationId: 'getResumeJson',
          summary: 'The resume in the JSON Resume schema',
          description: 'Built at export time from the same career data the printed resume uses.',
          externalDocs: { url: 'https://jsonresume.org/schema/', description: 'The JSON Resume schema' },
          responses: ok('The resume', 'application/json', { $ref: RESUME_SCHEMA }),
        },
      },
      '/resume.txt': {
        get: {
          operationId: 'getResumeText',
          summary: 'The resume as plain text',
          description: '78 columns at most, printable ASCII only, for curl.',
          responses: ok('The resume', 'text/plain', { type: 'string' }),
        },
      },
      '/version.json': {
        get: {
          operationId: 'getVersion',
          summary: 'Which commit this export is',
          description: 'The sha the deploy workflow built, which is also the tag of the container image built with it, and when.',
          responses: ok('The version', 'application/json', { $ref: '#/components/schemas/Version' }),
        },
      },
      '/integrity.json': {
        get: {
          operationId: 'getIntegrity',
          summary: 'The integrity manifest',
          description:
            'A SHA-256 and a size for every file the export serves, written right before the deploy and attested by the deploy workflow; /verify compares what a browser received against it.',
          responses: ok('The manifest', 'application/json', {
            type: 'object',
            properties: {
              v: { type: 'integer' },
              sha: { type: ['string', 'null'], description: 'The commit the export is of' },
              ref: { type: ['string', 'null'] },
              builtAt: { type: 'string', format: 'date-time' },
              count: { type: 'integer' },
              bytes: { type: 'integer' },
              files: {
                type: 'object',
                description: 'Path to [sha256 hex, bytes]',
                additionalProperties: { type: 'array', prefixItems: [{ type: 'string' }, { type: 'integer' }], minItems: 2, maxItems: 2 },
              },
            },
          }),
        },
      },
      '/integrity.sigstore.json': {
        get: {
          operationId: 'getIntegrityBundle',
          summary: 'The attestation of the manifest',
          description:
            'The Sigstore bundle actions/attest-build-provenance produced for integrity.json: a DSSE envelope with an in-toto SLSA provenance statement, the signing certificate and the Rekor transparency log entry. Verify with gh attestation verify.',
          responses: ok('The bundle', 'application/json', { type: 'object' }),
        },
      },
      '/openapi.json': {
        get: {
          operationId: 'getOpenApi',
          summary: 'This document',
          description: 'The machine-readable surfaces of the site as OpenAPI 3.1.',
          responses: ok('This document', 'application/json', { type: 'object' }),
        },
      },
      '/sitemap.xml': {
        get: {
          operationId: 'getSitemap',
          summary: 'Every page',
          description: 'A sitemap in the sitemaps.org protocol.',
          responses: ok('The sitemap', 'application/xml'),
        },
      },
      '/feed.xml': {
        get: {
          operationId: 'getFeed',
          summary: 'The blog as RSS',
          description: 'An RSS 2.0 feed of the posts.',
          responses: ok('The feed', 'application/xml'),
        },
      },
      '/llms.txt': {
        get: {
          operationId: 'getLlmsText',
          summary: 'A plain-text guide to the site for assistants and crawlers',
          description: 'What the site is, where the career data lives, and which surfaces are the best sources.',
          responses: ok('The guide', 'text/plain', { type: 'string' }),
        },
      },
      '/k8s.yaml': {
        get: {
          operationId: 'getKubernetesManifest',
          summary: 'A Deployment and a Service that run this site from its image',
          description: 'kubectl apply -f https://sagarbudhathoki.com/k8s.yaml is the install.',
          responses: ok('The manifest', 'text/yaml'),
        },
      },
      '/manifest.webmanifest': {
        get: {
          operationId: 'getWebManifest',
          summary: 'The web app manifest',
          responses: ok('The manifest', 'application/manifest+json', { type: 'object' }),
        },
      },
      '/sw.js': {
        get: {
          operationId: 'getServiceWorker',
          summary: 'The service worker',
          description: 'Regenerated on every deploy, so each deploy is a byte-different worker.',
          responses: ok('The script', 'text/javascript', { type: 'string' }),
        },
      },
      '/status/probes.json': {
        get: {
          operationId: 'getProbeLog',
          summary: 'The probe log behind /status',
          description:
            'One row per fifteen minutes as [epochSeconds, worstHttpStatus, firstByteMs, fullPageMs], plus the failures. Rewritten by a GitHub Actions workflow on the status branch.',
          servers: RAW_SERVER,
          responses: ok('The log', 'application/json', { $ref: '#/components/schemas/ProbeLog' }),
        },
      },
      '/status/badge.svg': {
        get: {
          operationId: 'getStatusBadge',
          summary: 'An SVG badge of the current state',
          description: 'Written next to the probe log. New: it may answer 404 until the next probe runs.',
          servers: RAW_SERVER,
          responses: {
            ...ok('The badge', 'image/svg+xml', { type: 'string' }),
            '404': { description: 'Not written yet' },
          },
        },
      },
      '/quality/quality.json': {
        get: {
          operationId: 'getQuality',
          summary: 'Lighthouse and axe results against the live site',
          description: 'Measured after every deploy, on the quality branch. New: it may answer 404 until the first run.',
          servers: RAW_SERVER,
          responses: {
            ...ok('The results', 'application/json', { type: 'object' }),
            '404': { description: 'Not written yet' },
          },
        },
      },
      '/actions/workflows/deploy.yml/runs': {
        get: {
          operationId: 'listDeployRuns',
          summary: 'The deploy log',
          description: "Runs of the deploy workflow, from GitHub's API. Sixty unauthenticated requests an hour per address.",
          servers: API_SERVER,
          externalDocs: { url: 'https://docs.github.com/en/rest/actions/workflow-runs', description: 'GitHub: workflow runs' },
          parameters: [
            {
              name: 'per_page',
              in: 'query',
              required: false,
              schema: { type: 'integer', minimum: 1, maximum: 100 },
              example: 5,
            },
          ],
          responses: {
            ...ok('The runs', 'application/json', {
              type: 'object',
              properties: {
                total_count: { type: 'integer' },
                workflow_runs: { type: 'array', items: { type: 'object' } },
              },
            }),
            '403': { description: 'The rate limit for this address is spent' },
          },
        },
      },
      '/issues': {
        get: {
          operationId: 'listIncidents',
          summary: 'Incidents, opened and closed by the probe',
          description: 'Issues labelled incident. The same rate limit applies.',
          servers: API_SERVER,
          externalDocs: { url: 'https://docs.github.com/en/rest/issues/issues', description: 'GitHub: issues' },
          parameters: [
            { name: 'labels', in: 'query', required: false, schema: { type: 'string' }, example: 'incident' },
            {
              name: 'state',
              in: 'query',
              required: false,
              schema: { type: 'string', enum: ['open', 'closed', 'all'] },
              example: 'all',
            },
          ],
          responses: {
            ...ok('The issues', 'application/json', { type: 'array', items: { type: 'object' } }),
            '403': { description: 'The rate limit for this address is spent' },
          },
        },
      },
    },
    components: {
      schemas: {
        SearchItem: {
          type: 'object',
          required: ['id', 'title', 'hint', 'group', 'href'],
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            hint: { type: 'string', description: 'One quiet line under the title.' },
            group: {
              type: 'string',
              enum: ['page', 'play', 'tool', 'learn', 'term', 'fact', 'post', 'port', 'code', 'exit'],
            },
            href: { type: 'string' },
            keys: { type: 'string', description: 'Extra words to match on, space separated.' },
          },
        },
        SearchIndex: {
          type: 'object',
          required: ['items'],
          properties: {
            built: { type: 'string', format: 'date', description: 'The day the index was built.' },
            items: { type: 'array', items: { $ref: '#/components/schemas/SearchItem' } },
          },
        },
        Version: {
          type: 'object',
          required: ['sha', 'builtAt', 'snapshotAt'],
          properties: {
            sha: { type: ['string', 'null'], description: 'The full commit sha the deploy built, or null when built by hand.' },
            builtAt: { type: ['string', 'null'], format: 'date-time' },
            snapshotAt: { type: 'string', format: 'date-time', description: 'When the build snapshot of the GitHub data was taken.' },
          },
        },
        ProbePoint: {
          type: 'array',
          description: '[epochSeconds, worstHttpStatus (0 for no answer), firstByteMs of the home page, fullPageMs of the home page]',
          prefixItems: [{ type: 'integer' }, { type: 'integer' }, { type: 'integer' }, { type: 'integer' }],
          minItems: 4,
          maxItems: 4,
        },
        ProbeLog: {
          type: 'object',
          required: ['interval', 'points'],
          properties: {
            v: { type: 'integer' },
            interval: { type: 'integer', description: 'Seconds between probes.' },
            from: { type: 'string', description: 'Where the probe runs.' },
            paths: { type: 'array', items: { type: 'string' }, description: 'The paths each probe requests.' },
            points: { type: 'array', items: { $ref: '#/components/schemas/ProbePoint' } },
            fails: {
              type: 'array',
              description: '[epochSeconds, path, status] for every path that did not answer 200.',
              items: {
                type: 'array',
                prefixItems: [{ type: 'integer' }, { type: 'string' }, { type: 'integer' }],
                minItems: 3,
                maxItems: 3,
              },
            },
          },
        },
      },
    },
  };

  return Response.json(doc, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
