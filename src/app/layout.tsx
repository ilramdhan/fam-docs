import type { ReactNode } from "react";
import "./globals.css";

// Root layout is a pass-through; <html> lives in [locale]/layout.tsx so lang is correct.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
