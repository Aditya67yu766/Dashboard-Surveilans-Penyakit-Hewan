/** @type {import('next').NextConfig} */
const nextConfig = {
  // Sembunyikan badge/indikator DevTools Next.js yang mengambang saat mode development.
  // Error compile/runtime tetap ditampilkan.
  devIndicators: false,
  poweredByHeader: false,
  compress: true,
};

export default nextConfig;
