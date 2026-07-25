"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

interface UIState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebar: (v: boolean) => void;

  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;

  agentOpen: boolean;
  setAgentOpen: (v: boolean) => void;

  // profile / preferences
  displayName: string;
  role: string;
  email: string;
  weeklyCallTarget: number;
  weeklyMeetingTarget: number;
  setProfile: (patch: Partial<Pick<UIState, "displayName" | "role" | "email" | "weeklyCallTarget" | "weeklyMeetingTarget">>) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebar: (v) => set({ sidebarCollapsed: v }),
      searchOpen: false,
      setSearchOpen: (v) => set({ searchOpen: v }),
      agentOpen: false,
      setAgentOpen: (v) => set({ agentOpen: v }),

      displayName: "Matěj Moucha",
      role: "Founder",
      email: "eniqagency@gmail.com",
      weeklyCallTarget: 400,
      weeklyMeetingTarget: 12,
      setProfile: (patch) => set(patch),
    }),
    {
      name: "apex-os-ui",
      version: 2,
      migrate: (persisted: any, version) => {
        if (!persisted) return persisted;
        // v2: fix the wrong default name that older builds shipped.
        if (version < 2 && persisted.displayName === "Matej Novák") {
          return { ...persisted, displayName: "Matěj Moucha" };
        }
        return persisted;
      },
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        sidebarCollapsed: s.sidebarCollapsed,
        displayName: s.displayName,
        role: s.role,
        email: s.email,
        weeklyCallTarget: s.weeklyCallTarget,
        weeklyMeetingTarget: s.weeklyMeetingTarget,
      }),
    },
  ),
);
