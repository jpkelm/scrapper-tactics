import './ui/style.css'

const root = document.querySelector<HTMLElement>('#app')!
// Loaded separately so that a mistake in the card files shows its message instead of a blank page.
import('./ui/app').then(m => m.start(root)).catch((e: Error) => {
  const box = document.createElement('pre')
  box.className = 'fatal'
  box.textContent = `The game could not start.\n\n${e.message}`
  root.replaceChildren(box)
})
