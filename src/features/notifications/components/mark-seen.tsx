"use client";

import { startTransition, useEffect } from "react";
import { markAsRead } from "../actions";

/** Marks notifications as read once the page they are about is on screen. */
export function MarkSeen({ ids }: { ids: string[] }) {
  const list = ids.join();
  useEffect(() => {
    // Without a connection they only stay unread.
    if (list) startTransition(() => Promise.all(list.split(",").map(markAsRead)).then(() => {}, () => {}));
  }, [list]);
  return null;
}
