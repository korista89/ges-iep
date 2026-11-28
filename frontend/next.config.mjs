export default {
  async rewrites() {
    return process.env.VERCEL ? [] : [{
      source: '/api/:path*',
      destination: 'http://127.0.0.1:8001/api/:path*',
    }]
  },
}
