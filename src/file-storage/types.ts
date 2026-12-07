import type { StorageErrorCode } from '../error-codes'

export type StorageAction = 'read' | 'write' | 'delete'
export type StorageAudience = 'anyone' | 'users'
export type StorageEffect = 'allow' | 'deny'
export type StorageScalar = string | number | boolean
export type StorageCondition =
  | StorageScalar
  | { in: StorageScalar[] }
  | { not_in: StorageScalar[] }
  | { ne: StorageScalar }
  | { exists: boolean }
  | { gt: number }
  | { gte: number }
  | { lt: number }
  | { lte: number }

export interface StorageRule {
  /** `*` matches one segment, `**` anything below, `{userId}` the signed-in user. */
  path: string
  audience: StorageAudience
  actions: StorageAction[]
  effect?: StorageEffect
  /** Conditions on `file.owner`, `file.content_type`, `file.size`, `file.metadata.<name>` or `bucket.owner`. */
  when?: Record<string, StorageCondition>
}

export interface BucketRule {
  /** `*` matches any text, `{userId}` the signed-in user. */
  bucket: string
  audience: StorageAudience
  /** `read` lists and opens buckets, `write` creates and changes them, `delete` removes them. */
  actions: StorageAction[]
  effect?: StorageEffect
  /** Conditions on `bucket.owner`. A bucket being created has no owner yet. */
  when?: Record<string, StorageCondition>
}

export interface UserBuckets {
  /** Rules every bucket created by a user starts with. */
  rules?: StorageRule[]
  quota?: number | null
  max_file_size?: number | null
}

export interface BucketAccess {
  /** Who may list, create, change and delete buckets besides service keys. */
  bucket_rules: BucketRule[]
  /** What buckets created by users start with. */
  user_buckets: UserBuckets
}

export type Versioning = 'disabled' | 'enabled' | 'suspended'

export interface LifecycleRule {
  id: string
  prefix: string
  enabled: boolean
  noncurrent_days: number
  newer_noncurrent_versions: number | null
}

export interface LifecycleRuleParams {
  id: string
  prefix?: string
  enabled?: boolean
  noncurrent_days: number
  newer_noncurrent_versions?: number | null
}

export type ImageFit = 'cover' | 'contain' | 'fill' | 'inside' | 'outside'
export type ImageFormat = 'auto' | 'avif' | 'webp' | 'jpeg' | 'png' | 'original'
export type ImageFocus =
  | 'center'
  | 'north'
  | 'north-east'
  | 'east'
  | 'south-east'
  | 'south'
  | 'south-west'
  | 'west'
  | 'north-west'
  | 'entropy'
  | 'attention'
  | 'focal'

export interface ImagePreset {
  width?: number
  height?: number
  fit?: ImageFit
  format?: ImageFormat
  quality?: number | 'auto'
  dpr?: number
  focus?: ImageFocus
  blur?: number
  background?: string
}

export interface ImageSettings {
  enabled?: boolean
  max_dimension?: number
  only_presets?: boolean
  presets?: Record<string, ImagePreset>
}

export interface ImageTransform extends ImagePreset {
  preset?: string
  revision?: string
}

export interface BucketSettings {
  rules?: StorageRule[]
  max_file_size?: number | null
  allowed_content_types?: string[] | null
  quota?: number | null
  revision_limit?: number | null
  versioning?: Versioning
  lifecycle?: LifecycleRuleParams[]
  images?: ImageSettings
}

export interface CreateBucketParams extends BucketSettings {
  id: string
}

export interface Bucket {
  id: string
  rules: StorageRule[]
  max_file_size: number | null
  allowed_content_types: string[] | null
  quota: number | null
  revision_limit: number | null
  versioning: Versioning
  lifecycle: LifecycleRule[]
  images: ImageSettings
  /** The user who created the bucket; null when a service key created it. */
  owner_id: string | null
  usage: { bytes: number; files: number }
  created_at: string
  updated_at: string
}

export interface StoredFile {
  bucket: string
  path: string
  size: number
  content_type: string
  /** Send it in `If-Match` to replace or delete this exact revision. */
  revision_id: string
  /** SHA-256 of a file sent in one request; null for files sent in parts. */
  sha256: string | null
  /** The ETag the S3 API gives this file, without quotes; null when a part came from UploadPartCopy. */
  s3_etag: string | null
  cache_control: string | null
  content_encoding: string | null
  metadata: Record<string, unknown>
  owner_id: string | null
  created_at: string
  updated_at: string
}

export interface StorageFolder {
  prefix: string
  name: string
}

export interface FilePage {
  folders: StorageFolder[]
  files: StoredFile[]
  next: string | null
}

export interface ListFilesParams {
  prefix?: string
  /** List one level at a time, with the folders found under it. */
  folders?: boolean
  search?: string
  sort?: 'path' | 'updated_at' | 'size'
  order?: 'asc' | 'desc'
  cursor?: string
  limit?: number
}

export interface FileRevision {
  id: string
  current: boolean
  size: number
  content_type: string
  sha256: string | null
  s3_etag: string | null
  created_by: string | null
  created_at: string
}

export interface UploadParams {
  /** Declared type; the storage also checks the first bytes. */
  content_type?: string
  metadata?: Record<string, unknown>
  cache_control?: string
  /** Such as `gzip`; sent back as `Content-Encoding` on downloads. */
  content_encoding?: string
  /** Create the file or replace whatever is there. */
  overwrite?: boolean
  /** Replace only if this is still the file's `revision_id`, or `*` for any existing file. */
  if_match?: string
  /**
   * Token of a signed upload URL. The file then goes to that URL with no key, and replaces an
   * existing file only when the URL was signed with `overwrite`.
   */
  token?: string
}

export interface LargeUploadParams extends Omit<UploadParams, 'content_encoding'> {
  /** Parts sent at the same time. Defaults to 4. */
  concurrency?: number
  /** Attempts per part before giving up. Defaults to 3. */
  attempts?: number
  /** Continue a session started earlier, sending only the parts it still lacks. */
  sessionId?: string
  onProgress?: (progress: { uploaded: number; total: number }) => void
  /** Called once the session exists, so the upload can be resumed later. */
  onSession?: (session: UploadSession) => void
}

export interface DownloadParams {
  revision?: string
}

export interface RelocateParams {
  overwrite?: boolean
}

export interface DeletedFile {
  id: string
  bucket: string
  path: string
  size: number
  content_type: string
  last_revision_id: string
  owner_id: string | null
  deleted_by: string | null
  deleted_at: string
}

export interface DeletedFiles {
  /** Paths deleted, in the order they were sent. */
  deleted: string[]
  /** Paths left as they were, with the reason. */
  errors: { path: string; code: StorageErrorCode | 'internal_error'; message: string }[]
}

export interface DeletedPage {
  files: DeletedFile[]
  next: string | null
}

export interface DeletedHistory {
  id: string
  path: string
  deleted_at: string
  revisions: FileRevision[]
}

export interface ListDeletedParams {
  prefix?: string
  before?: string
  limit?: number
}

export interface CreateSignedUrlParams {
  /** Serve the revision that is current now, even after the file changes. */
  pin_revision?: boolean
  /** Save the file instead of opening it: `true`, or the name to save it as. */
  download?: boolean | string
}

export interface CreateSignedUploadUrlParams {
  /** Let the upload replace a file already at the path. */
  overwrite?: boolean
}

export interface SignedUrl {
  path: string
  /** Grants the access until `expires_at`. Pass it as `token` to `upload` or `uploadLarge`. */
  token: string
  url: string
  expires_at: string
}

export interface StartUploadSessionParams {
  bucket: string
  path: string
  size: number
  content_type?: string
  cache_control?: string
  metadata?: Record<string, unknown>
  if_match?: string
  overwrite?: boolean
}

export interface UploadSession {
  id: string
  bucket: string
  path: string
  size: number
  part_size: number
  part_count: number
  expires_at: string
}

export interface UploadSessionStatus extends UploadSession {
  uploaded_parts: { part_number: number; size: number }[]
}

export interface S3Connection {
  endpoint: string | null
  region: string
  force_path_style: boolean
}

export interface S3Credential {
  id: string
  access_key_id: string
  description: string | null
  created_at: string
  last_used_at: string | null
}

export interface CreatedS3Credential extends S3Credential {
  /** Shown only once. */
  secret_access_key: string
}
