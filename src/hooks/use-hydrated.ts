"use client";

import { useEffect, useState } from "react";
import { useAppStore } from "@/store/use-app-store";

/** True once the persisted store has rehydrated on the client. */
export function useHydrated() {
  const hydrated = useAppStore((s) => s.hydrated);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && hydrated;
}
