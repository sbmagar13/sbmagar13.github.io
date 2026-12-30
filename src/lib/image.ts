// sagar:latest, the image. Me as a container image: twelve layers, each one
// a true thing from src/data/career.ts, each one pulled from a different
// room on this site. The portrait at /me is drawn as a halftone and fills
// in one layer at a time. Everything here is pure TS, SSR-safe, and the
// pulled list lives in localStorage under a `site:` key so the map's forget
// button clears it with everything else.

export interface Layer {
  id: string;
  // The Dockerfile line, as the pull log prints it.
  instruction: string;
  // The true thing, one short paragraph.
  fact: string;
  // Where it is pulled from, for the rows that are still waiting.
  where: string;
  // The room, as a phrase ("the resume") and as a chip label ("Resume").
  room: string;
  chip: string;
  // The call to action on a waiting row ("Open the resume").
  go: string;
  // The room that holds it, or null for the base layer, which comes free.
  href: string | null;
}

export const IMAGE_NAME = 'sagar:latest';
export const IMAGE_REPO = 'sagar/budhathoki';

export const LAYERS: Layer[] = [
  {
    id: 'base',
    instruction: 'FROM nepal/kathmandu:utc+05.45',
    fact:
      'Sagar lives and works in Kathmandu, Nepal, at UTC+5:45, and runs a European production platform from there. Open to remote senior roles, in any time zone that will have the offset.',
    where: 'Comes with the first page. You already have it.',
    room: 'the first page',
    chip: 'Here',
    go: 'Already yours',
    href: null,
  },
  {
    id: 'degree',
    instruction: 'LABEL degree="Computer Engineering" campus="IOE Pokhara" years="2016-2020"',
    fact:
      'Bachelor in Computer Engineering from Tribhuvan University, Western Regional Campus (IOE) in Pokhara, 2016 to 2020.',
    where: 'In the resume.',
    room: 'the resume',
    chip: 'Resume',
    go: 'Open the resume',
    href: '/resume',
  },
  {
    id: 'ai-ml',
    instruction: 'RUN pip install rasa django flask celery && apt-get install ffmpeg',
    fact:
      'The first two working years, 2020 and 2021, were AI and ML: chatbots with RASA, APIs in Django and Flask, RTSP and FFmpeg pipelines for CCTV image processing, async work on Celery and RabbitMQ, an AWS AI/ML internship at Genese Cloud Academy, and a VQGAN+CLIP text-to-image project that still sits in a rack on the 3D site.',
    where: 'In the data center, the old 3D front door.',
    room: 'the 3D data center',
    chip: '3D',
    go: 'Walk into the data center',
    href: '/3d',
  },
  {
    id: 'cloudyfox',
    instruction: 'COPY --from=cloudyfox terraform terragrunt kubectl /usr/local/bin/',
    fact:
      'September 2021: first DevOps role, at Cloudyfox Technology. Terraform and Terragrunt at scale across AWS, then Kubernetes for containerised workloads, GitLab CI and Jenkins pipelines for app and infra, Linux administration, OpenVPN and centralised logging.',
    where: 'On the work page.',
    room: 'the work page',
    chip: 'Work',
    go: 'Open the work page',
    href: '/work',
  },
  {
    id: 'eventlogic',
    instruction: 'WORKDIR /eventlogic\nENV AWS_REGION=eu-north-1 TENANCY=schema-per-tenant',
    fact:
      'Since 2023, the only platform engineer on EventLogic, a Swedish multi-tenant event-management SaaS, at Threadcode Technologies: ECS Fargate behind an ALB, Aurora PostgreSQL with a schema per tenant, ElastiCache Redis and Amazon MQ, all in eu-north-1, with customers across Europe.',
    where: 'In the writing.',
    room: 'the writing',
    chip: 'Writing',
    go: 'Open the writing',
    href: '/blog',
  },
  {
    id: 'incident',
    instruction: 'ENV OUTAGE_MINUTES=19 ROOT_CAUSE="redis KEYS" FOLLOW_UP="68 tasks"',
    fact:
      'In 2024 he diagnosed and fixed a 19-minute full-platform outage: blocking Redis KEYS calls had exhausted the Tomcat/JDBC thread pool. Connection-pool checkout timeouts and RDS tuning first, then a 68-task reliability program across 11 epics and 7 sprints so it could not happen again.',
    where: 'Read the postmortem, or take the home page down.',
    room: 'the postmortem',
    chip: 'Postmortem',
    go: 'Read the postmortem',
    href: '/writing/redis-keys-outage',
  },
  {
    id: 'dr',
    instruction: 'COPY --from=eu-north-1 /aurora /efs /ecr eu-west-1/',
    fact:
      'Built cross-region disaster recovery where none existed: Aurora Global Database from eu-north-1 to eu-west-1, EFS and ECR replication, shared KMS keys, and a written runbook for promotion.',
    where: 'In the field guide, the page on nines.',
    room: 'the nines, in the field guide',
    chip: 'Nines',
    go: 'Open the nines',
    href: '/learn/nines',
  },
  {
    id: 'watch',
    instruction: 'EXPOSE 4317\nHEALTHCHECK --region=eu-central-1 CMD oneuptime status',
    fact:
      'Monitoring lives in eu-central-1 on purpose: self-hosted OneUptime on K3s for status pages, uptime checks, on-call and incidents, fed by an OpenTelemetry collector that dual-exports to OneUptime and Loki, with Grafana on top. If the primary region dies, the pager still goes off.',
    where: 'In the field guide, the page that times itself.',
    room: 'the timed page, in the field guide',
    chip: 'Timed',
    go: 'Open the timed page',
    href: '/learn/request',
  },
  {
    id: 'python',
    instruction: 'RUN python -m tenant provision --all-six-steps',
    fact:
      'Python is the main language. One call to his tenant orchestrator sets up a schema on Aurora, wires SQS and EventBridge, adds ALB listener rules, provisions CloudFront and S3, writes Route 53 records and registers the tenant in DynamoDB. In 2023 he was technical reviewer for Python for DevOps at Packt.',
    where: 'In the tools.',
    room: 'the tools',
    chip: 'Tools',
    go: 'Open the tools',
    href: '/tools',
  },
  {
    id: 'pipelines',
    instruction: 'RUN jenkins && gitlab-ci && codepipeline --targets ecs,lambda,cloudfront,ec2',
    fact:
      'CI/CD across three platforms, Jenkins, GitLab CI and AWS CodePipeline, deploying to ECS, Lambda, CloudFront and EC2. A three-node Elasticsearch cluster under Terraform and Ansible with split-restart playbooks so one change cannot cascade. And an AWS bill cut by removing orphaned NAT gateways, adding gateway endpoints, setting log retention and right-sizing EBS.',
    where: 'Win any game in the arcade.',
    room: 'the arcade, by winning any game',
    chip: 'Arcade',
    go: 'Win a game',
    href: '/play',
  },
  {
    id: 'agents',
    instruction: 'RUN pip install mcp langgraph && ollama pull',
    fact:
      'Since 2025 the side work is AI agents for operations: MCP-based agents that wrap real DevOps tasks (log triage, runbook prompts, infra analysis), LangGraph, local LLM inference. He shipped an open-source Hashnode MCP server that wires assistants like Claude into the Hashnode API.',
    where: 'In the terminal: docker pull sagar:latest.',
    room: 'the terminal, with docker pull sagar:latest',
    chip: 'Terminal',
    go: 'Open the terminal',
    href: '/terminal',
  },
  {
    id: 'cmd',
    instruction: 'ENTRYPOINT ["on-call"]\nCMD ["--remote", "--senior"]',
    fact:
      'Still running the production platform end to end, hardening the multi-region story and sharpening SLOs. Open to remote senior DevOps / SRE roles. sagar@sagarbudhathoki.com.',
    where: 'On the map.',
    room: 'the map',
    chip: 'Map',
    go: 'Open the map',
    href: '/map',
  },
];

export const LAYER_COUNT = LAYERS.length;

// The photograph is cut into twelve tiles, three across and four down, and
// every layer develops one of them over the halftone. The sky and the
// mountains come with the early layers, the shoulders in the middle, the
// face with the last line of the Dockerfile.
export const TILE_COLS = 3;
export const TILE_ROWS = 4;
export const TILE_OF: Record<string, number> = {
  base: 0,
  degree: 2,
  'ai-ml': 3,
  cloudyfox: 5,
  eventlogic: 1,
  incident: 6,
  dr: 8,
  watch: 9,
  python: 11,
  pipelines: 10,
  agents: 4,
  cmd: 7,
};

const BY_ID: Record<string, Layer> = Object.fromEntries(LAYERS.map((l) => [l.id, l]));

export function layerById(id: string): Layer | null {
  return BY_ID[id] ?? null;
}

/** Rooms that hold a layer, by normalized path (no trailing slash). */
export const ROOM_LAYERS: Record<string, string> = {
  '/resume': 'degree',
  '/3d': 'ai-ml',
  '/work': 'cloudyfox',
  '/blog': 'eventlogic',
  '/writing/redis-keys-outage': 'incident',
  '/learn/nines': 'dr',
  '/learn/request': 'watch',
  '/tools': 'python',
  '/map': 'cmd',
};

/** Stamps that also pull a layer. */
export const STAMP_LAYERS: Record<string, string> = {
  outage: 'incident',
  restored: 'incident',
};

// FNV-1a over the id, printed as the first twelve hex digits of a digest,
// the way `docker pull` prints its layer ids. Stable across builds.
export function digestFor(id: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let g = h;
  let out = '';
  while (out.length < 12) {
    g = Math.imul(g ^ (g >>> 15), 0x2c1b3c6d) >>> 0;
    g = Math.imul(g ^ (g >>> 12), 0x297a2d39) >>> 0;
    out += (g >>> 0).toString(16).padStart(8, '0');
  }
  return out.slice(0, 12);
}

/** The whole image's digest, 64 hex digits, as stable as the layers. */
export function imageDigest(): string {
  const hex = ['sagar', 'latest', IMAGE_REPO, 'image', 'digest', 'sha'].map(digestFor).join('');
  return `sha256:${hex.slice(0, 64)}`;
}

const KEY = 'site:image';
const EVENT = 'site:image';

function read(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id in BY_ID);
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* private mode: the image just will not persist */
  }
}

/** Layer ids pulled so far, in the order they were pulled. */
export function pulledLayers(): string[] {
  return read();
}

export function isPulled(id: string): boolean {
  return read().includes(id);
}

/** Progress as { pulled, total }. */
export function imageProgress(): { pulled: number; total: number } {
  return { pulled: read().length, total: LAYER_COUNT };
}

export function imageComplete(): boolean {
  return read().length === LAYER_COUNT;
}

type Listener = (layer: Layer) => void;
const listeners = new Set<Listener>();
// Layers pulled before anyone was listening (a page pulls one in its own
// mount effect, before the toast in the layout subscribes).
let pending: Layer[] = [];

/** Hear about newly pulled layers. Returns the unsubscribe. */
export function onPull(fn: Listener): () => void {
  listeners.add(fn);
  if (pending.length) {
    const held = pending;
    pending = [];
    held.forEach((l) => fn(l));
  }
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Pull a layer by id. Returns the Layer only when it was newly pulled, so
 * the caller can announce it once; null for unknown or already pulled ids.
 */
export function pullLayer(id: string): Layer | null {
  const layer = BY_ID[id];
  if (!layer) return null;
  const have = read();
  if (have.includes(id)) return null;
  write([...have, id]);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT));
  if (listeners.size === 0) {
    pending = [...pending, layer].slice(-3);
  } else {
    queueMicrotask(() => listeners.forEach((l) => l(layer)));
  }
  return layer;
}

/** Forget the image only (the map's forget button clears it with the rest). */
export function resetImage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** Hear about any change to the pulled list (pulls and resets). */
export function onImageChange(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

/** The first layer still in a room, in Dockerfile order; null when complete. */
export function nextLayer(pulled: string[] = read()): Layer | null {
  const have = new Set(pulled);
  return LAYERS.find((l) => l.href && !have.has(l.id)) ?? null;
}

const blocks = (n: number) => '\u2592'.repeat(Math.max(2, Math.min(n, 10)));

/**
 * A Dockerfile line with its values blacked out, for the rows still waiting:
 * the verb, the keys and the paths stay, so the line reads as a redacted
 * document rather than a blank.
 */
export function redact(instruction: string): string {
  return instruction
    .split('\n')
    .map((line) => {
      const quoted = line.replace(/"[^"]*"/g, (m) => `"${blocks(m.length - 2)}"`);
      const [verb, ...rest] = quoted.split(' ');
      const masked = rest.map((tok) => {
        if (tok.startsWith('/') || tok === '&&' || tok === '||') return tok;
        const eq = tok.indexOf('=');
        if (eq > 0) {
          const value = tok.slice(eq + 1);
          return `${tok.slice(0, eq + 1)}${value.startsWith('"') ? value : blocks(value.length)}`;
        }
        if (tok.startsWith('--')) return tok;
        if (tok.startsWith('[')) return `[${blocks(tok.length - 2)}]`;
        return blocks(tok.length);
      });
      return [verb, ...masked].join(' ');
    })
    .join('\n');
}

/** The pull log as plain rows, for the terminal and the page. */
export function pullRows(): { layer: Layer; digest: string; pulled: boolean }[] {
  const have = new Set(read());
  return LAYERS.map((layer) => ({ layer, digest: digestFor(layer.id), pulled: have.has(layer.id) }));
}
