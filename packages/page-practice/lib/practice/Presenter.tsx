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
import { CodeLanguageBar, CodeLanguagePicker } from "./CodeLanguagePicker.tsx";
import { Controls } from "./Controls.tsx";
import { Indicators } from "./Indicators.tsx";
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

type State = {
  readonly view: View;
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

function getNextView(view: View): View {
  switch (view) {
    case View.Normal:
      return View.Compact;
    case View.Compact:
      return View.Bare;
    case View.Bare:
      return View.Normal;
  }
}

const propView = enumProp("prefs.practice.view", View, View.Normal);
const propHideTourOnStart = booleanProp(
  "prefs.practice.hideTourOnStart",
  false,
);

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
  private savedView: View | null = null;
  private savedScroll: { readonly x: number; readonly y: number } | null = null;

  override state: State = {
    view: Preferences.get(propView),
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
      state: { view, tour, focus },
      handleResetLesson,
      handleSkipLesson,
      handleKeyDown,
      handleKeyUp,
      handleInput,
      handleFocus,
      handleBlur,
      handleChangeView,
      handleHelp,
      handleTourClose,
    } = this;

    // 中文拼音（各双拼方案 / 全拼）：交给 ZhLines 按词渲染成汉字
    const layout = state.lesson.keyboard.layout;
    const zh = isZhLayout(layout);
    const scheme = getZhSchemeFromLayout(layout) ?? "zh-sp";
    const isCodeLesson = state.lesson instanceof CodeLesson;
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

    const showIndicators = view === View.Normal || view === View.Compact;
    const showKeyboard = view === View.Normal;

    const textAreaInner = (
      <TextArea
        focusRef={this.focusRef}
        header={
          isCodeLesson ? (
            <CodeLanguageBar onSelected={this.handleFocusTextArea} />
          ) : isMarkdownLesson ? (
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
          className={clsx(!showIndicators && styles.indicators_hidden)}
          aria-hidden={!showIndicators || undefined}
          inert={!showIndicators || undefined}
        >
          <Zoomer id="Indicators/Normal" suspended={!showIndicators}>
            <Indicators state={state} hidden={!showIndicators} />
          </Zoomer>
        </div>
        <div id={names.textInput} className={styles.textInput}>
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
          onChangeView={handleChangeView}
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

  handleChangeView = () => {
    if (this.state.tour) {
      return;
    }
    this.setState(
      ({ view }) => {
        const nextView = getNextView(view);
        Preferences.set(propView, nextView);
        return { view: nextView };
      },
      () => {
        this.props.onResetLesson();
        this.focusRef.current?.focus();
      },
    );
  };

  openTour = (resetLesson: boolean) => {
    if (this.state.tour || this.savedView != null) {
      return;
    }
    this.savedView = this.state.view;
    this.savedScroll = getWindowScroll();
    setWindowScroll(0, 0);
    this.setState(
      {
        view: View.Normal,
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
    if (!this.state.tour || this.savedView == null) {
      return;
    }
    const view = this.savedView;
    const scroll = this.savedScroll;
    this.savedView = null;
    this.savedScroll = null;
    this.setState(
      {
        view,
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
