import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ListRow } from './ListRow'

describe('ListRow', () => {
  it('is not tappable by default, so it gets no press feedback', () => {
    render(
      <ul>
        <ListRow color="#6ea8ff">row</ListRow>
      </ul>,
    )
    expect(screen.getByText('row').closest('li')).not.toHaveClass('press')
  })

  it('gets press feedback only when it is marked pressable', () => {
    render(
      <ul>
        <ListRow color="#6ea8ff" pressable>
          row
        </ListRow>
      </ul>,
    )
    expect(screen.getByText('row').closest('li')).toHaveClass('press')
  })

  it('passes the course colour to the CSS as --c', () => {
    render(
      <ul>
        <ListRow color="#34d3a8">row</ListRow>
      </ul>,
    )
    expect(screen.getByText('row').closest('li')?.style.getPropertyValue('--c')).toBe('#34d3a8')
  })
})
