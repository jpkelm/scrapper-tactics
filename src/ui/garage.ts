/** Draws what the garages are made of: rusty corrugated walls, fenced lots, and the wreckage of lost sections. */

/** Repeatable scatter, so that a wall looks the same every time. */
const scatter = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const HEIGHT = 390
const picture = (width: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${HEIGHT}" width="${width}" height="${HEIGHT}" preserveAspectRatio="none">${body}</svg>`)}")`

/** Corrugated sheets, riveted together. The owner's paint goes over it in the stylesheet. */
function wall(width: number, seed: number): string {
  const next = scatter(seed), sheet = 100
  let svg = `<defs><linearGradient id="rib" x2="20" gradientUnits="userSpaceOnUse" spreadMethod="repeat"><stop stop-color="#5a544b"/><stop offset=".35" stop-color="#6d675d"/><stop offset=".7" stop-color="#4b463e"/><stop offset="1" stop-color="#403b34"/></linearGradient>
    <linearGradient id="run" x2="0" y2="1"><stop stop-color="#8a4c28" stop-opacity=".85"/><stop offset="1" stop-color="#8a4c28" stop-opacity="0"/></linearGradient>
    <filter id="grime" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="4" seed="${seed}"/><feColorMatrix values="0 0 0 0 .42 0 0 0 0 .22 0 0 0 0 .1 3 0 0 0 -1.35"/></filter></defs>
    <rect width="${width}" height="${HEIGHT}" fill="url(#rib)"/><rect width="${width}" height="${HEIGHT}" filter="url(#grime)"/>`
  for (let y = 0; y < HEIGHT; y += HEIGHT / 3) {
    for (let x = 0; x < width; x += sheet) {
      svg += `<rect x="${x}" y="${y}" width="${sheet}" height="${HEIGHT / 3}" fill="#000" opacity="${(next() * 0.22).toFixed(2)}"/>`
      for (let i = 0; i < 2; i++) svg += `<rect x="${(x + next() * 88).toFixed()}" y="${y + 6}" width="${(4 + next() * 9).toFixed()}" height="${(30 + next() * 85).toFixed()}" fill="url(#run)"/>`
      for (let i = 10; i < sheet; i += 20) svg += `<circle cx="${x + i}" cy="${y + 6}" r="2.4" fill="#26221d"/><circle cx="${x + i - 0.7}" cy="${y + 5.3}" r="1.2" fill="#a79f92"/>`
    }
    svg += `<path d="M0 ${y}H${width}" stroke="#1d1915" stroke-width="3"/>`
  }
  return picture(width, svg)
}

/** Bent sheets, girders and bricks on scorched ground. */
function rubble(width: number, seed: number): string {
  const next = scatter(seed), paint = ['#6b655b', '#4d4840', '#7d4a2c', '#5b3a26', '#3b3731']
  let svg = `<rect width="${width}" height="${HEIGHT}" fill="#1f1a15"/><ellipse cx="${width / 2}" cy="${HEIGHT / 2}" rx="${width * 0.47}" ry="170" fill="#0d0a08" opacity=".7"/>`
  const pieces = Math.round(width / 9)
  for (let i = 0; i < pieces; i++) {
    const x = (0.08 + next() * 0.84) * width, y = 45 + next() * 300, turn = Math.round(next() * 180), color = paint[Math.floor(next() * paint.length)], kind = next()
    const w = 35 + next() * 80, h = kind < 0.4 ? 10 : 22 + next() * 30
    svg += `<g transform="translate(${x.toFixed()} ${y.toFixed()}) rotate(${turn})"><rect x="${(-w / 2 + 4).toFixed()}" y="${(-h / 2 + 5).toFixed()}" width="${w.toFixed()}" height="${h.toFixed()}" fill="#000" opacity=".45"/>${kind < 0.4
      ? `<rect x="${(-w / 2).toFixed()}" y="-5" width="${w.toFixed()}" height="10" rx="2" fill="${color}"/>`
      : `<path d="M${(-w / 2).toFixed()} ${(-h / 2).toFixed()}l${(w * 0.6).toFixed()} -5 ${(w * 0.4).toFixed()} 9 -6 ${h.toFixed()} ${(-w * 0.5).toFixed()} -6 ${(-w * 0.5 + 6).toFixed()} 5z" fill="${color}"/><path d="M${(-w / 4).toFixed()} ${(-h / 2).toFixed()}v${h.toFixed()}M0 ${(-h / 2).toFixed()}v${h.toFixed()}M${(w / 4).toFixed()} ${(-h / 2).toFixed()}v${h.toFixed()}" stroke="#0005" stroke-width="4"/>`}</g>`
  }
  return picture(width, svg)
}

/** Makes the pictures available to the stylesheet. */
export function buildGarages() {
  const set = (name: string, value: string) => document.documentElement.style.setProperty(name, value)
  set('--wall-main', wall(600, 311))
  set('--wall-side', wall(300, 977))
  set('--rubble-main', rubble(600, 57))
  set('--rubble-side', rubble(300, 1213))
}
