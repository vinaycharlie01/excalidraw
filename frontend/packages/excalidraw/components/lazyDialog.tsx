import { useEffect, useRef, useState } from "react";

import { retryModuleLoad } from "../data/loadModule";
import { t } from "../i18n";

import { useExcalidrawSetAppState } from "./App.context";

const preloads: (() => Promise<unknown>)[] = [];

/** Loads all lazy dialogs, for tests that expect them to open right away. */
export const preloadDialogs = () =>
  Promise.all(preloads.map((preload) => preload()));

/**
 * A dialog whose code is only downloaded when it's first opened, which keeps
 * the start of the app light. From then on it opens right away.
 *
 * @param close what to do if it can't be loaded, besides telling the user
 */
export const lazyDialog = <P extends object>(
  load: () => Promise<React.ComponentType<P>>,
  close?: (props: P) => void,
) => {
  let Dialog: React.ComponentType<P> | null = null;

  const preload = async () => {
    Dialog ??= await retryModuleLoad(load);
  };
  preloads.push(preload);

  return function LazyDialog(props: P) {
    const setAppState = useExcalidrawSetAppState();
    const [, setLoaded] = useState(!!Dialog);
    const latestProps = useRef(props);
    latestProps.current = props;

    useEffect(() => {
      if (Dialog) {
        return;
      }
      let closed = false;
      preload().then(
        () => !closed && setLoaded(true),
        (error) => {
          console.error(error);
          if (!closed) {
            close?.(latestProps.current);
            setAppState({
              openDialog: null,
              errorMessage: t("errors.dialogNotLoaded"),
            });
          }
        },
      );
      return () => {
        closed = true;
      };
    }, [setAppState]);

    return Dialog ? <Dialog {...props} /> : null;
  };
};
