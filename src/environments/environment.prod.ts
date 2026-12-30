export const environment = {
  production: true,
  // Same-origin: vercel.json proxies /api and /uploads to the Render backend,
  // because some Egyptian ISPs can't reach *.onrender.com directly.
  baseUrl: '',
  storefrontUrl: 'https://kaf-egypt.vercel.app',
  cloudinaryCloudName: 'dasex7ma4',
  cloudinaryUploadPreset: 'qdn0t04x',
  // Shared secret sent as `x-admin-key` to authorize admin-only backend endpoints.
  adminApiKey: 'kaf-admin-key-2026',
};
