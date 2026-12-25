import { useMemo, useRef, useState } from 'react';
import {
  GitBranch,
  ChevronDown,
  Plus,
  Upload,
  Code2,
  Folder,
  FileText,
  History,
  Copy,
  Check,
  Download,
  Pencil,
  Trash2,
  BookOpen,
  Terminal,
  FileJson,
  ChevronRight,
  X,
} from 'lucide-react';
import type { Repository, RepoFile } from '../../types';
import { copyToClipboard, downloadFile, downloadJSON, formatRelativeTime } from '../../utils/downloads';
import { generateStarterWorkflowYaml } from '../../utils/scripts';
import { MarkdownPreview } from '../MarkdownPreview';
import { ConfirmModal } from '../ConfirmModal';
import { Modal } from '../Modal';

interface CodeTabProps {
  repo: Repository;
  onSaveFile: (repoId: string, path: string, content: string, commitMessage: string, existingFileId?: string) => void;
  onDeleteFile: (repoId: string, fileId: string) => void;
  onCreateBranch: (repoId: string, branchName: string) => void;
  onOpenRunnerSetup: () => void;
  onNotify: (title: string, description?: string, kind?: 'success' | 'info' | 'warn' | 'error') => void;
}

interface TreeEntry {
  kind: 'dir' | 'file';
  name: string;
  fullPath: string;
  file?: RepoFile;
  commitMessage: string;
  updatedAt: string;
}

export function CodeTab({
  repo,
  onSaveFile,
  onDeleteFile,
  onCreateBranch,
  onOpenRunnerSetup,
  onNotify,
}: CodeTabProps) {
  const [branch, setBranch] = useState(repo.defaultBranch);
  const [branchOpen, setBranchOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [addFileOpen, setAddFileOpen] = useState(false);
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [currentDir, setCurrentDir] = useState('');
  const [openFileId, setOpenFileId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draftContent, setDraftContent] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [copiedClone, setCopiedClone] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);
  const [newFileModal, setNewFileModal] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');
  const [newFileContent, setNewFileContent] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<RepoFile | null>(null);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const activeFile = repo.files.find((f) => f.id === openFileId) || null;
  const readmeFile = repo.files.find((f) => f.path.toLowerCase() === 'readme.md') || null;

  const entries = useMemo<TreeEntry[]>(() => {
    const prefix = currentDir ? `${currentDir}/` : '';
    const dirs = new Map<string, { commitMessage: string; updatedAt: string }>();
    const files: TreeEntry[] = [];

    for (const f of repo.files) {
      if (!f.path.startsWith(prefix)) continue;
      const rest = f.path.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash !== -1) {
        const dirName = rest.slice(0, slash);
        const existing = dirs.get(dirName);
        if (!existing || new Date(f.updatedAt) > new Date(existing.updatedAt)) {
          dirs.set(dirName, { commitMessage: f.commitMessage, updatedAt: f.updatedAt });
        }
      } else {
        files.push({
          kind: 'file',
          name: rest,
          fullPath: f.path,
          file: f,
          commitMessage: f.commitMessage,
          updatedAt: f.updatedAt,
        });
      }
    }

    const dirEntries: TreeEntry[] = Array.from(dirs.entries())
      .map(([name, meta]) => ({
        kind: 'dir' as const,
        name,
        fullPath: prefix + name,
        commitMessage: meta.commitMessage,
        updatedAt: meta.updatedAt,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    files.sort((a, b) => a.name.localeCompare(b.name));
    return [...dirEntries, ...files];
  }, [repo.files, currentDir]);

  const cloneUrl = `https://cloudpc.local/${repo.owner}/${repo.name}.git`;

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    Array.from(list).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const targetPath = currentDir ? `${currentDir}/${file.name}` : file.name;
        onSaveFile(repo.id, targetPath, text, `chore: upload ${file.name}`);
      };
      reader.readAsText(file);
    });
    if (uploadInputRef.current) uploadInputRef.current.value = '';
    setAddFileOpen(false);
  };

  const handleCreateBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newBranchName.trim().toLowerCase().replace(/[^a-z0-9/_-]/g, '-');
    if (!cleaned) return;
    onCreateBranch(repo.id, cleaned);
    setBranch(cleaned);
    setNewBranchName('');
    setBranchOpen(false);
  };

  const handleOpenFile = (file: RepoFile) => {
    setOpenFileId(file.id);
    setDraftContent(file.content);
    setCommitMsg(`Update ${file.path}`);
    setIsEditing(false);
  };

  const handleSaveEdit = () => {
    if (!activeFile) return;
    onSaveFile(
      repo.id,
      activeFile.path,
      draftContent,
      commitMsg.trim() || `Update ${activeFile.path}`,
      activeFile.id
    );
    setIsEditing(false);
  };

  const handleDownloadRepoBundle = () => {
    downloadJSON(`${repo.name}-bundle.json`, {
      owner: repo.owner,
      name: repo.name,
      branch,
      files: repo.files,
      exportedAt: new Date().toISOString(),
    });
    onNotify('Downloaded', `Saved ${repo.name}-bundle.json.`, 'success');
    setCodeDrawerOpen(false);
  };

  const openCreateNewFile = () => {
    const prefix = currentDir ? `${currentDir}/` : '';
    setNewFilePath(prefix);
    setNewFileContent('');
    setAddFileOpen(false);
    setNewFileModal(true);
  };

  const submitNewFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFilePath.trim().replace(/^\/+/, '');
    if (!cleaned) return;
    const content =
      newFileContent ||
      (cleaned.endsWith('.yml') || cleaned.endsWith('.yaml')
        ? generateStarterWorkflowYaml('Custom Workflow', `${repo.name}-01`)
        : `# ${cleaned}\n`);
    onSaveFile(repo.id, cleaned, content, `Create ${cleaned}`);
    setNewFileModal(false);
    setNewFilePath('');
    setNewFileContent('');
  };

  const breadcrumbs = currentDir ? currentDir.split('/') : [];

  // Single File Viewer / Inline Editor
  if (activeFile) {
    const fileLines = activeFile.content.split(/\r?\n/);
    const parts = activeFile.path.split('/');
    return (
      <div className="space-y-4">
        {/* Path Breadcrumb + Back */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <button
              type="button"
              onClick={() => {
                setOpenFileId(null);
                setIsEditing(false);
              }}
              className="font-semibold text-[#58a6ff] hover:underline"
            >
              {repo.name}
            </button>
            {parts.map((part, idx) => (
              <span key={idx} className="flex items-center gap-1.5">
                <span className="text-[#8b949e]">/</span>
                {idx === parts.length - 1 ? (
                  <span className="font-mono font-semibold text-[#e6edf3]">{part}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentDir(parts.slice(0, idx + 1).join('/'));
                      setOpenFileId(null);
                      setIsEditing(false);
                    }}
                    className="font-mono text-[#58a6ff] hover:underline"
                  >
                    {part}
                  </button>
                )}
              </span>
            ))}
          </div>

          <span className="text-xs text-[#8b949e]">
            Branch: <span className="font-mono text-[#e6edf3]">{branch}</span>
          </span>
        </div>

        <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
          {/* File Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#30363d] bg-[#161b22] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-[#8b949e] min-w-0">
              <span className="font-mono text-[#e6edf3] tabular-nums">
                {fileLines.length} lines
              </span>
              <span>·</span>
              <span className="truncate">{activeFile.commitMessage}</span>
              <span className="hidden sm:inline">· {formatRelativeTime(activeFile.updatedAt)}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(activeFile.content);
                  if (ok) {
                    setCopiedFile(true);
                    onNotify('Copied', `${activeFile.path} copied.`);
                    window.setTimeout(() => setCopiedFile(false), 1800);
                  }
                }}
                className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
              >
                {copiedFile ? <Check className="h-3.5 w-3.5 text-[#3fb950]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedFile ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const fname = activeFile.path.split('/').pop() || 'file.txt';
                  downloadFile(fname, activeFile.content);
                  onNotify('Downloaded', `Saved ${fname}.`);
                }}
                className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-2.5 py-1 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftContent(activeFile.content);
                  setCommitMsg(`Update ${activeFile.path}`);
                  setIsEditing((e) => !e);
                }}
                className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isEditing
                    ? 'border-[#58a6ff] bg-[#58a6ff]/15 text-[#58a6ff]'
                    : 'border-[#30363d] bg-[#21262d] text-[#e6edf3] hover:bg-[#30363d]'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{isEditing ? 'Cancel edit' : 'Edit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(activeFile)}
                aria-label="Delete file"
                className="flex items-center justify-center rounded-md border border-[#30363d] bg-[#21262d] p-1.5 text-[#f85149] hover:bg-[#f85149]/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Code Viewer or Inline Editor */}
          {isEditing ? (
            <div>
              <textarea
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                spellCheck={false}
                rows={18}
                aria-label={`Edit ${activeFile.path}`}
                className="w-full resize-y bg-[#0d1117] p-4 font-mono text-xs leading-relaxed text-[#e6edf3] focus:outline-none"
              />
              <div className="flex flex-col gap-2.5 border-t border-[#30363d] bg-[#161b22] p-3.5 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder="Commit message..."
                  className="flex-1 rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
                  >
                    Commit changes
                  </button>
                </div>
              </div>
            </div>
          ) : activeFile.path.toLowerCase().endsWith('.md') ? (
            <div className="p-5 sm:p-6">
              <MarkdownPreview content={activeFile.content} />
            </div>
          ) : (
            <div className="overflow-x-auto bg-[#0d1117] py-2 font-mono text-xs leading-5">
              <table className="w-full border-collapse">
                <tbody>
                  {fileLines.map((line, i) => (
                    <tr key={i} className="hover:bg-[#161b22]/80">
                      <td className="w-12 select-none pr-4 pl-3 text-right text-[#6e7681] tabular-nums align-top">
                        {i + 1}
                      </td>
                      <td className="pr-4 whitespace-pre text-[#e6edf3]">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <ConfirmModal
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Delete file"
          description={`Remove "${deleteTarget?.path}" from branch ${branch}?`}
          onConfirm={() => {
            if (deleteTarget) {
              onDeleteFile(repo.id, deleteTarget.id);
              setOpenFileId(null);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Branch | Add file | <> Code */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Branch Selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setBranchOpen((o) => !o);
                setAddFileOpen(false);
                setCodeDrawerOpen(false);
              }}
              className="flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] transition-colors whitespace-nowrap"
            >
              <GitBranch className="h-3.5 w-3.5 text-[#8b949e]" />
              <span className="font-mono">{branch}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8b949e]" />
            </button>

            {branchOpen && (
              <div className="absolute left-0 z-30 mt-1.5 w-64 rounded-md border border-[#30363d] bg-[#161b22] shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#30363d] px-3 py-2">
                  <span className="text-xs font-semibold text-[#e6edf3]">Switch branches</span>
                  <button
                    type="button"
                    onClick={() => setBranchOpen(false)}
                    className="text-[#8b949e] hover:text-[#e6edf3]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <ul className="max-h-48 divide-y divide-[#21262d] overflow-y-auto">
                  {repo.branches.map((b) => (
                    <li key={b}>
                      <button
                        type="button"
                        onClick={() => {
                          setBranch(b);
                          setBranchOpen(false);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#e6edf3] hover:bg-[#21262d]"
                      >
                        <Check className={`h-3.5 w-3.5 ${b === branch ? 'text-[#e6edf3]' : 'text-transparent'}`} />
                        <span className="font-mono">{b}</span>
                        {b === repo.defaultBranch && (
                          <span className="ml-auto rounded-full border border-[#30363d] px-1.5 py-0.5 text-[10px] text-[#8b949e]">
                            default
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                <form onSubmit={handleCreateBranch} className="border-t border-[#30363d] p-2 flex gap-1.5">
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    placeholder="New branch..."
                    className="flex-1 min-w-0 rounded-md border border-[#30363d] bg-[#0d1117] px-2 py-1 font-mono text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-[#238636] px-2 py-1 text-xs font-medium text-white hover:bg-[#2ea043]"
                  >
                    Create
                  </button>
                </form>
              </div>
            )}
          </div>

          {currentDir && (
            <div className="flex flex-wrap items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setCurrentDir('')}
                className="font-semibold text-[#58a6ff] hover:underline"
              >
                {repo.name}
              </button>
              {breadcrumbs.map((seg, idx) => (
                <span key={idx} className="flex items-center gap-1">
                  <span className="text-[#8b949e]">/</span>
                  <button
                    type="button"
                    onClick={() => setCurrentDir(breadcrumbs.slice(0, idx + 1).join('/'))}
                    className={
                      idx === breadcrumbs.length - 1
                        ? 'font-mono font-semibold text-[#e6edf3]'
                        : 'font-mono text-[#58a6ff] hover:underline'
                    }
                  >
                    {seg}
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Add file dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setAddFileOpen((o) => !o);
                setBranchOpen(false);
                setCodeDrawerOpen(false);
              }}
              className="flex items-center gap-1 rounded-md border border-[#30363d] bg-[#21262d] px-3 py-1.5 text-xs font-medium text-[#e6edf3] hover:bg-[#30363d] transition-colors whitespace-nowrap"
            >
              <span>Add file</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#8b949e]" />
            </button>
            {addFileOpen && (
              <div className="absolute right-0 z-30 mt-1.5 w-44 rounded-md border border-[#30363d] bg-[#161b22] py-1 shadow-2xl">
                <button
                  type="button"
                  onClick={openCreateNewFile}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#8b949e]" />
                  <span>Create new file</span>
                </button>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#e6edf3] hover:bg-[#21262d]"
                >
                  <Upload className="h-3.5 w-3.5 text-[#8b949e]" />
                  <span>Upload files</span>
                </button>
              </div>
            )}
            <input
              ref={uploadInputRef}
              type="file"
              multiple
              onChange={handleUpload}
              className="hidden"
            />
          </div>

          {/* Green <> Code button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setCodeDrawerOpen((o) => !o);
                setAddFileOpen(false);
                setBranchOpen(false);
              }}
              className="flex items-center gap-1.5 rounded-md bg-[#238636] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043] transition-colors whitespace-nowrap"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Code</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {codeDrawerOpen && (
              <div className="absolute right-0 z-30 mt-1.5 w-80 max-w-[92vw] rounded-md border border-[#30363d] bg-[#161b22] shadow-2xl overflow-hidden">
                <div className="border-b border-[#30363d] px-3.5 py-2.5">
                  <p className="text-xs font-semibold text-[#e6edf3]">Local clone / setup</p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={cloneUrl}
                      className="flex-1 min-w-0 rounded-md border border-[#30363d] bg-[#0d1117] px-2.5 py-1 font-mono text-[11px] text-[#e6edf3]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyToClipboard(`git clone ${cloneUrl}`);
                        if (ok) {
                          setCopiedClone(true);
                          onNotify('Copied', 'Clone command copied (local reference URL).');
                          window.setTimeout(() => setCopiedClone(false), 1800);
                        }
                      }}
                      className="rounded-md border border-[#30363d] bg-[#21262d] p-1.5 text-[#e6edf3] hover:bg-[#30363d]"
                      title="Copy clone command"
                    >
                      {copiedClone ? <Check className="h-3.5 w-3.5 text-[#3fb950]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#8b949e]">
                    Local browser workspace URL. Export JSON or download runner scripts below.
                  </p>
                </div>
                <div className="divide-y divide-[#21262d]">
                  <button
                    type="button"
                    onClick={() => {
                      setCodeDrawerOpen(false);
                      onOpenRunnerSetup();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[#e6edf3] hover:bg-[#21262d]"
                  >
                    <Terminal className="h-4 w-4 text-[#58a6ff]" />
                    <span>Open runner setup scripts</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadRepoBundle}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs text-[#e6edf3] hover:bg-[#21262d]"
                  >
                    <FileJson className="h-4 w-4 text-[#8b949e]" />
                    <span>Download repository JSON</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* File Table */}
      <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
        {/* Latest Commit Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#30363d] bg-[#161b22] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#21262d] border border-[#30363d] text-[10px] font-semibold text-[#e6edf3]">
              {repo.latestCommitAuthor.slice(0, 1).toUpperCase()}
            </span>
            <span className="font-semibold text-[#e6edf3] shrink-0">{repo.latestCommitAuthor}</span>
            <span className="truncate text-[#8b949e]">{repo.latestCommitMessage}</span>
          </div>
          <div className="flex items-center gap-3 text-[#8b949e] shrink-0 tabular-nums">
            <span className="hidden sm:inline font-mono text-[11px]">{repo.latestCommitHash}</span>
            <span className="hidden sm:inline">{formatRelativeTime(repo.updatedAt)}</span>
            <span className="flex items-center gap-1 font-medium text-[#e6edf3]">
              <History className="h-3.5 w-3.5 text-[#8b949e]" />
              <span>{repo.commitCount} commits</span>
            </span>
          </div>
        </div>

        {/* Rows */}
        {currentDir && (
          <button
            type="button"
            onClick={() => {
              const parts = currentDir.split('/');
              parts.pop();
              setCurrentDir(parts.join('/'));
            }}
            className="flex w-full items-center gap-2.5 border-b border-[#21262d] px-4 py-2 text-left text-xs font-mono text-[#58a6ff] hover:bg-[#161b22]"
          >
            <Folder className="h-4 w-4 text-[#58a6ff]" />
            <span>..</span>
          </button>
        )}

        {entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#8b949e]">
            This directory is empty. Use <strong className="text-[#e6edf3]">Add file</strong> to create or upload files.
          </div>
        ) : (
          <ul className="divide-y divide-[#21262d]">
            {entries.map((entry) => (
              <li key={entry.fullPath}>
                <button
                  type="button"
                  onClick={() => {
                    if (entry.kind === 'dir') {
                      setCurrentDir(entry.fullPath);
                    } else if (entry.file) {
                      handleOpenFile(entry.file);
                    }
                  }}
                  className="grid w-full grid-cols-12 items-center gap-2 px-4 py-2.5 text-left text-xs hover:bg-[#161b22] transition-colors"
                >
                  <div className="col-span-8 sm:col-span-5 flex items-center gap-2.5 min-w-0">
                    {entry.kind === 'dir' ? (
                      <Folder className="h-4 w-4 shrink-0 fill-[#58a6ff]/70 text-[#58a6ff]" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-[#8b949e]" />
                    )}
                    <span className="truncate font-medium text-[#e6edf3] hover:text-[#58a6ff]">
                      {entry.name}
                    </span>
                  </div>
                  <div className="hidden sm:block sm:col-span-5 truncate text-[#8b949e]">
                    {entry.commitMessage}
                  </div>
                  <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-1 text-right text-[#8b949e] tabular-nums whitespace-nowrap">
                    <span>{formatRelativeTime(entry.updatedAt)}</span>
                    <ChevronRight className="h-3.5 w-3.5 sm:hidden" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Rendered README.md card on root */}
      {!currentDir && readmeFile && (
        <div className="overflow-hidden rounded-md border border-[#30363d] bg-[#0d1117]">
          <div className="flex items-center justify-between border-b border-[#30363d] bg-[#161b22] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#e6edf3]">
              <BookOpen className="h-4 w-4 text-[#8b949e]" />
              <span>README.md</span>
            </div>
            <button
              type="button"
              onClick={() => {
                handleOpenFile(readmeFile);
                setIsEditing(true);
              }}
              aria-label="Edit README.md"
              className="rounded-md p-1 text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3]"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="p-5 sm:p-6">
            <MarkdownPreview content={readmeFile.content} />
          </div>
        </div>
      )}

      {/* Create New File Modal */}
      <Modal
        open={newFileModal}
        onClose={() => setNewFileModal(false)}
        title="Create new file"
        maxWidth="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewFileModal(false)}
              className="rounded-md border border-[#30363d] bg-[#21262d] px-3.5 py-1.5 text-xs font-medium text-[#e6edf3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-file-gh-form"
              className="rounded-md bg-[#238636] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2ea043]"
            >
              Commit new file
            </button>
          </>
        }
      >
        <form id="new-file-gh-form" onSubmit={submitNewFile} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">File path</label>
            <input
              type="text"
              required
              value={newFilePath}
              onChange={(e) => setNewFilePath(e.target.value)}
              placeholder=".github/workflows/custom.yml"
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] px-3 py-2 font-mono text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#e6edf3]">Contents</label>
            <textarea
              rows={10}
              value={newFileContent}
              onChange={(e) => setNewFileContent(e.target.value)}
              spellCheck={false}
              placeholder="Write file contents..."
              className="w-full rounded-md border border-[#30363d] bg-[#0d1117] p-3 font-mono text-xs text-[#e6edf3] placeholder-[#6e7681] focus:border-[#58a6ff] focus:outline-none"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
