"use client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import type { ReactNode } from "react";
const url = process.env.NEXT_PUBLIC_CONVEX_URL;
const client = url ? new ConvexReactClient(url) : null;
export function Providers({ children }: { children: ReactNode }) {
  return client ? (
    <ConvexProvider client={client}>{children}</ConvexProvider>
  ) : (
    children
  );
}
