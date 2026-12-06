"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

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
