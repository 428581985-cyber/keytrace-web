export const APP_VERSION = "v1.9.0";

export type ChangelogEntry = {
  readonly version: string;
  readonly date: string;
  readonly zh: readonly string[];
  readonly en: readonly string[];
};

export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = [
  {
    version: APP_VERSION,
    date: "2027-01-01",
    zh: [
      "重构中文现代常用词库并新增多音字宽容判定（#12）：基于《现代汉语常用词表（第2版）》与雾凇拼音重新筛选 10,048 条现代常用词（含 7,543 条常用词与 2,505 条成语），清理生僻人名、地名与错别字；修正「功不可没」「长安街」「全长」「那些」「一针见血」等多音字默认读音，并在中文设置中新增「多音字宽容判定」开关（开启后敲出任意合法读音均算通过）。",
      "新增练习页独立视图控制与分模式自定义字体（#11）：右上角视图按钮升级为三项独立开关（顶部信息面板 / 单行极简信息 / 底部虚拟键盘），支持单独隐藏顶部面板或切换低干扰单行状态条；中文、英文、数字、代码、Markdown 五个模式现可各自独立设置字体或输入本机任意字体名；内置 JetBrains Mono 并设为代码/数字默认字体，新增 System Code (VS Code) 预设，中文默认切换为「微软雅黑 / 苹方」（保留宋体可选），打字区关闭编程连字并优化代码模式亮暗双主题语法配色。",
      "优化中文双拼全达标后的练习体验：移除双拼全部音素达标后仍硬锁单键追中位数的机制，全部声韵母达标后自动释放单键锁定，进入全词库自由练习并按弱键权重自然加权（与英文、全拼、Markdown 保持一致）。",
      "精简练习页与设置项布局：将「显示双拼码 / 显示拼音」与代码语言切换统一收口至设置面板；移除「按键盘按键顺序排列字母」，将「新键冷启动加速」归入「键盘与通用」，数字模式「本福特定律」调整为默认关闭，并修复字体选项标签间距。",
      "祝大家元旦快乐！",
    ],
    en: [
      "Rebuilt the modern Chinese lexicon & added polyphone tolerance (#12): curated 10,048 everyday modern words (7,543 words + 2,505 idioms) from the Modern Chinese Common Word List and Rime Ice, removing obscure proper nouns and typos; fixed misread polyphones such as 「功不可没」, 「长安街」, 「全长」, 「那些」, and 「一针见血」, and added an optional Polyphone tolerance toggle in Chinese settings.",
      "Added independent Practice view controls & per-mode custom local fonts (#11): the top-right view icon now opens a 3-toggle popover (Top info panel / Single-line compact bar / Virtual keyboard) for distraction-free layouts; Chinese, English, Numbers, Code, and Markdown each store independent fonts with custom local font name support; bundled JetBrains Mono as the default Code/Numbers font alongside a System Code (VS Code) preset, updated the default Chinese font to Microsoft YaHei / PingFang SC (keeping SimSun available), disabled programming ligatures in the typing arena, and upgraded Code syntax colors for light and dark themes.",
      "Unified post-mastery weighted free practice for Chinese Shuangpin: removed the single-key median-chasing lock once all initials and finals reach target speed, releasing focus into full-dictionary weighted free practice consistent with English, Quanpin, and Markdown.",
      "Streamlined Practice & Settings UI: moved Pinyin/Shuangpin code visibility and Code language selection into Settings, retired Order letters by keyboard layout, moved New-key fast warmup under Keyboard & General, defaulted Numbers Benford's law to off, and fixed font label alignment.",
      "Happy New Year!",
    ],
  },
  {
    version: "v1.8.2",
    date: "2026-12-30",
    zh: [
      "修复中文双拼模式下「旧键复习」未生效的逻辑缺陷，并将复习策略统一升级为三档「快速解锁 / 自动模式 / 严格模式」（#9）：覆盖英文、全拼、双拼与 Markdown 逐键模式，默认保持「快速解锁」；「自动模式」下支持自定义复习触发阈值（默认 80%，50%–95% 可调），当已解锁键位在阈值以下连续退步时自动回退复习，并在练回 100% 目标速度后恢复推进，同时兼容老用户旧版勾选记录。",
      "练习页新增原生样式「退回复习该键位」提示：触发旧键回退复习时以与解锁提示一致的原生气泡呈现，不打断打字节奏。",
      "设置 → 键盘与通用 → 「输入选项」新增三组同步高仿演示动画（仅在展开「设置说明」时显示）：基于真实输入引擎与练习区样式，左侧同步展示光标与错字反馈，右侧以紧凑 3 键滑动窗口联动展示键入按键（含退格 ⌫ 与空格开口框），支持实时切换勾选状态对比效果。",
      "优化全站排版与设置页视觉层次：小幅放大各分辨率基础字号并收紧全站行距，统一设置项常规字重，为设置释义增加退阶配色与整齐左缩进，让选项与说明主次更清晰。",
    ],
    en: [
      "Fixed an issue where Shuangpin progressive mode ignored key review settings, and unified review behavior into a 3-tier policy — Fast Unlock / Auto Mode / Strict Mode (#9) — shared across English, Quanpin, Shuangpin, and Markdown progressive modes (defaults to Fast Unlock, preserving legacy opt-ins). Auto Mode introduces a customizable review trigger threshold (default 80%, 50%–95%) that steps back to review a regressed unlocked key and exits once it returns to 100% target speed.",
      "Added a native 'Reviewing regressed key!' announcement toast matching the existing key-unlock notification style whenever a lesson steps back to review an earlier key.",
      "Added three synchronized high-fidelity typing demos inside Settings → Keyboard & General → Typing Options (visible only when explanations are expanded): driven by the real TextInput engine with a live compact 3-key sliding keycap window (including dedicated Backspace and open-box Space tiles) that reacts immediately as each checkbox is toggled.",
      "Refined sitewide typography and settings hierarchy: slightly enlarged responsive base font sizes, tightened line heights and spacing, standardized regular label weights, and added muted indented styling for setting explanations.",
    ],
  },
  {
    version: "v1.8.1",
    date: "2026-12-29",
    zh: [
      "全面升级「本地防丢保护」为专属目录自动备份与 5 局分系统引导：可在「文档」或网盘目录中绑定专属文件夹，自动维护最新备份 keytrace-backup.json、上一版有效轮转副本 keytrace-backup.prev.json 与按当前语言生成的防误删说明文件；内置绑定自动合并与写前防低记录覆盖高记录两道数据安全护栏，并在满 5 轮且尚无浏览器外备份时按系统提供不抢焦点的本地目录 / Windows 桌面端引导。",
      "Windows 桌面端下载切换至 Cloudflare R2 国内直链（dl.keytrace.me），侧边栏、备份引导与个人资料页均可免梯子直接下载，同时保留 GitHub Releases 备用入口。",
      "精简个人资料页防丢卡片与权限交互：已开启桌面端硬盘镜像或已绑定目录时自动收起冗余说明与操作行；写入失败、目录丢失与权限拒绝等异常改用语义错误红提示，避免与成功状态混淆；同步精简反馈引导气泡文案。",
      "优化 CapsLock 大写锁定防误触：全模式下开启大写锁定时立即模糊打字区并暂停输入，关闭后无缝恢复，避免误触连敲污染错键与速度统计。",
      "解决了部分已知问题。",
    ],
    en: [
      "Upgraded Local Anti-Loss Protection to dedicated directory auto-backup with OS-aware 5-lesson onboarding: bind a folder in Documents or a synced drive to automatically maintain keytrace-backup.json, a validated previous-generation copy (keytrace-backup.prev.json), and a localized README; includes bind-time history merging, pre-write drop guards preventing accidental data loss, and non-intrusive onboarding or re-authorization prompts.",
      "Switched Windows desktop installer links across the sidebar, backup onboarding, and Profile page to the Cloudflare R2 direct CDN (dl.keytrace.me) with GitHub Releases kept as a fallback.",
      "Streamlined the Profile backup vault card: hides redundant instructions and controls once desktop mirroring or folder auto-backup is active, uses semantic error colors for write failures, and tightened the feedback tip copy.",
      "Hardened Caps Lock guard across all modes: blurs the typing area and pauses input while Caps Lock is on, resuming seamlessly once turned off so accidental uppercase bursts do not pollute key stats.",
      "Fixed several known issues.",
    ],
  },
  {
    version: "v1.8.0",
    date: "2026-12-28",
    zh: [
      "新增独立顶级练习模式「Markdown 练习（MD）」（#5）：支持标题、强调/删除线、链接/图片、列表/任务清单/引用、行内/围栏代码块、GFM 表格及可选进阶扩展（LaTeX 公式 / Callout / 双链），默认采用「逐键引导解锁」（20 WPM 独立目标速度，同键连击仅计首击防注水）+ 4 层科学配色 + 类 Notion/Typora「原地成型」实时排版，并内置可选右侧目标排版/实时预览框与左源码→右效果速查卡片。",
      "全面升级应用内「反馈建议」与版本号「更新日志 / 我的反馈」弹窗：去胶囊统一大号扁平风格，重构为「反馈类型（单选）× 涉及模块（10 项可多选）」；Issue 追踪升级为全生命周期状态监控（待办中 → 正在处理 → 已解决），自动同步 GitHub Project 状态并仅提示最新进展，问题解决后附带温和的 Star 支持入口。",
      "修复「光标与音效」设置页在代码/数字模式下示例句误用中文拼音渲染导致乱码的问题。",
    ],
    en: [
      "Added a dedicated top-level Markdown practice mode (MD) (#5): supports headings, emphasis/strikethrough, links/images, lists/tasks/blockquotes, inline & fenced code blocks, GFM tables, and optional extended syntax (LaTeX math / callouts / wikilinks), with progressive symbol unlock (independent 20 WPM target speed, first-tap-of-run scoring), 4-tier syntax coloring, Notion/Typora-style live inline formatting, an optional bound side preview pane, and a source-to-result cheat sheet.",
      "Upgraded the in-app Feedback and Changelog / My Feedback dialogs: larger flat non-pill design, orthogonal multi-select module taxonomy, and full issue lifecycle tracking (Todo → In progress → Completed) synced with GitHub Project status showing only the latest stage update.",
      "Fixed the Cursor & Sounds settings preview erroneously rendering the English sample sentence through the Chinese Pinyin renderer under Code/Numbers modes.",
    ],
  },
  {
    version: "v1.7.2",
    date: "2026-12-28",
    zh: [
      "新增三层「本地防丢保护」（零云端、零登录）：① 自动向浏览器申请持久存储权限并在新增 50 轮未备份时温和提醒；② 连接本机 Windows 桌面端时，每次练习与修改设置自动原子镜像至硬盘 .keytrace/web-backup.json（保留 .bak 容灾），清缓存或换浏览器后自动提示「一键恢复」；③ 个人资料页支持绑定本地/网盘同步目录中的 JSON 备份文件，练完自动静默写入。",
    ],
    en: [
      "Added 3-layer Local Anti-Loss Protection (zero cloud, no account): (1) automatic browser persistent storage request + gentle backup reminder every 50 new lessons; (2) automatic atomic disk mirroring to ~/.keytrace/web-backup.json (.bak failover) via KeyTrace Desktop with one-click recovery if browser storage is cleared; (3) optional File System Access auto-backup file binding in Profile (works with local or OneDrive/iCloud sync folders).",
    ],
  },
  {
    version: "v1.7.1",
    date: "2026-12-27",
    zh: [
      "大幅优化首屏与二次打开速度：Service Worker 导航升级为缓存优先并后台静默更新（二次打开近乎瞬开），核心练习页直出并提前预加载语言包以减少网络往返，静态资源全面启用 1 年 immutable 缓存。",
      "修复键盘监控页「中文 / 英文」薄弱键卡片混入数字 0–9 的问题，仅展示真实字母及对应双拼键位。",
      "全面重写「帮助」使用指南与练习引导幻灯片中文文案，移除失效的旧版示例资料链接；新增 URL 参数直达指定练习模式与双拼方案（如 ?mode=shuangpin&scheme=shoudao）。",
    ],
    en: [
      "Significantly sped up initial and repeat loads: upgraded Service Worker navigation to stale-while-revalidate for near-instant repeat visits, eliminated lazy-chunk waterfall on the main practice route with locale preloading, and enabled 1-year immutable caching for hashed assets.",
      "Fixed digits 0–9 leaking into Chinese/English weak-key cards on the KeyTrace Monitor page.",
      "Rewrote Chinese Help guide and onboarding tour copy naturally, removed broken legacy example profile links, and added direct URL entry for practice modes and Shuangpin schemes.",
    ],
  },
  {
    version: "v1.7.0",
    date: "2026-12-27",
    zh: [
      "新增 4 套主流与新锐双拼内置预设：首道双拼（#3、#4）、拼音加加双拼、智能 ABC 双拼与紫光双拼，内置方案扩充至 8 套并按热度排序。",
      "新增交互式「自定义双拼」键位编辑器：复用练习页虚拟键盘，点选任意按键即可自由绑定/取消全部声母、34 个韵母与 12 组零声母规则，支持动态例词预览与保存前完整性校验；用户定制的方案会自动置顶显示。",
      "代码模式新增独立目标打字速度标准（默认 25 WPM），与中文、英文目标速度三套独立保存并随模式自动切换。",
      "个人资料页「下载数据 / 导入数据」升级为完整备份（keytrace-backup.json），同时包含历史打字记录与全部个人设置（含自定义双拼键位），并向下兼容旧版纯数据文件。",
      "侧边栏新增免 GitHub 登录的应用内「反馈建议」弹窗，并在版本号面板内新增「我的反馈」Issue 状态追踪与修复专属提醒。",
    ],
    en: [
      "Added 4 new built-in Shuangpin presets — Shoudao (#3, #4), Pinyin++, Smart ABC, and Ziguang — expanding built-in schemes to 8, ordered by popularity.",
      "Added interactive Custom Shuangpin editor reusing the virtual keyboard: click any key to assign/unbind initials, all 34 finals, and 12 zero-initial rules with dynamic word preview and completeness validation.",
      "Added an independent target typing speed setting for Code mode (25 WPM default), saved separately from Chinese and English target speeds.",
      "Upgraded Profile Download/Import data to full backups (keytrace-backup.json) preserving both typing history and all user settings (including custom Shuangpin mappings), while staying compatible with legacy files.",
      "Added an in-app guest Feedback modal requiring no GitHub account, plus per-submitter Issue status tracking and resolved-issue popups inside the version dialog.",
    ],
  },
  {
    version: "v1.6.0",
    date: "2026-12-22",
    zh: [
      "全面升级「零明文隐私架构」：网页端改为仅从本机桌面端读取脱敏键位聚合统计（/v1/summary 与 /v1/sync），监控面板移除打字原文与上屏片段展示，浏览器 F12 抓包亦无任何打字明文。",
      "大幅优化练习页打字流畅度与光标跟手度（隔离键盘高亮无关重渲染，平滑光标过渡缩短至 45ms）。",
      "个人资料页新增 JSON 历史练习记录「导入数据」按钮，换机或迁移老记录更方便。",
    ],
    en: [
      "Upgraded to Zero-Plaintext Privacy Architecture: web app now reads only local aggregated key stats (/v1/summary & /v1/sync) from KeyTrace Desktop and removes plaintext snippet previews.",
      "Optimized typing arena responsiveness by memoizing TextArea/ZhLines and tightening smooth caret transitions to 45ms.",
      "Added JSON typing history Import button on the Profile page for seamless backup restoration.",
    ],
  },
  {
    version: "v1.5.0",
    date: "2026-12-20",
    zh: [
      "网页版可直接连接本机 KeyTrace 桌面端，自动同步打字记录并显示监控状态。",
      "安装 PWA 后可离线打开中英文页面，已加载的练习、词库和其他资源可继续使用。",
    ],
    en: [
      "Connect directly to KeyTrace Desktop to sync typing history and see monitoring status.",
      "Open the PWA offline in either language and reuse previously loaded lessons, word lists and other assets.",
    ],
  },
  {
    version: "v1.4.5",
    date: "2026-12-20",
    zh: [
      "新增中文全拼/双拼自动识别提示（检测到双拼时直接提供小鹤/自然码/微软/搜狗方案选择）与模糊音混淆自动检测（「是否添加模糊音」），点击「忽略」后永久不再打扰。",
      "双拼声母/韵母键位栏支持将已开启的互为模糊音键位在视觉上合并为单一矩形块（如 I/C、F/G），共享状态与聚焦逻辑。",
      "优化「目标偏高」提示算法：改为本轮至少练完 1 组、累计 ≥ 10 轮且近 5 轮中位速度较前 5 轮停滞（提升 < 0.5 wpm）或预计超 40 轮时才触发。",
      "侧边栏「升级桌面监控」仅在 Windows 显示，点击先探测本机 18300 是否已在运行，未运行则直链下载最新 .exe 安装包。",
    ],
    en: [
      "Added automatic Quanpin/Shuangpin scheme detection (with quick scheme picker) and fuzzy-pinyin confusion detection, with permanent ignore.",
      "Merged enabled mutually-fuzzy Shuangpin keys into unified rectangular tiles (e.g. I/C, F/G) sharing mastery color and focus state.",
      "Upgraded stuck-key target hint to trigger only after completing a round with ≥ 10 samples when recent 5-round median WPM plateaus (< 0.5 wpm gain) or ETA exceeds 40 rounds.",
      "Sidebar Upgrade Desktop link now shows on Windows only, checks if local port 18300 is already running, and otherwise downloads the latest .exe installer directly.",
    ],
  },
  {
    version: "v1.4.4",
    date: "2026-12-19",
    zh: [
      "更换为透明镂空背景的 KeyTrace 翠绿渐变几何 K 图标（192/512 高清透明 PNG 与 iOS 专用图标），完美适配手机毛玻璃与自适应桌面主题。",
      "新增 PWA 应用清单（manifest.webmanifest）与轻量 Service Worker，支持在手机浏览器直接安装为独立应用，隐藏浏览器角标与地址栏。",
    ],
    en: [
      "Replaced legacy dark-circle favicon with transparent-background KeyTrace emerald K icons (192/512 PNG + solid iOS apple-touch-icon) so home-screen glass/adaptive themes render cleanly.",
      "Added PWA web app manifest and lightweight Service Worker for standalone mobile app installation without browser shortcut badges.",
    ],
  },
  {
    version: "v1.4.3",
    date: "2026-12-19",
    zh: [
      "优化手机端软键盘输入通道，从系统层关闭移动端输入法自动联想、候选词条与自动拼写纠错，同时保持退格键正常可用。",
    ],
    en: [
      "Disabled mobile soft-keyboard predictive text, auto-suggestions, and autocorrect via a secure raw-ASCII input channel on touch devices while preserving Backspace.",
    ],
  },
  {
    version: "v1.4.2",
    date: "2026-12-19",
    zh: [
      "修复后台 KeyTrace 同步完成时打断正在进行的练习、退回开头并重新换词的问题（改为本轮结束后再无缝应用最新同步进度）。",
    ],
    en: [
      "Fixed background KeyTrace sync interrupting an active typing round and regenerating words mid-lesson (updates now apply seamlessly after the current round ends).",
    ],
  },
  {
    version: "v1.4.1",
    date: "2026-12-19",
    zh: [
      "修复个人资料页速度与准确度趋势图混入日常 KeyTrace 记录导致曲线看似退步的问题（现按纯网页练习口径计算，键位掌握热力图继续融合日常数据）。",
      "将当前键位解锁进度条内联进「当前字符」行并优化暗色主题对比度，对齐更整洁、阅读更清晰。",
    ],
    en: [
      "Fixed Profile speed/accuracy trend charts mixing KeyTrace daily telemetry with web practice sessions (trends now use web practice while mastery heatmaps keep unified data).",
      "Moved the key unlock progress bar inline into the Current Key row and improved dark-theme contrast with a calm sage-green fill.",
    ],
  },
  {
    version: "v1.4.0",
    date: "2026-12-18",
    zh: [
      "新增当前键位极简解锁进度条与「预计还需几轮达标」估算，卡关超过 8 轮时提供降速提示。",
      "新增「新键冷启动加速」设置（默认开启）：新键位前 5 轮快速收敛，避免初期手生拖慢解锁。",
      "导航栏新增版本号与更新日志弹窗，随时查看最近改进。",
      "本地启动器默认迁至专用端口 18300 / 18301，避免与常见 3000 开发端口冲突。",
    ],
    en: [
      "Added a calm minimalist unlock progress bar and estimated remaining lessons for the focused key, plus a gentle lower-target nudge if stuck for 8+ rounds.",
      "Added 'New key fast warmup' setting (enabled by default) so new keys calibrate faster over their first 5 lessons without altering stored history.",
      "Added sidebar version badge and bilingual changelog modal.",
      "Switched local Suite launchers to dedicated ports 18300 / 18301 to avoid conflicts with port 3000 dev servers.",
    ],
  },
  {
    version: "v1.3.0",
    date: "2026-12-15",
    zh: [
      "英文、数字与代码模式默认绕过系统中文输入法干扰，并补齐 CapsLock 与小键盘支持。",
      "双拼重构为三阶段渐进解锁：达标音素永久解锁不回退、挑最慢未达标音素逐个解锁、全达标后追平声/韵母中位数。",
      "粘性聚焦锁持久化至浏览器，刷新页面或切换设置不再中途跳键。",
    ],
    en: [
      "Bypassed OS Chinese IME interference in EN_US, Numbers, and Code modes with CapsLock and Numpad support.",
      "Upgraded Shuangpin to 3-phase progressive unlocking: passed phonemes stay permanently unlocked, slowest unpassed unlocks one at a time, and post-unlock practice targets initial/final track medians.",
      "Persisted sticky focus in localStorage so page reloads and settings toggles never jump keys mid-practice.",
    ],
  },
];
