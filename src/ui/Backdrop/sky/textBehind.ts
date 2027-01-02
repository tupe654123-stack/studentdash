// Is there text in front of the moon right now? The moon is as bright as the text, so text on it cannot be read.

/** The moon fades a little before text reaches it, in pixels. */
const GAP = 6

type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

const meet = (a: Box, b: Box): boolean => a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP

/** Looks at the words themselves: a row is as wide as the screen, but most of it is empty. */
export function isTextOver(box: Box, root: Node): boolean {
  if (box.left === box.right) return false // the moon is not there
  const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (words.nextNode()) {
    range.selectNodeContents(words.currentNode)
    for (const line of range.getClientRects()) if (meet(line, box)) return true
  }
  return false
}

/** Calls `check` at most once a frame, whenever what is on the screen may have moved. Returns how to stop. */
export function watchScreen(root: HTMLElement, check: () => void): () => void {
  let waiting = 0
  const soon = (): void => {
    waiting ||= requestAnimationFrame(() => {
      waiting = 0
      check()
    })
  }
  const changes = new MutationObserver(soon)
  changes.observe(root, { childList: true, subtree: true, characterData: true })
  const moves = ['animationend', 'transitionend'] as const
  for (const name of moves) root.addEventListener(name, soon)
  window.addEventListener('scroll', soon, { passive: true })
  window.addEventListener('resize', soon)
  soon()
  return () => {
    cancelAnimationFrame(waiting)
    changes.disconnect()
    for (const name of moves) root.removeEventListener(name, soon)
    window.removeEventListener('scroll', soon)
    window.removeEventListener('resize', soon)
  }
}
