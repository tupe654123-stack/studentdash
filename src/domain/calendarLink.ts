// Which calendar links the app and its server accept: only the college's own site. This keeps the server from being used to
// fetch any address on the internet. To support another college, add its domain here.
const COLLEGE_DOMAINS: readonly string[] = ['ono.ac.il']
const MAX_LINK_CHARS = 2000

/** The link in the form that is fetched (always https), or undefined when it is not a link to the college's site. */
export function normalizeCalendarLink(text: string): string | undefined {
  const trimmed = text.trim()
  if (trimmed.length > MAX_LINK_CHARS) return undefined
  let url: URL
  try {
    url = new URL(trimmed.replace(/^(?:webcal|http):\/\//i, 'https://'))
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return undefined
  const host = url.hostname.toLowerCase()
  return COLLEGE_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`)) ? url.href : undefined
}
