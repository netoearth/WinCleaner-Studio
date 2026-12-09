import express from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import {
  getRealDrives,
  scanRealJunk,
  executeRealClean,
  getRealInstalledApps,
  getRealSmartHealth,
  scanRealDuplicates,
  scanRealLargeFiles,
  deleteRealFile,
  getRealStartupItems,
  toggleRealStartupItem,
  executeRealUninstall,
  scanDevArtifacts,
  cleanDevArtifacts,
  scanSpaceTree,
  getBuiltinItemExplanation,
} from './src/server/systemService';

dotenv.config();

const appDir =
  typeof __dirname !== 'undefined'
    ? path.basename(__dirname) === 'dist'
      ? path.resolve(__dirname, '..')
      : __dirname
    : process.cwd();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));

// 1. Real Logical Drives Endpoint
app.get('/api/system/drives', async (_req, res) => {
  try {
    const drives = await getRealDrives();
    res.json({ success: true, drives, isWindows: process.platform === 'win32' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 2. Real Junk & Cache Scanner Endpoint (35+ MangoDisk-grade rules)
app.post('/api/system/scan-junk', async (_req, res) => {
  try {
    const items = await scanRealJunk();
    res.json({ success: true, items });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 3. Real Cleanup Executor Endpoint (supports dryRun & moveToRecycleBin)
app.post('/api/system/clean', async (req, res) => {
  try {
    const { categoryIds, dryRun, moveToRecycleBin } = req.body || {};
    if (!Array.isArray(categoryIds)) {
      return res.status(400).json({ success: false, error: 'categoryIds array required' });
    }
    const result = await executeRealClean(categoryIds, {
      dryRun: Boolean(dryRun),
      moveToRecycleBin: Boolean(moveToRecycleBin),
    });
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 4. Developer Build Artifacts Scanner Endpoint (node_modules, target, .venv, dist, .next...)
app.post('/api/system/scan-dev-artifacts', async (req, res) => {
  try {
    const { targetFolder } = req.body || {};
    const result = await scanDevArtifacts(typeof targetFolder === 'string' ? targetFolder : undefined);
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 5. Developer Build Artifacts Cleaner Endpoint (allowlisted artifact dirs only)
app.post('/api/system/clean-dev-artifacts', async (req, res) => {
  try {
    const { paths, dryRun, moveToRecycleBin } = req.body || {};
    if (!Array.isArray(paths) || paths.length === 0) {
      return res.status(400).json({ success: false, error: 'paths array required' });
    }
    const result = await cleanDevArtifacts(paths, {
      dryRun: Boolean(dryRun),
      moveToRecycleBin: moveToRecycleBin !== false,
    });
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 6. Interactive Visual Space Tree / Treemap Scanner Endpoint
app.post('/api/system/scan-space', async (req, res) => {
  try {
    const { targetPath, maxDepth } = req.body || {};
    const depth = typeof maxDepth === 'number' ? maxDepth : 2;
    const result = await scanSpaceTree(typeof targetPath === 'string' ? targetPath : undefined, depth);
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 7. Real Installed Software from Registry Endpoint
app.get('/api/system/installed-apps', async (_req, res) => {
  try {
    const apps = await getRealInstalledApps();
    res.json({ success: true, apps });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 8. Real Duplicate Files Scanner Endpoint
app.post('/api/system/scan-duplicates', async (req, res) => {
  try {
    const { targetFolder } = req.body || {};
    const groups = await scanRealDuplicates(typeof targetFolder === 'string' ? targetFolder : undefined);
    res.json({ success: true, groups });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 9. Real Large Files Scanner Endpoint
app.post('/api/system/scan-large-files', async (req, res) => {
  try {
    const { targetFolder, minSizeBytes } = req.body || {};
    const files = await scanRealLargeFiles(
      typeof targetFolder === 'string' ? targetFolder : undefined,
      typeof minSizeBytes === 'number' ? minSizeBytes : undefined
    );
    res.json({ success: true, files });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 10. Real S.M.A.R.T. Hardware Health & Telemetry Endpoint
app.get('/api/system/smart-health', async (_req, res) => {
  try {
    const smart = await getRealSmartHealth();
    res.json({ success: true, smart });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 11. Real Single File/Folder Delete (Recycle Bin + Protected Path Guard)
app.post('/api/system/delete-file', async (req, res) => {
  try {
    const { filePath, moveToRecycleBin } = req.body || {};
    if (!filePath || typeof filePath !== 'string') {
      return res.status(400).json({ success: false, error: 'Path required' });
    }
    const result = await deleteRealFile(filePath, moveToRecycleBin !== false);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 12. Real Windows Startup Items Endpoint
app.get('/api/system/startup-items', async (_req, res) => {
  try {
    const items = await getRealStartupItems();
    res.json({ success: true, items });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 13. Toggle Real Windows Startup Item
app.post('/api/system/toggle-startup', async (req, res) => {
  try {
    const { name, location, enabled } = req.body || {};
    const result = await toggleRealStartupItem(name, location, Boolean(enabled));
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 14. Execute Real Uninstall Program (verified against Windows Registry)
app.post('/api/system/uninstall-app', async (req, res) => {
  try {
    const { command, appName, cleanResiduals } = req.body || {};
    const result = await executeRealUninstall(command, appName, Boolean(cleanResiduals));
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// Server-side Gemini client with aistudio-build User-Agent
const apiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  aiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// 15. Cleanup Item Safety Explainer (Built-in Knowledge Base + Optional Gemini)
app.post('/api/ai/explain-item', async (req, res) => {
  try {
    const { id, name, path: itemPath, category, sizeBytes } = req.body || {};
    if (!name && !itemPath) {
      return res.status(400).json({ success: false, error: 'name or path required' });
    }

    const builtin = getBuiltinItemExplanation({
      id: typeof id === 'string' ? id : undefined,
      name: String(name || ''),
      path: String(itemPath || ''),
      category: typeof category === 'string' ? category : undefined,
    });

    if (builtin) {
      return res.json({ success: true, explanation: builtin });
    }

    if (aiClient) {
      const prompt = `你是 Windows 磁盘清理安全专家。请用简明中文解释下面这个文件/文件夹是否可以安全删除，返回严格 JSON（不要代码块）：
名称: ${String(name || '')}
路径: ${String(itemPath || '')}
分类: ${String(category || '未知')}
大小(MB): ${sizeBytes ? (Number(sizeBytes) / (1024 * 1024)).toFixed(2) : '未知'}

JSON 格式：
{
  "title": "项名称",
  "whatIsIt": "一句话说明这是什么文件或缓存",
  "safeToDelete": "safe 或 notice 或 caution",
  "safetyVerdict": "一句话安全结论",
  "impactAfterDelete": "删除后会发生什么",
  "rebuildable": true
}`;

      const response = await aiClient.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });

      const text = response.text?.trim() || '{}';
      const cleaned = text.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      const parsed = JSON.parse(cleaned);
      return res.json({
        success: true,
        explanation: {
          title: parsed.title || String(name),
          whatIsIt: parsed.whatIsIt || '用户目录或应用程序生成的数据项。',
          safeToDelete: ['safe', 'notice', 'caution'].includes(parsed.safeToDelete) ? parsed.safeToDelete : 'notice',
          safetyVerdict: parsed.safetyVerdict || '建议先确认用途后再决定是否移入回收站。',
          impactAfterDelete: parsed.impactAfterDelete || '移入回收站后如有需要仍可随时还原。',
          rebuildable: Boolean(parsed.rebuildable),
          source: 'ai',
        },
      });
    }

    // Safe heuristic fallback for arbitrary files/folders
    const lowerPath = String(itemPath || '').toLowerCase();
    const isCacheLike = /cache|temp|tmp|log|dump|crash|thumb/.test(lowerPath);
    return res.json({
      success: true,
      explanation: {
        title: String(name || itemPath),
        whatIsIt: isCacheLike
          ? '路径特征显示为临时文件、日志或程序缓存目录。'
          : '位于用户磁盘中的常规文件夹或大体积文件，可能包含个人数据、项目源码或离线资源。',
        safeToDelete: isCacheLike ? 'safe' : 'notice',
        safetyVerdict: isCacheLike
          ? '通常可安全清理，程序会自动重建'
          : '请先确认内容是否仍需保留，建议优先移入回收站以便后悔还原',
        impactAfterDelete: isCacheLike
          ? '清理后不会影响核心数据，应用再次启动时按需生成缓存。'
          : '移入回收站后可在确认无误后再彻底清空。',
        rebuildable: isCacheLike,
        source: 'builtin',
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error?.message });
  }
});

// 16. AI Cleanup Analysis Endpoint
app.post('/api/ai/analyze-cleanup', async (req, res) => {
  try {
    const { diskStats, rules, duplicates, largeFiles, apps } = req.body || {};

    if (!aiClient) {
      return res.status(200).json({
        success: false,
        fallback: true,
        message: 'No GEMINI_API_KEY configured, falling back to heuristic smart rule engine.',
      });
    }

    const prompt = `你是一位 Windows 高性能系统架构师与存储优化专家。
请根据以下收集到的 Windows 磁盘与冗余文件统计数据，分析并给出最优释放空间建议：

[磁盘信息]: ${JSON.stringify(diskStats)}
[系统垃圾与缓存项]: ${JSON.stringify(rules?.map((r: any) => ({ name: r.name, sizeMB: Math.round(r.sizeBytes / (1024 * 1024)), risk: r.risk })))}
[重复文件组]: ${JSON.stringify(duplicates?.map((d: any) => ({ name: d.name, wastedMB: Math.round(d.totalWastedBytes / (1024 * 1024)) })))}
[主要大文件]: ${JSON.stringify(largeFiles?.slice(0, 5).map((f: any) => ({ name: f.name, sizeMB: Math.round(f.sizeBytes / (1024 * 1024)), category: f.category })))}
[已安装程序]: ${JSON.stringify(apps?.map((a: any) => ({ name: a.name, sizeMB: Math.round(a.sizeBytes / (1024 * 1024)), isBloatware: a.isBloatware })))}

请输出一个严格的 JSON 对象（不要使用 markdown 代码块包裹，直接输出 JSON 文本），结构如下：
{
  "summary": "一句简短的专业总体评估",
  "maxPotentialGB": 35.8,
  "topCategory": "重复安装镜像与系统更新缓存",
  "recommendations": [
    {
      "id": "rec-1",
      "category": "junk",
      "title": "建议标题",
      "potentialBytes": 9283748281,
      "priority": "high",
      "reason": "专业深度理由分析",
      "actionLabel": "执行清理动作名称",
      "targetTab": "cleaner"
    }
  ]
}`;

    const response = await aiClient.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const text = response.text?.trim() || '{}';
    let parsedData;
    try {
      parsedData = JSON.parse(text);
    } catch {
      const cleaned = text.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      parsedData = JSON.parse(cleaned);
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Gemini AI Analysis Error:', error);
    return res.status(200).json({
      success: false,
      fallback: true,
      error: error?.message || 'AI analysis request failed',
    });
  }
});

// Vite middleware in dev or static files in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(appDir, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(appDir, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`[WinCleaner Studio] Server started at http://localhost:${PORT}`);
  });
}

startServer();
