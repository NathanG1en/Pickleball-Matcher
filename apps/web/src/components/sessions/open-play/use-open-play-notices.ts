"use client";

import { useEffect, useRef, useState } from "react";

const TOAST_MS = 3000;
const GUEST_ADDED_MS = 10000;

/**
 * The open play screen's two timed notices (#233): a short toast, and the longer "Added guest
 * to the roster" popup. A toast replaces the guest popup; both clear their timers on unmount.
 */
export function useOpenPlayNotices() {
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [guestAddedPopup, setGuestAddedPopup] = useState<string | null>(null);
  const guestPopupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
    if (guestPopupTimeoutRef.current !== null) clearTimeout(guestPopupTimeoutRef.current);
  }, []);

  /** Shows a toast for 3 seconds, leaving any guest popup up. */
  const showToastOnly = (message: string) => {
    if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
    setSuccessToast(message);
    toastTimeoutRef.current = setTimeout(() => {
      setSuccessToast(null);
      toastTimeoutRef.current = null;
    }, TOAST_MS);
  };

  const dismissGuestAdded = () => {
    if (guestPopupTimeoutRef.current !== null) clearTimeout(guestPopupTimeoutRef.current);
    setGuestAddedPopup(null);
  };

  return {
    successToast,
    guestAddedPopup,
    showToastOnly,
    /** Shows a toast for 3 seconds in place of the guest popup. */
    showToast: (message: string) => {
      if (guestPopupTimeoutRef.current !== null) {
        clearTimeout(guestPopupTimeoutRef.current);
        guestPopupTimeoutRef.current = null;
      }
      setGuestAddedPopup(null);
      showToastOnly(message);
    },
    /** Shows "Added <name> to the roster" for 10 seconds. */
    showGuestAdded: (name: string) => {
      if (guestPopupTimeoutRef.current !== null) clearTimeout(guestPopupTimeoutRef.current);
      setGuestAddedPopup(name);
      guestPopupTimeoutRef.current = setTimeout(() => {
        setGuestAddedPopup(null);
        guestPopupTimeoutRef.current = null;
      }, GUEST_ADDED_MS);
    },
    dismissGuestAdded,
    dismissToast: () => {
      if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
      setSuccessToast(null);
    },
  };
}
