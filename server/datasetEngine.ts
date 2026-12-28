import crypto from 'node:crypto';
import type {
  ColumnProfile,
  DataProvenance,
  DatasetProfile,
  DatasetSummary,
} from '../src/types/telemetry.ts';

interface StoredDataset {
  profile: DatasetProfile;
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

function isMissing(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'string') {
    const t = val.trim().toLowerCase();
    return t === '' || t === 'null' || t === 'na' || t === 'n/a' || t === 'nan' || t === 'undefined';
  }
  if (typeof val === 'number') return !Number.isFinite(val);
  return false;
}

function analyzeRows(
  id: string,
  name: string,
  format: DatasetSummary['format'],
  provenance: DataProvenance,
  rows: Array<Record<string, unknown>>
): { profile: DatasetProfile; columns: string[] } {
  const start = performance.now();
  const columnSet = new Set<string>();
  const sampleLimit = Math.min(rows.length, 500);
  for (let i = 0; i < sampleLimit; i++) {
    const r = rows[i];
    if (r && typeof r === 'object') {
      for (const k of Object.keys(r)) columnSet.add(k);
    }
  }
  const columns = Array.from(columnSet);

  const colStats = columns.map((col) => ({
    name: col,
    nullCount: 0,
    numCount: 0,
    boolCount: 0,
    dateCount: 0,
    strCount: 0,
    invalidCount: 0,
    sum: 0,
    m2: 0,
    mean: 0,
    min: Infinity,
    max: -Infinity,
    unique: new Set<string>(),
    samples: [] as string[],
  }));

  const rowHashes = new Set<string>();
  let duplicateRows = 0;
  let missingCells = 0;
  let invalidRecords = 0;
  const sampleAnomalies: DatasetProfile['sampleAnomalies'] = [];
  const rowCount = rows.length;
  const uniqueCap = 12000;

  for (let rIdx = 0; rIdx < rowCount; rIdx++) {
    const row = rows[rIdx] ?? {};
    let rowHasInvalid = false;
    // Fast duplicate check using pipe-delimited signature on up to 8 key columns
    const keyParts: string[] = [];

    for (let cIdx = 0; cIdx < columns.length; cIdx++) {
      const col = columns[cIdx];
      const st = colStats[cIdx];
      const raw = row[col];

      if (cIdx < 8) keyParts.push(raw === null || raw === undefined ? '' : String(raw));

      if (isMissing(raw)) {
        st.nullCount += 1;
        missingCells += 1;
        continue;
      }

      const strVal = String(raw).trim();
      if (st.unique.size < uniqueCap) st.unique.add(strVal);
      if (st.samples.length < 4 && !st.samples.includes(strVal)) st.samples.push(strVal);

      if (typeof raw === 'number' && Number.isFinite(raw)) {
        st.numCount += 1;
        // Welford's online algorithm for mean & variance
        const delta = raw - st.mean;
        st.mean += delta / st.numCount;
        st.m2 += delta * (raw - st.mean);
        if (raw < st.min) st.min = raw;
        if (raw > st.max) st.max = raw;

        if (/cpu|pct|percent|ratio/i.test(col) && (raw < 0 || raw > 100)) {
          st.invalidCount += 1;
          rowHasInvalid = true;
          if (sampleAnomalies.length < 18) {
            sampleAnomalies.push({ rowIndex: rIdx + 1, column: col, reason: 'Out of 0-100% range', value: strVal });
          }
        } else if (/latency|temp|loss|throughput|cost|price|count/i.test(col) && raw < 0) {
          st.invalidCount += 1;
          rowHasInvalid = true;
          if (sampleAnomalies.length < 18) {
            sampleAnomalies.push({ rowIndex: rIdx + 1, column: col, reason: 'Negative metric value', value: strVal });
          }
        }
      } else if (typeof raw === 'boolean' || strVal === 'true' || strVal === 'false') {
        st.boolCount += 1;
      } else if (/^-?\d+(\.\d+)?$/.test(strVal)) {
        const n = Number(strVal);
        st.numCount += 1;
        const delta = n - st.mean;
        st.mean += delta / st.numCount;
        st.m2 += delta * (n - st.mean);
        if (n < st.min) st.min = n;
        if (n > st.max) st.max = n;
      } else if (/^\d{4}-\d{2}-\d{2}/.test(strVal) && !Number.isNaN(Date.parse(strVal))) {
        st.dateCount += 1;
      } else {
        st.strCount += 1;
        if (/email/i.test(col) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal)) {
          st.invalidCount += 1;
          rowHasInvalid = true;
          if (sampleAnomalies.length < 18) {
            sampleAnomalies.push({ rowIndex: rIdx + 1, column: col, reason: 'Malformed email format', value: strVal });
          }
        }
      }
    }

    if (rowHasInvalid) invalidRecords += 1;

    const sig = keyParts.join('|');
    if (rowHashes.size < 180000) {
      if (rowHashes.has(sig)) {
        duplicateRows += 1;
      } else {
        rowHashes.add(sig);
      }
    }
  }

  const columnProfiles: ColumnProfile[] = colStats.map((st) => {
    const nonNull = Math.max(rowCount - st.nullCount, 1);
    let inferredType: ColumnProfile['inferredType'] = 'string';
    if (st.numCount / nonNull >= 0.85) inferredType = 'number';
    else if (st.boolCount / nonNull >= 0.85) inferredType = 'boolean';
    else if (st.dateCount / nonNull >= 0.85) inferredType = 'date';
    else if (st.numCount > 0 && st.strCount > 0) inferredType = 'mixed';

    const profile: ColumnProfile = {
      name: st.name,
      inferredType,
      totalCount: rowCount,
      nullCount: st.nullCount,
      nullPercent: Math.round((st.nullCount / Math.max(rowCount, 1)) * 1000) / 10,
      uniqueCount: st.unique.size,
      invalidCount: st.invalidCount,
      sampleValues: st.samples,
    };

    if (inferredType === 'number' && st.numCount > 0) {
      profile.min = Math.round(st.min * 100) / 100;
      profile.max = Math.round(st.max * 100) / 100;
      profile.mean = Math.round(st.mean * 100) / 100;
      profile.stdDev = Math.round(Math.sqrt(st.m2 / Math.max(st.numCount, 1)) * 100) / 100;
    }

    return profile;
  });

  const totalCells = Math.max(rowCount * Math.max(columns.length, 1), 1);
  const completeness = 1 - missingCells / totalCells;
  const uniqueness = 1 - duplicateRows / Math.max(rowCount, 1);
  const validity = 1 - invalidRecords / Math.max(rowCount, 1);
  const qualityScore = Math.max(0, Math.min(100, Math.round((completeness * 0.45 + uniqueness * 0.25 + validity * 0.3) * 1000) / 10));

  const processingTimeMs = Math.round(performance.now() - start);

  return {
    columns,
    profile: {
      id,
      name,
      format,
      provenance,
      rowCount,
      columnCount: columns.length,
      missingCells,
      duplicateRows,
      invalidRecords,
      dataQualityScore: qualityScore,
      uploadedAt: new Date().toISOString(),
      processingTimeMs,
      columns: columnProfiles,
      sampleAnomalies,
    },
  };
}

export class DatasetStore {
  private datasets = new Map<string, StoredDataset>();

  constructor() {
    // Seed a small, explicitly labeled DEMO DATA preview dataset so Dataset Explorer works immediately
    this.createSeedDataset();
  }

  private createSeedDataset(): void {
    const regions = ['us-east-1', 'eu-central-1', 'ap-southeast-1', 'us-west-2', 'ap-northeast-1'];
    const services = ['auth-gateway', 'order-api', 'billing-worker', 'search-index', 'telemetry-ingest'];
    const rows: Array<Record<string, unknown>> = [];
    const baseTime = Date.now() - 1200 * 60000;
    for (let i = 0; i < 1200; i++) {
      const region = regions[i % regions.length];
      const service = services[i % services.length];
      const isMissingCpu = i % 97 === 0;
      const isInvalidCpu = i % 241 === 0;
      const isDup = i > 10 && i % 150 === 0;
      if (isDup) {
        rows.push({ ...rows[i - 1] });
        continue;
      }
      rows.push({
        event_id: `EV-${100000 + i}`,
        timestamp: new Date(baseTime + i * 60000).toISOString(),
        region,
        service,
        cpu_pct: isMissingCpu ? null : isInvalidCpu ? 118.4 : Math.round((28 + (i % 45) + Math.sin(i * 0.2) * 14) * 10) / 10,
        ram_pct: Math.round((46 + (i % 34) + Math.cos(i * 0.15) * 9) * 10) / 10,
        latency_p95_ms: Math.round((38 + (i % 120) + (i % 89 === 0 ? 190 : 0)) * 10) / 10,
        status_code: i % 67 === 0 ? 503 : i % 43 === 0 ? 429 : 200,
        owner_email: i % 193 === 0 ? 'invalid-email-format' : `sre-${region}@checkallrounder.local`,
      });
    }
    const id = 'ds-demo-baseline';
    const analyzed = analyzeRows(id, 'Telemetry Sample (1,200 rows)', 'Generated', 'DEMO DATA', rows);
    this.datasets.set(id, { profile: analyzed.profile, columns: analyzed.columns, rows });
  }

  ingest(name: string, format: DatasetSummary['format'], rows: Array<Record<string, unknown>>, provenance: DataProvenance = 'UPLOADED DATA'): DatasetProfile {
    const id = `ds-${crypto.randomUUID().slice(0, 8)}`;
    const analyzed = analyzeRows(id, name.trim() || 'Uploaded Dataset', format, provenance, rows);
    this.datasets.set(id, { profile: analyzed.profile, columns: analyzed.columns, rows });
    return analyzed.profile;
  }

  generateStressDataset(rowCount = 150000): DatasetProfile {
    const safeCount = Math.min(Math.max(1000, rowCount), 200000);
    const regions = ['us-east-1', 'eu-central-1', 'ap-southeast-1', 'us-west-2', 'ap-northeast-1'];
    const services = ['ingest-edge', 'query-router', 'ml-scorer', 'shard-writer', 'cache-tier'];
    const rows = new Array<Record<string, unknown>>(safeCount);
    const baseTime = Date.now() - safeCount * 1000;

    for (let i = 0; i < safeCount; i++) {
      if (i > 0 && i % 400 === 0) {
        rows[i] = { ...rows[i - 1] };
        continue;
      }
      const cpu =
        i % 331 === 0
          ? null
          : i % 1217 === 0
            ? 142.7
            : Math.round((25 + ((i * 37) % 58) + ((i % 7) * 1.4)) * 10) / 10;
      const lat =
        i % 919 === 0
          ? -12.5
          : Math.round((32 + ((i * 53) % 165)) * 10) / 10;

      rows[i] = {
        record_id: `REC-${i + 1}`,
        timestamp: new Date(baseTime + i * 1000).toISOString(),
        region: regions[i % 5],
        service: services[i % 5],
        cpu_pct: cpu,
        ram_pct: Math.round((42 + ((i * 19) % 48)) * 10) / 10,
        latency_p95_ms: lat,
        network_loss_pct: Math.round((((i * 13) % 180) / 100) * 100) / 100,
        status_code: i % 83 === 0 ? 502 : 200,
      };
    }

    const id = 'ds-stress-150k';
    const analyzed = analyzeRows(
      id,
      `Benchmark Telemetry (${safeCount.toLocaleString()} rows)`,
      'Generated',
      'DEMO DATA',
      rows
    );
    this.datasets.set(id, { profile: analyzed.profile, columns: analyzed.columns, rows });
    return analyzed.profile;
  }

  listSummaries(): DatasetSummary[] {
    return Array.from(this.datasets.values()).map((d) => {
      const { columns: _c, sampleAnomalies: _a, ...summary } = d.profile;
      return summary;
    });
  }

  getProfile(id: string): DatasetProfile | undefined {
    return this.datasets.get(id)?.profile;
  }

  queryRows(
    id: string,
    params: { page?: number; pageSize?: number; search?: string; sortBy?: string; sortDir?: string }
  ): { columns: string[]; rows: Array<Record<string, unknown>>; total: number; page: number; pageSize: number } | null {
    const ds = this.datasets.get(id);
    if (!ds) return null;

    const pageSize = Math.min(Math.max(5, Number(params.pageSize) || 50), 200);
    const page = Math.max(1, Number(params.page) || 1);
    const search = (params.search || '').trim().toLowerCase();
    const sortBy = params.sortBy || '';
    const sortDir = params.sortDir === 'desc' ? -1 : 1;

    // Fast zero-copy path when no search/sort filter is active (critical for 150,000+ rows)
    if (!search && !sortBy) {
      const start = (page - 1) * pageSize;
      return {
        columns: ds.columns,
        rows: ds.rows.slice(start, start + pageSize),
        total: ds.rows.length,
        page,
        pageSize,
      };
    }

    let filtered: Array<Record<string, unknown>>;
    if (search) {
      filtered = [];
      for (let i = 0; i < ds.rows.length; i++) {
        const r = ds.rows[i];
        let matched = false;
        for (let c = 0; c < ds.columns.length; c++) {
          const val = r[ds.columns[c]];
          if (val !== null && val !== undefined && String(val).toLowerCase().includes(search)) {
            matched = true;
            break;
          }
        }
        if (matched) filtered.push(r);
      }
    } else {
      filtered = [...ds.rows];
    }

    if (sortBy && ds.columns.includes(sortBy)) {
      filtered.sort((a, b) => {
        const av = a[sortBy];
        const bv = b[sortBy];
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * sortDir;
        return String(av).localeCompare(String(bv)) * sortDir;
      });
    }

    const start = (page - 1) * pageSize;
    return {
      columns: ds.columns,
      rows: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  }

  delete(id: string): boolean {
    if (id === 'ds-demo-baseline') return false;
    return this.datasets.delete(id);
  }
}
