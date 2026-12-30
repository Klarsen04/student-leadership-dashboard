/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  serverExternalPackages: ["@aikidosec/firewall"],
  poweredByHeader: false,
  // Metadata is static. Include it in the initial head for all clients.
  htmlLimitedBots: /.*/,
};
module.exports = nextConfig;
