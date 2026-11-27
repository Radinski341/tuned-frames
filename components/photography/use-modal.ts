"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback((trigger: HTMLElement | null) => {
    if (!ref.current || ref.current.open) return;
    opener.current = trigger;
    ref.current.showModal();
    setIsOpen(true);
  }, []);

  const close = useCallback(() => { ref.current?.close(); }, []);

  const afterClose = useCallback(() => {
    setIsOpen(false);
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const body = document.body;
    const previous = body.style.overflow;
    body.style.overflow = "hidden";
    return () => { body.style.overflow = previous; };
  }, [isOpen]);

  return { ref, isOpen, open, close, afterClose };
}
