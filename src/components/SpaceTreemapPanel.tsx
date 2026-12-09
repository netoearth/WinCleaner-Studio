import React, { useMemo, useState } from 'react';
import { DriveInfo, ItemExplanation, SpaceNode } from '../types';
import { formatBytes } from '../data/mockSystemData';
import {
  Folder,
  File as FileIcon,
  ArrowUp,
  Search,
  RefreshCw,
  Trash2,
  HelpCircle,
  Sparkles,
  Layers,
  X,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';

interface SpaceTreemapPanelProps {
  rootNode: SpaceNode | null;
  drives: DriveInfo[];
  isScanning: boolean;
  scanDurationMs: number;
  onScanPath: (targetPath?: string) => void;
  onDeleteNode: (node: SpaceNode) => Promise<boolean>;
}

interface LayoutRect {
  node: SpaceNode;
  x: number;
  y: number;
  w: number;
  h: number;
  colorClass: string;
}

const TILE_PALETTE = [
  'bg-cyan-600/80 hover:bg-cyan-500/90 border-cyan-400/40',
  'bg-blue-600/80 hover:bg-blue-500/90 border-blue-400/40',
  'bg-indigo-600/80 hover:bg-indigo-500/90 border-indigo-400/40',
  'bg-emerald-600/80 hover:bg-emerald-500/90 border-emerald-400/40',
  'bg-amber-600/80 hover:bg-amber-500/90 border-amber-400/40',
  'bg-purple-600/80 hover:bg-purple-500/90 border-purple-400/40',
  'bg-rose-600/80 hover:bg-rose-500/90 border-rose-400/40',
  'bg-teal-600/80 hover:bg-teal-500/90 border-teal-400/40',
];

// Simple deterministic strip-partition treemap layout in percentage coordinates (0..100)
function computeTreemapRects(items: SpaceNode[]): LayoutRect[] {
  const valid = items.filter((i) => i.sizeBytes > 0).slice(0, 18);
  const total = valid.reduce((acc, i) => acc + i.sizeBytes, 0);
  if (total <= 0) return [];

  const rects: LayoutRect[] = [];
  let x = 0;
  let y = 0;
  let w = 100;
  let h = 100;
  let remaining = total;

  let idx = 0;
  while (idx < valid.length) {
    const horizontal = w >= h;
    // Pick 1..3 items per strip so aspect ratios stay visually pleasant
    const remainingCount = valid.length - idx;
    const stripSize = remainingCount <= 2 ? remainingCount : idx === 0 && valid[0].sizeBytes / remaining > 0.35 ? 1 : Math.min(3, remainingCount);
    const strip = valid.slice(idx, idx + stripSize);
    const stripBytes = strip.reduce((acc, item) => acc + item.sizeBytes, 0);
    const ratio = remaining > 0 ? stripBytes / remaining : 0;

    if (horizontal) {
      const stripW = w * ratio;
      let curY = y;
      strip.forEach((item, sIdx) => {
        const itemH = stripBytes > 0 ? h * (item.sizeBytes / stripBytes) : 0;
        rects.push({
          node: item,
          x,
          y: curY,
          w: stripW,
          h: itemH,
          colorClass: TILE_PALETTE[(idx + sIdx) % TILE_PALETTE.length],
        });
        curY += itemH;
      });
      x += stripW;
      w = Math.max(0, w - stripW);
    } else {
      const stripH = h * ratio;
      let curX = x;
      strip.forEach((item, sIdx) => {
        const itemW = stripBytes > 0 ? w * (item.sizeBytes / stripBytes) : 0;
        rects.push({
          node: item,
          x: curX,
          y,
          w: itemW,
          h: stripH,
          colorClass: TILE_PALETTE[(idx + sIdx) % TILE_PALETTE.length],
        });
        curX += itemW;
      });
      y += stripH;
      h = Math.max(0, h - stripH);
    }

    remaining = Math.max(0, remaining - stripBytes);
    idx += stripSize;
  }

  return rects;
}

export const SpaceTreemapPanel: React.FC<SpaceTreemapPanelProps> = ({
  rootNode,
  drives,
  isScanning,
  scanDurationMs,
  onScanPath,
  onDeleteNode,
}) => {
  const [pathInput, setPathInput] = useState<string>('');
  const [hoveredNode, setHoveredNode] = useState<SpaceNode | null>(null);
  const [confirmDeleteNode, setConfirmDeleteNode] = useState<SpaceNode | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [explanation, setExplanation] = useState<ItemExplanation | null>(null);
  const [isExplaining, setIsExplaining] = useState<boolean>(false);

  const children = rootNode?.children || [];
  const rects = useMemo(() => computeTreemapRects(children), [children]);

  const handleDrillDown = (node: SpaceNode) => {
    if (!node.isDirectory) return;
    setPathInput(node.path);
    setExplanation(null);
    onScanPath(node.path);
  };

  const handleGoUp = () => {
    if (!rootNode?.path) return;
    const sep = rootNode.path.includes('\\') ? '\\' : '/';
    const cleaned = rootNode.path.replace(/[/\\]+$/, '');
    const lastIdx = cleaned.lastIndexOf(sep);
    if (lastIdx <= 0) {
      if (sep === '/') onScanPath('/');
      return;
    }
    const parent = cleaned.slice(0, lastIdx) || sep;
    const normalizedParent = /^[a-zA-Z]:$/.test(parent) ? `${parent}\\` : parent;
    setPathInput(normalizedParent);
    onScanPath(normalizedParent);
  };

  const handleExplainNode = async (node: SpaceNode) => {
    setIsExplaining(true);
    try {
      const res = await fetch('/api/ai/explain-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: node.name,
          path: node.path,
          category: node.isDirectory ? 'directory' : node.extension || 'file',
          sizeBytes: node.sizeBytes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.explanation) {
          setExplanation(data.explanation);
        }
      }
    } finally {
      setIsExplaining(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteNode) return;
    setIsDeleting(true);
    try {
      const ok = await onDeleteNode(confirmDeleteNode);
      if (ok) {
        setConfirmDeleteNode(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <Layers className="w-4 h-4 text-cyan-400" />
            <h2 className="text-base font-semibold text-white tracking-tight">
              可视化磁盘空间透视树图 (Space Treemap)
            </h2>
            {rootNode && (
              <span className="text-[11px] font-mono text-cyan-300 bg-cyan-950/50 border border-cyan-800/40 px-2 py-0.5 rounded">
                当前目录总计 {formatBytes(rootNode.sizeBytes)} · {scanDurationMs}ms
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            矩形面积按真实磁盘占用比例渲染，点击任意文件夹方块即可逐层下钻定位空间大户，支持一键安全解读与移入回收站
          </p>
        </div>

        {/* Quick Drive Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {drives.map((d) => (
            <button
              key={d.letter}
              onClick={() => {
                const target = d.letter.endsWith(':') ? `${d.letter}\\` : d.letter;
                setPathInput(target);
                onScanPath(target);
              }}
              className="px-2.5 py-1 text-xs font-mono text-slate-300 bg-slate-800 hover:bg-cyan-500/20 hover:text-cyan-300 border border-slate-700 hover:border-cyan-500/40 rounded-lg transition-colors"
            >
              {d.letter}
            </button>
          ))}
        </div>
      </div>

      {/* Navigation & Path Input Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={handleGoUp}
          disabled={!rootNode || isScanning}
          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg disabled:opacity-40"
          title="返回上级目录"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          <span>上级</span>
        </button>

        <div className="flex-1 min-w-[240px] relative">
          <input
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onScanPath(pathInput.trim() || undefined);
            }}
            placeholder={rootNode?.path || '输入要透视的目录路径 (例如 C:\\Users 或 G:\\download)'}
            className="w-full px-3 py-1.5 text-xs font-mono bg-slate-950/90 border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none"
          />
        </div>

        <button
          onClick={() => onScanPath(pathInput.trim() || rootNode?.path)}
          disabled={isScanning}
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all active:scale-95 disabled:opacity-50"
        >
          {isScanning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          <span>{isScanning ? '透视计算中...' : '透视目录'}</span>
        </button>
      </div>

      {/* Current Path Breadcrumb */}
      {rootNode && (
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 bg-slate-950/70 px-3 py-1.5 rounded-lg border border-slate-800/80">
          <div className="truncate">
            <span className="text-slate-500">当前位置: </span>
            <span className="text-cyan-300">{rootNode.path}</span>
          </div>
          {rootNode.truncated && (
            <span className="text-amber-400 shrink-0 ml-2">已按高速预算采样，可点击子目录继续深入精确分析</span>
          )}
        </div>
      )}

      {/* Main Split View: Interactive Treemap + Top Space Hogs List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Interactive Treemap Canvas */}
        <div className="lg:col-span-7 flex flex-col gap-2">
          <div className="relative w-full h-72 sm:h-80 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden select-none">
            {isScanning ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                <RefreshCw className="w-6 h-6 animate-spin text-cyan-400" />
                <span>正在扫描目录树与真实占用空间...</span>
              </div>
            ) : rects.length === 0 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
                <Layers className="w-6 h-6 text-slate-600" />
                <span>点击「透视目录」生成空间分布树图</span>
              </div>
            ) : (
              rects.map((rect) => {
                const showFullText = rect.w > 14 && rect.h > 16;
                const showCompactText = rect.w > 7 && rect.h > 9;
                return (
                  <button
                    key={rect.node.path}
                    type="button"
                    onMouseEnter={() => setHoveredNode(rect.node)}
                    onMouseLeave={() => setHoveredNode(null)}
                    onClick={() => handleDrillDown(rect.node)}
                    style={{
                      left: `${rect.x}%`,
                      top: `${rect.y}%`,
                      width: `${rect.w}%`,
                      height: `${rect.h}%`,
                    }}
                    className={`absolute p-1.5 border text-left transition-all overflow-hidden flex flex-col justify-between ${rect.colorClass} ${
                      rect.node.isDirectory ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    {showCompactText && (
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-white truncate drop-shadow-sm">
                          {rect.node.isDirectory ? (
                            <Folder className="w-3 h-3 shrink-0 opacity-90" />
                          ) : (
                            <FileIcon className="w-3 h-3 shrink-0 opacity-90" />
                          )}
                          <span className="truncate">{rect.node.name}</span>
                        </div>
                        {showFullText && (
                          <div className="text-[10px] font-mono text-white/85 mt-0.5 truncate">
                            {formatBytes(rect.node.sizeBytes)} ({rect.node.percent}%)
                          </div>
                        )}
                      </div>
                    )}
                    {showFullText && rect.node.isDirectory && (
                      <div className="text-[9px] text-white/70 font-mono truncate">
                        点击下钻 · {rect.node.fileCount.toLocaleString()} 文件
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Hover Inspection Bar */}
          <div className="min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800/80 flex items-center justify-between text-[11px] font-mono">
            {hoveredNode ? (
              <>
                <span className="text-slate-300 truncate pr-3">{hoveredNode.path}</span>
                <span className="text-cyan-300 shrink-0">
                  {formatBytes(hoveredNode.sizeBytes)} · {hoveredNode.percent}% · {hoveredNode.fileCount.toLocaleString()} 文件
                </span>
              </>
            ) : (
              <span className="text-slate-500">悬停在任意色块上查看完整路径与体积占比，点击文件夹方块可下钻</span>
            )}
          </div>
        </div>

        {/* Right Side: Ranked Top Children List */}
        <div className="lg:col-span-5 bg-slate-950/70 border border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[360px]">
          <div className="px-3 py-2 border-b border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>空间占用排行 (Top {Math.min(children.length, 20)})</span>
            <span>占比 / 操作</span>
          </div>
          <div className="divide-y divide-slate-800/60 overflow-y-auto flex-1">
            {children.slice(0, 20).map((child) => (
              <div
                key={child.path}
                className="px-3 py-2 hover:bg-slate-900/70 transition-colors flex items-center justify-between gap-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => child.isDirectory && handleDrillDown(child)}
                  className={`flex items-center gap-2 min-w-0 flex-1 text-left ${
                    child.isDirectory ? 'cursor-pointer group' : 'cursor-default'
                  }`}
                >
                  {child.isDirectory ? (
                    <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <FileIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-slate-200 font-medium truncate group-hover:text-cyan-300 flex items-center gap-1">
                      <span className="truncate">{child.name}</span>
                      {child.isDirectory && <ChevronRight className="w-3 h-3 opacity-0 group-hover:opacity-100 shrink-0" />}
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-full mt-1 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full"
                        style={{ width: `${Math.max(2, Math.min(100, child.percent))}%` }}
                      />
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right font-mono mr-1">
                    <div className="text-cyan-300 font-semibold">{formatBytes(child.sizeBytes)}</div>
                    <div className="text-[10px] text-slate-500">{child.percent}%</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExplainNode(child)}
                    className="p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800"
                    title="安全解读此项"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeleteNode(child)}
                    className="p-1 rounded text-rose-400 hover:text-rose-200 hover:bg-rose-950/60"
                    title="安全移入回收站"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {children.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">当前目录为空或暂无可读取项</div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Explanation Box */}
      {(isExplaining || explanation) && (
        <div className="p-3.5 rounded-xl bg-cyan-950/25 border border-cyan-800/40 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isExplaining ? '正在生成安全解读...' : `安全解读：${explanation?.title}`}</span>
            </div>
            <button onClick={() => setExplanation(null)} className="text-slate-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {explanation && (
            <>
              <div className="text-emerald-300 font-medium">{explanation.safetyVerdict}</div>
              <p className="text-slate-300">{explanation.whatIsIt}</p>
              <p className="text-slate-400">{explanation.impactAfterDelete}</p>
            </>
          )}
        </div>
      )}

      {/* In-App Delete Confirmation Modal (No browser confirm/alert) */}
      {confirmDeleteNode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">确认移入回收站？</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  即将把以下{confirmDeleteNode.isDirectory ? '文件夹' : '文件'}安全移入系统回收站（支持随时还原，且系统关键目录已受内核白名单保护）：
                </p>
              </div>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs space-y-1">
              <div className="text-white font-semibold truncate">{confirmDeleteNode.name}</div>
              <div className="text-[11px] text-slate-500 break-all">{confirmDeleteNode.path}</div>
              <div className="text-cyan-300 pt-1">体积: {formatBytes(confirmDeleteNode.sizeBytes)}</div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteNode(null)}
                disabled={isDeleting}
                className="px-3.5 py-1.5 text-xs text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg"
              >
                取消
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg disabled:opacity-50"
              >
                {isDeleting ? '正在移除...' : '确认移入回收站'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
