import { describe, expect, test } from 'bun:test'
import { readReplayForm, writeReplayForm } from '../src/components/matches/upload/replay-form'

function replay(name: string, lastModified: number): File {
  return new File([Uint8Array.of(0x78, 0xda)], name, { lastModified })
}

describe('a batch of replays from the browser', () => {
  test('keeps when each file was last changed, in the order of the files', () => {
    const batch = readReplayForm(writeReplayForm([replay('a.replay', 1_795_032_000_000), replay('b.replay', 1000)]))

    expect(batch.files.map((file) => file.name)).toEqual(['a.replay', 'b.replay'])
    expect(batch.lastModifiedMs).toEqual([1_795_032_000_000, 1000])
  })

  test('from a page that does not send the times is only its files', () => {
    const form = new FormData()

    form.append('files', replay('a.replay', 1000))

    expect(readReplayForm(form)).toEqual({ files: [expect.any(File)] })
  })

  test.each([{ times: ['1000'] }, { times: ['1000', 'yesterday'] }, { times: ['1000', '2000', '3000'] }])(
    'leaves the times out when they do not fit the files: $times',
    ({ times }) => {
      const form = new FormData()

      form.append('files', replay('a.replay', 1000))
      form.append('files', replay('b.replay', 2000))

      for (const time of times) {
        form.append('lastModifiedMs', time)
      }

      expect(readReplayForm(form)).not.toHaveProperty('lastModifiedMs')
    },
  )
})
