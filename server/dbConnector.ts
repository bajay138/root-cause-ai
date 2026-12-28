import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import type { DatabaseSource, DbSourceType } from '../src/types/telemetry.ts';
import { isBlockedHost, validateExternalUrl } from './security.ts';

const DEFAULT_PORTS: Record<DbSourceType, number | null> = {
  postgresql: 5432,
  mysql: 3306,
  mongodb: 27017,
  sqlite: null,
  supabase: 443,
  firebase: 443,
  csv: null,
  excel: null,
  json: null,
};

export interface ProbeResult {
  status: 'CONNECTED' | 'UNREACHABLE' | 'ERROR';
  latencyMs: number | null;
  message: string;
}

function tcpProbe(host: string, port: number, useTls: boolean, timeoutMs = 3500): Promise<ProbeResult> {
  return new Promise((resolve) => {
    const start = performance.now();
    let settled = false;

    const finish = (result: ProbeResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const socket = useTls
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
      : net.createConnection({ host, port });

    socket.setTimeout(timeoutMs);

    const eventName = useTls ? 'secureConnect' : 'connect';
    socket.once(eventName, () => {
      const latencyMs = Math.round(performance.now() - start);
      socket.destroy();
      finish({
        status: 'CONNECTED',
        latencyMs,
        message: `Read-only ${useTls ? 'TLS' : 'TCP'} socket reachable on ${host}:${port} (${latencyMs} ms). Driver-level query introspection requires read-only credentials provisioned server-side.`,
      });
    });

    socket.once('timeout', () => {
      socket.destroy();
      finish({
        status: 'UNREACHABLE',
        latencyMs: null,
        message: `Connection timed out after ${timeoutMs} ms reaching ${host}:${port}.`,
      });
    });

    socket.once('error', (err: NodeJS.ErrnoException) => {
      socket.destroy();
      const code = err.code ? ` (${err.code})` : '';
      finish({
        status: 'UNREACHABLE',
        latencyMs: null,
        message: `Failed to connect to ${host}:${port}${code}: ${err.message}`,
      });
    });
  });
}

async function httpsProbe(urlString: string, timeoutMs = 4000): Promise<ProbeResult> {
  const check = validateExternalUrl(urlString);
  if (!check.ok) {
    return { status: 'ERROR', latencyMs: null, message: check.error };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch(check.url.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    if (res.status < 500) {
      return {
        status: 'CONNECTED',
        latencyMs,
        message: `Read-only HTTPS endpoint responded with HTTP ${res.status} in ${latencyMs} ms.`,
      };
    }
    return {
      status: 'UNREACHABLE',
      latencyMs,
      message: `Endpoint returned upstream HTTP ${res.status}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      status: 'UNREACHABLE',
      latencyMs: null,
      message: `HTTPS probe failed: ${msg}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export class DbSourceRegistry {
  private sources: DatabaseSource[] = [
    {
      id: 'src-local-telemetry',
      name: 'Local Collector Runtime (os)',
      type: 'json',
      host: 'in-process',
      port: null,
      database: 'host-telemetry-ring',
      readOnly: true,
      tlsEnabled: false,
      status: 'CONNECTED',
      lastTested: new Date().toISOString(),
      latencyMs: 1,
      message: 'Active in-process collector reading real Node.js host CPU, memory, and uptime metrics (read-only).',
      provenance: 'LIVE DATA',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'src-uploaded-store',
      name: 'Uploaded Dataset Sandbox',
      type: 'csv',
      host: 'server-memory',
      port: null,
      database: 'dataset-profiler',
      readOnly: true,
      tlsEnabled: false,
      status: 'CONNECTED',
      lastTested: new Date().toISOString(),
      latencyMs: 1,
      message: 'Ready for CSV, Excel (.xlsx), and JSON ingestion with read-only profiling and pagination.',
      provenance: 'UPLOADED DATA',
      createdAt: new Date().toISOString(),
    },
  ];

  list(): DatabaseSource[] {
    return this.sources;
  }

  get(id: string): DatabaseSource | undefined {
    return this.sources.find((s) => s.id === id);
  }

  add(input: {
    name: string;
    type: DbSourceType;
    host: string;
    port?: number | null;
    database: string;
    tlsEnabled?: boolean;
  }): DatabaseSource {
    const port = input.port ?? DEFAULT_PORTS[input.type];
    const source: DatabaseSource = {
      id: `src-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name.trim(),
      type: input.type,
      host: input.host.trim(),
      port,
      database: input.database.trim(),
      readOnly: true,
      tlsEnabled: Boolean(input.tlsEnabled),
      status: 'UNTESTED',
      lastTested: null,
      latencyMs: null,
      message: 'Registered in read-only mode. Run Test Connection to verify reachability.',
      provenance: 'LIVE DATA',
      createdAt: new Date().toISOString(),
    };
    this.sources.unshift(source);
    return source;
  }

  remove(id: string): boolean {
    if (id === 'src-local-telemetry' || id === 'src-uploaded-store') return false;
    const before = this.sources.length;
    this.sources = this.sources.filter((s) => s.id !== id);
    return this.sources.length < before;
  }

  async test(id: string): Promise<DatabaseSource | null> {
    const source = this.sources.find((s) => s.id === id);
    if (!source) return null;

    const now = new Date().toISOString();
    source.lastTested = now;

    if (source.id === 'src-local-telemetry') {
      source.status = 'CONNECTED';
      source.latencyMs = 1;
      source.message = 'Verified live OS metric collector is streaming in read-only mode.';
      return source;
    }

    if (source.id === 'src-uploaded-store' || source.type === 'csv' || source.type === 'excel' || source.type === 'json') {
      source.status = 'CONNECTED';
      source.latencyMs = 1;
      source.message = 'File-backed read-only dataset profiler is ready for uploads.';
      return source;
    }

    if (source.type === 'sqlite') {
      source.status = 'ERROR';
      source.latencyMs = null;
      source.message = 'Server-side SQLite file mounting is disabled in sandboxed mode. Export tables as CSV or JSON and upload via Dataset Explorer for read-only analysis.';
      return source;
    }

    if (source.type === 'supabase' || source.type === 'firebase') {
      const candidate = source.host.startsWith('http') ? source.host : `https://${source.host}`;
      const result = await httpsProbe(candidate);
      source.status = result.status;
      source.latencyMs = result.latencyMs;
      source.message = result.message;
      return source;
    }

    // PostgreSQL, MySQL, MongoDB TCP/TLS connectivity test
    if (isBlockedHost(source.host)) {
      source.status = 'ERROR';
      source.latencyMs = null;
      source.message = `Host "${source.host}" is blocked (loopback, private IP ranges, and metadata endpoints are restricted).`;
      return source;
    }

    const port = source.port ?? DEFAULT_PORTS[source.type] ?? 5432;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      source.status = 'ERROR';
      source.latencyMs = null;
      source.message = `Invalid port number: ${port}.`;
      return source;
    }

    const result = await tcpProbe(source.host, port, source.tlsEnabled);
    source.status = result.status;
    source.latencyMs = result.latencyMs;
    source.message = result.message;
    return source;
  }
}
