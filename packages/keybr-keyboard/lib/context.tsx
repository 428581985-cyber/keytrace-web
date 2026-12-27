import { useSettings } from "@keybr/settings";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { type Keyboard } from "./keyboard.ts";
import { loadKeyboard } from "./load.ts";
import { KeyboardOptions, syncCustomShuangpinFromSettings } from "./settings.ts";

export const KeyboardContext = createContext<Keyboard>(null!);

export function useKeyboard(): Keyboard {
  const value = useContext(KeyboardContext);
  if (value == null) {
    throw new Error(
      process.env.NODE_ENV !== "production"
        ? "KeyboardContext is missing"
        : undefined,
    );
  }
  return value;
}

export function useOptionalKeyboard(): Keyboard | null {
  return useContext(KeyboardContext) ?? null;
}

export function KeyboardProvider({
  children,
  options,
}: {
  readonly children: ReactNode;
  readonly options?: KeyboardOptions;
}): ReactNode {
  const { settings } = useSettings();
  const customRevision = syncCustomShuangpinFromSettings(settings);
  const effectiveOptions = options ?? KeyboardOptions.from(settings);
  const { language, layout, geometry, zones } = effectiveOptions;
  const stableOptions = useMemo(
    () =>
      KeyboardOptions.default()
        .withLanguage(language)
        .withLayout(layout)
        .withGeometry(geometry)
        .withZones(zones),
    [language, layout, geometry, zones],
  );
  const keyboard = useMemo(() => {
    void customRevision;
    return loadKeyboard(stableOptions);
  }, [stableOptions, customRevision]);
  return (
    <KeyboardContext.Provider value={keyboard}>
      {children}
    </KeyboardContext.Provider>
  );
}
