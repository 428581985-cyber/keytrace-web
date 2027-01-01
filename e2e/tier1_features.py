from __future__ import annotations

import contextlib
import math
import re
import time
from pathlib import Path
from typing import Any, Callable, Iterator

from playwright.sync_api import Browser, Locator, Page, expect

from harness import (
    COLOR_HIT_RGB,
    COLOR_MISS_RGB,
    GITHUB_URL,
    VIEW_BARE,
    VIEW_COMPACT,
    VIEW_NORMAL,
    build_realistic_keytrace_events,
    count_keytrace_practice_chrome,
    dismiss_tour_if_open,
    ensure_practice_language,
    focus_en_input,
    focus_zh_input,
    get_help_button,
    get_html_attrs,
    get_practice_view,
    get_prefs_cookie,
    get_settings_storage,
    get_theme_button,
    get_toolbar_buttons,
    get_view_switch_button,
    get_zoomer_positions,
    has_keytrace_mode_setting,
    http_get_json,
    install_toast_recorder,
    is_tour_open,
    make_result_json,
    max_chrome_delta,
    measure_practice_boxes,
    measure_tour_spotlight_and_anchor,
    open_context,
    open_settings,
    press_char,
    read_en_cursor_error_state,
    read_en_lesson_text,
    read_indexeddb_results,
    read_key_selector_tiles,
    read_mastery_legend,
    read_mastery_tiles,
    read_practice_key_set,
    read_recorded_toasts,
    read_summary_stats,
    read_target_speed_setting,
    read_zh_lesson_tokens,
    read_zoomer_styles,
    rgb_brightness,
    rgb_close,
    run_isolated_server,
    save_settings,
    seed_indexeddb_results,
    select_keytrace_mode_setting,
    select_profile_grouper,
    select_settings_font,
    select_settings_section,
    select_zh_scheme,
    set_target_speed_setting,
    set_typing_options,
    skip_lesson,
    type_key_stream,
    wait_for_indexeddb_count,
    wait_for_practice_ready,
    wait_for_recorded_toast,
    write_keytrace_jsonl,
)


# ===========================================================================
# F1: /profile Statistics & Mastery Calibration (R1) — 5 tests
# ===========================================================================


def t1_f1_01_profile_high_error_fast_key_not_green(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us", "lesson.targetSpeed": 175},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
        rec = make_result_json(
            "en-us",
            ts=now - 5000,
            length=65,
            time_ms=14300,
            errors=12,
            histogram={
                ord("e"): (18, 12, 220),  # fast 220ms, but 66.7% error rate!
                ord("n"): (25, 0, 220),   # fast 220ms, 0% errors
                ord("i"): (22, 0, 230),
            },
        )
        seed_indexeddb_results(page, [rec])
        page.reload(wait_until="domcontentloaded")

        legend = read_mastery_legend(page)
        tiles = read_mastery_tiles(page)
        ks = read_key_selector_tiles(page)

        assert rgb_close(tiles["N"]["bg"], legend["done"]), f"Clean fast key N should be done green: {tiles['N']}"
        assert not rgb_close(tiles["E"]["bg"], legend["done"]), f"High-error fast key E must NOT be done green: {tiles['E']}"
        assert not rgb_close(ks[ord("e")]["bg"], ks[ord("n")]["bg"]), (
            f"KeySelector E ({ks[ord('e')]}) should reflect error penalty vs clean N ({ks[ord('n')]})"
        )


def t1_f1_02_profile_low_sample_fast_key_not_green(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us", "lesson.targetSpeed": 175},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
        rec = make_result_json(
            "en-us",
            ts=now - 5000,
            length=54,
            time_ms=11880,
            errors=0,
            histogram={
                ord("a"): (4, 0, 210),   # fast, but < 15 hits sample threshold
                ord("i"): (25, 0, 210),  # fast, >= 15 hits
                ord("t"): (25, 0, 220),
            },
        )
        seed_indexeddb_results(page, [rec])
        page.reload(wait_until="domcontentloaded")

        legend = read_mastery_legend(page)
        tiles = read_mastery_tiles(page)
        assert rgb_close(tiles["I"]["bg"], legend["done"]), f"Well-sampled fast I should be done: {tiles['I']}"
        assert not rgb_close(tiles["A"]["bg"], legend["done"]), f"Low-sample A (4 hits) must NOT be done green: {tiles['A']}"


def t1_f1_03_profile_zh_realtime_mastery_regression_not_green(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp", "lesson.zhTargetSpeed": 175},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
        # Session 0: fast 'j' at 200ms (sets bestTimeToType = 200ms).
        # Sessions 1..12: slow 'j' at 850ms -> makeFilter(0.1) EMA rises to ~666ms >> 342.86ms!
        recs = [
            make_result_json(
                "zh-sp",
                ts=now - 100_000,
                length=50,
                time_ms=10000,
                errors=0,
                histogram={
                    ord("j"): (20, 0, 200),
                    ord("a"): (20, 0, 210),
                    ord("n"): (20, 0, 210),
                },
            )
        ]
        for idx in range(1, 13):
            recs.append(
                make_result_json(
                    "zh-sp",
                    ts=now - 100_000 + idx * 5000,
                    length=50,
                    time_ms=25000,
                    errors=0,
                    histogram={
                        ord("j"): (20, 0, 850),
                        ord("a"): (20, 0, 210),
                        ord("n"): (20, 0, 210),
                    },
                )
            )
        seed_indexeddb_results(page, recs)
        page.reload(wait_until="domcontentloaded")

        legend = read_mastery_legend(page)
        tiles = read_mastery_tiles(page)
        assert rgb_close(tiles["A"]["bg"], legend["done"]), f"Fast A should be done green: {tiles['A']}"
        assert not rgb_close(tiles["J"]["bg"], legend["done"]), (
            f"Regressed ZH key J (EMA ~666ms vs target 342.86ms) must NOT be done green: {tiles['J']}"
        )


def t1_f1_04_profile_summary_stats_reflect_seeded_sessions(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
        recs = [
            make_result_json(
                "en-us",
                ts=now - (3 - i) * 5000,
                length=40,
                time_ms=12000,  # 200 CPM = 40 WPM
                errors=1,
                histogram={ord("e"): (14, 1, 240), ord("n"): (13, 0, 260), ord("i"): (13, 0, 280)},
            )
            for i in range(3)
        ]
        seed_indexeddb_results(page, recs)
        page.reload(wait_until="domcontentloaded")

        all_stats = read_summary_stats(page, r"总统计数据|All Time Statistics")
        today_stats = read_summary_stats(page, r"今日统计数据|Statistics for Today")
        assert all_stats.get("字符") == "120" or all_stats.get("Characters") == "120", f"Unexpected all_stats: {all_stats}"
        assert all_stats.get("活跃天数") == "1" or all_stats.get("Active days") == "1", f"Unexpected all_stats: {all_stats}"
        assert today_stats.get("字符") == "120" or today_stats.get("Characters") == "120", f"Unexpected today_stats: {today_stats}"
        assert page.locator("main canvas").count() >= 2


def t1_f1_05_profile_keytrace_sync_ingests_realistic_jsonl(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    today_str = time.strftime("%Y-%m-%d", time.localtime())
    now_ms = int(time.time() * 1000) - 30_000
    created_file = None
    if keytrace_dir is not None:
        from pathlib import Path

        events = build_realistic_keytrace_events(
            base_ts=now_ms,
            tokens=[
                ("enter ", 240.0, 0),
                ("intent ", 250.0, 0),
                ("entire ", 260.0, 1),
                ("inert ", 245.0, 0),
                ("tenet ", 235.0, 0),
                ("retire ", 255.0, 0),
                ("trite ", 240.0, 0),
            ],
        )
        created_file = write_keytrace_jsonl(Path(keytrace_dir), today_str, events)

    try:
        status, summary_json = http_get_json(f"{base_url}/_/keytrace/summary?days=14")
        assert status == 200 and isinstance(summary_json, dict)
        status_sync, sync_json = http_get_json(f"{base_url}/_/sync/keytrace?since=0&migrate=1")
        assert status_sync == 200 and "records" in sync_json

        with open_context(
            browser,
            base_url,
            settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
        ) as (_, page, _, _):
            page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
            sync_btn = page.locator('main button:has-text("同步日常数据"), main button:has-text("Sync KeyTrace")').first
            expect(sync_btn).to_be_visible(timeout=10000)
            sync_btn.click()
            page.wait_for_function(
                """() => {
                    const t = document.body.innerText || '';
                    return t.includes('已同步') || t.includes('已是最新') || t.includes('Synced') || t.includes('up to date');
                }""",
                timeout=10000,
            )
            if created_file is not None:
                assert len(sync_json["records"]) >= 1, f"Expected synced KeyTrace records, got {sync_json}"
                tiles = read_mastery_tiles(page)
                legend = read_mastery_legend(page)
                assert not rgb_close(tiles["E"]["bg"], legend["none"]), f"KeyTrace synced E should have data: {tiles['E']}"
    finally:
        if created_file is not None and created_file.exists():
            created_file.unlink(missing_ok=True)


# ===========================================================================
# F2: / 中文/英文 Toggle Layout Stability (<= 1px) (R2) — 5 tests
# ===========================================================================


def t1_f2_01_zh_to_en_toggle_layout_shift_le_1px(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        before = measure_practice_boxes(page)
        ensure_practice_language(page, "en")
        page.wait_for_timeout(150)
        after = measure_practice_boxes(page)
        delta = max_chrome_delta(before, after)
        assert delta <= 1.0, f"ZH->EN chrome/anchor shift {delta:.2f}px > 1.0px (before={before}, after={after})"
        # Plan B compact-fit: EN textArea hugs its actual text (no giant empty filler box below)
        assert after["textContent"] is not None
        assert 40 < after["textArea"]["height"] < 180, (
            f"Expected compact EN textArea height in (40, 180), got {after}"
        )
        assert after["textArea"]["height"] - after["textContent"]["height"] <= 48, (
            f"Unexpected vertical slack inside EN textArea: {after}"
        )
        kb_gap = after["keyboard"]["y"] - (after["textArea"]["y"] + after["textArea"]["height"])
        assert 0 < kb_gap < 100, f"Unexpected gap between EN textArea and keyboard: {kb_gap:.1f}px ({after})"


def t1_f2_02_en_to_zh_toggle_layout_shift_le_1px(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "en")
        before = measure_practice_boxes(page)
        ensure_practice_language(page, "zh")
        page.wait_for_timeout(150)
        after = measure_practice_boxes(page)
        delta = max_chrome_delta(before, after)
        assert delta <= 1.0, f"EN->ZH chrome/anchor shift {delta:.2f}px > 1.0px (before={before}, after={after})"
        # Verify Plan B compact-fit in both EN (before) and ZH (after)
        assert before["textContent"] is not None
        assert 40 < before["textArea"]["height"] < 180, (
            f"Expected compact EN textArea height in (40, 180), got {before}"
        )
        assert before["textArea"]["height"] - before["textContent"]["height"] <= 48, (
            f"Unexpected vertical slack inside EN textArea: {before}"
        )
        kb_gap = before["keyboard"]["y"] - (before["textArea"]["y"] + before["textArea"]["height"])
        assert 0 < kb_gap < 100, f"Unexpected gap between EN textArea and keyboard: {kb_gap:.1f}px ({before})"
        assert after["textContent"] is not None
        assert after["textArea"]["height"] >= 40
        assert after["textArea"]["height"] - after["textContent"]["height"] <= 48, (
            f"Unexpected vertical slack inside ZH textArea: {after}"
        )
        assert after["textAreaScrollHeight"] <= after["textAreaClientHeight"] + 2, (
            f"Unexpected vertical overflow inside ZH textArea: {after}"
        )


def t1_f2_03_zh_en_toggle_no_zero_height_loading_collapse(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        page.evaluate(
            """() => {
                window.__e2eCollapseStats = { minSectionH: 99999, sawZeroTextArea: false, active: true };
                const sec = document.querySelector('main section');
                const sample = () => {
                    if (!window.__e2eCollapseStats.active) return;
                    if (sec) {
                        const h = sec.getBoundingClientRect().height;
                        if (h < window.__e2eCollapseStats.minSectionH) window.__e2eCollapseStats.minSectionH = h;
                    }
                    const ta = document.querySelector('main [data-scheme], main div[dir="ltr"]');
                    if (!ta || ta.getBoundingClientRect().height < 20) {
                        window.__e2eCollapseStats.sawZeroTextArea = true;
                    }
                    requestAnimationFrame(sample);
                };
                requestAnimationFrame(sample);
            }"""
        )
        before = measure_practice_boxes(page)
        ensure_practice_language(page, "en")
        ensure_practice_language(page, "zh")
        page.wait_for_timeout(120)
        after = measure_practice_boxes(page)
        stats = page.evaluate(
            """() => {
                window.__e2eCollapseStats.active = false;
                return window.__e2eCollapseStats;
            }"""
        )
        assert stats["minSectionH"] > 150, f"Detected section collapse during toggle: {stats}"
        assert not stats["sawZeroTextArea"], f"TextArea unmounted/collapsed during toggle: {stats}"
        delta = max_chrome_delta(before, after)
        assert delta <= 1.0, f"Roundtrip chrome/anchor shift {delta:.2f}px > 1.0px"


def t1_f2_04_zh_to_en_to_zh_roundtrip_controls_and_buttons_stable(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        b0 = measure_practice_boxes(page)
        ensure_practice_language(page, "en")
        b1 = measure_practice_boxes(page)
        ensure_practice_language(page, "zh")
        b2 = measure_practice_boxes(page)
        assert max_chrome_delta(b0, b1) <= 1.0
        assert max_chrome_delta(b0, b2) <= 1.0


def t1_f2_05_en_ui_zh_en_toggle_layout_shift_le_1px(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/en", wait_until="domcontentloaded")
        assert get_html_attrs(page)["lang"] == "en"
        ensure_practice_language(page, "en")
        before = measure_practice_boxes(page)
        ensure_practice_language(page, "zh")
        page.wait_for_timeout(150)
        after = measure_practice_boxes(page)
        delta = max_chrome_delta(before, after)
        assert delta <= 1.0, f"EN-UI EN->ZH chrome/anchor shift {delta:.2f}px > 1.0px"


# ===========================================================================
# F3: Help Tutorial Reset, Alignment & State Restore (R3) — 5 tests
# ===========================================================================


def t1_f3_01_compact_view_reset_and_restore_via_close_x(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    kb_selector = 'main section svg[height="23rem"]'
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
        practice_view=VIEW_COMPACT,
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        assert get_practice_view(page) == VIEW_COMPACT
        expect(page.locator(kb_selector)).to_have_count(0)

        # Trigger click without Playwright auto-scrolling viewport away from pre_scroll
        get_help_button(page).evaluate("el => el.click()")
        assert is_tour_open(page)
        # Temporarily reset to Normal view -> virtual keyboard visible
        expect(page.locator(kb_selector)).to_have_count(1)

        # Close via top-right X link button (a:has(svg) without footer text)
        close_x = page.locator('main a:has(svg):not(:has-text("上一个")):not(:has-text("下一个")):not(:has-text("Previous")):not(:has-text("Next"))').first
        close_x.click()
        page.wait_for_timeout(150)
        assert not is_tour_open(page)
        assert get_practice_view(page) == VIEW_COMPACT
        expect(page.locator(kb_selector)).to_have_count(0)


def t1_f3_02_bare_view_reset_and_restore_via_finish_close(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    kb_selector = 'main section svg[height="23rem"]'
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
        practice_view=VIEW_BARE,
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        assert get_practice_view(page) == VIEW_BARE
        expect(page.locator('main section :text("衡量标准")')).to_be_hidden()
        expect(page.locator(kb_selector)).to_have_count(0)

        # Trigger click without Playwright auto-scrolling viewport away from pre_scroll
        get_help_button(page).evaluate("el => el.click()")
        assert is_tour_open(page)
        expect(page.locator('main section :text("衡量标准")')).to_be_visible()
        expect(page.locator(kb_selector)).to_have_count(1)

        next_btn = page.locator('main a:has-text("下一个"), main a:has-text("Next")').first
        for _ in range(11):
            next_btn.click()
        finish_btn = page.locator('main a:has-text("关闭"), main a:has-text("Close")').first
        expect(finish_btn).to_be_visible(timeout=5000)
        finish_btn.click()
        page.wait_for_timeout(150)

        assert not is_tour_open(page)
        assert get_practice_view(page) == VIEW_BARE
        expect(page.locator('main section :text("衡量标准")')).to_be_hidden()
        expect(page.locator(kb_selector)).to_have_count(0)


def t1_f3_03_zoomer_suspended_during_tour_and_restored_without_overwriting_storage(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    seeded_zoom = {
        "Indicators/Normal": {"x": 24, "y": 14, "zoom": 1.1},
        "TextArea/Normal": {"x": -18, "y": 18, "zoom": 0.9},
        "Keyboard/Normal": {"x": 16, "y": -12, "zoom": 1.05},
    }
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
        zoomer_positions=seeded_zoom,
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        pre_styles = read_zoomer_styles(page)
        assert pre_styles["textArea"]["left"] != 0 or pre_styles["textArea"]["transform"] != "scale(1)"

        # Trigger click without Playwright auto-scrolling viewport away from pre_scroll
        get_help_button(page).evaluate("el => el.click()")
        assert is_tour_open(page)
        tour_styles = read_zoomer_styles(page)
        for k in ("indicators", "textArea", "keyboard"):
            assert tour_styles[k]["left"] == 0 and tour_styles[k]["top"] == 0, f"Zoomer {k} not reset in tour: {tour_styles}"
            assert tour_styles[k]["transform"] == "scale(1)", f"Zoomer {k} scale not 1 in tour: {tour_styles}"

        # Storage must NOT be overwritten with {0,0,1} during tour!
        during_storage = get_zoomer_positions(page)
        assert during_storage is not None
        assert during_storage["TextArea/Normal"]["zoom"] != 1 or during_storage["TextArea/Normal"]["x"] != 0, (
            f"localStorage['keybr.zoomer.positions'] was overwritten during tour: {during_storage}"
        )

        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        assert not is_tour_open(page)
        post_styles = read_zoomer_styles(page)
        assert post_styles["textArea"]["left"] == pre_styles["textArea"]["left"]
        assert post_styles["textArea"]["transform"] == pre_styles["textArea"]["transform"]


def t1_f3_04_scroll_position_reset_to_top_and_restored_after_tour(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        viewport={"width": 1280, "height": 450},
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        page.evaluate("() => window.scrollTo(0, 240)")
        page.wait_for_timeout(80)
        pre_scroll = page.evaluate("() => window.scrollY")
        assert pre_scroll > 40, f"Expected scrollable viewport on 1280x450, got scrollY={pre_scroll}"

        # Trigger click without Playwright auto-scrolling viewport away from pre_scroll
        get_help_button(page).evaluate("el => el.click()")
        assert is_tour_open(page)
        during_scroll = page.evaluate("() => window.scrollY")
        assert during_scroll == 0, f"Expected scrollY=0 while tour open, got {during_scroll}"

        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        post_scroll = page.evaluate("() => window.scrollY")
        assert abs(post_scroll - pre_scroll) <= 5, f"Expected scrollY restored to ~{pre_scroll}, got {post_scroll}"


def t1_f3_05_spotlight_and_popup_alignment_all_anchored_slides(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    seeded_zoom = {
        "Indicators/Normal": {"x": 20, "y": 15, "zoom": 1.15},
        "TextArea/Normal": {"x": -15, "y": 20, "zoom": 0.9},
        "Keyboard/Normal": {"x": 15, "y": -10, "zoom": 1.1},
    }
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
        practice_view=VIEW_COMPACT,
        zoomer_positions=seeded_zoom,
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        # Trigger click without Playwright auto-scrolling viewport away from pre_scroll
        get_help_button(page).evaluate("el => el.click()")
        assert is_tour_open(page)

        next_btn = page.locator('main a:has-text("下一个"), main a:has-text("Next")').first
        for slide_idx in range(12):
            if slide_idx >= 4:
                info = measure_tour_spotlight_and_anchor(page, slide_idx)
                anchor = info["anchorRect"]
                marker = info["markerRect"]
                popup = info["popupRect"]
                vp = info["viewport"]
                assert anchor is not None and marker is not None, f"Missing spotlight/anchor on slide {slide_idx}: {info}"
                # Spotlight places marker at anchorBox +/- 10px
                assert abs((marker["x"] + 10) - anchor["x"]) <= 4.0, f"Slide {slide_idx} X mismatch: {info}"
                assert abs((marker["y"] + 10) - anchor["y"]) <= 4.0, f"Slide {slide_idx} Y mismatch: {info}"
                assert abs((marker["width"] - 20) - anchor["width"]) <= 4.0, f"Slide {slide_idx} W mismatch: {info}"
                assert abs((marker["height"] - 20) - anchor["height"]) <= 4.0, f"Slide {slide_idx} H mismatch: {info}"
                assert popup is not None
                assert popup["x"] >= 0 and popup["y"] >= 0
                assert popup["x"] + popup["width"] <= vp["width"] + 2
                assert popup["y"] + popup["height"] <= vp["height"] + 2
            if slide_idx < 11:
                next_btn.click()

        page.locator('main a:has-text("关闭"), main a:has-text("Close")').first.click()
        assert get_practice_view(page) == VIEW_COMPACT


# ===========================================================================
# F4: <nav> GitHub Repository Link (R4) — 5 tests
# ===========================================================================


def t1_f4_01_nav_contains_github_repo_link(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(browser, base_url, settings={"keyboard.language": "zh-sp"}) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        link = page.locator(f'nav a[href="{GITHUB_URL}"]')
        expect(link).to_be_visible(timeout=10000)
        expect(link).to_have_attribute("target", "_blank")
        rel = link.get_attribute("rel") or ""
        assert "noopener" in rel, f"Expected noopener in rel={rel!r}"
        assert "GitHub" in (link.inner_text() or "")


def t1_f4_02_nav_github_link_present_on_profile_and_keytrace(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(browser, base_url, settings={"keyboard.language": "zh-sp"}) as (_, page, _, _):
        for route_path in ("/profile", "/keytrace"):
            page.goto(f"{base_url}{route_path}", wait_until="domcontentloaded")
            link = page.locator(f'nav a[href="{GITHUB_URL}"]')
            expect(link).to_be_visible(timeout=10000)


def t1_f4_03_nav_github_link_present_on_en_routes(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(browser, base_url, settings={"keyboard.language": "en"}) as (_, page, _, _):
        for route_path in ("/en", "/en/profile"):
            page.goto(f"{base_url}{route_path}", wait_until="domcontentloaded")
            assert get_html_attrs(page)["lang"] == "en"
            link = page.locator(f'nav a[href="{GITHUB_URL}"]')
            expect(link).to_be_visible(timeout=10000)


def t1_f4_04_nav_github_link_accessible_and_visible_in_both_themes(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "light", "font": "open-sans"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        link = page.locator(f'nav a[href="{GITHUB_URL}"]')
        expect(link).to_be_visible(timeout=10000)
        box1 = link.bounding_box()
        assert box1 is not None and box1["width"] > 10 and box1["height"] > 10

        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")
        box2 = link.bounding_box()
        assert box2 is not None and box2["width"] > 10 and box2["height"] > 10


def t1_f4_05_nav_github_link_opens_target_href(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(browser, base_url, settings={"keyboard.language": "zh-sp"}) as (ctx, page, _, _):
        ctx.route(
            "https://github.com/**",
            lambda route: route.fulfill(
                status=200,
                content_type="text/html",
                body="<html><body>ok</body></html>",
            ),
        )
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        link = page.locator(f'nav a[href="{GITHUB_URL}"]')
        expect(link).to_be_visible(timeout=10000)
        with page.expect_popup(timeout=10000) as popup_info:
            link.click()
        popup = popup_info.value
        popup.wait_for_load_state("domcontentloaded", timeout=10000)
        assert popup.url.startswith(GITHUB_URL), f"Expected popup url to start with {GITHUB_URL}, got {popup.url!r}"


# ===========================================================================
# F5: Direct Dark/Light Theme Toggle (No Popover) (R5) — 5 tests
# ===========================================================================


def t1_f5_01_light_to_dark_direct_toggle_updates_attr_and_cookie(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "light", "font": "open-sans"},
    ) as (ctx, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        assert get_html_attrs(page)["color"] == "light"
        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")
        cookie = get_prefs_cookie(ctx)
        assert cookie is not None and cookie.get("color") == "dark", f"Unexpected prefs cookie: {cookie}"


def t1_f5_02_dark_to_light_no_popover_menu_or_designer_dialog(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "dark", "font": "open-sans"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        assert get_html_attrs(page)["color"] == "dark"
        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "light")
        expect(page.locator('[role="menu"], [role="menuitem"], [role="dialog"]')).to_have_count(0)


def t1_f5_03_theme_toggle_persists_across_reload(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "light", "font": "open-sans"},
    ) as (ctx, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")
        page.reload(wait_until="domcontentloaded")
        assert get_html_attrs(page)["color"] == "dark"
        assert (get_prefs_cookie(ctx) or {}).get("color") == "dark"


def t1_f5_04_theme_toggle_changes_computed_background_brightness(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "light", "font": "open-sans"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        light_bg = page.evaluate("() => window.getComputedStyle(document.body).backgroundColor")
        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")
        dark_bg = page.evaluate("() => window.getComputedStyle(document.body).backgroundColor")
        light_l = rgb_brightness(light_bg) or 0.0
        dark_l = rgb_brightness(dark_bg) or 0.0
        assert light_l > dark_l + 80.0, f"Expected significant brightness drop light={light_bg} -> dark={dark_bg}"


def t1_f5_05_system_initial_theme_toggles_cleanly_to_opposite(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        color_scheme="dark",
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "system", "font": "open-sans"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        assert get_html_attrs(page)["color"] == "system"
        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "light")

    with open_context(
        browser,
        base_url,
        color_scheme="light",
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "system", "font": "open-sans"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        assert get_html_attrs(page)["color"] == "system"
        get_theme_button(page).click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")


# ===========================================================================
# F6: Toolbar Font Button Removed + Settings Font Intact (R6) — 5 tests
# ===========================================================================


def t1_f6_01_toolbar_has_only_two_buttons_no_font_button(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(browser, base_url, settings={"keyboard.language": "zh-sp"}) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        btns = get_toolbar_buttons(page)
        expect(btns).to_have_count(2)
        title1 = btns.nth(1).get_attribute("title") or ""
        assert ("全屏" in title1) or ("full-screen" in title1), f"2nd button should be fullscreen, got {title1!r}"


def t1_f6_02_toolbar_has_two_buttons_on_en_and_profile(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(browser, base_url, settings={"keyboard.language": "en"}) as (_, page, _, _):
        for path in ("/en", "/profile", "/en/profile"):
            page.goto(f"{base_url}{path}", wait_until="domcontentloaded")
            expect(get_toolbar_buttons(page)).to_have_count(2)


def t1_f6_03_settings_font_selector_changes_zh_hanzi_font(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        chosen = select_settings_font(page, r"楷体")
        assert "楷体" in chosen
        save_settings(page)
        stored = get_settings_storage(page) or {}
        assert stored.get("textDisplay.font") == "KaiTi-400-normal", f"Unexpected font setting: {stored}"
        tokens = read_zh_lesson_tokens(page)
        font_fam = tokens["words"][0]["units"][0]["fontFamily"] or ""
        assert "KaiTi" in font_fam, f"Expected KaiTi fontFamily, got {font_fam!r}"


def t1_f6_04_settings_font_selector_changes_en_text_font(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "en")
        default_ff = page.locator('main div[dir="ltr"]').first.evaluate("el => window.getComputedStyle(el).fontFamily")
        assert "Nunito" in default_ff, f"Expected default EN font Nunito, got {default_ff!r}"
        open_settings(page)
        chosen = select_settings_font(page, r"^Roboto Mono$")
        assert chosen == "Roboto Mono"
        save_settings(page)
        stored = get_settings_storage(page) or {}
        assert stored.get("textDisplay.font") == "Roboto Mono-400-normal", f"Unexpected font setting: {stored}"
        ff = page.locator('main div[dir="ltr"]').first.evaluate("el => window.getComputedStyle(el).fontFamily")
        assert "Roboto Mono" in ff, f"Expected Roboto Mono in computed fontFamily, got {ff!r}"


def t1_f6_05_settings_font_persists_across_reload(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        select_settings_font(page, r"^微软雅黑$")
        save_settings(page)
        page.reload(wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        stored = get_settings_storage(page) or {}
        assert stored.get("textDisplay.font") == "Microsoft YaHei-400-normal"
        tokens = read_zh_lesson_tokens(page)
        font_fam = tokens["words"][0]["units"][0]["fontFamily"] or ""
        assert "Microsoft YaHei" in font_fam, f"Expected Microsoft YaHei after reload, got {font_fam!r}"


# ===========================================================================
# F7: Chinese Typing Input Options (R7) — 5 tests
# ===========================================================================


def t1_f7_01_zh_sp_stop_on_error_true_halts_cursor_and_recovers(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        set_typing_options(page, stop_on_error=True, forgive_errors=False, space_skips_words=False)
        save_settings(page)
        focus_zh_input(page)

        tokens = read_zh_lesson_tokens(page)
        w0 = tokens["words"][0]
        w0_body = w0["bodyCode"]
        wrong = "x" if w0_body[0] != "x" else "q"
        press_char(page, wrong)
        after_err = read_zh_lesson_tokens(page)
        assert after_err["words"][0]["units"][0]["cursor"], "stopOnError=True must hold cursor at unit 0"
        assert after_err["cursorActiveIndex"] == 0

        type_key_stream(page, w0_body)
        after_ok = read_zh_lesson_tokens(page)
        assert after_ok["words"][0]["spaceCursor"] or after_ok["words"][1]["units"][0]["cursor"], (
            f"Expected cursor to advance past w0 after recovery: {after_ok['words'][:2]}"
        )


def t1_f7_02_zh_sp_stop_on_error_false_preserves_hanzi_without_corruption(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        set_typing_options(page, stop_on_error=False, forgive_errors=False, space_skips_words=False)
        save_settings(page)
        focus_zh_input(page)

        before = read_zh_lesson_tokens(page)
        w0 = before["words"][0]
        expected_hanzi = w0["fullHanzi"]
        w0_body = w0["bodyCode"]
        wrong = "x" if w0_body[0] != "x" else "q"

        press_char(page, wrong)
        mid = read_zh_lesson_tokens(page)
        assert mid["words"][0]["fullHanzi"] == expected_hanzi, (
            f"stopOnError=False corrupted Hanzi! expected={expected_hanzi!r}, got={mid['words'][0]['fullHanzi']!r}"
        )

        # Garbage blocks advance until cleared with Backspace when forgiveErrors=False
        page.keyboard.press("Backspace")
        type_key_stream(page, w0_body)
        after = read_zh_lesson_tokens(page)
        assert after["words"][0]["fullHanzi"] == expected_hanzi
        assert after["words"][0]["spaceCursor"] or after["words"][1]["units"][0]["cursor"]


def t1_f7_03_zh_sp_stop_on_error_false_trailing_space_miss_feedback(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        set_typing_options(page, stop_on_error=False, forgive_errors=False, space_skips_words=False)
        save_settings(page)
        focus_zh_input(page)

        before = read_zh_lesson_tokens(page)
        w0 = before["words"][0]
        assert w0["hasSpace"], f"Expected trailing space on word 0: {w0}"
        type_key_stream(page, w0["bodyCode"])
        at_space = read_zh_lesson_tokens(page)
        assert at_space["words"][0]["spaceCursor"], f"Expected cursor on trailing space: {at_space['words'][0]}"

        # Press wrong key on trailing space -> trailing space must visibly render miss/garbage feedback!
        press_char(page, "k")
        err_sp = read_zh_lesson_tokens(page)
        sp_color = err_sp["words"][0]["spaceColor"] or ""
        seg_colors = err_sp["cursorSegColors"]
        assert (COLOR_MISS_RGB in sp_color) or any(COLOR_MISS_RGB in c for c in seg_colors), (
            f"Trailing space miss feedback missing! spaceColor={sp_color!r}, segColors={seg_colors!r}"
        )

        page.keyboard.press("Backspace")
        press_char(page, " ")
        after = read_zh_lesson_tokens(page)
        assert after["words"][1]["units"][0]["cursor"]


def t1_f7_04_zh_sp_space_skips_words_true_advances_to_next_word(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        set_typing_options(page, space_skips_words=True)
        save_settings(page)
        focus_zh_input(page)

        tokens = read_zh_lesson_tokens(page)
        w0_body = tokens["words"][0]["bodyCode"]
        press_char(page, w0_body[0])
        press_char(page, " ")
        after = read_zh_lesson_tokens(page)
        assert after["words"][1]["units"][0]["cursor"], f"Space should skip w0 to w1: {after['words'][:2]}"
        assert after["cursorActiveIndex"] == 0


def t1_f7_05_zh_qp_forgive_errors_true_recovery(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-qp", "keyboard.layout": "zh-qp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        select_zh_scheme(page, r"^(全拼|Full Pinyin)$")
        set_typing_options(page, stop_on_error=False, forgive_errors=True, space_skips_words=False)
        save_settings(page)
        focus_zh_input(page)

        tokens = None
        for _ in range(12):
            tokens = read_zh_lesson_tokens(page)
            if len(tokens["words"][0]["bodyCode"]) >= 4:
                break
            skip_lesson(page)
            focus_zh_input(page)
        assert tokens is not None and len(tokens["words"][0]["bodyCode"]) >= 4, (
            f"Expected Quanpin word >= 4 chars after bounded skips: {tokens['words'][0] if tokens else None}"
        )

        w0 = tokens["words"][0]
        w0_body = w0["bodyCode"]
        expected_hanzi = w0["fullHanzi"]
        wrong = "x" if w0_body[0] != "x" else "q"
        # Replaced-character recovery: wrong + next 3 matching chars (recoverBufferLength=3)
        type_key_stream(page, wrong + w0_body[1:4])
        after = read_zh_lesson_tokens(page)
        assert after["words"][0]["fullHanzi"] == expected_hanzi, (
            f"forgiveErrors recovery corrupted Quanpin Hanzi: expected={expected_hanzi!r}, got={after['words'][0]['fullHanzi']!r}"
        )
        # Cursor should have recovered past position 0..3
        still_at_start = after["words"][0]["units"][0]["cursor"] and after["cursorActiveIndex"] == 0
        assert not still_at_start, f"Expected Quanpin forgiveErrors to recover past start: {after}"


# ===========================================================================
# F8: Chinese Settings Wording 词语 (R8) — 5 tests
# ===========================================================================


def t1_f8_01_zh_settings_repeat_each_word_label_uses_ciyu(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        lbl = page.locator(
            'main fieldset:nth-of-type(1) > div:has(input[type="range"][min="1"][max="10"]) > span:nth-of-type(1)'
        )
        expect(lbl).to_be_visible(timeout=5000)
        txt = (lbl.inner_text() or "").strip()
        assert txt == "重复每个词语：", f"Expected '重复每个词语：', got {txt!r}"
        assert "词语" in txt and "单词" not in txt


def t1_f8_02_zh_settings_repeat_words_description_uses_ciyu(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        fs1_text = page.locator('main [data-settings-fieldset="practice-options"] fieldset').first.inner_text()
        assert "重复每个词语多次" in fs1_text, f"Expected '重复每个词语多次' in fieldset 1: {fs1_text!r}"
        assert "重复每个单词" not in fs1_text


def t1_f8_03_zh_settings_ciyu_wording_in_quanpin_mode(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-qp", "keyboard.layout": "zh-qp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        select_zh_scheme(page, r"^(全拼|Full Pinyin)$")
        lbl = page.locator(
            'main fieldset:nth-of-type(1) > div:has(input[type="range"][min="1"][max="10"]) > span:nth-of-type(1)'
        )
        assert (lbl.inner_text() or "").strip() == "重复每个词语："


def t1_f8_04_zh_settings_ciyu_wording_persists_after_save_and_reopen(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        save_settings(page)
        open_settings(page)
        lbl = page.locator(
            'main fieldset:nth-of-type(1) > div:has(input[type="range"][min="1"][max="10"]) > span:nth-of-type(1)'
        )
        assert (lbl.inner_text() or "").strip() == "重复每个词语："


def t1_f8_05_en_ui_keeps_repeat_each_word_label(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/en", wait_until="domcontentloaded")
        assert get_html_attrs(page)["lang"] == "en"
        ensure_practice_language(page, "zh")
        open_settings(page)
        lbl = page.locator(
            'main fieldset:nth-of-type(1) > div:has(input[type="range"][min="1"][max="10"]) > span:nth-of-type(1)'
        )
        assert (lbl.inner_text() or "").strip() == "Repeat each word:"


@contextlib.contextmanager
def _ensure_empty_keytrace_server(base_url: str) -> Iterator[str]:
    """Reuse base_url when its KeyTrace dir is empty; otherwise spin up a clean isolated server."""
    is_empty = False
    try:
        _, summary = http_get_json(f"{base_url}/_/keytrace/summary?days=1")
        is_empty = not summary.get("status", {}).get("available", False)
    except Exception:  # noqa: BLE001
        is_empty = False
    if is_empty:
        yield base_url
        return
    with run_isolated_server() as (iso_url, _):
        yield iso_url


@contextlib.contextmanager
def _with_synthetic_keytrace_jsonl(
    base_url: str, keytrace_dir: str | None
) -> Iterator[tuple[str, Path]]:
    """Write synthetic .jsonl KeyTrace events into keytrace_dir (or a temp isolated server) and clean up."""
    today_str = time.strftime("%Y-%m-%d", time.localtime())
    now_ms = int(time.time() * 1000) - 30_000
    events = build_realistic_keytrace_events(
        base_ts=now_ms,
        tokens=[
            ("enter ", 240.0, 0),
            ("intent ", 250.0, 0),
            ("entire ", 260.0, 1),
            ("inert ", 245.0, 0),
            ("tenet ", 235.0, 0),
            ("retire ", 255.0, 0),
            ("trite ", 240.0, 0),
        ],
    )
    if keytrace_dir is not None:
        created = write_keytrace_jsonl(Path(keytrace_dir), today_str, events)
        try:
            yield base_url, created
        finally:
            if created.exists():
                created.unlink(missing_ok=True)
    else:
        with run_isolated_server() as (iso_url, iso_kt):
            created = write_keytrace_jsonl(iso_kt, today_str, events)
            try:
                yield iso_url, created
            finally:
                if created.exists():
                    created.unlink(missing_ok=True)


# ===========================================================================
# F9: Standalone ZH 6-Key Progressive Curriculum & Zero-KeyTrace Decoupling — 3 tests
# ===========================================================================


def t1_f9_01_standalone_zh_sp_6key_curriculum_and_zero_keytrace_chrome(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
        ) as (_, page, _, _):
            kt_requests: list[str] = []

            def _track_req(req) -> None:
                if "/_/keytrace/" in req.url or "/_/sync/keytrace" in req.url:
                    kt_requests.append(req.url)

            page.on("request", _track_req)
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")
            page.wait_for_timeout(200)

            ks = read_practice_key_set(page)
            assert ks["unlocked"] == list("iujdgs"), (
                f"Expected zh-sp standalone 6 unlocked keys ['i','u','j','d','g','s'], got {ks['unlocked']}"
            )
            assert len(ks["locked"]) == 20, f"Expected 20 locked keys in zh-sp, got {len(ks['locked'])}"
            assert len(ks["forced"]) == 0, f"Expected 0 forced keys in zh-sp, got {ks['forced']}"

            chrome = count_keytrace_practice_chrome(page)
            assert chrome == {"navLinks": 0, "pillLinks": 0, "pillTexts": 0}, (
                f"Standalone mode must have 0 KeyTrace nav/pill chrome, got {chrome}"
            )

            # Settings in standalone mode hides KeytraceModeProp when no KeyTrace exists
            open_settings(page)
            assert not has_keytrace_mode_setting(page), "KeytraceModeProp should stay hidden in pure standalone mode"
            save_settings(page)

            # /profile hides KeyTraceSyncBar in standalone mode
            page.goto(f"{target_url}/profile", wait_until="domcontentloaded")
            page.locator("main h2").first.wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(200)
            sync_btn = page.locator('main button:has-text("同步日常数据"), main button:has-text("Sync KeyTrace")')
            expect(sync_btn).to_have_count(0)
            assert count_keytrace_practice_chrome(page)["navLinks"] == 0

            assert kt_requests == [], f"Standalone mode must make 0 KeyTrace API requests, saw {kt_requests}"


def t1_f9_02_standalone_zh_qp_6key_curriculum(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "zh-qp", "keyboard.layout": "zh-qp"},
        ) as (_, page, _, _):
            kt_requests: list[str] = []
            page.on(
                "request",
                lambda req: kt_requests.append(req.url)
                if ("/_/keytrace/" in req.url or "/_/sync/keytrace" in req.url)
                else None,
            )
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")
            page.wait_for_timeout(200)

            ks = read_practice_key_set(page)
            assert ks["unlocked"] == list("inagjd"), (
                f"Expected zh-qp standalone 6 unlocked keys ['i','n','a','g','j','d'], got {ks['unlocked']}"
            )
            assert len(ks["locked"]) == 20, f"Expected 20 locked keys in zh-qp, got {len(ks['locked'])}"
            assert len(ks["forced"]) == 0, f"Expected 0 forced keys in zh-qp, got {ks['forced']}"
            assert count_keytrace_practice_chrome(page) == {"navLinks": 0, "pillLinks": 0, "pillTexts": 0}
            assert kt_requests == [], f"Standalone zh-qp must make 0 KeyTrace requests, saw {kt_requests}"


def t1_f9_03_standalone_keytrace_route_renders_disconnected_onboarding_card(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
        ) as (_, page, _, _):
            page.goto(f"{target_url}/keytrace", wait_until="domcontentloaded")
            expect(page.locator("main h2", has_text="未检测到本地 KeyTrace 数据")).to_be_visible(timeout=10000)
            expect(page.locator('main button:has-text("重新检测")')).to_be_visible()
            go_btn = page.locator('main button:has-text("前往网页练习")')
            expect(go_btn).to_be_visible()

            page.goto(f"{target_url}/en/keytrace", wait_until="domcontentloaded")
            expect(page.locator("main h2", has_text="Local KeyTrace data not detected")).to_be_visible(timeout=10000)
            expect(page.locator('main button:has-text("Refresh")')).to_be_visible()
            go_en_btn = page.locator('main button:has-text("Go to Practice")')
            expect(go_en_btn).to_be_visible()
            go_en_btn.click()
            wait_for_practice_ready(page)


# ===========================================================================
# F10: KeyTrace Connected / Imported Mode & Standalone Data Isolation — 3 tests
# ===========================================================================


def t1_f10_01_keytrace_connected_unlocks_all_en_and_zh_keys_with_chrome(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with _with_synthetic_keytrace_jsonl(base_url, keytrace_dir) as (target_url, _):
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
        ) as (_, page, _, _):
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")

            zh_ks = read_practice_key_set(page)
            assert zh_ks["unlocked"] == list("iujdgs"), f"Connected KeyTrace ZH must keep 6-key progressive start: {zh_ks}"
            assert len(zh_ks["locked"]) == 20
            assert len(zh_ks["forced"]) == 0

            # KeyTrace nav link and practice pill must both appear
            expect(page.locator('nav a[href="/keytrace"]')).to_be_visible(timeout=10000)
            expect(page.locator('main a[href="/keytrace"]')).to_be_visible(timeout=10000)

            # Switch to EN -> also starts with 6-key progressive curriculum
            ensure_practice_language(page, "en")
            en_ks = read_practice_key_set(page)
            assert len(en_ks["unlocked"]) >= 6
            assert len(en_ks["forced"]) == 0

            # /profile shows KeyTraceSyncBar
            page.goto(f"{target_url}/profile", wait_until="domcontentloaded")
            sync_btn = page.locator('main button:has-text("同步日常数据"), main button:has-text("Sync KeyTrace")').first
            expect(sync_btn).to_be_visible(timeout=10000)


def t1_f10_02_keytrace_mode_standalone_isolates_data_without_deleting(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with _with_synthetic_keytrace_jsonl(base_url, keytrace_dir) as (target_url, _):
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
        ) as (_, page, _, _):
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")
            # Seed 2 explicit TextType.KEYTRACE records with fast non-Stage-1 keys (q, w, e, r, t, y)
            kt_seed = [
                make_result_json(
                    "zh-sp",
                    ts=now - 20_000 + idx * 3000,
                    length=60,
                    time_ms=12000,
                    errors=0,
                    mode="keytrace",
                    histogram={cp: (20, 0, 200) for cp in map(ord, "qwerty")},
                )
                for idx in range(2)
            ]
            seed_indexeddb_results(page, kt_seed)
            page.reload(wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")

            # Wait for auto-sync + seeded records to settle
            wait_for_indexeddb_count(page, 2)
            kt_count_before = sum(1 for r in read_indexeddb_results(page) if r.get("m") == "keytrace")
            assert kt_count_before >= 2

            # Under unified progressive curriculum, fast KEYTRACE keys (q,w,e,r,t,y) auto-unlock alongside the 6 base keys (12 total)
            ks_auto = read_practice_key_set(page)
            assert len(ks_auto["unlocked"]) == 12 and len(ks_auto["locked"]) == 14 and len(ks_auto["forced"]) == 0
            expect(page.locator('nav a[href="/keytrace"]')).to_be_visible(timeout=10000)
            metrics_text = page.evaluate(
                """() => {
                    for (const el of document.querySelectorAll('main section > div')) {
                        const t = el.innerText || '';
                        if (t.includes('衡量标准') || t.includes('Metrics')) return t;
                    }
                    return '';
                }"""
            )
            assert "衡量标准" in metrics_text or "Metrics" in metrics_text
            assert "60.0wpm" not in metrics_text and "0.0wpm" in metrics_text, (
                f"TextType.KEYTRACE records must not overwrite top SpeedGauge: {metrics_text}"
            )

            # Toggle keytraceMode "auto" -> "standalone"
            open_settings(page)
            assert has_keytrace_mode_setting(page)
            select_keytrace_mode_setting(page, "standalone")
            save_settings(page)

            ks_standalone = read_practice_key_set(page)
            assert ks_standalone["unlocked"] == list("iujdgs"), (
                f"Standalone isolation must drop back to 6-key iujdgs even with fast KEYTRACE records, got {ks_standalone['unlocked']}"
            )
            assert len(ks_standalone["locked"]) == 20
            assert len(ks_standalone["forced"]) == 0
            assert count_keytrace_practice_chrome(page) == {"navLinks": 0, "pillLinks": 0, "pillTexts": 0}

            # Verify TextType.KEYTRACE records were NOT deleted from IndexedDB
            kt_count_isolated = sum(1 for r in read_indexeddb_results(page) if r.get("m") == "keytrace")
            assert kt_count_isolated == kt_count_before, (
                f"Standalone mode must not delete IndexedDB KEYTRACE records: before={kt_count_before}, after={kt_count_isolated}"
            )

            # Toggle back "standalone" -> "auto": restores 12 unlocked keys immediately without reload
            open_settings(page)
            select_keytrace_mode_setting(page, "auto")
            save_settings(page)

            ks_restored = read_practice_key_set(page)
            assert len(ks_restored["unlocked"]) == 12 and len(ks_restored["locked"]) == 14 and len(ks_restored["forced"]) == 0
            expect(page.locator('nav a[href="/keytrace"]')).to_be_visible(timeout=10000)


def t1_f10_03_imported_keytrace_indexeddb_without_jsonl_unlocks_and_isolates(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
        ) as (_, page, _, _):
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            seed_indexeddb_results(
                page,
                [
                    make_result_json(
                        "zh-sp",
                        ts=now - 10_000 + idx * 2000,
                        length=60,
                        time_ms=14000,
                        errors=0,
                        mode="keytrace",
                        histogram={ord("q"): (20, 0, 210), ord("w"): (20, 0, 210), ord("e"): (20, 0, 210)},
                    )
                    for idx in range(2)
                ],
            )
            page.reload(wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")

            # Imported fast TextType.KEYTRACE keys (q, w, e) unlock alongside base 6 keys (9 total) without live .jsonl
            ks = read_practice_key_set(page)
            assert len(ks["unlocked"]) == 9 and len(ks["locked"]) == 17 and len(ks["forced"]) == 0
            # Live monitor chrome remains hidden because keytraceAvailable is false
            assert count_keytrace_practice_chrome(page) == {"navLinks": 0, "pillLinks": 0, "pillTexts": 0}

            open_settings(page)
            assert has_keytrace_mode_setting(page)
            select_keytrace_mode_setting(page, "standalone")
            save_settings(page)

            ks_iso = read_practice_key_set(page)
            assert ks_iso["unlocked"] == list("iujdgs") and len(ks_iso["locked"]) == 20
            assert sum(1 for r in read_indexeddb_results(page) if r.get("m") == "keytrace") == 2

            open_settings(page)
            select_keytrace_mode_setting(page, "auto")
            save_settings(page)
            ks_back = read_practice_key_set(page)
            assert len(ks_back["unlocked"]) == 9 and len(ks_back["locked"]) == 17


# ===========================================================================
# F11: Independent EN / ZH Target Speeds — 2 tests
# ===========================================================================


def t1_f11_01_settings_en_zh_target_speed_defaults_bounds_and_persistence(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")

        # Chinese default: 125 CPM (25 WPM), min 50 CPM (10 WPM)
        open_settings(page)
        zh_ts = read_target_speed_setting(page)
        assert ("中文" in zh_ts["label"]) or ("Chinese" in zh_ts["label"]), f"Expected Chinese target label: {zh_ts}"
        assert zh_ts["min"] == 50, f"Expected ZH min 50 CPM (10 WPM), got {zh_ts}"
        assert zh_ts["valueCpm"] == 125, f"Expected ZH default 125 CPM (25 WPM), got {zh_ts}"
        assert "25" in zh_ts["displayText"], f"Expected 25 WPM display, got {zh_ts}"

        # Set ZH target speed = 20 WPM (100 CPM)
        set_target_speed_setting(page, 100)
        save_settings(page)

        # Toggle to EN -> English default: 175 CPM (35 WPM), min 75 CPM (15 WPM)
        ensure_practice_language(page, "en")
        open_settings(page)
        en_ts = read_target_speed_setting(page)
        assert ("英文" in en_ts["label"]) or ("English" in en_ts["label"]), f"Expected English target label: {en_ts}"
        assert en_ts["min"] == 75, f"Expected EN min 75 CPM (15 WPM), got {en_ts}"
        assert en_ts["valueCpm"] == 175, f"Expected EN default 175 CPM (35 WPM), got {en_ts}"
        assert "35" in en_ts["displayText"], f"Expected 35 WPM display, got {en_ts}"

        # Set EN target speed = 45 WPM (225 CPM)
        set_target_speed_setting(page, 225)
        save_settings(page)

        stored = get_settings_storage(page) or {}
        assert stored.get("lesson.targetSpeed") == 225, f"Unexpected stored EN targetSpeed: {stored}"
        assert stored.get("lesson.zhTargetSpeed") == 100, f"Unexpected stored ZH targetSpeed: {stored}"

        # Reload & verify EN=45 WPM persists, then toggle back to ZH & verify ZH=20 WPM persists
        page.reload(wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        open_settings(page)
        assert read_target_speed_setting(page)["valueCpm"] == 225
        save_settings(page)

        ensure_practice_language(page, "zh")
        open_settings(page)
        zh_after = read_target_speed_setting(page)
        assert zh_after["valueCpm"] == 100 and "20" in zh_after["displayText"], f"ZH speed lost after toggle/reload: {zh_after}"


def t1_f11_02_profile_result_grouper_grades_en_and_zh_against_own_target_speed(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    # 400ms per key = 150 CPM = 30 WPM:
    #   - Against ZH target 20 WPM (100 CPM -> 600ms): 30 WPM >= 20 WPM -> DONE GREEN!
    #   - Against EN target 45 WPM (225 CPM -> 266.7ms): 30 WPM < 45 WPM -> NOT GREEN!
    with open_context(
        browser,
        base_url,
        settings={
            "keyboard.language": "zh-sp",
            "keyboard.layout": "zh-sp",
            "lesson.targetSpeed": 225,
            "lesson.zhTargetSpeed": 100,
        },
    ) as (_, page, _, _):
        page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
        seed_indexeddb_results(
            page,
            [
                make_result_json(
                    "zh-sp",
                    ts=now - 10_000,
                    length=75,
                    time_ms=30_000,
                    errors=0,
                    histogram={
                        ord("a"): (25, 0, 400),
                        ord("i"): (25, 0, 400),
                        ord("u"): (25, 0, 400),
                    },
                ),
                make_result_json(
                    "en-us",
                    ts=now - 5_000,
                    length=75,
                    time_ms=30_000,
                    errors=0,
                    histogram={
                        ord("a"): (25, 0, 400),
                        ord("e"): (25, 0, 400),
                        ord("n"): (25, 0, 400),
                    },
                ),
            ],
        )
        page.reload(wait_until="domcontentloaded")

        select_profile_grouper(page, layout_pattern=r"小鹤双拼|Xiaohe")
        legend_zh = read_mastery_legend(page)
        tiles_zh = read_mastery_tiles(page)
        assert rgb_close(tiles_zh["A"]["bg"], legend_zh["done"]), (
            f"30 WPM ZH key A must be done green against 20 WPM ZH target: {tiles_zh['A']}"
        )

        select_profile_grouper(page, layout_pattern=r"英语|English")
        legend_en = read_mastery_legend(page)
        tiles_en = read_mastery_tiles(page)
        assert not rgb_close(tiles_en["A"]["bg"], legend_en["done"]), (
            f"30 WPM EN key A must NOT be done green against 45 WPM EN target: {tiles_en['A']}"
        )


# ===========================================================================
# F12: Focus-Key Change Alerts — 2 tests
# ===========================================================================


def t1_f12_01_focus_key_shift_emits_focus_letter_toast_and_reload_switch_silent(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={
                "keyboard.language": "zh-sp",
                "keyboard.layout": "zh-sp",
                "lesson.zhTargetSpeed": 125,
            },
        ) as (_, page, _, _):
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            # Seed u, j, d, g fast (220ms >= target 480ms), s slow (900ms), i omitted (confidence=0 -> initial focus i).
            seed_indexeddb_results(
                page,
                [
                    make_result_json(
                        "zh-sp",
                        ts=now - 30_000,
                        length=100,
                        time_ms=20_000,
                        errors=0,
                        histogram={
                            ord("u"): (20, 0, 220),
                            ord("j"): (20, 0, 220),
                            ord("d"): (20, 0, 220),
                            ord("g"): (20, 0, 220),
                            ord("s"): (20, 0, 900),
                        },
                    )
                ],
            )
            page.reload(wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")

            # Page reload must stay silent (0 toasts)
            install_toast_recorder(page)
            page.wait_for_timeout(200)
            assert read_recorded_toasts(page) == [], f"Reload should not emit toasts: {read_recorded_toasts(page)}"

            ks_before = read_practice_key_set(page)
            assert ks_before["unlocked"] == list("iujdgs")
            assert ks_before["focusedChar"] == "i", f"Expected initial focus 'i', got {ks_before['focusedChar']}"

            # EN <-> ZH switch must also stay silent
            ensure_practice_language(page, "en")
            ensure_practice_language(page, "zh")
            page.wait_for_timeout(200)
            assert read_recorded_toasts(page) == [], (
                f"EN<->ZH switch must not emit toasts: {read_recorded_toasts(page)}"
            )

            # Complete 1 clean lesson containing 'i' (after index 0 so Histogram.from(steps.slice(1)) records 'i')
            focus_zh_input(page)
            tok = read_zh_lesson_tokens(page)
            for _ in range(5):
                if "i" in tok["fullStream"][1:]:
                    break
                skip_lesson(page)
                focus_zh_input(page)
                tok = read_zh_lesson_tokens(page)
            assert "i" in tok["fullStream"][1:], f"Expected focused key 'i' in lesson stream: {tok['fullStream']}"

            type_key_stream(page, tok["fullStream"], per_key_ms=52.0, min_total_ms=1400.0)
            wait_for_indexeddb_count(page, 2)
            toasts = wait_for_recorded_toast(page, [r"练习键位已切换！|Practice key switched!"])

            ks_after = read_practice_key_set(page)
            assert len(ks_after["unlocked"]) == 6, f"Expected no new unlock when 's' is still weak: {ks_after['unlocked']}"
            assert ks_after["focusedChar"] == "s", f"Expected focus to shift to 's', got {ks_after['focusedChar']}"
            assert not any(re.search(r"解锁了一个新的字母！|New letter unlocked!", t) for t in toasts), (
                f"Focus shift must NOT emit new-letter toast: {toasts}"
            )


def t1_f12_02_unlock_new_key_emits_new_letter_without_duplicate_focus_toast(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={
                "keyboard.language": "zh-sp",
                "keyboard.layout": "zh-sp",
                "lesson.zhTargetSpeed": 125,
            },
        ) as (_, page, _, _):
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            # Seed u, j, d, g, s all fast (220ms); i omitted -> finishing i fast unlocks 7th key 'v'.
            seed_indexeddb_results(
                page,
                [
                    make_result_json(
                        "zh-sp",
                        ts=now - 30_000,
                        length=100,
                        time_ms=20_000,
                        errors=0,
                        histogram={
                            ord("u"): (20, 0, 220),
                            ord("j"): (20, 0, 220),
                            ord("d"): (20, 0, 220),
                            ord("g"): (20, 0, 220),
                            ord("s"): (20, 0, 220),
                        },
                    )
                ],
            )
            page.reload(wait_until="domcontentloaded")
            ensure_practice_language(page, "zh")

            install_toast_recorder(page)
            page.wait_for_timeout(200)
            assert read_recorded_toasts(page) == []

            ks_before = read_practice_key_set(page)
            assert ks_before["unlocked"] == list("iujdgs")
            assert ks_before["focusedChar"] == "i"

            focus_zh_input(page)
            tok = read_zh_lesson_tokens(page)
            for _ in range(5):
                if "i" in tok["fullStream"][1:]:
                    break
                skip_lesson(page)
                focus_zh_input(page)
                tok = read_zh_lesson_tokens(page)
            assert "i" in tok["fullStream"][1:]

            type_key_stream(page, tok["fullStream"], per_key_ms=52.0, min_total_ms=1400.0)
            wait_for_indexeddb_count(page, 2)
            wait_for_recorded_toast(page, [r"解锁了一个新的字母！|New letter unlocked!"])
            page.wait_for_timeout(250)
            toasts = read_recorded_toasts(page)

            ks_after = read_practice_key_set(page)
            assert ks_after["unlocked"] == list("iujdgsv"), (
                f"Expected 7th key 'v' unlocked, got {ks_after['unlocked']}"
            )
            assert ks_after["focusedChar"] == "v", f"Expected newly unlocked 'v' to be focused: {ks_after}"
            assert not any(re.search(r"练习键位已切换！|Practice key switched!", t) for t in toasts), (
                f"Unlocking a new key must NOT emit a duplicate focus-letter toast: {toasts}"
            )


# ===========================================================================
# F13: Consecutive Error Count Badge (2..10) Near Cursor — 4 tests
# ===========================================================================


def _assert_en_consecutive_error_badge_flow(
    browser: Browser,
    base_url: str,
    *,
    stop_on_error: bool,
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "en")
        open_settings(page)
        set_typing_options(page, stop_on_error=stop_on_error, forgive_errors=False, space_skips_words=False)
        save_settings(page)
        focus_en_input(page)

        lesson_text = read_en_lesson_text(page)
        expected = lesson_text[0]
        wrong = "z" if expected.lower() != "z" else "q"

        # 0 errors initially
        st0 = read_en_cursor_error_state(page)
        assert st0["errorCount"] == 0 and st0["badgeCount"] == 0 and not st0["cursorError"]

        # 1st error: highlights red WITHOUT showing "1" badge
        press_char(page, wrong)
        st1 = read_en_cursor_error_state(page)
        assert st1["errorCount"] == 1, f"Expected errorCount=1, got {st1}"
        assert st1["cursorError"], f"Expected red cursor error on 1st error: {st1}"
        assert "--textinput--miss__color" in st1["cursorColorStyle"], f"Expected miss color style on 1st error: {st1}"
        assert st1["badgeCount"] == 0 and st1["badgeText"] is None, f"1st error must NOT render badge: {st1}"

        # 2nd..10th consecutive errors show "2".."10"
        for n in range(2, 11):
            press_char(page, wrong)
            st = read_en_cursor_error_state(page)
            assert st["errorCount"] == n and st["badgeCount"] == 1 and st["badgeText"] == str(n), (
                f"Expected EN badge '{n}' (stopOnError={stop_on_error}), got {st}"
            )

        # 11th & 12th errors remain capped at "10"
        for _ in range(2):
            press_char(page, wrong)
            st = read_en_cursor_error_state(page)
            assert st["errorCount"] == 10 and st["badgeCount"] == 1 and st["badgeText"] == "10", (
                f"EN badge must cap at '10' (stopOnError={stop_on_error}), got {st}"
            )

        if stop_on_error:
            # With stopOnError=True, Backspace must NOT decrement badge or errorCount; right key clears & advances.
            for _ in range(3):
                page.keyboard.press("Backspace")
            st_bs = read_en_cursor_error_state(page)
            assert st_bs["errorCount"] == 10 and st_bs["badgeText"] == "10", (
                f"stopOnError=True Backspace must keep badge '10': {st_bs}"
            )
            press_char(page, expected)
            st_clear = read_en_cursor_error_state(page)
            assert st_clear["errorCount"] == 0 and st_clear["badgeCount"] == 0 and not st_clear["cursorError"], (
                f"Right key must clear EN badge & error (stopOnError=True): {st_clear}"
            )
        else:
            # Backspace decrements: 10 -> 9 -> ... -> 2 -> 1 (hides badge) -> 0 (clears error)
            page.keyboard.press("Backspace")
            st9 = read_en_cursor_error_state(page)
            assert st9["errorCount"] == 9 and st9["badgeText"] == "9", f"Expected Backspace 10->9: {st9}"

            for _ in range(7):
                page.keyboard.press("Backspace")
            st2 = read_en_cursor_error_state(page)
            assert st2["errorCount"] == 2 and st2["badgeText"] == "2", f"Expected decrement to 2: {st2}"

            page.keyboard.press("Backspace")
            st1_bs = read_en_cursor_error_state(page)
            assert st1_bs["errorCount"] == 1 and st1_bs["badgeCount"] == 0 and st1_bs["cursorError"], (
                f"Backspace 2->1 must hide badge while retaining error tint: {st1_bs}"
            )

            # Final Backspace 1->0 clears garbage & error, then right key advances cleanly
            page.keyboard.press("Backspace")
            st_zero = read_en_cursor_error_state(page)
            assert st_zero["errorCount"] == 0 and st_zero["badgeCount"] == 0 and not st_zero["cursorError"], (
                f"Backspace 1->0 must clear EN error (stopOnError=False): {st_zero}"
            )
            press_char(page, expected)
            st_clear = read_en_cursor_error_state(page)
            assert st_clear["errorCount"] == 0 and st_clear["badgeCount"] == 0 and not st_clear["cursorError"]


def _assert_zh_consecutive_error_badge_flow(
    browser: Browser,
    base_url: str,
    *,
    stop_on_error: bool,
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")
        open_settings(page)
        set_typing_options(page, stop_on_error=stop_on_error, forgive_errors=False, space_skips_words=False)
        save_settings(page)
        focus_zh_input(page)

        tok0 = read_zh_lesson_tokens(page)
        w0 = tok0["words"][0]
        expected_hanzi = w0["fullHanzi"]
        expected = w0["bodyCode"][0]
        wrong = "z" if expected != "z" else "q"

        assert w0["units"][0]["errorCount"] == 0 and w0["units"][0]["badgeText"] is None and not tok0["cursorError"]

        # 1st error: highlights red WITHOUT showing "1" badge
        press_char(page, wrong)
        tok1 = read_zh_lesson_tokens(page)
        u0 = tok1["words"][0]["units"][0]
        assert u0["errorCount"] == 1 and tok1["cursorError"] and tok1["hasMissAnywhere"], (
            f"Expected ZH 1st error red highlight (stopOnError={stop_on_error}): {u0}, cursorError={tok1['cursorError']}"
        )
        assert u0["badgeText"] is None, f"ZH 1st error must NOT show badge '1': {u0}"
        assert tok1["words"][0]["fullHanzi"] == expected_hanzi

        # 2nd..10th consecutive errors show "2".."10"
        for n in range(2, 11):
            press_char(page, wrong)
            tok = read_zh_lesson_tokens(page)
            u = tok["words"][0]["units"][0]
            assert u["errorCount"] == n and u["badgeText"] == str(n), (
                f"Expected ZH badge '{n}' (stopOnError={stop_on_error}), got {u}"
            )

        # 11th & 12th errors remain capped at "10"
        for _ in range(2):
            press_char(page, wrong)
            tok = read_zh_lesson_tokens(page)
            u = tok["words"][0]["units"][0]
            assert u["errorCount"] == 10 and u["badgeText"] == "10", (
                f"ZH badge must cap at '10' (stopOnError={stop_on_error}), got {u}"
            )
            assert tok["words"][0]["fullHanzi"] == expected_hanzi

        if stop_on_error:
            # With stopOnError=True, Backspace keeps badge at "10"; right key clears & advances.
            for _ in range(3):
                page.keyboard.press("Backspace")
            tok_bs = read_zh_lesson_tokens(page)
            u_bs = tok_bs["words"][0]["units"][0]
            assert u_bs["errorCount"] == 10 and u_bs["badgeText"] == "10", (
                f"stopOnError=True Backspace must keep ZH badge '10': {u_bs}"
            )
        else:
            # Backspace decrements: 10 -> 9 -> ... -> 2 -> 1 (hides badge)
            page.keyboard.press("Backspace")
            assert read_zh_lesson_tokens(page)["words"][0]["units"][0]["badgeText"] == "9"

            for _ in range(7):
                page.keyboard.press("Backspace")
            assert read_zh_lesson_tokens(page)["words"][0]["units"][0]["badgeText"] == "2"

            page.keyboard.press("Backspace")
            tok_bs1 = read_zh_lesson_tokens(page)
            u_bs1 = tok_bs1["words"][0]["units"][0]
            assert u_bs1["errorCount"] == 1 and u_bs1["badgeText"] is None and tok_bs1["cursorError"], (
                f"ZH Backspace 2->1 must hide badge while retaining error tint: {u_bs1}"
            )

            # Re-trigger badge "2"
            press_char(page, wrong)
            assert read_zh_lesson_tokens(page)["words"][0]["units"][0]["badgeText"] == "2"

        press_char(page, expected)
        tok_ok = read_zh_lesson_tokens(page)
        u_ok = tok_ok["words"][0]["units"][0]
        assert u_ok["errorCount"] == 0 and u_ok["badgeText"] is None and not tok_ok["cursorError"], (
            f"Right key must clear ZH badge & error (stopOnError={stop_on_error}): {u_ok}"
        )
        assert tok_ok["cursorActiveIndex"] == 1 or not u_ok["cursor"]

        if stop_on_error:
            # Also verify user's exact setting combo (stopOnError=True, forgiveErrors=True):
            # Backspace still does NOT decrement the consecutive error badge.
            open_settings(page)
            set_typing_options(page, stop_on_error=True, forgive_errors=True, space_skips_words=False)
            save_settings(page)
            focus_zh_input(page)
            tok_fe = read_zh_lesson_tokens(page)
            seg_expected = tok_fe["words"][0]["bodyCode"][0]
            seg_wrong = "z" if seg_expected != "z" else "q"
            press_char(page, seg_wrong)
            press_char(page, seg_wrong)
            assert read_zh_lesson_tokens(page)["words"][0]["units"][0]["badgeText"] == "2"
            page.keyboard.press("Backspace")
            page.keyboard.press("Backspace")
            tok_fe_bs = read_zh_lesson_tokens(page)
            assert tok_fe_bs["words"][0]["units"][0]["badgeText"] == "2", (
                f"stopOnError=True+forgiveErrors=True Backspace must keep badge '2': {tok_fe_bs['words'][0]['units'][0]}"
            )
            press_char(page, seg_expected)
            tok_fe_ok = read_zh_lesson_tokens(page)
            assert tok_fe_ok["words"][0]["units"][0]["badgeText"] is None
            assert not tok_fe_ok["cursorError"]


def t1_f13_01_en_error_badge_stop_on_error_true(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    _assert_en_consecutive_error_badge_flow(browser, base_url, stop_on_error=True)


def t1_f13_02_en_error_badge_stop_on_error_false(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    _assert_en_consecutive_error_badge_flow(browser, base_url, stop_on_error=False)


def t1_f13_03_zh_error_badge_stop_on_error_true(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    _assert_zh_consecutive_error_badge_flow(browser, base_url, stop_on_error=True)


def t1_f13_04_zh_error_badge_stop_on_error_false(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    _assert_zh_consecutive_error_badge_flow(browser, base_url, stop_on_error=False)


# ===========================================================================
# F14: EN Common Vocabulary & EN/ZH Custom Wordlist + Polyphones — 3 tests
# ===========================================================================


def t1_f14_01_en_guided_excludes_rare_alphabetical_tail_on_z_focus(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    hist = {ord(ch): (25, 0, 180) for ch in "abcdefghijklmnopqrstuvwxy"}
    hist[ord("z")] = (15, 2, 950)

    rare_tail_words = {
        "zonked",
        "fuzzbox",
        "gazebo",
        "kamikaze",
        "ziplock",
        "zirconium",
        "zither",
    }

    with _ensure_empty_keytrace_server(base_url) as target_url:
        with open_context(
            browser,
            target_url,
            settings={"keyboard.language": "en", "keyboard.layout": "en-us"},
        ) as (_, page, _, _):
            page.goto(f"{target_url}/", wait_until="domcontentloaded")
            seed_indexeddb_results(
                page,
                [
                    make_result_json(
                        "en-us",
                        ts=now - 10_000,
                        length=100,
                        time_ms=25_000,
                        errors=2,
                        mode="keytrace",
                        histogram=hist,
                    )
                ],
            )
            page.reload(wait_until="domcontentloaded")
            ensure_practice_language(page, "en")

            ks = read_practice_key_set(page)
            assert len(ks["unlocked"]) == 26, f"Expected all 26 keys unlocked in KeyTrace mode: {ks}"
            assert ks["focusedChar"] == "z", f"Expected slowest key 'z' focused: {ks}"

            observed_words: list[str] = []
            for idx in range(12):
                if idx > 0:
                    skip_lesson(page)
                txt = read_en_lesson_text(page)
                observed_words.extend(w.lower() for w in txt.split() if w.strip())

            z_words = [w for w in observed_words if "z" in w]
            assert len(z_words) > 0, f"Expected words targeting weak key 'z' across 12 lessons: {observed_words[:30]}"
            rare_hits = sorted(set(observed_words) & rare_tail_words)
            assert not rare_hits, f"Unexpected rare alphabetical tail words in EN guided lessons: {rare_hits}"


def t1_f14_03_custom_text_en_zh_isolation_and_unlocked_indicator(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    """Verify legacy custom/guided UI is retired, old lesson.type=custom auto-normalizes to guided, and zhScheme stays isolated."""
    with open_context(
        browser,
        base_url,
        settings={
            "keyboard.language": "zh-sp",
            "keyboard.layout": "zh-sp-ms",
            "keyboard.zhScheme": "zh-sp-ms",
            "lesson.type": "custom",
            "lesson.lastTextType": "custom",
        },
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)

        open_settings(page)
        main = page.locator("main")
        expect(main.locator('[data-settings-section="zh"]')).to_be_visible(timeout=5000)
        assert main.locator('[data-testid="lesson-mode-switcher"]').count() == 0
        for retired in ("引导课程", "Guided lessons", "自定义文本", "Custom text", "语言与键盘", "Language & Keyboard"):
            assert retired not in main.inner_text(), f"Unexpected retired settings label {retired!r}"

        # Legacy lesson.type=custom automatically normalizes to guided while keeping Microsoft Shuangpin.
        scheme_field = main.locator('[data-settings-field="zh-scheme"]')
        expect(scheme_field).to_be_visible(timeout=5000)
        assert "微软双拼" in scheme_field.inner_text() or "Microsoft Shuangpin" in scheme_field.inner_text()

        # Switch to English tab -> adjusts EN independently and preserves zhScheme on Done.
        select_settings_section(page, "en")
        expect(main.locator('[data-settings-section="en"]')).to_be_visible(timeout=5000)
        expect(main.locator('[data-settings-field="zh-scheme"]')).to_have_count(0)
        select_settings_section(page, "zh")

        save_settings(page)
        stored = get_settings_storage(page) or {}
        assert stored.get("lesson.type") == "guided", stored
        assert stored.get("lesson.lastTextType") == "guided", stored
        assert stored.get("keyboard.zhScheme") == "zh-sp-ms", stored
        assert stored.get("keyboard.layout") == "zh-sp-ms", stored


def _assert_zh_unfocused_blur_state(page: Page) -> None:
    board = page.locator("main [data-zh-board='1']").first
    board.wait_for(state="visible", timeout=10000)
    board_styles = board.evaluate(
        "el => { const cs = window.getComputedStyle(el); return { filter: cs.filter, isolation: cs.isolation }; }"
    )
    assert "blur(3px)" in (board_styles["filter"] or ""), f"Expected blur(3px) when unfocused: {board_styles}"
    assert board_styles["isolation"] == "isolate", f"Expected isolation=isolate on zh board: {board_styles}"
    assert page.locator("main [data-caret-shape]").count() == 0, "Caret must be hidden when ZH input is unfocused"

    toggle_filter = page.locator("main [data-scheme] label").first.evaluate(
        "el => window.getComputedStyle(el).filter"
    )
    assert toggle_filter == "none", f"Expected sharp toggle label filter='none', got {toggle_filter!r}"

    prompt = page.locator("main").get_by_text(
        re.compile(r"单击或按 Enter 键激活|Click or press Enter to activate")
    )
    expect(prompt).to_be_visible(timeout=5000)

    # Activation overlay must sit above ZhLines (positive z-index over the isolated board).
    overlay_z = prompt.evaluate("el => window.getComputedStyle(el.parentElement).zIndex")
    assert overlay_z == "1", f"Expected activation overlay zIndex='1', got {overlay_z!r}"


def _assert_zh_focused_sharp_state(page: Page) -> None:
    board = page.locator("main [data-zh-board='1']").first
    board.wait_for(state="visible", timeout=10000)
    assert board.evaluate("el => window.getComputedStyle(el).filter") == "none"
    expect(page.locator("main [data-caret-shape]").first).to_be_visible(timeout=5000)
    assert (
        page.locator("main")
        .get_by_text(re.compile(r"单击或按 Enter 键激活|Click or press Enter to activate"))
        .count()
        == 0
    )


def t1_f14_04_zh_unfocused_blur_hides_caret_and_clears_on_focus(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")

        # 1) Initial mount auto-focuses TextEvents -> sharp board + caret visible.
        _assert_zh_focused_sharp_state(page)

        # 2) Blurring ZH input applies blur(3px), hides caret, keeps toggle sharp, shows activation prompt above board.
        page.locator('main [role="textbox"]').first.evaluate("el => el.blur()")
        _assert_zh_unfocused_blur_state(page)

        # 3) Clicking hanzi re-focuses, clears blur, reveals caret, and hides activation prompt.
        focus_zh_input(page)
        _assert_zh_focused_sharp_state(page)

        # 4) Pressing Enter after blur also re-activates cleanly.
        page.locator('main [role="textbox"]').first.evaluate("el => el.blur()")
        _assert_zh_unfocused_blur_state(page)
        page.keyboard.press("Enter")
        _assert_zh_focused_sharp_state(page)

        # 5) Verify Full Pinyin (zh-qp) also blurs when unfocused and clears cleanly on focus.
        open_settings(page)
        select_zh_scheme(page, r"^(全拼|Full Pinyin)$")
        save_settings(page)
        page.locator('main [role="textbox"]').first.evaluate("el => el.blur()")
        _assert_zh_unfocused_blur_state(page)

        focus_zh_input(page)
        _assert_zh_focused_sharp_state(page)


def t1_f14_05_time_decay_mastery_recovery_and_v5_keytrace_calibration(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    today_str = time.strftime("%Y-%m-%d", time.localtime())
    now_ms = int(time.time() * 1000) - 30_000
    created_file = None
    if keytrace_dir is not None:
        # Build KeyTrace events with an 800ms post-Space pause before 'q' (+150ms fluent keys after)
        # and a 2500ms pause before 'w' (+150ms fluent keys after):
        # v6 HCI 2000ms P-burst boundary retains the 800ms pause (q t=(800+150)/2=475)
        # while dropping >2000ms burst-opener pauses (w t=150), and returns syncVersion=6.
        session_start = now_ms - 1000
        events: list[dict[str, object]] = [
            {
                "v": 1,
                "ev": "meta",
                "ts": session_start,
                "mono": 100.0,
                "sid": 1,
                "sessionStartTs": session_start,
                "exe": "notepad.exe",
                "text": "ime=shuangpin/xiaohe",
            }
        ]
        seq = [
            (72, 1000),  # h
            (65, 1150),  # a
            (79, 1300),  # o
            (32, 1450),  # Space boundary
            (81, 2250),  # q (+800ms post-Space pause -> retained under v6!)
            (73, 2400),  # i (+150ms fluent)
            (78, 2550),  # n (+150ms fluent)
            (71, 2700),  # g (+150ms fluent)
            (81, 2850),  # q (+150ms fluent)
            (73, 3000),  # i (+150ms fluent)
            (87, 5500),  # w (+2500ms > 2000ms burst-opener -> dropped!)
            (79, 5650),  # o (+150ms fluent)
            (87, 5800),  # w (+150ms fluent)
            (79, 5950),  # o (+150ms fluent)
        ]
        for vk, mono in seq:
            events.append(
                {
                    "v": 1,
                    "ev": "kd",
                    "ts": now_ms + (mono - 1000),
                    "mono": mono,
                    "sid": 1,
                    "sessionStartTs": session_start,
                    "exe": "notepad.exe",
                    "sc": 30,
                    "vk": vk,
                    "mods": 0,
                }
            )
        events.append(
            {
                "v": 1,
                "ev": "commit",
                "ts": now_ms + 5050,
                "mono": 6050.0,
                "sid": 1,
                "sessionStartTs": session_start,
                "exe": "notepad.exe",
                "text": "好心情期我我",
                "keys": len(seq),
            }
        )
        created_file = write_keytrace_jsonl(Path(keytrace_dir), today_str, events)

    try:
        if created_file is not None:
            status_sync, sync_json = http_get_json(f"{base_url}/_/sync/keytrace?since=0&migrate=1")
            assert status_sync == 200 and sync_json.get("syncVersion") == 7, sync_json
            zh_recs = [r for r in sync_json.get("records", []) if r.get("l") == "zh-sp"]
            assert len(zh_recs) >= 1, sync_json
            q_stat = zh_recs[-1]["h"].get(str(ord("q")))
            w_stat = zh_recs[-1]["h"].get(str(ord("w")))
            assert (
                q_stat is not None
                and q_stat["t"] == 475
                and w_stat is not None
                and w_stat["t"] == 150
            ), f"Expected 800ms retained (t=475) and >2000ms pause excluded (w t=150), got q={q_stat}, w={w_stat}"

        # Seed 21-day-old high-error slow KeyTrace zh-sp history + recent clean web practice -> tile 'T' recovers green!
        old_ts = now_ms - 21 * 86_400_000
        old_kt = make_result_json(
            "zh-sp",
            ts=old_ts,
            length=200,
            time_ms=100_000,
            errors=40,
            histogram={
                ord("i"): (60, 0, 200),
                ord("u"): (60, 0, 200),
                ord("t"): (200, 40, 700),
            },
            mode="keytrace",
        )
        clean_sessions = [
            make_result_json(
                "zh-sp",
                ts=now_ms - (6 - i) * 60_000,
                length=60,
                time_ms=10_000,
                errors=0,
                histogram={
                    ord("i"): (20, 0, 180),
                    ord("u"): (20, 0, 180),
                    ord("t"): (25, 0, 150),
                },
                mode="generated",
            )
            for i in range(6)
        ]

        with open_context(
            browser,
            base_url,
            settings={
                "keyboard.language": "zh-sp",
                "keyboard.layout": "zh-sp",
                "lesson.zhTargetSpeed": 175,
                "lesson.keytraceMode": "standalone",
            },
        ) as (_, page, _, _):
            page.goto(f"{base_url}/profile", wait_until="domcontentloaded")
            seed_indexeddb_results(page, [old_kt, *clean_sessions])
            page.reload(wait_until="domcontentloaded")

            tiles = read_mastery_tiles(page)
            legend = read_mastery_legend(page)
            assert rgb_close(tiles["T"]["bg"], legend["done"]), (
                f"Expected T mastery to recover green after 21d decay + clean sessions: tiles[T]={tiles['T']}, legend={legend}"
            )
    finally:
        if created_file is not None and created_file.exists():
            created_file.unlink(missing_ok=True)


def _measure_view_switch_geometry(page: Page) -> dict[str, Any]:
    return page.evaluate(
        """() => {
            const rect = (el) => {
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { x: r.x, y: r.y, width: r.width, height: r.height };
            };
            const sec = document.querySelector('main section');
            const indicatorsWrapper = sec ? sec.firstElementChild : null;
            const grpBtn0 = document.querySelector('main [role="group"] button:nth-of-type(1)');
            const controls = grpBtn0 ? grpBtn0.closest('div')?.parentElement : null;
            const taInput = document.querySelector('main [role="textbox"], main textarea');
            const textAreaBox = taInput ? taInput.closest('section > div') : null;
            const textNode = document.querySelector('main [data-scheme] span, main div[dir="ltr"] span');
            const kbSvg = document.querySelector('main section svg[height="23rem"]');
            return {
                controls: rect(controls),
                indicators: rect(indicatorsWrapper),
                indicatorsVisibility: indicatorsWrapper ? getComputedStyle(indicatorsWrapper).visibility : null,
                indicatorsAriaHidden: indicatorsWrapper ? indicatorsWrapper.getAttribute('aria-hidden') : null,
                indicatorsInert: indicatorsWrapper ? indicatorsWrapper.hasAttribute('inert') : false,
                textArea: rect(textAreaBox),
                textFontSize: textNode ? getComputedStyle(textNode).fontSize : null,
                keyboardVisible: kbSvg !== null,
            };
        }"""
    )


def _assert_rect_close(a: dict[str, Any] | None, b: dict[str, Any] | None, label: str) -> None:
    assert a is not None and b is not None, f"Missing rect for {label}: a={a}, b={b}"
    for field in ("x", "y", "width", "height"):
        delta = abs(float(a[field]) - float(b[field]))
        assert delta <= 1.0, f"{label}.{field} shifted by {delta:.2f}px (a={a}, b={b})"


def t1_f14_06_view_switch_hides_sections_in_place_without_shifting_elements(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        viewport={"width": 1699, "height": 935},
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
        practice_view=VIEW_NORMAL,
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        for lang in ("zh", "en"):
            ensure_practice_language(page, lang)
            assert get_practice_view(page) == VIEW_NORMAL

            base = _measure_view_switch_geometry(page)
            assert base["keyboardVisible"] is True
            assert base["indicatorsVisibility"] == "visible"
            assert base["indicatorsAriaHidden"] is None
            assert base["indicatorsInert"] is False

            # Normal -> Compact: keyboard hidden, shared elements stay in place & same font size.
            get_view_switch_button(page).click()
            assert get_practice_view(page) == VIEW_COMPACT
            cmp_geo = _measure_view_switch_geometry(page)
            assert cmp_geo["keyboardVisible"] is False
            assert cmp_geo["indicatorsVisibility"] == "visible"
            assert cmp_geo["indicatorsAriaHidden"] is None
            assert cmp_geo["indicatorsInert"] is False
            assert cmp_geo["textFontSize"] == base["textFontSize"]
            _assert_rect_close(base["controls"], cmp_geo["controls"], f"{lang}.compact.controls")
            _assert_rect_close(base["indicators"], cmp_geo["indicators"], f"{lang}.compact.indicators")
            _assert_rect_close(base["textArea"], cmp_geo["textArea"], f"{lang}.compact.textArea")

            # Compact -> Bare: indicators hidden & inert, controls + textArea stay in place & same font size.
            get_view_switch_button(page).click()
            assert get_practice_view(page) == VIEW_BARE
            bare_geo = _measure_view_switch_geometry(page)
            assert bare_geo["keyboardVisible"] is False
            assert bare_geo["indicatorsVisibility"] == "hidden"
            assert bare_geo["indicatorsAriaHidden"] == "true"
            assert bare_geo["indicatorsInert"] is True
            assert bare_geo["textFontSize"] == base["textFontSize"]
            _assert_rect_close(base["controls"], bare_geo["controls"], f"{lang}.bare.controls")
            _assert_rect_close(base["textArea"], bare_geo["textArea"], f"{lang}.bare.textArea")

            # Bare -> Normal: keyboard & indicators restored with 0px shift.
            get_view_switch_button(page).click()
            assert get_practice_view(page) == VIEW_NORMAL
            norm_geo = _measure_view_switch_geometry(page)
            assert norm_geo["keyboardVisible"] is True
            assert norm_geo["indicatorsVisibility"] == "visible"
            assert norm_geo["indicatorsAriaHidden"] is None
            assert norm_geo["indicatorsInert"] is False
            assert norm_geo["textFontSize"] == base["textFontSize"]
            _assert_rect_close(base["controls"], norm_geo["controls"], f"{lang}.restored.controls")
            _assert_rect_close(base["indicators"], norm_geo["indicators"], f"{lang}.restored.indicators")
            _assert_rect_close(base["textArea"], norm_geo["textArea"], f"{lang}.restored.textArea")


def t1_f14_07_theme_toggle_triggers_circular_view_transition_from_button(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        viewport={"width": 1699, "height": 935},
        settings={"keyboard.language": "zh-sp"},
        prefs_cookie={"color": "light", "font": "open-sans"},
    ) as (ctx, page, _, _):
        ctx.add_init_script(
            """(() => {
                window.__vtCalls = 0;
                window.__vtAnimLogs = [];
                const origVT = document.startViewTransition?.bind(document);
                if (origVT) {
                    document.startViewTransition = function(cb) {
                        window.__vtCalls += 1;
                        return origVT(cb);
                    };
                }
                const origAnimate = Element.prototype.animate;
                Element.prototype.animate = function(keyframes, options) {
                    if (
                        this === document.documentElement &&
                        options &&
                        options.pseudoElement === '::view-transition-new(root)'
                    ) {
                        window.__vtAnimLogs.push({
                            clipPath: keyframes && keyframes.clipPath ? keyframes.clipPath : null,
                            duration: options.duration,
                            pseudoElement: options.pseudoElement,
                        });
                    }
                    return origAnimate.call(this, keyframes, options);
                };
            })();"""
        )
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        btn = get_theme_button(page)
        box = btn.bounding_box()
        assert box is not None
        bx = box["x"] + box["width"] / 2.0
        by = box["y"] + box["height"] / 2.0
        expected_r = math.hypot(max(bx, 1699.0 - bx), max(by, 935.0 - by))

        # Mouse click light -> dark triggers View Transition clipPath animation centered on button.
        btn.click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")
        page.wait_for_function("() => window.__vtAnimLogs.length >= 1", timeout=5000)

        # Keyboard Enter dark -> light also centers reveal on button (not 0, 0).
        btn.focus()
        page.keyboard.press("Enter")
        expect(page.locator("html")).to_have_attribute("data-color", "light")
        page.wait_for_function("() => window.__vtAnimLogs.length >= 2", timeout=5000)

        logs = page.evaluate("() => ({ vtCalls: window.__vtCalls, anims: window.__vtAnimLogs })")
        assert logs["vtCalls"] >= 2, logs
        for idx in (0, 1):
            anim = logs["anims"][idx]
            assert anim["pseudoElement"] == "::view-transition-new(root)", anim
            cp = anim["clipPath"]
            assert isinstance(cp, list) and len(cp) == 2, anim
            m0 = re.match(r"circle\(0px at ([\d.]+)px ([\d.]+)px\)", cp[0])
            m1 = re.match(r"circle\(([\d.]+)px at ([\d.]+)px ([\d.]+)px\)", cp[1])
            assert m0 is not None and m1 is not None, cp
            assert abs(float(m0.group(1)) - bx) <= 2.0 and abs(float(m0.group(2)) - by) <= 2.0, (cp, box)
            assert abs(float(m1.group(1)) - expected_r) <= 2.0, (cp, expected_r)

        # Reduced-motion mode bypasses View Transition and switches cleanly.
        pre_vt = int(page.evaluate("() => window.__vtCalls"))
        page.emulate_media(reduced_motion="reduce")
        btn.click()
        expect(page.locator("html")).to_have_attribute("data-color", "dark")
        assert page.evaluate("() => window.__vtCalls") == pre_vt


# ===========================================================================
# F15: Numbers & Code Practice Modes (V1) — 4 tests
# ===========================================================================

_CODE_MAINSTREAM_SYNTAXES: tuple[str, ...] = (
    "python",
    "typescript",
    "javascript_exp",
    "cpp",
    "csharp",
    "go",
    "rust",
    "java",
    "html",
    "css",
    "shell",
    "regex",
    "php",
)
_CODE_PRUNED_SYNTAXES: tuple[str, ...] = ("cpp_fproto", "cpp_stmt", "php_laravel")
_CODE_RAW_FLAG_KEYS: set[str] = {"capitals", "comments", "defs", "numbers", "strings", "types"}


def _assert_practice_group_buttons(page: Page) -> Locator:
    group_btns = page.locator('main [role="group"] button')
    group_btns.first.wait_for(state="visible", timeout=15000)
    assert group_btns.count() == 4, f"Expected 4 mode buttons, got {group_btns.count()}"
    expected_labels = [
        r"^(中|ZH)$",
        r"^(英|EN)$",
        r"^(数字|123)$",
        r"^(代码|Code)$",
    ]
    for idx, pat in enumerate(expected_labels):
        label = (group_btns.nth(idx).inner_text() or "").strip()
        assert re.match(pat, label), f"Unexpected button[{idx}] label {label!r}, expected {pat}"
    return group_btns


def _read_indicator_state(page: Page) -> dict[str, Any]:
    return page.evaluate(
        """() => {
            const spans = Array.from(document.querySelectorAll('main section span'));
            let keySetEl = null;
            let hasCurrentKeyRow = false;
            let speedText = null;
            let streakText = null;
            let dailyGoalText = null;
            for (const sp of spans) {
                const raw = (sp.textContent || '').trim();
                const clean = raw.replace(/[:：]\\s*$/, '');
                if (!keySetEl && (clean === '所有键位' || clean === 'All keys')) {
                    keySetEl = sp.nextElementSibling;
                } else if (clean === '当前字符' || clean === 'Current key') {
                    hasCurrentKeyRow = true;
                } else if (speedText === null && (clean === '输入速度' || clean === 'Speed')) {
                    const valEl = sp.nextElementSibling;
                    if (valEl) speedText = (valEl.textContent || '').trim();
                } else if (
                    streakText === null &&
                    (clean === '准确度' || clean === 'Accuracy') &&
                    sp.parentElement &&
                    sp.parentElement.tagName === 'DIV'
                ) {
                    const valEl = sp.nextElementSibling;
                    if (valEl) streakText = (valEl.textContent || '').trim();
                } else if (dailyGoalText === null && (clean === '每日目标' || clean === 'Daily goal')) {
                    const valEl = sp.nextElementSibling;
                    if (valEl) dailyGoalText = (valEl.textContent || '').trim();
                }
            }
            const dualWrap = document.querySelector('main section [data-shuangpin-dual-keyset="true"]');
            if (dualWrap) {
                keySetEl = dualWrap.querySelector('[data-shuangpin-keyset="final"]');
            }
            const decodeChar = (cp) => String.fromCodePoint(
                cp >= 0xE200 ? cp - 0xE200 : cp >= 0xE100 ? cp - 0xE100 : cp
            );
            const keySetChars = keySetEl
                ? Array.from(keySetEl.querySelectorAll('span[data-code-point]')).map(el =>
                    decodeChar(parseInt(el.getAttribute('data-code-point') || '0', 10))
                )
                : [];
            return {
                keySetChars,
                hasCurrentKeyRow,
                speedText,
                streakText,
                dailyGoalText,
            };
        }"""
    )


def _wait_for_indicator_speed(page: Page, expected_speed: str) -> dict[str, Any]:
    page.wait_for_function(
        """(target) => {
            const spans = Array.from(document.querySelectorAll('main section span'));
            for (const sp of spans) {
                const clean = (sp.textContent || '').trim().replace(/[:：]\\s*$/, '');
                if (clean === '输入速度' || clean === 'Speed') {
                    const valEl = sp.nextElementSibling;
                    if (valEl && (valEl.textContent || '').trim().replace(/\\s+/g, '') === target) {
                        return true;
                    }
                }
            }
            return false;
        }""",
        arg=expected_speed,
        timeout=15000,
    )
    return _read_indicator_state(page)


def _read_settings_preview_state(page: Page) -> dict[str, Any]:
    return page.evaluate(
        """() => {
            const fieldsets = Array.from(document.querySelectorAll('main fieldset'));
            let previewFs = null;
            for (const fs of fieldsets) {
                const legend = fs.querySelector('legend');
                if (legend && /练习预览|Practice preview/.test(legend.textContent || '')) {
                    previewFs = fs;
                    break;
                }
            }
            if (!previewFs) return { found: false };
            const spans = Array.from(previewFs.querySelectorAll('span'));
            let keySetEl = null;
            let hasCurrentKeyRow = false;
            for (const sp of spans) {
                const clean = (sp.textContent || '').trim().replace(/[:：]\\s*$/, '');
                if (!keySetEl && (clean === '所有键位' || clean === 'All keys')) {
                    keySetEl = sp.nextElementSibling;
                } else if (clean === '当前字符' || clean === 'Current key') {
                    hasCurrentKeyRow = true;
                }
            }
            const keySetChars = keySetEl
                ? Array.from(keySetEl.querySelectorAll('span[data-code-point]')).map(el =>
                    String.fromCodePoint(parseInt(el.getAttribute('data-code-point') || '0', 10))
                )
                : [];
            const lines = Array.from(previewFs.querySelectorAll('div[dir="ltr"]'));
            const previewText = lines.map(el => el.textContent || '').join('').replace(/[\\uE000\\uE001\\u00A0]/g, ' ');
            return {
                found: true,
                hasZhScheme: previewFs.querySelector('[data-scheme]') !== null,
                hasCurrentKeyRow,
                keySetChars,
                previewText,
            };
        }"""
    )


def t1_f15_01_four_way_mode_switcher_ascii_isolation_and_zh_scheme_restore(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={
            "keyboard.language": "zh-sp",
            "keyboard.layout": "zh-sp-ms",
            "keyboard.zhScheme": "zh-sp-ms",
            "lesson.type": "guided",
        },
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        ensure_practice_language(page, "zh")

        btns = _assert_practice_group_buttons(page)
        expect(btns.nth(0)).to_have_attribute("aria-pressed", "true", timeout=5000)
        expect(page.locator('main [data-scheme="zh-sp-ms"]').first).to_be_visible(timeout=10000)

        # ZH (zh-sp-ms, GUIDED) -> Numbers: ASCII digits, CurrentKeyRow hidden, KeySetRow 0-9.
        btns.nth(2).click()
        expect(btns.nth(2)).to_have_attribute("aria-pressed", "true", timeout=10000)
        expect(btns.nth(0)).to_have_attribute("aria-pressed", "false", timeout=5000)
        page.locator('main div[dir="ltr"]').first.wait_for(state="visible", timeout=10000)
        assert page.locator("main [data-scheme]").count() == 0, "Numbers mode must not render ZH [data-scheme]"

        num_text = read_en_lesson_text(page)
        assert num_text.strip() and re.fullmatch(r"[0-9\s]+", num_text) and any(c.isdigit() for c in num_text), (
            f"Expected ASCII digits in Numbers mode, got {num_text!r}"
        )
        ind_num = _read_indicator_state(page)
        assert ind_num["hasCurrentKeyRow"] is False, f"CurrentKeyRow must be hidden in Numbers mode: {ind_num}"
        assert ind_num["keySetChars"] == list("0123456789"), f"Expected 0-9 KeySetRow, got {ind_num['keySetChars']}"

        stored_num = get_settings_storage(page) or {}
        assert stored_num.get("lesson.type") == "numbers", stored_num
        assert stored_num.get("lesson.lastTextType") == "guided", stored_num
        assert stored_num.get("keyboard.language") == "zh-sp", stored_num
        assert stored_num.get("keyboard.layout") == "zh-sp-ms", stored_num
        assert stored_num.get("keyboard.zhScheme") == "zh-sp-ms", stored_num

        # Numbers -> ZH: restores zh-sp-ms and GUIDED with zero corruption.
        btns.nth(0).click()
        expect(btns.nth(0)).to_have_attribute("aria-pressed", "true", timeout=10000)
        expect(page.locator('main [data-scheme="zh-sp-ms"]').first).to_be_visible(timeout=10000)
        assert page.locator('main div[dir="ltr"]').count() == 0, "ZH mode must not leave ASCII div[dir='ltr']"
        tok = read_zh_lesson_tokens(page)
        assert len(tok["words"]) > 0 and len(tok["fullStream"]) > 0 and not tok["cursorError"], tok
        assert _read_indicator_state(page)["hasCurrentKeyRow"] is True
        stored_zh = get_settings_storage(page) or {}
        assert stored_zh.get("lesson.type") == "guided", stored_zh
        assert stored_zh.get("keyboard.layout") == "zh-sp-ms", stored_zh
        assert stored_zh.get("keyboard.zhScheme") == "zh-sp-ms", stored_zh

        # EN Settings edit -> Numbers -> EN restores EN GUIDED and preserves targetSpeed & zhScheme.
        ensure_practice_language(page, "en")
        open_settings(page)
        expect(page.locator('main [data-settings-section="en"]')).to_be_visible(timeout=5000)
        set_target_speed_setting(page, 210)
        save_settings(page)
        assert (get_settings_storage(page) or {}).get("lesson.type") == "guided"
        assert (get_settings_storage(page) or {}).get("lesson.targetSpeed") == 210

        btns = _assert_practice_group_buttons(page)
        btns.nth(2).click()
        expect(btns.nth(2)).to_have_attribute("aria-pressed", "true", timeout=10000)
        page.wait_for_function(
            """() => {
                const t = Array.from(document.querySelectorAll('main div[dir="ltr"]')).map(e => e.textContent || '').join('').replace(/[\\uE000\\uE001\\u00A0]/g, ' ');
                return /[0-9]/.test(t) && !/[a-zA-Z]/.test(t);
            }""",
            timeout=10000,
        )
        assert (get_settings_storage(page) or {}).get("lesson.type") == "numbers"

        btns.nth(1).click()
        expect(btns.nth(1)).to_have_attribute("aria-pressed", "true", timeout=10000)
        wait_for_practice_ready(page)
        stored_en_back = get_settings_storage(page) or {}
        assert stored_en_back.get("lesson.type") == "guided", stored_en_back
        assert stored_en_back.get("lesson.targetSpeed") == 210, stored_en_back
        assert stored_en_back.get("keyboard.zhScheme") == "zh-sp-ms", stored_en_back


def t1_f15_02_code_first_entry_mandatory_picker_and_inline_language_switch(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        btns = _assert_practice_group_buttons(page)

        # First entry with lesson.code.syntaxChosen unset: mandatory picker appears, no active typing textbox yet.
        btns.nth(3).click()
        expect(btns.nth(3)).to_have_attribute("aria-pressed", "true", timeout=10000)

        picker = page.locator('[data-testid="code-language-picker"]')
        picker.wait_for(state="visible", timeout=10000)
        syntax_btns = picker.locator("button[data-syntax]")
        expect(syntax_btns).to_have_count(13, timeout=5000)

        syntaxes = [syntax_btns.nth(i).get_attribute("data-syntax") for i in range(13)]
        assert syntaxes == list(_CODE_MAINSTREAM_SYNTAXES), f"Unexpected picker syntaxes: {syntaxes}"
        for pruned in _CODE_PRUNED_SYNTAXES:
            assert pruned not in syntaxes, f"Pruned syntax {pruned} must not appear in picker"
        js_label = (picker.locator('button[data-syntax="javascript_exp"]').inner_text() or "").strip()
        assert js_label == "JavaScript", f"Expected renamed 'JavaScript' label, got {js_label!r}"

        assert page.locator('main div[dir="ltr"]').count() == 0, "Picker must block active typing div[dir='ltr']"
        assert page.locator('main [role="textbox"], main textarea').count() == 0, (
            "Picker must block active typing textbox/textarea"
        )
        assert page.locator("main [data-scheme]").count() == 0

        # Choose Python -> picker disappears, inline bar + ASCII code render, CurrentKeyRow hidden.
        picker.locator('button[data-syntax="python"]').click()
        expect(picker).to_have_count(0, timeout=10000)

        bar = page.locator('[data-testid="code-language-bar"]')
        bar.wait_for(state="visible", timeout=10000)
        select = bar.locator('select[data-testid="code-language-select"]')
        expect(select).to_be_visible(timeout=5000)
        expect(select).to_have_value("python", timeout=5000)
        option_vals = [
            select.locator("option").nth(i).get_attribute("value")
            for i in range(select.locator("option").count())
        ]
        assert option_vals == list(_CODE_MAINSTREAM_SYNTAXES), f"Unexpected select options: {option_vals}"

        page.locator('main div[dir="ltr"]').first.wait_for(state="visible", timeout=10000)
        bar_geo = page.evaluate(
            """() => {
                const b = document.querySelector('[data-testid="code-language-bar"]');
                const taInput = document.querySelector('main [role="textbox"], main textarea');
                const taRoot = taInput && taInput.parentElement ? taInput.parentElement.parentElement : null;
                const firstLine = document.querySelector('main div[dir="ltr"]');
                if (!b || !taRoot || !firstLine) return null;
                const br = b.getBoundingClientRect();
                const tr = taRoot.getBoundingClientRect();
                const lr = firstLine.getBoundingClientRect();
                return {
                    bx: br.x, by: br.y, bh: br.height,
                    tx: tr.x, ty: tr.y,
                    ly: lr.y,
                    insideTa: taRoot.contains(b),
                };
            }"""
        )
        assert bar_geo is not None and bar_geo["insideTa"], bar_geo
        assert bar_geo["bx"] >= bar_geo["tx"] - 1 and bar_geo["bx"] - bar_geo["tx"] <= 24, bar_geo
        assert bar_geo["by"] >= bar_geo["ty"] - 1 and bar_geo["by"] - bar_geo["ty"] <= 24, bar_geo
        assert bar_geo["by"] + bar_geo["bh"] <= bar_geo["ly"] + 4, bar_geo
        assert page.locator("main [data-scheme]").count() == 0
        py_text = read_en_lesson_text(page)
        assert py_text.strip() and not re.search(r"[\u4e00-\u9fff]", py_text), py_text
        assert _read_indicator_state(page)["hasCurrentKeyRow"] is False

        # Switch inline dropdown to Rust -> value + snippet update, and reload keeps picker hidden.
        select.select_option("rust")
        expect(select).to_have_value("rust", timeout=5000)
        page.wait_for_function(
            """(prev) => {
                const t = Array.from(document.querySelectorAll('main div[dir="ltr"]')).map(e => e.textContent || '').join('').replace(/[\\uE000\\uE001\\u00A0]/g, ' ');
                return t.trim().length > 0 && t !== prev;
            }""",
            arg=py_text,
            timeout=10000,
        )
        rust_text = read_en_lesson_text(page)
        assert rust_text != py_text and not re.search(r"[\u4e00-\u9fff]", rust_text), rust_text

        stored = get_settings_storage(page) or {}
        assert stored.get("lesson.type") == "code", stored
        assert stored.get("lesson.code.syntax") == "rust", stored
        assert stored.get("lesson.code.syntaxChosen") is True, stored

        page.reload(wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        page.locator('main div[dir="ltr"]').first.wait_for(state="visible", timeout=10000)
        assert page.locator('[data-testid="code-language-picker"]').count() == 0, (
            "Code picker must not reappear after reload once syntaxChosen is persisted"
        )
        expect(page.locator('select[data-testid="code-language-select"]')).to_have_value("rust", timeout=5000)


def t1_f15_03_settings_numbers_benford_and_code_flags_tabs(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        assert (get_html_attrs(page)["lang"] or "").startswith("zh"), get_html_attrs(page)

        open_settings(page)
        main = page.locator("main")

        # 1) Numbers tab: Benford toggle updates digits preview without Hanzi or CurrentKeyRow.
        select_settings_section(page, "numbers")
        fs1 = page.locator('main [data-settings-fieldset="practice-options"] fieldset').first
        benford_label = fs1.locator("label").filter(has_text=re.compile(r"本福[德特]定律|Benford")).first
        benford_label.wait_for(state="visible", timeout=10000)
        benford_cb = benford_label.locator('input[type="checkbox"]')
        expect(benford_cb).not_to_be_checked(timeout=5000)

        page.wait_for_function(
            """() => {
                const fieldsets = Array.from(document.querySelectorAll('main fieldset'));
                const pfs = fieldsets.find(fs => /练习预览|Practice preview/.test((fs.querySelector('legend')?.textContent || '')));
                if (!pfs) return false;
                const t = Array.from(pfs.querySelectorAll('div[dir="ltr"]')).map(e => e.textContent || '').join('');
                return /[0-9]/.test(t);
            }""",
            timeout=10000,
        )
        num_preview_off = _read_settings_preview_state(page)
        assert num_preview_off["found"] is True
        assert num_preview_off["hasZhScheme"] is False
        assert num_preview_off["hasCurrentKeyRow"] is False
        assert num_preview_off["keySetChars"] == list("0123456789")
        assert re.fullmatch(r"[0-9\s]+", num_preview_off["previewText"]), num_preview_off

        benford_label.click()
        expect(benford_cb).to_be_checked(timeout=5000)
        page.wait_for_function(
            """(prev) => {
                const fieldsets = Array.from(document.querySelectorAll('main fieldset'));
                const pfs = fieldsets.find(fs => /练习预览|Practice preview/.test((fs.querySelector('legend')?.textContent || '')));
                if (!pfs) return false;
                const t = Array.from(pfs.querySelectorAll('div[dir="ltr"]')).map(e => e.textContent || '').join('').replace(/[\\uE000\\uE001\\u00A0]/g, ' ');
                return t !== prev && /[0-9]/.test(t);
            }""",
            arg=num_preview_off["previewText"],
            timeout=10000,
        )
        num_preview_on = _read_settings_preview_state(page)
        assert num_preview_on["hasZhScheme"] is False
        assert num_preview_on["hasCurrentKeyRow"] is False
        assert re.fullmatch(r"[0-9\s]+", num_preview_on["previewText"]), num_preview_on

        benford_label.click()
        expect(benford_cb).not_to_be_checked(timeout=5000)

        # 2) Code tab: 13-syntax OptionList, translated flags, preview updates & hides CurrentKeyRow.
        select_settings_section(page, "code")
        fs1 = page.locator('main [data-settings-fieldset="practice-options"] fieldset').first
        fs1.get_by_text(re.compile(r"语法[:：]|Syntax[:：]")).first.wait_for(state="visible", timeout=10000)

        syntax_trigger = fs1.locator('span[tabindex="0"]').first
        syntax_trigger.click()
        menu = page.locator('ul[role="menu"]')
        menu.wait_for(state="visible", timeout=5000)
        menu_items = menu.locator('li[role="menuitem"]')
        expect(menu_items).to_have_count(13, timeout=5000)
        item_names = [(menu_items.nth(i).inner_text() or "").strip() for i in range(13)]
        assert "Python" in item_names and "TypeScript" in item_names and "JavaScript" in item_names, item_names
        for bad_name in ("C/C++ Function Prototypes", "C/C++ Statements", "PHP Laravel", "Java Script Expressions"):
            assert bad_name not in item_names, f"Unexpected pruned/legacy option {bad_name!r} in {item_names}"
        menu_items.filter(has_text=re.compile(r"^Python$")).first.click()
        expect(menu).to_have_count(0, timeout=5000)

        flag_labels = fs1.locator("label:has(input[type='checkbox'])")
        cb_count = flag_labels.count()
        assert cb_count >= 5, f"Expected Python flag checkboxes (>= 5), got {cb_count}"
        label_texts = [(flag_labels.nth(i).inner_text() or "").strip() for i in range(cb_count)]
        for lbl in label_texts:
            assert lbl and lbl not in _CODE_RAW_FLAG_KEYS, (
                f"Expected translated Chinese code flag label, found raw key {lbl!r} in {label_texts}"
            )

        code_before = _read_settings_preview_state(page)
        assert code_before["found"] is True
        assert code_before["hasZhScheme"] is False
        assert code_before["hasCurrentKeyRow"] is False
        assert code_before["previewText"].strip() and not re.search(r"[\u4e00-\u9fff]", code_before["previewText"])

        # Toggle an unchecked flag (comments is off by default in DEFAULT_CODE_FLAGS) to guarantee preview change.
        toggled_label = None
        for i in range(cb_count):
            lbl = flag_labels.nth(i)
            cb = lbl.locator('input[type="checkbox"]')
            if not cb.is_checked():
                toggled_label = lbl
                break
        if toggled_label is None:
            toggled_label = flag_labels.first
        toggled_cb = toggled_label.locator('input[type="checkbox"]')
        was_checked = toggled_cb.is_checked()
        toggled_label.click()
        expect(toggled_cb).to_be_checked(checked=not was_checked, timeout=5000)
        page.wait_for_function(
            """(prev) => {
                const fieldsets = Array.from(document.querySelectorAll('main fieldset'));
                const pfs = fieldsets.find(fs => /练习预览|Practice preview/.test((fs.querySelector('legend')?.textContent || '')));
                if (!pfs) return false;
                const t = Array.from(pfs.querySelectorAll('div[dir="ltr"]')).map(e => e.textContent || '').join('').replace(/[\\uE000\\uE001\\u00A0]/g, ' ');
                return t.trim().length > 0 && t !== prev;
            }""",
            arg=code_before["previewText"],
            timeout=10000,
        )
        code_after = _read_settings_preview_state(page)
        assert code_after["hasZhScheme"] is False
        assert code_after["hasCurrentKeyRow"] is False
        assert not re.search(r"[\u4e00-\u9fff]", code_after["previewText"])

        # Verify TypeScript also shows translated flag label(s) without raw keys.
        fs1.locator('span[tabindex="0"]').first.click()
        menu.wait_for(state="visible", timeout=5000)
        menu.locator('li[role="menuitem"]').filter(has_text=re.compile(r"^TypeScript$")).first.click()
        expect(menu).to_have_count(0, timeout=5000)
        ts_count = fs1.locator("label:has(input[type='checkbox'])").count()
        assert ts_count >= 1
        for i in range(ts_count):
            lbl = (fs1.locator("label:has(input[type='checkbox'])").nth(i).inner_text() or "").strip()
            assert lbl and lbl not in _CODE_RAW_FLAG_KEYS, f"Raw TS flag label {lbl!r}"


def t1_f15_04_summary_stats_isolated_between_text_numbers_and_code(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    now = int(time.time() * 1000)
    with open_context(
        browser,
        base_url,
        settings={
            "keyboard.language": "en",
            "keyboard.layout": "en-us",
            "lesson.type": "guided",
            "lesson.code.syntaxChosen": True,
            "lesson.keytraceMode": "standalone",
        },
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)

        # Seed 3 en-us results (3 min each = 9 min / 30 min = 30% daily goal, 3 sessions at 100% accuracy):
        #   - GENERATED: 80.0 WPM (400 CPM)
        #   - NUMBERS:   45.0 WPM (225 CPM)
        #   - CODE:      25.0 WPM (125 CPM)
        seed_indexeddb_results(
            page,
            [
                make_result_json(
                    "en-us",
                    ts=now - 15_000,
                    length=1200,
                    time_ms=180_000,
                    errors=0,
                    histogram={
                        ord("e"): (400, 0, 150),
                        ord("n"): (400, 0, 150),
                        ord("i"): (400, 0, 150),
                    },
                    mode="generated",
                ),
                make_result_json(
                    "en-us",
                    ts=now - 10_000,
                    length=675,
                    time_ms=180_000,
                    errors=0,
                    histogram={
                        ord("1"): (225, 0, 266),
                        ord("2"): (225, 0, 266),
                        ord("3"): (225, 0, 266),
                    },
                    mode="numbers",
                ),
                make_result_json(
                    "en-us",
                    ts=now - 5_000,
                    length=375,
                    time_ms=180_000,
                    errors=0,
                    histogram={
                        ord("("): (125, 0, 480),
                        ord(")"): (125, 0, 480),
                        ord(";"): (125, 0, 480),
                    },
                    mode="code",
                ),
            ],
        )
        page.reload(wait_until="domcontentloaded")
        btns = _assert_practice_group_buttons(page)
        streak_re = re.compile(r"连续\s*3\s*次准确度达\s*100%|3\s*sessions\s+with\s+100%\s+accuracy")

        # EN mode -> Speed reflects only GENERATED (80.0wpm), Streak/DailyGoal reflect all 3 combined.
        ind_en = _wait_for_indicator_speed(page, "80.0wpm")
        assert streak_re.search(ind_en["streakText"] or ""), ind_en
        assert (ind_en["dailyGoalText"] or "").startswith("30%/"), ind_en

        # Numbers mode -> Speed reflects only NUMBERS (45.0wpm), Streak/DailyGoal remain global.
        btns.nth(2).click()
        expect(btns.nth(2)).to_have_attribute("aria-pressed", "true", timeout=10000)
        ind_num = _wait_for_indicator_speed(page, "45.0wpm")
        assert streak_re.search(ind_num["streakText"] or ""), ind_num
        assert (ind_num["dailyGoalText"] or "").startswith("30%/"), ind_num

        # Code mode -> Speed reflects only CODE (25.0wpm), Streak/DailyGoal remain global.
        btns.nth(3).click()
        expect(btns.nth(3)).to_have_attribute("aria-pressed", "true", timeout=10000)
        ind_code = _wait_for_indicator_speed(page, "25.0wpm")
        assert streak_re.search(ind_code["streakText"] or ""), ind_code
        assert (ind_code["dailyGoalText"] or "").startswith("30%/"), ind_code

        # Back to EN -> Speed restores GENERATED (80.0wpm), Streak/DailyGoal remain global.
        btns.nth(1).click()
        expect(btns.nth(1)).to_have_attribute("aria-pressed", "true", timeout=10000)
        ind_back = _wait_for_indicator_speed(page, "80.0wpm")
        assert streak_re.search(ind_back["streakText"] or ""), ind_back
        assert (ind_back["dailyGoalText"] or "").startswith("30%/"), ind_back


def t1_f16_01_settings_three_top_tabs_deduplicated_and_isolated(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    with open_context(
        browser,
        base_url,
        settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
    ) as (_, page, _, _):
        page.goto(f"{base_url}/", wait_until="domcontentloaded")
        wait_for_practice_ready(page)
        assert (get_html_attrs(page)["lang"] or "").startswith("zh"), get_html_attrs(page)

        open_settings(page)
        main = page.locator("main")
        sections = main.locator('[data-testid="settings-sections"]')
        top_tabs = sections.locator(":scope > div:first-child > span").filter(
            has_text=re.compile(
                r"^(中文练习|英文练习|数字练习|代码练习|键盘与通用|Chinese|English|Numbers|Code|Keyboard & General)$"
            )
        )
        expect(top_tabs).to_have_count(5, timeout=5000)
        assert main.locator("h1").count() == 0, "Expected flat 5 tabs with zero H1 stacked sections"
        assert main.locator('[data-testid="lesson-mode-switcher"]').count() == 0, (
            "Nested mode switcher should be completely removed"
        )
        for retired in ("引导课程", "Guided lessons", "自定义文本", "Custom text", "语言与键盘", "Language & Keyboard"):
            assert retired not in main.inner_text(), f"Unexpected retired settings label {retired!r}"

        # 1) Chinese tab (auto-selected for zh-sp): Scheme + ZH TargetSpeed + Font + Fuzzy pinyin + Preview (3 fieldsets).
        zh_sec = main.locator('[data-settings-section="zh"]')
        expect(zh_sec).to_be_visible(timeout=5000)
        expect(zh_sec.locator("fieldset")).to_have_count(3, timeout=5000)
        expect(zh_sec.locator('[data-settings-field="zh-scheme"]')).to_be_visible(timeout=5000)
        expect(zh_sec.locator('[data-settings-field="target-speed"]')).to_be_visible(timeout=5000)
        expect(zh_sec.locator('[data-settings-field="font"]')).to_be_visible(timeout=5000)
        expect(zh_sec.locator('[data-settings-fieldset="fuzzy-pinyin"]')).to_be_visible(timeout=5000)
        zh_txt = zh_sec.inner_text()
        for forbidden in ("每日目标", "Daily goal", "虚拟键盘", "Virtual keyboard", "输入选项", "Typing options", "光标与音效", "Cursor & sounds"):
            assert forbidden not in zh_txt, f"Unexpected repeated setting {forbidden!r} in ZH tab: {zh_txt!r}"

        # 2) English tab: EN TargetSpeed + Font + Preview (2 fieldsets, NO ZH scheme or Fuzzy pinyin).
        select_settings_section(page, "en")
        en_sec = main.locator('[data-settings-section="en"]')
        expect(en_sec.locator("fieldset")).to_have_count(2, timeout=5000)
        expect(en_sec.locator('[data-settings-field="zh-scheme"]')).to_have_count(0)
        expect(en_sec.locator('[data-settings-fieldset="fuzzy-pinyin"]')).to_have_count(0)
        expect(en_sec.locator('[data-settings-field="target-speed"]')).to_be_visible(timeout=5000)
        expect(en_sec.locator('[data-settings-field="font"]')).to_be_visible(timeout=5000)
        en_slider = en_sec.locator('input[type="range"][max="750"]').first
        en_slider.fill("240")

        # 3) Numbers & Code tabs: 2 fieldsets each, NO target speed / font / fuzzy / daily goal.
        select_settings_section(page, "numbers")
        num_sec = main.locator('[data-settings-section="numbers"]')
        expect(num_sec.locator("fieldset")).to_have_count(2, timeout=5000)
        expect(num_sec.locator('[data-settings-field="target-speed"]')).to_have_count(0)
        expect(num_sec.locator('[data-settings-field="font"]')).to_have_count(0)

        select_settings_section(page, "code")
        code_sec = main.locator('[data-settings-section="code"]')
        expect(code_sec.locator("fieldset")).to_have_count(2, timeout=5000)
        code_fs = code_sec.locator('[data-settings-fieldset="practice-options"] fieldset').first
        code_fs.locator('span[tabindex="0"]').first.click()
        page.locator('ul[role="menu"] li[role="menuitem"]').filter(has_text=re.compile(r"^TypeScript$")).first.click()

        # 4) Keyboard & General tab: Virtual keyboard + Typing options + Cursor & sounds (no Font!) + General & goals (no TargetSpeed!).
        select_settings_section(page, "general")
        gen = main.locator('[data-settings-section="general"]')
        expect(gen.locator("fieldset")).to_have_count(4, timeout=5000)
        expect(gen.locator('[data-settings-fieldset="keyboard-preview"]')).to_be_visible(timeout=5000)
        expect(gen.locator('[data-settings-fieldset="general-options"]')).to_be_visible(timeout=5000)
        expect(gen.locator('[data-settings-field="font"]')).to_have_count(0)
        expect(gen.locator('[data-settings-field="target-speed"]')).to_have_count(0)
        expect(gen.locator('[data-settings-field="zh-scheme"]')).to_have_count(0)
        expect(gen.locator('[data-settings-fieldset="fuzzy-pinyin"]')).to_have_count(0)
        gen_txt = gen.inner_text()
        for expected in ("虚拟键盘", "输入选项", "光标与音效", "通用与目标", "每日目标", "用于衡量打字速度"):
            assert expected in gen_txt, f"Missing expected section {expected!r} in Keyboard & General tab: {gen_txt!r}"
        for duplicate in ("字体：", "目标打字速度"):
            assert duplicate not in gen_txt, f"Unexpected duplicate {duplicate!r} in Keyboard & General tab: {gen_txt!r}"

        # Save via Done -> commits draft edits from BOTH Practice tabs (EN targetSpeed=240, Code=TypeScript) cleanly!
        save_settings(page)
        stored = get_settings_storage(page) or {}
        assert stored.get("lesson.type") == "code", stored
        assert stored.get("lesson.code.syntax") == "typescript", stored
        assert stored.get("lesson.code.syntaxChosen") is True, stored
        assert stored.get("lesson.targetSpeed") == 240, stored


# ===========================================================================
# F17: KeyTrace v6 Shift Symbols, Net WPM / KSPC & Numbers Web-Only Isolation
# ===========================================================================


def _append_keytrace_commit(
    events: list[dict[str, Any]],
    *,
    sid: int,
    session_start: int,
    exe: str,
    steps: list[tuple[int, int, int]],
    text: str,
    start_mono: float,
    start_ts: int,
) -> tuple[float, int]:
    mono = start_mono
    ts = start_ts
    for vk, mods, gap_ms in steps:
        mono += gap_ms
        ts += gap_ms
        events.append(
            {
                "v": 1,
                "ev": "kd",
                "ts": ts,
                "mono": mono,
                "sid": sid,
                "sessionStartTs": session_start,
                "exe": exe,
                "sc": 14 if vk == 8 else 30,
                "vk": vk,
                "mods": mods,
            }
        )
    mono += 20.0
    ts += 20
    events.append(
        {
            "v": 1,
            "ev": "commit",
            "ts": ts,
            "mono": mono,
            "sid": sid,
            "sessionStartTs": session_start,
            "exe": exe,
            "text": text,
            "keys": len(steps),
        }
    )
    return mono, ts


def t1_f17_01_keytrace_v6_shift_symbols_net_wpm_kspc_and_numbers_isolation(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    today_str = time.strftime("%Y-%m-%d", time.localtime())
    now_ms = int(time.time() * 1000) - 90_000
    session_start_en = now_ms - 5_000
    session_start_zh = now_ms + 10_000

    with run_isolated_server() as (iso_url, iso_kt):
        events: list[dict[str, Any]] = [
            {
                "v": 1,
                "ev": "meta",
                "ts": session_start_en,
                "mono": 100.0,
                "sid": 1,
                "sessionStartTs": session_start_en,
                "exe": "Code.exe",
                "text": "ime=shuangpin/xiaohe",
            }
        ]
        mono, ts = _append_keytrace_commit(
            events,
            sid=1,
            session_start=session_start_en,
            exe="Code.exe",
            steps=[
                (76, 0, 0),     # l (burst opener)
                (69, 0, 150),   # e
                (84, 0, 150),   # t
                (32, 0, 150),   # Space
                (70, 0, 150),   # f
                (78, 0, 150),   # n
                (57, 1, 500),   # Shift+9 -> '('
                (65, 0, 150),   # a
                (48, 1, 150),   # Shift+0 -> ')'
                (32, 0, 150),   # Space
                (187, 0, 150),  # '='
                (32, 0, 150),   # Space
                (219, 1, 600),  # Shift+[ -> '{'
                (32, 0, 150),   # Space
                (65, 0, 150),   # a
                (186, 0, 150),  # ';'
                (32, 0, 150),   # Space
                (221, 1, 150),  # Shift+] -> '}'
                (186, 0, 150),  # ';'
            ],
            text="let fn(a) = { a; };",
            start_mono=1000.0,
            start_ts=now_ms,
        )
        mono, ts = _append_keytrace_commit(
            events,
            sid=1,
            session_start=session_start_en,
            exe="Code.exe",
            steps=[
                (80, 0, 200),  # p
                (79, 0, 150),  # o
                (82, 0, 150),  # r
                (84, 0, 150),  # t
                (49, 0, 150),  # '1' (must be excluded)
                (50, 0, 150),  # '2' (must be excluded)
                (51, 0, 150),  # '3' (must be excluded)
                (32, 0, 150),  # Space
            ],
            text="port123 ",
            start_mono=mono,
            start_ts=ts,
        )
        mono, ts = _append_keytrace_commit(
            events,
            sid=1,
            session_start=session_start_en,
            exe="Code.exe",
            steps=[
                (90, 0, 200),  # z
                (90, 0, 150),  # z
                (90, 0, 150),  # z
                (90, 0, 150),  # z
                (8, 0, 150),   # Backspace 1
                (8, 0, 120),   # Backspace 2
                (8, 0, 120),   # Backspace 3
                (8, 0, 120),   # Backspace 4
                (65, 0, 250),  # a (4-BS typo attribution -> miss)
                (66, 0, 150),  # b
                (67, 0, 150),  # c
                (68, 0, 150),  # d
                (32, 0, 150),  # Space
            ],
            text="abcd ",
            start_mono=mono,
            start_ts=ts,
        )
        _append_keytrace_commit(
            events,
            sid=1,
            session_start=session_start_en,
            exe="Code.exe",
            steps=[
                (52, 0, 200),  # '4'
                (53, 0, 150),  # '5'
                (54, 0, 150),  # '6'
                (55, 0, 150),  # '7'
            ],
            text="4567",
            start_mono=mono,
            start_ts=ts,
        )

        events.append(
            {
                "v": 1,
                "ev": "meta",
                "ts": session_start_zh,
                "mono": 100.0,
                "sid": 2,
                "sessionStartTs": session_start_zh,
                "exe": "notepad.exe",
                "text": "ime=shuangpin/xiaohe",
            }
        )
        _append_keytrace_commit(
            events,
            sid=2,
            session_start=session_start_zh,
            exe="notepad.exe",
            steps=[
                (72, 0, 0),     # h
                (65, 0, 200),   # a
                (79, 0, 200),   # o
                (32, 0, 200),   # Space
                (81, 0, 200),   # q
                (73, 0, 200),   # i
                (78, 0, 200),   # n
                (71, 0, 200),   # g
                (187, 0, 200),  # '=' CJK IME page-turn (must be excluded)
                (188, 0, 200),  # ',' CJK IME page-turn (must be excluded)
                (87, 0, 200),   # w
                (79, 0, 200),   # o
                (87, 0, 200),   # w
                (79, 0, 200),   # o
                (81, 0, 200),   # q
                (73, 0, 200),   # i
            ],
            text="好心情期我我期",
            start_mono=1000.0,
            start_ts=session_start_zh + 1000,
        )
        write_keytrace_jsonl(iso_kt, today_str, events)

        # 1) Verify /_/sync/keytrace?since=0&migrate=1
        status_sync, sync_json = http_get_json(f"{iso_url}/_/sync/keytrace?since=0&migrate=1")
        assert status_sync == 200 and sync_json.get("syncVersion") == 7, sync_json
        en_recs = [r for r in sync_json.get("records", []) if r.get("l") == "en-us"]
        zh_recs = [r for r in sync_json.get("records", []) if r.get("l") == "zh-sp"]
        assert len(en_recs) >= 1 and len(zh_recs) >= 1, sync_json

        en_hist = en_recs[-1]["h"]
        for sym in ("(", ")", "{", "}", "=", ";"):
            assert str(ord(sym)) in en_hist, f"Missing symbol {sym!r} in en-us histogram: {en_hist}"
        for digit_cp in range(48, 58):
            assert str(digit_cp) not in en_hist, (
                f"Plain digit {chr(digit_cp)!r} must be excluded from en-us histogram: {en_hist}"
            )

        zh_hist = zh_recs[-1]["h"]
        assert str(ord("=")) not in zh_hist and str(ord(",")) not in zh_hist, (
            f"CJK page-turn '=' / ',' must be excluded from zh-sp histogram: {zh_hist}"
        )

        # 2) Verify /_/keytrace/summary?days=14
        status_sum, summary_json = http_get_json(f"{iso_url}/_/keytrace/summary?days=14")
        assert status_sum == 200, summary_json
        overall = summary_json["overall"]
        assert overall["avgWpm"] > 0, overall
        assert overall["rawWpm"] >= overall["avgWpm"], overall
        assert overall["kspc"] > 1.0, overall

        sym_weak = summary_json["weakKeys"]["symbols"]
        assert len(sym_weak) >= 6, sym_weak
        for entry in sym_weak:
            assert entry["avgIkiMs"] > 0 and entry["trainingWeight"] >= 1.0, entry
        sym_letters = {entry["letter"] for entry in sym_weak}
        assert "(" in sym_letters and "{" in sym_letters, sym_weak

        en_weak = summary_json["weakKeys"]["en-us"]
        assert len(en_weak) > 0, en_weak
        for entry in en_weak:
            assert len(entry["letter"]) == 1 and "A" <= entry["letter"] <= "Z", (
                f"weakKeys['en-us'] must contain only uppercase A-Z letters, got {entry}"
            )

        # 3) Verify /keytrace UI -> Code drill -> Numbers isolation in Playwright
        with open_context(
            browser,
            iso_url,
            settings={"keyboard.language": "zh-sp", "keyboard.layout": "zh-sp"},
            locale="zh-CN",
        ) as (_, page, _, _):
            page.goto(f"{iso_url}/keytrace", wait_until="domcontentloaded")
            main = page.locator("main")
            expect(main).to_contain_text("净速度", timeout=15000)
            expect(main).to_contain_text("纯手速", timeout=10000)
            expect(main).to_contain_text("KSPC", timeout=10000)

            wait_for_indexeddb_count(page, 2, timeout_ms=10000)

            sym_tab = main.locator('button:has-text("编程符号")').first
            expect(sym_tab).to_be_visible(timeout=10000)
            sym_tab.click()
            expect(main).to_contain_text("均耗时", timeout=10000)
            expect(main).to_contain_text("抽样", timeout=10000)
            expect(main).to_contain_text("当前训练加权 Top", timeout=10000)
            expect(main).to_contain_text("数字 0–9", timeout=10000)

            # Drill from a symbol card -> switches mode to Code while preserving ZH scheme settings.
            main.locator('button:has-text("去练习")').first.click()
            btns = _assert_practice_group_buttons(page)
            expect(btns.nth(3)).to_have_attribute("aria-pressed", "true", timeout=10000)
            stored_code = get_settings_storage(page) or {}
            assert stored_code.get("lesson.type") == "code", stored_code
            assert stored_code.get("keyboard.language") == "zh-sp", stored_code
            assert stored_code.get("keyboard.layout") == "zh-sp", stored_code

            picker = page.locator('[data-testid="code-language-picker"]')
            if picker.count() > 0 and picker.is_visible():
                picker.locator('button[data-syntax="python"]').click()
                expect(picker).to_have_count(0, timeout=10000)
            expect(page.locator('[data-testid="code-language-bar"]')).to_be_visible(timeout=10000)
            page.locator('main div[dir="ltr"]').first.wait_for(state="visible", timeout=10000)

            # Code mode ingests EN_US KeyTrace symbol stats while keeping summary Speed isolated at 0.0wpm.
            expect(page.locator('main section span[data-code-point="123"]').first).to_be_visible(timeout=10000)
            code_sym_bgs = page.evaluate(
                """() => {
                    const out = {};
                    for (const cp of [40, 41, 123, 125, 61, 59]) {
                        const el = document.querySelector(`main section span[data-code-point="${cp}"]`);
                        out[cp] = el ? el.style.backgroundColor : null;
                    }
                    return out;
                }"""
            )
            assert all(bool(bg) for bg in code_sym_bgs.values()), (
                f"Code mode should calibrate symbol keys from synced EN_US KeyTrace data: {code_sym_bgs}"
            )
            ind_code = _read_indicator_state(page)
            assert (ind_code["speedText"] or "").replace(" ", "") == "0.0wpm", ind_code

            # Switch to Numbers mode -> purely web-only (ignores EN_US KeyTrace records, even explicit digit ones).
            btns = _assert_practice_group_buttons(page)
            btns.nth(2).click()
            expect(btns.nth(2)).to_have_attribute("aria-pressed", "true", timeout=10000)
            page.locator('main div[dir="ltr"]').first.wait_for(state="visible", timeout=10000)

            seed_indexeddb_results(
                page,
                [
                    make_result_json(
                        "en-us",
                        ts=now_ms + 20_000,
                        length=60,
                        time_ms=12_000,
                        errors=0,
                        mode="keytrace",
                        histogram={
                            ord("1"): (25, 0, 200),
                            ord("2"): (25, 0, 200),
                            ord("3"): (25, 0, 200),
                        },
                    )
                ],
            )
            page.reload(wait_until="domcontentloaded")
            btns = _assert_practice_group_buttons(page)
            expect(btns.nth(2)).to_have_attribute("aria-pressed", "true", timeout=10000)
            page.locator('main div[dir="ltr"]').first.wait_for(state="visible", timeout=10000)
            expect(page.locator('main section span[data-code-point="48"]').first).to_be_visible(timeout=10000)

            idb_recs = read_indexeddb_results(page)
            assert any(
                r.get("m") == "keytrace" and r.get("l") == "en-us" and str(ord("1")) in r.get("h", {})
                for r in idb_recs
            ), idb_recs

            ind_num = _read_indicator_state(page)
            assert ind_num["keySetChars"] == list("0123456789"), ind_num
            assert ind_num["hasCurrentKeyRow"] is False, ind_num
            assert (ind_num["speedText"] or "").replace(" ", "") == "0.0wpm", ind_num

            digit_bgs = page.evaluate(
                """() => {
                    const out = {};
                    for (let cp = 48; cp <= 57; cp++) {
                        const el = document.querySelector(`main section span[data-code-point="${cp}"]`);
                        out[cp] = el ? el.style.backgroundColor : null;
                    }
                    return out;
                }"""
            )
            assert len(digit_bgs) == 10 and all(v == "" for v in digit_bgs.values()), (
                f"Numbers mode must stay purely web-only and ignore TextType.KEYTRACE: {digit_bgs}"
            )


def t1_f18_01_shuangpin_initial_final_role_split_keytrace_drill_and_profile_mastery(
    browser: Browser, base_url: str, keytrace_dir: str | None = None
) -> None:
    today_str = time.strftime("%Y-%m-%d", time.localtime())
    now_ms = int(time.time() * 1000) - 180_000
    session_start = now_ms - 5_000

    with run_isolated_server() as (iso_url, iso_kt):
        events: list[dict[str, Any]] = [
            {
                "v": 1,
                "ev": "meta",
                "ts": session_start,
                "mono": 100.0,
                "sid": 7,
                "sessionStartTs": session_start,
                "exe": "notepad.exe",
                "text": "ime=shuangpin/xiaohe",
            }
        ]
        mono = 1000.0
        ts = now_ms
        # Fast Q as initial ("不去" -> buqu: 110ms, 16 hits >= 15 threshold -> full green)
        for _ in range(16):
            mono, ts = _append_keytrace_commit(
                events,
                sid=7,
                session_start=session_start,
                exe="notepad.exe",
                steps=[
                    (66, 0, 2200),  # b (burst opener)
                    (85, 0, 110),   # u
                    (81, 0, 100),   # q initial (fast!)
                    (85, 0, 110),   # u
                ],
                text="不去",
                start_mono=mono,
                start_ts=ts,
            )
        # Fast C as final ("好到" -> hcdc: 140ms)
        for _ in range(4):
            mono, ts = _append_keytrace_commit(
                events,
                sid=7,
                session_start=session_start,
                exe="notepad.exe",
                steps=[
                    (72, 0, 2200),  # h
                    (67, 0, 140),   # c final ("ao", fast!)
                    (68, 0, 120),   # d
                    (67, 0, 140),   # c final ("ao", fast!)
                ],
                text="好到",
                start_mono=mono,
                start_ts=ts,
            )
        # Slow & error-prone Q as final ("就" -> jq, 750ms + corrected errors)
        for rep in range(4):
            steps: list[tuple[int, int, int]] = [(74, 0, 2200)]  # j initial
            if rep < 2:
                steps.extend([(87, 0, 700), (8, 0, 120), (81, 0, 120)])  # wrong w -> BS -> q
            else:
                steps.append((81, 0, 750))  # q final ("iu", slow!)
            mono, ts = _append_keytrace_commit(
                events,
                sid=7,
                session_start=session_start,
                exe="notepad.exe",
                steps=steps,
                text="就",
                start_mono=mono,
                start_ts=ts,
            )
        # Slow C as initial ("从" -> cs, 620ms)
        for _ in range(4):
            mono, ts = _append_keytrace_commit(
                events,
                sid=7,
                session_start=session_start,
                exe="notepad.exe",
                steps=[
                    (68, 0, 2200),  # d
                    (69, 0, 140),   # e
                    (67, 0, 620),   # c initial (slow!)
                    (83, 0, 130),   # s
                ],
                text="的从",
                start_mono=mono,
                start_ts=ts,
            )
        # Calibrated EN commit ("the quick brown") so EN CurrentKeyRow also renders calibrated KeyDetails (apples-to-apples roleBadge height check)
        mono, ts = _append_keytrace_commit(
            events,
            sid=8,
            session_start=session_start,
            exe="Code.exe",
            steps=[
                (84, 0, 2200),  # t
                (72, 0, 150),   # h
                (69, 0, 150),   # e
                (32, 0, 150),   # ' '
                (81, 0, 180),   # q
                (85, 0, 160),   # u
                (73, 0, 150),   # i
                (67, 0, 150),   # c
                (75, 0, 150),   # k
                (32, 0, 150),   # ' '
                (66, 0, 160),   # b
                (82, 0, 220),   # r
                (79, 0, 150),   # o
                (87, 0, 400),   # w (focused weak EN key)
                (78, 0, 150),   # n
            ],
            text="the quick brown",
            start_mono=mono + 2500,
            start_ts=ts + 2500,
        )
        write_keytrace_jsonl(iso_kt, today_str, events)

        q_init_cp = str(0xE100 + ord("q"))
        q_fin_cp = str(0xE200 + ord("q"))
        c_init_cp = str(0xE100 + ord("c"))
        c_fin_cp = str(0xE200 + ord("c"))

        # 1) Verify v7 sync includes both physical and role PUA slots
        status_sync, sync_json = http_get_json(f"{iso_url}/_/sync/keytrace?since=0&migrate=1")
        assert status_sync == 200 and sync_json.get("syncVersion") == 7, sync_json
        zh_recs = [r for r in sync_json.get("records", []) if r.get("l") == "zh-sp"]
        assert len(zh_recs) >= 1, sync_json
        hist = zh_recs[-1]["h"]
        for slot_cp in (q_init_cp, q_fin_cp, c_init_cp, c_fin_cp):
            assert slot_cp in hist, f"Missing slot {slot_cp} in synced histogram: {list(hist.keys())}"

        # 2) Verify /_/keytrace/summary exposes separate weakRoleKeys with independent same-role ranking
        status_sum, summary_json = http_get_json(f"{iso_url}/_/keytrace/summary?days=14")
        assert status_sum == 200, summary_json
        role_keys = summary_json["weakRoleKeys"]["zh-sp"]
        q_fin = next(r for r in role_keys if r["slotCodePoint"] == int(q_fin_cp))
        q_init = next(r for r in role_keys if r["slotCodePoint"] == int(q_init_cp))
        assert q_fin["soundLabel"] == "iu" and q_init["soundLabel"] == "q"
        assert role_keys.index(q_fin) < role_keys.index(q_init), (q_fin, q_init)

        # 3) Playwright: /keytrace role filter (no drill buttons) -> / auto-focuses weak Q(final: iu) -> /profile dual matrix
        with open_context(
            browser,
            iso_url,
            settings={
                "keyboard.language": "zh-sp",
                "keyboard.layout": "zh-sp",
                "lesson.guided.alphabetSize": 1,
            },
            locale="zh-CN",
        ) as (_, page, _, _):
            page.goto(f"{iso_url}/keytrace", wait_until="domcontentloaded")
            main = page.locator("main")
            expect(main.locator('[data-role-card="final:q"]')).to_be_visible(timeout=15000)
            expect(main.locator('[data-role-card="initial:c"]')).to_be_visible(timeout=10000)
            # Drill buttons are completely removed from /keytrace
            expect(main.locator('[data-role-card="final:q"] button')).to_have_count(0)
            wait_for_indexeddb_count(page, 2, timeout_ms=10000)

            main.locator('[data-role-filter="initial"]').click()
            expect(main.locator('[data-role-card="final:q"]')).to_have_count(0)
            expect(main.locator('[data-role-card="initial:c"]')).to_be_visible()

            main.locator('[data-role-filter="final"]').click()
            expect(main.locator('[data-role-card="final:q"]')).to_be_visible()
            expect(main.locator('[data-role-card="initial:c"]')).to_have_count(0)

            # Navigate to practice page -> weakest role Q(final: iu) is automatically focused
            page.goto(f"{iso_url}/", wait_until="domcontentloaded")
            badge = page.locator('[data-shuangpin-role="final"]')
            expect(badge).to_be_visible(timeout=15000)
            expect(badge).to_have_attribute("data-shuangpin-sound", "iu")
            expect(page.locator('[data-shuangpin-dual-keyset="true"]')).to_be_visible(timeout=10000)
            zh_ks = read_practice_key_set(page)
            assert zh_ks["isDualShuangpin"] is True, zh_ks
            assert len(zh_ks["initialKeys"]) == 23, f"Expected 23 initial keys, got {len(zh_ks['initialKeys'])}"
            assert len(zh_ks["finalKeys"]) == 26, f"Expected 26 final keys, got {len(zh_ks['finalKeys'])}"
            for item in zh_ks["initialKeys"] + zh_ks["finalKeys"]:
                assert re.fullmatch(r"[A-Z]", item["label"]), f"Unexpected dual key tile label: {item}"
            q_init_tile = next(t for t in zh_ks["initialKeys"] if t["char"] == "q")
            q_fin_tile = next(t for t in zh_ks["finalKeys"] if t["char"] == "q")
            c_init_tile = next(t for t in zh_ks["initialKeys"] if t["char"] == "c")
            c_fin_tile = next(t for t in zh_ks["finalKeys"] if t["char"] == "c")
            assert q_init_tile["bg"] != q_fin_tile["bg"], (q_init_tile, q_fin_tile)
            assert c_init_tile["bg"] != c_fin_tile["bg"], (c_init_tile, c_fin_tile)

            # Verify inline roleBadge does not exceed Key tile height and ZH->EN toggle shift stays <= 1.0px
            badge_check = page.evaluate(
                """() => {
                    const b = document.querySelector('[data-shuangpin-role]');
                    const row = b?.parentElement;
                    const key = row?.querySelector('span[data-code-point]');
                    if (!key || !b) return null;
                    const kr = key.getBoundingClientRect();
                    const br = b.getBoundingClientRect();
                    return { keyH: kr.height, badgeH: br.height };
                }"""
            )
            assert badge_check is not None and badge_check["badgeH"] <= badge_check["keyH"] + 0.5, badge_check
            zh_boxes = measure_practice_boxes(page)
            ensure_practice_language(page, "en")
            page.locator('[data-shuangpin-role]').wait_for(state="detached", timeout=10000)
            expect(page.locator('[data-shuangpin-dual-keyset="true"]')).to_have_count(0)
            en_ff = page.locator('main div[dir="ltr"]').first.evaluate("el => window.getComputedStyle(el).fontFamily")
            assert "Nunito" in en_ff, f"Expected EN font fallback to Nunito, got {en_ff!r}"
            en_boxes = measure_practice_boxes(page)
            delta = max_chrome_delta(zh_boxes, en_boxes)
            assert delta <= 1.0, f"ZH->EN roleBadge layout shift {delta:.2f}px > 1.0px ({zh_boxes} -> {en_boxes})"

            # Switch back to ZH -> verify inline role badge and dual keyset return, and hover popup omits redundant role split strip
            ensure_practice_language(page, "zh")
            expect(page.locator('[data-shuangpin-role="final"]')).to_be_visible(timeout=10000)
            expect(page.locator('[data-shuangpin-dual-keyset="true"]')).to_be_visible(timeout=10000)
            q_fin_tile_loc = page.locator(
                f'[data-shuangpin-keyset="final"] span[data-code-point="{q_fin_cp}"]'
            ).first
            q_fin_tile_loc.hover()
            expect(page.locator('[data-active-role="final"]')).to_be_visible(timeout=5000)
            expect(page.locator('[data-shuangpin-role-split="true"]')).to_have_count(0)

            # Visit /profile -> verify Settings-style tabs + decoupled 23+26 dual-role mastery boards (no redundant 3rd physical board)
            page.goto(f"{iso_url}/profile", wait_until="domcontentloaded")
            tabs_loc = page.locator('[data-profile-tabs="true"]')
            expect(tabs_loc).to_be_visible(timeout=15000)
            for tab_name in ("中文练习", "英文练习", "数字练习", "代码练习"):
                expect(
                    tabs_loc.locator("> div:first-child span").filter(has_text=tab_name).first
                ).to_be_visible(timeout=5000)
            legend = read_mastery_legend(page)
            expect(page.locator('[data-shuangpin-role-mastery="true"]')).to_be_visible(timeout=15000)
            expect(page.locator('[data-shuangpin-role-group="initial"] [data-role-slot]')).to_have_count(23)
            expect(page.locator('[data-shuangpin-role-group="final"] [data-role-slot]')).to_have_count(26)
            expect(page.locator('[data-mastery-tile]')).to_have_count(0)
            q_init_bg = page.locator('[data-role-slot="initial:q"]').first.evaluate(
                "el => window.getComputedStyle(el).backgroundColor"
            )
            q_fin_bg = page.locator('[data-role-slot="final:q"]').first.evaluate(
                "el => window.getComputedStyle(el).backgroundColor"
            )
            assert rgb_close(q_init_bg, legend["done"]), f"Fast initial q must be done green: {q_init_bg} vs {legend}"
            assert not rgb_close(q_fin_bg, legend["done"]), f"Weak final iu must not be done green: {q_fin_bg}"
            assert q_init_bg != q_fin_bg, (q_init_bg, q_fin_bg)


TIER1_TESTS: list[tuple[str, Callable[..., None]]] = [
    ("t1_f1_01_profile_high_error_fast_key_not_green", t1_f1_01_profile_high_error_fast_key_not_green),
    ("t1_f1_02_profile_low_sample_fast_key_not_green", t1_f1_02_profile_low_sample_fast_key_not_green),
    ("t1_f1_03_profile_zh_realtime_mastery_regression_not_green", t1_f1_03_profile_zh_realtime_mastery_regression_not_green),
    ("t1_f1_04_profile_summary_stats_reflect_seeded_sessions", t1_f1_04_profile_summary_stats_reflect_seeded_sessions),
    ("t1_f1_05_profile_keytrace_sync_ingests_realistic_jsonl", t1_f1_05_profile_keytrace_sync_ingests_realistic_jsonl),
    ("t1_f2_01_zh_to_en_toggle_layout_shift_le_1px", t1_f2_01_zh_to_en_toggle_layout_shift_le_1px),
    ("t1_f2_02_en_to_zh_toggle_layout_shift_le_1px", t1_f2_02_en_to_zh_toggle_layout_shift_le_1px),
    ("t1_f2_03_zh_en_toggle_no_zero_height_loading_collapse", t1_f2_03_zh_en_toggle_no_zero_height_loading_collapse),
    ("t1_f2_04_zh_to_en_to_zh_roundtrip_controls_and_buttons_stable", t1_f2_04_zh_to_en_to_zh_roundtrip_controls_and_buttons_stable),
    ("t1_f2_05_en_ui_zh_en_toggle_layout_shift_le_1px", t1_f2_05_en_ui_zh_en_toggle_layout_shift_le_1px),
    ("t1_f3_01_compact_view_reset_and_restore_via_close_x", t1_f3_01_compact_view_reset_and_restore_via_close_x),
    ("t1_f3_02_bare_view_reset_and_restore_via_finish_close", t1_f3_02_bare_view_reset_and_restore_via_finish_close),
    ("t1_f3_03_zoomer_suspended_during_tour_and_restored_without_overwriting_storage", t1_f3_03_zoomer_suspended_during_tour_and_restored_without_overwriting_storage),
    ("t1_f3_04_scroll_position_reset_to_top_and_restored_after_tour", t1_f3_04_scroll_position_reset_to_top_and_restored_after_tour),
    ("t1_f3_05_spotlight_and_popup_alignment_all_anchored_slides", t1_f3_05_spotlight_and_popup_alignment_all_anchored_slides),
    ("t1_f4_01_nav_contains_github_repo_link", t1_f4_01_nav_contains_github_repo_link),
    ("t1_f4_02_nav_github_link_present_on_profile_and_keytrace", t1_f4_02_nav_github_link_present_on_profile_and_keytrace),
    ("t1_f4_03_nav_github_link_present_on_en_routes", t1_f4_03_nav_github_link_present_on_en_routes),
    ("t1_f4_04_nav_github_link_accessible_and_visible_in_both_themes", t1_f4_04_nav_github_link_accessible_and_visible_in_both_themes),
    ("t1_f4_05_nav_github_link_opens_target_href", t1_f4_05_nav_github_link_opens_target_href),
    ("t1_f5_01_light_to_dark_direct_toggle_updates_attr_and_cookie", t1_f5_01_light_to_dark_direct_toggle_updates_attr_and_cookie),
    ("t1_f5_02_dark_to_light_no_popover_menu_or_designer_dialog", t1_f5_02_dark_to_light_no_popover_menu_or_designer_dialog),
    ("t1_f5_03_theme_toggle_persists_across_reload", t1_f5_03_theme_toggle_persists_across_reload),
    ("t1_f5_04_theme_toggle_changes_computed_background_brightness", t1_f5_04_theme_toggle_changes_computed_background_brightness),
    ("t1_f5_05_system_initial_theme_toggles_cleanly_to_opposite", t1_f5_05_system_initial_theme_toggles_cleanly_to_opposite),
    ("t1_f6_01_toolbar_has_only_two_buttons_no_font_button", t1_f6_01_toolbar_has_only_two_buttons_no_font_button),
    ("t1_f6_02_toolbar_has_two_buttons_on_en_and_profile", t1_f6_02_toolbar_has_two_buttons_on_en_and_profile),
    ("t1_f6_03_settings_font_selector_changes_zh_hanzi_font", t1_f6_03_settings_font_selector_changes_zh_hanzi_font),
    ("t1_f6_04_settings_font_selector_changes_en_text_font", t1_f6_04_settings_font_selector_changes_en_text_font),
    ("t1_f6_05_settings_font_persists_across_reload", t1_f6_05_settings_font_persists_across_reload),
    ("t1_f7_01_zh_sp_stop_on_error_true_halts_cursor_and_recovers", t1_f7_01_zh_sp_stop_on_error_true_halts_cursor_and_recovers),
    ("t1_f7_02_zh_sp_stop_on_error_false_preserves_hanzi_without_corruption", t1_f7_02_zh_sp_stop_on_error_false_preserves_hanzi_without_corruption),
    ("t1_f7_03_zh_sp_stop_on_error_false_trailing_space_miss_feedback", t1_f7_03_zh_sp_stop_on_error_false_trailing_space_miss_feedback),
    ("t1_f7_04_zh_sp_space_skips_words_true_advances_to_next_word", t1_f7_04_zh_sp_space_skips_words_true_advances_to_next_word),
    ("t1_f7_05_zh_qp_forgive_errors_true_recovery", t1_f7_05_zh_qp_forgive_errors_true_recovery),
    ("t1_f8_01_zh_settings_repeat_each_word_label_uses_ciyu", t1_f8_01_zh_settings_repeat_each_word_label_uses_ciyu),
    ("t1_f8_02_zh_settings_repeat_words_description_uses_ciyu", t1_f8_02_zh_settings_repeat_words_description_uses_ciyu),
    ("t1_f8_03_zh_settings_ciyu_wording_in_quanpin_mode", t1_f8_03_zh_settings_ciyu_wording_in_quanpin_mode),
    ("t1_f8_04_zh_settings_ciyu_wording_persists_after_save_and_reopen", t1_f8_04_zh_settings_ciyu_wording_persists_after_save_and_reopen),
    ("t1_f8_05_en_ui_keeps_repeat_each_word_label", t1_f8_05_en_ui_keeps_repeat_each_word_label),
    ("t1_f9_01_standalone_zh_sp_6key_curriculum_and_zero_keytrace_chrome", t1_f9_01_standalone_zh_sp_6key_curriculum_and_zero_keytrace_chrome),
    ("t1_f9_02_standalone_zh_qp_6key_curriculum", t1_f9_02_standalone_zh_qp_6key_curriculum),
    ("t1_f9_03_standalone_keytrace_route_renders_disconnected_onboarding_card", t1_f9_03_standalone_keytrace_route_renders_disconnected_onboarding_card),
    ("t1_f10_01_keytrace_connected_unlocks_all_en_and_zh_keys_with_chrome", t1_f10_01_keytrace_connected_unlocks_all_en_and_zh_keys_with_chrome),
    ("t1_f10_02_keytrace_mode_standalone_isolates_data_without_deleting", t1_f10_02_keytrace_mode_standalone_isolates_data_without_deleting),
    ("t1_f10_03_imported_keytrace_indexeddb_without_jsonl_unlocks_and_isolates", t1_f10_03_imported_keytrace_indexeddb_without_jsonl_unlocks_and_isolates),
    ("t1_f11_01_settings_en_zh_target_speed_defaults_bounds_and_persistence", t1_f11_01_settings_en_zh_target_speed_defaults_bounds_and_persistence),
    ("t1_f11_02_profile_result_grouper_grades_en_and_zh_against_own_target_speed", t1_f11_02_profile_result_grouper_grades_en_and_zh_against_own_target_speed),
    ("t1_f12_01_focus_key_shift_emits_focus_letter_toast_and_reload_switch_silent", t1_f12_01_focus_key_shift_emits_focus_letter_toast_and_reload_switch_silent),
    ("t1_f12_02_unlock_new_key_emits_new_letter_without_duplicate_focus_toast", t1_f12_02_unlock_new_key_emits_new_letter_without_duplicate_focus_toast),
    ("t1_f13_01_en_error_badge_stop_on_error_true", t1_f13_01_en_error_badge_stop_on_error_true),
    ("t1_f13_02_en_error_badge_stop_on_error_false", t1_f13_02_en_error_badge_stop_on_error_false),
    ("t1_f13_03_zh_error_badge_stop_on_error_true", t1_f13_03_zh_error_badge_stop_on_error_true),
    ("t1_f13_04_zh_error_badge_stop_on_error_false", t1_f13_04_zh_error_badge_stop_on_error_false),
    (
        "t1_f14_01_en_guided_excludes_rare_alphabetical_tail_on_z_focus",
        t1_f14_01_en_guided_excludes_rare_alphabetical_tail_on_z_focus,
    ),
    (
        "t1_f14_03_custom_text_en_zh_isolation_and_unlocked_indicator",
        t1_f14_03_custom_text_en_zh_isolation_and_unlocked_indicator,
    ),
    (
        "t1_f14_04_zh_unfocused_blur_hides_caret_and_clears_on_focus",
        t1_f14_04_zh_unfocused_blur_hides_caret_and_clears_on_focus,
    ),
    (
        "t1_f14_05_time_decay_mastery_recovery_and_v5_keytrace_calibration",
        t1_f14_05_time_decay_mastery_recovery_and_v5_keytrace_calibration,
    ),
    (
        "t1_f14_06_view_switch_hides_sections_in_place_without_shifting_elements",
        t1_f14_06_view_switch_hides_sections_in_place_without_shifting_elements,
    ),
    (
        "t1_f14_07_theme_toggle_triggers_circular_view_transition_from_button",
        t1_f14_07_theme_toggle_triggers_circular_view_transition_from_button,
    ),
    (
        "t1_f15_01_four_way_mode_switcher_ascii_isolation_and_zh_scheme_restore",
        t1_f15_01_four_way_mode_switcher_ascii_isolation_and_zh_scheme_restore,
    ),
    (
        "t1_f15_02_code_first_entry_mandatory_picker_and_inline_language_switch",
        t1_f15_02_code_first_entry_mandatory_picker_and_inline_language_switch,
    ),
    (
        "t1_f15_03_settings_numbers_benford_and_code_flags_tabs",
        t1_f15_03_settings_numbers_benford_and_code_flags_tabs,
    ),
    (
        "t1_f15_04_summary_stats_isolated_between_text_numbers_and_code",
        t1_f15_04_summary_stats_isolated_between_text_numbers_and_code,
    ),
    (
        "t1_f16_01_settings_three_top_tabs_deduplicated_and_isolated",
        t1_f16_01_settings_three_top_tabs_deduplicated_and_isolated,
    ),
    (
        "t1_f17_01_keytrace_v6_shift_symbols_net_wpm_kspc_and_numbers_isolation",
        t1_f17_01_keytrace_v6_shift_symbols_net_wpm_kspc_and_numbers_isolation,
    ),
    (
        "t1_f18_01_shuangpin_initial_final_role_split_keytrace_drill_and_profile_mastery",
        t1_f18_01_shuangpin_initial_final_role_split_keytrace_drill_and_profile_mastery,
    ),
]
