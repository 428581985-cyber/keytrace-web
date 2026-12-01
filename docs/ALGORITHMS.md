# Scientific & Algorithmic Architecture

> Technical whitepaper explaining how **KeyTrace Web** + **KeyTrace** solve the core measurement, transfer-of-training, and multi-mapping bottlenecks left unaddressed by conventional synthetic typing trainers.

---

## 1. Why Conventional Typing Trainers Plateau

Touch-typing trainers such as upstream **keybr.com** and **Monkeytype** improved upon static drills by measuring per-key inter-keystroke intervals (IKI) and generating pseudo-words. However, empirical HCI research and real-world bilingual typing reveal four structural blind spots:

1. **Ecological Validity Gap (Synthetic Isolation)**: Practicing pseudo-words at 15-minute bursts does not capture the motor bottlenecks of daily writing, coding, and IDE editing. A keystroke sluggishness or error pattern that appears in 9% backspaces during everyday prose or code often stays invisible inside curated practice sessions.
2. **Physical-Key Conflation in Chinese Shuangpin (Two-Mapping Collision)**: In Chinese Shuangpin schemes (Xiaohe, Ziranma, Microsoft, Sogou), a single physical QWERTY key simultaneously encodes a phonological **Initial (声母)** and an unrelated **Final (韵母)** (e.g., in Xiaohe: `Q` = initial `q` vs. final `-iu`; `C` = initial `c` vs. final `-ao`; `U` = initial `sh` vs. final `-u`). Collapsing both motor programs onto one key counter creates destructive parameter interference and misleads weakness attribution.
3. **Speed-Only EMA Without Sample or Accuracy Gating**: Upstream keybr updates key confidence using a time-agnostic exponential moving average (`α = 0.1`) solely on reaction time. A single lucky fast keystroke can turn a 1-sample key "mastered", while a chronic 15%-error key looks "mastered" simply because the typist strikes the wrong key quickly.
4. **Heavy-Tail Timing Artifacts & Accidental False Alarms**: Unfiltered daily keystroke intervals follow a heavy-tailed distribution skewed by cognitive pauses, window switches, IDE autocompletions, and intentional structure edits (rewriting an entire identifier vs. mistyping a character). Without burst boundary detection, Winsorization, and confirmed-correction attribution, telemetry noise corrupts training priorities.

---

## 2. Cognitive & HCI Foundations

KeyTrace Web's pipeline maps directly onto established findings from human-computer interaction, psycholinguistics, and motor-skill acquisition:

| Research Pillar | Literature Foundation | Concrete Mechanism in KeyTrace Ecosystem |
| --- | --- | --- |
| **Hierarchical Outer/Inner Loop Control** | Logan & Crump (2011), *"Hierarchical Control of Cognitive Processes: The Case for Skilled Typewriting"*; Salthouse (1986), *"Perceptual, cognitive, and motoric aspects of transcription typing"* | Separates phonological/lexical retrieval (Chinese Shuangpin Initial vs. Final slots; Pinyin error vs. candidate-selection error) from finger-level motor timing (`0xE100` / `0xE200` role channels). |
| **Deliberate Practice on Specific Weaknesses** | Ericsson, Krampe, & Tesch-Römer (1993), *"The Role of Deliberate Practice in the Acquisition of Expert Performance"* | Isolates high-friction keys/symbols with 6-key progressive curriculum unlocking (independent Initial/Final tracks and paired fuzzy-pinyin contrast in Shuangpin), Empirical-Bayes friction scoring, and multi-factor mastery instead of uniform repetition. |
| **Unified Speed, Overhead & Corrected-Error Metrics** | Soukoreff & MacKenzie (2003), *"Metrics for text entry research: An evaluation of MSD and KSPC, and a new unified error metric"* (ACM CHI) | Computes net WPM over timed fluent intervals, raw/fluent WPM, and **Keystrokes Per Character (`KSPC = physicalKeys / totalKeys`)**, separating corrected typos from structural rewording. |
| **Pause Segmentation & P-Bursts** | Leijten & Van Waes (2013), *"Keystroke Logging in Writing Research: Using Inputlog to Analyze and Visualize Writing Processes"* (*Written Communication*) | Segments real-world typing via `MAX_BURST_GAP_MS = 2000 ms` P-bursts on web sync and individualized pause thresholds (`median × 3`, capped at `2 × global p50`) in the desktop analyzer. |
| **Real-World Rollover & Error Correction Bottlenecks** | Dhakal, Feit, Kristensson, & Oulasvirta (2018), *"Observations on Typing from 136 Million Keystrokes"* (ACM CHI) | Recognizes that everyday speed hinges on smooth inter-key flow and minimizing error-recovery latency, attributing replacement corrections explicitly back to the target motor unit. |
| **Natural Numerical Priors** | Newcomb (1881) / Benford (1938), *The Law of Anomalous Numbers* | Applies Benford's leading-digit probability distribution inside `NumbersLesson` while keeping noisy ad-hoc desktop digits isolated from web mastery stats. |

---

## 3. End-to-End Closed-Loop Architecture

```mermaid
flowchart LR
  subgraph Collector["KeyTrace Desktop Collector (Windows · MIT)"]
    RI["Raw Input (kd / ku + Shift mods)"]
    UIA["UI Automation Diff + IME Registry"]
    JSONL["Local Events (~/.keytrace/events/YYYY-MM-DD.jsonl)"]
    ATTR["Desktop Analyzer (stats.json / typos.jsonl)"]
    RI --> JSONL
    UIA --> JSONL
    JSONL --> ATTR
  end

  subgraph Engine["KeyTrace Web Sync & Adaptation Engine (AGPL-3.0)"]
    SYNC["KeyTrace v7 Sync (P-burst + pinyin-pro alignment)"]
    DECAY["Time-Decayed EMA + Multi-Factor Mastery"]
    EB["Empirical-Bayes Friction + Peer-Median Contrast"]
    GEN["Adaptive Generators (ZH Role-Weighted / EN / 13-Lang Code / Numbers)"]
    SYNC --> DECAY --> EB --> GEN
  end

  JSONL -->|"Local filesystem read (auto / standalone)"| SYNC
  GEN -->|"Practice UI + Cursor Telemetry"| DECAY
```

When no local KeyTrace directory exists (or when the user toggles **Standalone Web Mode** / sets `KEYTRACE_ENABLED=false`), the frontend seamlessly isolates into a pure browser curriculum (zero background polling, zero KeyTrace UI chrome, preserved local history).

---

## 4. Innovation 1: Shuangpin Initial vs. Final Role Decoupling

**Source**: [`zhPinyinSchemes.ts`](../packages/keybr-keyboard/lib/zhPinyinSchemes.ts), [`histogram.ts`](../packages/keybr-textinput/lib/histogram.ts), [`keytrace-events.ts`](../packages/server/lib/app/sync/keytrace-events.ts), [`weights.ts`](../packages/keybr-lesson/lib/weights.ts)

### 4.1 Orthogonal Phonological Slot Encoding

Rather than overloading physical ASCII code points (`0x61..0x7A`), KeyTrace Web represents Shuangpin cognitive roles in dedicated Unicode Private Use Area (PUA) planes:

- **Initial slots (23 consonants, including `zh`/`ch`/`sh`)**:
  $$\text{slot}_{\text{initial}}(c) = \texttt{0xE100} + c$$
- **Final slots (26 keys for Xiaohe/Ziranma, 27 keys including `;` -> `-ing` for Microsoft/Sogou)**:
  $$\text{slot}_{\text{final}}(c) = \texttt{0xE200} + c$$

Inside `Histogram` ([`histogram.ts`](../packages/keybr-textinput/lib/histogram.ts)), every Shuangpin keystroke records both its physical ASCII code point and its positional role slot (`0xE100 + cp` or `0xE200 + cp`). `Histogram.complexity` explicitly excludes PUA role slots so binary result validation and upstream complexity thresholds remain intact.

### 4.2 Hanzi-Aligned Role Attribution for Daily Telemetry

Raw keystrokes logged outside the trainer are interleaved with Backspace edits, candidate selection digits, Jianpin shortcuts, and English/Hanzi switches. In KeyTrace Sync `v7` ([`resolveShuangpinStackRoles`](../packages/server/lib/app/sync/keytrace-events.ts#L1021-L1067)):

1. Committed Chinese character runs are transliterated with `pinyin-pro` and encoded into expected 2-key Shuangpin pairs (`encodeCleanTextHanzi`).
2. **Exact alignment**: If the post-backspace keystroke buffer matches a substring at `cursor` in the encoded syllable sequence, each key receives `(idx + k) % 2 === 0 ? "initial" : "final"`.
3. **Pure-initials Jianpin shortcut**: If the keystroke sequence matches consecutive initial letters only, all matched keys are attributed strictly as `"initial"`.
4. **Even-length polyphone/fuzzy fallback**: Even-length runs under polyphone or fuzzy ambiguity alternate `initial -> final`.
5. **Ambiguous odd fragment guard**: Unaligned odd-length fragments are excluded from role histograms while retaining physical-key timing (`role = null`).

### 4.3 Same-Role Peer-Median Comparison

Physical-key medians distort Shuangpin evaluation because initial strokes precede syllable articulation while final strokes conclude chord retrieval. [`computeShuangpinRoleWeights`](../packages/keybr-lesson/lib/weights.ts#L136-L183) computes two separate peer baselines:

- `initialMedian = median(timeToType for all valid initial slots)`
- `finalMedian = median(timeToType for all valid final slots)`

Each initial slot is judged relative to `initialMedian`, and each final slot relative to `finalMedian`, ensuring slow finals are not masked by fast initials sharing the same keycap. Users inspect and target them separately via the stacked **`声母键位:`** and **`韵母键位:`** rows on `/`, the decoupled **Initial** & **Final** heatmaps on `/profile`, and the `声母` / `韵母` / `总计` filter pills on `/keytrace`.

---

## 5. Innovation 2: Real-World Telemetry, Error Recovery & Heavy-Tail Robustness

**Source**: [`keytrace-events.ts`](../packages/server/lib/app/sync/keytrace-events.ts), [`keytrace/docs/stats-schema.md`](https://github.com/428581985-cyber/keytrace/blob/main/docs/stats-schema.md)

### 5.1 P-Burst Segmentation & Backspace Error Attribution

In real work, users pause to think or read docs. On sync ([`accumulateCommit`](../packages/server/lib/app/sync/keytrace-events.ts#L1069-L1335)):

- **Burst boundary (`MAX_BURST_GAP_MS = 2000 ms`)**: Keydown gaps exceeding `2000 ms` mark the next key as a **burst opener**, excluding the idle gap from `activeMs` and excluding the opener from `timedNetKeys`.
- **Correction chain tracking (`MAX_TYPO_BS_RUN = 6`, `MAX_CORRECTION_MS = 4000 ms`)**: When `1..6` Backspaces undo buffered keys and a replacement character follows within `4000 ms`, the replacement target key receives `missCount += 1` (`isCorrected = true`), with recovery latency clamped to `MAX_CORRECTION_MS`.
- **Long backspace runs (`> 6`)** and unreplaced deletions are treated as structural rewriting rather than single-key motor slips (`abortPendingCorrection()`).
- **Bulk commits (`printableCount > keys`)**: IDE autocompletions, multi-line pastes, and snippet expansions are discarded (`prepareCommitEvent`).

### 5.2 Throughput & Efficiency Equations

From each day/layout bucket ([`freezeSummary`](../packages/server/lib/app/sync/keytrace-events.ts#L1558-L1579)):

$$\text{Net WPM} = \frac{\text{timedNetKeys} / 5}{\text{activeMs} / 60000}, \qquad \text{Raw (Fluent) WPM} = \frac{\text{fluentKeys} / 5}{\text{fluentMs} / 60000}$$

$$\text{KSPC} = \frac{\text{physicalKeys}}{\text{totalKeys}}$$

Per-key reaction latency uses **5%–95% weighted Winsorized mean IKI** ([`computeWeightedWinsorizedMeanIki`](../packages/server/lib/app/sync/keytrace-events.ts#L1409-L1442), clamped to `[40, 12000] ms`) with a 7-day exponential half-life (`KEYTRACE_WEAK_HALF_LIFE_DAYS = 7`), neutralizing heavy-tail outlier spikes without throwing away real sample volume.

### 5.3 Desktop Typo-Attribution Refinements (`keytrace`)

Complementing web sync, the standalone C# desktop analyzer enforces four empirical guards:

- **Inputlog individualized pause gate**: `pauseThreshold = min(keyMedian × 3, globalP50 × 2)` so slow-thinking keys like `Tab`/`Enter`/`;` do not mask real hesitation vs. genuine motor slips.
- **Confirmed-correction gate**: Separates `typos` (backspace followed by in-place replacement) from `typosUnreplaced` (structural deletion), keeping coding deletions like pressing `{` then deleting it from falsely topping weakness charts.
- **Chinese layer split**: Separates Pinyin-buffer errors (when IME composition `comp` events were active on ASCII letters) from candidate-selection errors (backspacing within `3 s` after Hanzi commit with empty buffer, excluded from key error scores).
- **Blind gold-label calibration (`keytrace label`)**: Exports blind human annotation CSVs alongside a hidden machine key CSV to verify precision and recall empirically.

### 5.4 Shift-Aware Programming Symbols & Numbers Isolation

- **Code mode closed-loop**: Virtual-key translation ([`toEligibleCodePoint`](../packages/server/lib/app/sync/keytrace-events.ts#L927-L956)) captures all **32 shifted and unshifted ASCII programming symbols** (`SHIFT_DIGIT_MAP`: `!@#$%^&*()` + `OEM_SYMBOL_MAP`: `-_=+[{]}\|;:'",.<>/?\`~`) during daily `en-us` / coding work.
- **Numbers isolation**: Raw digit keypresses (`0–9`, numpad) are intentionally excluded (`return null`) from daily KeyTrace import so password fields, phone numbers, and calculator use never pollute `NumbersLesson`.

---

## 6. Innovation 3: Time-Decayed Dual-Source Fusion & Multi-Factor Mastery

**Source**: [`keystats.ts`](../packages/keybr-result/lib/keystats.ts), [`mastery.ts`](../packages/keybr-result/lib/mastery.ts)

### 6.1 Time-Decayed Exponential Moving Average

Upstream keybr updates per-key speed via `v = 0.1·new + 0.9·old` (`BASE_PRIOR_MASS = 9`), regardless of whether two samples occurred 1 minute or 6 months apart. KeyTrace Web generalizes the prior mass with time decay (`KEY_STATS_HALF_LIFE_MS = 7 days`, `KEY_STATS_NO_DECAY_WINDOW_MS = 1 hour`):

$$\text{decay}(\Delta t) = \begin{cases} 1 & \text{if } \Delta t \le 1\text{ h} \\ 2^{-\Delta t / 7\text{ days}} & \text{otherwise} \end{cases}$$

$$\alpha = \frac{w}{w + 9 \cdot \text{decay}(\Delta t)}, \qquad w = \begin{cases} 0.5 & \text{if source} = \texttt{TextType.KEYTRACE} \\ 1.0 & \text{if web practice} \end{cases}$$

Within a single 1-hour sitting (`decay = 1`, `w = 1`), $\alpha = \frac{1}{1 + 9} = 0.1$ — strictly backward-compatible with classic keybr while preventing stale months-old history from anchoring current recovery, and discounting noisier background KeyTrace timing by `0.5×`.

### 6.2 Multi-Factor Mastery Gating

For error aggregation ([`summarizeKeySamples`](../packages/keybr-result/lib/mastery.ts#L16-L54)), KeyTrace error observations are capped at `KEYTRACE_MAX_EFFECTIVE_HITS = 40` and weighted by `KEYTRACE_ERROR_WEIGHT = 0.35`, with 7-day time decay. Mastery in `[0, 1]` ([`computeKeyMastery`](../packages/keybr-result/lib/mastery.ts#L72-L92)) requires **speed, accuracy, and statistical support** simultaneously:

$$\text{speedRatio} = \operatorname{clamp}\!\left(\frac{\text{speedToTime}(\text{targetSpeed})}{\text{timeToType}},\ 0,\ 1\right)$$

$$\text{accuracyFactor} = \operatorname{clamp}\!\left(1 - 4 \cdot \max(0,\ \text{errorRate} - 0.02),\ 0.2,\ 1\right)$$

$$\text{sampleFactor} = \begin{cases} 0.35 + 0.65 \cdot \frac{\text{totalHits}}{15} & \text{if } 0 < \text{totalHits} < 15 \\ 1 & \text{otherwise} \end{cases}$$

$$\text{mastery} = \operatorname{clamp}\!\left(\text{speedRatio} \times \text{accuracyFactor} \times \text{sampleFactor},\ 0,\ 1\right)$$

Error rates up to `2%` incur zero penalty (natural motor variance); above `2%`, every `+1%` error deducts `4%` from mastery down to a `0.2` floor, eliminating false-green "mastered" keys.

---

## 7. Innovation 4: Empirical-Bayes Weakness Targeting & Lesson Generation

**Source**: [`weights.ts`](../packages/keybr-lesson/lib/weights.ts), [`guided.ts`](../packages/keybr-lesson/lib/guided.ts), [`code.ts`](../packages/keybr-lesson/lib/code.ts), [`numbers.ts`](../packages/keybr-lesson/lib/numbers.ts)

### 7.1 Beta-Binomial Empirical-Bayes Shrinkage

A key with 1 miss out of 1 hit (`100%` raw error) should not dominate a key with 12 misses out of 100 hits (`12%`). [`computeShrunkErrorRate`](../packages/keybr-lesson/lib/weights.ts#L24-L41) applies a weakly informative prior (`ERROR_PRIOR_HITS = 6`, `ERROR_PRIOR_MISSES = 0.25`):

$$\text{shrunkErr} = \min\!\left(1,\ \frac{\text{errorRate} \cdot \text{totalHits} + 0.25}{\text{totalHits} + 6}\right)$$

### 7.2 Friction Priority & Bounded Word Sampling Weight

Relative slowness compares each key (or same-role Shuangpin slot) to the active group's median (`timeToType / medianTime`):

$$\text{relSlow} = \operatorname{clamp}(\text{relativeSlowness} - 1,\ 0,\ 1.5), \qquad \text{effectiveSlow} = \max(\text{absSlow},\ 0.65 \cdot \text{relSlow})$$

$$\text{frictionScore} = 2.0 \cdot \text{shrunkErr} + \text{effectiveSlow}$$

$$\text{weight} = \operatorname{clamp}\!\left((1 + 4.0 \cdot \text{effectiveSlow} + 3.5 \cdot \text{shrunkErr}) \cdot \mathbb{1}_{\text{focused}}(1.5),\ 1,\ 8\right)$$

### 7.3 Cooldown Sampling, Dictionary Hygiene & Mode-Specific Generators

- **Cooldown buffers**: [`pickWithCooldown`](../packages/keybr-lesson/lib/guided.ts#L343-L386) blocks immediate word repetition across sliding windows (`ZH_COOLDOWN_WINDOW = 16`, `EN_COOLDOWN_WINDOW = 10`), preventing small low-frequency pools (e.g., Shuangpin `-iu` / `v`) from droning on one word.
- **English dictionary tail stripping**: [`stripAlphabeticalTail`](../packages/keybr-lesson/lib/guided.ts#L79-L93) removes the trailing ~1,564 sorted obscure dictionary entries bundled upstream while preserving natural frequency words.
- **Code lesson candidate re-ranking (`CodeLesson`)**: Across 13 grammar-driven languages (`Python`, `TypeScript`, `JavaScript`, `C/C++`, `C#`, `Go`, `Rust`, `Java`, `HTML`, `CSS`, `Shell`, `Regex`, `PHP`), generates `12` syntax-valid snippets per turn, scores each by `1 + meanExcessWeight + 0.35 × distinctWeakSymbols`, and samples proportionally from the top `3`.
- **Numbers lesson (`NumbersLesson`)**: Generates 3–6 digit numeric tokens weighted by Benford's Law on leading digits while forbidding identical consecutive digits.

---

## 8. Comparison With Popular Alternatives

| Capability | **KeyTrace Web + KeyTrace** | **Upstream keybr.com** | **Monkeytype** |
| --- | --- | --- | --- |
| **Daily Real-World Telemetry Loop** | Local Raw Input + UIA (`KEYTRACE_ENABLED` auto/standalone) | None | None |
| **Chinese Pinyin Support** | Xiaohe / Ziranma / Microsoft / Sogou Shuangpin + Quanpin + Fuzzy Pinyin + Polyphone tolerance | None | Wordlists only (no IME schema engine) |
| **Shuangpin Initial vs. Final Role Split** | Full end-to-end (`0xE100` / `0xE200`, `pinyin-pro` alignment, dual mastery) | N/A | N/A |
| **Code & Symbol Targeting** | 13 grammar-synthesized languages + 32 Shift-aware KeyTrace symbol feedback | None | Static code snippets (no per-symbol weakness targeting) |
| **Mastery Definition** | Speed × Accuracy (above 2% err) × Sample Count (`≥ 15` hits) | Speed-only EMA (`α = 0.1`) | Session WPM / Acc summary |
| **Small-Sample Regularization** | Beta-Binomial Empirical-Bayes (`6` prior hits, `0.25` prior misses) | Raw time-to-type | None |
| **Privacy Model** | 100% local SQLite + `~/.keytrace/` JSONL (zero cloud telemetry) | Cloud account / ads by default | Cloud account by default |

---

## 9. References

1. **Dhakal, V., Feit, A. M., Kristensson, P. O., & Oulasvirta, A. (2018).** *Observations on Typing from 136 Million Keystrokes.* Proceedings of the 2018 CHI Conference on Human Factors in Computing Systems (CHI '18). ACM.
2. **Ericsson, K. A., Krampe, R. T., & Tesch-Römer, C. (1993).** *The Role of Deliberate Practice in the Acquisition of Expert Performance.* Psychological Review, 100(3), 363–406.
3. **Leijten, M., & Van Waes, L. (2013).** *Keystroke Logging in Writing Research: Using Inputlog to Analyze and Visualize Writing Processes.* Written Communication, 30(3), 358–392.
4. **Logan, G. D., & Crump, M. J. C. (2011).** *Hierarchical Control of Cognitive Processes: The Case for Skilled Typewriting.* In Psychology of Learning and Motivation (Vol. 54, pp. 1–27). Academic Press.
5. **Salthouse, T. A. (1986).** *Perceptual, cognitive, and motoric aspects of transcription typing.* Psychological Bulletin, 99(3), 303–319.
6. **Soukoreff, R. W., & MacKenzie, I. S. (2003).** *Metrics for text entry research: An evaluation of MSD and KSPC, and a new unified error metric.* Proceedings of the SIGCHI Conference on Human Factors in Computing Systems (CHI '03), 113–120. ACM.
7. **Benford, F. (1938).** *The Law of Anomalous Numbers.* Proceedings of the American Philosophical Society, 78(4), 551–572.
