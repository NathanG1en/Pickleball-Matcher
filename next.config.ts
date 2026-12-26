import type { NextConfig } from "next";

/** Sent with every page and route (#313, #324). There is no script policy yet: it would need testing with Next's inline scripts. */
const securityHeaders = [
  // No other site may show this one in a frame, where hidden clicks could be stolen.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Guest share links are secrets in the path, so other sites only ever see the domain.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  serverExternalPackages: ["postgres", "web-push"],
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      {
        source: "/.netlify/identity/:path*",
        destination: "/api/netlify-identity/:path*",
      },
    ];
  },
};

export default nextConfig;
