export const APP_VERSION = "v1.4.4";

export type ChangelogEntry = {
  readonly version: string;
  readonly date: string;
  readonly zh: readonly string[];
  readonly en: readonly string[];
};

export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = [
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
