import { useMemo, useSyncExternalStore } from "react";
import { ACCOUNT, draftsKey, onStored, parseAccount, parseDrafts, readStored } from "./drafts";

const useStored = (key: string) =>
  useSyncExternalStore(
    onStored,
    () => readStored(key),
    () => null,
  );

export function useDrafts(owner: string) {
  const text = useStored(draftsKey(owner));
  return useMemo(() => parseDrafts(text), [text]);
}

export function useAccount() {
  const text = useStored(ACCOUNT);
  return useMemo(() => parseAccount(text), [text]);
}

function onConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** False when the device has no network. True doesn't promise that POCKET can be reached. */
export const useIsOnline = () =>
  useSyncExternalStore(
    onConnection,
    () => navigator.onLine,
    () => true,
  );
