// =============================================================================
// Browser-side round-trip time to an AWS region.
//
// Every region exposes a tiny unauthenticated health endpoint on DynamoDB
// (https://dynamodb.<region>.amazonaws.com/ping) that answers "healthy" with
// an open CORS header. The first request pays for DNS and the TLS handshake,
// so it is a warm-up and is thrown away; the next few reuse the connection
// and the smallest of them is close to the true network round trip. This is
// the same trick the public "cloud ping" pages use.
// =============================================================================

export type PingStatus = 'idle' | 'measuring' | 'ok' | 'blocked';

export interface Ping {
  status: PingStatus;
  ms: number | null;
}

const SAMPLES = 3;
const TIMEOUT_MS = 6000;

function endpoint(region: string, tag: string): string {
  return `https://dynamodb.${region}.amazonaws.com/ping?${tag}=${Date.now()}`;
}

async function hit(url: string, signal: AbortSignal): Promise<void> {
  const init: RequestInit = { cache: 'no-store', credentials: 'omit', signal };
  try {
    await fetch(url, { ...init, mode: 'cors' });
  } catch {
    // A content blocker can strip the CORS path while still letting the
    // request through opaquely; an opaque response still times correctly.
    await fetch(url, { ...init, mode: 'no-cors' });
  }
}

export async function measureRegion(region: string, outer?: AbortSignal): Promise<number | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onOuter = () => ctrl.abort();
  outer?.addEventListener('abort', onOuter);
  try {
    await hit(endpoint(region, 'warm'), ctrl.signal);
    let best = Infinity;
    for (let i = 0; i < SAMPLES; i++) {
      const t0 = performance.now();
      await hit(endpoint(region, `s${i}`), ctrl.signal);
      best = Math.min(best, performance.now() - t0);
    }
    return Number.isFinite(best) ? Math.round(best) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onOuter);
  }
}
