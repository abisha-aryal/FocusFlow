export function buildAssetSignature(document) {
  const script = document.querySelector('script[type="module"][src]')?.getAttribute('src') || ''
  const styles = [...document.querySelectorAll('link[rel="stylesheet"][href]')]
    .map((link) => link.getAttribute('href'))
  return [script, ...styles].join('\n')
}

export async function checkForNewBuild({ document, fetchLatestHtml, parseHtml, reload }) {
  const current = buildAssetSignature(document)
  if (!current) return false

  const response = await fetchLatestHtml()
  if (!response.ok) throw new Error(`Could not check for app updates (${response.status}).`)

  const latest = buildAssetSignature(parseHtml(await response.text()))
  if (!latest || latest === current) return false

  reload()
  return true
}
