# <img src="assets/keytrace.svg" alt="KeyTrace" width="32" height="32" align="absmiddle" /> KeyTrace Web

> **KeyTrace** 是一个免费、开源的在线打字练习网站（[app.keytrace.me](https://app.keytrace.me/)），支持中文全拼、双拼（含小鹤/自然码/微软/搜狗/首道及自定义双拼）、英文盲打、13 门编程语言代码符号与数字键练习。配合可选的 Windows 桌面工具 [KeyTrace](https://github.com/428581985-cyber/keytrace)，可以根据日常输入中的错键和迟滞情况安排针对性练习。  
> **本仓库为在线练习端与自适应训练引擎**（基于 [keybr.com](https://github.com/aradzie/keybr.com) 引擎深度重构）。

**简体中文** · [English](README.en.md) · 🌐 **[官方网站 (keytrace.me)](https://keytrace.me)** · ⚡ **[在线直接练习 (app.keytrace.me)](https://app.keytrace.me)** · 💬 **[提交 Issue](https://github.com/428581985-cyber/keytrace-web/issues)**

[![Website](https://img.shields.io/badge/Website-keytrace.me-10b981.svg)](https://keytrace.me)
[![Online App](https://img.shields.io/badge/在线练习-app.keytrace.me-059669.svg)](https://app.keytrace.me)
[![CI](https://github.com/428581985-cyber/keytrace-web/actions/workflows/ci.yml/badge.svg)](https://github.com/428581985-cyber/keytrace-web/actions/workflows/ci.yml)
[![Release](https://github.com/428581985-cyber/keytrace-web/actions/workflows/release.yml/badge.svg)](https://github.com/428581985-cyber/keytrace-web/actions/workflows/release.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-24%2B%20%2F%2026%20LTS-339933.svg)](https://nodejs.org/)
[![Local-First](https://img.shields.io/badge/Privacy-100%25%20Local--First-teal.svg)](#隐私与开源许可)
[![Companion](https://img.shields.io/badge/Companion-KeyTrace%20(MIT)-orange.svg)](https://github.com/428581985-cyber/keytrace)

<p align="center">
  <a href="https://www.bilibili.com/video/BV1vhS7zUECh/">
    <img src="assets/keytrace-video.webp" width="680" alt="让日常打字决定下一次练什么" />
  </a><br />
  <a href="https://www.bilibili.com/video/BV1vhS7zUECh/">▶ 在 B 站观看 KeyTrace 宣传片（1:28）</a> · <a href="https://keytrace.me/">在官网直接播放（keytrace.me）</a>
</p>

> [!NOTE]
> **AGPL-3.0 衍生声明 / Derivative Notice**
> 本项目基于 [aradzie/keybr.com](https://github.com/aradzie/keybr.com)（原作者 Aliaksandr Radzivanovich，GNU AGPL v3.0）进行二次开发（修改年份：2026），并继续依据 GNU Affero General Public License v3.0 开源。支持完全本地离线独立运行，也可与 MIT 开源的桌面采集器 [428581985-cyber/keytrace](https://github.com/428581985-cyber/keytrace) 联动形成闭环训练。

---

## 实机动图演示

| 中文小鹤双拼（声母 / 韵母两行解耦 + 实时监控联动） | 英文盲打（屏蔽中文输入法干扰 + 弱键热力引导） |
| :---: | :---: |
| ![中文双拼实机演示](assets/demo-zh-practice.webp) | ![英文练习实机演示](assets/demo-en-practice.webp) |

<p align="center">
  <img src="assets/demo-mini-hud.gif" alt="KeyTrace 桌面悬浮条实时识字与错键归因演示" width="760" />
</p>

> 搭配桌面端 KeyTrace 悬浮条：日常在任意软件打字时实时归因真手滑（过滤改措辞停顿与连删），自动同步回网页端针对最弱键位生成练习。

## 更多界面截图

| 个人资料页（声韵独立全色掌握热力图） | 代码练习（13 门语言 + 符号靶向抽样） |
| :---: | :---: |
| ![个人资料双热力图](assets/screenshot-profile-mastery.png) | ![代码练习界面](assets/screenshot-code-practice.png) |

---

## 单一入口 · 零门槛快速上手

虽然「Web 训练端（AGPL-3.0）」与「Windows 桌面采集端（MIT）」在架构与许可上保持清晰解耦，但**普通用户无需在两个仓库之间来回折腾**，按需选择以下任意一种方式一步到位：

### 方式一：Windows 一键全家桶（采集端 + 网页训练器整合包）

一行 PowerShell 命令自动下载校验最新 **KeyTrace Suite** 发布包（内含预构建 Web 服务 + `keytrace.exe`）、自动配置托盘互通并创建桌面快捷方式：

```powershell
irm https://raw.githubusercontent.com/428581985-cyber/keytrace-web/main/scripts/install-suite.ps1 | iex
```

也可前往 [GitHub Releases](https://github.com/428581985-cyber/keytrace-web/releases) 下载 `KeyTrace-Suite-<version>-win-x64.zip`，解压后直接双击 `Start-KeyTrace-Suite.bat` 即可同时启动采集托盘与网页训练器（仅用网页可双击 `Start-Web-Only.bat`）。*（运行本地 Web 服务需安装 Node.js 24+ / 26 LTS；一键脚本会在缺失时尝试通过 `winget` 自动安装。）*

### 方式二：纯网页独立版（零采集器依赖 · Windows / macOS / Linux）

仅需使用网页端中文双拼/全拼、英文、代码、数字渐进课程，不需要后台键盘采集：

- **Docker Compose 一键部署**：
  ```bash
  docker compose up -d
  # 浏览器访问 http://localhost:18300/
  ```
- **便携免编译包**：在 [Releases](https://github.com/428581985-cyber/keytrace-web/releases) 下载 `keytrace-web-<version>-portable.zip`，解压后执行 `./start.sh --standalone`（macOS / Linux）或 `keybr-server.bat`（Windows）。

### 方式三：源码构建（开发者）

环境要求：Node.js 24+ / 26 LTS 与 npm。

```bash
git clone https://github.com/428581985-cyber/keytrace-web.git
cd keytrace-web
npm install
npm run compile
npm run build

# Windows（会自动探测同级 keytrace.exe 并联动启动）：
start-suite.bat

# macOS / Linux：
./start.sh
```

---

## 核心创新与科学算法依据

传统打字软件常陷入三大误区：只在合成短练题里采样（看不到工作中的真实卡壳）、把双拼同键上的声母与韵母混为一谈、只看单次击键速度而不校验错误率与样本量。**KeyTrace Web** 从认知心理学与人机交互（HCI）研究出发，做了四项底层重塑：

```mermaid
flowchart LR
  A["日常办公 / 编码 / 聊天"] -->|"KeyTrace Raw Input + UIA 差分 (本地 JSONL)"| B["KeyTrace v7 同步引擎"]
  B -->|"P-burst 2000ms + 退格纠错归因 + pinyin-pro 音节对齐"| C["时间衰减 EMA + 多维掌握度门控"]
  C -->|"经验贝叶斯摩擦分 + 同角色中位数基准"| D["自适应题库生成器 (中文/英文/代码/数字)"]
  D -->|"练习交互 + 实时光标反馈"| C
```

1. **中文双拼「声母 vs. 韵母」认知解耦（`0xE100` / `0xE200` 双槽位编码）**
   在双拼方案中，同一物理按键同时承载声母与韵母两套完全不同的动作记忆（例如小鹤双拼中 `Q` 既是声母 `q` 又是韵母 `-iu`；`C` 既是声母 `c` 又是韵母 `-ao`）。依据层级运动控制理论（Logan & Crump, 2011; Salthouse, 1986），系统在 Unicode 私有区开辟独立**声母槽位（`0xE100 + ascii`，23 键）**与**韵母槽位（`0xE200 + ascii`，26/27 键）**：通过 `pinyin-pro` 将日常上屏汉字反推对齐至预期音节序列，并采用**同角色中位数基准**独立评估声母与韵母（声母只和声母中位数比、韵母只和韵母中位数比），最终在练习页呈上下两行独立色块（`声母键位:` / `韵母键位:`），并在个人资料页展示解耦双热力图。
2. **日常真实输入数据闭环（`KeyTrace` v7 与 `KSPC` 效率度量）**
   参考 Inputlog 停顿切分研究（Leijten & Van Waes, 2013），采用 `MAX_BURST_GAP_MS = 2000 ms` 过滤思考停顿，基于退格纠错窗口（`<= 6` 连删、`4000 ms` 内回填替换）与 Soukoreff & MacKenzie（2003）`KSPC` 指标区分「真打错」与「结构重改」，并以 5%–95% 加权 Winsorized 均值平抑重尾极值。日常写代码产生的 **32 个 Shift/OEM 编程符号** 自动反哺代码练习，而日常数字按键则严格隔离，避免密码或手机号污染数字课程。
3. **7 天半衰期时间衰减 EMA 与三维掌握度门控**
   将上游固定 `α = 0.1` 的时间盲区平滑升级为**7 天指数半衰期时间衰减 EMA**（1 小时内连续练习保持 `decay = 1` 向后兼容经典模型），并为背景噪声更高的 KeyTrace 数据设置独立权重（速度 `0.5×`、错误 `0.35×`）。按键掌握度必须同时满足**速度达标比例 × 超过 2% 容忍阈值的准确率惩罚 × 最低有效样本数（`totalHits >= 15`）**，彻底杜绝「蒙对一击就变绿」或「高速连错依然显绿」的假象。
4. **经验贝叶斯（Empirical-Bayes）弱键收缩与防复读抽样**
   采用 Beta-Binomial 经验贝叶斯收缩（`prior = 0.25 / 6`）压制 `1 错 / 1 击` 的小样本噪声；结合同组相对速度形成边界 `[1, 8]` 的训练权重，配合滑动冷却窗口（中文 `16` 词、英文 `10` 词）避免低频词池机械复读；代码模式基于语法树生成 `12` 组候选片段并按弱符号密度从 Top 3 中加权采样。

> **完整公式推导、常量说明与学术文献索引请阅读：[`docs/ALGORITHMS.md`](docs/ALGORITHMS.md)**

### 核心能力对比

| 维度 | **KeyTrace Web + KeyTrace** | **原版 keybr.com** | **Monkeytype** |
| --- | --- | --- | --- |
| **日常输入闭环反馈** | 本地 Raw Input + UIA 采集（支持一键切换纯网页隔离模式） | 无 | 无 |
| **中文双拼 / 全拼体系** | 小鹤 / 自然码 / 微软 / 搜狗双拼 + 全拼 + 模糊音 + 多音字容错 | 无 | 仅静态词表 |
| **双拼声母 / 韵母解耦** | `0xE100` / `0xE200` 独立建模、汉音对齐归因、双热力图 | 无 | 无 |
| **编程代码靶向训练** | 13 门语言语法生成 + 32 个 Shift 感知编程符号加权 | 无 | 静态代码片段 |
| **科学掌握度模型** | 速度 × 准确率 × 样本量（`≥15` 击）+ 经验贝叶斯收缩 | 仅速度 EMA | 仅单局总结 |
| **数据主权与隐私** | 100% 本地 SQLite + `~/.keytrace/` JSONL，零云端上传 | 云端账号 + 广告 | 云端账号体系 |

---

## 主要功能概览

- **四大独立训练模式**：**中文练习**（5 套主流方案 + 独立中文目标速度默认 `25 WPM`）、**英文练习**（Nunito 默认字体 + 剔除词表尾端生僻字字母序噪音 + 独立目标速度默认 `35 WPM`）、**数字练习**（遵循 Benford 首位数字概率分布且防连字重复）、**代码练习**（13 门语言 + 文本区左上角常驻语言/语法切换栏）。
- **精细交互细节**：模式切换零布局抖动、当前练习弱键切换实时气泡提示、中英文同位连错角标（`2~10` 次）、个人资料页与设置页同源四标签结构、主题切换圆形扩散动效、可拖拽缩放卡片。

---

## AI Agent 索引与开发者资源

- **AI Agent 导航规范**：[`llms.txt`](llms.txt)
- **算法与科学原理白皮书**：[`docs/ALGORITHMS.md`](docs/ALGORITHMS.md)
- **仓库开发与 CI 规范**：[`AGENTS.md`](AGENTS.md)
- **离线导入脚本指南**：[`docs/IMPORT-HOWTO.md`](docs/IMPORT-HOWTO.md)

### 开发检查与测试

```bash
npm run compile
npm run lint
npm run stylelint
env DATABASE_CLIENT=sqlite npm test

# Playwright 端到端测试（需先完成 compile 与 build）：
python e2e/run_e2e.py --isolated --all
```

---

## 隐私与开源许可

- **零云端上传**：网页端历史保存在本地 SQLite / 浏览器 IndexedDB；桌面端事件仅追加写入 `~/.keytrace/events/*.jsonl`。公网或 Docker 部署默认设置 `KEYTRACE_ENABLED=false`，彻底关闭本地扫描与轮询。
- **双仓库开源许可**：
  - **KeyTrace Web**（`428581985-cyber/keytrace-web`）：遵循 **GNU Affero General Public License v3.0**（[`LICENSE`](LICENSE)），衍生自 [aradzie/keybr.com](https://github.com/aradzie/keybr.com)。
  - **KeyTrace 桌面采集端**（`428581985-cyber/keytrace`）：遵循 **MIT License**，可完全独立运行。
