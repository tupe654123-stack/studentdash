/** Stars as they are: many faint ones and a few bright ones, fewer near the horizon. The same `seed` gives the same stars. */
export function drawStars(canvas: HTMLCanvasElement, seed: number): void {
  const ink = canvas.getContext('2d')
  if (!ink) return
  let state = seed
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 150; n++) {
    const bright = random() ** 5
    const x = random() * canvas.width
    const y = random() ** 1.35 * canvas.height
    ink.globalAlpha = (0.3 + 0.7 * bright) * (1 - (y / canvas.height) ** 2)
    ink.fillStyle = random() < 0.3 ? '#ffe9d2' : '#dfe9ff'
    ink.beginPath()
    ink.arc(x, y, 0.7 + 1.1 * bright, 0, 2 * Math.PI)
    ink.fill()
  }
}
