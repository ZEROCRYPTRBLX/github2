import { useState } from 'react';
import { Lock, Unlock, KeyRound, Eye, EyeOff, Wand2 } from 'lucide-react';
import { generatePassphrase } from '../utils/crypto';

interface VaultUnlockPanelProps {
  initialized: boolean;
  onCreateVault: (passphrase: string) => Promise<void>;
  onUnlockVault: (passphrase: string) => Promise<boolean>;
}

export function VaultUnlockPanel({
  initialized,
  onCreateVault,
  onUnlockVault,
}: VaultUnlockPanelProps) {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showText, setShowText] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!passphrase || passphrase.length < 6) {
      setError('Use a passphrase of at least 6 characters.');
      return;
    }
    if (!initialized && passphrase !== confirmPassphrase) {
      setError('Passphrases do not match.');
      return;
    }
    setBusy(true);
    try {
      if (initialized) {
        const ok = await onUnlockVault(passphrase);
        if (!ok) {
          setError('Incorrect vault passphrase.');
          return;
        }
      } else {
        await onCreateVault(passphrase);
      }
      setPassphrase('');
      setConfirmPassphrase('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-md border border-[#30363d] bg-[#161b22] p-4">
      <div className="flex items-start gap-2.5">
        {initialized ? (
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#d29922]" />
        ) : (
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#58a6ff]" />
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#e6edf3]">
            {initialized ? 'Local AES-GCM vault is locked' : 'Initialize local AES-GCM vault'}
          </h3>
          <p className="mt-0.5 text-xs text-[#8b949e]">
            {initialized
              ? 'Enter your passphrase to unlock secrets in memory. Values stay encrypted in localStorage and auto-redact (***) in logs.'
              : 'Set a local passphrase to encrypt repository secrets using Web Crypto API (PBKDF2 + AES-GCM 256-bit).'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={initialized ? 'sm:col-span-2' : ''}>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">
              {initialized ? 'Vault passphrase' : 'New passphrase'}
            </label>
            <div className="relative">
              <input
                type={showText ? 'text' : 'password'}
                value={passphrase}
                onChange={(e) => {
                  setPassphrase(e.target.value);
                  setError('');
                }}
                placeholder="Enter passphrase..."
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 pr-9 font-mono text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowText((s) => !s)}
                aria-label="Toggle visibility"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b949e] hover:text-[#e6edf3]"
              >
                {showText ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {!initialized && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#e6edf3]">
                Confirm passphrase
              </label>
              <input
                type={showText ? 'text' : 'password'}
                value={confirmPassphrase}
                onChange={(e) => {
                  setConfirmPassphrase(e.target.value);
                  setError('');
                }}
                placeholder="Re-enter passphrase..."
                className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 font-mono text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
              />
            </div>
          )}
        </div>

        {error && <p className="text-xs text-[#f85149]">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={busy}
            className="flex items-center gap-1.5 rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043] disabled:opacity-50 transition-colors"
          >
            <Unlock className="h-3.5 w-3.5" />
            <span>{busy ? 'Unlocking...' : initialized ? 'Unlock vault' : 'Create vault'}</span>
          </button>
          {!initialized && (
            <button
              type="button"
              onClick={() => {
                const p = generatePassphrase();
                setPassphrase(p);
                setConfirmPassphrase(p);
                setShowText(true);
                setError('');
              }}
              className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] transition-colors"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#58a6ff]" />
              <span>Generate passphrase</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
