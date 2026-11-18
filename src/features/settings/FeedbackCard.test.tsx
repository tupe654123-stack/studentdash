import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderScreen } from '../../testing/renderScreen'
import { FeedbackCard } from './FeedbackCard'

const now = new Date('2026-11-22T12:00:00')

function setup(status = 200) {
  const fetchImpl = vi.fn(async () => new Response('{}', { status }))
  renderScreen(<FeedbackCard revealIndex={0} fetchImpl={fetchImpl as unknown as typeof fetch} />, { now })
  return { fetchImpl }
}

const send = () => userEvent.click(screen.getByRole('button', { name: 'שליחת משוב' }))

describe('FeedbackCard', () => {
  it('sends the message and the optional name to the server and thanks the user', async () => {
    const { fetchImpl } = setup()
    await userEvent.type(screen.getByLabelText('ההודעה'), 'המסך הראשי מעולה')
    await userEvent.type(screen.getByLabelText('השם שלך (לא חובה)'), 'דנה')
    await send()
    expect(await screen.findByText('תודה! ההודעה נשלחה')).toBeInTheDocument()
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/feedback')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ message: 'המסך הראשי מעולה', sender: 'דנה' })
    expect(screen.getByLabelText('ההודעה')).toHaveValue('')
  })

  it('does not send an empty message', async () => {
    const { fetchImpl } = setup()
    await send()
    expect(await screen.findByText('נא לכתוב משהו לפני השליחה')).toBeInTheDocument()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('says it could not send, and keeps the text so nothing is lost', async () => {
    setup(500)
    await userEvent.type(screen.getByLabelText('ההודעה'), 'חשוב לי');
    await send()
    expect(await screen.findByText(/לא הצלחנו לשלוח/)).toBeInTheDocument()
    expect(screen.getByLabelText('ההודעה')).toHaveValue('חשוב לי')
  })

  it('says so when too many messages were sent', async () => {
    setup(429)
    await userEvent.type(screen.getByLabelText('ההודעה'), 'עוד אחת')
    await send()
    expect(await screen.findByText(/הרבה הודעות/)).toBeInTheDocument()
  })

  it('limits the length of what can be typed to what the server accepts', () => {
    setup()
    expect(screen.getByLabelText('ההודעה')).toHaveAttribute('maxlength', '500')
    expect(screen.getByLabelText('השם שלך (לא חובה)')).toHaveAttribute('maxlength', '40')
  })
})
