const PAGES_API = 'https://focusflow-qzsg.onrender.com'
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

export function resolveApiUrl(configuredApi, hostname, origin) {
  const api = (configuredApi || (hostname === 'abisha-aryal.github.io' ? PAGES_API : '')).replace(/\/$/, '')
  if (!api) return ''
  const url = new URL(api, origin)
  if (loopbackHosts.has(hostname) && loopbackHosts.has(url.hostname)) url.hostname = hostname
  return url.toString().replace(/\/$/, '')
}
