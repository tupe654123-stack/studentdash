import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { loadAdminKey, saveAdminKey } from '../../data/adminApi'
import { memoryStorage } from '../../testing/memoryStorage'
import { renderScreen } from '../../testing/renderScreen'
import { AdminAccessCard } from './AdminAccessCard'

const now = new Date('2026-11-22T12:00:00')
const KEY = `uda_${'k'.repeat(43)}`

function setup(status = 200, storage = memoryStorage()) {
  const fetchImpl = vi.fn(async () => new Response('{}', { status }))
  renderScreen(<AdminAccessCard revealIndex={0} fetchImpl={fetchImpl as unknown as typeof fetch} storage={storage} />, { now })
  return { fetchImpl, storage }
}

async function enter(key = KEY) {
  await userEvent.click(screen.getByText('גישה למנהל'))
  await userEvent.type(screen.getByLabelText('קוד מנהל'), key)
  await userEvent.click(screen.getByRole('button', { name: 'כניסה' }))
}

describe('AdminAccessCard', () => {
  it('is a small closed section that asks for the admin code', () => {
    setup()
    expect(screen.getByText('גישה למנהל')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'מסך מנהל' })).not.toBeInTheDocument()
  })

  it('a right code saves the key on this device and shows the admin button', async () => {
    const { storage } = setup(200)
    await enter()
    expect(await screen.findByText('מצב מנהל פעיל')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'מסך מנהל' })).toHaveAttribute('href', '/admin')
    expect(loadAdminKey(storage)).toBe(KEY)
  })

  it('the typed code is never saved when the server says it is wrong', async () => {
    const { storage } = setup(401)
    await enter('uda_wrong')
    expect(await screen.findByText('הקוד לא נכון')).toBeInTheDocument()
    expect(loadAdminKey(storage)).toBeUndefined()
    expect(screen.queryByRole('link', { name: 'מסך מנהל' })).not.toBeInTheDocument()
  })

  it('says the admin area is not available when the server is not set up or unreachable', async () => {
    setup(404)
    await enter()
    expect(await screen.findByText(/ממשק המנהל לא זמין/)).toBeInTheDocument()
  })

  it('shows the admin button at once when this device already has the key, and can sign out', async () => {
    const storage = memoryStorage()
    saveAdminKey(KEY, storage)
    setup(200, storage)
    expect(screen.getByRole('link', { name: 'מסך מנהל' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'התנתקות ממנהל' }))
    expect(loadAdminKey(storage)).toBeUndefined()
    expect(screen.queryByRole('link', { name: 'מסך מנהל' })).not.toBeInTheDocument()
  })

  it('the code field hides what is typed', async () => {
    setup()
    expect(screen.getByLabelText('קוד מנהל')).toHaveAttribute('type', 'password')
  })
})
