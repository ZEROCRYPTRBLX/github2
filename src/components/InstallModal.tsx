import { Share, PlusSquare, MoreVertical, Smartphone } from 'lucide-react';
import { Modal } from './Modal';

interface InstallModalProps {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
}

export function InstallModal({ open, onClose, isIOS }: InstallModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install CloudPC Lab"
      subtitle="Add to your home screen for standalone fullscreen launch and offline caching."
      maxWidth="md"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-md bg-[#238636] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043] transition-colors"
        >
          Done
        </button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-2.5 rounded-md border border-[#30363d] bg-[#0d1117] p-3 text-xs text-[#8b949e]">
          <Smartphone className="h-4 w-4 text-[#58a6ff] shrink-0 mt-0.5" />
          <span>CloudPC Lab runs offline from cached assets while keeping your Web Crypto vault in local storage.</span>
        </div>

        <div className={`rounded-md border p-3 ${isIOS ? 'border-[#58a6ff] bg-[#0d1117]' : 'border-[#30363d] bg-[#0d1117]'}`}>
          <h3 className="text-xs font-semibold text-[#e6edf3]">iPhone / iPad (Safari)</h3>
          <ol className="mt-2 space-y-1.5 text-xs text-[#8b949e]">
            <li className="flex items-center gap-2">
              <Share className="h-3.5 w-3.5 text-[#58a6ff] shrink-0" />
              <span>1. Tap <strong className="text-[#e6edf3]">Share</strong> in Safari.</span>
            </li>
            <li className="flex items-center gap-2">
              <PlusSquare className="h-3.5 w-3.5 text-[#58a6ff] shrink-0" />
              <span>2. Select <strong className="text-[#e6edf3]">Add to Home Screen</strong>.</span>
            </li>
            <li className="pl-5.5">3. Tap <strong className="text-[#e6edf3]">Add</strong>.</li>
          </ol>
        </div>

        <div className={`rounded-md border p-3 ${!isIOS ? 'border-[#58a6ff] bg-[#0d1117]' : 'border-[#30363d] bg-[#0d1117]'}`}>
          <h3 className="text-xs font-semibold text-[#e6edf3]">Android / Desktop (Chrome, Edge)</h3>
          <ol className="mt-2 space-y-1.5 text-xs text-[#8b949e]">
            <li className="flex items-center gap-2">
              <MoreVertical className="h-3.5 w-3.5 text-[#58a6ff] shrink-0" />
              <span>1. Open the browser menu or address bar install icon.</span>
            </li>
            <li className="pl-5.5">2. Click <strong className="text-[#e6edf3]">Install CloudPC Lab</strong>.</li>
          </ol>
        </div>
      </div>
    </Modal>
  );
}
