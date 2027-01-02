import { afterEach, describe, expect, it, vi } from 'vitest'
import { isTextOver, watchScreen } from './textBehind'

// jsdom has no layout, so each text says where it is: "left top right bottom".
const placed = function (this: Range): DOMRect[] {
  const [left, top, right, bottom] = (this.startContainer.textContent ?? '').split(' ').map(Number)
  return [{ left, top, right, bottom } as DOMRect]
}

const page = (...texts: string[]): HTMLElement => {
  const main = document.createElement('main')
  main.innerHTML = texts.map((text) => `<p><span>${text}</span></p>`).join('')
  return main
}

const moon = { left: 59, top: 211, right: 101, bottom: 253 }

describe('isTextOver', () => {
  afterEach(() => {
    Reflect.deleteProperty(Range.prototype, 'getClientRects')
  })
  const over = (...texts: string[]): boolean => {
    Range.prototype.getClientRects = placed as unknown as Range['getClientRects']
    return isTextOver(moon, page(...texts))
  }

  it('finds the days left of the first assignment, as on an iPhone at 19:26', () => {
    expect(over('300 235 418 251', '22 244 90 263')).toBe(true)
  })

  it('leaves the moon bright when the words of the row are elsewhere', () => {
    expect(over('300 235 418 251', '22 308 98 327')).toBe(false)
    expect(over()).toBe(false)
  })

  it('has nothing to do when the moon is not there', () => {
    expect(isTextOver({ left: 0, top: 0, right: 0, bottom: 0 }, page('0 0 9 9'))).toBe(false)
  })
})

describe('watchScreen', () => {
  it('checks at once, after a scroll and after a change, and not after it is stopped', async () => {
    const check = vi.fn()
    const main = page('1 1 2 2')
    const stop = watchScreen(main, check)
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1))
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('scroll'))
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(2))
    main.append('more')
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(3))
    stop()
    window.dispatchEvent(new Event('scroll'))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(check).toHaveBeenCalledTimes(3)
  })
})
