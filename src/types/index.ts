export type RepoTabId = 'code' | 'actions' | 'settings';
export type SettingsSectionId = 'general' | 'secrets' | 'runners' | 'audit';
export type Visibility = 'Public' | 'Private';

export interface RepoFile {
  id: string;
  path: string;
  content: string;
  commitMessage: string;
  updatedAt: string;
}

export interface Repository {
  id: string;
  owner: string;
  name: string;
  description: string;
  visibility: Visibility;
  defaultBranch: string;
  branches: string[];
  starred: boolean;
  starCount: number;
  watching: boolean;
  watchCount: number;
  latestCommitHash: string;
  latestCommitMessage: string;
  latestCommitAuthor: string;
  commitCount: number;
  files: RepoFile[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowDef {
  id: string;
  repoId: string;
  name: string;
  fileName: string; // e.g. rdp-tailscale.yml
  path: string; // e.g. .github/workflows/rdp-tailscale.yml
  description: string;
  yaml: string;
  defaultHostname: string;
  defaultSessionMinutes: number;
  updatedAt: string;
}

export interface EncryptedPayload {
  iv: string;
  ciphertext: string;
}

export interface SecretEntry {
  id: string;
  name: string;
  scope: 'global' | string; // 'global' or repoId
  description: string;
  encrypted: EncryptedPayload;
  keyVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface VaultMeta {
  salt: string;
  verifier: EncryptedPayload;
  iterations: number;
  initializedAt: string;
}

export type RunnerStatus = 'Online' | 'Idle' | 'Offline';
export type RunnerOS = 'Linux' | 'Windows' | 'macOS' | 'Docker';
export type RunnerType = 'VPS' | 'Home PC' | 'Cloud VM' | 'Local Docker Host';

export interface Runner {
  id: string;
  name: string;
  type: RunnerType;
  os: RunnerOS;
  cpu: string;
  ram: string;
  tailscaleIp: string;
  status: RunnerStatus;
  token: string;
  tags: string[];
  lastHeartbeat: string;
  createdAt: string;
}

export type RunStatus = 'Queued' | 'In progress' | 'Success' | 'Failure' | 'Cancelled';

export interface LogLine {
  id: string;
  timestamp: string;
  level: 'info' | 'command' | 'success' | 'warn' | 'error';
  text: string;
}

export interface RunStep {
  id: string;
  name: string;
  status: RunStatus;
  startedAt?: string;
  finishedAt?: string;
  durationSec?: number;
  logs: LogLine[];
}

export interface WorkflowRun {
  id: string;
  runNumber: number;
  workflowId: string;
  workflowName: string;
  repoId: string;
  repoName: string;
  branch: string;
  actor: string;
  runnerId: string;
  runnerName: string;
  hostname: string;
  sessionMinutes: number;
  mode: 'simulated' | 'paired';
  status: RunStatus;
  assignedIp?: string;
  startedAt: string;
  finishedAt?: string;
  durationSec: number;
  steps: RunStep[];
}

export type AuditCategory = 'repo' | 'secret' | 'workflow' | 'runner' | 'vault' | 'system';

export interface AuditEvent {
  id: string;
  timestamp: string;
  category: AuditCategory;
  action: string;
  target: string;
  details: string;
}

export interface SecurityCheckItem {
  id: string;
  label: string;
  note: string;
  checked: boolean;
}

export interface ToastMessage {
  id: string;
  kind: 'success' | 'info' | 'warn' | 'error';
  title: string;
  description?: string;
}
