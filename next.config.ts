import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false, // AGENTS.md is ours, not generated
};

export default nextConfig;
