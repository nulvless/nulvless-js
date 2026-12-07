import type { BinaryBody, HttpClient } from '../http'
import { filePath, route } from '../http'
import type { NulvlessError, NulvlessResult, RequestOptions } from '../types'
import type {
  Bucket,
  BucketAccess,
  BucketRule,
  BucketSettings,
  CreateBucketParams,
  CreatedS3Credential,
  CreateSignedUploadUrlParams,
  CreateSignedUrlParams,
  DeletedFiles,
  DeletedHistory,
  DeletedPage,
  DownloadParams,
  FilePage,
  FileRevision,
  ImageTransform,
  LargeUploadParams,
  ListDeletedParams,
  ListFilesParams,
  RelocateParams,
  S3Connection,
  S3Credential,
  SignedUrl,
  StartUploadSessionParams,
  StorageRule,
  StoredFile,
  UploadParams,
  UploadSession,
  UploadSessionStatus,
} from './types'

type TokenSource = () => Promise<string | null>

const DEFAULT_CONCURRENCY = 4
const DEFAULT_ATTEMPTS = 3

function base64Json(value: Record<string, unknown>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''

  for (const byte of bytes) binary += String.fromCharCode(byte)

  return btoa(binary)
}

function isRetryable(error: NulvlessError): boolean {
  return error.status_code === 0 || error.status_code === 408 || error.status_code >= 500
}

function downloadQueryOf(download: boolean | string | undefined): Record<string, string> {
  return download === undefined || download === false ? {} : { download: String(download) }
}

function signedUrlOf(
  baseUrl: string,
  url: string,
  query: Record<string, string> = {},
): string {
  const result = new URL(`${baseUrl}${url}`)

  for (const [key, queryValue] of Object.entries(query)) result.searchParams.set(key, queryValue)

  return result.toString()
}

function failure<T>(code: string, message: string, status_code = 400): NulvlessResult<T> {
  return { data: null, error: { code, message, status_code } }
}

abstract class StorageSubClient {
  constructor(
    protected readonly http: HttpClient,
    protected readonly getToken: TokenSource,
  ) {}

  protected async headers(
    options?: RequestOptions,
    extra?: Record<string, string>,
  ): Promise<Record<string, string>> {
    const token = this.http.hasAuthorization(options?.headers) ? null : await this.getToken()

    return {
      ...extra,
      ...options?.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }
  }
}

/**
 * Large uploads in parts: start a session, send its parts in any order and in
 * parallel, then complete it. `storage.bucket(name).uploadLarge` does all of it.
 */
export class UploadSessionsClient extends StorageSubClient {
  /**
   * Plans the parts of a file of `size` bytes.
   *
   * @example
   * const { data } = await nulvless.storage.uploads.start({ bucket: 'videos', path: 'intro.mp4', size: file.size })
   */
  async start(
    params: StartUploadSessionParams,
    token?: string,
    options?: RequestOptions,
  ): Promise<NulvlessResult<UploadSession>> {
    return this.http.post<UploadSession>('/upload-sessions', params, {
      ...options,
      headers: await this.headers(options, token ? { 'x-upload-token': token } : {}),
    })
  }

  /**
   * Reads a session and the parts it already received.
   */
  async status(id: string, token?: string, options?: RequestOptions): Promise<NulvlessResult<UploadSessionStatus>> {
    return this.http.get<UploadSessionStatus>(route`/upload-sessions/${id}`, {
      ...options,
      headers: await this.headers(options, token ? { 'x-upload-token': token } : {}),
    })
  }

  /**
   * Sends one part with exactly its planned size. Sending a part again replaces it.
   */
  async sendPart(
    id: string,
    partNumber: number,
    body: BinaryBody,
    token?: string,
    options?: RequestOptions,
  ): Promise<NulvlessResult<null>> {
    return this.http.sendBytes<null>('PUT', route`/upload-sessions/${id}/parts/${partNumber}`, body, {
      ...options,
      headers: await this.headers(options, token ? { 'x-upload-token': token } : {}),
    })
  }

  /**
   * Turns the uploaded parts into the file. The session ends either way.
   */
  async complete(id: string, token?: string, options?: RequestOptions): Promise<NulvlessResult<StoredFile>> {
    return this.http.post<StoredFile>(route`/upload-sessions/${id}/complete`, undefined, {
      ...options,
      headers: await this.headers(options, token ? { 'x-upload-token': token } : {}),
    })
  }

  /**
   * Cancels a session and drops its parts.
   */
  async abort(id: string, token?: string, options?: RequestOptions): Promise<NulvlessResult<null>> {
    return this.http.delete<null>(route`/upload-sessions/${id}`, {
      ...options,
      headers: await this.headers(options, token ? { 'x-upload-token': token } : {}),
    })
  }
}

/**
 * Files deleted while the bucket's versioning kept their revisions.
 */
export class DeletedFilesClient extends StorageSubClient {
  constructor(
    http: HttpClient,
    getToken: TokenSource,
    private readonly bucket: string,
  ) {
    super(http, getToken)
  }

  /**
   * Lists deleted files, newest first.
   */
  async list(params?: ListDeletedParams, options?: RequestOptions): Promise<NulvlessResult<DeletedPage>> {
    return this.http.get<DeletedPage>(route`/buckets/${this.bucket}/deleted`, {
      ...options,
      headers: await this.headers(options),
      query: {
        ...(params?.prefix !== undefined ? { prefix: params.prefix } : {}),
        ...(params?.before !== undefined ? { before: params.before } : {}),
        ...(params?.limit !== undefined ? { limit: params.limit } : {}),
      },
    })
  }

  /**
   * Reads a deleted file and the revisions kept for it.
   */
  async get(id: string, options?: RequestOptions): Promise<NulvlessResult<DeletedHistory>> {
    return this.http.get<DeletedHistory>(route`/buckets/${this.bucket}/deleted/${id}`, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Brings a deleted file back at its path, at its last revision or at `revisionId`.
   *
   * @example
   * await nulvless.storage.bucket('docs').deleted.restore(deleted.id)
   */
  async restore(id: string, revisionId?: string, options?: RequestOptions): Promise<NulvlessResult<StoredFile>> {
    return this.http.post<StoredFile>(
      route`/buckets/${this.bucket}/deleted/${id}/restore`,
      revisionId ? { revision_id: revisionId } : {},
      { ...options, headers: await this.headers(options) },
    )
  }

  /**
   * Removes a deleted file and its revisions for good.
   */
  async purge(id: string, options?: RequestOptions): Promise<NulvlessResult<null>> {
    return this.http.delete<null>(route`/buckets/${this.bucket}/deleted/${id}`, {
      ...options,
      headers: await this.headers(options),
    })
  }
}

/**
 * The files of one bucket. Get it with `nulvless.storage.bucket(name)`.
 *
 * Calls carry the signed-in user's token when there is one, so the bucket
 * rules decide what they may do; without a session only rules for `anyone`
 * apply. Server clients act with full access unless `options.headers`
 * forwards a user's `Authorization`.
 */
export class BucketClient extends StorageSubClient {
  readonly deleted: DeletedFilesClient

  constructor(
    http: HttpClient,
    getToken: TokenSource,
    private readonly baseUrl: string,
    private readonly bucket: string,
    private readonly uploads: UploadSessionsClient,
  ) {
    super(http, getToken)
    this.deleted = new DeletedFilesClient(http, getToken, bucket)
  }

  /**
   * Uploads a file in one request. Without `overwrite` or `if_match` the file must not exist yet.
   *
   * @example
   * const { data, error } = await nulvless.storage.bucket('avatars').upload(`users/${userId}/me.png`, file, {
   *   content_type: 'image/png',
   *   overwrite: true,
   * })
   */
  async upload(
    path: string,
    body: BinaryBody,
    params: UploadParams = {},
    options?: RequestOptions,
  ): Promise<NulvlessResult<StoredFile>> {
    const headers = await this.headers(options, {
      'Content-Type': params.content_type ?? (body instanceof Blob && body.type ? body.type : 'application/octet-stream'),
      ...(params.metadata ? { 'x-file-metadata': base64Json(params.metadata) } : {}),
      ...(params.cache_control ? { 'x-file-cache-control': params.cache_control } : {}),
      ...(params.content_encoding ? { 'x-file-content-encoding': params.content_encoding } : {}),
      ...(params.if_match && !params.token ? { 'If-Match': params.if_match } : {}),
    })

    if (params.token) {
      return this.http.sendBytes<StoredFile>('PUT', this.signedPath('upload/sign', path), body, {
        ...options,
        headers,
        query: { token: params.token },
      })
    }

    return this.http.sendBytes<StoredFile>('PUT', this.filesPath(path), body, {
      ...options,
      headers,
      ...(params.overwrite ? { query: { overwrite: true } } : {}),
    })
  }

  /**
   * Uploads a large file in parts, several at a time, retrying parts that fail.
   * A failed upload keeps its session: pass `sessionId` with the same file to send only what is missing.
   *
   * @example
   * const { data } = await nulvless.storage.bucket('videos').uploadLarge('intro.mp4', file, {
   *   onProgress: ({ uploaded, total }) => setProgress(uploaded / total),
   *   onSession: session => localStorage.setItem('intro-upload', session.id),
   * })
   */
  async uploadLarge(
    path: string,
    file: Blob,
    params: LargeUploadParams = {},
    options?: RequestOptions,
  ): Promise<NulvlessResult<StoredFile>> {
    const { token } = params
    const opened: NulvlessResult<UploadSession | UploadSessionStatus> = params.sessionId
      ? await this.uploads.status(params.sessionId, token, options)
      : await this.uploads.start(
          {
            bucket: this.bucket,
            path,
            size: file.size,
            ...(params.content_type ?? file.type ? { content_type: params.content_type ?? file.type } : {}),
            ...(params.cache_control ? { cache_control: params.cache_control } : {}),
            ...(params.metadata ? { metadata: params.metadata } : {}),
            ...(params.if_match ? { if_match: params.if_match } : {}),
            ...(params.overwrite ? { overwrite: true } : {}),
          },
          token,
          options,
        )

    if (opened.error) return opened

    const session = opened.data

    if (session.size !== file.size || session.bucket !== this.bucket || session.path !== path) {
      return failure('upload_session_mismatch', 'The session was started for another file.')
    }

    params.onSession?.(session)

    const received = 'uploaded_parts' in session ? session.uploaded_parts : []
    const done = new Set(received.map(part => part.part_number))
    const pending = Array.from({ length: session.part_count }, (_, index) => index + 1).filter(
      part => !done.has(part),
    )
    const state: { uploaded: number; failed: NulvlessError | null } = {
      uploaded: received.reduce((total, part) => total + part.size, 0),
      failed: null,
    }

    params.onProgress?.({ uploaded: state.uploaded, total: file.size })

    const sendNext = async (): Promise<void> => {
      for (let partNumber = pending.shift(); partNumber !== undefined && !state.failed; partNumber = pending.shift()) {
        const start = (partNumber - 1) * session.part_size
        const part = file.slice(start, start + session.part_size)
        const result = await this.sendWithRetries(session.id, partNumber, part, params, options)

        if (result.error) {
          state.failed = result.error
          return
        }

        state.uploaded += part.size
        params.onProgress?.({ uploaded: state.uploaded, total: file.size })
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(params.concurrency ?? DEFAULT_CONCURRENCY, pending.length) }, sendNext),
    )

    if (state.failed) return { data: null, error: state.failed }

    return this.uploads.complete(session.id, token, options)
  }

  /**
   * Downloads a file, or an earlier revision of it.
   *
   * @example
   * const { data: blob } = await nulvless.storage.bucket('docs').download('reports/2026.pdf')
   */
  async download(path: string, params?: DownloadParams, options?: RequestOptions): Promise<NulvlessResult<Blob>> {
    return this.http.getBlob(this.filesPath(path), {
      ...options,
      headers: await this.headers(options),
      ...(params?.revision ? { query: { revision: params.revision } } : {}),
    })
  }

  /**
   * Reads what is known about a file: size, type, revision, hashes and metadata.
   */
  async info(path: string, options?: RequestOptions): Promise<NulvlessResult<StoredFile>> {
    return this.http.get<StoredFile>(`${route`/buckets/${this.bucket}/metadata`}/${filePath(path)}`, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Lists files the caller can read. With `folders`, lists one level at a time.
   *
   * @example
   * const { data } = await nulvless.storage.bucket('docs').list({ prefix: 'reports/', folders: true })
   */
  async list(params?: ListFilesParams, options?: RequestOptions): Promise<NulvlessResult<FilePage>> {
    return this.http.get<FilePage>(route`/buckets/${this.bucket}/files`, {
      ...options,
      headers: await this.headers(options),
      query: {
        ...(params?.prefix !== undefined ? { prefix: params.prefix } : {}),
        ...(params?.folders !== undefined ? { folders: params.folders } : {}),
        ...(params?.search !== undefined ? { search: params.search } : {}),
        ...(params?.sort !== undefined ? { sort: params.sort } : {}),
        ...(params?.order !== undefined ? { order: params.order } : {}),
        ...(params?.cursor !== undefined ? { cursor: params.cursor } : {}),
        ...(params?.limit !== undefined ? { limit: params.limit } : {}),
      },
    })
  }

  /**
   * Deletes a file. With versioning on, its revisions are kept as a deleted file.
   */
  async delete(path: string, params?: { if_match?: string }, options?: RequestOptions): Promise<NulvlessResult<null>> {
    return this.http.delete<null>(this.filesPath(path), {
      ...options,
      headers: await this.headers(options, params?.if_match ? { 'If-Match': params.if_match } : {}),
    })
  }

  /**
   * Deletes many files at once, each as `delete` would. A path that fails is reported in `errors`
   * and the others go on. The tenant limit, 1000 at most, caps how many paths one call takes.
   *
   * @example
   * const { data } = await nulvless.storage.bucket('avatars').deleteMany(['a.png', 'b.png'])
   * data?.errors.forEach(failure => console.warn(failure.path, failure.code))
   */
  async deleteMany(paths: string[], options?: RequestOptions): Promise<NulvlessResult<DeletedFiles>> {
    return this.http.post<DeletedFiles>(route`/buckets/${this.bucket}/delete`, { paths }, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Lists the revisions of a file, newest first.
   */
  async revisions(path: string, options?: RequestOptions): Promise<NulvlessResult<FileRevision[]>> {
    return this.http.get<FileRevision[]>(`${route`/buckets/${this.bucket}/revisions`}/${filePath(path)}`, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Makes an earlier revision the current one.
   */
  async restore(path: string, revisionId: string, options?: RequestOptions): Promise<NulvlessResult<StoredFile>> {
    return this.http.post<StoredFile>(route`/buckets/${this.bucket}/restore`, { path, revision_id: revisionId }, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Moves a file, keeping its revisions and history.
   */
  async move(from: string, to: string, params?: RelocateParams, options?: RequestOptions): Promise<NulvlessResult<StoredFile>> {
    return this.http.post<StoredFile>(
      route`/buckets/${this.bucket}/move`,
      { from, to, ...(params?.overwrite ? { overwrite: true } : {}) },
      { ...options, headers: await this.headers(options) },
    )
  }

  /**
   * Copies the current revision of a file to another path.
   */
  async copy(from: string, to: string, params?: RelocateParams, options?: RequestOptions): Promise<NulvlessResult<StoredFile>> {
    return this.http.post<StoredFile>(
      route`/buckets/${this.bucket}/copy`,
      { from, to, ...(params?.overwrite ? { overwrite: true } : {}) },
      { ...options, headers: await this.headers(options) },
    )
  }

  /**
   * Signs a URL that downloads a file without a key until `expiresIn` seconds pass.
   * Needs read access. A signed URL cannot be revoked on its own.
   *
   * @example
   * const { data } = await nulvless.storage.bucket('invoices').createSignedUrl('2026/03.pdf', 3600, { download: true })
   * window.location.href = data.url
   */
  async createSignedUrl(
    path: string,
    expiresIn: number,
    params: CreateSignedUrlParams = {},
    options?: RequestOptions,
  ): Promise<NulvlessResult<SignedUrl>> {
    const address = this.signedPath('sign', path)
    const result = await this.http.post<SignedUrl>(
      address,
      { expires_in: expiresIn, ...(params.pin_revision ? { pin_revision: true } : {}) },
      { ...options, headers: await this.headers(options) },
    )

    return result.error
      ? result
      : {
          data: {
            ...result.data,
            url: signedUrlOf(
              this.baseUrl,
              result.data.url,
              downloadQueryOf(params.download),
            ),
          },
          error: null,
        }
  }

  /**
   * Signs a URL that lets anyone holding it upload to one path, as often as they like, for two
   * hours by default. Needs write access; the file belongs to whoever signs it.
   *
   * @example
   * // on the server
   * const { data } = await nulvless.storage.bucket('receipts').createSignedUploadUrl(`orders/${orderId}.pdf`)
   * // in the browser
   * await nulvless.storage.bucket('receipts').upload(`orders/${orderId}.pdf`, file, { token: data.token })
   */
  async createSignedUploadUrl(
    path: string,
    params: CreateSignedUploadUrlParams = {},
    options?: RequestOptions,
  ): Promise<NulvlessResult<SignedUrl>> {
    const address = this.signedPath('upload/sign', path)
    const result = await this.http.post<SignedUrl>(
      address,
      params.overwrite ? { overwrite: true } : {},
      { ...options, headers: await this.headers(options) },
    )

    return result.error
      ? result
      : {
          data: {
            ...result.data,
            url: signedUrlOf(this.baseUrl, result.data.url),
          },
          error: null,
        }
  }

  /**
   * The address of a file, for files the bucket rules let `anyone` read.
   *
   * @example
   * img.src = nulvless.storage.bucket('public').url('logo.png')
   */
  url(path: string, params?: DownloadParams & { download?: boolean | string }): string {
    return this.address(this.filesPath(path), {
      ...(params?.revision ? { revision: params.revision } : {}),
      ...downloadQueryOf(params?.download),
    })
  }

  /**
   * The address of a resized, cropped or converted image, for images `anyone` may read.
   *
   * @example
   * img.src = nulvless.storage.bucket('public').imageUrl('team/ana.jpg', { width: 200, height: 200 })
   */
  imageUrl(path: string, transform: ImageTransform = {}): string {
    const query = Object.fromEntries(
      Object.entries(transform).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]])),
    )

    return this.address(`${route`/buckets/${this.bucket}/images`}/${filePath(path)}`, query)
  }

  private filesPath(path: string): string {
    return `${route`/buckets/${this.bucket}/files`}/${filePath(path)}`
  }

  private signedPath(kind: 'sign' | 'upload/sign', path: string): string {
    return `${route`/buckets/${this.bucket}`}/${kind}/${filePath(path)}`
  }

  private address(path: string, query: Record<string, string>): string {
    const search = new URLSearchParams(query).toString()

    return `${this.baseUrl}${path}${search ? `?${search}` : ''}`
  }

  private async sendWithRetries(
    sessionId: string,
    partNumber: number,
    part: Blob,
    params: LargeUploadParams,
    options?: RequestOptions,
  ): Promise<NulvlessResult<null>> {
    const attempts = Math.max(params.attempts ?? DEFAULT_ATTEMPTS, 1)
    let result: NulvlessResult<null> = failure('upload_part_failed', 'The part was not sent.', 0)

    for (let attempt = 1; attempt <= attempts; attempt++) {
      result = await this.uploads.sendPart(sessionId, partNumber, part, params.token, options)

      if (!result.error || !isRetryable(result.error)) return result
    }

    return result
  }
}

/**
 * Storage for browser and server clients.
 *
 * @example
 * const { data } = await nulvless.storage.bucket('avatars').list({ prefix: `users/${userId}/` })
 */
export class StorageClient extends StorageSubClient {
  readonly uploads: UploadSessionsClient
  readonly buckets: BucketsClient

  constructor(
    http: HttpClient,
    getToken: TokenSource,
    protected readonly baseUrl: string,
  ) {
    super(http, getToken)
    this.uploads = new UploadSessionsClient(http, getToken)
    this.buckets = new BucketsClient(http, getToken)
  }

  /**
   * The files of a bucket.
   */
  bucket(name: string): BucketClient {
    return new BucketClient(this.http, this.getToken, this.baseUrl, name, this.uploads)
  }
}

/**
 * Bucket management. The private key manages every bucket. With a user token, from the browser or
 * forwarded by a backend, the call acts as that user: only the buckets the bucket rules allow,
 * without setting `rules`, `lifecycle`, `quota` or `max_file_size`.
 */
export class BucketsClient extends StorageSubClient {
  /**
   * Creates a bucket.
   *
   * @example
   * await nulvless.storage.buckets.create({
   *   id: 'avatars',
   *   rules: [StorageRules.publicRead(), StorageRules.ownFolder('users')],
   *   max_file_size: 5_000_000,
   *   allowed_content_types: ['image/*'],
   * })
   */
  async create(params: CreateBucketParams, options?: RequestOptions): Promise<NulvlessResult<Bucket>> {
    return this.http.post<Bucket>('/buckets', params, { ...options, headers: await this.headers(options) })
  }

  /**
   * Lists the buckets the caller may read.
   */
  async list(options?: RequestOptions): Promise<NulvlessResult<Bucket[]>> {
    return this.http.get<Bucket[]>('/buckets', { ...options, headers: await this.headers(options) })
  }

  /**
   * Reads a bucket, its rules and its usage.
   */
  async get(id: string, options?: RequestOptions): Promise<NulvlessResult<Bucket>> {
    return this.http.get<Bucket>(route`/buckets/${id}`, { ...options, headers: await this.headers(options) })
  }

  /**
   * Changes only the settings sent.
   *
   * @example
   * await nulvless.storage.buckets.update('docs', { versioning: 'enabled', revision_limit: null })
   */
  async update(id: string, settings: BucketSettings, options?: RequestOptions): Promise<NulvlessResult<Bucket>> {
    return this.http.patch<Bucket>(route`/buckets/${id}`, settings, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Deletes an empty bucket.
   */
  async delete(id: string, options?: RequestOptions): Promise<NulvlessResult<null>> {
    return this.http.delete<null>(route`/buckets/${id}`, { ...options, headers: await this.headers(options) })
  }
}

/**
 * Bucket management with full access. Server clients only.
 */
export class ServerBucketsClient extends BucketsClient {
  /**
   * Deletes every file of a bucket, deleted files included.
   */
  async empty(id: string, options?: RequestOptions): Promise<NulvlessResult<{ deleted_files: number }>> {
    return this.http.post<{ deleted_files: number }>(route`/buckets/${id}/empty`, undefined, {
      ...options,
      headers: await this.headers(options),
    })
  }
}

/**
 * Who besides service keys may manage buckets. Server clients only.
 */
export class BucketAccessClient extends StorageSubClient {
  /**
   * Reads the bucket rules and what buckets created by users start with.
   */
  async get(options?: RequestOptions): Promise<NulvlessResult<BucketAccess>> {
    return this.http.get<BucketAccess>('/settings/buckets', { ...options, headers: await this.headers(options) })
  }

  /**
   * Replaces the bucket rules and what buckets created by users start with.
   *
   * @example
   * await nulvless.storage.bucketAccess.set({
   *   bucket_rules: [
   *     { bucket: 'u-{userId}-*', audience: 'users', actions: ['write'] },
   *     StorageRules.bucketsOfOwner(),
   *   ],
   *   user_buckets: { quota: 1_073_741_824, rules: [StorageRules.ownBucket()] },
   * })
   */
  async set(access: BucketAccess, options?: RequestOptions): Promise<NulvlessResult<BucketAccess>> {
    return this.http.put<BucketAccess>('/settings/buckets', access, {
      ...options,
      headers: await this.headers(options),
    })
  }
}

/**
 * Access keys for S3 clients. They act with full access. Server clients only.
 */
export class S3CredentialsClient extends StorageSubClient {
  /**
   * Creates an access key. The secret is returned only now.
   */
  async create(description?: string, options?: RequestOptions): Promise<NulvlessResult<CreatedS3Credential>> {
    return this.http.post<CreatedS3Credential>('/settings/s3/credentials', description ? { description } : {}, {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Lists the access keys, without their secrets.
   */
  async list(options?: RequestOptions): Promise<NulvlessResult<S3Credential[]>> {
    return this.http.get<S3Credential[]>('/settings/s3/credentials', {
      ...options,
      headers: await this.headers(options),
    })
  }

  /**
   * Revokes an access key at once.
   */
  async revoke(id: string, options?: RequestOptions): Promise<NulvlessResult<null>> {
    return this.http.delete<null>(route`/settings/s3/credentials/${id}`, {
      ...options,
      headers: await this.headers(options),
    })
  }
}

/**
 * Connection details and access keys for the S3 protocol. Server clients only.
 */
export class S3SettingsClient extends StorageSubClient {
  readonly credentials: S3CredentialsClient
  private readonly storageBaseUrl: string

  constructor(http: HttpClient, getToken: TokenSource, storageBaseUrl: string) {
    super(http, getToken)
    this.storageBaseUrl = storageBaseUrl
    this.credentials = new S3CredentialsClient(http, getToken)
  }

  /**
   * The endpoint and region to configure in S3 clients.
   *
   * @example
   * const { data } = await nulvless.storage.s3.connection()
   * const s3 = new S3Client({ endpoint: data.endpoint, region: data.region, forcePathStyle: true, credentials })
   */
  async connection(options?: RequestOptions): Promise<NulvlessResult<S3Connection>> {
    const result = await this.http.get<S3Connection>('/settings/s3', {
      ...options,
      headers: await this.headers(options),
    })

    if (result.error) return result

    return {
      data: { ...result.data, endpoint: new URL('/s3', this.storageBaseUrl).toString() },
      error: null,
    }
  }
}

/**
 * Storage with full access, for backends. Adds emptying buckets, bucket access and S3 settings.
 */
export class StorageServerClient extends StorageClient {
  override readonly buckets: ServerBucketsClient
  readonly bucketAccess: BucketAccessClient
  readonly s3: S3SettingsClient

  constructor(http: HttpClient, getToken: TokenSource, baseUrl: string) {
    super(http, getToken, baseUrl)
    this.buckets = new ServerBucketsClient(http, getToken)
    this.bucketAccess = new BucketAccessClient(http, getToken)
    this.s3 = new S3SettingsClient(http, getToken, baseUrl)
  }
}

/**
 * Ready-made bucket rules.
 */
export const StorageRules = {
  /** Anyone may read files under `path`, without a key. */
  publicRead(path = '**'): StorageRule {
    return { path, audience: 'anyone', actions: ['read'] }
  },
  /** Each signed-in user may read, write and delete under `<folder>/<their id>/`. */
  ownFolder(folder: string): StorageRule {
    return { path: `${folder}/{userId}/**`, audience: 'users', actions: ['read', 'write', 'delete'] }
  },
  /** The user who created the bucket may read, write and delete every file in it. */
  ownBucket(): StorageRule {
    return {
      path: '**',
      audience: 'users',
      actions: ['read', 'write', 'delete'],
      when: { 'bucket.owner': '{userId}' },
    }
  },
  /** Each signed-in user may open, change and delete the buckets they created. */
  bucketsOfOwner(): BucketRule {
    return {
      bucket: '*',
      audience: 'users',
      actions: ['read', 'write', 'delete'],
      when: { 'bucket.owner': '{userId}' },
    }
  },
}
