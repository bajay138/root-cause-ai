import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  AnomalyRecord,
  AuditLogEntry,
  DatabaseSource,
  DatasetProfile,
  DatasetSummary,
  DbSourceType,
  EnvironmentId,
  InvestigationReport,
  SignalKey,
  TelemetryEvent,
  TelemetrySnapshot,
  TimeRange,
} from '../types/telemetry';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Unexpected response from ${url}`);
  }
  if (!res.ok) {
    const errMsg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed with HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  getHealth: () =>
    requestJson<{
      ok: boolean;
      readOnly: boolean;
      wsClients: number;
      geminiConfigured: boolean;
      uptimeSec: number;
      timestamp: string;
    }>('/api/health'),

  getSnapshot: (env: EnvironmentId, range: TimeRange) =>
    requestJson<TelemetrySnapshot>(`/api/telemetry/snapshot?env=${env}&range=${range}`),

  pauseStream: () => requestJson<{ paused: boolean }>('/api/telemetry/pause', { method: 'POST' }),
  resumeStream: () => requestJson<{ paused: boolean }>('/api/telemetry/resume', { method: 'POST' }),

  injectSpike: (nodeId: string, signal: SignalKey, durationTicks = 6, magnitude = 1.0) =>
    requestJson<{ ok: boolean; message: string }>('/api/telemetry/inject-spike', {
      method: 'POST',
      body: JSON.stringify({ nodeId, signal, durationTicks, magnitude }),
    }),

  getEvents: (params: {
    search?: string;
    severity?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return requestJson<{ items: TelemetryEvent[]; total: number; page: number; pageSize: number }>(
      `/api/events?${qs.toString()}`
    );
  },

  resolveEvent: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/events/${encodeURIComponent(id)}/resolve`, { method: 'POST' }),

  getAnomalies: () => requestJson<{ items: AnomalyRecord[] }>('/api/anomalies'),

  getAuditLogs: () => requestJson<{ items: AuditLogEntry[] }>('/api/audit-logs'),

  getSources: () => requestJson<{ items: DatabaseSource[] }>('/api/sources'),

  addSource: (payload: {
    name: string;
    type: DbSourceType;
    host: string;
    port: number | null;
    database: string;
    tlsEnabled: boolean;
  }) =>
    requestJson<DatabaseSource>('/api/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testSource: (id: string) =>
    requestJson<DatabaseSource>(`/api/sources/${encodeURIComponent(id)}/test`, { method: 'POST' }),

  deleteSource: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/sources/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  validateReadOnlyQuery: (query: string) =>
    requestJson<{ allowed: boolean; message?: string; error?: string }>('/api/query/validate', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  scrapePrometheus: (url: string) =>
    requestJson<{ ok: boolean; latencyMs: number; sampleCount: number; preview: string[] }>(
      '/api/prometheus/scrape',
      { method: 'POST', body: JSON.stringify({ url }) }
    ),

  getDatasets: () => requestJson<{ items: DatasetSummary[] }>('/api/datasets'),

  uploadDataset: (payload: { name: string; format: 'CSV' | 'Excel' | 'JSON'; rows: Array<Record<string, unknown>> }) =>
    requestJson<DatasetProfile>('/api/datasets/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateStressDataset: (rowCount = 150000) =>
    requestJson<DatasetProfile>('/api/datasets/generate-stress', {
      method: 'POST',
      body: JSON.stringify({ rowCount }),
    }),

  getDatasetProfile: (id: string) =>
    requestJson<DatasetProfile>(`/api/datasets/${encodeURIComponent(id)}/profile`),

  getDatasetRows: (
    id: string,
    params: { page: number; pageSize: number; search?: string; sortBy?: string; sortDir?: string }
  ) => {
    const qs = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.search) qs.set('search', params.search);
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.sortDir) qs.set('sortDir', params.sortDir);
    return requestJson<{
      columns: string[];
      rows: Array<Record<string, unknown>>;
      total: number;
      page: number;
      pageSize: number;
    }>(`/api/datasets/${encodeURIComponent(id)}/rows?${qs.toString()}`);
  },

  deleteDataset: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/datasets/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  runInvestigation: (payload: { nodeId: string; environment: EnvironmentId; signal?: SignalKey }) =>
    requestJson<InvestigationReport>('/api/investigations/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReports: () => requestJson<{ items: InvestigationReport[] }>('/api/reports'),

  deleteReport: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/reports/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

function sanitizeUploadedRows(rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const blocked = new Set(['__proto__', 'constructor', 'prototype']);
  return rows.map((row) => {
    const clean: Record<string, unknown> = {};
    if (row && typeof row === 'object') {
      for (const [k, v] of Object.entries(row)) {
        if (!blocked.has(k)) clean[k] = v;
      }
    }
    return clean;
  });
}

export async function parseUploadedFile(file: File): Promise<{
  name: string;
  format: 'CSV' | 'Excel' | 'JSON';
  rows: Array<Record<string, unknown>>;
}> {
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('File exceeds the 12 MB client upload limit. Split large exports into smaller chunks.');
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.data) ? parsed.data : [parsed];
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error('JSON file must contain an array of objects.');
    }
    return { name: file.name, format: 'JSON', rows: sanitizeUploadedRows(arr as Array<Record<string, unknown>>) };
  }

  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: (results) => {
          if (!results.data || results.data.length === 0) {
            reject(new Error('No structured rows detected in CSV file.'));
            return;
          }
          resolve({ name: file.name, format: 'CSV', rows: sanitizeUploadedRows(results.data) });
        },
        error: (err) => reject(new Error(`CSV parse error: ${err.message}`)),
      });
    });
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) {
      throw new Error('Excel workbook contains no sheets.');
    }
    const ws = wb.Sheets[firstSheet];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null });
    if (rows.length === 0) {
      throw new Error('First Excel sheet contains no rows.');
    }
    return { name: file.name, format: 'Excel', rows: sanitizeUploadedRows(rows) };
  }

  throw new Error('Unsupported file type. Upload a .csv, .xlsx, .xls, or .json file.');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function reportToMarkdown(report: InvestigationReport): string {
  return [
    `# CheckAllRounder Investigation Report`,
    ``,
    `- **Report ID**: ${report.id}`,
    `- **Timestamp**: ${report.createdAt}`,
    `- **Node**: ${report.nodeName} (${report.nodeId})`,
    `- **Environment**: ${report.environment}`,
    `- **Data Provenance**: ${report.provenance}`,
    `- **Detected Signal**: ${report.detectedSignal}`,
    `- **Severity**: ${report.severity}`,
    `- **Confidence**: ${Math.round(report.confidence * 100)}%`,
    `- **Read-Only Verified**: ${report.readOnlyVerified ? 'Yes' : 'No'}`,
    `- **AI Synthesis**: ${report.aiStatus} (${report.aiModel})`,
    ``,
    `## Possible Root Cause`,
    report.possibleRootCause,
    ``,
    `## Confidence Methodology`,
    report.confidenceMethodology,
    ``,
    `## Supporting Evidence`,
    ...report.supportingEvidence.map((e) => `- ${e}`),
    ``,
    `## Recommended Read-Only Steps`,
    ...report.recommendedSteps.map((s, idx) => `${idx + 1}. ${s}`),
    ``,
    `## 7-Step Investigation Workflow`,
    ...report.steps.map((st) => `### Step ${st.stepNumber}: ${st.title} (${st.status})\n${st.summary}`),
  ].join('\n');
}
