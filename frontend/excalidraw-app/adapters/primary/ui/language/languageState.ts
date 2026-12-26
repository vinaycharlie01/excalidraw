import { defaultLang, languages } from "@excalidraw/excalidraw";
import { useEffect } from "react";

import { atom, useAtom } from "../../../../application/state";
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

/** `null` until someone picks another one */
const pickedLangCodeAtom = atom<string | null>(null);

export const appLangCodeAtom = atom(
  (get) => get(pickedLangCodeAtom) ?? getPreferredLanguage(),
  (_get, set, langCode: string) => set(pickedLangCodeAtom, langCode),
);

export const useAppLangCode = () => {
  const [langCode, setLangCode] = useAtom(appLangCodeAtom);

  useEffect(() => {
    ports().workspace.settings.set("language", langCode);
  }, [langCode]);

  return [langCode, setLangCode] as const;
};
