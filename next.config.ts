import type { NextConfig } from "next";
const previewHost = process.env.CODEX_PREVIEW_HOST;
const config: NextConfig = previewHost
  ? { allowedDevOrigins: [previewHost], devIndicators: false }
  : {};
export default config;
