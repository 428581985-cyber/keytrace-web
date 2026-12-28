import {
  getZhSchemeFromLayout,
  isZhLanguage,
  isZhLayout,
  isZhQuanpin,
  Language,
  Layout,
  type ZhInputScheme,
} from "@keybr/keyboard";
import { type LineList, type TextDisplaySettings } from "@keybr/textinput";
import {
  type IInputEvent,
  type IKeyboardEvent,
  ModifierState,
  TextEvents,
} from "@keybr/textinput-events";
import {
  type Focusable,
  useWindowEvent,
  type ZoomableProps,
} from "@keybr/widget";
import {
  type BaseSyntheticEvent,
  type ComponentType,
  memo,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { FormattedMessage } from "react-intl";
import { MarkdownLines } from "./MarkdownLines.tsx";
import * as styles from "./TextArea.module.less";
import { TextLines, type TextLineSize } from "./TextLines.tsx";
import { ZhLines } from "./ZhLines.tsx";

export const TextArea = memo(function TextArea({
  settings,
  lines,
  wrap,
  size,
  lineTemplate,
  demo,
  zh,
  scheme,
  inlineFormat,
  header,
  moving,
  focusRef,
  onFocus,
  onBlur,
  onKeyDown,
  onKeyUp,
  onInput,
}: {
  readonly settings: TextDisplaySettings;
  readonly lines: LineList;
  readonly wrap?: boolean;
  readonly size?: TextLineSize;
  readonly lineTemplate?: ComponentType<any>;
  readonly demo?: boolean;
  /** 中文拼音模式（双拼/全拼）：按词渲染成汉字，可选显示拼音或双拼码 */
  readonly zh?: boolean;
  readonly scheme?: ZhInputScheme;
  readonly inlineFormat?: boolean;
  readonly header?: ReactNode;
  readonly moving?: boolean;
  readonly focusRef?: RefObject<Focusable | null>;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
  readonly onKeyDown?: (event: IKeyboardEvent) => void;
  readonly onKeyUp?: (event: IKeyboardEvent) => void;
  readonly onInput?: (event: IInputEvent) => void;
} & ZoomableProps): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const innerRef = useRef<Focusable>(null);
  useImperativeHandle(focusRef, () => ({
    focus() {
      innerRef.current?.focus();
    },
    blur() {
      innerRef.current?.blur();
    },
  }));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (element != null) {
      setElementCursor(element, !moving && focus ? "none" : "default");
    }
  });
  useWindowEvent("mousemove", () => {
    const element = ref.current;
    if (element != null) {
      setElementCursor(element, "default");
    }
  });
  useWindowEvent("keydown", (event) => {
    if (
      event.defaultPrevented ||
      event.key !== "Enter" ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest("button, a, input, select, textarea, label") != null
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    innerRef.current?.focus();
  });
  const handleFocus = useCallback(() => {
    setFocus(true);
    onFocus?.();
  }, [onFocus]);
  const handleBlur = useCallback(() => {
    setFocus(false);
    onBlur?.();
  }, [onBlur]);
  const handleClick = (event: BaseSyntheticEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("label, input, button, a, select") != null) {
      return;
    }
    innerRef.current?.focus();
    event.preventDefault();
  };
  const isZh =
    zh ??
    (settings.layout != null
      ? isZhLayout(settings.layout)
      : isZhLanguage(settings.language));
  const bypassIme =
    isZh ||
    settings.layout === Layout.EN_US ||
    (settings.layout == null && settings.language === Language.EN);
  const zhScheme: ZhInputScheme =
    scheme ??
    (settings.layout != null ? getZhSchemeFromLayout(settings.layout) : null) ??
    (isZhQuanpin(settings.language) ? "zh-qp" : "zh-sp");
  return (
    <div ref={ref} className={styles.root} onClick={handleClick}>
      <TextEvents
        focusRef={innerRef}
        bypassIme={bypassIme}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onInput={onInput}
      />
      {header != null && <div className={styles.header}>{header}</div>}
      {isZh ? (
        <ZhLines
          settings={settings}
          scheme={zhScheme}
          lines={lines}
          cursor={!demo && focus}
          focus={demo || focus}
        />
      ) : inlineFormat ? (
        <MarkdownLines
          settings={settings}
          lines={lines}
          size={size}
          cursor={!demo && focus}
          focus={demo || focus}
        />
      ) : (
        <TextLines
          settings={settings}
          lines={lines}
          wrap={wrap}
          size={size}
          lineTemplate={lineTemplate}
          cursor={!demo && focus}
          focus={demo || focus}
        />
      )}
      {!demo && focus && ModifierState.capsLock && (
        <div className={styles.messageArea}>
          <div className={styles.messageText}>
            <FormattedMessage
              id="t_Caps_Lock_is_on"
              defaultMessage="Caps Lock is on"
            />
          </div>
        </div>
      )}
      {demo || focus || (
        <div className={styles.messageArea}>
          <div className={styles.messageText}>
            <FormattedMessage
              id="t_Click_or_press_Enter_"
              defaultMessage="Click or press Enter to activate..."
            />
          </div>
        </div>
      )}
    </div>
  );
});

function setElementCursor(element: HTMLDivElement, cursor: string): void {
  const { style } = element;
  style.cursor = cursor;
}
