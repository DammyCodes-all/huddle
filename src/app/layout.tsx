import type { ReactNode } from "react";
import { Providers } from "./providers";
import "../tokens.css";
import "./motion.css";
export const metadata = {
  title: "Huddle · Outside, together.",
  icons: { icon: "/brand/favicon-32.png" },
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
