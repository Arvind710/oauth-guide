"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";
import { config as zodConfig } from "zod";

// In the browser, Zod would probe whether it may compile validators with Function(""); the CSP
// forbids eval (EC-R08), so the probe only logs a violation. Skip it: browser schemas are small.
zodConfig({ jitless: true });

/**
 * Opens in the light theme (review decision; IP11 had it follow the system).
 * The toggle still switches to dark for the reader who asks. A new storage key
 * drops choices stored under the old system-following setting.
 */
export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      storageKey="oauth-guide-theme"
      disableTransitionOnChange
      {...props}
    />
  );
}
