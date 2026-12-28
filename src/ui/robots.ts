/** Draws the units: battered robots in their owner's paint, over bare metal and rust. */
const rivets = (...at: [number, number][]) => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".75" class="rivet"/>`).join('')
const art = (size: number, body: string) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`

/** A piston arm with a claw, on the left. */
const arm = '<rect x="4.2" y="14" width="4.4" height="8.5" rx="1" class="metal"/><path d="M4.2 17.2h4.4M4.2 19.4h4.4" class="seam"/><path d="M3.6 21.8h5.6l1 4.4-2.2-1.5H4.8l-2.2 1.5z" class="iron"/><circle cx="6.4" cy="13.4" r="3.5" class="rust"/><circle cx="6.4" cy="13.4" r="1.2" class="iron"/>'
/** A cannon in place of the right arm. */
const cannon = '<rect x="31.3" y="1.5" width="5.4" height="13" rx="1.3" class="metal"/><rect x="30.5" y="1.2" width="7" height="2.8" rx="1" class="iron"/><rect x="31.3" y="7" width="5.4" height="2.2" class="rust"/><rect x="29" y="11.5" width="9.6" height="12.5" rx="2.2" class="dark"/><path d="M34 24h4.6v-4.5c-2 .4-1.6 2-3 2.3s-1.7 1-1.6 2.2z" class="rust"/>' + rivets([36.5, 13.8])

export const mechArt = (armed: boolean) => art(40, `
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
  ${rivets([10.4, 10.4], [21, 10.1], [16, 26.4], [24.5, 26.4])}`)

export const workerArt = art(20, `
  <path d="M13.5 5V2.8l1-.8" class="wire thin"/><circle cx="14.7" cy="1.8" r=".9" class="rust"/>
  <path d="M4.5 9H2.6v3.2M15.5 9h1.9v3.2" class="wire"/><path d="M1.5 13.4l.4-1.6h1.5l.4 1.6M16.2 13.4l.4-1.6h1.5l.4 1.6" class="wire thin"/>
  <rect x="3" y="13.5" width="14" height="5" rx="2.5" class="iron"/><circle cx="5.7" cy="16" r="1.4" class="metal"/><circle cx="10" cy="16" r="1.4" class="metal"/><circle cx="14.3" cy="16" r="1.4" class="metal"/>
  <rect x="4" y="4.5" width="12" height="9.8" rx="1.8" class="paint"/>
  <path d="M4 10.5c1.2-.3 1.2 1 2 1.2s.6 1.3 1.5 2.6H5.8A1.8 1.8 0 0 1 4 12.5zM16 11.8c-.9.2-.8 1.1-1.5 1.4s-.4.7-.7 1.1h.4a1.8 1.8 0 0 0 1.8-1.8z" class="rust"/>
  <path d="M12.3 4.5h1.9A1.8 1.8 0 0 1 16 6.3v.9c-.9.1-1-.9-1.8-1s-1.2-.7-1.9-1.7z" class="rust deep"/>
  <rect x="5.7" y="6.5" width="8.6" height="4.2" rx="1.3" class="iron"/><circle cx="10" cy="8.6" r="1.5" class="eye"/><circle cx="10" cy="8.6" r=".55" class="iron"/>`)
