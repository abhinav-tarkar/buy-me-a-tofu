"use client";
import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * next-themes injects a tiny blocking script (with our CSP nonce) that applies
 * the saved theme before first paint, so there is no flash of the wrong theme.
 */
export function ThemeProvider({ children, nonce }: { children: React.ReactNode; nonce?: string }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange nonce={nonce}>
      {children}
    </NextThemesProvider>
  );
}
