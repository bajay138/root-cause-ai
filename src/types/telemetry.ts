export type NavSection =
  | 'overview'
  | 'live-monitor'
  | 'database-sources'
  | 'dataset-explorer'
  | 'anomaly-detection'
  | 'ai-investigation'
  | 'root-cause'
  | 'reports'
  | 'settings';

export type EnvironmentId = 'production' | 'staging' | 'development';

export type DataProvenance = 'LIVE DATA' | 'DEMO DATA' | 'UPLOADED DATA';

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type EventStatus = 'ACTIVE' | 'INVESTIGATING' | 'RESOLVED';

export type SignalKey =
  | 'cpu'
  | 'ram'
  | 'latencyP95'
  | 'temperature'
  | 'networkLoss'
  | 'throughput';

export type TimeRange = '15m' | '1h' | '6h' | '24h';

export interface TelemetryNode {
  id: string;
  name: string;
  region: string;
  role: string;
  environment: EnvironmentId;
  lat: number;
  lon: number;
  provenance: DataProvenance;
  status: 'NOMINAL' | 'DEGRADED' | 'CRITICAL';
  cpu: number;
  ram: number;
  latencyP95: number;
  temperature: number;
  networkLoss: number;
  throughput: number;
  uptimeSec: number;
  lastUpdated: string;
}

export interface TelemetryPoint {
  timestamp: string;
  timeLabel: string;
  cpu: number;
  ram: number;
  latencyP95: number;
  temperature: number;
  networkLoss: number;
  throughput: number;
  isAnomaly: boolean;
  anomalySignal?: SignalKey;
  provenance: DataProvenance;
}

export interface TelemetryEvent {
  id: string;
  timestamp: string;
  signal: SignalKey;
  signalLabel: string;
  severity: Severity;
  status: EventStatus;
  nodeId: string;
  nodeName: string;
  environment: EnvironmentId;
  value: number;
  baseline: number;
  zScore: number;
  unit: string;
  details: string;
  provenance: DataProvenance;
}

export interface AnomalyRecord {
  id: string;
  timestamp: string;
  nodeId: string;
  nodeName: string;
  signal: SignalKey;
  signalLabel: string;
  value: number;
  baselineMean: number;
  baselineStd: number;
  zScore: number;
  severity: Severity;
  confidence: number;
  unit: string;
  explanation: string;
  provenance: DataProvenance;
  environment: EnvironmentId;
}

export interface KpiSummary {
  activeSignals: number;
  activeSignalsDelta: number;
  anomaliesDetected: number;
  anomaliesDelta: number;
  peakFScore: number;
  precision: number;
  recall: number;
  dataQualityScore: number;
  dataQualityDelta: number;
  connectedNodes: number;
  liveHostCount: number;
  demoNodeCount: number;
  lastSync: string;
}

export interface TelemetrySnapshot {
  environment: EnvironmentId;
  provenance: DataProvenance;
  paused: boolean;
  lastSync: string;
  nodes: TelemetryNode[];
  seriesByNode: Record<string, TelemetryPoint[]>;
  aggregateSeries: TelemetryPoint[];
  kpis: KpiSummary;
  recentEvents: TelemetryEvent[];
  anomalies: AnomalyRecord[];
  activeDiagnosis: AnomalyRecord | null;
}

export type DbSourceType =
  | 'postgresql'
  | 'mysql'
  | 'mongodb'
  | 'sqlite'
  | 'supabase'
  | 'firebase'
  | 'csv'
  | 'excel'
  | 'json';

export interface DatabaseSource {
  id: string;
  name: string;
  type: DbSourceType;
  host: string;
  port: number | null;
  database: string;
  readOnly: true;
  tlsEnabled: boolean;
  status: 'CONNECTED' | 'UNREACHABLE' | 'UNTESTED' | 'ERROR';
  lastTested: string | null;
  latencyMs: number | null;
  message: string;
  provenance: DataProvenance;
  createdAt: string;
}

export interface ColumnProfile {
  name: string;
  inferredType: 'number' | 'string' | 'boolean' | 'date' | 'mixed';
  totalCount: number;
  nullCount: number;
  nullPercent: number;
  uniqueCount: number;
  invalidCount: number;
  sampleValues: string[];
  min?: number;
  max?: number;
  mean?: number;
  stdDev?: number;
}

export interface DatasetSummary {
  id: string;
  name: string;
  format: 'CSV' | 'Excel' | 'JSON' | 'Generated';
  provenance: DataProvenance;
  rowCount: number;
  columnCount: number;
  missingCells: number;
  duplicateRows: number;
  invalidRecords: number;
  dataQualityScore: number;
  uploadedAt: string;
  processingTimeMs: number;
}

export interface DatasetProfile extends DatasetSummary {
  columns: ColumnProfile[];
  sampleAnomalies: Array<{
    rowIndex: number;
    column: string;
    reason: string;
    value: string;
  }>;
}

export interface InvestigationStep {
  stepNumber: number;
  title: string;
  status: 'COMPLETED' | 'WARNING' | 'ERROR';
  summary: string;
  evidence: string[];
}

export interface InvestigationReport {
  id: string;
  createdAt: string;
  environment: EnvironmentId;
  nodeId: string;
  nodeName: string;
  detectedSignal: string;
  severity: Severity;
  confidence: number;
  confidenceMethodology: string;
  possibleRootCause: string;
  supportingEvidence: string[];
  recommendedSteps: string[];
  steps: InvestigationStep[];
  aiModel: string;
  aiStatus: 'SUCCESS' | 'UNAVAILABLE';
  aiError?: string;
  readOnlyVerified: true;
  provenance: DataProvenance;
  sampleWindowSize: number;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  readOnly: true;
  outcome: 'SUCCESS' | 'ERROR' | 'BLOCKED';
  detail: string;
}

export interface NotificationItem {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
  severity: Severity;
  read: boolean;
}
