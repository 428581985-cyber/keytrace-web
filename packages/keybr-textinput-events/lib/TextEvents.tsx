import { type Focusable } from "@keybr/widget";
import {
  type CSSProperties,
  memo,
  type ReactNode,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { type Callbacks, InputHandler } from "./inputhandler.ts";

function isTouchMobileDevice(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  } catch {
    return false;
  }
}

export const TextEvents = memo(function TextEvents({
  onFocus,
  onBlur,
  onKeyDown,
  onKeyUp,
  onInput,
  focusRef,
  bypassIme,
}: Callbacks & {
  readonly focusRef?: RefObject<Focusable | null>;
  readonly bypassIme?: boolean;
}): ReactNode {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const divRef = useRef<HTMLDivElement>(null);
  const handler = useInputHandler();
  const isTouchMobile = isTouchMobileDevice();
  const effectiveBypassIme = Boolean(bypassIme) && !isTouchMobile;
  useImperativeHandle(focusRef, () => handler);
  handler.setBypassIme(effectiveBypassIme);
  useEffect(() => {
    const target = isTouchMobile
      ? mobileInputRef.current
      : effectiveBypassIme
        ? divRef.current
        : textareaRef.current;
    handler.setInput(target);
    return () => {
      handler.setInput(null);
    };
  }, [handler, isTouchMobile, effectiveBypassIme]);
  handler.setCallbacks({ onFocus, onBlur, onKeyDown, onKeyUp, onInput });
  return (
    <div style={divStyle}>
      {isTouchMobile ? (
        <input
          ref={mobileInputRef}
          type="password"
          inputMode="text"
          autoComplete="new-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="enter"
          data-lpignore="true"
          data-1p-ignore="true"
          data-form-type="other"
          style={inputStyle}
        />
      ) : effectiveBypassIme ? (
        <div
          ref={divRef}
          tabIndex={0}
          role="textbox"
          aria-readonly="true"
          style={inputStyle}
        />
      ) : (
        <textarea
          ref={textareaRef}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          data-gramm="false"
          data-ms-editor="false"
          style={inputStyle}
        />
      )}
    </div>
  );
});

function useInputHandler() {
  const [handler] = useState(() => new InputHandler());
  return handler;
}

const divStyle = {
  position: "absolute",
  insetInlineStart: "0px",
  insetBlockStart: "0px",
  inlineSize: "0px",
  blockSize: "0px",
  overflow: "hidden",
} satisfies CSSProperties;

const inputStyle = {
  display: "block",
  margin: "0px",
  padding: "0px",
  inlineSize: "1em",
  blockSize: "1em",
  border: "none",
  outline: "none",
} satisfies CSSProperties;
