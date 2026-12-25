import type {
  AuditEvent,
  Repository,
  Runner,
  SecurityCheckItem,
  WorkflowDef,
  WorkflowRun,
} from '../types';
import { generateStarterWorkflowYaml } from './scripts';

export interface SecretTemplate {
  name: string;
  description: string;
  helperNote: string;
  placeholder: string;
}

export const SECRET_TEMPLATES: SecretTemplate[] = [
  {
    name: 'TAILSCALE_AUTH_KEY',
    description: 'Ephemeral auth key scoped to tag:cloudpc-runner.',
    helperNote: 'Use a pre-authorized, expiring ephemeral key from your Tailscale admin console.',
    placeholder: 'tskey-auth-kXXXXXXXXX-XXXXXXXXXXXX',
  },
  {
    name: 'RDP_USER',
    description: 'Local desktop account username for RDP login.',
    helperNote: 'Prefer a dedicated standard OS user rather than a global administrator.',
    placeholder: 'labuser',
  },
  {
    name: 'RDP_PASS',
    description: 'Password for the local RDP desktop account.',
    helperNote: 'Encrypted with AES-GCM in localStorage and auto-redacted as *** in workflow logs.',
    placeholder: 'Strong local password',
  },
  {
    name: 'RUNNER_TOKEN',
    description: 'Registration token pairing your self-hosted runner.',
    helperNote: 'Generate unique tokens per host under Settings -> Runners.',
    placeholder: 'cpr_xxxxxxxxxxxxxxxxxxxxxxxx',
  },
];

export function createSeedData(): {
  repos: Repository[];
  workflows: WorkflowDef[];
  runners: Runner[];
  runs: WorkflowRun[];
  auditLogs: AuditEvent[];
  securityChecks: SecurityCheckItem[];
} {
  const now = Date.now();
  const isoAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

  const starterYaml = generateStarterWorkflowYaml('RDP + Tailscale Runner', 'cloud-desktop-01');
  const repoId = 'repo-my-cloud-desktop';
  const workflowId = 'wf-rdp-tailscale';
  const runnerId = 'runner-vps-node-01';

  const repos: Repository[] = [
    {
      id: repoId,
      owner: 'local-lab',
      name: 'my-cloud-desktop',
      description: 'Self-hosted remote desktop workspace managed via user-owned Tailscale + RDP runners.',
      visibility: 'Private',
      defaultBranch: 'main',
      branches: ['main', 'staging'],
      starred: true,
      starCount: 1,
      watching: true,
      watchCount: 1,
      latestCommitHash: 'a4f9c2d',
      latestCommitMessage: 'chore: add .github/workflows/rdp-tailscale.yml',
      latestCommitAuthor: 'local-lab',
      commitCount: 4,
      createdAt: isoAgo(60 * 24 * 3),
      updatedAt: isoAgo(18),
      files: [
        {
          id: 'file-workflow',
          path: '.github/workflows/rdp-tailscale.yml',
          commitMessage: 'chore: add .github/workflows/rdp-tailscale.yml',
          updatedAt: isoAgo(18),
          content: starterYaml,
        },
        {
          id: 'file-acl',
          path: 'config/tailscale-acl.json',
          commitMessage: 'docs: add least-privilege Tailscale ACL example',
          updatedAt: isoAgo(60 * 14),
          content: `{
  "tagOwners": {
    "tag:cloudpc-runner": ["autogroup:admin"]
  },
  "acls": [
    {
      "action": "accept",
      "src": ["autogroup:member"],
      "dst": ["tag:cloudpc-runner:3389"]
    }
  ]
}
`,
        },
        {
          id: 'file-healthcheck',
          path: 'scripts/healthcheck.sh',
          commitMessage: 'feat: add runner healthcheck script',
          updatedAt: isoAgo(60 * 24),
          content: `#!/usr/bin/env bash
set -euo pipefail

echo "Checking CPU / RAM headroom..."
nproc
free -h || true

echo "Checking Tailscale status..."
tailscale status --peers=false || true

echo "Checking local port 3389 listener..."
ss -tlnp 2>/dev/null | grep ':3389' || echo "Port 3389 not listening yet."
`,
        },
        {
          id: 'file-readme',
          path: 'README.md',
          commitMessage: 'Initial commit',
          updatedAt: isoAgo(60 * 24 * 3),
          content: `# my-cloud-desktop

Self-hosted remote desktop control plane powered by **CloudPC Lab**.

## Quick Start

1. Open **Settings → Actions secrets** and initialize your local AES-GCM vault passphrase.
2. Add \`TAILSCALE_AUTH_KEY\`, \`RDP_USER\`, \`RDP_PASS\`, and \`RUNNER_TOKEN\`.
3. Open **Settings → Runners** and download setup scripts (\`docker-compose.yml\`, \`start-runner.sh\`, or \`start-runner.ps1\`) for a machine you own.
4. Go to **Actions → RDP + Tailscale Runner** and click **Run workflow**.

## Security Rules

- Only register hardware, VMs, PCs, or Docker hosts that you own and control.
- Never expose TCP port \`3389\` to the public internet.
- Always connect over your private Tailscale mesh (\`100.64.0.0/10\`).
`,
        },
      ],
    },
  ];

  const workflows: WorkflowDef[] = [
    {
      id: workflowId,
      repoId,
      name: 'RDP + Tailscale Runner',
      fileName: 'rdp-tailscale.yml',
      path: '.github/workflows/rdp-tailscale.yml',
      description: 'Validates encrypted secrets, joins your self-hosted runner to Tailnet, and prepares private RDP access.',
      yaml: starterYaml,
      defaultHostname: 'cloud-desktop-01',
      defaultSessionMinutes: 120,
      updatedAt: isoAgo(18),
    },
  ];

  const runners: Runner[] = [
    {
      id: runnerId,
      name: 'vps-node-01',
      type: 'VPS',
      os: 'Linux',
      cpu: '4 vCPU',
      ram: '8 GB RAM',
      tailscaleIp: '',
      status: 'Offline',
      token: 'cpr_vpsnode01_sample_regenerate_me',
      tags: ['self-hosted', 'linux', 'tag:cloudpc-runner'],
      lastHeartbeat: isoAgo(60 * 5),
      createdAt: isoAgo(60 * 24 * 3),
    },
  ];

  const runs: WorkflowRun[] = [
    {
      id: 'run-seed-1',
      runNumber: 1,
      workflowId,
      workflowName: 'RDP + Tailscale Runner',
      repoId,
      repoName: 'my-cloud-desktop',
      branch: 'main',
      actor: 'local-lab',
      runnerId,
      runnerName: 'vps-node-01',
      hostname: 'cloud-desktop-01',
      sessionMinutes: 120,
      mode: 'simulated',
      status: 'Success',
      assignedIp: '100.84.21.42',
      startedAt: isoAgo(42),
      finishedAt: isoAgo(41),
      durationSec: 6,
      steps: [
        {
          id: 'st-1',
          name: 'Set up job',
          status: 'Success',
          durationSec: 1,
          startedAt: isoAgo(42),
          finishedAt: isoAgo(42),
          logs: [
            { id: 'l-1', timestamp: isoAgo(42), level: 'info', text: 'Current runner version: self-hosted local control plane' },
            { id: 'l-2', timestamp: isoAgo(42), level: 'info', text: 'Target runner: vps-node-01 (Offline -> DEMO / SIMULATED mode)' },
            { id: 'l-3', timestamp: isoAgo(42), level: 'warn', text: 'No live runner paired; running safe local simulation' },
          ],
        },
        {
          id: 'st-2',
          name: 'Checkout',
          status: 'Success',
          durationSec: 1,
          startedAt: isoAgo(42),
          finishedAt: isoAgo(42),
          logs: [
            { id: 'l-4', timestamp: isoAgo(42), level: 'command', text: 'Syncing local-lab/my-cloud-desktop@main' },
            { id: 'l-5', timestamp: isoAgo(42), level: 'info', text: 'Checked out 4 files including .github/workflows/rdp-tailscale.yml' },
          ],
        },
        {
          id: 'st-3',
          name: 'Inject secrets',
          status: 'Success',
          durationSec: 1,
          startedAt: isoAgo(42),
          finishedAt: isoAgo(41),
          logs: [
            { id: 'l-6', timestamp: isoAgo(42), level: 'info', text: 'Loading encrypted secrets from Web Crypto AES-GCM vault' },
            { id: 'l-7', timestamp: isoAgo(41), level: 'info', text: 'TAILSCALE_AUTH_KEY=***  RDP_USER=***  RDP_PASS=***  RUNNER_TOKEN=***' },
          ],
        },
        {
          id: 'st-4',
          name: 'Connect Tailscale',
          status: 'Success',
          durationSec: 2,
          startedAt: isoAgo(41),
          finishedAt: isoAgo(41),
          logs: [
            { id: 'l-8', timestamp: isoAgo(41), level: 'command', text: 'tailscale up --hostname="cloud-desktop-01" --advertise-tags=tag:cloudpc-runner' },
            { id: 'l-9', timestamp: isoAgo(41), level: 'info', text: 'Assigned DEMO / SIMULATED Tailnet IPv4: 100.84.21.42' },
          ],
        },
        {
          id: 'st-5',
          name: 'Verify RDP endpoint',
          status: 'Success',
          durationSec: 1,
          startedAt: isoAgo(41),
          finishedAt: isoAgo(41),
          logs: [
            { id: 'l-10', timestamp: isoAgo(41), level: 'info', text: 'Public TCP 3389 check: restricted to tailscale0 (100.64.0.0/10)' },
            { id: 'l-11', timestamp: isoAgo(41), level: 'success', text: 'DEMO / SIMULATED endpoint ready: 100.84.21.42 (session: 120m)' },
          ],
        },
      ],
    },
  ];

  const auditLogs: AuditEvent[] = [
    {
      id: 'aud-1',
      timestamp: isoAgo(60 * 24 * 3),
      category: 'repo',
      action: 'Created',
      target: 'local-lab/my-cloud-desktop',
      details: 'Initialized repository with README.md and .github/workflows/rdp-tailscale.yml.',
    },
    {
      id: 'aud-2',
      timestamp: isoAgo(60 * 24 * 3),
      category: 'runner',
      action: 'Registered',
      target: 'vps-node-01',
      details: 'Added sample offline Linux VPS runner (4 vCPU / 8 GB RAM).',
    },
    {
      id: 'aud-3',
      timestamp: isoAgo(42),
      category: 'workflow',
      action: 'Triggered',
      target: 'RDP + Tailscale Runner #1',
      details: 'Simulated run started on vps-node-01 (hostname: cloud-desktop-01, 120m).',
    },
    {
      id: 'aud-4',
      timestamp: isoAgo(41),
      category: 'workflow',
      action: 'Success',
      target: 'RDP + Tailscale Runner #1',
      details: 'Completed in DEMO / SIMULATED mode with IP 100.84.21.42.',
    },
  ];

  const securityChecks: SecurityCheckItem[] = [
    {
      id: 'sec-acl',
      label: 'Scope auth keys with Tailscale ACL tags',
      note: 'Restrict runner nodes using tag:cloudpc-runner instead of broad user grants.',
      checked: true,
    },
    {
      id: 'sec-3389',
      label: 'Block public TCP port 3389',
      note: 'Never expose RDP to 0.0.0.0/0 on routers or cloud security groups.',
      checked: true,
    },
    {
      id: 'sec-owned',
      label: 'Use only self-owned hardware',
      note: 'Pair PCs, VPS instances, or Docker hosts you personally own and administer.',
      checked: true,
    },
    {
      id: 'sec-ephemeral',
      label: 'Enable ephemeral, expiring auth keys',
      note: 'Rotate TAILSCALE_AUTH_KEY and RDP_PASS regularly in Actions secrets.',
      checked: false,
    },
    {
      id: 'sec-backup',
      label: 'Export encrypted JSON backup',
      note: 'Download a local backup from Settings -> General before clearing browser data.',
      checked: false,
    },
  ];

  return { repos, workflows, runners, runs, auditLogs, securityChecks };
}
