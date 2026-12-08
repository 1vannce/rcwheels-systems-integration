"use client";

import { useEffect } from "react";

/**
 * Scrolls to the row named in the URL hash once the list has mounted. Next
 * drops a hash scroll when the row is still behind the loading skeleton.
 */
export function ScrollToHash() {
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return null;
}
