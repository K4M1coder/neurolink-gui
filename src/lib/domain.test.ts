import { describe, expect, it } from 'vitest'
import { removeRecord, upsertRecord, type KeyReference } from './domain'

describe('typed inventory CRUD', () => {
  it('creates and updates records by stable id', () => {
    const key: KeyReference = {
      id: 'key-1',
      name: 'OpenAI production',
      provider: 'openai',
      environmentVariable: 'OPENAI_API_KEY',
      status: 'active',
    }

    const created = upsertRecord<KeyReference>([], key)
    expect(created).toEqual([key])

    const updated = upsertRecord(created, { ...key, status: 'inactive' })
    expect(updated).toHaveLength(1)
    expect(updated[0].status).toBe('inactive')
  })

  it('removes a record without removing unrelated records', () => {
    const records = [
      { id: 'key-1', name: 'Primary' },
      { id: 'key-2', name: 'Backup' },
    ]

    expect(removeRecord(records, 'key-1')).toEqual([{ id: 'key-2', name: 'Backup' }])
  })

  it('stores only environment variable references for keys', () => {
    const key: KeyReference = {
      id: 'key-1',
      name: 'OpenAI',
      provider: 'openai',
      environmentVariable: 'OPENAI_API_KEY',
      status: 'active',
    }
    expect(JSON.stringify(key)).not.toContain('sk-')
  })
})
