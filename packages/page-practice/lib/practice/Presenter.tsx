import { getZhSchemeFromLayout, isZhLayout, type KeyId } from "@keybr/keyboard";
import { CodeLesson, lessonProps, MarkdownLesson } from "@keybr/lesson";
import { names } from "@keybr/lesson-ui";
import { Screen } from "@keybr/pages-shared";
import { booleanProp, enumProp, Preferences } from "@keybr/settings";
import { type LineList } from "@keybr/textinput";
import {
  type IInputEvent,
  type IKeyboardEvent,
  ModifierState,
} from "@keybr/textinput-events";
import { TextArea } from "@keybr/textinput-ui";
import {
  type Focusable,
  PortalContainer,
  Zoomer,
  ZoomerSuspendedContext,
} from "@keybr/widget";
import { clsx } from "clsx";
import { createRef, PureComponent } from "react";
import { CodeLanguagePicker } from "./CodeLanguagePicker.tsx";
import { Controls } from "./Controls.tsx";
import { Indicators, MiniIndicators } from "./Indicators.tsx";
import { DeferredKeyboardPresenter } from "./KeyboardPresenter.tsx";
import { MarkdownBar } from "./MarkdownBar.tsx";
import { MarkdownCheatSheet } from "./MarkdownCheatSheet.tsx";
import { MarkdownPreview } from "./MarkdownPreview.tsx";
import { PracticeTour } from "./PracticeTour.tsx";
import * as styles from "./Presenter.module.less";
import { type LessonState } from "./state/index.ts";

type Props = {
  readonly state: LessonState;
  readonly lines: LineList;
  readonly depressedKeys: readonly KeyId[];
  readonly onResetLesson: () => void;
  readonly onSkipLesson: () => void;
  readonly onKeyDown: (ev: IKeyboardEvent) => void;
  readonly onKeyUp: (ev: IKeyboardEvent) => void;
  readonly onInput: (ev: IInputEvent) => void;
};

type LayoutVisibility = {
  readonly showIndicators: boolean;
  readonly miniIndicators: boolean;
  readonly showKeyboard: boolean;
};

type State = LayoutVisibility & {
  readonly tour: boolean;
  readonly hideTourOnStart: boolean;
  readonly focus: boolean;
  readonly cheatSheetOpen: boolean;
};

enum View {
  Normal = 1,
  Compact = 2,
  Bare = 3,
}

const propView = enumProp("prefs.practice.view", View, View.Normal);
const propShowIndicators = booleanProp("prefs.practice.showIndicators", true);
const propMiniIndicators = booleanProp("prefs.practice.miniIndicators", false);
const propShowKeyboard = booleanProp("prefs.practice.showKeyboard", true);
const propHideTourOnStart = booleanProp(
  "prefs.practice.hideTourOnStart",
  false,
);

function hasStoredPreference(key: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(key) != null;
  } catch {
    return false;
  }
}

function readInitialLayoutVisibility(): LayoutVisibility {
  const legacyView = Preferences.get(propView);
  const showIndicators = hasStoredPreference("prefs.practice.showIndicators")
    ? Preferences.get(propShowIndicators)
    : legacyView !== View.Bare;
  const miniIndicators = hasStoredPreference("prefs.practice.miniIndicators")
    ? Preferences.get(propMiniIndicators)
    : false;
  const showKeyboard = hasStoredPreference("prefs.practice.showKeyboard")
    ? Preferences.get(propShowKeyboard)
    : legacyView === View.Normal;
  return { showIndicators, miniIndicators, showKeyboard };
}

function isWaitingForCodeChoice(state: LessonState): boolean {
  return (
    state.lesson instanceof CodeLesson &&
    !state.settings.get(lessonProps.code.syntaxChosen)
  );
}

function getWindowScroll(): { readonly x: number; readonly y: number } {
  if (typeof window === "undefined") {
    return { x: 0, y: 0 };
  }
  return {
    x: window.scrollX ?? 0,
    y: window.scrollY ?? 0,
  };
}

function setWindowScroll(x: number, y: number): void {
  if (typeof window === "undefined") {
    return;
  }
  if (typeof window.scrollTo === "function") {
    window.scrollTo(x, y);
  }
}

export class Presenter extends PureComponent<Props, State> {
  readonly focusRef = createRef<Focusable>();
  private savedLayout: LayoutVisibility | null = null;
  private savedScroll: { readonly x: number; readonly y: number } | null = null;

  override state: State = {
    ...readInitialLayoutVisibility(),
    tour: false,
    hideTourOnStart: Preferences.get(propHideTourOnStart),
    focus: false,
    cheatSheetOpen: false,
  };

  override componentDidMount() {
    if (
      !Preferences.get(propHideTourOnStart) &&
      (this.props.state.settings.isNew ||
        (typeof document !== "undefined" &&
          document.getElementById(PortalContainer.id) != null))
    ) {
      this.openTour(false);
    }
  }

  override componentDidUpdate(prevProps: Props) {
    const wasWaitingCodeChoice = isWaitingForCodeChoice(prevProps.state);
    const isWaitingCodeChoice = isWaitingForCodeChoice(this.props.state);
    if (wasWaitingCodeChoice && !isWaitingCodeChoice) {
      this.focusRef.current?.focus();
    }
  }

  override render() {
    return (
      <ZoomerSuspendedContext.Provider value={this.state.tour}>
        {this.renderLayout()}
      </ZoomerSuspendedContext.Provider>
    );
  }

  private renderLayout() {
    const {
      props: { state, lines, depressedKeys },
      state: { showIndicators, miniIndicators, showKeyboard, tour, focus },
      handleResetLesson,
      handleSkipLesson,
      handleKeyDown,
      handleKeyUp,
      handleInput,
      handleFocus,
      handleBlur,
      handleToggleIndicators,
      handleToggleMiniIndicators,
      handleToggleKeyboard,
      handleHelp,
      handleTourClose,
    } = this;

    // 中文拼音（各双拼方案 / 全拼）：交给 ZhLines 按词渲染成汉字
    const layout = state.lesson.keyboard.layout;
    const zh = isZhLayout(layout);
    const scheme = getZhSchemeFromLayout(layout) ?? "zh-sp";
    const isMarkdownLesson = state.lesson instanceof MarkdownLesson;
    const needsCodeChoice = isWaitingForCodeChoice(state);
    const showMarkdownPreview =
      isMarkdownLesson && state.settings.get(lessonProps.markdown.showPreview);
    const inlineFormat =
      isMarkdownLesson && state.settings.get(lessonProps.markdown.inlineFormat);
    const previewSource = showMarkdownPreview
      ? inlineFormat
        ? lines.text
        : [...lines.text].slice(0, state.textInput.pos).join("")
      : "";

    const showFullIndicators = showIndicators && !miniIndicators;
    const showMiniIndicators = showIndicators && miniIndicators;

    const textAreaInner = (
      <TextArea
        focusRef={this.focusRef}
        header={
          isMarkdownLesson ? (
            <MarkdownBar
              onOpenCheatSheet={this.handleOpenCheatSheet}
              onAfterToggle={this.handleFocusTextArea}
            />
          ) : undefined
        }
        settings={state.textDisplaySettings}
        zh={zh}
        scheme={zh ? scheme : undefined}
        inlineFormat={inlineFormat}
        lines={lines}
        size="X0"
        demo={tour}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onInput={handleInput}
      />
    );

    return (
      <Screen>
        <div
          className={clsx(!showFullIndicators && styles.indicators_hidden)}
          aria-hidden={!showFullIndicators || undefined}
          inert={!showFullIndicators || undefined}
        >
          <Zoomer id="Indicators/Normal" suspended={!showFullIndicators}>
            <Indicators state={state} hidden={!showFullIndicators} />
          </Zoomer>
        </div>
        {showMiniIndicators && <MiniIndicators state={state} />}
        <div
          id={names.textInput}
          className={clsx(
            styles.textInput,
            !showFullIndicators && styles.textInput_focus,
          )}
        >
          {needsCodeChoice ? (
            <CodeLanguagePicker />
          ) : (
            <Zoomer id="TextArea/Normal">
              {showMarkdownPreview ? (
                <div className={styles.markdownSplit}>
                  <div className={styles.markdownEditor}>{textAreaInner}</div>
                  <MarkdownPreview
                    source={previewSource}
                    totalLength={lines.text.length}
                    mode={inlineFormat ? "target" : "live"}
                  />
                </div>
              ) : (
                textAreaInner
              )}
            </Zoomer>
          )}
        </div>
        {showKeyboard && (
          <div id={names.keyboard} className={styles.keyboard}>
            <Zoomer id="Keyboard/Normal">
              <DeferredKeyboardPresenter
                keyboard={state.lesson.keyboard}
                focus={tour || focus}
                depressedKeys={depressedKeys}
                toggledKeys={ModifierState.modifiers}
                suffix={state.suffix}
                lastLesson={state.lastLesson}
              />
            </Zoomer>
          </div>
        )}
        <Controls
          showIndicators={showIndicators}
          miniIndicators={miniIndicators}
          showKeyboard={showKeyboard}
          onToggleIndicators={handleToggleIndicators}
          onToggleMiniIndicators={handleToggleMiniIndicators}
          onToggleKeyboard={handleToggleKeyboard}
          onResetLesson={handleResetLesson}
          onSkipLesson={handleSkipLesson}
          onHelp={handleHelp}
        />
        {tour && (
          <PracticeTour
            hideOnStart={this.state.hideTourOnStart}
            onHideOnStartChange={this.handleHideTourOnStartChange}
            onClose={handleTourClose}
          />
        )}
        <MarkdownCheatSheet
          open={isMarkdownLesson && this.state.cheatSheetOpen}
          onClose={this.handleCloseCheatSheet}
        />
      </Screen>
    );
  }

  handleResetLesson = () => {
    this.props.onResetLesson();
    this.focusRef.current?.focus();
  };

  handleSkipLesson = () => {
    this.props.onSkipLesson();
    this.focusRef.current?.focus();
  };

  handleFocusTextArea = () => {
    this.focusRef.current?.focus();
  };

  handleOpenCheatSheet = () => {
    this.setState({ cheatSheetOpen: true });
  };

  handleCloseCheatSheet = () => {
    this.setState({ cheatSheetOpen: false }, () => {
      this.focusRef.current?.focus();
    });
  };

  handleKeyDown = (ev: IKeyboardEvent) => {
    if (this.state.focus) {
      this.props.onKeyDown(ev);
    }
  };

  handleKeyUp = (ev: IKeyboardEvent) => {
    if (this.state.focus) {
      this.props.onKeyUp(ev);
    }
  };

  handleInput = (ev: IInputEvent) => {
    if (this.state.focus) {
      this.props.onInput(ev);
    }
  };

  handleFocus = () => {
    this.setState(
      {
        focus: true,
      },
      () => {
        this.props.onResetLesson();
      },
    );
  };

  handleBlur = () => {
    this.setState(
      {
        focus: false,
      },
      () => {
        this.props.onResetLesson();
      },
    );
  };

  handleToggleIndicators = () => {
    if (this.state.tour) {
      return;
    }
    this.setState(
      ({ showIndicators }) => {
        const next = !showIndicators;
        Preferences.set(propShowIndicators, next);
        return { showIndicators: next };
      },
      () => {
        this.focusRef.current?.focus();
      },
    );
  };

  handleToggleMiniIndicators = () => {
    if (this.state.tour) {
      return;
    }
    this.setState(
      ({ showIndicators, miniIndicators }) => {
        const nextMini = showIndicators ? !miniIndicators : true;
        const nextShow = nextMini ? true : showIndicators;
        Preferences.set(propShowIndicators, nextShow);
        Preferences.set(propMiniIndicators, nextMini);
        return { showIndicators: nextShow, miniIndicators: nextMini };
      },
      () => {
        this.focusRef.current?.focus();
      },
    );
  };

  handleToggleKeyboard = () => {
    if (this.state.tour) {
      return;
    }
    this.setState(
      ({ showKeyboard }) => {
        const next = !showKeyboard;
        Preferences.set(propShowKeyboard, next);
        return { showKeyboard: next };
      },
      () => {
        this.focusRef.current?.focus();
      },
    );
  };

  openTour = (resetLesson: boolean) => {
    if (this.state.tour || this.savedLayout != null) {
      return;
    }
    this.savedLayout = {
      showIndicators: this.state.showIndicators,
      miniIndicators: this.state.miniIndicators,
      showKeyboard: this.state.showKeyboard,
    };
    this.savedScroll = getWindowScroll();
    setWindowScroll(0, 0);
    this.setState(
      {
        showIndicators: true,
        miniIndicators: false,
        showKeyboard: true,
        tour: true,
      },
      () => {
        setWindowScroll(0, 0);
        if (resetLesson) {
          this.props.onResetLesson();
          this.focusRef.current?.blur();
        }
      },
    );
  };

  handleHelp = () => {
    this.openTour(true);
  };

  handleHideTourOnStartChange = (hide: boolean) => {
    Preferences.set(propHideTourOnStart, hide);
    this.setState({ hideTourOnStart: hide });
  };

  handleTourClose = () => {
    if (!this.state.tour || this.savedLayout == null) {
      return;
    }
    const layout = this.savedLayout;
    const scroll = this.savedScroll;
    this.savedLayout = null;
    this.savedScroll = null;
    this.setState(
      {
        ...layout,
        tour: false,
      },
      () => {
        this.props.onResetLesson();
        this.focusRef.current?.focus();
        if (scroll != null) {
          setWindowScroll(scroll.x, scroll.y);
        }
      },
    );
  };
}
