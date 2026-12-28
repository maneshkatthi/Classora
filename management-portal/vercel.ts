// The browser uses its own origin. Only the build configuration knows the API host.
const origin = process.env.CLASSORA_API_ORIGIN
if (!origin || !/^https:\/\/[a-z0-9][a-z0-9-]*\.onrender\.com$/.test(origin)) {
  throw new Error('Set CLASSORA_API_ORIGIN to the approved HTTPS Render service origin, without a path.')
}
if (process.env.VITE_API_BASE_URL && process.env.VITE_API_BASE_URL !== '/api/v1') {
  throw new Error('Use the same-origin /api/v1 route in Vercel builds.')
}

export const config = {
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [
    { source: '/api/v1/:path*', destination: origin + '/api/v1/:path*' },
    { source: '/(.*)', destination: '/index.html' },
  ],
}
