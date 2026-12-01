import { route } from '../../http'
import type { NulvlessResult, RequestOptions } from '../../types'
import type {
  Grant,
  GrantMembers,
  LeaveGrantParams,
  ReceivedGrantsFilters,
} from '../types'
import { AuthSubClient } from '../base'

/**
 * Grant management for the authenticated user.
 *
 * Available on `createServerClient` only (requires private key `sk_`).
 *
 * All methods require authentication. Pass `options.headers.Authorization` to
 * forward the user's bearer token on each server-side call.
 */
export class GrantsClient extends AuthSubClient {

  /**
   * Returns the grants of the authenticated user.
   *
   * `type` keeps the grants on one resource type; `audience` fills
   * `effective_scopes` with the permissions on that API.
   *
   * @example
   * await nulvless.auth.grants.list({ type: 'org', audience: 'https://api.example.com' })
   */
  async list(filters?: ReceivedGrantsFilters, options?: RequestOptions): Promise<NulvlessResult<Grant[]>> {
    const auth = await this.bearer(options)
    if (!auth.ok) return { data: null, error: auth.error }
    return this.http.get<Grant[]>('/grants', {
      ...options,
      headers: { ...options?.headers, ...auth.headers },
      query: {
        ...(filters?.type ? { type: filters.type } : {}),
        ...(filters?.audience ? { audience: filters.audience } : {}),
      },
    })
  }

  /**
   * Returns all grants for a given resource, grouped by status
   * (granted, invited, requested, blocked).
   *
   * The authenticated user must own or manage the resource.
   */
  async getMembers(resource: string, options?: RequestOptions): Promise<NulvlessResult<GrantMembers>> {
    const auth = await this.bearer(options)
    if (!auth.ok) return { data: null, error: auth.error }
    return this.http.get<GrantMembers>('/grants/members', {
      ...options,
      headers: { ...options?.headers, ...auth.headers },
      query: { resource },
    })
  }

  /**
   * Returns a single grant by ID.
   */
  async get(id: string, options?: RequestOptions): Promise<NulvlessResult<Grant>> {
    const auth = await this.bearer(options)
    if (!auth.ok) return { data: null, error: auth.error }
    return this.http.get<Grant>(route`/grants/${id}`, {
      ...options,
      headers: { ...options?.headers, ...auth.headers },
    })
  }

  /**
   * Accepts a pending invitation (`status: 'invited'`).
   */
  async accept(id: string, options?: RequestOptions): Promise<NulvlessResult<Grant>> {
    const auth = await this.bearer(options)
    if (!auth.ok) return { data: null, error: auth.error }
    return this.http.patch<Grant>(route`/grants/${id}/accept`, undefined, {
      ...options,
      headers: { ...options?.headers, ...auth.headers },
    })
  }

  /**
   * Cancels a pending invitation or request (`status: 'invited'` or `'requested'`).
   */
  async cancel(id: string, options?: RequestOptions): Promise<NulvlessResult<Grant>> {
    const auth = await this.bearer(options)
    if (!auth.ok) return { data: null, error: auth.error }
    return this.http.patch<Grant>(route`/grants/${id}/cancel`, undefined, {
      ...options,
      headers: { ...options?.headers, ...auth.headers },
    })
  }

  /**
   * Removes the authenticated user from a resource they were granted access to.
   *
   * Requires sudo: `MANAGE_GRANTS`.
   */
  async leave(params: LeaveGrantParams, options?: RequestOptions): Promise<NulvlessResult<Grant>> {
    const auth = await this.bearer(options)
    if (!auth.ok) return { data: null, error: auth.error }
    const { nonce, id } = params
    return this.http.patch<Grant>(route`/grants/${id}/leave`, undefined, {
      ...options,
      nonce,
      headers: { ...options?.headers, ...auth.headers },
    })
  }
}
