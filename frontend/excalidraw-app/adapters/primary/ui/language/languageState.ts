import { defaultLang, languages } from "@excalidraw/excalidraw";
import { useEffect } from "react";

import { atomWithLazy, useAtom } from "../../../../application/state";
import { ports } from "../../../../ports";

export const getPreferredLanguage = () => {
  const preferred =
    ports().workspace.settings.get("language") || navigator.language;

  return (
    (preferred
      ? // region code may not be defined if user uses generic preferred language
        // (e.g. chinese vs instead of chinese-simplified)
        languages.find((lang) => lang.code.startsWith(preferred))?.code
      : null) || defaultLang.code
  );
};

export const appLangCodeAtom = atomWithLazy(getPreferredLanguage);

export const useAppLangCode = () => {
  const [langCode, setLangCode] = useAtom(appLangCodeAtom);

  useEffect(() => {
    ports().workspace.settings.set("language", langCode);
  }, [langCode]);

  return [langCode, setLangCode] as const;
};
