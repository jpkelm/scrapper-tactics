import type { Color } from './teams'

/** Draws the units: battered robots in their owner's paint, over bare metal and rust. Each color builds its own kind. */
const rivets = (...at: [number, number][]) => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".75" class="rivet"/>`).join('')
const art = (size: number, body: string) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`

/** A piston arm with a claw, on the left. */
const arm = '<rect x="4.2" y="14" width="4.4" height="8.5" rx="1" class="metal"/><path d="M4.2 17.2h4.4M4.2 19.4h4.4" class="seam"/><path d="M3.6 21.8h5.6l1 4.4-2.2-1.5H4.8l-2.2 1.5z" class="iron"/><circle cx="6.4" cy="13.4" r="3.5" class="rust"/><circle cx="6.4" cy="13.4" r="1.2" class="iron"/>'
/** A cannon in place of the right arm. */
const cannon = '<rect x="31.3" y="1.5" width="5.4" height="13" rx="1.3" class="metal"/><rect x="30.5" y="1.2" width="7" height="2.8" rx="1" class="iron"/><rect x="31.3" y="7" width="5.4" height="2.2" class="rust"/><rect x="29" y="11.5" width="9.6" height="12.5" rx="2.2" class="dark"/><path d="M34 24h4.6v-4.5c-2 .4-1.6 2-3 2.3s-1.7 1-1.6 2.2z" class="rust"/>' + rivets([36.5, 13.8])

const mirror = (part: string, width = 40) => `<g transform="matrix(-1 0 0 1 ${width} 0)">${part}</g>`

/** Blue: a boxy robot on two legs. */
const blueMech = (armed: boolean) => `
  <path d="M13 26h3.6v7H13zM23.4 26H27v7h-3.6z" class="metal"/><path d="M13 29h3.6M23.4 29H27" class="seam"/>
  <path d="M9.5 36v-2.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V36zM21.5 36v-2.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V36z" class="dark"/>
  ${armed ? '' : '<path d="M27 9.5V4.5l2-1.5" class="wire"/><circle cx="29.3" cy="2.7" r="1.4" class="rust"/>'}
  ${arm}${armed ? cannon : `<g transform="matrix(-1 0 0 1 40 0)">${arm}</g>`}
  <rect x="8.5" y="8.5" width="23" height="19.5" rx="2.8" class="paint"/>
  <path d="M8.5 21.5c1.8-.6 2 1.2 3.2 1.5s.8 1.8 2 2.2 1 1.5 1.3 2.8h-3.7a2.8 2.8 0 0 1-2.8-2.8z" class="rust"/>
  <path d="M31.5 19c-1.6.2-1.3 1.7-2.3 2.2s-.2 2-1.2 2.8.2 2.5-.8 4h1.5a2.8 2.8 0 0 0 2.8-2.8z" class="rust"/>
  <path d="M24.5 8.5h4.2a2.8 2.8 0 0 1 2.8 2.8v1.2c-1.2.3-1.5-1-2.6-1s-1-1.3-2.2-1.3-1.5-.7-2.2-1.7z" class="rust deep"/>
  <path d="M10.2 28v-2.5M29.7 28v-4" class="streak"/>
  <rect x="11.5" y="11.8" width="17" height="6.6" rx="1.8" class="iron"/>
  <circle cx="16.3" cy="15.1" r="2.1" class="eye"/><circle cx="23.7" cy="15.1" r="2.1" class="eye"/><circle cx="16.3" cy="15.1" r=".8" class="iron"/><circle cx="23.7" cy="15.1" r=".8" class="iron"/>
  ${rivets([10.4, 10.4], [21, 10.1], [16, 26.4], [24.5, 26.4])}`

/** Red: a heavy bruiser on tank tracks, with exhaust stacks and big fists. */
const track = '<rect x="4.5" y="28.5" width="13" height="8.5" rx="4.2" class="iron"/><path d="M8 28.6h6M8 36.9h6" class="wire thin"/><circle cx="8.6" cy="32.8" r="2.2" class="metal"/><circle cx="13.5" cy="32.8" r="2.2" class="metal"/><circle cx="8.6" cy="32.8" r=".7" class="rust"/><circle cx="13.5" cy="32.8" r=".7" class="rust"/>'
const stack = '<rect x="12" y="2.8" width="3.6" height="7" rx=".8" class="metal"/><rect x="11.4" y="2.2" width="4.8" height="2" rx=".8" class="rust"/>'
const fist = '<path d="M7.5 12.5L2.6 14.5v7h4.6z" class="dark"/><rect x=".8" y="20" width="7.4" height="6.8" rx="2" class="metal"/><path d="M3.2 22.8v4M5.7 22.8v4" class="seam"/><path d="M.8 21.5c1.5 0 1.5 1.6 3 1.7s2.5-1.3 4.4-1v-.4a2 2 0 0 0-2-1.8H2.8a2 2 0 0 0-2 1.5z" class="rust"/>'
const redMech = (armed: boolean) => `
  ${track}${mirror(track)}${stack}${armed ? '' : mirror(stack)}
  ${fist}${armed ? cannon : mirror(fist)}
  <path d="M6 13.5L10.5 8h19L34 13.5V23l-4.5 6.5h-19L6 23z" class="paint"/>
  <path d="M6 20c2 0 2 2 3.5 2.5s1 2.5 2.5 3 1.5 2 1.8 4h-3.3L6 23zM34 17c-1.8.3-1.4 2-2.6 2.6s-.2 2.4-1.5 3.2.4 3-.9 6.7h.5L34 23z" class="rust"/>
  <path d="M10 11.5h20l-2.6 6.3H12.6z" class="iron"/><path d="M13.3 13.4h5.5l-.8 2.4h-3.6zM26.7 13.4h-5.5l.8 2.4h3.6z" class="eye"/>
  <path d="M15 26v2.6M18.3 26v2.6M21.7 26v2.6M25 26v2.6" class="seam"/>${rivets([8, 14.5], [32, 14.5], [12.3, 9.6], [27.7, 9.6])}`
const redWorker = `
  <rect x="13" y="1.8" width="1.9" height="4.5" class="metal"/><rect x="12.5" y="1.3" width="2.9" height="1.3" rx=".5" class="rust"/>
  <rect x="2.5" y="12.6" width="15" height="5" rx="2.5" class="iron"/><circle cx="5.3" cy="15.1" r="1.3" class="metal"/><circle cx="10" cy="15.1" r="1.3" class="metal"/><circle cx="14.7" cy="15.1" r="1.3" class="metal"/>
  <path d="M3 8l2.6-3h8.8L17 8v5.5H3z" class="paint"/><path d="M3 10.5c1.2 0 1.3 1.3 2.3 1.5s.7 1 1 1.5H3zM17 9.5c-1 .2-.8 1.3-1.6 1.7s0 1.5-.5 2.3H17z" class="rust"/>
  <path d="M4.9 7h10.2l-1.3 3.3H6.2z" class="iron"/><path d="M6.7 7.9h2.8l-.4 1.4H7.3zM13.3 7.9h-2.8l.4 1.4h1.8z" class="eye"/>
  <path d="M1.2 14.2h17.6l.6 4.6H.6z" class="metal"/><path d="M.8 17.3h18.4l.2 1.5H.6z" class="rust"/><path d="M6 14.3v3M10 14.3v3M14 14.3v3" class="seam"/>`

/** Green: a scuttling bug with a domed shell, big eyes and pincers. */
const bugLegs = '<path d="M12 25L5.5 23.5 3.5 35.5M14 27.5L9.5 28.5 9 36" class="wire limb"/><circle cx="5.5" cy="23.5" r="1.5" class="rust"/><circle cx="9.5" cy="28.5" r="1.4" class="rust"/><path d="M1.8 36.5l1.7-2 1.9 2zM7.2 37l1.8-2 1.8 2z" class="iron"/>'
const pincer = '<path d="M10.5 19L5 17.5 5 12.5" class="wire limb"/><circle cx="5" cy="17.5" r="1.7" class="rust"/><path d="M5 13.5C1 12.5.6 7.5 3.3 5.2c-.4 2.4.3 3.6 1.7 4.5 1.4-.9 2.1-2.1 1.7-4.5C9.4 7.5 9 12.5 5 13.5z" class="metal"/>'
const feeler = '<path d="M16.5 9C16 5.5 14.5 4 12 3" class="wire"/><circle cx="11.7" cy="2.9" r="1.4" class="rust"/>'
const greenMech = (armed: boolean) => `
  ${bugLegs}${mirror(bugLegs)}${feeler}${armed ? '' : mirror(feeler)}${pincer}${armed ? cannon : mirror(pincer)}
  <path d="M16.5 28l-1.5 4.5 3.5-2.5zM23.5 28l1.5 4.5-3.5-2.5z" class="metal"/>
  <path d="M8 20C8 12 13 7.5 20 7.5S32 12 32 20s-4.5 10-12 10S8 28 8 20z" class="paint"/>
  <path d="M8.2 22c2-.5 2.2 1.3 3.5 1.6s1 2 2.4 2.5 1.2 1.8 1.5 3.2C11.5 28.3 8.9 26 8.2 22zM31.9 18c-1.7.3-1.3 2-2.5 2.5s0 2.3-1.3 3-.2 2.2-1.3 4.3c3.5-1.6 5.3-4.8 5.1-9.8z" class="rust"/>
  <path d="M20 7.5V11M10.2 23.5c2.5 2.6 5.8 3.9 9.8 3.9s7.3-1.3 9.8-3.9" class="seam"/>
  <circle cx="14.3" cy="14.3" r="4.3" class="iron"/><circle cx="25.7" cy="14.3" r="4.3" class="iron"/><circle cx="14.3" cy="14.3" r="3.1" class="eye"/><circle cx="25.7" cy="14.3" r="3.1" class="eye"/><circle cx="15.1" cy="14.9" r="1.2" class="iron"/><circle cx="24.9" cy="14.9" r="1.2" class="iron"/>${rivets([20, 13], [11, 20.5], [29, 20.5])}`
const bugSide = '<path d="M6 9L2.8 7.5 1.7 10.5M5.5 12L2 12.5 1.5 16M6.5 14.5L4 16.5 4 19" class="wire"/><path d="M8.5 5C8.3 3 7.5 2.2 6 1.7" class="wire thin"/><circle cx="5.9" cy="1.7" r=".8" class="rust"/>'
const greenWorker = `${bugSide}${mirror(bugSide, 20)}
  <path d="M4.3 11c0-4.5 2.4-6.8 5.7-6.8s5.7 2.3 5.7 6.8-2.4 6.8-5.7 6.8S4.3 15.5 4.3 11z" class="paint"/>
  <path d="M4.4 12.5c1.2-.2 1.2.9 2 1.1s.6 1.5 1.7 3.8C5.9 16.7 4.7 15 4.4 12.5zM15.7 11c-1 .1-.8 1.2-1.5 1.6s.1 1.7-1.2 4.2c1.9-1.2 2.8-3 2.7-5.8z" class="rust"/>
  <path d="M10 11.5v6.2" class="seam"/><circle cx="7.3" cy="8.5" r="2.3" class="iron"/><circle cx="12.7" cy="8.5" r="2.3" class="iron"/><circle cx="7.3" cy="8.5" r="1.6" class="eye"/><circle cx="12.7" cy="8.5" r="1.6" class="eye"/><circle cx="7.7" cy="8.8" r=".6" class="iron"/><circle cx="12.3" cy="8.8" r=".6" class="iron"/>`

/** Yellow: a one-eyed digger on wheels, with a warning light, hazard stripes and a bucket. */
const wheel = '<circle cx="11.5" cy="32.2" r="5.3" class="iron"/><circle cx="11.5" cy="32.2" r="2.9" class="metal"/><circle cx="11.5" cy="32.2" r="1.1" class="rust"/><path d="M11.5 27.3v1.4M11.5 35.7v1.4M6.6 32.2H8M15 32.2h1.4" class="wire thin"/>'
const bucket = '<path d="M10 17L4.8 11.5 4.5 19" class="wire limb"/><circle cx="4.8" cy="11.5" r="1.8" class="rust"/><path d="M1 18.5h7.3v3.5c0 2.7-1.6 4.5-4 4.5S1 24.7 1 22z" class="metal"/><path d="M1 24l-.2 3 1.7-1.2L4 28l1.5-2.2L7.2 27l.2-3c-1.5 2.7-4.9 2.7-6.4 0z" class="rust"/>'
const hook = '<path d="M30 17l5.5-6.5V20" class="wire limb"/><circle cx="35.5" cy="10.5" r="1.8" class="rust"/><path d="M35.5 19.5v2.5a2.3 2.3 0 1 1-2.4 2.3" class="wire"/>'
/** Slanted warning stripes across a strip. */
const stripes = (x: number, y: number, w: number, h: number, n: number) => Array.from({ length: n }, (_, i) => { const s = w / n; return `<path d="M${(x + i * s + s * 0.45).toFixed(2)} ${y}h${(s * 0.5).toFixed(2)}l${(-s * 0.45).toFixed(2)} ${h}h${(-s * 0.5).toFixed(2)}z" class="iron"/>` }).join('')
const yellowMech = (armed: boolean) => `
  <rect x="11" y="28" width="18" height="4" class="dark"/>${wheel}${mirror(wheel)}
  ${bucket}${armed ? cannon : hook}
  <path d="M16.5 6.5a3.5 3.5 0 0 1 7 0z" class="lamp"/><rect x="15" y="6" width="10" height="3" rx=".8" class="iron"/>
  <rect x="8.5" y="8.5" width="23" height="20.5" rx="6" class="paint"/>
  <path d="M8.5 17.5c1.7-.2 1.5 1.5 2.8 1.9s.4 2 1.5 2.5-.3 1.5.2 2.6H8.5zM31.5 14c-1.5.2-1.2 1.7-2.3 2.2s.2 2-1 2.7.5 2.3-.6 3.6h3.9z" class="rust"/>
  ${stripes(10, 25.3, 20, 2.7, 6)}<path d="M9 25.2h22M9.8 28.1h20.4" class="seam"/>
  <circle cx="20" cy="14" r="5" class="iron"/><circle cx="20" cy="14" r="3.7" class="eye"/><circle cx="20" cy="14" r="1.5" class="iron"/><circle cx="21.3" cy="12.7" r=".7" fill="#fff"/>${rivets([12.5, 11.5], [27.5, 11.5])}`
const yellowWorker = `
  <path d="M5 11L2.2 8.5 2 12.5M15 11l2.8-2.5.2 4" class="wire"/><path d="M.4 12.3h3.3v1.5a1.6 1.6 0 0 1-3.3 0z" class="metal"/><path d="M18 12.3v1.3a1.1 1.1 0 1 1-1.2 1.1" class="wire thin"/>
  <path d="M8 14.5l2 2 2-2z" class="dark"/><circle cx="10" cy="16.2" r="3.1" class="iron"/><circle cx="10" cy="16.2" r="1.5" class="metal"/><circle cx="10" cy="16.2" r=".5" class="rust"/>
  <rect x="4.5" y="5" width="11" height="9.3" rx="3" class="paint"/><path d="M4.5 9.5c1-.1 1 .9 1.7 1.1s.3 1.1.8 1.5H4.5zM15.5 8c-.9.1-.7 1-1.3 1.3s.1 1.2-.5 1.8h1.8z" class="rust"/>
  ${stripes(5.3, 12.1, 9.4, 1.5, 4)}
  <path d="M5 5.2a5 4 0 0 1 10 0z" class="lamp"/><path d="M3.6 5h12.8v1.2H3.6z" class="lamp"/><path d="M10 1.3v3.5" class="seam"/>
  <circle cx="10" cy="9.2" r="2.5" class="iron"/><circle cx="10" cy="9.2" r="1.7" class="eye"/><circle cx="10" cy="9.2" r=".6" class="iron"/>`

/** Blue: a square little crawler. */
const blueWorker = `
  <path d="M13.5 5V2.8l1-.8" class="wire thin"/><circle cx="14.7" cy="1.8" r=".9" class="rust"/>
  <path d="M4.5 9H2.6v3.2M15.5 9h1.9v3.2" class="wire"/><path d="M1.5 13.4l.4-1.6h1.5l.4 1.6M16.2 13.4l.4-1.6h1.5l.4 1.6" class="wire thin"/>
  <rect x="3" y="13.5" width="14" height="5" rx="2.5" class="iron"/><circle cx="5.7" cy="16" r="1.4" class="metal"/><circle cx="10" cy="16" r="1.4" class="metal"/><circle cx="14.3" cy="16" r="1.4" class="metal"/>
  <rect x="4" y="4.5" width="12" height="9.8" rx="1.8" class="paint"/>
  <path d="M4 10.5c1.2-.3 1.2 1 2 1.2s.6 1.3 1.5 2.6H5.8A1.8 1.8 0 0 1 4 12.5zM16 11.8c-.9.2-.8 1.1-1.5 1.4s-.4.7-.7 1.1h.4a1.8 1.8 0 0 0 1.8-1.8z" class="rust"/>
  <path d="M12.3 4.5h1.9A1.8 1.8 0 0 1 16 6.3v.9c-.9.1-1-.9-1.8-1s-1.2-.7-1.9-1.7z" class="rust deep"/>
  <rect x="5.7" y="6.5" width="8.6" height="4.2" rx="1.3" class="iron"/><circle cx="10" cy="8.6" r="1.5" class="eye"/><circle cx="10" cy="8.6" r=".55" class="iron"/>`

const MECHS: Record<Color, (armed: boolean) => string> = { blue: blueMech, red: redMech, green: greenMech, yellow: yellowMech }
const WORKERS: Record<Color, string> = { blue: blueWorker, red: redWorker, green: greenWorker, yellow: yellowWorker }
export const mechArt = (color: Color, armed: boolean) => art(40, MECHS[color](armed))
export const workerArt = (color: Color) => art(20, WORKERS[color])
