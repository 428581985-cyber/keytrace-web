import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, "..");
const ASSETS_SRC = join(REPO_ROOT, "root", "public", "assets");
const OUT_DIR = join(REPO_ROOT, "dist-static");
const BASE_URL = (
  process.env.STATIC_APP_URL || "https://app.keytrace.me/"
).replace(/\/?$/, "/");

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

const VALID_COLORS = [
  "system",
  "light",
  "dark",
  "gray",
  "yellow",
  "garden",
  "coffee",
  "chocolate",
  "honey",
  "custom",
];

const VALID_FONTS = [
  "open-sans",
  "roboto",
  "rubik",
  "shantell-sans",
  "spectral",
  "nunito",
  "ubuntu",
  "cormorant",
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
];

const THEME_PREFS_INLINE_SCRIPT = [
  "(function(){try{",
  "var m=document.cookie.match(/(?:^|;\\s*)prefs=([^;]+)/);",
  "if(!m)return;",
  "var p=JSON.parse(decodeURIComponent(m[1]));",
  "if(!p||typeof p!=='object')return;",
  `var c=${JSON.stringify(VALID_COLORS)};`,
  `var f=${JSON.stringify(VALID_FONTS)};`,
  "var d=document.documentElement;",
  "if(c.indexOf(p.color)!==-1)d.setAttribute('data-color',p.color);",
  "if(f.indexOf(p.font)!==-1)d.setAttribute('data-font',p.font);",
  "}catch(e){}})();",
].join("");

function renderHtml({ locale, title, description, styles, scripts, favicons }) {
  const pageData = {
    base: BASE_URL,
    locale,
    user: null,
    publicUser: {
      id: null,
      name: "Anonymous",
      imageUrl: null,
    },
    settings: null,
    keytraceAvailable: false,
  };
  const pageDataJson = JSON.stringify(pageData)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");

  const cssTags = styles
    .map((href) => `    <link rel="stylesheet" href="${href}" />`)
    .join("\n");
  const faviconTags = favicons
    .map(
      ({ sizes, href }) =>
        `    <link rel="icon" type="image/png" sizes="${sizes}" href="${href}" />`,
    )
    .join("\n");
  const jsTags = scripts
    .map((src) => `    <script defer src="${src}"></script>`)
    .join("\n");

  return `<!doctype html>
<html lang="${locale}" dir="ltr" data-color="system" data-font="open-sans">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${locale === "en" ? `${BASE_URL}en/` : BASE_URL}" />
    <script>${THEME_PREFS_INLINE_SCRIPT}</script>
${cssTags}${faviconTags ? `\n${faviconTags}` : ""}
    <script id="page-data">var __PAGE_DATA__ = ${pageDataJson};</script>
${jsTags}
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;
}

async function main() {
  const manifestPath = join(ASSETS_SRC, "manifest.json");
  if (!(await exists(manifestPath))) {
    throw new Error(
      "root/public/assets/manifest.json not found. Run `npm run compile && npm run build` first.",
    );
  }

  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const browserEntry = manifest.entrypoints?.browser?.assets ?? {};
  const styles = Array.isArray(browserEntry.css) ? browserEntry.css : [];
  const scripts = Array.isArray(browserEntry.js) ? browserEntry.js : [];
  if (scripts.length === 0) {
    throw new Error("No browser JS assets found in manifest.json");
  }
  const assetsMap = manifest.assets ?? {};
  const favicons = [
    ["16x16", "/assets/favicon-16x16.png"],
    ["32x32", "/assets/favicon-32x32.png"],
    ["96x96", "/assets/favicon-96x96.png"],
  ]
    .filter(([, key]) => typeof assetsMap[key] === "string")
    .map(([sizes, key]) => ({ sizes, href: assetsMap[key] }));

  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(join(OUT_DIR, "assets"), { recursive: true });
  await mkdir(join(OUT_DIR, "en"), { recursive: true });

  // Copy compiled static assets (skip sourcemaps and precompressed files; Cloudflare Pages handles compression)
  await cp(ASSETS_SRC, join(OUT_DIR, "assets"), {
    recursive: true,
    filter: (src) =>
      !src.endsWith(".map") &&
      !src.endsWith(".gz") &&
      !src.endsWith(".br") &&
      !src.endsWith("manifest.json"),
  });

  await writeFile(
    join(OUT_DIR, "index.html"),
    renderHtml({
      locale: "zh-hans",
      title: "KeyTrace Web — 科学自适应打字练习（本地存储）",
      description:
        "免登录即开即练：支持双拼声韵独立解锁、模糊音绑定对练、13 门编程语言代码与本福特数字练习，数据 100% 存在浏览器本地。",
      styles,
      scripts,
      favicons,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "en", "index.html"),
    renderHtml({
      locale: "en",
      title: "KeyTrace Web — Adaptive Touch Typing Trainer (Local-First)",
      description:
        "Start practicing immediately with zero sign-up. Progress is stored locally in your browser; upgrade anytime to KeyTrace Desktop for real-world telemetry.",
      styles,
      scripts,
      favicons,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "_redirects"),
    ["/en/* /en/index.html 200", "/* /index.html 200", ""].join("\n"),
    "utf8",
  );

  console.log(`Built static web app in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
