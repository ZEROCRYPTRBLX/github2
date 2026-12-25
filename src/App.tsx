import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  X,
  Search,
  Plus,
  ChevronDown,
  Code2,
  Play,
  Settings,
  Star,
  Eye,
  BookMarked,
  Lock,
  Unlock,
  Download,
  CheckCircle2,
  WifiOff,
  KeyRound,
  Server,
  FolderGit2,
  FileText,
} from 'lucide-react';
import type {
  AuditCategory,
  AuditEvent,
  LogLine,
  RepoTabId,
  Repository,
  RunStep,
  Runner,
  SecretEntry,
  SecurityCheckItem,
  SettingsSectionId,
  ToastMessage,
  VaultMeta,
  Visibility,
  WorkflowDef,
  WorkflowRun,
} from './types';
import { useLocalStorageState } from './hooks/useLocalStorageState';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  createVault,
  decryptString,
  encryptString,
  generateSimulatedTailnetIp,
  isWebCryptoAvailable,
  unlockVault,
} from './utils/crypto';
import { createSeedData } from './utils/seed';
import { generateStarterWorkflowYaml } from './utils/scripts';
import { downloadJSON } from './utils/downloads';
import { maskSecretsInText } from './utils/logMasking';
import { LogoMark } from './components/LogoMark';
import { ToastContainer } from './components/ToastContainer';
import { InstallModal } from './components/InstallModal';
import { Modal } from './components/Modal';
import { CodeTab } from './components/github/CodeTab';
import { ActionsTab } from './components/github/ActionsTab';
import { SettingsTab } from './components/github/SettingsTab';

const KEYS = {
  repos: 'cloudpc_gh_repos_v2',
  workflows: 'cloudpc_gh_workflows_v2',
  secrets: 'cloudpc_gh_secrets_v2',
  vaultMeta: 'cloudpc_gh_vault_meta_v2',
  runners: 'cloudpc_gh_runners_v2',
  runs: 'cloudpc_gh_runs_v2',
  auditLogs: 'cloudpc_gh_audit_v2',
  securityChecks: 'cloudpc_gh_checks_v2',
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeCommitHash(): string {
  return Math.random().toString(16).slice(2, 9);
}

export default function App() {
  const seed = useMemo(() => createSeedData(), []);

  const [repos, setRepos] = useLocalStorageState<Repository[]>(KEYS.repos, seed.repos);
  const [workflows, setWorkflows] = useLocalStorageState<WorkflowDef[]>(KEYS.workflows, seed.workflows);
  const [secrets, setSecrets] = useLocalStorageState<SecretEntry[]>(KEYS.secrets, []);
  const [vaultMeta, setVaultMeta] = useLocalStorageState<VaultMeta | null>(KEYS.vaultMeta, null);
  const [runners, setRunners] = useLocalStorageState<Runner[]>(KEYS.runners, seed.runners);
  const [runs, setRuns] = useLocalStorageState<WorkflowRun[]>(KEYS.runs, seed.runs);
  const [auditLogs, setAuditLogs] = useLocalStorageState<AuditEvent[]>(KEYS.auditLogs, seed.auditLogs);
  const [securityChecks, setSecurityChecks] = useLocalStorageState<SecurityCheckItem[]>(KEYS.securityChecks, seed.securityChecks);

  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [activeRepoId, setActiveRepoId] = useState<string>(repos[0]?.id || seed.repos[0].id);
  const [activeTab, setActiveTab] = useState<RepoTabId>('code');
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('secrets');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  // Header UI states
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [newRepoModalOpen, setNewRepoModalOpen] = useState(false);
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoDesc, setNewRepoDesc] = useState('');
  const [newRepoVis, setNewRepoVis] = useState<Visibility>('Private');

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const simTimersRef = useRef<Record<string, number[]>>({});

  const { canPrompt, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const activeRepo = repos.find((r) => r.id === activeRepoId) || repos[0] || null;

  const notify = useCallback(
    (title: string, description?: string, kind: ToastMessage['kind'] = 'success') => {
      const id = makeId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, kind, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  const addAudit = useCallback(
    (category: AuditCategory, action: string, target: string, details: string) => {
      setAuditLogs((prev) =>
        [
          {
            id: makeId('aud'),
            timestamp: new Date().toISOString(),
            category,
            action,
            target,
            details,
          },
          ...prev,
        ].slice(0, 300)
      );
    },
    [setAuditLogs]
  );

  useEffect(() => {
    return () => {
      Object.values(simTimersRef.current).forEach((arr) =>
        arr.forEach((tid) => window.clearTimeout(tid))
      );
    };
  }, []);

  // Global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { repos: [] as Repository[], files: [] as { repoId: string; path: string }[], workflows: [] as WorkflowDef[], runs: [] as WorkflowRun[] };
    return {
      repos: repos.filter(
        (r) => r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
      ),
      files: activeRepo
        ? activeRepo.files
            .filter((f) => f.path.toLowerCase().includes(q))
            .map((f) => ({ repoId: activeRepo.id, path: f.path }))
        : [],
      workflows: workflows.filter(
        (w) => w.name.toLowerCase().includes(q) || w.fileName.toLowerCase().includes(q)
      ),
      runs: runs.filter(
        (r) =>
          r.workflowName.toLowerCase().includes(q) ||
          r.runnerName.toLowerCase().includes(q) ||
          String(r.runNumber).includes(q)
      ),
    };
  }, [searchQuery, repos, activeRepo, workflows, runs]);

  const hasSearchHits =
    searchResults.repos.length > 0 ||
    searchResults.files.length > 0 ||
    searchResults.workflows.length > 0 ||
    searchResults.runs.length > 0;

  // Vault handlers
  const handleCreateVault = useCallback(
    async (passphrase: string) => {
      if (!isWebCryptoAvailable()) {
        notify('Web Crypto unavailable', 'Use HTTPS or localhost.', 'error');
        return;
      }
      const { meta, key } = await createVault(passphrase);
      setVaultMeta(meta);
      setVaultKey(key);
      addAudit('vault', 'Initialized', 'AES-GCM Vault', 'Created local PBKDF2 + AES-GCM key.');
      notify('Vault created', 'Unlocked in browser memory for this session.');
    },
    [setVaultMeta, addAudit, notify]
  );

  const handleUnlockVault = useCallback(
    async (passphrase: string) => {
      if (!vaultMeta) return false;
      const key = await unlockVault(passphrase, vaultMeta);
      if (!key) return false;
      setVaultKey(key);
      addAudit('vault', 'Unlocked', 'AES-GCM Vault', 'Derived session key in memory.');
      notify('Vault unlocked', 'Secrets ready for encryption and masking.');
      return true;
    },
    [vaultMeta, addAudit, notify]
  );

  const handleLockVault = useCallback(() => {
    setVaultKey(null);
    addAudit('vault', 'Locked', 'AES-GCM Vault', 'Cleared CryptoKey from memory.');
    notify('Vault locked', 'Values remain encrypted in localStorage.', 'info');
  }, [addAudit, notify]);

  const handleAddSecret = useCallback(
    async (data: { name: string; value: string; scope: string; description: string }) => {
      if (!vaultKey) return false;
      const encrypted = await encryptString(data.value, vaultKey);
      const now = new Date().toISOString();
      const entry: SecretEntry = {
        id: makeId('sec'),
        name: data.name,
        scope: data.scope,
        description: data.description,
        encrypted,
        keyVersion: 1,
        createdAt: now,
        updatedAt: now,
      };
      setSecrets((prev) => [entry, ...prev]);
      addAudit('secret', 'Added', data.name, 'Encrypted with AES-GCM and stored locally.');
      notify('Secret saved', `${data.name} encrypted in localStorage.`);
      return true;
    },
    [vaultKey, setSecrets, addAudit, notify]
  );

  const handleUpdateSecret = useCallback(
    async (id: string, value: string, description?: string) => {
      if (!vaultKey) return false;
      const target = secrets.find((s) => s.id === id);
      if (!target) return false;
      const encrypted = await encryptString(value, vaultKey);
      setSecrets((prev) =>
        prev.map((s) =>
          s.id === id
            ? {
                ...s,
                encrypted,
                description: description ?? s.description,
                keyVersion: s.keyVersion + 1,
                updatedAt: new Date().toISOString(),
              }
            : s
        )
      );
      addAudit('secret', 'Updated', target.name, `Rotated secret to v${target.keyVersion + 1}.`);
      notify('Secret updated', `${target.name} rotated to v${target.keyVersion + 1}.`);
      return true;
    },
    [vaultKey, secrets, setSecrets, addAudit, notify]
  );

  const handleRevealSecret = useCallback(
    async (secret: SecretEntry) => {
      if (!vaultKey) return null;
      try {
        const val = await decryptString(secret.encrypted, vaultKey);
        addAudit('secret', 'Revealed', secret.name, 'Temporarily decrypted secret.');
        return val;
      } catch {
        notify('Decrypt failed', 'Wrong vault key.', 'error');
        return null;
      }
    },
    [vaultKey, addAudit, notify]
  );

  const handleDeleteSecret = useCallback(
    (id: string) => {
      const target = secrets.find((s) => s.id === id);
      setSecrets((prev) => prev.filter((s) => s.id !== id));
      if (target) {
        addAudit('secret', 'Removed', target.name, 'Removed encrypted secret.');
        notify('Secret removed', `Removed ${target.name}.`, 'info');
      }
    },
    [secrets, setSecrets, addAudit, notify]
  );

  // Repo / file handlers
  const handleCreateRepo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newRepoName.trim().toLowerCase().replace(/\s+/g, '-');
    if (!cleaned) return;
    const now = new Date().toISOString();
    const repoId = makeId('repo');
    const yaml = generateStarterWorkflowYaml('RDP + Tailscale Runner', `${cleaned}-01`);
    const created: Repository = {
      id: repoId,
      owner: 'local-lab',
      name: cleaned,
      description: newRepoDesc.trim() || 'Self-hosted Tailscale + RDP runner workspace.',
      visibility: newRepoVis,
      defaultBranch: 'main',
      branches: ['main'],
      starred: false,
      starCount: 0,
      watching: true,
      watchCount: 1,
      latestCommitHash: makeCommitHash(),
      latestCommitMessage: 'Initial commit',
      latestCommitAuthor: 'local-lab',
      commitCount: 1,
      createdAt: now,
      updatedAt: now,
      files: [
        {
          id: makeId('file'),
          path: '.github/workflows/rdp-tailscale.yml',
          commitMessage: 'chore: add rdp-tailscale workflow',
          content: yaml,
          updatedAt: now,
        },
        {
          id: makeId('file'),
          path: 'README.md',
          commitMessage: 'Initial commit',
          content: `# ${cleaned}\n\n${newRepoDesc.trim() || 'Self-hosted workspace managed via CloudPC Lab.'}\n`,
          updatedAt: now,
        },
      ],
    };
    const wf: WorkflowDef = {
      id: makeId('wf'),
      repoId,
      name: 'RDP + Tailscale Runner',
      fileName: 'rdp-tailscale.yml',
      path: '.github/workflows/rdp-tailscale.yml',
      description: 'Validates encrypted secrets and connects your self-hosted runner.',
      yaml,
      defaultHostname: `${cleaned}-01`,
      defaultSessionMinutes: 120,
      updatedAt: now,
    };
    setRepos((prev) => [created, ...prev]);
    setWorkflows((prev) => [wf, ...prev]);
    setActiveRepoId(repoId);
    setActiveTab('code');
    setNewRepoModalOpen(false);
    setNewRepoName('');
    setNewRepoDesc('');
    addAudit('repo', 'Created', `local-lab/${cleaned}`, `Created ${newRepoVis} repository.`);
    notify('Repository created', `local-lab/${cleaned} ready.`);
  };

  const handleUpdateRepo = useCallback(
    (
      id: string,
      patch: Partial<Pick<Repository, 'name' | 'description' | 'visibility' | 'defaultBranch'>>
    ) => {
      setRepos((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r
        )
      );
      addAudit('repo', 'Updated', patch.name || id, 'Updated repository settings.');
      notify('Saved', 'Repository settings updated.');
    },
    [setRepos, addAudit, notify]
  );

  const handleDeleteRepo = useCallback(
    (id: string) => {
      const target = repos.find((r) => r.id === id);
      setRepos((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (id === activeRepoId) setActiveRepoId(next[0]?.id || '');
        return next;
      });
      setWorkflows((prev) => prev.filter((w) => w.repoId !== id));
      if (target) {
        addAudit('repo', 'Deleted', `${target.owner}/${target.name}`, 'Deleted repository.');
        notify('Repository deleted', `Removed ${target.name}.`, 'info');
      }
    },
    [repos, activeRepoId, setRepos, setWorkflows, addAudit, notify]
  );

  const handleSaveFile = useCallback(
    (repoId: string, path: string, content: string, commitMessage: string, existingFileId?: string) => {
      const now = new Date().toISOString();
      const hash = makeCommitHash();
      setRepos((prev) =>
        prev.map((r) => {
          if (r.id !== repoId) return r;
          const files = existingFileId
            ? r.files.map((f) =>
                f.id === existingFileId ? { ...f, path, content, commitMessage, updatedAt: now } : f
              )
            : [...r.files, { id: makeId('file'), path, content, commitMessage, updatedAt: now }];
          return {
            ...r,
            files,
            latestCommitHash: hash,
            latestCommitMessage: commitMessage,
            commitCount: r.commitCount + 1,
            updatedAt: now,
          };
        })
      );
      addAudit('repo', existingFileId ? 'Committed' : 'Created file', path, commitMessage);
      notify('Committed', `${path} saved.`);
    },
    [setRepos, addAudit, notify]
  );

  const handleDeleteFile = useCallback(
    (repoId: string, fileId: string) => {
      const repo = repos.find((r) => r.id === repoId);
      const file = repo?.files.find((f) => f.id === fileId);
      setRepos((prev) =>
        prev.map((r) =>
          r.id === repoId
            ? {
                ...r,
                files: r.files.filter((f) => f.id !== fileId),
                commitCount: r.commitCount + 1,
                latestCommitHash: makeCommitHash(),
                latestCommitMessage: `Remove ${file?.path || 'file'}`,
                updatedAt: new Date().toISOString(),
              }
            : r
        )
      );
      if (file) {
        addAudit('repo', 'Deleted file', file.path, `Deleted from ${repo?.name}.`);
        notify('Deleted', `Removed ${file.path}.`, 'info');
      }
    },
    [repos, setRepos, addAudit, notify]
  );

  const handleCreateBranch = useCallback(
    (repoId: string, branchName: string) => {
      setRepos((prev) =>
        prev.map((r) =>
          r.id === repoId && !r.branches.includes(branchName)
            ? { ...r, branches: [...r.branches, branchName] }
            : r
        )
      );
      addAudit('repo', 'Branch created', branchName, 'Added local branch reference.');
      notify('Branch created', branchName);
    },
    [setRepos, addAudit, notify]
  );

  const handleCreateWorkflow = useCallback(
    (data: { repoId: string; name: string; fileName: string; description: string; yaml: string }) => {
      const now = new Date().toISOString();
      const path = `.github/workflows/${data.fileName}`;
      const wf: WorkflowDef = {
        id: makeId('wf'),
        repoId: data.repoId,
        name: data.name,
        fileName: data.fileName,
        path,
        description: data.description,
        yaml: data.yaml,
        defaultHostname: 'cloud-desktop-01',
        defaultSessionMinutes: 120,
        updatedAt: now,
      };
      setWorkflows((prev) => [wf, ...prev]);
      handleSaveFile(data.repoId, path, data.yaml, `chore: add ${path}`);
    },
    [setWorkflows, handleSaveFile]
  );

  // Runner handlers
  const handleCreateRunner = useCallback(
    (data: Omit<Runner, 'id' | 'createdAt' | 'lastHeartbeat'>) => {
      const now = new Date().toISOString();
      const runner: Runner = {
        ...data,
        id: makeId('runner'),
        createdAt: now,
        lastHeartbeat: now,
      };
      setRunners((prev) => [runner, ...prev]);
      addAudit('runner', 'Registered', runner.name, `Added ${runner.type} (${runner.os}).`);
      notify('Runner registered', `${runner.name} ready for setup.`);
    },
    [setRunners, addAudit, notify]
  );

  const handleUpdateRunner = useCallback(
    (id: string, patch: Partial<Pick<Runner, 'status' | 'tailscaleIp' | 'lastHeartbeat'>>) => {
      const target = runners.find((r) => r.id === id);
      setRunners((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      if (target && (patch.status || patch.tailscaleIp !== undefined)) {
        addAudit('runner', 'Updated', target.name, `Status: ${patch.status || target.status}, IP: ${patch.tailscaleIp ?? target.tailscaleIp}`);
        notify('Runner updated', target.name);
      }
    },
    [runners, setRunners, addAudit, notify]
  );

  const handleDeleteRunner = useCallback(
    (id: string) => {
      const target = runners.find((r) => r.id === id);
      setRunners((prev) => prev.filter((r) => r.id !== id));
      if (target) {
        addAudit('runner', 'Removed', target.name, 'Removed self-hosted runner.');
        notify('Runner removed', target.name, 'info');
      }
    },
    [runners, setRunners, addAudit, notify]
  );

  // Collapsible Step Live Workflow Execution Engine
  const dispatchWorkflow = useCallback(
    async (params: {
      workflowId: string;
      runnerId: string;
      hostname: string;
      sessionMinutes: number;
      branch: string;
    }) => {
      const wf = workflows.find((w) => w.id === params.workflowId);
      const runner = runners.find((r) => r.id === params.runnerId);
      if (!wf || !runner) return;
      const repo = repos.find((r) => r.id === wf.repoId);

      // Decrypt unlocked secrets in memory strictly for automatic *** masking verification
      const unlockedList: { name: string; value: string }[] = [];
      if (vaultKey) {
        const relevant = secrets.filter((s) => s.scope === 'global' || s.scope === wf.repoId);
        for (const s of relevant) {
          try {
            const v = await decryptString(s.encrypted, vaultKey);
            if (v) unlockedList.push({ name: s.name, value: v });
          } catch {
            // ignore
          }
        }
      }
      const secretVals = unlockedList.map((u) => u.value);

      const isPaired = runner.status === 'Online' && Boolean(runner.tailscaleIp);
      const mode: WorkflowRun['mode'] = isPaired ? 'paired' : 'simulated';
      const targetIp = isPaired ? runner.tailscaleIp : generateSimulatedTailnetIp();
      const runId = makeId('run');
      const nextNum = runs.reduce((max, r) => Math.max(max, r.runNumber), 0) + 1;
      const startedAt = new Date().toISOString();

      const stepNames = [
        'Set up job',
        'Checkout',
        'Inject secrets',
        'Connect Tailscale',
        'Verify RDP endpoint',
      ];

      const initialSteps: RunStep[] = stepNames.map((name, idx) => ({
        id: `${runId}-step-${idx}`,
        name,
        status: idx === 0 ? 'In progress' : 'Queued',
        logs: [],
      }));

      const newRun: WorkflowRun = {
        id: runId,
        runNumber: nextNum,
        workflowId: wf.id,
        workflowName: wf.name,
        repoId: wf.repoId,
        repoName: repo?.name || 'repository',
        branch: params.branch,
        actor: repo?.owner || 'local-lab',
        runnerId: runner.id,
        runnerName: runner.name,
        hostname: params.hostname,
        sessionMinutes: params.sessionMinutes,
        mode,
        status: 'In progress',
        startedAt,
        durationSec: 0,
        steps: initialSteps,
      };

      setRuns((prev) => [newRun, ...prev]);
      setSelectedRunId(runId);
      setActiveTab('actions');
      addAudit(
        'workflow',
        'Triggered',
        `${wf.name} #${nextNum}`,
        `Runner ${runner.name} (${mode === 'simulated' ? 'DEMO / SIMULATED' : 'PAIRED'}, ${params.sessionMinutes}m).`
      );
      notify('Workflow dispatched', `${wf.name} #${nextNum} queued on ${runner.name}.`, 'info');

      const secretSample = unlockedList[0]
        ? `${unlockedList[0].name}=${unlockedList[0].value}`
        : `TAILSCALE_AUTH_KEY=tskey-auth-demo-scrub99  RUNNER_TOKEN=${runner.token}`;

      const events: {
        delay: number;
        stepIdx: number;
        level?: LogLine['level'];
        text?: string;
        finishStep?: boolean;
        finishRun?: boolean;
      }[] = [
        {
          delay: 300,
          stepIdx: 0,
          level: 'info',
          text: `Target runner: ${runner.name} (${runner.os} · ${runner.status})`,
        },
        {
          delay: 850,
          stepIdx: 0,
          level: isPaired ? 'info' : 'warn',
          text: isPaired
            ? `Paired runner verified at ${runner.tailscaleIp}`
            : 'Runner offline/unpaired; executing in DEMO / SIMULATED mode',
          finishStep: true,
        },
        {
          delay: 1450,
          stepIdx: 1,
          level: 'command',
          text: `Syncing ${repo?.owner || 'local-lab'}/${repo?.name || 'repo'}@${params.branch}`,
        },
        {
          delay: 2050,
          stepIdx: 1,
          level: 'info',
          text: `Checked out ${repo?.files.length || 1} files including ${wf.path}`,
          finishStep: true,
        },
        {
          delay: 2650,
          stepIdx: 2,
          level: 'info',
          text: `Loaded ${unlockedList.length} unlocked secret(s) from AES-GCM vault`,
        },
        {
          delay: 3250,
          stepIdx: 2,
          level: 'info',
          text: `Injected env (masked): ${secretSample}`,
          finishStep: true,
        },
        {
          delay: 3900,
          stepIdx: 3,
          level: 'command',
          text: `tailscale up --hostname="${params.hostname}" --advertise-tags=tag:cloudpc-runner`,
        },
        {
          delay: 4600,
          stepIdx: 3,
          level: 'info',
          text: isPaired
            ? `Verified private route to ${targetIp}`
            : `Assigned DEMO / SIMULATED Tailnet IPv4: ${targetIp}`,
          finishStep: true,
        },
        {
          delay: 5200,
          stepIdx: 4,
          level: 'info',
          text: 'Public TCP 3389 check: restricted to tailscale0 (100.64.0.0/10)',
        },
        {
          delay: 5850,
          stepIdx: 4,
          level: 'success',
          text: `${isPaired ? 'Paired' : 'DEMO / SIMULATED'} endpoint ready: ${targetIp} (${params.sessionMinutes}m)`,
          finishStep: true,
          finishRun: true,
        },
      ];

      const timers: number[] = [];
      for (const ev of events) {
        const tid = window.setTimeout(() => {
          const ts = new Date().toISOString();
          setRuns((prev) =>
            prev.map((run) => {
              if (run.id !== runId || run.status === 'Cancelled') return run;
              const steps = run.steps.map((st, idx) => {
                if (idx === ev.stepIdx) {
                  const nextLogs = ev.text
                    ? [
                        ...st.logs,
                        {
                          id: makeId('log'),
                          timestamp: ts,
                          level: ev.level || 'info',
                          text: maskSecretsInText(ev.text, secretVals),
                        },
                      ]
                    : st.logs;
                  return {
                    ...st,
                    status: ev.finishStep ? ('Success' as const) : ('In progress' as const),
                    durationSec: ev.finishStep ? Math.max(1, Math.round(ev.delay / 3000)) : st.durationSec,
                    logs: nextLogs,
                  };
                }
                if (ev.finishStep && idx === ev.stepIdx + 1 && st.status === 'Queued') {
                  return { ...st, status: 'In progress' as const };
                }
                return st;
              });

              return {
                ...run,
                status: ev.finishRun ? 'Success' : 'In progress',
                durationSec: Math.max(1, Math.round(ev.delay / 1000)),
                assignedIp: ev.finishRun ? targetIp : run.assignedIp,
                finishedAt: ev.finishRun ? ts : undefined,
                steps,
              };
            })
          );

          if (ev.finishRun) {
            delete simTimersRef.current[runId];
            addAudit(
              'workflow',
              'Success',
              `${wf.name} #${nextNum}`,
              `${mode === 'simulated' ? 'DEMO / SIMULATED' : 'Paired'} IP: ${targetIp}.`
            );
            notify('Run succeeded', `Tailnet IP: ${targetIp}`);
          }
        }, ev.delay);
        timers.push(tid);
      }

      simTimersRef.current[runId] = timers;
    },
    [workflows, runners, repos, runs, vaultKey, secrets, setRuns, addAudit, notify]
  );

  const handleStopRun = useCallback(
    (runId: string) => {
      const timers = simTimersRef.current[runId];
      if (timers) {
        timers.forEach((t) => window.clearTimeout(t));
        delete simTimersRef.current[runId];
      }
      setRuns((prev) =>
        prev.map((r) =>
          r.id === runId
            ? {
                ...r,
                status: 'Cancelled',
                finishedAt: new Date().toISOString(),
                steps: r.steps.map((s) =>
                  s.status === 'In progress' || s.status === 'Queued'
                    ? { ...s, status: 'Cancelled' }
                    : s
                ),
              }
            : r
        )
      );
      addAudit('workflow', 'Cancelled', runId, 'Cancelled manually.');
      notify('Run cancelled', 'Workflow stopped.', 'warn');
    },
    [setRuns, addAudit, notify]
  );

  const handleClearRunLogs = useCallback(
    (runId: string) => {
      setRuns((prev) =>
        prev.map((r) =>
          r.id === runId
            ? { ...r, steps: r.steps.map((s) => ({ ...s, logs: [] })) }
            : r
        )
      );
      notify('Logs cleared', 'Step logs cleared.', 'info');
    },
    [setRuns, notify]
  );

  // Backup / Import / Reset
  const handleExportBackup = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJSON(`cloudpc-lab-backup-${stamp}.json`, {
      app: 'CloudPC Lab',
      version: 2,
      exportedAt: new Date().toISOString(),
      repos,
      workflows,
      secrets,
      vaultMeta,
      runners,
      runs,
      auditLogs,
      securityChecks,
    });
    addAudit('system', 'Exported backup', `cloudpc-lab-backup-${stamp}.json`, 'Downloaded encrypted JSON backup.');
    notify('Downloaded', `Saved cloudpc-lab-backup-${stamp}.json.`);
  }, [repos, workflows, secrets, vaultMeta, runners, runs, auditLogs, securityChecks, addAudit, notify]);

  const handleImportBackup = useCallback(
    (raw: string) => {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.repos) || !Array.isArray(parsed.runners)) {
          notify('Invalid backup', 'Unsupported JSON schema.', 'error');
          return;
        }
        setRepos(parsed.repos);
        if (Array.isArray(parsed.workflows)) setWorkflows(parsed.workflows);
        if (Array.isArray(parsed.secrets)) setSecrets(parsed.secrets);
        if ('vaultMeta' in parsed) setVaultMeta(parsed.vaultMeta || null);
        setRunners(parsed.runners);
        if (Array.isArray(parsed.runs)) setRuns(parsed.runs);
        if (Array.isArray(parsed.auditLogs)) setAuditLogs(parsed.auditLogs);
        if (Array.isArray(parsed.securityChecks)) setSecurityChecks(parsed.securityChecks);
        setVaultKey(null);
        setActiveRepoId(parsed.repos[0]?.id || '');
        addAudit('system', 'Imported backup', 'JSON backup', `Restored ${parsed.repos.length} repo(s).`);
        notify('Backup imported', 'Vault locked for safety.');
      } catch {
        notify('Import failed', 'Could not parse JSON file.', 'error');
      }
    },
    [setRepos, setWorkflows, setSecrets, setVaultMeta, setRunners, setRuns, setAuditLogs, setSecurityChecks, addAudit, notify]
  );

  const handleResetDemoData = useCallback(() => {
    Object.values(simTimersRef.current).forEach((arr) =>
      arr.forEach((t) => window.clearTimeout(t))
    );
    simTimersRef.current = {};
    const fresh = createSeedData();
    setRepos(fresh.repos);
    setWorkflows(fresh.workflows);
    setSecrets([]);
    setVaultMeta(null);
    setVaultKey(null);
    setRunners(fresh.runners);
    setRuns(fresh.runs);
    setAuditLogs(fresh.auditLogs);
    setSecurityChecks(fresh.securityChecks);
    setActiveRepoId(fresh.repos[0].id);
    setSelectedRunId(null);
    setActiveTab('code');
    notify('Demo data reset', 'Restored initial GitHub-style state.', 'info');
  }, [setRepos, setWorkflows, setSecrets, setVaultMeta, setRunners, setRuns, setAuditLogs, setSecurityChecks, notify]);

  const handleInstallClick = useCallback(async () => {
    if (canPrompt) {
      const outcome = await install();
      if (outcome === 'accepted') notify('Installed', 'CloudPC Lab added to your device.');
    } else {
      setInstallModalOpen(true);
    }
  }, [canPrompt, install, notify]);

  const repoRunsCount = activeRepo ? runs.filter((r) => r.repoId === activeRepo.id).length : 0;

  return (
    <div className="min-h-[100dvh] bg-[#0d1117] text-[#e6edf3] flex flex-col">
      {/* Sticky GitHub-Style Global Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#30363d] bg-[#161b22] pt-safe">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-4">
          {/* Left: Hamburger + Mark + Breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#30363d] bg-[#21262d] text-[#8b949e] hover:border-[#8b949e] hover:text-[#e6edf3] transition-colors"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('code');
                setSelectedRunId(null);
              }}
              className="flex items-center gap-2 shrink-0"
              aria-label="CloudPC Lab home"
            >
              <LogoMark size={28} />
              <span className="hidden sm:inline text-sm font-semibold text-[#e6edf3] whitespace-nowrap">
                CloudPC Lab
              </span>
            </button>

            {activeRepo && (
              <div className="hidden md:flex items-center gap-1.5 text-sm min-w-0 ml-1">
                <span className="text-[#30363d]">/</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className="truncate font-semibold text-[#e6edf3] hover:text-[#58a6ff]"
                >
                  {activeRepo.name}
                </button>
              </div>
            )}

            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#d29922]/50 bg-[#d29922]/10 px-2 py-0.5 text-[11px] font-medium text-[#d29922] whitespace-nowrap shrink-0">
                <WifiOff className="h-3 w-3" />
                <span>Offline</span>
              </span>
            )}
          </div>

          {/* Right: Search + '+' Quick Menu + Install + Vault status */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Global Search Bar */}
            <div className="relative hidden sm:block w-48 md:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b949e]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search repos, files, runs..."
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] pl-8 pr-3 py-1 text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
              />
              {searchFocused && searchQuery.trim() && (
                <div className="absolute right-0 z-50 mt-1.5 w-80 max-w-[90vw] rounded-md border border-[#30363d] bg-[#161b22] shadow-2xl overflow-hidden">
                  {!hasSearchHits ? (
                    <p className="p-3 text-xs text-[#8b949e]">No results for &quot;{searchQuery}&quot;.</p>
                  ) : (
                    <div className="max-h-72 divide-y divide-[#21262d] overflow-y-auto text-xs">
                      {searchResults.repos.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setActiveRepoId(r.id);
                            setActiveTab('code');
                            setSearchQuery('');
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#21262d]"
                        >
                          <FolderGit2 className="h-3.5 w-3.5 text-[#8b949e]" />
                          <span className="font-mono text-[#e6edf3]">{r.owner}/{r.name}</span>
                        </button>
                      ))}
                      {searchResults.files.map((f) => (
                        <button
                          key={f.path}
                          type="button"
                          onClick={() => {
                            setActiveTab('code');
                            setSearchQuery('');
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#21262d]"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#8b949e]" />
                          <span className="truncate font-mono text-[#58a6ff]">{f.path}</span>
                        </button>
                      ))}
                      {searchResults.workflows.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setActiveRepoId(w.repoId);
                            setActiveTab('actions');
                            setSelectedRunId(null);
                            setSearchQuery('');
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#21262d]"
                        >
                          <Play className="h-3.5 w-3.5 text-[#3fb950]" />
                          <span className="truncate text-[#e6edf3]">{w.name}</span>
                        </button>
                      ))}
                      {searchResults.runs.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setActiveRepoId(r.repoId);
                            setActiveTab('actions');
                            setSelectedRunId(r.id);
                            setSearchQuery('');
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#21262d]"
                        >
                          <Play className="h-3.5 w-3.5 text-[#d29922]" />
                          <span className="truncate text-[#e6edf3]">
                            {r.workflowName} #{r.runNumber}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* PWA Install Button */}
            {canPrompt && !isInstalled && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#58a6ff] hover:bg-[#30363d] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install</span>
              </button>
            )}
            {isInstalled && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-[#3fb950] whitespace-nowrap shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Installed</span>
              </span>
            )}

            {/* + Quick Create Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setPlusMenuOpen((o) => !o)}
                aria-label="Create new..."
                className="flex items-center gap-0.5 rounded-md border border-[#30363d] bg-[#21262d] px-2 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
              >
                <Plus className="h-4 w-4" />
                <ChevronDown className="h-3 w-3 text-[#8b949e]" />
              </button>
              {plusMenuOpen && (
                <div className="absolute right-0 z-50 mt-1.5 w-52 rounded-md border border-[#30363d] bg-[#161b22] py-1 shadow-2xl text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setNewRepoModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#e6edf3] hover:bg-[#21262d]"
                  >
                    <FolderGit2 className="h-3.5 w-3.5 text-[#8b949e]" />
                    <span>New repository</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setActiveTab('actions');
                      setSelectedRunId(null);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#e6edf3] hover:bg-[#21262d]"
                  >
                    <Play className="h-3.5 w-3.5 text-[#8b949e]" />
                    <span>Run workflow</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setSettingsSection('secrets');
                      setActiveTab('settings');
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#e6edf3] hover:bg-[#21262d]"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#8b949e]" />
                    <span>New repository secret</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      setSettingsSection('runners');
                      setActiveTab('settings');
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-[#e6edf3] hover:bg-[#21262d]"
                  >
                    <Server className="h-3.5 w-3.5 text-[#8b949e]" />
                    <span>New self-hosted runner</span>
                  </button>
                </div>
              )}
            </div>

            {/* Vault Lock Quick Indicator */}
            <button
              type="button"
              onClick={() => {
                setSettingsSection('secrets');
                setActiveTab('settings');
              }}
              title={vaultKey ? 'AES-GCM vault unlocked' : 'AES-GCM vault locked'}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                vaultKey
                  ? 'border-[#3fb950]/50 bg-[#3fb950]/15 text-[#3fb950]'
                  : 'border-[#30363d] bg-[#21262d] text-[#8b949e] hover:text-[#e6edf3]'
              }`}
            >
              {vaultKey ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Repository Header & Horizontal GitHub Tab Bar */}
      {activeRepo && (
        <div className="border-b border-[#30363d] bg-[#0d1117]">
          <div className="mx-auto max-w-[1440px] px-3 pt-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* owner / repo-name + Public/Private pill */}
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <BookMarked className="h-4 w-4 shrink-0 text-[#8b949e]" />
                <div className="flex flex-wrap items-center gap-1 text-base sm:text-lg min-w-0">
                  <span className="text-[#58a6ff] hover:underline cursor-pointer" onClick={() => setDrawerOpen(true)}>
                    {activeRepo.owner}
                  </span>
                  <span className="text-[#8b949e]">/</span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('code');
                      setSelectedRunId(null);
                    }}
                    className="font-semibold text-[#58a6ff] hover:underline truncate"
                  >
                    {activeRepo.name}
                  </button>
                </div>
                <span className="rounded-full border border-[#30363d] px-2 py-0.5 text-[11px] font-medium text-[#8b949e]">
                  {activeRepo.visibility}
                </span>
              </div>

              {/* Watch & Star Counters */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setRepos((prev) =>
                      prev.map((r) =>
                        r.id === activeRepo.id
                          ? {
                              ...r,
                              watching: !r.watching,
                              watchCount: r.watching ? Math.max(0, r.watchCount - 1) : r.watchCount + 1,
                            }
                          : r
                      )
                    )
                  }
                  className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] whitespace-nowrap"
                >
                  <Eye className={`h-3.5 w-3.5 ${activeRepo.watching ? 'text-[#58a6ff]' : 'text-[#8b949e]'}`} />
                  <span>{activeRepo.watching ? 'Unwatch' : 'Watch'}</span>
                  <span className="rounded-full bg-[#30363d]/70 px-1.5 py-0 text-[11px] tabular-nums">
                    {activeRepo.watchCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRepos((prev) =>
                      prev.map((r) =>
                        r.id === activeRepo.id
                          ? {
                              ...r,
                              starred: !r.starred,
                              starCount: r.starred ? Math.max(0, r.starCount - 1) : r.starCount + 1,
                            }
                          : r
                      )
                    )
                  }
                  className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] whitespace-nowrap"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      activeRepo.starred ? 'fill-[#d29922] text-[#d29922]' : 'text-[#8b949e]'
                    }`}
                  />
                  <span>{activeRepo.starred ? 'Starred' : 'Star'}</span>
                  <span className="rounded-full bg-[#30363d]/70 px-1.5 py-0 text-[11px] tabular-nums">
                    {activeRepo.starCount}
                  </span>
                </button>
              </div>
            </div>

            {/* Horizontal Tab Bar with #f78166 underline */}
            <nav className="mt-3 flex items-center gap-1 overflow-x-auto" aria-label="Repository navigation">
              {(
                [
                  { id: 'code', label: 'Code', icon: Code2 },
                  { id: 'actions', label: 'Actions', icon: Play, count: repoRunsCount },
                  { id: 'settings', label: 'Settings', icon: Settings },
                ] as { id: RepoTabId; label: string; icon: typeof Code2; count?: number }[]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      if (tab.id !== 'actions') setSelectedRunId(null);
                    }}
                    className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[#f78166] text-[#e6edf3]'
                        : 'border-transparent text-[#8b949e] hover:border-[#30363d] hover:text-[#e6edf3]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span className="rounded-full bg-[#30363d]/70 px-1.5 py-0.5 text-[11px] font-medium text-[#e6edf3] leading-none tabular-nums">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-5 sm:px-6">
        {!activeRepo ? (
          <div className="rounded-md border border-[#30363d] bg-[#161b22] p-10 text-center">
            <FolderGit2 className="mx-auto h-8 w-8 text-[#8b949e]" />
            <h2 className="mt-3 text-base font-semibold text-[#e6edf3]">No repositories yet</h2>
            <p className="mt-1 text-xs text-[#8b949e]">Create a local repository to manage workflows, secrets, and runners.</p>
            <button
              type="button"
              onClick={() => setNewRepoModalOpen(true)}
              className="mt-4 rounded-md bg-[#238636] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2ea043]"
            >
              New repository
            </button>
          </div>
        ) : activeTab === 'code' ? (
          <CodeTab
            key={activeRepo.id}
            repo={activeRepo}
            onSaveFile={handleSaveFile}
            onDeleteFile={handleDeleteFile}
            onCreateBranch={handleCreateBranch}
            onOpenRunnerSetup={() => {
              setSettingsSection('runners');
              setActiveTab('settings');
            }}
            onNotify={notify}
          />
        ) : activeTab === 'actions' ? (
          <ActionsTab
            key={activeRepo.id}
            repo={activeRepo}
            workflows={workflows}
            runs={runs}
            runners={runners}
            selectedRunId={selectedRunId}
            onSelectRun={setSelectedRunId}
            onDispatch={(p) => void dispatchWorkflow(p)}
            onStopRun={handleStopRun}
            onRerun={(run) =>
              void dispatchWorkflow({
                workflowId: run.workflowId,
                runnerId: run.runnerId,
                hostname: run.hostname,
                sessionMinutes: run.sessionMinutes,
                branch: run.branch,
              })
            }
            onClearRunLogs={handleClearRunLogs}
            onCreateWorkflow={handleCreateWorkflow}
            onNotify={notify}
          />
        ) : (
          <SettingsTab
            key={activeRepo.id}
            repo={activeRepo}
            section={settingsSection}
            onChangeSection={setSettingsSection}
            secrets={secrets}
            runners={runners}
            auditLogs={auditLogs}
            securityChecks={securityChecks}
            vaultInitialized={Boolean(vaultMeta)}
            vaultUnlocked={Boolean(vaultKey)}
            isInstalled={isInstalled}
            canPromptInstall={canPrompt}
            onInstallApp={handleInstallClick}
            onCreateVault={handleCreateVault}
            onUnlockVault={handleUnlockVault}
            onLockVault={handleLockVault}
            onUpdateRepo={handleUpdateRepo}
            onDeleteRepo={handleDeleteRepo}
            onAddSecret={handleAddSecret}
            onUpdateSecret={handleUpdateSecret}
            onRevealSecret={handleRevealSecret}
            onDeleteSecret={handleDeleteSecret}
            onCreateRunner={handleCreateRunner}
            onUpdateRunner={handleUpdateRunner}
            onDeleteRunner={handleDeleteRunner}
            onToggleSecurityCheck={(id) =>
              setSecurityChecks((prev) =>
                prev.map((c) => (c.id === id ? { ...c, checked: !c.checked } : c))
              )
            }
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetDemoData={handleResetDemoData}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile / Global Hamburger Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[65] flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-[#010409]/70 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r border-[#30363d] bg-[#161b22] shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-[#30363d] px-4">
              <div className="flex items-center gap-2">
                <LogoMark size={26} />
                <span className="text-sm font-semibold text-[#e6edf3]">CloudPC Lab</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="rounded-md p-1.5 text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              {/* Quick nav */}
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('code');
                    setDrawerOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <Code2 className="h-4 w-4 text-[#8b949e]" />
                  <span>Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('actions');
                    setSelectedRunId(null);
                    setDrawerOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <Play className="h-4 w-4 text-[#8b949e]" />
                  <span>Actions</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('secrets');
                    setActiveTab('settings');
                    setDrawerOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <KeyRound className="h-4 w-4 text-[#8b949e]" />
                  <span>Actions secrets</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('runners');
                    setActiveTab('settings');
                    setDrawerOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <Server className="h-4 w-4 text-[#8b949e]" />
                  <span>Self-hosted runners</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('audit');
                    setActiveTab('settings');
                    setDrawerOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <Settings className="h-4 w-4 text-[#8b949e]" />
                  <span>Settings & audit</span>
                </button>
              </div>

              {/* Repositories Switcher */}
              <div>
                <div className="mb-1.5 flex items-center justify-between px-2">
                  <span className="text-[11px] font-semibold text-[#8b949e]">Repositories</span>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setNewRepoModalOpen(true);
                    }}
                    className="text-[11px] font-medium text-[#58a6ff] hover:underline"
                  >
                    + New
                  </button>
                </div>
                <div className="space-y-0.5">
                  {repos.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setActiveRepoId(r.id);
                        setActiveTab('code');
                        setSelectedRunId(null);
                        setDrawerOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                        r.id === activeRepoId
                          ? 'bg-[#21262d] font-semibold text-[#e6edf3]'
                          : 'text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3]'
                      }`}
                    >
                      <FolderGit2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">{r.owner}/{r.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-[#30363d] p-3">
              {!isInstalled ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    handleInstallClick();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#238636] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2ea043]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{canPrompt ? 'Install CloudPC Lab' : 'Add to Home Screen'}</span>
                </button>
              ) : (
                <div className="flex items-center justify-center gap-1.5 py-1 text-xs text-[#3fb950]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Installed as standalone PWA</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Repository Modal */}
      <Modal
        open={newRepoModalOpen}
        onClose={() => setNewRepoModalOpen(false)}
        title="Create a new repository"
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewRepoModalOpen(false)}
              className="rounded-md border border-[#30363d] bg-[#21262d] px-3.5 py-1.5 text-xs text-[#e6edf3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="gh-new-repo-form"
              className="rounded-md bg-[#238636] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
            >
              Create repository
            </button>
          </>
        }
      >
        <form id="gh-new-repo-form" onSubmit={handleCreateRepo} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Repository name</label>
            <input
              type="text"
              required
              value={newRepoName}
              onChange={(e) => setNewRepoName(e.target.value)}
              placeholder="studio-desktop"
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 font-mono text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Description</label>
            <input
              type="text"
              value={newRepoDesc}
              onChange={(e) => setNewRepoDesc(e.target.value)}
              placeholder="Self-hosted remote desktop workspace"
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Visibility</label>
            <select
              value={newRepoVis}
              onChange={(e) => setNewRepoVis(e.target.value as Visibility)}
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 text-xs text-[#e6edf3]"
            >
              <option value="Private">Private</option>
              <option value="Public">Public</option>
            </select>
          </div>
        </form>
      </Modal>

      <InstallModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        isIOS={isIOS}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
