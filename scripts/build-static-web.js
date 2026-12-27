import { createHash } from "node:crypto";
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

function renderHtml({
  locale,
  title,
  description,
  canonicalUrl,
  noindex = false,
  alternates = [],
  styles,
  scripts,
  preloadScripts = [],
  favicons,
  appleTouchIcon,
}) {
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

  const resolvedCanonical =
    canonicalUrl ?? (locale === "en" ? `${BASE_URL}en/` : BASE_URL);
  const robotsTag = noindex
    ? '\n    <meta name="robots" content="noindex, nofollow" />'
    : "";
  const canonicalTag = noindex
    ? ""
    : `\n    <link rel="canonical" href="${resolvedCanonical}" />`;
  const alternateTags =
    !noindex && alternates.length > 0
      ? `\n${alternates
          .map(
            ({ hreflang, href }) =>
              `    <link rel="alternate" hreflang="${hreflang}" href="${href}" />`,
          )
          .join("\n")}`
      : "";
  const cssTags = styles
    .map((href) => `    <link rel="stylesheet" href="${href}" />`)
    .join("\n");
  const faviconTags = favicons
    .map(
      ({ sizes, href }) =>
        `    <link rel="icon" type="image/png" sizes="${sizes}" href="${href}" />`,
    )
    .join("\n");
  const appleTouchTag = appleTouchIcon
    ? `\n    <link rel="apple-touch-icon" sizes="180x180" href="${appleTouchIcon}" />`
    : "";
  const preloadTags = preloadScripts
    .map((src) => `    <link rel="preload" as="script" href="${src}" />`)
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
    <meta name="description" content="${description}" />${robotsTag}
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="KeyTrace" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${resolvedCanonical}" />
    <meta name="theme-color" content="#222526" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="KeyTrace" />
    <link rel="manifest" href="/manifest.webmanifest" />${canonicalTag}${alternateTags}
    <script>${THEME_PREFS_INLINE_SCRIPT}</script>
${cssTags}${faviconTags ? `\n${faviconTags}` : ""}${appleTouchTag}${preloadTags ? `\n${preloadTags}` : ""}
    <script id="page-data">var __PAGE_DATA__ = ${pageDataJson};</script>
${jsTags}
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;
}

function renderNotFoundHtml() {
  return `<!doctype html>
<html lang="zh-hans">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>页面不存在 (404) - KeyTrace</title>
    <meta name="robots" content="noindex, nofollow" />
    <meta name="theme-color" content="#222526" />
    <style>
      :root { color-scheme: dark; }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px;
        background: #1c1f21;
        color: #e6e8ea;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      main {
        max-width: 480px;
        width: 100%;
        padding: 32px;
        border: 1px solid #30363a;
        border-radius: 10px;
        background: #23272a;
      }
      .code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 13px;
        color: #7fae8f;
        letter-spacing: 0.08em;
      }
      h1 { margin: 10px 0 12px; font-size: 22px; }
      p { margin: 0 0 20px; color: #a7b0b5; line-height: 1.65; font-size: 14px; }
      .actions { display: flex; flex-wrap: wrap; gap: 12px; }
      a {
        display: inline-block;
        padding: 9px 16px;
        border-radius: 6px;
        text-decoration: none;
        font-size: 14px;
        font-weight: 600;
      }
      .primary { background: #7fae8f; color: #16201a; }
      .secondary { border: 1px solid #3c4449; color: #d5dce0; }
    </style>
  </head>
  <body>
    <main>
      <div class="code">HTTP 404</div>
      <h1>页面不存在 / Page Not Found</h1>
      <p>你访问的链接无效或已下线。请返回 KeyTrace 在线打字练习首页，或访问官网了解更多功能。</p>
      <div class="actions">
        <a class="primary" href="/">开始打字练习</a>
        <a class="secondary" href="/en/">Practice (EN)</a>
        <a class="secondary" href="https://keytrace.me/">访问官网</a>
      </div>
    </main>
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
    ["192x192", "/assets/icon-192.png"],
    ["512x512", "/assets/icon-512.png"],
  ]
    .filter(([, key]) => typeof assetsMap[key] === "string")
    .map(([sizes, key]) => ({ sizes, href: assetsMap[key] }));
  const appleTouchIcon =
    typeof assetsMap["/assets/apple-touch-icon.png"] === "string"
      ? assetsMap["/assets/apple-touch-icon.png"]
      : null;
  const icon192 = assetsMap["/assets/icon-192.png"];
  const icon512 = assetsMap["/assets/icon-512.png"];
  const zhMessagesChunk =
    typeof assetsMap["/assets/messages-zh-hans.js"] === "string"
      ? assetsMap["/assets/messages-zh-hans.js"]
      : null;
  const enMessagesChunk =
    typeof assetsMap["/assets/messages-en.js"] === "string"
      ? assetsMap["/assets/messages-en.js"]
      : null;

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

  const sharedRenderAssets = { styles, scripts, favicons, appleTouchIcon };
  const homeAlternates = [
    { hreflang: "zh-Hans", href: BASE_URL },
    { hreflang: "en", href: `${BASE_URL}en/` },
    { hreflang: "x-default", href: BASE_URL },
  ];
  const helpAlternates = [
    { hreflang: "zh-Hans", href: `${BASE_URL}help` },
    { hreflang: "en", href: `${BASE_URL}en/help` },
    { hreflang: "x-default", href: `${BASE_URL}help` },
  ];

  const zhRenderAssets = {
    ...sharedRenderAssets,
    preloadScripts: zhMessagesChunk ? [zhMessagesChunk] : [],
  };
  const enRenderAssets = {
    ...sharedRenderAssets,
    preloadScripts: enMessagesChunk ? [enMessagesChunk] : [],
  };

  // Emit dedicated static HTML entry files for each valid SPA route so Cloudflare Pages
  // serves them directly with HTTP 200 (no _redirects 308 quirks) while any unknown URL
  // (such as legacy /profile/example4) falls through to 404.html with HTTP 404.
  await writeFile(
    join(OUT_DIR, "index.html"),
    renderHtml({
      ...zhRenderAssets,
      locale: "zh-hans",
      title: "在线打字练习 - KeyTrace",
      description:
        "免登录即开即练：支持中文全拼、双拼声韵解耦、英文盲打、13 门编程语言代码符号与数字练习。练习进度保存在浏览器本地，可选搭配 Windows 桌面端同步日常薄弱键位。",
      canonicalUrl: BASE_URL,
      alternates: homeAlternates,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "en", "index.html"),
    renderHtml({
      ...enRenderAssets,
      locale: "en",
      title: "Adaptive Online Typing Practice - KeyTrace",
      description:
        "Start adaptive touch typing immediately with zero sign-up: Chinese Pinyin & Shuangpin, English, 13 code languages, and numbers. Practice progress is stored locally in your browser, with optional Windows desktop sync.",
      canonicalUrl: `${BASE_URL}en/`,
      alternates: homeAlternates,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "help.html"),
    renderHtml({
      ...zhRenderAssets,
      locale: "zh-hans",
      title: "打字练习使用指南 - KeyTrace",
      description:
        "了解 KeyTrace 自适应打字练习算法、标准指法分区与渐进式键位解锁说明。",
      canonicalUrl: `${BASE_URL}help`,
      alternates: helpAlternates,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "en", "help.html"),
    renderHtml({
      ...enRenderAssets,
      locale: "en",
      title: "Typing Practice Guide - KeyTrace",
      description:
        "Learn how KeyTrace adaptive typing lessons, finger placement zones, and progressive key unlocking work.",
      canonicalUrl: `${BASE_URL}en/help`,
      alternates: helpAlternates,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "profile.html"),
    renderHtml({
      ...zhRenderAssets,
      locale: "zh-hans",
      title: "练习记录 - KeyTrace",
      description: "查看你的本地打字速度、准确率趋势与各键位掌握度统计。",
      canonicalUrl: `${BASE_URL}profile`,
      noindex: true,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "en", "profile.html"),
    renderHtml({
      ...enRenderAssets,
      locale: "en",
      title: "Typing Profile & Stats - KeyTrace",
      description:
        "View your local typing speed, accuracy trends, and per-key mastery statistics.",
      canonicalUrl: `${BASE_URL}en/profile`,
      noindex: true,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "keytrace.html"),
    renderHtml({
      ...zhRenderAssets,
      locale: "zh-hans",
      title: "日常打字统计 - KeyTrace",
      description: "连接本机 KeyTrace 桌面端查看脱敏后的日常弱键与节奏统计。",
      canonicalUrl: `${BASE_URL}keytrace`,
      noindex: true,
    }),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "en", "keytrace.html"),
    renderHtml({
      ...enRenderAssets,
      locale: "en",
      title: "Daily Typing Monitor - KeyTrace",
      description:
        "Connect to local KeyTrace Desktop to inspect anonymized real-world weak-key statistics.",
      canonicalUrl: `${BASE_URL}en/keytrace`,
      noindex: true,
    }),
    "utf8",
  );

  await writeFile(join(OUT_DIR, "404.html"), renderNotFoundHtml(), "utf8");

  await writeFile(
    join(OUT_DIR, "robots.txt"),
    [
      "User-agent: *",
      "Allow: /",
      "Disallow: /_/",
      "",
      `Sitemap: ${BASE_URL}sitemap.xml`,
      "",
    ].join("\n"),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "sitemap.xml"),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      "  <url>",
      `    <loc>${BASE_URL}</loc>`,
      `    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${BASE_URL}" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}en/" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}" />`,
      "    <changefreq>weekly</changefreq>",
      "    <priority>1.0</priority>",
      "  </url>",
      "  <url>",
      `    <loc>${BASE_URL}en/</loc>`,
      `    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${BASE_URL}" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}en/" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}" />`,
      "    <changefreq>weekly</changefreq>",
      "    <priority>0.9</priority>",
      "  </url>",
      "  <url>",
      `    <loc>${BASE_URL}help</loc>`,
      `    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${BASE_URL}help" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}en/help" />`,
      "    <changefreq>monthly</changefreq>",
      "    <priority>0.6</priority>",
      "  </url>",
      "  <url>",
      `    <loc>${BASE_URL}en/help</loc>`,
      `    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${BASE_URL}help" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}en/help" />`,
      "    <changefreq>monthly</changefreq>",
      "    <priority>0.5</priority>",
      "  </url>",
      "</urlset>",
      "",
    ].join("\n"),
    "utf8",
  );

  await writeFile(
    join(OUT_DIR, "_headers"),
    [
      "/assets/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "",
      "/sw.js",
      "  Cache-Control: public, max-age=0, must-revalidate",
      "",
      "/profile",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/profile/*",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/keytrace",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/keytrace/*",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/en/profile",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/en/profile/*",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/en/keytrace",
      "  X-Robots-Tag: noindex, nofollow",
      "",
      "/en/keytrace/*",
      "  X-Robots-Tag: noindex, nofollow",
      "",
    ].join("\n"),
    "utf8",
  );

  const webManifest = {
    name: "KeyTrace",
    short_name: "KeyTrace",
    description:
      "Adaptive touch typing trainer for Chinese Shuangpin/Quanpin, English, Code & Numbers.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#222526",
    theme_color: "#222526",
    icons: [
      ...(icon192
        ? [
            {
              src: icon192,
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
          ]
        : []),
      ...(icon512
        ? [
            {
              src: icon512,
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
          ]
        : []),
    ],
  };
  await writeFile(
    join(OUT_DIR, "manifest.webmanifest"),
    `${JSON.stringify(webManifest, null, 2)}\n`,
    "utf8",
  );

  const swPath = join(REPO_ROOT, "root", "public", "sw.js");
  const worker = await readFile(swPath, "utf8");
  const version = createHash("sha256")
    .update(JSON.stringify(manifest))
    .update(worker)
    .digest("hex")
    .slice(0, 16);
  const entries = [
    ...new Set(
      [
        ...scripts,
        ...styles,
        zhMessagesChunk,
        enMessagesChunk,
        ...favicons.map((icon) => icon.href),
        appleTouchIcon,
      ].filter(Boolean),
    ),
  ];
  await writeFile(
    join(OUT_DIR, "sw.js"),
    worker
      .replace('"fallback-v1"', JSON.stringify(version))
      .replace(
        "const ENTRY_ASSETS = [];",
        `const ENTRY_ASSETS = ${JSON.stringify(entries)};`,
      ),
  );
  const icoPath = join(REPO_ROOT, "root", "public", "favicon.ico");
  if (await exists(icoPath)) {
    await cp(icoPath, join(OUT_DIR, "favicon.ico"));
  }

  console.log(`Built static web app in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
