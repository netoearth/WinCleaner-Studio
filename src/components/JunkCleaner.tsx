import React, { useState } from 'react';
import { CleanerCategory, CleanerRule, DryRunReport, ItemExplanation } from '../types';
import { formatBytes } from '../data/mockSystemData';
import {
  CheckSquare,
  Square,
  ChevronDown,
  ChevronRight,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  Info,
  FolderOpen,
  RefreshCw,
  Cpu,
  Globe,
  HardDrive,
  Terminal,
  Sparkles,
  Eye,
  HelpCircle,
  Brain,
  AppWindow,
  X,
  RotateCcw,
} from 'lucide-react';

interface JunkCleanerProps {
  rules: CleanerRule[];
  onToggleRule: (id: string) => void;
  onSelectAll: (select: boolean) => void;
  onSelectSafeOnly: () => void;
  onCleanSelected: (options?: { moveToRecycleBin?: boolean }) => void;
  onRescan: () => void;
  isScanning: boolean;
}

export const JunkCleaner: React.FC<JunkCleanerProps> = ({
  rules,
  onToggleRule,
  onSelectAll,
  onSelectSafeOnly,
  onCleanSelected,
  onRescan,
  isScanning,
}) => {
  const [expandedRules, setExpandedRules] = useState<Record<string, boolean>>({});
  const [activeCategory, setActiveCategory] = useState<'all' | CleanerCategory>('all');
  const [onlyNonZero, setOnlyNonZero] = useState<boolean>(false);
  const [moveToRecycleBin, setMoveToRecycleBin] = useState<boolean>(false);

  // Dry-run preview state
  const [isDryRunning, setIsDryRunning] = useState<boolean>(false);
  const [dryRunReport, setDryRunReport] = useState<DryRunReport | null>(null);

  // Item safety explanation state
  const [explanations, setExplanations] = useState<Record<string, ItemExplanation>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedRules((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDryRun = async () => {
    const selectedIds = rules.filter((r) => r.selected).map((r) => r.id);
    if (selectedIds.length === 0) return;
    setIsDryRunning(true);
    try {
      const res = await fetch('/api/system/clean', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryIds: selectedIds, dryRun: true }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.preview) {
          setDryRunReport(data.preview);
        }
      }
    } catch {
      // Ignore network error
    } finally {
      setIsDryRunning(false);
    }
  };

  const handleExplainRule = async (rule: CleanerRule) => {
    if (explanations[rule.id]) {
      setExplanations((prev) => {
        const next = { ...prev };
        delete next[rule.id];
        return next;
      });
      return;
    }

    setExplainingId(rule.id);
    try {
      const res = await fetch('/api/ai/explain-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: rule.id,
          name: rule.name,
          path: rule.pathPattern,
          category: rule.category,
          sizeBytes: rule.sizeBytes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.explanation) {
          setExplanations((prev) => ({ ...prev, [rule.id]: data.explanation }));
        }
      }
    } catch {
      // Ignore
    } finally {
      setExplainingId(null);
    }
  };

  const filteredRules = rules.filter((r) => {
    const matchCat = activeCategory === 'all' || r.category === activeCategory;
    const matchNonZero = !onlyNonZero || r.sizeBytes > 0 || r.fileCount > 0;
    return matchCat && matchNonZero;
  });

  const selectedRules = rules.filter((r) => r.selected);
  const selectedCount = selectedRules.length;
  const selectedSizeBytes = selectedRules.reduce((acc, r) => acc + r.sizeBytes, 0);
  const selectedCautionCount = selectedRules.filter((r) => r.risk === 'caution' || r.risk === 'notice').length;

  const getCategorySize = (cat: 'all' | CleanerCategory) =>
    rules.filter((r) => cat === 'all' || r.category === cat).reduce((acc, r) => acc + r.sizeBytes, 0);

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'windows':
        return <HardDrive className="w-4 h-4 text-blue-400" />;
      case 'browser':
        return <Globe className="w-4 h-4 text-cyan-400" />;
      case 'app':
        return <AppWindow className="w-4 h-4 text-amber-400" />;
      case 'developer':
        return <Terminal className="w-4 h-4 text-emerald-400" />;
      case 'ai_models':
        return <Brain className="w-4 h-4 text-purple-400" />;
      default:
        return <Cpu className="w-4 h-4 text-slate-400" />;
    }
  };

  const getRiskBadge = (risk: 'safe' | 'caution' | 'notice') => {
    if (risk === 'safe') {
      return (
        <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 bg-emerald-950/50 border border-emerald-800/40 px-2 py-0.5 rounded">
          <ShieldCheck className="w-3 h-3" />
          安全清理
        </span>
      );
    }
    if (risk === 'notice') {
      return (
        <span className="flex items-center gap-1 text-[11px] font-medium text-amber-300 bg-amber-950/50 border border-amber-800/40 px-2 py-0.5 rounded">
          <Info className="w-3 h-3" />
          按需留意
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1 text-[11px] font-medium text-rose-300 bg-rose-950/50 border border-rose-800/40 px-2 py-0.5 rounded">
        <AlertTriangle className="w-3 h-3" />
        谨慎确认
      </span>
    );
  };

  const categoryTabs: Array<{ id: 'all' | CleanerCategory; label: string }> = [
    { id: 'all', label: `全部规则 (${rules.length})` },
    { id: 'windows', label: 'Windows 系统' },
    { id: 'browser', label: '多浏览器缓存' },
    { id: 'app', label: '常用软件 / IM' },
    { id: 'developer', label: '开发者全局缓存' },
    { id: 'ai_models', label: '本地 AI 大模型' },
  ];

  return (
    <div className="space-y-4">
      {/* Control Header */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-white tracking-tight">深度系统、应用、开发与 AI 缓存清理</h2>
              <span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/50 border border-cyan-800/40 px-2 py-0.5 rounded">
                35+ 真实规则引擎
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              覆盖 Windows 更新/着色器/崩溃日志、五大浏览器、微信/Discord/VS Code/Steam/Adobe、全栈包管理器与本地 AI 模型缓存，高风险项默认不勾选
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={onRescan}
              disabled={isScanning}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-cyan-400' : ''}`} />
              <span>重新扫描</span>
            </button>

            <button
              onClick={handleDryRun}
              disabled={selectedCount === 0 || isDryRunning}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-800/50 rounded-lg transition-colors disabled:opacity-40"
              title="安全预演：统计选中项真实可清理路径与大小，不删除任何文件"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isDryRunning ? '预演扫描中...' : '模拟预演 (Dry-Run)'}</span>
            </button>

            <button
              onClick={() => {
                setDryRunReport(null);
                onCleanSelected({ moveToRecycleBin });
              }}
              disabled={selectedCount === 0}
              className="flex items-center gap-2 px-4 py-1.5 text-xs font-semibold text-slate-950 bg-gradient-to-r from-cyan-400 to-blue-400 hover:from-cyan-300 hover:to-blue-300 rounded-lg shadow-sm shadow-cyan-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>立即清理 ({formatBytes(selectedSizeBytes)})</span>
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
          <div className="flex items-center gap-1.5 flex-wrap">
            {categoryTabs.map((tab) => {
              const catBytes = getCategorySize(tab.id);
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    isActive
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <span>{tab.label}</span>
                  {catBytes > 0 && (
                    <span className="text-[10px] font-mono opacity-80">
                      {formatBytes(catBytes)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap text-xs">
            <label className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyNonZero}
                onChange={(e) => setOnlyNonZero(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-cyan-500 focus:ring-cyan-500/30"
              />
              <span>仅看有空间可释放项</span>
            </label>

            <span className="text-slate-700">|</span>

            <label
              className="flex items-center gap-1.5 text-slate-400 hover:text-slate-200 cursor-pointer select-none"
              title="开启后优先将可清理缓存移入 Windows 回收站，支持误操作还原"
            >
              <input
                type="checkbox"
                checked={moveToRecycleBin}
                onChange={(e) => setMoveToRecycleBin(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500/30"
              />
              <RotateCcw className="w-3 h-3 text-emerald-400" />
              <span>优先移入回收站</span>
            </label>

            <span className="text-slate-700">|</span>

            <button
              onClick={onSelectSafeOnly}
              className="text-emerald-400 hover:text-emerald-300 transition-colors font-medium"
            >
              仅选安全项
            </button>
            <span className="text-slate-700">/</span>
            <button
              onClick={() => onSelectAll(true)}
              className="text-slate-400 hover:text-cyan-400 transition-colors"
            >
              全选
            </button>
            <span className="text-slate-700">/</span>
            <button
              onClick={() => onSelectAll(false)}
              className="text-slate-400 hover:text-slate-200 transition-colors"
            >
              清空
            </button>
          </div>
        </div>

        {/* Warning banner when notice/caution items are checked */}
        {selectedCautionCount > 0 && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-800/40 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              当前已勾选 {selectedCautionCount} 项「按需留意 / 谨慎确认」规则（例如 AI 模型权重、Gradle/Maven 仓库或 Prefetch），建议先点击「模拟预演」核对路径后再清理。
            </span>
          </div>
        )}
      </div>

      {/* Dry-Run Preview Report Panel */}
      {dryRunReport && (
        <div className="bg-slate-900/90 border border-cyan-500/40 rounded-2xl p-4 space-y-3 shadow-lg shadow-cyan-500/5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">模拟预演报告 (Dry-Run — 尚未删除任何文件)</h3>
              <span className="text-xs font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-800/50 px-2 py-0.5 rounded">
                预计释放 {formatBytes(dryRunReport.totalBytes)} · {dryRunReport.totalFiles.toLocaleString()} 个文件
              </span>
            </div>
            <button
              onClick={() => setDryRunReport(null)}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {dryRunReport.items.length === 0 ? (
            <p className="text-xs text-slate-400">当前勾选的规则在本机未检测到待删除文件。</p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70 bg-slate-950/60 rounded-xl border border-slate-800">
              {dryRunReport.items.map((item) => (
                <div key={item.id} className="px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-200 truncate">{item.name}</span>
                      {getRiskBadge(item.risk)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {item.paths.join(' ; ')}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono">
                    <div className="text-cyan-300 font-semibold">{formatBytes(item.bytes)}</div>
                    <div className="text-[10px] text-slate-500">{item.files} 个文件</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              onClick={() => setDryRunReport(null)}
              className="px-3 py-1.5 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg"
            >
              取消预演
            </button>
            <button
              onClick={() => {
                setDryRunReport(null);
                onCleanSelected({ moveToRecycleBin });
              }}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-slate-950 bg-gradient-to-r from-cyan-400 to-blue-400 hover:from-cyan-300 hover:to-blue-300 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>确认执行真实清理</span>
            </button>
          </div>
        </div>
      )}

      {/* Rules List */}
      <div className="space-y-2.5">
        {filteredRules.map((rule) => {
          const isExpanded = !!expandedRules[rule.id];
          const explanation = explanations[rule.id];

          return (
            <div
              key={rule.id}
              className={`rounded-xl border transition-all duration-200 ${
                rule.selected
                  ? 'bg-slate-900/90 border-slate-700/80 shadow-sm'
                  : 'bg-slate-900/40 border-slate-800/60 opacity-85 hover:opacity-100'
              }`}
            >
              <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {/* Checkbox */}
                  <button
                    onClick={() => onToggleRule(rule.id)}
                    className="mt-0.5 text-slate-400 hover:text-cyan-400 transition-colors shrink-0"
                  >
                    {rule.selected ? (
                      <CheckSquare className="w-5 h-5 text-cyan-400" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-600" />
                    )}
                  </button>

                  {/* Icon & Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2">
                      {getCategoryIcon(rule.category)}
                      <h3 className="text-sm font-semibold text-slate-100 truncate">
                        {rule.name}
                      </h3>
                      {getRiskBadge(rule.risk)}
                      {rule.rebuildable && (
                        <span className="text-[10px] font-mono text-slate-400 bg-slate-800/80 border border-slate-700/60 px-1.5 py-0.5 rounded">
                          可自动重建
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400 mt-1 line-clamp-1">
                      {rule.description}
                    </p>

                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1 mt-2 text-[11px] font-mono text-slate-500">
                      <span className="flex items-center gap-1 text-slate-400 truncate max-w-md" title={rule.pathPattern}>
                        <FolderOpen className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{rule.pathPattern}</span>
                      </span>
                      <span className="text-cyan-500/80 hidden md:inline">
                        {rule.win32ApiNote}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Stats & Actions */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-sm font-bold font-mono tabular-nums ${
                        rule.sizeBytes > 0 ? 'text-white' : 'text-slate-500'
                      }`}
                    >
                      {formatBytes(rule.sizeBytes)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {rule.fileCount.toLocaleString()} 个文件
                    </div>
                  </div>

                  <button
                    onClick={() => handleExplainRule(rule)}
                    className={`p-1.5 rounded-lg border transition-colors ${
                      explanation
                        ? 'text-cyan-300 bg-cyan-950/60 border-cyan-700/60'
                        : 'text-slate-400 hover:text-cyan-300 hover:bg-slate-800 border-transparent'
                    }`}
                    title="安全解读：了解这是什么、是否安全及删除影响"
                  >
                    {explainingId === rule.id ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
                    ) : (
                      <HelpCircle className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    onClick={() => toggleExpand(rule.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                    title="展开查看命中的真实物理文件样本"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Inline Safety Explanation Panel */}
              {explanation && (
                <div className="mx-4 mb-3.5 p-3 rounded-xl bg-cyan-950/25 border border-cyan-800/40 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>安全解读 · {explanation.safetyVerdict}</span>
                    </div>
                    <button
                      onClick={() => handleExplainRule(rule)}
                      className="text-slate-500 hover:text-slate-300"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-slate-300">
                    <span className="text-slate-500">用途说明：</span>
                    {explanation.whatIsIt}
                  </p>
                  <p className="text-slate-300">
                    <span className="text-slate-500">删除影响：</span>
                    {explanation.impactAfterDelete}
                  </p>
                </div>
              )}

              {/* Expanded File Details */}
              {isExpanded && (
                <div className="border-t border-slate-800/80 bg-slate-950/60 px-4 py-3 rounded-b-xl space-y-2">
                  {rule.paths && rule.paths.length > 0 && (
                    <div className="text-[11px] font-mono text-slate-400 space-y-0.5 pb-2 border-b border-slate-800/70">
                      <div className="text-slate-500">本机命中的真实目录 ({rule.paths.length}):</div>
                      {rule.paths.map((p) => (
                        <div key={p} className="text-cyan-400/90 truncate">
                          • {p}
                        </div>
                      ))}
                    </div>
                  )}

                  {rule.files.length === 0 ? (
                    <div className="text-[11px] font-mono text-slate-500 py-1">
                      当前本机路径下未发现残留文件（0 B）。
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                        <span>真实磁盘文件样本</span>
                        <span>修改日期 / 文件大小</span>
                      </div>
                      <div className="space-y-1.5">
                        {rule.files.map((file) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between text-xs py-1 px-2 rounded bg-slate-900/50 border border-slate-800/50 hover:border-slate-700/70"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-cyan-500/70 shrink-0" />
                              <span className="font-mono text-slate-300 truncate" title={file.path}>
                                {file.path}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                              <span className="hidden sm:inline text-slate-500">{file.modified}</span>
                              <span className="text-cyan-300 font-semibold">{formatBytes(file.sizeBytes)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
