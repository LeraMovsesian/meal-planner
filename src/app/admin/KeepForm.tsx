"use client";

import { startTransition, useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Form that submits through a server action WITHOUT React 19's automatic form reset,
 * so typed values survive validation errors and the success message stays visible.
 * With `resetOnOk` the form is cleared after a successful save (e.g. "add another").
 */
export function KeepForm({
  action, state, resetOnOk, style, children,
}: {
  action: (fd: FormData) => void;
  state: { ok?: boolean };
  resetOnOk?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnOk && state.ok) ref.current?.reset();
  }, [resetOnOk, state]);
  return (
    <form
      ref={ref}
      style={style}
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      {children}
    </form>
  );
}
