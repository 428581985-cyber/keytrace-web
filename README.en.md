# <img src="assets/keytrace.svg" alt="KeyTrace" width="32" height="32" align="absmiddle" /> KeyTrace Web

> **KeyTrace** is a free, open-source adaptive online typing trainer ([app.keytrace.me/en/](https://app.keytrace.me/en/)) supporting Chinese Pinyin & Shuangpin, English touch typing, 13 code languages, and numbers. Paired with the optional Windows desktop companion [KeyTrace](https://github.com/428581985-cyber/keytrace), real-world typos and hesitations feed directly back into your practice.  
> **This repository is the web trainer and adaptive drill engine** (built upon [keybr.com](https://github.com/aradzie/keybr.com)).

[简体中文](README.md) · **English** · 🌐 **[Official Website (keytrace.me)](https://keytrace.me)** · ⚡ **[Practice Online (app.keytrace.me)](https://app.keytrace.me)** · 💬 **[Issues](https://github.com/428581985-cyber/keytrace-web/issues)**

[![Website](https://img.shields.io/badge/Website-keytrace.me-10b981.svg)](https://keytrace.me)
[![Online App](https://img.shields.io/badge/Practice%20Online-app.keytrace.me-059669.svg)](https://app.keytrace.me)
[![CI](https://github.com/428581985-cyber/keytrace-web/actions/workflows/ci.yml/badge.svg)](https://github.com/428581985-cyber/keytrace-web/actions/workflows/ci.yml)
[![Release](https://github.com/428581985-cyber/keytrace-web/actions/workflows/release.yml/badge.svg)](https://github.com/428581985-cyber/keytrace-web/actions/workflows/release.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-24%2B%20%2F%2026%20LTS-339933.svg)](https://nodejs.org/)
[![Local-First](https://img.shields.io/badge/Privacy-100%25%20Local--First-teal.svg)](#privacy--licensing)
[![Companion](https://img.shields.io/badge/Companion-KeyTrace%20(MIT)-orange.svg)](https://github.com/428581985-cyber/keytrace)

<p align="center">
  <a href="https://www.bilibili.com/video/BV1vhS7zUECh/">
    <img src="assets/keytrace-video.webp" width="680" alt="How everyday typing shapes your next practice session" />
  </a><br />
  <a href="https://www.bilibili.com/video/BV1vhS7zUECh/">▶ Watch the KeyTrace Official Film on Bilibili (1:28, Chinese text)</a> · <a href="https://keytrace.me/">Play directly on keytrace.me</a>
</p>

> [!NOTE]
> **AGPL-3.0 Derivative Notice**
> Derived from [aradzie/keybr.com](https://github.com/aradzie/keybr.com) (Copyright Aliaksandr Radzivanovich, GNU AGPL v3.0; modified 2026) and released under GNU Affero General Public License v3.0. Runs completely offline on SQLite as a standalone trainer or pairs seamlessly with the MIT-licensed Windows collector [428581985-cyber/keytrace](https://github.com/428581985-cyber/keytrace).

---

## Live Demos

| Chinese Xiaohe Shuangpin (Decoupled Initials / Finals) | English Touch Typing (IME-Bypassed + Weak-Key Guidance) |
| :---: | :---: |
| ![Chinese Shuangpin Live Demo](assets/demo-zh-practice.webp) | ![English Typing Live Demo](assets/demo-en-practice.webp) |

<p align="center">
  <img src="assets/demo-mini-hud.gif" alt="KeyTrace Desktop Floating HUD Live Attribution Demo" width="760" />
</p>

## More Screenshots

| Profile Dual Mastery Heatmaps | Code Mode (13 Languages + Symbol Targeting) |
| :---: | :---: |
| ![Profile Dual Mastery](assets/screenshot-profile-mastery.png) | ![Code Practice](assets/screenshot-code-practice.png) |

---

## Single Front Door — Quick Start

Although the ecosystem separates its web trainer (**AGPL-3.0**) and Windows desktop keystroke collector (**MIT**) at the source level, **you only need one install path**. Pick the option that matches your goal:

### Option A: Windows All-in-One Suite (Collector + Web Trainer, 1 Command)

Installs the verified latest **KeyTrace Suite** bundle (pre-built `keytrace-web` + `keytrace.exe` desktop collector), links your local tray menu, and adds a Desktop launcher — zero manual dual-repo setup:

```powershell
irm https://raw.githubusercontent.com/428581985-cyber/keytrace-web/main/scripts/install-suite.ps1 | iex
```

Or download `KeyTrace-Suite-<version>-win-x64.zip` from [GitHub Releases](https://github.com/428581985-cyber/keytrace-web/releases), extract it anywhere, and double-click `Start-KeyTrace-Suite.bat` (`Start-Web-Only.bat` launches without telemetry). *(Requires Node.js 24+ / 26 LTS; the installer can fetch it via `winget` automatically.)*

### Option B: Standalone Web Trainer (Zero Desktop Collector · Any OS)

Use pure web practice (6-key progressive unlock curriculum for Chinese/English, Code, Numbers) on Windows, macOS, or Linux with zero background processes:

- **Docker Compose (zero host setup)**:
  ```bash
  docker compose up -d
  # Open http://localhost:18300/
  ```
- **Portable Release Archive**: Download `keytrace-web-<version>-portable.zip` from [Releases](https://github.com/428581985-cyber/keytrace-web/releases), then run `./start.sh --standalone` (macOS/Linux) or `keybr-server.bat` (Windows).

### Option C: Build From Source (Developers)

Requirements: Node.js 24+ / 26 LTS and npm.

```bash
git clone https://github.com/428581985-cyber/keytrace-web.git
cd keytrace-web
npm install
npm run compile
npm run build

# Windows (auto-detects local keytrace.exe if present):
start-suite.bat

# macOS / Linux:
./start.sh
```

---

## What Makes KeyTrace Web Scientifically Different?

Upstream keybr and casual speed-test sites measure typing in synthetic isolation, lump two cognitive mappings onto one Shuangpin keycap, and mark keys "mastered" solely from raw timing. **KeyTrace Web** redesigns both measurement and adaptation:

```mermaid
flowchart LR
  A["Daily Work (IDE / Browser / Chat)"] -->|"KeyTrace Raw Input + UIA Diff (local JSONL)"| B["KeyTrace v7 Sync"]
  B -->|"P-burst 2000ms + Backspace recovery + pinyin-pro alignment"| C["Time-Decayed EMA + Multi-Factor Mastery"]
  C -->|"Empirical-Bayes friction + same-role peer median"| D["Adaptive Generator (ZH / EN / Code / Numbers)"]
  D -->|"Practice UI + Cursor Telemetry"| C
```

1. **Shuangpin Initial vs. Final Role Decoupling (`0xE100` / `0xE200` PUA Slots)**
   In Chinese Shuangpin, physical key `Q` means initial `q` in some syllables and final `-iu` in others; `C` means `c` vs. `-ao`; `U` means `sh` vs. `-u`. Informed by hierarchical motor control theory (Logan & Crump, 2011; Salthouse, 1986), KeyTrace Web splits every Shuangpin key into independent **Initial** (`0xE100 + ascii`) and **Final** (`0xE200 + ascii`) cognitive slots, aligns real-world telemetry to expected syllables with `pinyin-pro`, compares initials strictly against the initial median (and finals against the final median), and visualizes **23 Initials** and **26/27 Finals** on decoupled indicators and profile heatmaps.
2. **Real-World Daily Typing Closed-Loop (`KeyTrace` v7 + `KSPC`)**
   Instead of guessing weaknesses from 5-minute drills alone, KeyTrace Web ingests local privacy-preserving `~/.keytrace/events/*.jsonl` logs with P-burst segmentation (`2000 ms` threshold, following Leijten & Van Waes, 2013), Backspace error-recovery attribution, `KSPC` efficiency & net/fluent WPM (Soukoreff & MacKenzie, 2003), and 5%–95% weighted Winsorized mean IKI. All **32 Shift-aware ASCII programming symbols** feed Code mode, while raw daily digits stay isolated from Numbers mode.
3. **Time-Decayed EMA & Multi-Factor Mastery Gating**
   Replaces static $\alpha = 0.1$ updates with a 7-day half-life decay ($\text{decay}(\Delta t) = 2^{-\Delta t / 7\text{d}}$ beyond a 1-hour sitting window) and `0.5×` speed / `0.35×` error weighting for noisier daily KeyTrace telemetry. Key mastery requires **speed ratio × accuracy penalty above 2% error × minimum sample threshold (`>= 15` hits)** — eliminating false-green low-sample or high-typo keys.
4. **Empirical-Bayes Weakness Targeting & Anti-Repetition Sampling**
   Smooths small-sample error rates using Beta-Binomial shrinkage ($\text{prior} = 0.25 / 6$), ranks drills by combined friction (`2.0 × shrunkErr + effectiveSlow`), blocks short-term drill droning via sliding cooldown windows (`16` words ZH, `10` words EN), and re-ranks grammar-synthesized Code snippets toward your weakest programming symbols.

> **Read the full derivation, equations, constants & academic citations in [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md).**

### Comparison at a Glance

| Feature | **KeyTrace Web + KeyTrace** | **Upstream keybr.com** | **Monkeytype** |
| --- | --- | --- | --- |
| **Daily Real-World Keystroke Loop** | Local Raw Input + UIA (`auto` / `standalone` toggle) | None | None |
| **Chinese Pinyin Engine** | Xiaohe / Ziranma / Microsoft / Sogou Shuangpin + Quanpin + Fuzzy Pinyin | None | Wordlists only |
| **Shuangpin Initial / Final Decoupling** | Dual PUA slots, `pinyin-pro` alignment, dual mastery heatmaps | None | None |
| **Code Mode Weakness Targeting** | 13 grammar-synthesized languages + 32 Shift-aware symbol weights | None | Static code excerpts |
| **Mastery Gating & Regularization** | Speed × Accuracy × Samples (`>= 15`) + Empirical-Bayes shrinkage | Speed-only EMA | Session summary |
| **Data Ownership & Privacy** | 100% local SQLite + `~/.keytrace/` JSONL (zero cloud uploads) | Cloud account / ads | Cloud account |

---

## Core Modes & Capabilities

- **Chinese Practice (`中文练习`)**: Five built-in layouts — **Xiaohe (`zh-sp`)**, **Ziranma (`zh-sp-zrm`)**, **Microsoft (`zh-sp-ms`, with `;` -> `ing`)**, **Sogou (`zh-sp-sg`)**, and **Quanpin (`zh-qp`)** — with dual-line Hanzi + code rendering, fuzzy pinyin toggles with paired contrast practice, polyphone tolerance, independent Initial/Final 6-key progressive unlock across both standalone and KeyTrace-linked modes, and independent Chinese target speed (`25 WPM` default).
- **English Practice (`英文练习`)**: Frequency-sorted natural vocabulary with dictionary-tail filtering (`stripAlphabeticalTail`), progressive unlocking, and independent English target speed (`35 WPM` default).
- **Code Practice (`代码练习`)**: Grammar-driven synthesis across **13 languages** (`Python`, `TypeScript`, `JavaScript`, `C/C++`, `C#`, `Go`, `Rust`, `Java`, `HTML`, `CSS`, `Shell`, `Regex`, `PHP`), pinned language & syntax toolbar inside `<TextArea>`, and weakness-weighted symbol selection.
- **Numbers Practice (`数字练习`)**: Benford's Law leading-digit weighted numeric sequences (`3–6` digits) isolated from noisy daily KeyTrace logs.
- **Ergonomic UI Details**: Zero-layout-shift mode switching, inline consecutive-error cursor badge (`2–10` misses), key-focus change toast notifications, draggable/resizable practice cards, light/dark View Transition toggle, and standalone vs. KeyTrace strict data isolation.

---

## For AI Agents, Developers & Contributors

- **Machine-Readable Agent Index**: [`llms.txt`](llms.txt) (follows the `llmstxt.org` specification for fast capability and code-map discovery)
- **Scientific Whitepaper**: [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md)
- **Developer & CI Conventions**: [`AGENTS.md`](AGENTS.md)
- **Offline KeyTrace Import Guide**: [`docs/IMPORT-HOWTO.md`](docs/IMPORT-HOWTO.md)

### Verification Commands

```bash
npm run compile
npm run lint
npm run stylelint
env DATABASE_CLIENT=sqlite npm test

# Isolated Playwright E2E suite (requires build + Python playwright):
python e2e/run_e2e.py --isolated --all
```

---

## Privacy & Licensing

- **100% Local-First**: All training statistics are stored locally in SQLite / browser IndexedDB (`DATA_DIR=./data` or Docker volume `/data`). When paired with KeyTrace, raw keystroke events stay on your disk inside `~/.keytrace/events/*.jsonl` — nothing is ever uploaded.
- **Public Server / No-Telemetry Mode**: Set `KEYTRACE_ENABLED=false` (default inside `Dockerfile` and `docker-compose.yaml`) to completely disable local KeyTrace filesystem scanning, API routes, and UI polling.
- **Licenses**:
  - **KeyTrace Web** (`428581985-cyber/keytrace-web`): **GNU Affero General Public License v3.0** ([`LICENSE`](LICENSE)), derived from [aradzie/keybr.com](https://github.com/aradzie/keybr.com).
  - **KeyTrace** (`428581985-cyber/keytrace`): **MIT License** — independent companion collector; see its repository for source and notices.
