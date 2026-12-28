import type { NextConfig } from "next";
const previewHost = process.env.CODEX_PREVIEW_HOST;
// Include the full card in the initial head even for clients with unknown user agents.
const config: NextConfig = {
  htmlLimitedBots: /.*/,
  ...(previewHost
    ? { allowedDevOrigins: [previewHost], devIndicators: false }
    : {}),
};
export default config;
