import { createClient, createServerClient } from '../../index'
import type { NulvlessServerClient } from '../../client'
import type { Authenticated } from '../../auth/types'
import { MemoryStorageAdapter } from '../../storage/adapters/memory'
import { failWith, mockFetch, reply } from '../../tests/support/fetch'
import type { RecordedRequest } from '../../tests/support/fetch'
import { expectRequest } from '../../tests/support/requests'
import type { ExpectedRequest } from '../../tests/support/requests'
import { jwt } from '../../tests/support/tokens'
import { StorageRules } from '..'

type Call = (client: NulvlessServerClient) => Promise<unknown>

const url = 'https://app.nulvless.co'
const id = '6b1c2b9e-4d4f-4b8a-9b51-6a1f3c2d7e10'

function server(): NulvlessServerClient {
  return createServerClient(url, 'sk_test')
}

function header(request: RecordedRequest, name: string): string | undefined {
  return Object.entries(request.headers).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1]
}

const access = {
  bucket_rules: [{ bucket: 'u-{userId}-*', audience: 'users' as const, actions: ['write' as const] }],
  user_buckets: { quota: 1024, rules: [StorageRules.ownBucket()] },
}

const session = { id, bucket: 'videos', path: 'intro.mp4', size: 10, part_size: 4, part_count: 3, expires_at: '' }

describe('storage', () => {
  it.each<[string, Call, ExpectedRequest]>([
    ['buckets.create', c => c.storage.buckets.create({ id: 'docs', versioning: 'enabled', revision_limit: null }), {
      method: 'POST', path: '/buckets', body: { id: 'docs', versioning: 'enabled', revision_limit: null },
    }],
    ['buckets.list', c => c.storage.buckets.list(), { method: 'GET', path: '/buckets' }],
    ['buckets.get', c => c.storage.buckets.get('docs'), { method: 'GET', path: '/buckets/docs' }],
    ['buckets.update', c => c.storage.buckets.update('docs', { quota: 10 }), {
      method: 'PATCH', path: '/buckets/docs', body: { quota: 10 },
    }],
    ['buckets.delete', c => c.storage.buckets.delete('docs'), { method: 'DELETE', path: '/buckets/docs' }],
    ['buckets.empty', c => c.storage.buckets.empty('docs'), { method: 'POST', path: '/buckets/docs/empty' }],
    ['bucketAccess.get', c => c.storage.bucketAccess.get(), { method: 'GET', path: '/settings/buckets' }],
    ['bucketAccess.set', c => c.storage.bucketAccess.set(access), { method: 'PUT', path: '/settings/buckets', body: access }],
    ['s3.connection', c => c.storage.s3.connection(), { method: 'GET', path: '/settings/s3' }],
    ['s3.credentials.create', c => c.storage.s3.credentials.create('backup'), {
      method: 'POST', path: '/settings/s3/credentials', body: { description: 'backup' },
    }],
    ['s3.credentials.create without description', c => c.storage.s3.credentials.create(), {
      method: 'POST', path: '/settings/s3/credentials', body: {},
    }],
    ['s3.credentials.list', c => c.storage.s3.credentials.list(), { method: 'GET', path: '/settings/s3/credentials' }],
    ['s3.credentials.revoke', c => c.storage.s3.credentials.revoke(id), {
      method: 'DELETE', path: `/settings/s3/credentials/${id}`,
    }],
    ['files.info', c => c.storage.bucket('docs').info('a b/ç.pdf'), {
      method: 'GET', path: '/buckets/docs/metadata/a%20b/%C3%A7.pdf',
    }],
    ['files.list', c => c.storage.bucket('docs').list({ prefix: 'r/', folders: true, limit: 10, cursor: 'x' }), {
      method: 'GET', path: '/buckets/docs/files', query: { prefix: 'r/', folders: 'true', limit: '10', cursor: 'x' },
    }],
    ['files.list sorted search', c => c.storage.bucket('docs').list({ search: 'q', sort: 'size', order: 'desc' }), {
      method: 'GET', path: '/buckets/docs/files', query: { search: 'q', sort: 'size', order: 'desc' },
    }],
    ['files.list without filters', c => c.storage.bucket('docs').list(), { method: 'GET', path: '/buckets/docs/files' }],
    ['files.delete', c => c.storage.bucket('docs').delete('a.txt'), { method: 'DELETE', path: '/buckets/docs/files/a.txt' }],
    ['files.deleteMany', c => c.storage.bucket('docs').deleteMany(['a.txt', 'r/b c.txt']), {
      method: 'POST', path: '/buckets/docs/delete', body: { paths: ['a.txt', 'r/b c.txt'] },
    }],
    ['files.revisions', c => c.storage.bucket('docs').revisions('a.txt'), {
      method: 'GET', path: '/buckets/docs/revisions/a.txt',
    }],
    ['files.restore', c => c.storage.bucket('docs').restore('a.txt', id), {
      method: 'POST', path: '/buckets/docs/restore', body: { path: 'a.txt', revision_id: id },
    }],
    ['files.move', c => c.storage.bucket('docs').move('a.txt', 'b.txt', { overwrite: true }), {
      method: 'POST', path: '/buckets/docs/move', body: { from: 'a.txt', to: 'b.txt', overwrite: true },
    }],
    ['files.copy', c => c.storage.bucket('docs').copy('a.txt', 'b.txt'), {
      method: 'POST', path: '/buckets/docs/copy', body: { from: 'a.txt', to: 'b.txt' },
    }],
    ['files.createSignedUrl', c => c.storage.bucket('docs').createSignedUrl('r/a.txt', 60, { pin_revision: true }), {
      method: 'POST', path: '/buckets/docs/sign/r/a.txt', body: { expires_in: 60, pin_revision: true },
    }],
    ['files.createSignedUrl following the file', c => c.storage.bucket('docs').createSignedUrl('a.txt', 60), {
      method: 'POST', path: '/buckets/docs/sign/a.txt', body: { expires_in: 60 },
    }],
    ['files.createSignedUploadUrl', c => c.storage.bucket('docs').createSignedUploadUrl('r/a.txt', { overwrite: true }), {
      method: 'POST', path: '/buckets/docs/upload/sign/r/a.txt', body: { overwrite: true },
    }],
    ['files.createSignedUploadUrl without overwrite', c => c.storage.bucket('docs').createSignedUploadUrl('a.txt'), {
      method: 'POST', path: '/buckets/docs/upload/sign/a.txt', body: {},
    }],
    ['deleted.list', c => c.storage.bucket('docs').deleted.list({ prefix: 'r/', before: 'x', limit: 2 }), {
      method: 'GET', path: '/buckets/docs/deleted', query: { prefix: 'r/', before: 'x', limit: '2' },
    }],
    ['deleted.list without filters', c => c.storage.bucket('docs').deleted.list(), {
      method: 'GET', path: '/buckets/docs/deleted',
    }],
    ['deleted.get', c => c.storage.bucket('docs').deleted.get(id), { method: 'GET', path: `/buckets/docs/deleted/${id}` }],
    ['deleted.restore', c => c.storage.bucket('docs').deleted.restore(id), {
      method: 'POST', path: `/buckets/docs/deleted/${id}/restore`, body: {},
    }],
    ['deleted.restore a revision', c => c.storage.bucket('docs').deleted.restore(id, 'rev'), {
      method: 'POST', path: `/buckets/docs/deleted/${id}/restore`, body: { revision_id: 'rev' },
    }],
    ['deleted.purge', c => c.storage.bucket('docs').deleted.purge(id), {
      method: 'DELETE', path: `/buckets/docs/deleted/${id}`,
    }],
    ['uploads.abort', c => c.storage.uploads.abort(id), { method: 'DELETE', path: `/upload-sessions/${id}` }],
  ])('%s', async (_, call, expected) => {
    const { lastRequest } = mockFetch(reply({ body: {} }))

    await call(server())

    expectRequest(lastRequest(), '/storage', { ...expected, bearer: false })
  })

  describe('uploads', () => {
    it('sends the bytes with the file settings as headers', async () => {
      const { lastRequest } = mockFetch(reply({ status: 201, body: { path: 'a.json' } }))
      const body = new Blob(['{"a":1}'], { type: 'application/json' })

      const { data } = await server().storage.bucket('docs').upload('a.json', body, {
        metadata: { title: 'Relatório' },
        cache_control: 'max-age=60',
        content_encoding: 'gzip',
        if_match: '"rev"',
        overwrite: true,
      })
      const request = lastRequest()

      expect(data).toEqual({ path: 'a.json' })
      expect(request.method).toBe('PUT')
      expect(request.url.pathname).toBe('/storage/buckets/docs/files/a.json')
      expect(request.url.searchParams.get('overwrite')).toBe('true')
      expect(request.body).toBe(body)
      expect(header(request, 'content-type')).toBe('application/json')
      expect(header(request, 'x-file-cache-control')).toBe('max-age=60')
      expect(header(request, 'x-file-content-encoding')).toBe('gzip')
      expect(header(request, 'if-match')).toBe('"rev"')
      expect(JSON.parse(Buffer.from(header(request, 'x-file-metadata') ?? '', 'base64').toString('utf8'))).toEqual({
        title: 'Relatório',
      })
    })

    it('uploads through a signed upload URL when given its token', async () => {
      const { lastRequest } = mockFetch(reply({ status: 201, body: { path: 'in/a b.pdf' } }))

      const { data } = await server().storage.bucket('docs').upload('in/a b.pdf', 'pdf', {
        token: 'h.p.s',
        overwrite: true,
        if_match: '"rev"',
        cache_control: 'max-age=60',
      })
      const request = lastRequest()

      expect(data).toEqual({ path: 'in/a b.pdf' })
      expect(request.method).toBe('PUT')
      expect(request.url.pathname).toBe('/storage/buckets/docs/upload/sign/in/a%20b.pdf')
      expect(Object.fromEntries(request.url.searchParams)).toEqual({ token: 'h.p.s' })
      expect(header(request, 'if-match')).toBeUndefined()
      expect(header(request, 'x-file-cache-control')).toBe('max-age=60')
    })

    it('declares raw bytes as octet-stream unless told otherwise', async () => {
      const { requests } = mockFetch(reply({ body: {} }), reply({ body: {} }))

      await server().storage.bucket('docs').upload('a.bin', new Uint8Array([1, 2]))
      await server().storage.bucket('docs').upload('a.txt', 'text', { content_type: 'text/plain' })

      expect(header(requests[0]!, 'content-type')).toBe('application/octet-stream')
      expect(requests[0]!.url.search).toBe('')
      expect(header(requests[1]!, 'content-type')).toBe('text/plain')
    })

    it('sends large files in parts, retrying the ones that fail', async () => {
      const { requests } = mockFetch(
        reply({ status: 201, body: session }),
        reply({ status: 204, contentType: null }),
        failWith(503, 'storage_unavailable'),
        reply({ status: 204, contentType: null }),
        reply({ status: 204, contentType: null }),
        reply({ status: 201, body: { path: 'intro.mp4' } }),
      )
      const progress: number[] = []
      const sessions: string[] = []

      const { data, error } = await server().storage.bucket('videos').uploadLarge(
        'intro.mp4',
        new Blob(['0123456789'], { type: 'video/mp4' }),
        {
          concurrency: 1,
          onProgress: ({ uploaded }) => progress.push(uploaded),
          onSession: started => sessions.push(started.id),
        },
      )

      expect(error).toBeNull()
      expect(data).toEqual({ path: 'intro.mp4' })
      expect(sessions).toEqual([id])
      expect(progress).toEqual([0, 4, 8, 10])
      expect(requests[0]!.body).toEqual({ bucket: 'videos', path: 'intro.mp4', size: 10, content_type: 'video/mp4' })
      expect(requests.slice(1, 5).map(request => request.url.pathname)).toEqual([
        `/storage/upload-sessions/${id}/parts/1`,
        `/storage/upload-sessions/${id}/parts/2`,
        `/storage/upload-sessions/${id}/parts/2`,
        `/storage/upload-sessions/${id}/parts/3`,
      ])
      expect((requests[4]!.body as Blob).size).toBe(2)
      expect(requests[5]!.url.pathname).toBe(`/storage/upload-sessions/${id}/complete`)
    })

    it('resumes a session by sending only the missing parts', async () => {
      const { requests } = mockFetch(
        reply({ body: { ...session, uploaded_parts: [{ part_number: 1, size: 4 }, { part_number: 3, size: 2 }] } }),
        reply({ status: 204, contentType: null }),
        reply({ status: 201, body: { path: 'intro.mp4' } }),
      )

      const { error } = await server().storage.bucket('videos').uploadLarge('intro.mp4', new Blob(['0123456789']), {
        sessionId: id,
        token: 'signed',
      })

      expect(error).toBeNull()
      expect(requests.map(request => `${request.method} ${request.url.pathname}`)).toEqual([
        `GET /storage/upload-sessions/${id}`,
        `PUT /storage/upload-sessions/${id}/parts/2`,
        `POST /storage/upload-sessions/${id}/complete`,
      ])
      expect(requests.every(request => header(request, 'x-upload-token') === 'signed')).toBe(true)
    })

    it('stops at a part that keeps failing and keeps the session', async () => {
      const { requests } = mockFetch(
        reply({ status: 201, body: session }),
        failWith(400, 'invalid_part_size'),
      )

      const { error } = await server().storage.bucket('videos').uploadLarge('intro.mp4', new Blob(['0123456789']), {
        concurrency: 1,
        metadata: { a: 1 },
        cache_control: 'no-cache',
        if_match: '*',
        overwrite: true,
      })

      expect(error?.code).toBe('invalid_part_size')
      expect(requests).toHaveLength(2)
      expect(requests[0]!.body).toEqual({
        bucket: 'videos',
        path: 'intro.mp4',
        size: 10,
        cache_control: 'no-cache',
        metadata: { a: 1 },
        if_match: '*',
        overwrite: true,
      })
    })

    it('gives up on a part after its attempts', async () => {
      const { requests } = mockFetch(
        reply({ status: 201, body: session }),
        failWith(503, 'storage_unavailable'),
        failWith(503, 'storage_unavailable'),
      )

      const { error } = await server().storage.bucket('videos').uploadLarge('intro.mp4', new Blob(['0123456789']), {
        concurrency: 1,
        attempts: 2,
      })

      expect(error?.code).toBe('storage_unavailable')
      expect(requests).toHaveLength(3)
    })

    it('refuses to resume a session with another file', async () => {
      mockFetch(reply({ body: { ...session, uploaded_parts: [] } }))

      const { error } = await server().storage.bucket('videos').uploadLarge('other.mp4', new Blob(['0123456789']), {
        sessionId: id,
      })

      expect(error?.code).toBe('upload_session_mismatch')
    })

    it('reports a session that could not start', async () => {
      mockFetch(failWith(413, 'file_too_large'))

      const { error } = await server().storage.bucket('videos').uploadLarge('intro.mp4', new Blob(['0']))

      expect(error?.code).toBe('file_too_large')
    })
  })

  describe('downloads', () => {
    it('reads the file as a Blob', async () => {
      const { lastRequest } = mockFetch(new Response('hello', { headers: { 'content-type': 'text/plain' } }))

      const { data } = await server().storage.bucket('docs').download('a.txt', { revision: 'rev' })

      expect(await data?.text()).toBe('hello')
      expect(lastRequest().url.searchParams.get('revision')).toBe('rev')
    })

    it('reads errors as JSON', async () => {
      mockFetch(failWith(404, 'file_not_found'))

      const { error } = await server().storage.bucket('docs').download('missing.txt')

      expect(error?.code).toBe('file_not_found')
    })
  })

  describe('addresses', () => {
    it('builds file and image addresses without a request', () => {
      const files = server().storage.bucket('public')

      expect(files.url('logos/a b.png')).toBe(`${url}/storage/buckets/public/files/logos/a%20b.png`)
      expect(files.url('a.pdf', { download: 'report.pdf', revision: 'rev' })).toBe(
        `${url}/storage/buckets/public/files/a.pdf?revision=rev&download=report.pdf`,
      )
      expect(files.url('a.pdf', { download: false })).toBe(`${url}/storage/buckets/public/files/a.pdf`)
      expect(files.imageUrl('team/ana.jpg', { width: 200, fit: 'cover', quality: 'auto' })).toBe(
        `${url}/storage/buckets/public/images/team/ana.jpg?width=200&fit=cover&quality=auto`,
      )
      expect(files.imageUrl('team/ana.jpg')).toBe(`${url}/storage/buckets/public/images/team/ana.jpg`)
    })

    it('prefixes the relative signed URLs returned by Storage with this client', async () => {
      const downloadSigned = {
        path: 'a b.pdf',
        token: 'h.p.s',
        url: '/buckets/docs/sign/a%20b.pdf?token=h.p.s',
        expires_at: '2026-12-07T00:00:00.000Z',
      }
      const uploadSigned = {
        path: 'a b.pdf',
        token: 'h.p.s',
        url: '/buckets/docs/upload/sign/a%20b.pdf?token=h.p.s',
        expires_at: '2026-12-07T00:00:00.000Z',
      }

      mockFetch(reply({ status: 201, body: downloadSigned }), reply({ status: 201, body: uploadSigned }))

      const files = server().storage.bucket('docs')
      const download = await files.createSignedUrl('a b.pdf', 60, { download: 'copy.pdf' })
      const upload = await files.createSignedUploadUrl('a b.pdf')

      expect(download.data).toEqual({
        ...downloadSigned,
        url: `${url}/storage/buckets/docs/sign/a%20b.pdf?token=h.p.s&download=copy.pdf`,
      })
      expect(upload.data).toEqual({
        ...uploadSigned,
        url: `${url}/storage/buckets/docs/upload/sign/a%20b.pdf?token=h.p.s`,
      })
    })

    it('passes the error on when signing fails', async () => {
      mockFetch(reply({ status: 404, body: { code: 'file_not_found', message: 'No file.' } }))

      const { data, error } = await server().storage.bucket('docs').createSignedUrl('missing.pdf', 60)

      expect(data).toBeNull()
      expect(error?.code).toBe('file_not_found')
    })
  })

  describe('browser', () => {
    function signedIn(): Authenticated {
      return {
        access_token: jwt({ sub: 'user-1' }),
        refresh_token: 'refresh',
        expires_in: 3600,
        token_type: 'bearer',
        user: { id: 'user-1' },
      }
    }

    it('sends the user token when there is a session', async () => {
      const client = createClient(url, 'pk_test', { storage: new MemoryStorageAdapter(), autoRefresh: false })

      await client.auth.set(signedIn())

      const { lastRequest } = mockFetch(reply({ body: { files: [], folders: [], next: null } }))

      await client.storage.bucket('avatars').list()

      expect(header(lastRequest(), 'authorization')).toBe(`Bearer ${signedIn().access_token}`)
      expect(header(lastRequest(), 'x-platform-key')).toBe('pk_test')
      client.auth.dispose()
    })

    it('lets a signed-in user manage the buckets the rules allow', async () => {
      const client = createClient(url, 'pk_test', { storage: new MemoryStorageAdapter(), autoRefresh: false })

      await client.auth.set(signedIn())

      const { lastRequest } = mockFetch(reply({ status: 201, body: { id: 'u-user-1-photos', owner_id: 'user-1' } }))

      const { data } = await client.storage.buckets.create({ id: 'u-user-1-photos', allowed_content_types: ['image/*'] })

      expect(data?.owner_id).toBe('user-1')
      expect(lastRequest().url.pathname).toBe('/storage/buckets')
      expect(lastRequest().body).toEqual({ id: 'u-user-1-photos', allowed_content_types: ['image/*'] })
      expect(header(lastRequest(), 'authorization')).toBe(`Bearer ${signedIn().access_token}`)
      client.auth.dispose()
    })

    it('reads without a token when nobody is signed in', async () => {
      const client = createClient(url, 'pk_test', { storage: new MemoryStorageAdapter(), autoRefresh: false })
      const { lastRequest } = mockFetch(reply({ body: {} }))

      const { error } = await client.storage.bucket('public').info('logo.png')

      expect(error).toBeNull()
      expect(header(lastRequest(), 'authorization')).toBeUndefined()
      client.auth.dispose()
    })

    it('keeps an Authorization header given by the caller', async () => {
      const { lastRequest } = mockFetch(reply({ body: {} }))

      await server().storage.bucket('docs').info('a.txt', { headers: { Authorization: 'Bearer user' } })

      expect(header(lastRequest(), 'authorization')).toBe('Bearer user')
    })
  })

  describe('rules', () => {
    it('builds the common rules', () => {
      expect(StorageRules.publicRead()).toEqual({ path: '**', audience: 'anyone', actions: ['read'] })
      expect(StorageRules.publicRead('public/**').path).toBe('public/**')
      expect(StorageRules.ownFolder('users')).toEqual({
        path: 'users/{userId}/**',
        audience: 'users',
        actions: ['read', 'write', 'delete'],
      })
      expect(StorageRules.ownBucket()).toEqual({
        path: '**',
        audience: 'users',
        actions: ['read', 'write', 'delete'],
        when: { 'bucket.owner': '{userId}' },
      })
      expect(StorageRules.bucketsOfOwner()).toEqual({
        bucket: '*',
        audience: 'users',
        actions: ['read', 'write', 'delete'],
        when: { 'bucket.owner': '{userId}' },
      })
    })
  })
})
