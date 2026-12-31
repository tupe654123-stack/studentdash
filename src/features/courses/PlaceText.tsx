import type { Building } from '../../domain/types'

/** "כיתה 305 · בניין C", with whichever of the two is known. */
export function PlaceText({ room, building }: { room?: string; building?: Building }) {
  return (
    <>
      {room && (
        <>
          כיתה <bdi>{room}</bdi>
        </>
      )}
      {room && building && ' · '}
      {building && (
        <>
          בניין <bdi>{building}</bdi>
        </>
      )}
    </>
  )
}
