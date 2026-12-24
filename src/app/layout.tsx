import type { ReactNode } from "react";
import { Providers } from "./providers";
import "../tokens.css";
export const metadata = { title: "Huddle" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
