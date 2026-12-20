import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  copyFile,
  cp,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");
const KEYTRACE_REPO = "428581985-cyber/keytrace";

function parseArgs(argv) {
  let version = "dev";
  let outDir = join(REPO_ROOT, "dist");
  let withSuite = false;
  let keytraceZip = "";
  let nodeExe = "";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--version" && i + 1 < argv.length) {
      version = argv[i + 1].trim();
      i += 1;
    } else if (arg === "--out" && i + 1 < argv.length) {
      outDir = resolve(REPO_ROOT, argv[i + 1].trim());
      i += 1;
    } else if (arg === "--with-suite") {
      withSuite = true;
    } else if (arg === "--keytrace-zip" && i + 1 < argv.length) {
      keytraceZip = resolve(REPO_ROOT, argv[i + 1].trim());
      i += 1;
    } else if (arg === "--node-exe" && i + 1 < argv.length) {
      nodeExe = resolve(REPO_ROOT, argv[i + 1].trim());
      i += 1;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }

  if (!version || /[\\/:*?"<>|\s]/.test(version)) {
    throw new Error(`Invalid version string: "${version}"`);
  }

  return { version, outDir, withSuite, keytraceZip, nodeExe };
}

async function exists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function sha256File(filePath) {
  const bytes = await readFile(filePath);
  return createHash("sha256").update(bytes).digest("hex");
}

async function zipDirectory(sourceDir, destZip) {
  await rm(destZip, { force: true });
  await mkdir(dirname(destZip), { recursive: true });

  if (process.platform === "win32") {
    const psCmd = [
      "$ErrorActionPreference = 'Stop'",
      "Add-Type -AssemblyName System.IO.Compression.FileSystem",
      `[System.IO.Compression.ZipFile]::CreateFromDirectory('${sourceDir.replaceAll("'", "''")}', '${destZip.replaceAll("'", "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`,
    ].join("; ");
    await execFileAsync(
      "powershell",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psCmd],
      { cwd: REPO_ROOT },
    );
    return;
  }

  await execFileAsync("zip", ["-qr", destZip, "."], { cwd: sourceDir });
}

async function unzipArchive(archivePath, destDir) {
  await mkdir(destDir, { recursive: true });
  if (process.platform === "win32") {
    const psCmd = [
      "$ErrorActionPreference = 'Stop'",
      "Add-Type -AssemblyName System.IO.Compression.FileSystem",
      `[System.IO.Compression.ZipFile]::ExtractToDirectory('${archivePath.replaceAll("'", "''")}', '${destDir.replaceAll("'", "''")}')`,
    ].join("; ");
    await execFileAsync(
      "powershell",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psCmd],
      { cwd: REPO_ROOT },
    );
    return;
  }

  await execFileAsync("unzip", ["-oq", archivePath, "-d", destDir], {
    cwd: REPO_ROOT,
  });
}

async function downloadBinary(url, destPath) {
  const res = await fetch(url, {
    headers: { "User-Agent": "keytrace-web-packager" },
  });
  if (!res.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(destPath, buf);
}

async function fetchLatestKeytraceZip(workDir) {
  const apiUrl = `https://api.github.com/repos/${KEYTRACE_REPO}/releases/latest`;
  const headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "keytrace-web-packager",
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(apiUrl, { headers });
  if (!res.ok) {
    throw new Error(
      `Failed to query ${KEYTRACE_REPO} latest release: HTTP ${res.status}`,
    );
  }
  const release = await res.json();
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const zipAsset = assets.find(
    (a) =>
      typeof a.name === "string" && /^KeyTrace-.*-win-x64\.zip$/.test(a.name),
  );
  if (!zipAsset) {
    throw new Error(
      `Latest release of ${KEYTRACE_REPO} has no KeyTrace-*-win-x64.zip asset.`,
    );
  }

  const zipPath = join(workDir, zipAsset.name);
  await downloadBinary(zipAsset.browser_download_url, zipPath);

  const sumsAsset = assets.find((a) => a.name === "SHA256SUMS.txt");
  if (sumsAsset) {
    const sumsRes = await fetch(sumsAsset.browser_download_url, {
      headers: { "User-Agent": "keytrace-web-packager" },
    });
    if (!sumsRes.ok) {
      throw new Error(
        `Failed to download SHA256SUMS.txt from ${KEYTRACE_REPO}: HTTP ${sumsRes.status}`,
      );
    }
    const sumsText = await sumsRes.text();
    const matchLine = sumsText
      .split(/\r?\n/)
      .find((line) => line.trim().endsWith(zipAsset.name));
    if (matchLine) {
      const expected = matchLine.trim().split(/\s+/)[0].toLowerCase();
      const actual = await sha256File(zipPath);
      if (expected !== actual) {
        throw new Error(
          `SHA256 mismatch for ${zipAsset.name}: expected ${expected}, got ${actual}`,
        );
      }
      console.log(`Verified ${zipAsset.name} SHA256: ${actual}`);
    }
  }

  return zipPath;
}

async function fetchPortableWinNode(workDir) {
  const indexRes = await fetch("https://nodejs.org/dist/index.json", {
    headers: { "User-Agent": "keytrace-web-packager" },
  });
  if (!indexRes.ok) {
    throw new Error(
      `Failed to query nodejs.org release index: HTTP ${indexRes.status}`,
    );
  }
  const releases = await indexRes.json();
  const target = releases.find(
    (entry) =>
      typeof entry.version === "string" &&
      entry.version.startsWith("v24.") &&
      Array.isArray(entry.files) &&
      entry.files.includes("win-x64-zip"),
  );
  if (!target) {
    throw new Error("Could not find a Node.js v24 win-x64 zip release.");
  }

  const ver = target.version;
  const archiveName = `node-${ver}-win-x64.zip`;
  const baseUrl = `https://nodejs.org/dist/${ver}`;
  const archivePath = join(workDir, archiveName);

  console.log(`Downloading portable Node.js runtime (${archiveName})...`);
  await downloadBinary(`${baseUrl}/${archiveName}`, archivePath);

  const sumsRes = await fetch(`${baseUrl}/SHASUMS256.txt`, {
    headers: { "User-Agent": "keytrace-web-packager" },
  });
  if (!sumsRes.ok) {
    throw new Error(
      `Failed to download Node.js SHASUMS256.txt: HTTP ${sumsRes.status}`,
    );
  }
  const sumsText = await sumsRes.text();
  const matchLine = sumsText
    .split(/\r?\n/)
    .find((line) => line.trim().endsWith(archiveName));
  if (!matchLine) {
    throw new Error(`SHA256 entry not found for ${archiveName}`);
  }
  const expected = matchLine.trim().split(/\s+/)[0].toLowerCase();
  const actual = await sha256File(archivePath);
  if (expected !== actual) {
    throw new Error(
      `SHA256 mismatch for ${archiveName}: expected ${expected}, got ${actual}`,
    );
  }
  console.log(`Verified ${archiveName} SHA256: ${actual}`);

  const extractDir = join(workDir, "node-extract");
  await unzipArchive(archivePath, extractDir);
  const innerDir = join(extractDir, `node-${ver}-win-x64`);
  const nodeExePath = join(innerDir, "node.exe");
  const licensePath = join(innerDir, "LICENSE");
  if (!(await exists(nodeExePath))) {
    throw new Error(`node.exe not found inside ${archiveName}`);
  }

  return {
    version: ver,
    nodeExePath,
    licensePath: (await exists(licensePath)) ? licensePath : null,
  };
}

function buildSuiteBatchLauncher() {
  // Pure ASCII only: cmd.exe parses .bat under OEM/ANSI codepages.
  return (
    [
      "@echo off",
      "rem Launches KeyTrace Collector + KeyTrace Web Trainer as one unified experience.",
      "rem Pure ASCII only.",
      "setlocal EnableExtensions",
      "",
      'for %%I in ("%~dp0.") do set "SUITE=%%~fI"',
      'cd /d "%SUITE%"',
      "",
      'set "NODE_BIN="',
      'if exist "%SUITE%\\runtime\\node.exe" set "NODE_BIN=%SUITE%\\runtime\\node.exe"',
      "if defined NODE_BIN goto :node_ready",
      "",
      "where node >nul 2>nul",
      "if errorlevel 1 goto :no_node",
      'set "NODE_BIN=node"',
      "",
      '"%NODE_BIN%" -e "const [a,b]=process.versions.node.split(\'.\').map(Number);if(Math.min(22005,a*1000+b)!==22005)process.exit(1)"',
      "if errorlevel 1 goto :old_node",
      "",
      ":node_ready",
      'if not exist "%SUITE%\\data" mkdir "%SUITE%\\data"',
      "",
      'if not defined SERVER_PORT set "SERVER_PORT=18300"',
      'if not defined SERVER_PORT_WS set "SERVER_PORT_WS=18301"',
      "",
      'if not exist "%SUITE%\\keytrace\\keytrace.exe" goto :start_web',
      "\"%NODE_BIN%\" -e \"const fs=require('fs'),p=require('path'),os=require('os');const dir=p.join(os.homedir(),'.keytrace');fs.mkdirSync(dir,{recursive:true});const f=p.join(dir,'config.json');const url='http://localhost:'+process.env.SERVER_PORT;let c={};try{const parsed=JSON.parse(fs.readFileSync(f,'utf8'));if(parsed)c=parsed}catch{}if(!c.webPracticeUrl||c.webPracticeUrl==='http://localhost:3000'){c.webPracticeUrl=url;fs.writeFileSync(f,JSON.stringify(c,null,2)+'\\n');}\"",
      'tasklist /FI "IMAGENAME eq keytrace.exe" 2>nul | find /I "keytrace.exe" >nul',
      "if not errorlevel 1 goto :start_web",
      'start "" "%SUITE%\\keytrace\\keytrace.exe" run',
      "",
      ":start_web",
      "\"%NODE_BIN%\" -e \"const s=require('net').connect({host:'127.0.0.1',port:Number(process.env.SERVER_PORT)||18300});s.setTimeout(400);s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));s.on('timeout',()=>{s.destroy();process.exit(1)})\"",
      "if not errorlevel 1 (",
      '  start "" "http://localhost:%SERVER_PORT%/"',
      "  goto :eof",
      ")",
      "set NODE_ENV=production",
      "set APP_URL=http://localhost:%SERVER_PORT%/",
      "set COOKIE_SECURE=false",
      "set COOKIE_DOMAIN=localhost",
      "set DATABASE_CLIENT=sqlite",
      "set DATABASE_FILENAME=%SUITE%\\data\\keybr.sqlite",
      "set DATA_DIR=%SUITE%\\data",
      "set MAIL_DOMAIN=localhost",
      "set MAIL_KEY=dummy",
      "title KeyTrace Suite",
      "",
      'if /I not "%~1"=="--no-browser" start "" /min cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%SERVER_PORT%/"',
      '"%NODE_BIN%" --experimental-sqlite "%SUITE%\\web\\index.js"',
      "goto :eof",
      "",
      ":no_node",
      "echo [Error] Bundled runtime\\node.exe is missing and system Node.js is not installed.",
      "echo Install with: winget install -e --id OpenJS.NodeJS.LTS",
      "pause",
      "exit /b 1",
      "",
      ":old_node",
      "echo [Error] Node.js ^>= 22.5 is required for built-in node:sqlite.",
      '"%NODE_BIN%" -v',
      "pause",
      "exit /b 1",
    ].join("\r\n") + "\r\n"
  );
}

function buildWebOnlyBatchLauncher() {
  return (
    [
      "@echo off",
      "rem Launches KeyTrace Web in standalone mode (KEYTRACE_ENABLED=false).",
      "rem Pure ASCII only.",
      "setlocal EnableExtensions",
      "",
      'for %%I in ("%~dp0.") do set "SUITE=%%~fI"',
      'cd /d "%SUITE%"',
      "",
      'set "NODE_BIN="',
      'if exist "%SUITE%\\runtime\\node.exe" set "NODE_BIN=%SUITE%\\runtime\\node.exe"',
      "if defined NODE_BIN goto :node_ready",
      "",
      "where node >nul 2>nul",
      "if errorlevel 1 goto :no_node",
      'set "NODE_BIN=node"',
      "",
      '"%NODE_BIN%" -e "const [a,b]=process.versions.node.split(\'.\').map(Number);if(Math.min(22005,a*1000+b)!==22005)process.exit(1)"',
      "if errorlevel 1 goto :old_node",
      "",
      ":node_ready",
      'if not exist "%SUITE%\\data" mkdir "%SUITE%\\data"',
      "",
      "set NODE_ENV=production",
      'if not defined SERVER_PORT set "SERVER_PORT=18300"',
      'if not defined SERVER_PORT_WS set "SERVER_PORT_WS=18301"',
      "\"%NODE_BIN%\" -e \"const s=require('net').connect({host:'127.0.0.1',port:Number(process.env.SERVER_PORT)||18300});s.setTimeout(400);s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));s.on('timeout',()=>{s.destroy();process.exit(1)})\"",
      "if not errorlevel 1 (",
      '  start "" "http://localhost:%SERVER_PORT%/"',
      "  goto :eof",
      ")",
      "set APP_URL=http://localhost:%SERVER_PORT%/",
      "set COOKIE_SECURE=false",
      "set COOKIE_DOMAIN=localhost",
      "set DATABASE_CLIENT=sqlite",
      "set DATABASE_FILENAME=%SUITE%\\data\\keybr.sqlite",
      "set DATA_DIR=%SUITE%\\data",
      "set KEYTRACE_ENABLED=false",
      "set MAIL_DOMAIN=localhost",
      "set MAIL_KEY=dummy",
      "title KeyTrace Web Standalone",
      "",
      'if /I not "%~1"=="--no-browser" start "" /min cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%SERVER_PORT%/"',
      '"%NODE_BIN%" --experimental-sqlite "%SUITE%\\web\\index.js"',
      "goto :eof",
      "",
      ":no_node",
      "echo [Error] Bundled runtime\\node.exe is missing and system Node.js is not installed.",
      "echo Install with: winget install -e --id OpenJS.NodeJS.LTS",
      "pause",
      "exit /b 1",
      "",
      ":old_node",
      "echo [Error] Node.js ^>= 22.5 is required for built-in node:sqlite.",
      '"%NODE_BIN%" -v',
      "pause",
      "exit /b 1",
    ].join("\r\n") + "\r\n"
  );
}

async function copyDocIfPresent(srcName, destPath) {
  const srcPath = join(REPO_ROOT, srcName);
  if (await exists(srcPath)) {
    await copyFile(srcPath, destPath);
  }
}

async function main() {
  const { version, outDir, withSuite, keytraceZip, nodeExe } = parseArgs(
    process.argv.slice(2),
  );
  const rootBundleDir = join(REPO_ROOT, "root");
  if (!(await exists(join(rootBundleDir, "index.js")))) {
    throw new Error(
      "root/index.js not found. Run `npm run compile && npm run build` first.",
    );
  }

  await mkdir(outDir, { recursive: true });
  const workDir = join(
    tmpdir(),
    `keytrace-web-pkg-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  );
  await mkdir(workDir, { recursive: true });

  const builtZips = [];
  try {
    // 1. Cross-platform Portable Web package
    const portableName = `keytrace-web-${version}-portable.zip`;
    const portableStage = join(workDir, "portable");
    await mkdir(join(portableStage, "root"), { recursive: true });
    await cp(rootBundleDir, join(portableStage, "root"), { recursive: true });
    await copyDocIfPresent(
      "keybr-server.bat",
      join(portableStage, "keybr-server.bat"),
    );
    await copyDocIfPresent("start.sh", join(portableStage, "start.sh"));
    if (
      process.platform !== "win32" &&
      (await exists(join(portableStage, "start.sh")))
    ) {
      await chmod(join(portableStage, "start.sh"), 0o755);
    }
    await copyDocIfPresent("README.md", join(portableStage, "README.md"));
    await copyDocIfPresent(
      "README.zh-CN.md",
      join(portableStage, "README.zh-CN.md"),
    );
    await copyDocIfPresent("LICENSE", join(portableStage, "LICENSE"));

    const portableZip = join(outDir, portableName);
    await zipDirectory(portableStage, portableZip);
    builtZips.push(portableName);
    console.log(`Packaged ${portableZip}`);

    // 2. Windows All-in-One Suite (KeyTrace desktop collector + KeyTrace Web + portable Node.js)
    if (withSuite) {
      const suiteName = `KeyTrace-Suite-${version}-win-x64.zip`;
      const suiteStage = join(workDir, "suite");
      const ktExtract = join(workDir, "kt-extract");
      await mkdir(join(suiteStage, "web"), { recursive: true });
      await mkdir(join(suiteStage, "keytrace", "scripts"), { recursive: true });
      await mkdir(join(suiteStage, "runtime"), { recursive: true });

      const ktArchive = keytraceZip || (await fetchLatestKeytraceZip(workDir));
      await unzipArchive(ktArchive, ktExtract);

      await copyFile(
        join(ktExtract, "keytrace.exe"),
        join(suiteStage, "keytrace", "keytrace.exe"),
      );
      if (await exists(join(ktExtract, "scripts", "install-task.bat"))) {
        await copyFile(
          join(ktExtract, "scripts", "install-task.bat"),
          join(suiteStage, "keytrace", "scripts", "install-task.bat"),
        );
      }
      if (await exists(join(ktExtract, "NOTICE"))) {
        await copyFile(
          join(ktExtract, "NOTICE"),
          join(suiteStage, "keytrace", "NOTICE"),
        );
      }
      if (await exists(join(ktExtract, "LICENSE"))) {
        await copyFile(
          join(ktExtract, "LICENSE"),
          join(suiteStage, "LICENSE-KeyTrace-MIT.txt"),
        );
      }

      if (nodeExe) {
        await copyFile(nodeExe, join(suiteStage, "runtime", "node.exe"));
      } else {
        const portableNode = await fetchPortableWinNode(workDir);
        await copyFile(
          portableNode.nodeExePath,
          join(suiteStage, "runtime", "node.exe"),
        );
        if (portableNode.licensePath) {
          await copyFile(
            portableNode.licensePath,
            join(suiteStage, "LICENSE-NodeJS.txt"),
          );
        }
      }

      await cp(rootBundleDir, join(suiteStage, "web"), { recursive: true });
      await writeFile(
        join(suiteStage, "suite-version.txt"),
        `${version}\n`,
        "utf8",
      );
      await writeFile(
        join(suiteStage, "Start-KeyTrace-Suite.bat"),
        buildSuiteBatchLauncher(),
        "ascii",
      );
      await writeFile(
        join(suiteStage, "Start-Web-Only.bat"),
        buildWebOnlyBatchLauncher(),
        "ascii",
      );
      await copyDocIfPresent("README.md", join(suiteStage, "README.md"));
      await copyDocIfPresent(
        "README.zh-CN.md",
        join(suiteStage, "README.zh-CN.md"),
      );
      await copyDocIfPresent(
        "LICENSE",
        join(suiteStage, "LICENSE-KeyTrace-Web-AGPL3.txt"),
      );

      const suiteZip = join(outDir, suiteName);
      await zipDirectory(suiteStage, suiteZip);
      builtZips.push(suiteName);
      console.log(`Packaged ${suiteZip}`);
    }

    // Write SHA256SUMS.txt covering all zip archives in outDir
    const entries = await readdir(outDir);
    const zipEntries = entries.filter((name) => name.endsWith(".zip")).sort();
    const sumLines = [];
    for (const name of zipEntries) {
      const hash = await sha256File(join(outDir, name));
      sumLines.push(`${hash}  ${name}`);
    }
    const sumsPath = join(outDir, "SHA256SUMS.txt");
    await writeFile(sumsPath, `${sumLines.join("\n")}\n`, "utf8");
    console.log(`Wrote ${sumsPath} (${builtZips.join(", ")})`);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
