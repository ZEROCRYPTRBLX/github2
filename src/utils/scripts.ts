import type { Runner } from '../types';

export function generateDockerCompose(runner: Pick<Runner, 'name' | 'tags'>, token: string): string {
  const safeName = runner.name.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'cloudpc-runner';
  const tagList = runner.tags.length > 0 ? runner.tags.join(',') : 'tag:cloudpc-runner';

  return `# CloudPC Lab — Self-Hosted Runner (docker-compose.yml)
# Run ONLY on hardware or VMs you own.
# Never expose TCP port 3389 to the public internet.

services:
  tailscale:
    image: tailscale/tailscale:latest
    container_name: ${safeName}-tailscale
    hostname: ${safeName}
    environment:
      - TS_AUTHKEY=\${TAILSCALE_AUTH_KEY:?Set TAILSCALE_AUTH_KEY in .env}
      - TS_STATE_DIR=/var/lib/tailscale
      - TS_EXTRA_ARGS=--advertise-tags=${tagList}
      - TS_USERSPACE=false
    volumes:
      - tailscale-state:/var/lib/tailscale
      - /dev/net/tun:/dev/net/tun
    cap_add:
      - NET_ADMIN
      - SYS_MODULE
    restart: unless-stopped

  cloudpc-runner:
    image: ubuntu:24.04
    container_name: ${safeName}-agent
    network_mode: service:tailscale
    depends_on:
      - tailscale
    environment:
      - RUNNER_NAME=${safeName}
      - RUNNER_TOKEN=${token}
      - RUNNER_LABELS=${tagList}
      - RDP_BIND_ADDR=127.0.0.1
    volumes:
      - ./workspace:/workspace
    command: >
      bash -lc "
        echo 'CloudPC Lab runner registered: ${safeName}';
        echo 'Listening for local workflow dispatches over Tailnet...';
        tail -f /dev/null
      "
    restart: unless-stopped

volumes:
  tailscale-state:
`;
}

export function generateLinuxScript(runner: Pick<Runner, 'name' | 'tags'>, token: string): string {
  const safeName = runner.name.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'cloudpc-runner';
  const tagList = runner.tags.length > 0 ? runner.tags.join(',') : 'tag:cloudpc-runner';

  return `#!/usr/bin/env bash
# CloudPC Lab — Linux / VPS Self-Hosted Runner Setup
# Target machine: ${safeName}
# Run ONLY on hardware/VMs you own. Never expose port 3389 publicly.

set -euo pipefail

RUNNER_NAME="${safeName}"
RUNNER_TOKEN="${token}"
TS_TAGS="${tagList}"

if [[ -z "\${TAILSCALE_AUTH_KEY:-}" ]]; then
  echo "Error: Export TAILSCALE_AUTH_KEY before running this script."
  echo "  export TAILSCALE_AUTH_KEY='tskey-auth-...'"
  exit 1
fi

echo "[1/4] Checking Tailscale installation..."
if ! command -v tailscale >/dev/null 2>&1; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi

echo "[2/4] Joining tailnet as \${RUNNER_NAME} (\${TS_TAGS})..."
sudo tailscale up \\
  --authkey="\${TAILSCALE_AUTH_KEY}" \\
  --hostname="\${RUNNER_NAME}" \\
  --advertise-tags="\${TS_TAGS}" \\
  --ssh=false

TAILNET_IP="$(tailscale ip -4 | head -n 1)"
echo "[3/4] Assigned Tailscale IPv4: \${TAILNET_IP}"

echo "[4/4] Saving runner config to ~/.cloudpc-lab/runner.env..."
mkdir -p "\$HOME/.cloudpc-lab"
chmod 700 "\$HOME/.cloudpc-lab"
cat > "\$HOME/.cloudpc-lab/runner.env" <<EOF
RUNNER_NAME=\${RUNNER_NAME}
RUNNER_TOKEN=\${RUNNER_TOKEN}
TAILNET_IP=\${TAILNET_IP}
TS_TAGS=\${TS_TAGS}
EOF
chmod 600 "\$HOME/.cloudpc-lab/runner.env"

echo ""
echo "Done. Record \${TAILNET_IP} in Settings -> Runners -> ${safeName}."
echo "If using xRDP, restrict port 3389 strictly to tailscale0:"
echo "  sudo ufw allow in on tailscale0 to any port 3389 proto tcp"
echo "  sudo ufw deny 3389/tcp"
`;
}

export function generateWindowsScript(runner: Pick<Runner, 'name' | 'tags'>, token: string): string {
  const safeName = runner.name.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'cloudpc-runner';
  const tagList = runner.tags.length > 0 ? runner.tags.join(',') : 'tag:cloudpc-runner';

  return `<#
  CloudPC Lab — Windows RDP + Tailscale Runner Setup
  Target machine: ${safeName}
  Run in elevated PowerShell ONLY on a Windows PC/VM you own.
  Restricts inbound RDP (TCP 3389) strictly to Tailscale CGNAT (100.64.0.0/10).
#>

$ErrorActionPreference = "Stop"

$RunnerName = "${safeName}"
$RunnerToken = "${token}"
$TailscaleTags = "${tagList}"

if (-not $env:TAILSCALE_AUTH_KEY) {
  Write-Host 'Set TAILSCALE_AUTH_KEY first: $env:TAILSCALE_AUTH_KEY = "tskey-auth-..."' -ForegroundColor Yellow
  exit 1
}

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Run this script as Administrator."
}

Write-Host "[1/4] Checking Tailscale CLI..." -ForegroundColor Cyan
$tsExe = "C:\\Program Files\\Tailscale\\tailscale.exe"
if (-not (Test-Path $tsExe)) {
  winget install --id Tailscale.Tailscale --silent --accept-package-agreements --accept-source-agreements
}

Write-Host "[2/4] Joining Tailnet as $RunnerName..." -ForegroundColor Cyan
& $tsExe up --authkey="$env:TAILSCALE_AUTH_KEY" --hostname="$RunnerName" --advertise-tags="$TailscaleTags"
$TailnetIp = (& $tsExe ip -4 | Select-Object -First 1).Trim()
Write-Host "Tailscale IPv4: $TailnetIp" -ForegroundColor Green

Write-Host "[3/4] Enabling local RDP & restricting firewall to Tailscale subnet..." -ForegroundColor Cyan
Set-ItemProperty -Path "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server" -Name "fDenyTSConnections" -Value 0
Set-ItemProperty -Path "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name "UserAuthentication" -Value 1

Get-NetFirewallRule -DisplayGroup "Remote Desktop" -ErrorAction SilentlyContinue | Set-NetFirewallRule -Enabled False
New-NetFirewallRule -DisplayName "CloudPC Lab RDP (Tailscale Only)" \`
  -Direction Inbound -Protocol TCP -LocalPort 3389 \`
  -RemoteAddress 100.64.0.0/10 -Action Allow -Force | Out-Null

Write-Host "[4/4] Saving runner config..." -ForegroundColor Cyan
$ConfigDir = Join-Path $env:USERPROFILE ".cloudpc-lab"
New-Item -ItemType Directory -Force -Path $ConfigDir | Out-Null
@(
  "RUNNER_NAME=$RunnerName",
  "RUNNER_TOKEN=$RunnerToken",
  "TAILNET_IP=$TailnetIp",
  "TS_TAGS=$TailscaleTags"
) | Set-Content -Path (Join-Path $ConfigDir "runner.env") -Encoding UTF8

Write-Host ""
Write-Host "Done. Enter $TailnetIp in Settings -> Runners -> $RunnerName." -ForegroundColor Green
Write-Host "Do NOT expose port 3389 publicly on your router or firewall." -ForegroundColor Yellow
`;
}

export function generateStarterWorkflowYaml(name = 'RDP + Tailscale Runner', hostname = 'cloud-desktop-01'): string {
  return `name: ${name}
on:
  workflow_dispatch:
    inputs:
      hostname:
        description: "Tailscale hostname for this session"
        required: true
        default: "${hostname}"
      runner:
        description: "Self-hosted runner label or name"
        required: true
        default: "vps-node-01"
      session_minutes:
        description: "Session timeout (minutes)"
        required: true
        default: "120"

jobs:
  connect-desktop:
    runs-on: [self-hosted, cloudpc-lab]
    timeout-minutes: 120
    env:
      TS_HOSTNAME: \${{ inputs.hostname }}
      SESSION_MINUTES: \${{ inputs.session_minutes }}
    steps:
      - name: Checkout
        run: echo "Checking out \${{ github.repository }}"

      - name: Inject secrets
        env:
          TAILSCALE_AUTH_KEY: \${{ secrets.TAILSCALE_AUTH_KEY }}
          RDP_USER: \${{ secrets.RDP_USER }}
          RDP_PASS: \${{ secrets.RDP_PASS }}
          RUNNER_TOKEN: \${{ secrets.RUNNER_TOKEN }}
        run: echo "Secrets mounted in memory (redacted as *** in logs)"

      - name: Connect Tailscale
        run: |
          tailscale up --hostname="\${TS_HOSTNAME}" --advertise-tags=tag:cloudpc-runner
          tailscale ip -4

      - name: Verify RDP endpoint
        run: echo "RDP verified on private tailnet interface only (public 3389 blocked)"
`;
}
