/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Every page reads the chain from the browser, so the site is plain files.
  output: "export",
  // No ESLint config is checked in for this hackathon build; avoid the
  // interactive "install eslint?" prompt during `next build` in CI/non-TTY
  // environments by skipping the lint step there explicitly.
  eslint: {
    ignoreDuringBuilds: true,
  },
  // wagmi/connectors' barrel export (we only use `injected()` — see
  // lib/wagmi.ts) transitively pulls in Coinbase's `baseAccount` connector,
  // which pulls in @coinbase/cdp-sdk's optional x402-payment support, which
  // references `@x402/*` packages that aren't installed (and aren't needed —
  // this app never uses the Base Account / Coinbase Smart Wallet connector).
  // Aliasing them to `false` tells webpack to treat them as empty modules
  // instead of failing the build resolving code no path in this app reaches.
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@x402/core/client": false,
      "@x402/evm": false,
      "@x402/evm/exact/client": false,
      "@x402/evm/upto/client": false,
      "@x402/svm/exact/client": false,
    };
    return config;
  },
};

export default nextConfig;
