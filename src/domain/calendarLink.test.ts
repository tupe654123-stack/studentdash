import { describe, expect, it } from 'vitest'
import { normalizeCalendarLink } from './calendarLink'

describe('normalizeCalendarLink', () => {
  it('accepts the college site and its subdomains, always as https', () => {
    expect(normalizeCalendarLink(' https://yedion.ono.ac.il/cal?x=1 ')).toBe('https://yedion.ono.ac.il/cal?x=1')
    expect(normalizeCalendarLink('webcal://yedion.ono.ac.il/a.ics')).toBe('https://yedion.ono.ac.il/a.ics')
    expect(normalizeCalendarLink('http://ono.ac.il/a.ics')).toBe('https://ono.ac.il/a.ics')
  })

  it.each([
    ['another site', 'https://example.com/a.ics'],
    ['a look-alike ending', 'https://evil-ono.ac.il/a.ics'],
    ['the college name as a subdomain of another site', 'https://ono.ac.il.example.com/a.ics'],
    ['the college name as a user name', 'https://ono.ac.il@example.com/a.ics'],
    ['a password in the link', 'https://user:pass@ono.ac.il/a.ics'],
    ['another port', 'https://ono.ac.il:8443/a.ics'],
    ['another protocol', 'file://ono.ac.il/a.ics'],
    ['no link', 'שלום'],
    ['nothing', ''],
    ['an endless link', `https://ono.ac.il/${'a'.repeat(2000)}`],
  ])('refuses %s', (_name, text) => {
    expect(normalizeCalendarLink(text)).toBeUndefined()
  })
})
