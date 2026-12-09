import React, { useState } from 'react';
import { DevArtifactItem, ItemExplanation } from '../types';
import { formatBytes } from '../data/mockSystemData';
import {
  Boxes,
  CheckSquare,
  Square,
  FolderSearch,
  Trash2,
  RefreshCw,
  Clock,
  Terminal,
  ShieldCheck,
  Eye,
  RotateCcw,
  HelpCircle,
  Sparkles,
  X,
  Code2,
} from 'lucide-react';

interface DevArtifactCleanerProps {
  items: DevArtifactItem[];
  scannedRoots: string[];
  isScanning: boolean;
  onScan: (targetFolder?: string) => void;
  onToggleItem: (id: string) => void;
  onSelectByFilter: (ids: string[], select: boolean) => void;
  onCleanSelected: (options: { paths: string[]; dryRun?: boolean; moveToRecycleBin?: boolean }) => Promise<{
    freedBytes: number;
    deletedCount: number;
    logs: string[];
    dryRun: boolean;
  } | null>;
}

export const DevArtifactCleaner: React.FC<DevArtifactCleanerProps> = ({
  items,
  scannedRoots,
  isScanning,
  onScan,
  onToggleItem,
  onSelectByFilter,
  onCleanSelected,
}) => {
  const [customPath, setCustomPath] = useState<string>('');
  const [staleDaysFilter, setStaleDaysFilter] = useState<number>(0);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [moveToRecycleBin, setMoveToRecycleBin] = useState<boolean>(true);
  const [dryRunLogs, setDryRunLogs] = useState<string[] | null>(null);
  const [dryRunSummary, setDryRunSummary] = useState<{ bytes: number; count: number } | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [explanations, setExplanations] = useState<Record<string, ItemExplanation>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);

  const filteredItems = items.filter((item) => {
    const matchesStale = item.daysStale >= staleDaysFilter;
    const matchesType = typeFilter === 'all' || item.artifactType === typeFilter;
    return matchesStale && matchesType;
  });

  const selectedItems = items.filter((i) => i.selected);
  const selectedBytes = selectedItems.reduce((acc, i) => acc + i.sizeBytes, 0);
  const totalBytes = items.reduce((acc, i) => acc + i.sizeBytes, 0);

  const getArtifactBadge = (type: DevArtifactItem['artifactType']) => {
    switch (type) {
      case 'node_modules':
        return { label: 'Node.js 依赖', color: 'text-emerald-300 bg-emerald-950/50 border-emerald-800/40' };
      case 'rust_target':
        return { label: 'Rust / Maven 构建', color: 'text-amber-300 bg-amber-950/50 border-amber-800/40' };
      case 'python_venv':
        return { label: 'Python 虚拟环境', color: 'text-blue-300 bg-blue-950/50 border-blue-800/40' };
      case 'python_cache':
        return { label: 'Python 字节码缓存', color: 'text-sky-300 bg-sky-950/50 border-sky-800/40' };
      case 'frontend_build':
        return { label: '前端构建产物', color: 'text-cyan-300 bg-cyan-950/50 border-cyan-800/40' };
      case 'java_gradle':
        return { label: 'Java / Gradle', color: 'text-purple-300 bg-purple-950/50 border-purple-800/40' };
      default:
        return { label: '.NET 编译产物', color: 'text-indigo-300 bg-indigo-950/50 border-indigo-800/40' };
    }
  };

  const handleDryRun = async () => {
    if (selectedItems.length === 0) return;
    setIsProcessing(true);
    try {
      const res = await onCleanSelected({
        paths: selectedItems.map((i) => i.path),
        dryRun: true,
        moveToRecycleBin,
      });
      if (res) {
        setDryRunLogs(res.logs);
        setDryRunSummary({ bytes: res.freedBytes, count: res.deletedCount });
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExecuteClean = async () => {
    if (selectedItems.length === 0) return;
    setDryRunLogs(null);
    setDryRunSummary(null);
    setIsProcessing(true);
    try {
      await onCleanSelected({
        paths: selectedItems.map((i) => i.path),
        dryRun: false,
        moveToRecycleBin,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleExplain = async (item: DevArtifactItem) => {
    if (explanations[item.id]) {
      setExplanations((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }
    setExplainingId(item.id);
    try {
      const res = await fetch('/api/ai/explain-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: item.folderName,
          path: item.path,
          category: item.artifactType,
          sizeBytes: item.sizeBytes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.explanation) {
          setExplanations((prev) => ({ ...prev, [item.id]: data.explanation }));
        }
      }
    } finally {
      setExplainingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Control Card */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-white tracking-tight">
                开发者项目构建产物专项清理
              </h2>
              <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 bg-emerald-950/50 border border-emerald-800/40 px-2 py-0.5 rounded">
                <ShieldCheck className="w-3 h-3" />
                仅命中可重建工程产物
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              精准识别长期未动项目的 <code className="text-cyan-300">node_modules</code>、Rust/Maven <code className="text-amber-300">target</code>、Python <code className="text-blue-300">.venv</code>、<code className="text-cyan-300">.next / dist / build</code>，严格校验工程清单文件避免误删源码
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={handleDryRun}
              disabled={selectedItems.length === 0 || isProcessing}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-800/50 rounded-lg transition-colors disabled:opacity-40"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>模拟预演</span>
            </button>

            <button
              onClick={handleExecuteClean}
              disabled={selectedItems.length === 0 || isProcessing}
              className="flex items-center gap-2 px-4 py-1.5 text-xs font-semibold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 rounded-lg shadow-sm disabled:opacity-40 transition-all active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清理选中 ({formatBytes(selectedBytes)})</span>
            </button>
          </div>
        </div>

        {/* Custom Workspace Directory Scanner */}
        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 flex-1 min-w-[260px]">
            <FolderSearch className="w-4 h-4 text-cyan-400 shrink-0" />
            <input
              type="text"
              placeholder="输入代码仓库根目录 (例如 G:\download\github 或 D:\Projects，留空扫描常用项目目录)"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onScan(customPath.trim() || undefined);
              }}
              className="flex-1 px-3 py-1.5 text-xs bg-slate-950/90 border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none font-mono"
            />
          </div>

          <button
            onClick={() => onScan(customPath.trim() || undefined)}
            disabled={isScanning}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? '扫描工程目录中...' : '扫描构建产物'}</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/60 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-500 flex items-center gap-1 mr-1">
              <Clock className="w-3.5 h-3.5" />
              陈旧度:
            </span>
            {[
              { label: '全部', days: 0 },
              { label: '> 7天未改', days: 7 },
              { label: '> 30天未改', days: 30 },
              { label: '> 90天未改', days: 90 },
            ].map((f) => (
              <button
                key={f.days}
                onClick={() => setStaleDaysFilter(f.days)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  staleDaysFilter === f.days
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200 bg-slate-800/60'
                }`}
              >
                {f.label}
              </button>
            ))}

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="ml-2 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs focus:outline-none focus:border-cyan-500"
            >
              <option value="all">全部产物类型</option>
              <option value="node_modules">node_modules</option>
              <option value="rust_target">Rust / Maven target</option>
              <option value="python_venv">Python .venv</option>
              <option value="python_cache">Python __pycache__</option>
              <option value="frontend_build">.next / dist / build</option>
              <option value="java_gradle">Java / Gradle</option>
              <option value="dotnet_build">.NET bin / obj</option>
            </select>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={moveToRecycleBin}
                onChange={(e) => setMoveToRecycleBin(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-emerald-500"
              />
              <RotateCcw className="w-3 h-3 text-emerald-400" />
              <span>优先移入回收站</span>
            </label>

            <span className="text-slate-700">|</span>

            <button
              onClick={() => onSelectByFilter(filteredItems.map((i) => i.id), true)}
              className="text-cyan-400 hover:text-cyan-300"
            >
              全选当前
            </button>
            <button
              onClick={() => onSelectByFilter(filteredItems.map((i) => i.id), false)}
              className="text-slate-400 hover:text-slate-200"
            >
              取消全选
            </button>

            <span className="font-mono text-slate-400">
              总发现: <strong className="text-white">{formatBytes(totalBytes)}</strong>
            </span>
          </div>
        </div>

        {scannedRoots.length > 0 && (
          <div className="text-[11px] font-mono text-slate-500 truncate">
            已扫描根目录: {scannedRoots.join(' | ')}
          </div>
        )}
      </div>

      {/* Dry-run preview panel */}
      {dryRunLogs && dryRunSummary && (
        <div className="bg-slate-900/90 border border-cyan-500/40 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
              <Eye className="w-4 h-4" />
              <span>
                构建产物模拟预演结果：{dryRunSummary.count} 个目录，预计释放 {formatBytes(dryRunSummary.bytes)}（未修改磁盘）
              </span>
            </div>
            <button onClick={() => setDryRunLogs(null)} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="bg-slate-950 rounded-xl p-3 font-mono text-[11px] text-slate-300 max-h-40 overflow-y-auto space-y-1 border border-slate-800">
            {dryRunLogs.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setDryRunLogs(null)}
              className="px-3 py-1.5 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg"
            >
              关闭
            </button>
            <button
              onClick={handleExecuteClean}
              className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg"
            >
              确认执行真实清理
            </button>
          </div>
        </div>
      )}

      {/* Results List */}
      {filteredItems.length === 0 ? (
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
            <Boxes className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-100">未在当前筛选条件下发现冗余构建产物</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            你可以在上方输入你的代码总目录（例如 <code className="text-cyan-300">G:\download\github</code> 或 <code className="text-cyan-300">D:\Projects</code>），点击「扫描构建产物」一键扫描全部项目的 node_modules、Rust target、Python .venv 与 dist 目录。
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredItems.map((item) => {
            const badge = getArtifactBadge(item.artifactType);
            const exp = explanations[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-xl border transition-all ${
                  item.selected
                    ? 'bg-slate-900/90 border-emerald-500/40'
                    : 'bg-slate-900/50 border-slate-800/70 hover:border-slate-700'
                }`}
              >
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      onClick={() => onToggleItem(item.id)}
                      className="mt-0.5 text-slate-400 hover:text-emerald-400 shrink-0"
                    >
                      {item.selected ? (
                        <CheckSquare className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-600" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <Code2 className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span className="text-sm font-semibold text-white truncate">
                          {item.projectName}
                        </span>
                        <span className="text-xs font-mono text-amber-300 bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded">
                          /{item.folderName}
                        </span>
                        <span className={`text-[10px] font-medium border px-2 py-0.5 rounded ${badge.color}`}>
                          {badge.label}
                        </span>
                        {item.daysStale >= 14 && (
                          <span className="text-[10px] font-mono text-amber-400 bg-amber-950/40 border border-amber-800/40 px-1.5 py-0.5 rounded">
                            已闲置 {item.daysStale} 天
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-slate-500 truncate mt-1" title={item.path}>
                        {item.path}
                      </div>

                      <div className="flex items-center flex-wrap gap-3 mt-1.5 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1 font-mono text-emerald-400/90">
                          <Terminal className="w-3 h-3" />
                          恢复命令: {item.rebuildCommand}
                        </span>
                        <span className="text-slate-500 font-mono">
                          最后修改: {item.lastModified}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right font-mono">
                      <div className="text-sm font-bold text-emerald-300 tabular-nums">
                        {formatBytes(item.sizeBytes)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {item.fileCount.toLocaleString()} 个文件
                      </div>
                    </div>

                    <button
                      onClick={() => handleExplain(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800 transition-colors"
                      title="安全解读此构建目录"
                    >
                      {explainingId === item.id ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                      ) : (
                        <HelpCircle className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {exp && (
                  <div className="mx-4 mb-3 p-3 rounded-xl bg-cyan-950/25 border border-cyan-800/40 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{exp.safetyVerdict}</span>
                    </div>
                    <p className="text-slate-300">{exp.whatIsIt}</p>
                    <p className="text-slate-400">{exp.impactAfterDelete}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
