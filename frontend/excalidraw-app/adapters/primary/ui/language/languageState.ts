import { defaultLang, languages } from "@excalidraw/excalidraw";
import { useEffect } from "react";

import { atom, useAtom } from "../../../../application/state";
import { ports } from "../../../../ports";

export const getPreferredLanguage = () => {
  const preferred = ports().browser.loadLanguage();

  return (
    (preferred
      ? // region code may not be defined if user uses generic preferred language
        // (e.g. chinese vs instead of chinese-simplified)
        languages.find((lang) => lang.code.startsWith(preferred))?.code
      : null) || defaultLang.code
  );
};

export const appLangCodeAtom = atom(getPreferredLanguage());

export const useAppLangCode = () => {
  const [langCode, setLangCode] = useAtom(appLangCodeAtom);

  useEffect(() => {
    ports().browser.saveLanguage(langCode);
  }, [langCode]);

  return [langCode, setLangCode] as const;
};
