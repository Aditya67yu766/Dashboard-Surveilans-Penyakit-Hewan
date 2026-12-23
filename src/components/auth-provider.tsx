"use client";

import { SessionProvider } from "next-auth/react";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Fokus jendela tidak perlu memicu pengecekan sesi berulang ke server.
  return <SessionProvider refetchOnWindowFocus={false}>{children}</SessionProvider>;
}
