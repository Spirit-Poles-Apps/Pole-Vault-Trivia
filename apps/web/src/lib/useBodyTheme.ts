import { useEffect } from "react";

/** Adds a class to <body> while a screen is showing, so CSS can swap the background photo. */
export function useBodyTheme(name: string) {
  useEffect(() => {
    document.body.classList.add(name);
    return () => document.body.classList.remove(name);
  }, [name]);
}
