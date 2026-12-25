import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Ban,
  ChevronDown,
  ChevronRight,
  Search,
  Copy,
  Download,
  RotateCcw,
  Square,
  ArrowLeft,
  Monitor,
  GitBranch,
  Plus,
  Check,
  Trash2,
  Play,
} from 'lucide-react';
import type { Repository, RunStatus, Runner, WorkflowDef, WorkflowRun } from '../../types';
import {
  copyToClipboard,
  downloadFile,
  formatClockTime,
  formatRelativeTime,
} from '../../utils/downloads';
import { generateStarterWorkflowYaml } from '../../utils/scripts';
import { Modal } from '../Modal';

interface ActionsTabProps {
  repo: Repository;
  workflows: WorkflowDef[];
  runs: WorkflowRun[];
  runners: Runner[];
  selectedRunId: string | null;
  onSelectRun: (id: string | null) => void;
  onDispatch: (params: {
    workflowId: string;
    runnerId: string;
    hostname: string;
    sessionMinutes: number;
    branch: string;
  }) => void;
  onStopRun: (runId: string) => void;
  onRerun: (run: WorkflowRun) => void;
  onClearRunLogs: (runId: string) => void;
  onCreateWorkflow: (data: {
    repoId: string;
    name: string;
    fileName: string;
    description: string;
    yaml: string;
  }) => void;
  onNotify: (title: string, description?: string, kind?: 'success' | 'info' | 'warn' | 'error') => void;
}

function StatusIcon({ status, size = 'h-4 w-4' }: { status: RunStatus; size?: string }) {
  switch (status) {
    case 'Success':
      return <CheckCircle2 className={`${size} shrink-0 text-[#3fb950]`} />;
    case 'Failure':
      return <XCircle className={`${size} shrink-0 text-[#f85149]`} />;
    case 'In progress':
      return <Loader2 className={`${size} shrink-0 animate-spin text-[#d29922]`} />;
    case 'Queued':
      return <Clock className={`${size} shrink-0 text-[#d29922]`} />;
    default:
      return <Ban className={`${size} shrink-0 text-[#8b949e]`} />;
  }
}

export function ActionsTab({
  repo,
  workflows,
  runs,
  runners,
  selectedRunId,
  onSelectRun,
  onDispatch,
  onStopRun,
  onRerun,
  onClearRunLogs,
  onCreateWorkflow,
  onNotify,
}: ActionsTabProps) {
  const repoWorkflows = workflows.filter((w) => w.repoId === repo.id);
  const repoRuns = runs.filter((r) => r.repoId === repo.id);

  const [selectedWfId, setSelectedWfId] = useState<string>('all');
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dBranch, setDBranch] = useState(repo.defaultBranch);
  const [dHostname, setDHostname] = useState('cloud-desktop-01');
  const [dRunnerId, setDRunnerId] = useState(runners[0]?.id || '');
  const [dSessionMinutes, setDSessionMinutes] = useState(120);

  // Log viewer state
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [logSearch, setLogSearch] = useState('');
  const [copiedIp, setCopiedIp] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);

  // New workflow modal
  const [newWfOpen, setNewWfOpen] = useState(false);
  const [wfName, setWfName] = useState('');
  const [wfFile, setWfFile] = useState('desktop-session.yml');
  const [wfYaml, setWfYaml] = useState(generateStarterWorkflowYaml('Desktop Session', 'cloud-desktop-02'));

  const visibleRuns = useMemo(() => {
    if (selectedWfId === 'all') return repoRuns;
    return repoRuns.filter((r) => r.workflowId === selectedWfId);
  }, [repoRuns, selectedWfId]);

  const activeRun = selectedRunId ? repoRuns.find((r) => r.id === selectedRunId) || null : null;
  const activeWf =
    repoWorkflows.find((w) => w.id === selectedWfId) || repoWorkflows[0] || null;

  const openDispatchPopover = () => {
    const targetWf = activeWf;
    setDBranch(repo.defaultBranch);
    setDHostname(targetWf?.defaultHostname || 'cloud-desktop-01');
    setDSessionMinutes(targetWf?.defaultSessionMinutes || 120);
    setDRunnerId((prev) => (runners.some((r) => r.id === prev) ? prev : runners[0]?.id || ''));
    setDispatchOpen((o) => !o);
  };

  const handleDispatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWf || !dRunnerId) return;
    onDispatch({
      workflowId: activeWf.id,
      runnerId: dRunnerId,
      hostname: dHostname.trim() || 'cloud-desktop-01',
      sessionMinutes: Number(dSessionMinutes) || 120,
      branch: dBranch,
    });
    setDispatchOpen(false);
  };

  const handleCreateWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = (wfFile.trim() || 'workflow.yml').replace(/\s+/g, '-');
    const fileName = cleaned.endsWith('.yml') || cleaned.endsWith('.yaml') ? cleaned : `${cleaned}.yml`;
    onCreateWorkflow({
      repoId: repo.id,
      name: wfName.trim() || fileName.replace(/\.(yml|yaml)$/, ''),
      fileName,
      description: 'Custom workflow_dispatch configuration.',
      yaml: wfYaml,
    });
    setNewWfOpen(false);
    setWfName('');
  };

  const buildRawLogText = (run: WorkflowRun) => {
    const header = [
      `CloudPC Lab Actions Log`,
      `Workflow: ${run.workflowName} #${run.runNumber}`,
      `Repository: ${repo.owner}/${run.repoName}`,
      `Branch: ${run.branch} | Actor: ${run.actor}`,
      `Runner: ${run.runnerName} | Hostname: ${run.hostname} | Session: ${run.sessionMinutes}m`,
      `Mode: ${run.mode === 'simulated' ? 'DEMO / SIMULATED' : 'PAIRED RUNNER'}`,
      `Status: ${run.status}`,
      run.assignedIp ? `Tailnet IP: ${run.assignedIp}` : '',
      '='.repeat(48),
    ]
      .filter(Boolean)
      .join('\n');

    const body = run.steps
      .map((step) => {
        const lines = step.logs
          .map((l) => `  [${formatClockTime(l.timestamp)}] ${l.text}`)
          .join('\n');
        return `\n## ${step.name} [${step.status}${step.durationSec ? ` · ${step.durationSec}s` : ''}]\n${lines || '  (no output)'}`;
      })
      .join('\n');

    return `${header}\n${body}\n`;
  };

  // Run Summary & Live Log Viewer
  if (activeRun) {
    const q = logSearch.trim().toLowerCase();
    const isStepOpen = (stepId: string, status: RunStatus) => {
      if (q) return true;
      if (stepId in expandedSteps) return expandedSteps[stepId];
      return status === 'In progress' || status === 'Failure';
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onSelectRun(null)}
              className="mb-1.5 flex items-center gap-1 text-xs font-medium text-[#58a6ff] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All workflow runs</span>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <StatusIcon status={activeRun.status} size="h-5 w-5" />
              <h2 className="text-lg font-semibold text-[#e6edf3]">
                {activeRun.workflowName}
                <span className="ml-2 font-normal text-[#8b949e] tabular-nums">
                  #{activeRun.runNumber}
                </span>
              </h2>
              {activeRun.mode === 'simulated' && (
                <span className="rounded-full border border-[#d29922]/50 bg-[#d29922]/15 px-2 py-0.5 text-[11px] font-medium text-[#d29922]">
                  DEMO / SIMULATED
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#8b949e]">
              Triggered by <strong className="text-[#e6edf3]">{activeRun.actor}</strong> on{' '}
              <span className="font-mono text-[#58a6ff]">{activeRun.branch}</span> · runner{' '}
              <span className="font-mono text-[#e6edf3]">{activeRun.runnerName}</span> · hostname{' '}
              <span className="font-mono text-[#e6edf3]">{activeRun.hostname}</span> ·{' '}
              <span className="tabular-nums">{activeRun.sessionMinutes}m</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(activeRun.status === 'In progress' || activeRun.status === 'Queued') && (
              <button
                type="button"
                onClick={() => onStopRun(activeRun.id)}
                className="flex items-center gap-1.5 rounded-md border border-[#f85149]/50 bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#f85149] hover:bg-[#f85149] hover:text-white transition-colors"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Cancel run</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onRerun(activeRun)}
              className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Re-run</span>
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-3 rounded-md border border-[#30363d] bg-[#161b22] p-4 sm:grid-cols-4 text-xs">
          <div>
            <span className="text-[#8b949e]">Status</span>
            <p className="mt-1 font-semibold text-[#e6edf3]">{activeRun.status}</p>
          </div>
          <div>
            <span className="text-[#8b949e]">Total duration</span>
            <p className="mt-1 font-mono font-semibold text-[#e6edf3] tabular-nums">
              {activeRun.durationSec}s
            </p>
          </div>
          <div>
            <span className="text-[#8b949e]">Runner mode</span>
            <p className={`mt-1 font-semibold ${activeRun.mode === 'paired' ? 'text-[#3fb950]' : 'text-[#d29922]'}`}>
              {activeRun.mode === 'paired' ? 'Paired runner' : 'DEMO / SIMULATED'}
            </p>
          </div>
          <div>
            <span className="text-[#8b949e]">Tailnet IP</span>
            <p className="mt-1 font-mono font-semibold text-[#58a6ff] tabular-nums">
              {activeRun.assignedIp || 'Pending...'}
            </p>
          </div>
        </div>

        {/* RDP Endpoint Card when finished */}
        {activeRun.status === 'Success' && activeRun.assignedIp && (
          <div className="rounded-md border border-[#30363d] bg-[#161b22] p-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-[#58a6ff]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#e6edf3]">
                      Tailscale RDP Endpoint
                    </h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        activeRun.mode === 'simulated'
                          ? 'border-[#d29922]/50 bg-[#d29922]/10 text-[#d29922]'
                          : 'border-[#3fb950]/50 bg-[#3fb950]/10 text-[#3fb950]'
                      }`}
                    >
                      {activeRun.mode === 'simulated' ? 'DEMO / SIMULATED' : 'Live Paired Host'}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-base font-semibold text-[#58a6ff] tabular-nums">
                    {activeRun.assignedIp}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(activeRun.assignedIp!);
                  if (ok) {
                    setCopiedIp(true);
                    onNotify('Copied', `Tailnet IP ${activeRun.assignedIp} copied.`);
                    window.setTimeout(() => setCopiedIp(false), 1800);
                  }
                }}
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] whitespace-nowrap"
              >
                {copiedIp ? <Check className="h-3.5 w-3.5 text-[#3fb950]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedIp ? 'Copied IP' : 'Copy IP'}</span>
              </button>
            </div>
            <p className="border-t border-[#21262d] pt-2.5 text-xs leading-relaxed text-[#8b949e]">
              Open <strong className="text-[#e6edf3]">Microsoft Windows App</strong> (macOS, Windows, iOS, Android) on a device inside your Tailscale mesh, connect to <span className="font-mono text-[#58a6ff]">{activeRun.assignedIp}</span>, and authenticate with your <span className="font-mono text-[#e6edf3]">RDP_USER</span> / <span className="font-mono text-[#e6edf3]">RDP_PASS</span> secrets.
            </p>
          </div>
        )}

        {/* Collapsible Step Accordions + Log Toolbar */}
        <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
          <div className="flex flex-col gap-2.5 border-b border-[#30363d] bg-[#161b22] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b949e]" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search logs..."
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] pl-8 pr-3 py-1 font-mono text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const allOpen = activeRun.steps.every((s) => expandedSteps[s.id]);
                  const next: Record<string, boolean> = {};
                  activeRun.steps.forEach((s) => {
                    next[s.id] = !allOpen;
                  });
                  setExpandedSteps(next);
                }}
                className="rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
              >
                Toggle all
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(buildRawLogText(activeRun));
                  if (ok) {
                    setCopiedRaw(true);
                    onNotify('Copied', 'Raw workflow log copied.');
                    window.setTimeout(() => setCopiedRaw(false), 1800);
                  }
                }}
                className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
              >
                {copiedRaw ? <Check className="h-3.5 w-3.5 text-[#3fb950]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>Copy logs</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const fname = `run-${activeRun.runNumber}-${activeRun.workflowName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
                  downloadFile(fname, buildRawLogText(activeRun));
                  onNotify('Downloaded', `Saved ${fname}.`);
                }}
                className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs text-[#e6edf3] hover:bg-[#30363d]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.txt</span>
              </button>
              <button
                type="button"
                onClick={() => onClearRunLogs(activeRun.id)}
                className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2 py-1 text-xs text-[#8b949e] hover:text-[#f85149]"
                title="Clear logs"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#21262d]">
            {activeRun.steps.map((step) => {
              const open = isStepOpen(step.id, step.status);
              const filtered = q
                ? step.logs.filter((l) => l.text.toLowerCase().includes(q))
                : step.logs;

              if (q && filtered.length === 0) return null;

              return (
                <div key={step.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSteps((prev) => ({
                        ...prev,
                        [step.id]: !open,
                      }))
                    }
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#161b22] transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {open ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8b949e]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#8b949e]" />
                      )}
                      <StatusIcon status={step.status} />
                      <span className="truncate text-xs font-semibold text-[#e6edf3]">
                        {step.name}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[#8b949e] tabular-nums">
                      {step.durationSec !== undefined ? `${step.durationSec}s` : step.status === 'In progress' ? 'running' : ''}
                    </span>
                  </button>

                  {open && (
                    <div className="border-t border-[#21262d] bg-[#010409] px-4 py-2.5 font-mono text-xs leading-relaxed">
                      {filtered.length === 0 ? (
                        <p className="text-[#6e7681]">(no log output)</p>
                      ) : (
                        filtered.map((line, idx) => (
                          <div key={line.id} className="flex items-start gap-3">
                            <span className="w-6 shrink-0 select-none text-right text-[#484f58] tabular-nums">
                              {idx + 1}
                            </span>
                            <span className="shrink-0 select-none text-[#6e7681] tabular-nums">
                              {formatClockTime(line.timestamp)}
                            </span>
                            <span
                              className={`break-words ${
                                line.level === 'command'
                                  ? 'text-[#58a6ff]'
                                  : line.level === 'success'
                                  ? 'text-[#3fb950]'
                                  : line.level === 'warn'
                                  ? 'text-[#d29922]'
                                  : line.level === 'error'
                                  ? 'text-[#f85149]'
                                  : 'text-[#e6edf3]'
                              }`}
                            >
                              {line.text}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Actions List View (Left Workflow Sidebar + Runs Table)
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      {/* Left Sidebar */}
      <aside className="space-y-2 lg:col-span-3">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs font-semibold text-[#8b949e]">Actions</span>
          <button
            type="button"
            onClick={() => setNewWfOpen(true)}
            className="flex items-center gap-1 text-xs text-[#58a6ff] hover:underline"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <nav className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          <button
            type="button"
            onClick={() => setSelectedWfId('all')}
            className={`rounded-md px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap transition-colors ${
              selectedWfId === 'all'
                ? 'bg-[#21262d] text-[#e6edf3]'
                : 'text-[#8b949e] hover:bg-[#161b22] hover:text-[#e6edf3]'
            }`}
          >
            All workflows
          </button>
          {repoWorkflows.map((wf) => (
            <button
              key={wf.id}
              type="button"
              onClick={() => setSelectedWfId(wf.id)}
              className={`rounded-md px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap truncate transition-colors ${
                selectedWfId === wf.id
                  ? 'bg-[#21262d] text-[#e6edf3]'
                  : 'text-[#8b949e] hover:bg-[#161b22] hover:text-[#e6edf3]'
              }`}
            >
              {wf.name}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="space-y-4 lg:col-span-9">
        <div className="flex flex-col gap-3 rounded-md border border-[#30363d] bg-[#161b22] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#e6edf3]">
              {selectedWfId === 'all' ? 'All workflows' : activeWf?.name}
            </h2>
            <p className="mt-0.5 text-xs text-[#8b949e] truncate">
              {activeWf ? activeWf.path : 'Create a workflow YAML to dispatch jobs.'}
            </p>
          </div>

          {/* GitHub-style Run workflow dropdown button & popover */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={openDispatchPopover}
              disabled={!activeWf || runners.length === 0}
              className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 text-[#3fb950]" />
              <span>Run workflow</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8b949e]" />
            </button>

            {dispatchOpen && (
              <form
                onSubmit={handleDispatchSubmit}
                className="absolute right-0 z-30 mt-2 w-80 max-w-[92vw] rounded-md border border-[#30363d] bg-[#161b22] p-3.5 shadow-2xl space-y-3"
              >
                <p className="text-xs font-semibold text-[#e6edf3]">
                  Workflow dispatch inputs
                </p>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#8b949e]">
                    Use workflow from
                  </label>
                  <select
                    value={dBranch}
                    onChange={(e) => setDBranch(e.target.value)}
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1.5 font-mono text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  >
                    {repo.branches.map((b) => (
                      <option key={b} value={b}>
                        Branch: {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#8b949e]">
                    hostname
                  </label>
                  <input
                    type="text"
                    required
                    value={dHostname}
                    onChange={(e) => setDHostname(e.target.value)}
                    placeholder="cloud-desktop-01"
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1.5 font-mono text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#8b949e]">
                    runner
                  </label>
                  <select
                    value={dRunnerId}
                    onChange={(e) => setDRunnerId(e.target.value)}
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1.5 text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  >
                    {runners.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.os} · {r.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#8b949e]">
                    session_minutes
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={480}
                    step={15}
                    required
                    value={dSessionMinutes}
                    onChange={(e) => setDSessionMinutes(Number(e.target.value))}
                    className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1.5 font-mono text-xs text-[#e6edf3] focus:border-[#58a6ff] focus:outline-none"
                  />
                </div>

                <p className="text-[11px] text-[#8b949e]">
                  Offline/unpaired runners execute in <span className="text-[#d29922]">DEMO / SIMULATED</span> mode.
                </p>

                <button
                  type="submit"
                  className="w-full rounded-md bg-[#238636] py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043] transition-colors"
                >
                  Run workflow
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Runs Table */}
        <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
          <div className="border-b border-[#30363d] bg-[#161b22] px-4 py-2.5 text-xs font-semibold text-[#e6edf3] tabular-nums">
            {visibleRuns.length} workflow run{visibleRuns.length === 1 ? '' : 's'}
          </div>

          {visibleRuns.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#8b949e]">
              No workflow runs yet. Click <strong className="text-[#e6edf3]">Run workflow</strong> to start.
            </div>
          ) : (
            <ul className="divide-y divide-[#21262d]">
              {visibleRuns.map((run) => (
                <li key={run.id}>
                  <button
                    type="button"
                    onClick={() => onSelectRun(run.id)}
                    className="flex w-full flex-col gap-2 px-4 py-3 text-left hover:bg-[#161b22] transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <StatusIcon status={run.status} size="h-4 w-4 mt-0.5" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#e6edf3] hover:text-[#58a6ff]">
                            {run.workflowName}
                          </span>
                          {run.mode === 'simulated' && (
                            <span className="rounded-full border border-[#d29922]/40 bg-[#d29922]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#d29922]">
                              DEMO / SIMULATED
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#8b949e] tabular-nums">
                          {run.workflowName} #{run.runNumber}: dispatched by{' '}
                          <span className="text-[#e6edf3]">{run.actor}</span> ·{' '}
                          <span className="font-mono">{run.runnerName}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pl-6 text-xs text-[#8b949e] sm:pl-0 shrink-0 tabular-nums">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#388bfd]/15 px-2 py-0.5 font-mono text-[11px] text-[#58a6ff]">
                        <GitBranch className="h-3 w-3" />
                        {run.branch}
                      </span>
                      <span className="font-mono">{run.durationSec}s</span>
                      <span className="whitespace-nowrap">{formatRelativeTime(run.startedAt)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* New Workflow Modal */}
      <Modal
        open={newWfOpen}
        onClose={() => setNewWfOpen(false)}
        title="New workflow"
        subtitle="Saved under .github/workflows/ in this repository."
        maxWidth="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewWfOpen(false)}
              className="rounded-md border border-[#30363d] bg-[#21262d] px-3.5 py-1.5 text-xs font-medium text-[#e6edf3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-wf-gh-form"
              className="rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
            >
              Commit workflow
            </button>
          </>
        }
      >
        <form id="new-wf-gh-form" onSubmit={handleCreateWorkflow} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Name</label>
              <input
                type="text"
                required
                value={wfName}
                onChange={(e) => setWfName(e.target.value)}
                placeholder="Desktop Session"
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs text-[#e6edf3]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#e6edf3]">YAML filename</label>
              <input
                type="text"
                required
                value={wfFile}
                onChange={(e) => setWfFile(e.target.value)}
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 font-mono text-xs text-[#e6edf3]"
              />
            </div>
          </div>
          <textarea
            rows={12}
            value={wfYaml}
            onChange={(e) => setWfYaml(e.target.value)}
            spellCheck={false}
            className="w-full rounded-md border border-[#30363d] bg-[#0d1117] p-3 font-mono text-xs text-[#e6edf3]"
          />
        </form>
      </Modal>
    </div>
  );
}
