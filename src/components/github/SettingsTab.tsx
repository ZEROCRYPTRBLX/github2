import { useMemo, useRef, useState } from 'react';
import {
  Settings,
  KeyRound,
  Server,
  ShieldCheck,
  Lock,
  Unlock,
  Plus,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  Search,
  Square,
  CheckSquare,
  Terminal,
  Smartphone,
  Activity,
} from 'lucide-react';
import type {
  AuditCategory,
  AuditEvent,
  Repository,
  Runner,
  RunnerOS,
  RunnerStatus,
  RunnerType,
  SecretEntry,
  SecurityCheckItem,
  SettingsSectionId,
  Visibility,
} from '../../types';
import { SECRET_TEMPLATES, type SecretTemplate } from '../../utils/seed';
import { generateSecureToken } from '../../utils/crypto';
import {
  generateDockerCompose,
  generateLinuxScript,
  generateWindowsScript,
} from '../../utils/scripts';
import {
  copyToClipboard,
  downloadCSV,
  formatClockTime,
  formatRelativeTime,
} from '../../utils/downloads';
import { VaultUnlockPanel } from '../VaultUnlockPanel';
import { CodeBlock } from '../CodeBlock';
import { Modal } from '../Modal';
import { ConfirmModal } from '../ConfirmModal';

interface SettingsTabProps {
  repo: Repository;
  section: SettingsSectionId;
  onChangeSection: (s: SettingsSectionId) => void;
  secrets: SecretEntry[];
  runners: Runner[];
  auditLogs: AuditEvent[];
  securityChecks: SecurityCheckItem[];
  vaultInitialized: boolean;
  vaultUnlocked: boolean;
  isInstalled: boolean;
  canPromptInstall: boolean;
  onInstallApp: () => void;
  onCreateVault: (passphrase: string) => Promise<void>;
  onUnlockVault: (passphrase: string) => Promise<boolean>;
  onLockVault: () => void;
  onUpdateRepo: (id: string, patch: Partial<Pick<Repository, 'name' | 'description' | 'visibility' | 'defaultBranch'>>) => void;
  onDeleteRepo: (id: string) => void;
  onAddSecret: (data: { name: string; value: string; scope: string; description: string }) => Promise<boolean>;
  onUpdateSecret: (id: string, value: string, description?: string) => Promise<boolean>;
  onRevealSecret: (secret: SecretEntry) => Promise<string | null>;
  onDeleteSecret: (id: string) => void;
  onCreateRunner: (runner: Omit<Runner, 'id' | 'createdAt' | 'lastHeartbeat'>) => void;
  onUpdateRunner: (id: string, patch: Partial<Pick<Runner, 'status' | 'tailscaleIp' | 'lastHeartbeat'>>) => void;
  onDeleteRunner: (id: string) => void;
  onToggleSecurityCheck: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (raw: string) => void;
  onResetDemoData: () => void;
  onNotify: (title: string, description?: string, kind?: 'success' | 'info' | 'warn' | 'error') => void;
}

type RunnerScriptTab = 'linux' | 'windows' | 'docker';

export function SettingsTab({
  repo,
  section,
  onChangeSection,
  secrets,
  runners,
  auditLogs,
  securityChecks,
  vaultInitialized,
  vaultUnlocked,
  isInstalled,
  canPromptInstall,
  onInstallApp,
  onCreateVault,
  onUnlockVault,
  onLockVault,
  onUpdateRepo,
  onDeleteRepo,
  onAddSecret,
  onUpdateSecret,
  onRevealSecret,
  onDeleteSecret,
  onCreateRunner,
  onUpdateRunner,
  onDeleteRunner,
  onToggleSecurityCheck,
  onExportBackup,
  onImportBackup,
  onResetDemoData,
  onNotify,
}: SettingsTabProps) {
  // General state
  const [gName, setGName] = useState(repo.name);
  const [gDesc, setGDesc] = useState(repo.description);
  const [gVis, setGVis] = useState<Visibility>(repo.visibility);
  const [deleteRepoConfirm, setDeleteRepoConfirm] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Secrets state
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [secretModalOpen, setSecretModalOpen] = useState(false);
  const [editingSecret, setEditingSecret] = useState<SecretEntry | null>(null);
  const [sName, setSName] = useState('');
  const [sValue, setSValue] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sShowVal, setSShowVal] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState<SecretEntry | null>(null);
  const [deleteSecretTarget, setDeleteSecretTarget] = useState<SecretEntry | null>(null);

  // Runners state
  const [newRunnerOpen, setNewRunnerOpen] = useState(false);
  const [inspectRunner, setInspectRunner] = useState<Runner | null>(null);
  const [rName, setRName] = useState('');
  const [rType, setRType] = useState<RunnerType>('VPS');
  const [rOS, setROS] = useState<RunnerOS>('Linux');
  const [rCpu, setRCpu] = useState('4 vCPU');
  const [rRam, setRRam] = useState('8 GB RAM');
  const [rToken, setRToken] = useState(() => generateSecureToken('cpr_', 24));
  const [rScriptTab, setRScriptTab] = useState<RunnerScriptTab>('linux');
  const [rCreated, setRCreated] = useState(false);
  const [tokenCopied, setTokenCopied] = useState(false);
  const [editRunner, setEditRunner] = useState<Runner | null>(null);
  const [editIp, setEditIp] = useState('');
  const [editStatus, setEditStatus] = useState<RunnerStatus>('Offline');
  const [deleteRunnerTarget, setDeleteRunnerTarget] = useState<Runner | null>(null);

  // Audit state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCat, setAuditCat] = useState<'all' | AuditCategory>('all');

  const repoSecrets = secrets.filter((s) => s.scope === repo.id || s.scope === 'global');

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((ev) => {
      if (auditCat !== 'all' && ev.category !== auditCat) return false;
      if (
        q &&
        !ev.action.toLowerCase().includes(q) &&
        !ev.target.toLowerCase().includes(q) &&
        !ev.details.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [auditLogs, auditSearch, auditCat]);

  const openAddSecret = (tpl?: SecretTemplate) => {
    if (!vaultUnlocked) {
      onNotify('Vault locked', 'Unlock your local AES-GCM vault first.', 'warn');
      return;
    }
    setEditingSecret(null);
    setSName(tpl?.name || '');
    setSValue(tpl?.name === 'RUNNER_TOKEN' ? generateSecureToken('cpr_', 24) : '');
    setSDesc(tpl?.description || '');
    setSShowVal(false);
    setSecretModalOpen(true);
  };

  const openUpdateSecret = (secret: SecretEntry) => {
    if (!vaultUnlocked) {
      onNotify('Vault locked', 'Unlock your vault first.', 'warn');
      return;
    }
    setEditingSecret(secret);
    setSName(secret.name);
    setSValue('');
    setSDesc(secret.description);
    setSShowVal(false);
    setSecretModalOpen(true);
  };

  const submitSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sValue.trim()) return;
    if (editingSecret) {
      const ok = await onUpdateSecret(editingSecret.id, sValue, sDesc.trim());
      if (ok) {
        setRevealed((prev) => {
          const next = { ...prev };
          delete next[editingSecret.id];
          return next;
        });
        setSecretModalOpen(false);
      }
    } else {
      const cleaned = sName.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
      if (!cleaned) return;
      const ok = await onAddSecret({
        name: cleaned,
        value: sValue,
        scope: repo.id,
        description: sDesc.trim(),
      });
      if (ok) setSecretModalOpen(false);
    }
  };

  const handleOpenNewRunner = () => {
    setInspectRunner(null);
    setRName('');
    setRType('VPS');
    setROS('Linux');
    setRCpu('4 vCPU');
    setRRam('8 GB RAM');
    setRToken(generateSecureToken('cpr_', 24));
    setRScriptTab('linux');
    setRCreated(false);
    setNewRunnerOpen(true);
  };

  const handleSubmitRunner = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = rName.trim();
    if (!cleaned) return;
    onCreateRunner({
      name: cleaned,
      type: rType,
      os: rOS,
      cpu: rCpu.trim() || '4 vCPU',
      ram: rRam.trim() || '8 GB RAM',
      tailscaleIp: '',
      status: 'Offline',
      token: rToken,
      tags: ['self-hosted', rOS.toLowerCase(), 'tag:cloudpc-runner'],
    });
    setRScriptTab(rOS === 'Windows' ? 'windows' : rOS === 'Docker' ? 'docker' : 'linux');
    setRCreated(true);
  };

  const scriptRunnerName = inspectRunner?.name || rName || 'my-runner';
  const scriptRunnerTags = inspectRunner?.tags || ['self-hosted', 'tag:cloudpc-runner'];
  const scriptToken = inspectRunner?.token || rToken;

  const sidebarNav: { id: SettingsSectionId; label: string; icon: typeof Settings }[] = [
    { id: 'general', label: 'General', icon: Settings },
    { id: 'secrets', label: 'Actions secrets', icon: KeyRound },
    { id: 'runners', label: 'Runners', icon: Server },
    { id: 'audit', label: 'Security & audit', icon: ShieldCheck },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* GitHub Settings Left Sidebar */}
      <aside className="lg:col-span-3">
        <nav className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {sidebarNav.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#21262d] text-[#e6edf3]'
                    : 'text-[#8b949e] hover:bg-[#161b22] hover:text-[#e6edf3]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Settings Content */}
      <div className="space-y-6 lg:col-span-9">
        {/* GENERAL */}
        {section === 'general' && (
          <div className="space-y-6">
            <div>
              <h2 className="border-b border-[#21262d] pb-2 text-lg font-semibold text-[#e6edf3]">
                General
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateRepo(repo.id, {
                    name: gName.trim().toLowerCase().replace(/\s+/g, '-') || repo.name,
                    description: gDesc.trim(),
                    visibility: gVis,
                  });
                }}
                className="mt-4 max-w-xl space-y-4"
              >
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#e6edf3]">
                    Repository name
                  </label>
                  <input
                    type="text"
                    value={gName}
                    onChange={(e) => setGName(e.target.value)}
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 font-mono text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#e6edf3]">
                    Description
                  </label>
                  <input
                    type="text"
                    value={gDesc}
                    onChange={(e) => setGDesc(e.target.value)}
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#e6edf3]">
                    Visibility
                  </label>
                  <select
                    value={gVis}
                    onChange={(e) => setGVis(e.target.value as Visibility)}
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  >
                    <option value="Private">Private</option>
                    <option value="Public">Public</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="rounded-md bg-[#238636] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
                >
                  Save changes
                </button>
              </form>
            </div>

            {/* Persistence & PWA */}
            <div className="rounded-md border border-[#30363d] bg-[#161b22] p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#e6edf3]">
                Local storage backup & PWA install
              </h3>
              <p className="text-xs text-[#8b949e]">
                All repositories, workflows, runs, runners, audit logs, and encrypted secret ciphertexts are saved in <span className="font-mono text-[#e6edf3]">localStorage</span>.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export backup (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import backup (.json)</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      onImportBackup(typeof reader.result === 'string' ? reader.result : '');
                      if (importInputRef.current) importInputRef.current.value = '';
                    };
                    reader.readAsText(f);
                  }}
                  className="hidden"
                />
                {!isInstalled && (
                  <button
                    type="button"
                    onClick={onInstallApp}
                    className="flex items-center gap-1.5 rounded-md border border-[#58a6ff]/40 bg-[#58a6ff]/10 px-3 py-1.5 text-xs font-medium text-[#58a6ff] hover:bg-[#58a6ff]/20"
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>{canPromptInstall ? 'Install app' : 'Add to Home Screen'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Danger Zone */}
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#e6edf3]">Danger Zone</h3>
              <div className="divide-y divide-[#30363d] rounded-md border border-[#f85149]/50 bg-[#0d1117]">
                <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#e6edf3]">Reset demo data</p>
                    <p className="text-xs text-[#8b949e]">Restore default sample repository, workflow, and offline runner.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResetConfirm(true)}
                    className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-semibold text-[#f85149] hover:bg-[#f85149] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset demo data</span>
                  </button>
                </div>
                <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#e6edf3]">Delete this repository</p>
                    <p className="text-xs text-[#8b949e]">Once deleted, all files and workflow runs for this repo are removed.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteRepoConfirm(true)}
                    className="rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-semibold text-[#f85149] hover:bg-[#f85149] hover:text-white whitespace-nowrap shrink-0"
                  >
                    Delete repository
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ACTIONS SECRETS */}
        {section === 'secrets' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#21262d] pb-3">
              <div>
                <h2 className="text-lg font-semibold text-[#e6edf3]">Actions secrets</h2>
                <p className="mt-0.5 text-xs text-[#8b949e]">
                  Encrypted client-side with Web Crypto (AES-GCM), masked in UI, and auto-redacted as <span className="font-mono text-[#e6edf3]">***</span> in logs.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {vaultInitialized && vaultUnlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setRevealed({});
                      onLockVault();
                    }}
                    className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#d29922] hover:bg-[#30363d]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Lock vault</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAddSecret()}
                  className="flex items-center gap-1.5 rounded-md bg-[#238636] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New repository secret</span>
                </button>
              </div>
            </div>

            {!vaultUnlocked && (
              <VaultUnlockPanel
                initialized={vaultInitialized}
                onCreateVault={onCreateVault}
                onUnlockVault={onUnlockVault}
              />
            )}

            {vaultUnlocked && (
              <div className="flex items-center gap-2 rounded-md border border-[#3fb950]/40 bg-[#3fb950]/10 px-3 py-2 text-xs text-[#3fb950]">
                <Unlock className="h-3.5 w-3.5 shrink-0" />
                <span>Vault unlocked in browser memory. Values are encrypted at rest in localStorage.</span>
              </div>
            )}

            {/* Quick-add Templates */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SECRET_TEMPLATES.map((tpl) => {
                const exists = repoSecrets.some((s) => s.name === tpl.name);
                return (
                  <div
                    key={tpl.name}
                    className="flex items-start justify-between gap-3 rounded-md border border-[#30363d] bg-[#161b22] p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#e6edf3]">
                          {tpl.name}
                        </span>
                        {exists && <span className="text-[11px] text-[#3fb950]">Saved</span>}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#8b949e]">
                        {tpl.helperNote}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddSecret(tpl)}
                      className="shrink-0 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
                    >
                      {exists ? 'Replace' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Repository secrets table */}
            <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
              <div className="border-b border-[#30363d] bg-[#161b22] px-4 py-2.5 text-xs font-semibold text-[#e6edf3]">
                Repository secrets ({repoSecrets.length})
              </div>
              {repoSecrets.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#8b949e]">
                  This repository has no secrets yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#21262d]">
                  {repoSecrets.map((s) => {
                    const shown = revealed[s.id];
                    return (
                      <li
                        key={s.id}
                        className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-[#e6edf3]">
                              {s.name}
                            </span>
                            <span className="text-[11px] text-[#8b949e]">
                              v{s.keyVersion} · Updated {formatRelativeTime(s.updatedAt)}
                            </span>
                          </div>
                          <p className="mt-1 break-all font-mono text-xs text-[#8b949e]">
                            {shown ?? '••••••••••••'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (!vaultUnlocked) {
                                onNotify('Vault locked', 'Unlock vault first.', 'warn');
                                return;
                              }
                              if (shown) {
                                setRevealed((p) => {
                                  const n = { ...p };
                                  delete n[s.id];
                                  return n;
                                });
                              } else {
                                setConfirmReveal(s);
                              }
                            }}
                            className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
                          >
                            {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            <span>{shown ? 'Hide' : 'Reveal'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const val = shown ?? (await onRevealSecret(s));
                              if (val) {
                                const ok = await copyToClipboard(val);
                                if (ok) onNotify('Copied', `${s.name} copied.`);
                              }
                            }}
                            className="rounded-md border border-[#30363d] bg-[#21262d] p-1.5 text-[#8b949e] hover:text-[#e6edf3]"
                            aria-label={`Copy ${s.name}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openUpdateSecret(s)}
                            className="rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteSecretTarget(s)}
                            className="rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#f85149] hover:bg-[#f85149] hover:text-white"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* RUNNERS */}
        {section === 'runners' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#21262d] pb-3">
              <div>
                <h2 className="text-lg font-semibold text-[#e6edf3]">Runners</h2>
                <p className="mt-0.5 text-xs text-[#8b949e]">
                  Self-hosted runners on your own PCs, VPS instances, or Docker hosts connected via Tailscale.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenNewRunner}
                className="flex items-center gap-1.5 rounded-md bg-[#238636] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New self-hosted runner</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
              <div className="border-b border-[#30363d] bg-[#161b22] px-4 py-2.5 text-xs font-semibold text-[#e6edf3]">
                Self-hosted runners ({runners.length})
              </div>
              {runners.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#8b949e]">
                  No self-hosted runners registered.
                </p>
              ) : (
                <ul className="divide-y divide-[#21262d]">
                  {runners.map((r) => {
                    const dotColor =
                      r.status === 'Online'
                        ? 'bg-[#3fb950]'
                        : r.status === 'Idle'
                        ? 'bg-[#d29922]'
                        : 'bg-[#f85149]';
                    const textColor =
                      r.status === 'Online'
                        ? 'text-[#3fb950]'
                        : r.status === 'Idle'
                        ? 'text-[#d29922]'
                        : 'text-[#f85149]';

                    return (
                      <li
                        key={r.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
                            <span className="font-mono text-sm font-semibold text-[#e6edf3]">
                              {r.name}
                            </span>
                            <span className={`text-xs font-medium ${textColor}`}>{r.status}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8b949e]">
                            <span>{r.type} · {r.os} · {r.cpu} · {r.ram}</span>
                            <span>·</span>
                            <span>
                              Tailnet:{' '}
                              <span className="font-mono text-[#58a6ff]">
                                {r.tailscaleIp || 'unpaired'}
                              </span>
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {r.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-[#30363d] bg-[#161b22] px-2 py-0.5 font-mono text-[10px] text-[#8b949e]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setInspectRunner(r);
                              setRScriptTab(r.os === 'Windows' ? 'windows' : r.os === 'Docker' ? 'docker' : 'linux');
                              setNewRunnerOpen(true);
                            }}
                            className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
                          >
                            <Terminal className="h-3.5 w-3.5" />
                            <span>Scripts</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditRunner(r);
                              setEditIp(r.tailscaleIp);
                              setEditStatus(r.status);
                            }}
                            className="rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
                          >
                            Edit IP
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateRunner(r.id, { lastHeartbeat: new Date().toISOString() });
                              onNotify('Heartbeat', `Ping recorded for ${r.name}.`, 'info');
                            }}
                            className="rounded-md border border-[#30363d] bg-[#21262d] p-1.5 text-[#8b949e] hover:text-[#e6edf3]"
                            title="Ping heartbeat"
                          >
                            <Activity className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteRunnerTarget(r)}
                            className="rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#f85149] hover:bg-[#f85149] hover:text-white"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* SECURITY & AUDIT */}
        {section === 'audit' && (
          <div className="space-y-6">
            <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
              <div className="flex items-center justify-between border-b border-[#30363d] bg-[#161b22] px-4 py-2.5">
                <span className="text-xs font-semibold text-[#e6edf3]">Security checklist</span>
                <span className="font-mono text-xs text-[#8b949e] tabular-nums">
                  {securityChecks.filter((c) => c.checked).length}/{securityChecks.length}
                </span>
              </div>
              <ul className="divide-y divide-[#21262d]">
                {securityChecks.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onToggleSecurityCheck(item.id)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#161b22]"
                    >
                      {item.checked ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#3fb950]" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#6e7681]" />
                      )}
                      <div>
                        <p className="text-xs font-semibold text-[#e6edf3]">{item.label}</p>
                        <p className="mt-0.5 text-xs text-[#8b949e]">{item.note}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#30363d] bg-[#161b22] px-4 py-2.5">
                <span className="text-xs font-semibold text-[#e6edf3]">Audit log</span>
                <button
                  type="button"
                  onClick={() => {
                    downloadCSV(
                      'cloudpc-lab-audit-log.csv',
                      ['Timestamp', 'Category', 'Action', 'Target', 'Details'],
                      filteredAudit.map((ev) => [
                        ev.timestamp,
                        ev.category,
                        ev.action,
                        ev.target,
                        ev.details,
                      ])
                    );
                    onNotify('Downloaded', 'Saved cloudpc-lab-audit-log.csv.');
                  }}
                  className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="flex flex-col gap-2 border-b border-[#21262d] bg-[#0d1117] px-4 py-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b949e]" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter audit log..."
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] pl-8 pr-3 py-1 text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
                  />
                </div>
                <select
                  value={auditCat}
                  onChange={(e) => setAuditCat(e.target.value as 'all' | AuditCategory)}
                  className="rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1 text-xs text-[#e6edf3]"
                >
                  <option value="all">All categories</option>
                  <option value="repo">repo</option>
                  <option value="secret">secret</option>
                  <option value="workflow">workflow</option>
                  <option value="runner">runner</option>
                  <option value="vault">vault</option>
                  <option value="system">system</option>
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="border-b border-[#21262d] bg-[#161b22]/60 text-[#8b949e]">
                    <tr>
                      <th className="px-4 py-2 font-medium">Time</th>
                      <th className="px-3 py-2 font-medium">Action</th>
                      <th className="px-3 py-2 font-medium">Target</th>
                      <th className="px-4 py-2 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d]">
                    {filteredAudit.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#161b22]/60">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#8b949e] tabular-nums whitespace-nowrap">
                          {new Date(ev.timestamp).toLocaleDateString()} {formatClockTime(ev.timestamp)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#e6edf3] whitespace-nowrap">
                          {ev.action}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#58a6ff] whitespace-nowrap">
                          {ev.target}
                        </td>
                        <td className="px-4 py-2.5 text-[#8b949e]">{ev.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add / Update Secret Modal */}
      <Modal
        open={secretModalOpen}
        onClose={() => setSecretModalOpen(false)}
        title={editingSecret ? `Update secret: ${editingSecret.name}` : 'New repository secret'}
        subtitle="Encrypted in-browser via Web Crypto API (AES-GCM)."
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSecretModalOpen(false)}
              className="rounded-md border border-[#30363d] bg-[#21262d] px-3.5 py-1.5 text-xs font-medium text-[#e6edf3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="gh-secret-form"
              className="rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
            >
              {editingSecret ? 'Update secret' : 'Add secret'}
            </button>
          </>
        }
      >
        <form id="gh-secret-form" onSubmit={submitSecret} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Name</label>
            <input
              type="text"
              required
              disabled={Boolean(editingSecret)}
              value={sName}
              onChange={(e) => setSName(e.target.value.toUpperCase())}
              placeholder="TAILSCALE_AUTH_KEY"
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 font-mono text-xs text-[#e6edf3] disabled:opacity-50 focus:border-[#58a6ff] focus:outline-none"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-[#e6edf3]">Secret</label>
              <button
                type="button"
                onClick={() => {
                  setSValue(generateSecureToken('cpr_', 24));
                  setSShowVal(true);
                }}
                className="text-xs text-[#58a6ff] hover:underline"
              >
                Generate token
              </button>
            </div>
            <div className="relative">
              <input
                type={sShowVal ? 'text' : 'password'}
                required
                value={sValue}
                onChange={(e) => setSValue(e.target.value)}
                placeholder="Enter secret value..."
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 pr-9 font-mono text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSShowVal((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-[#e6edf3]"
              >
                {sShowVal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Note (optional)</label>
            <input
              type="text"
              value={sDesc}
              onChange={(e) => setSDesc(e.target.value)}
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>
        </form>
      </Modal>

      {/* New Self-Hosted Runner / Scripts Modal */}
      <Modal
        open={newRunnerOpen}
        onClose={() => {
          setNewRunnerOpen(false);
          setInspectRunner(null);
        }}
        title={inspectRunner ? `Self-hosted runner · ${inspectRunner.name}` : 'New self-hosted runner'}
        subtitle="Generate a registration token and copyable/downloadable setup scripts for your own machine."
        maxWidth="2xl"
        footer={
          inspectRunner || rCreated ? (
            <button
              type="button"
              onClick={() => {
                setNewRunnerOpen(false);
                setInspectRunner(null);
              }}
              className="rounded-md bg-[#238636] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setNewRunnerOpen(false)}
                className="rounded-md border border-[#30363d] bg-[#21262d] px-3.5 py-1.5 text-xs text-[#e6edf3]"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="gh-runner-form"
                className="rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
              >
                Register & generate scripts
              </button>
            </>
          )
        }
      >
        {!inspectRunner && !rCreated ? (
          <form id="gh-runner-form" onSubmit={handleSubmitRunner} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Runner name</label>
                <input
                  type="text"
                  required
                  value={rName}
                  onChange={(e) => setRName(e.target.value)}
                  placeholder="home-pc-win11"
                  className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 font-mono text-xs text-[#e6edf3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Machine type</label>
                <select
                  value={rType}
                  onChange={(e) => setRType(e.target.value as RunnerType)}
                  className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
                >
                  <option value="VPS">VPS</option>
                  <option value="Home PC">Home PC</option>
                  <option value="Cloud VM">Cloud VM</option>
                  <option value="Local Docker Host">Local Docker Host</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#e6edf3]">OS</label>
                <select
                  value={rOS}
                  onChange={(e) => setROS(e.target.value as RunnerOS)}
                  className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
                >
                  <option value="Linux">Linux</option>
                  <option value="Windows">Windows</option>
                  <option value="macOS">macOS</option>
                  <option value="Docker">Docker</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#e6edf3]">CPU</label>
                <input
                  type="text"
                  value={rCpu}
                  onChange={(e) => setRCpu(e.target.value)}
                  className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#e6edf3]">RAM</label>
                <input
                  type="text"
                  value={rRam}
                  onChange={(e) => setRRam(e.target.value)}
                  className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
                />
              </div>
            </div>

            <div className="rounded-md border border-[#30363d] bg-[#0d1117] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8b949e]">Registration token</span>
                <button
                  type="button"
                  onClick={() => setRToken(generateSecureToken('cpr_', 24))}
                  className="flex items-center gap-1 text-xs text-[#58a6ff] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Regenerate</span>
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-[#e6edf3]">{rToken}</p>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="rounded-md border border-[#30363d] bg-[#0d1117] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#8b949e]">Runner registration token</span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(scriptToken);
                    if (ok) {
                      setTokenCopied(true);
                      onNotify('Copied', 'Registration token copied.');
                      window.setTimeout(() => setTokenCopied(false), 1800);
                    }
                  }}
                  className="flex items-center gap-1 text-xs text-[#58a6ff] hover:underline"
                >
                  {tokenCopied ? <Check className="h-3.5 w-3.5 text-[#3fb950]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{tokenCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-[#e6edf3]">{scriptToken}</p>
            </div>

            <div className="flex gap-1 border-b border-[#30363d]">
              {(
                [
                  { id: 'linux', label: 'Linux (start-runner.sh)' },
                  { id: 'windows', label: 'Windows (start-runner.ps1)' },
                  { id: 'docker', label: 'Docker (docker-compose.yml)' },
                ] as { id: RunnerScriptTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRScriptTab(t.id)}
                  className={`border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    rScriptTab === t.id
                      ? 'border-[#f78166] text-[#e6edf3]'
                      : 'border-transparent text-[#8b949e] hover:text-[#e6edf3]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {rScriptTab === 'linux' && (
              <CodeBlock
                code={generateLinuxScript({ name: scriptRunnerName, tags: scriptRunnerTags }, scriptToken)}
                filename="start-runner.sh"
                maxHeightClass="max-h-72"
                onNotify={onNotify}
              />
            )}
            {rScriptTab === 'windows' && (
              <CodeBlock
                code={generateWindowsScript({ name: scriptRunnerName, tags: scriptRunnerTags }, scriptToken)}
                filename="start-runner.ps1"
                maxHeightClass="max-h-72"
                onNotify={onNotify}
              />
            )}
            {rScriptTab === 'docker' && (
              <CodeBlock
                code={generateDockerCompose({ name: scriptRunnerName, tags: scriptRunnerTags }, scriptToken)}
                filename="docker-compose.yml"
                maxHeightClass="max-h-72"
                onNotify={onNotify}
              />
            )}
          </div>
        )}
      </Modal>

      {/* Edit Runner IP / Status Modal */}
      <Modal
        open={Boolean(editRunner)}
        onClose={() => setEditRunner(null)}
        title={`Edit runner · ${editRunner?.name || ''}`}
        maxWidth="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditRunner(null)}
              className="rounded-md border border-[#30363d] bg-[#21262d] px-3.5 py-1.5 text-xs text-[#e6edf3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="gh-edit-runner-form"
              className="rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Save
            </button>
          </>
        }
      >
        <form
          id="gh-edit-runner-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editRunner) return;
            onUpdateRunner(editRunner.id, {
              tailscaleIp: editIp.trim(),
              status: editStatus,
              lastHeartbeat: new Date().toISOString(),
            });
            setEditRunner(null);
          }}
          className="space-y-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Tailscale IPv4</label>
            <input
              type="text"
              value={editIp}
              onChange={(e) => setEditIp(e.target.value)}
              placeholder="100.64.x.y"
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 font-mono text-xs text-[#58a6ff]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as RunnerStatus)}
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
            >
              <option value="Online">Online</option>
              <option value="Idle">Idle</option>
              <option value="Offline">Offline</option>
            </select>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmReveal)}
        onClose={() => setConfirmReveal(null)}
        title="Reveal secret value"
        description={`Decrypt and show "${confirmReveal?.name}" on screen?`}
        confirmLabel="Reveal"
        destructive={false}
        onConfirm={async () => {
          if (confirmReveal) {
            const val = await onRevealSecret(confirmReveal);
            if (val !== null) {
              setRevealed((p) => ({ ...p, [confirmReveal.id]: val }));
            }
          }
        }}
      />
      <ConfirmModal
        open={Boolean(deleteSecretTarget)}
        onClose={() => setDeleteSecretTarget(null)}
        title="Remove secret"
        description={`Permanently delete "${deleteSecretTarget?.name}" from Actions secrets?`}
        confirmLabel="Remove"
        onConfirm={() => {
          if (deleteSecretTarget) onDeleteSecret(deleteSecretTarget.id);
        }}
      />
      <ConfirmModal
        open={Boolean(deleteRunnerTarget)}
        onClose={() => setDeleteRunnerTarget(null)}
        title="Remove runner"
        description={`Remove "${deleteRunnerTarget?.name}" from your self-hosted runners?`}
        confirmLabel="Remove"
        onConfirm={() => {
          if (deleteRunnerTarget) onDeleteRunner(deleteRunnerTarget.id);
        }}
      />
      <ConfirmModal
        open={deleteRepoConfirm}
        onClose={() => setDeleteRepoConfirm(false)}
        title="Delete repository"
        description={`Permanently delete "${repo.owner}/${repo.name}" and its workflows?`}
        confirmLabel="Delete repository"
        onConfirm={() => onDeleteRepo(repo.id)}
      />
      <ConfirmModal
        open={resetConfirm}
        onClose={() => setResetConfirm(false)}
        title="Reset demo data"
        description="Restore the initial CloudPC Lab sample repository, workflow, runner, and audit log?"
        confirmLabel="Reset everything"
        onConfirm={onResetDemoData}
      />
    </div>
  );
}
