import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Where the API has no address of its own next to the web app's, the browser reaches it through this
  // path instead, so the login cookies stay first-party. Set together with NEXT_PUBLIC_API_URL.
  rewrites: async () => {
    const api = process.env.API_PROXY_TARGET?.replace(/\/$/, "");
    return api ? [{ source: "/backend/:path*", destination: `${api}/:path*` }] : [];
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        // Customer links carry a token in the path: other sites may only ever see the origin.
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
