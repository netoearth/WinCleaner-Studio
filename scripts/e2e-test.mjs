import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const serverBundle = path.join(distDir, 'server.cjs');

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    failed++;
  }
}

function findFreePort(start = 34500) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => resolve(findFreePort(start + 1)));
    srv.listen(start, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/system/drives`);
      if (res.ok) return true;
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

async function main() {
  console.log('=== WinCleaner Studio Full E2E & Release Readiness Test ===\n');

  // 1. Verify production build artifacts & desktop/release config
  await runTest('Production build files exist (dist/index.html & dist/server.cjs)', () => {
    assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html missing');
    assert.ok(fs.existsSync(serverBundle), 'dist/server.cjs missing');
    const assetsDir = path.join(distDir, 'assets');
    assert.ok(fs.existsSync(assetsDir), 'dist/assets missing');
    const assets = fs.readdirSync(assetsDir);
    assert.ok(assets.some((f) => f.endsWith('.js')), 'Frontend JS bundle missing');
    assert.ok(assets.some((f) => f.endsWith('.css')), 'Frontend CSS bundle missing');
  });

  await runTest('Electron portable config & icon assets are valid', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    assert.equal(pkg.main, 'electron/main.cjs');
    assert.ok(fs.existsSync(path.join(rootDir, 'electron', 'main.cjs')));
    assert.ok(fs.existsSync(path.join(rootDir, 'electron', 'preload.cjs')));
    assert.ok(fs.existsSync(path.join(rootDir, 'src-tauri', 'icons', 'icon.ico')));

    const winTargets = (pkg.build?.win?.target || []).map((t) => (typeof t === 'string' ? t : t.target));
    assert.ok(winTargets.includes('portable'), 'Missing Electron portable target');
    assert.ok(winTargets.includes('zip'), 'Missing Electron zip (green) target');
    assert.equal(pkg.build?.zip, undefined, 'Root-level "zip" is invalid in electron-builder 26 schema');
    assert.ok(pkg.build?.win?.artifactName?.includes('Green'), 'win.artifactName for zip target missing');
    assert.ok(pkg.build?.portable?.artifactName?.includes('Portable'), 'Portable artifactName missing');

    const mainJs = fs.readFileSync(path.join(rootDir, 'electron', 'main.cjs'), 'utf8');
    assert.ok(mainJs.includes("NODE_ENV = 'production'"), 'electron/main.cjs must force NODE_ENV=production');
  });

  await runTest('GitHub Actions auto-release & CI workflows exist and are well-formed', () => {
    const releaseYmlPath = path.join(rootDir, '.github', 'workflows', 'release.yml');
    const ciYmlPath = path.join(rootDir, '.github', 'workflows', 'ci.yml');
    assert.ok(fs.existsSync(releaseYmlPath), 'release.yml missing');
    assert.ok(fs.existsSync(ciYmlPath), 'ci.yml missing');

    const releaseYml = fs.readFileSync(releaseYmlPath, 'utf8');
    assert.ok(releaseYml.includes('softprops/action-gh-release@v2'), 'Missing GitHub Release publish action');
    assert.ok(releaseYml.includes('portable'), 'Missing portable build target in release.yml');
    assert.ok(releaseYml.includes('SHA256SUMS.txt'), 'Missing SHA256 checksums step');
    assert.ok(releaseYml.includes('contents: write'), 'Missing contents: write permission');
  });

  // 2. Boot standalone production bundle (exact runtime used inside Portable EXE)
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn(process.execPath, [serverBundle], {
    env: { ...process.env, NODE_ENV: 'production', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverLogs = '';
  serverProc.stdout.on('data', (chunk) => {
    serverLogs += chunk.toString();
  });
  serverProc.stderr.on('data', (chunk) => {
    serverLogs += chunk.toString();
  });

  // Create an isolated sandbox directory in os.tmpdir() for destructive tests
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'wincleaner-e2e-'));

  try {
    const ready = await waitForServer(baseUrl);
    await runTest('Standalone production server (dist/server.cjs) boots cleanly', () => {
      assert.ok(ready, `Server failed to boot on ${baseUrl}. Logs:\n${serverLogs}`);
    });

    if (!ready) {
      throw new Error('Aborting API tests because production server did not start');
    }

    // 3. Verify static frontend hosting in production mode
    await runTest('Production SPA HTML & JS assets served from dist/', async () => {
      const res = await fetch(`${baseUrl}/`);
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.ok(html.includes('WinCleaner Studio'), 'HTML missing title');
      const jsMatch = html.match(/\/assets\/[^"']+\.js/);
      assert.ok(jsMatch, 'HTML missing JS bundle link');
      const assetRes = await fetch(`${baseUrl}${jsMatch[0]}`);
      assert.equal(assetRes.status, 200);
    });

    // 4. System Info Endpoints
    await runTest('GET /api/system/drives returns valid drive list', async () => {
      const data = await (await fetch(`${baseUrl}/api/system/drives`)).json();
      assert.equal(data.success, true);
      assert.ok(Array.isArray(data.drives) && data.drives.length > 0);
      assert.ok(data.drives[0].totalBytes > 0);
    });

    await runTest('GET /api/system/smart-health returns health telemetry', async () => {
      const data = await (await fetch(`${baseUrl}/api/system/smart-health`)).json();
      assert.equal(data.success, true);
      assert.ok(Array.isArray(data.smart) && data.smart.length > 0);
    });

    await runTest('GET /api/system/installed-apps & /api/system/startup-items respond cleanly', async () => {
      const apps = await (await fetch(`${baseUrl}/api/system/installed-apps`)).json();
      assert.equal(apps.success, true);
      assert.ok(Array.isArray(apps.apps));

      const startup = await (await fetch(`${baseUrl}/api/system/startup-items`)).json();
      assert.equal(startup.success, true);
      assert.ok(Array.isArray(startup.items));
    });

    // 5. Deep Cleaner & Dry-Run Engine
    await runTest('POST /api/system/scan-junk discovers 30+ MangoDisk rules across 5 categories', async () => {
      const data = await (await fetch(`${baseUrl}/api/system/scan-junk`, { method: 'POST' })).json();
      assert.equal(data.success, true);
      assert.ok(data.items.length >= 30, `Expected >=30 rules, got ${data.items.length}`);
      const cats = new Set(data.items.map((i) => i.category));
      for (const expectedCat of ['windows', 'browser', 'app', 'developer', 'ai_models']) {
        assert.ok(cats.has(expectedCat), `Missing category: ${expectedCat}`);
      }
      // Verify AI model rules are never defaultSelected
      const aiRules = data.items.filter((i) => i.category === 'ai_models');
      assert.ok(aiRules.every((r) => r.defaultSelected === false), 'AI models must not be auto-selected');
    });

    await runTest('POST /api/system/clean dryRun=true previews without deleting', async () => {
      const res = await fetch(`${baseUrl}/api/system/clean`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryIds: ['temp_user', 'dev_npm'], dryRun: true }),
      });
      const data = await res.json();
      assert.equal(data.success, true);
      assert.equal(data.dryRun, true);
      assert.ok(data.preview && Array.isArray(data.preview.items));
    });

    // 6. Sandbox Setup for Dev Artifacts, Duplicates, Large Files, Space Treemap, Delete
    const sampleProj = path.join(sandbox, 'demo-web-app');
    const sampleDist = path.join(sampleProj, 'dist');
    const sampleSrc = path.join(sampleProj, 'src');
    fs.mkdirSync(sampleDist, { recursive: true });
    fs.mkdirSync(sampleSrc, { recursive: true });
    fs.writeFileSync(path.join(sampleProj, 'package.json'), JSON.stringify({ name: 'demo-web-app' }));
    fs.writeFileSync(path.join(sampleDist, 'bundle.js'), Buffer.alloc(256 * 1024, 65));
    fs.writeFileSync(path.join(sampleSrc, 'index.ts'), 'export const ok = true;');

    const dupPayload = Buffer.alloc(140 * 1024, 77);
    const dupA = path.join(sandbox, 'installer-copy-1.bin');
    const dupB = path.join(sandbox, 'installer-copy-2.bin');
    fs.writeFileSync(dupA, dupPayload);
    fs.writeFileSync(dupB, dupPayload);

    await runTest('POST /api/system/scan-dev-artifacts detects project dist/ & verifies manifest', async () => {
      const data = await (
        await fetch(`${baseUrl}/api/system/scan-dev-artifacts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetFolder: sandbox }),
        })
      ).json();
      assert.equal(data.success, true);
      assert.ok(data.items.some((i) => path.resolve(i.path) === path.resolve(sampleDist)));
    });

    await runTest('POST /api/system/clean-dev-artifacts blocks non-allowlisted src/ & cleans dist/', async () => {
      // Attempt to pass non-artifact folder 'src' + real artifact 'dist'
      const data = await (
        await fetch(`${baseUrl}/api/system/clean-dev-artifacts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paths: [sampleSrc, sampleDist],
            dryRun: false,
            moveToRecycleBin: false,
          }),
        })
      ).json();
      assert.equal(data.success, true);
      assert.ok(fs.existsSync(sampleSrc), 'Non-artifact src/ must be blocked and preserved');
      assert.ok(!fs.existsSync(sampleDist), 'Allowlisted dist/ should be cleaned');
      assert.ok(fs.existsSync(path.join(sampleProj, 'package.json')), 'Project manifest must remain intact');
    });

    await runTest('POST /api/system/scan-space builds hierarchical Treemap breakdown', async () => {
      const data = await (
        await fetch(`${baseUrl}/api/system/scan-space`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetPath: sandbox, maxDepth: 2 }),
        })
      ).json();
      assert.equal(data.success, true);
      assert.ok(data.root && data.root.sizeBytes >= 280 * 1024);
      assert.ok(Array.isArray(data.root.children) && data.root.children.length >= 2);
    });

    await runTest('POST /api/system/scan-duplicates finds identical files via SHA-256 fingerprint', async () => {
      const data = await (
        await fetch(`${baseUrl}/api/system/scan-duplicates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetFolder: sandbox }),
        })
      ).json();
      assert.equal(data.success, true);
      assert.equal(data.groups.length, 1);
      assert.equal(data.groups[0].files.length, 2);
    });

    await runTest('POST /api/system/scan-large-files finds files above threshold', async () => {
      const data = await (
        await fetch(`${baseUrl}/api/system/scan-large-files`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetFolder: sandbox, minSizeBytes: 100 * 1024 }),
        })
      ).json();
      assert.equal(data.success, true);
      assert.ok(data.files.length >= 2);
    });

    await runTest('POST /api/system/delete-file removes temp file & blocks protected OS paths', async () => {
      const okRes = await fetch(`${baseUrl}/api/system/delete-file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: dupB, moveToRecycleBin: false }),
      });
      const okData = await okRes.json();
      assert.equal(okRes.status, 200);
      assert.equal(okData.success, true);
      assert.ok(!fs.existsSync(dupB), 'Target file should be deleted');

      const protectedTarget = process.platform === 'win32' ? 'C:\\Windows\\System32' : '/etc';
      const guardRes = await fetch(`${baseUrl}/api/system/delete-file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: protectedTarget }),
      });
      assert.equal(guardRes.status, 400, 'Protected OS path must return 400');
    });

    await runTest('POST /api/ai/explain-item returns structured safety explanation', async () => {
      const data = await (
        await fetch(`${baseUrl}/api/ai/explain-item`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: 'ai_ollama', name: 'Ollama Models', path: '~/.ollama/models' }),
        })
      ).json();
      assert.equal(data.success, true);
      assert.equal(data.explanation.safeToDelete, 'caution');
      assert.ok(data.explanation.safetyVerdict.length > 0);
    });
  } finally {
    serverProc.kill('SIGTERM');
    try {
      fs.rmSync(sandbox, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  }

  console.log(`\n=== Test Summary: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unexpected E2E test error:', err);
  process.exit(1);
});
