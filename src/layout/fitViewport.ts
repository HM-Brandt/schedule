export function fitViewport() {
  const meta = document.querySelector('meta[name="viewport"]')
  const vv = window.visualViewport
  if (!meta || !vv) return
  const width = Math.round(vv.width * vv.scale)
  if (Math.abs(document.documentElement.clientWidth - width) > 1) {
    meta.setAttribute('content', `width=${width}, initial-scale=1`)
  }
}

export function watchViewport() {
  fitViewport()
  window.addEventListener('resize', fitViewport)
}
