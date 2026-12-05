import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    qualities: [75, 90, 95],
  },
  // The order form's old address. The order page took its place: a link to the old one still arrives,
  // with whatever it carries (a referral number, campaign tags).
  async redirects() {
    return [{ source: "/book", destination: "/order", permanent: false }];
  },
};

export default nextConfig;
