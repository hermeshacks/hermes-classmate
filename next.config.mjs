/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Static export — the app is a Convex SPA (all data over WebSocket), so no
  // server runtime is needed. Deploys as static assets to Cloudflare Pages.
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
