import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { copyToClipboard, downloadFile } from '../utils/downloads';

interface CodeBlockProps {
  code: string;
  filename?: string;
  languageLabel?: string;
  maxHeightClass?: string;
  onNotify: (title: string, description?: string) => void;
}

export function CodeBlock({
  code,
  filename,
  languageLabel,
  maxHeightClass = 'max-h-96',
  onNotify,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      onNotify('Copied', filename ? `${filename} copied to clipboard.` : 'Copied to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    if (!filename) return;
    downloadFile(filename, code);
    onNotify('Downloaded', `Saved ${filename}.`);
  };

  return (
    <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
      <div className="flex items-center justify-between gap-2 border-b border-[#30363d] bg-[#161b22] px-3 py-2">
        <span className="truncate font-mono text-xs text-[#8b949e]">
          {filename || languageLabel || 'code'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {filename && (
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#3fb950]" />
                <span className="text-[#3fb950]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className={`${maxHeightClass} overflow-auto p-3.5 font-mono text-xs leading-relaxed text-[#e6edf3]`}>
        <code>{code}</code>
      </pre>
    </div>
  );
}
