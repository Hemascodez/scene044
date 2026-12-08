import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/preview/:path*', headers: [
      { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] }];
  },
  // Multipart overhead pushes a 10 MB venue photo beyond the proxy's 10 MB default.
  experimental: { proxyClientMaxBodySize: '12mb' },
  images: {
    formats: ['image/webp'],
    qualities: [75],
    localPatterns: [
      { pathname: '/api/poster/**', search: '' },
      { pathname: '/venues/**', search: '' },
      { pathname: '/stock/**', search: '' },
      { pathname: '/events/chapter-lounge/**', search: '' },
      { pathname: '/events/madras-adda/**', search: '' },
    ],
  },
};

export default nextConfig;
