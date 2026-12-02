import type { Phone, AuthOptions } from '../types'

/**
 * Single-use sudo nonce for step-up auth.
 *
 * Pass the code the user received from `auth.sessions.sudo()` to authorize a
 * single sudo-protected call without elevating the whole session. Sent as the
 * `nlv-sudo-nonce` header (never in the request body).
 *
 * Params of sudo-protected methods extend this; methods that take no other input
 * accept it directly.
 */
export interface Nonce {
  nonce?: string
}

export interface RevokeSessionParams extends Nonce {
  id: string
}

export type OAuthProvider =
  | 'google'
  | 'github'
  | 'gitlab'
  | 'bitbucket'
  | 'facebook'
  | 'linked_in'
  | 'discord'
  | 'twitch'
  | 'slack'
  | 'azure'
  | 'apple'

export type UserGender = 'male' | 'female' | 'other' | 'prefer_not_to_say'

export interface UserProfile {
  name?: string
  biography?: string
  gender?: UserGender
  avatar_uri?: string
  /** ISO date — YYYY-MM-DD */
  date_of_birth?: string
}

export interface User {
  id: string
  email?: string
  phone?: Phone
  username?: string
  profile?: UserProfile
  confirmed_at?: string
  is_confirmed?: boolean
  banned_at?: string
  is_banned?: boolean
  last_sign_in_at?: string
  identities?: Identity[]
  metadata?: Record<string, string | number>
  password_enabled?: boolean
  created_at?: string
  updated_at?: string
}

/** At least one of `email`, `phone`, or `username` must be provided. */
export interface SignUpParams {
  email?: string
  phone?: Phone
  /** 3–30 chars: letters, numbers, dots, underscores */
  username?: string
  profile?: UserProfile
  password: string
  options?: AuthOptions
}

/** At least one of `email`, `phone`, or `username` must be provided. */
export interface SignInParams {
  email?: string
  phone?: Phone
  username?: string
  password: string
  options?: AuthOptions
}

/** At least one of `email` or `phone` must be provided. */
export interface SignInWithOTPParams {
  email?: string
  phone?: Phone
  options?: AuthOptions
}

/** At least one of `email`, `phone`, or `username` must be provided. */
export interface LookupParams {
  email?: string
  phone?: Phone
  username?: string
  options?: AuthOptions
}

export interface RefreshTokenParams {
  refresh_token: string
}

export interface RecoverParams {
  email: string
  options?: AuthOptions
}

export interface ResetPasswordParams {
  /** Token received via the recovery link/email. */
  token: string
  password: string
}

export type TokenType = 'bearer'

export type AssuranceLevel = 'aal1' | 'aal2' | 'aal3'

export type MFAMethod =
  | 'totp'
  | 'sms_otp'
  | 'email_otp'
  | 'recovery_codes'

export type ChallengeSubject =
  | 'sign_in_with_otp'
  | 'verify_pending_user'
  | 'sign_up'
  | 'add_email'
  | 'add_phone'
  | 'mfa'
  | 'sudo'

/** Methods accepted to elevate a session to sudo. Subset of `MFAMethod`. */
export type SudoMethod = 'totp' | 'email_otp' | 'sms_otp'

export interface Challenge {
  /** Method to present first to the user; `link` means a confirmation link was sent and there is no code to enter. */
  preferred: MFAMethod | 'link'
  /** Masked identifier shown to the user — e.g. "u***@example.com". */
  identifier?: string
  factors: AuthMethod[]
  subject: ChallengeSubject
  /** Short-lived token used to continue the challenge flow; `null` when there is nothing to continue, as with a link. */
  token: string | null
  expires_in: number
}

export interface VerifyChallengeParams {
  /** Short-lived token from the `Challenge` object. */
  token: string
  /** OTP code, TOTP code, or recovery code entered by the user. */
  code: string
}

export interface ChangeChallengeParams {
  /** Short-lived token from the current `Challenge`. */
  token: string
  /** MFA method to switch to. */
  type: MFAMethod
  /**
   * For `sms_otp`, which SMS factor receives the code — an `id` from
   * `challenge.mfas`. Defaults to the oldest SMS factor.
   */
  factor_id?: string
}

export interface CreateChallengeParams {
  /** MFA method to verify with. */
  type: MFAMethod
  /**
   * For `sms_otp`, which SMS factor receives the code — an `id` from
   * `factors.list()`. Defaults to the oldest SMS factor.
   */
  factor_id?: string
}

export type AuthFactorStatus = 'configured' | 'not_configured'

export interface AuthMethod {
  id?: string
  /** MFA method, sign-in method, or OAuth provider. */
  type: MFAMethod | SignInMethod | OAuthProvider
  name?: string
  status: AuthFactorStatus
  identifier?: string
  created_at?: string
  updated_at?: string
}

export interface AuthMethods {
  sign_in: AuthMethod[]
  mfas: AuthMethod[]
  oauth: AuthMethod[]
}

/** Returned by `auth.factors.enroll`. Pass `token` + `code` to `auth.factors.enable`. */
export interface FactorEnrollment {
  type: MFAMethod
  /** Short-lived token to pass to `factors.enable`. */
  token: string
  /** TOTP shared secret for manual entry. */
  secret?: string
  /** TOTP provisioning URL (useful for generating a QR code). */
  url?: string
}

export interface EnableFactorParams {
  /** Token received from `factors.enroll`. */
  token: string
  /** OTP or TOTP code to confirm enrollment. */
  code: string
}

export interface EnrollFactorParams extends Nonce {
  type: MFAMethod
  name?: string
  /**
   * For `sms_otp`, the phone that receives the codes. Defaults to the user's
   * phone. It may match the user's phone but not another SMS factor.
   */
  phone?: Phone
}

export interface UnenrollFactorParams extends Nonce {
  id: string
}

export type IdentityType = 'email' | 'phone' | 'oauth'

export interface Identity {
  id: string
  type: IdentityType
  provider_id?: string
  provider?: OAuthProvider
  identifier: string
  data?: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export interface AddEmailIdentityParams extends Nonce {
  email: string
}

export interface AddPhoneIdentityParams extends Nonce {
  phone: Phone
}

export interface UpdateIdentityParams extends Nonce {
  id: string
  primary: boolean
}

export interface RemoveIdentityParams extends Nonce {
  id: string
}

export interface SendOTPToUpdateEmailParams extends Nonce {
  email: string
}

export interface SendOTPToUpdatePhoneParams extends Nonce {
  phone: Phone
}

export type GrantStatus = 'granted' | 'invited' | 'requested' | 'blocked'

export interface Scope {
  resource_server: string
  value: string
}

export interface Role {
  id: string
  name: string
  description?: string
  key: string
  context: string
  /** Grants every permission of every API, ignoring `scopes`. */
  full_access: boolean
  scopes: Scope[]
}

export interface Grant {
  id: string
  status: GrantStatus
  name?: string
  email?: string
  resource: string
  granted_to?: User
  role?: Role
  scopes: Scope[]
  /** Only present when listed with `audience`. */
  effective_scopes?: string[]
  created_at?: string
  updated_at?: string
}

export interface ReceivedGrantsFilters {
  type?: string
  audience?: string
}

/** Grouped grants returned by `auth.grants.getMembers`. */
export interface GrantMembers {
  granted: Grant[]
  invitations: Grant[]
  requesteds: Grant[]
  blockeds: Grant[]
}

export interface Invite {
  email: string
  role_id?: string
  scopes?: Scope[]
}

export interface InviteGrantsParams {
  invited_by_user_id: string
  invites: Invite[]
  resource: string
  message?: string
}

export interface LeaveGrantParams extends Nonce {
  id: string
}

export interface ChangePasswordParams extends Nonce {
  password: string
  new_password: string
}

export type PaginationSort = 'asc' | 'desc'

export interface Paginated<T> {
  items: T[]
  page?: number
  page_size?: number
  total?: number
  sort?: PaginationSort
}

export interface PaginateUsersParams {
  page?: number
  page_size?: number
  sort?: PaginationSort
  id?: string
  email?: string
  username?: string
  phone?: string
  is_confirmed?: boolean
  is_banned?: boolean
}

export interface PaginateGrantsParams {
  page?: number
  page_size?: number
  sort?: PaginationSort
  resource?: string
  context?: string
  granted_to_user_id?: string
  role_id?: string
}

export interface SetGrantParams {
  resource: string
  granted_to_user_id: string
  role_id?: string
  scopes?: Scope[]
}

export interface CreateRoleParams {
  name: string
  description?: string
  key: string
  context: string
  full_access?: boolean
  scopes?: Scope[]
}

export interface UpdateRoleParams {
  name?: string
  description?: string
  full_access?: boolean
  scopes?: Scope[]
}

export interface ResourceServer {
  id: string
  identifier: string
  name: string
  description?: string
  created_at?: string
  updated_at?: string | null
}

export interface CreateResourceServerParams {
  identifier: string
  name: string
  description?: string
}

export interface UpdateResourceServerParams {
  name?: string
  description?: string
}

export interface ResourceServerScope {
  id: string
  resource_server: string
  value: string
  description?: string
  created_at?: string
  updated_at?: string | null
}

export interface CreateResourceServerScopeParams {
  value: string
  description?: string
}

export interface UpdateResourceServerScopeParams {
  description: string
}

export interface AdminCreateUserParams {
  email?: string
  phone?: Phone
  username?: string
  profile?: UserProfile
  password?: string
  metadata?: Record<string, string | number>
  email_verified?: boolean
  phone_verified?: boolean
}

export interface AdminUpdateUserParams {
  username?: string
  profile?: UserProfile
  metadata?: Record<string, string | number | null>
}

/**
 * Returned by `signUp`, `signIn`, `verifyChallenge`, and `refreshToken`.
 *
 * Check in this order:
 * 1. `access_token` present → authenticated.
 * 2. `challenge` present → MFA/OTP step required — call `verifyChallenge`.
 * 3. Only `user` present → pending confirmation (signUp only).
 */
export interface Authenticated {
  token_type?: TokenType
  access_token?: string
  refresh_token?: string
  expires_in?: number
  user?: User
  challenge?: Challenge
  /**
   * Present only when this authentication elevated the session to sudo
   * (e.g. resolving a sudo challenge via `challenges.verify`).
   */
  sudo?: {
    /** Seconds until sudo mode expires. */
    expires_in: number
  }
}

export type SignInMethod =
  | 'email_password'
  | 'username_password'
  | 'phone_password'
  | 'email_otp'
  | 'sms_otp'

export type ConfirmationType = 'none' | 'link' | 'otp'

export type VerifyReason =
  | 'signin_with_otp'
  | 'verify_after_with_link'
  | 'requires_otp_for_registration'
  | 'waiting_confirmation_link'
  | 'confirmation_link_resent'
  | 'no_confirmation_required'

export interface LookupMatch {
  exists: boolean
  method: SignInMethod
  allowed_methods: SignInMethod[]
  confirmation_type: ConfirmationType
  reason?: VerifyReason
}

/**
 * Returned by `lookup`.
 * If `challenge` is present, proceed to `verifyChallenge`.
 */
export interface LookupResult {
  lookup: LookupMatch
  challenge?: Challenge
}

export type SignOutScope = 'global' | 'local' | 'others'

export interface VerifyParams {
  resource?: string
  audience?: string
  scopes?: string[]
  roles?: string[]
  reject_assurance_level_error?: boolean
}

export interface Verified {
  user: { id: string }
  session: {
    id: string
    amr: Array<{ method: string; timestamp?: number }>
    scopes: string[]
    assurance_level: AssuranceLevel
    /** Whether sudo mode is currently active for the session. */
    sudo?: boolean
    /** Date-time until sudo mode expires. Null/absent when not elevated. */
    sudo_expires_at?: string | null
  }
}

export interface TargetTokenParams {
  audience: string
  target: string
}

export interface TargetToken {
  access_token: string
  token_type: TokenType
  expires_in: number
  scope: string
}

export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'other'

/** The device a session was opened on. The same device keeps the same `hash` across sessions. */
export interface SessionDevice {
  hash: string
  type: DeviceType
  browser: { name: string | null; major: string | null }
  os: { name: string | null }
  model: string | null
}

/** Location estimated from the IP address. */
export interface SessionLocation {
  /** ISO 3166-1 alpha-2 country code. */
  country: string | null
  region: string | null
  city: string | null
}

/** The client seen on a request of the session. */
export interface SessionClient {
  ip: string | null
  user_agent: string | null
  location: SessionLocation | null
}

export interface Session {
  id: string
  user_id: string
  /** OAuth app the session was issued to, such as the Nulvless CLI. `null` for sessions opened by signing in to the project directly. */
  client_id: string | null
  /** Whether this is the session making the request. */
  current: boolean
  amr: Array<{ method: string; timestamp?: number }>
  aal: AssuranceLevel
  scopes: string[]
  /** `null` when the sign-in carried neither a user agent nor a device id. */
  device: SessionDevice | null
  /** The client that signed in. */
  initial: SessionClient
  /** The client that last refreshed the session. */
  last: SessionClient
  authenticated_at: string
  last_active_at: string
  expires_at: string
  sudo_expires_at: string | null
}

export type OAuthAppType = 'public' | 'confidential'
export type OAuthAppTokenEndpointAuthMethod = 'none' | 'client_secret_basic' | 'client_secret_post'
export type OAuthAppGrantType = 'authorization_code' | 'refresh_token'

/** A registered third-party application (OAuth client) of the project. */
export interface OAuthApp {
  id: string
  client_id: string
  client_type: OAuthAppType
  token_endpoint_auth_method: OAuthAppTokenEndpointAuthMethod
  redirect_uris: string[]
  grant_types: OAuthAppGrantType[]
  client_name?: string
  client_uri?: string
  logo_uri?: string
  default_max_age?: number | null
  scopes: Scope[]
  /** Only present right after create/regenerate (confidential apps). */
  client_secret?: string
  created_at?: string
  updated_at?: string
}

export interface RegisterOAuthAppParams {
  client_type: OAuthAppType
  token_endpoint_auth_method: OAuthAppTokenEndpointAuthMethod
  redirect_uris: string[]
  grant_types: OAuthAppGrantType[]
  client_name?: string
  client_uri?: string
  logo_uri?: string
  default_max_age?: number | null
}

export interface CreateOAuthAppParams extends RegisterOAuthAppParams {
  scopes?: Scope[]
}

/** `client_type` is immutable; the secret rotates via `regenerateSecret`. */
export interface UpdateOAuthAppParams {
  token_endpoint_auth_method?: OAuthAppTokenEndpointAuthMethod
  redirect_uris?: string[]
  grant_types?: OAuthAppGrantType[]
  client_name?: string
  client_uri?: string
  logo_uri?: string
  default_max_age?: number | null
  scopes?: Scope[]
}

/**
 * Query parameters for the `/oauth/authorize` redirect. PKCE (S256) is required
 * for public apps and optional for confidential ones.
 */
export interface OAuthAuthorizeParams {
  client_id: string
  redirect_uri: string
  code_challenge?: string
  code_challenge_method?: 'S256'
  response_type?: 'code'
  scope?: string
  state?: string
  resource?: string
  nonce?: string
  prompt?: OAuthPrompt | `${OAuthPrompt} ${OAuthPrompt}`
  max_age?: number
}

export type OAuthPrompt = 'none' | 'login' | 'consent' | 'select_account'

export interface ExchangeOAuthCodeParams {
  code: string
  /** Required when the authorize request sent `code_challenge`, refused otherwise. */
  code_verifier?: string
  redirect_uri?: string
  client_id?: string
  /** Only for confidential clients. */
  client_secret?: string
  resource?: string
}

export interface RefreshOAuthTokenParams {
  refresh_token: string
  client_id?: string
  /** Only for confidential clients. */
  client_secret?: string
  /** Space-separated subset of the originally granted scopes. */
  scope?: string
  /** API identifier; must be the one originally granted. */
  resource?: string
  target?: string
}

export interface OAuthTokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token?: string
  scope: string
  id_token?: string
}

export interface OAuthAuthorization {
  client: { id: string; name?: string; logo_uri?: string; uri?: string }
  resource_server: {
    identifier: string
    name: string
    scopes: Array<{ value: string; description?: string }>
  } | null
  scope: string[]
  prompt: OAuthPrompt[]
  max_age: number | null
  auto_approved: boolean
  redirect?: { uri: string }
}

export type OAuthConsentAction = 'approve' | 'deny'

export interface OAuthConsentResult {
  redirect: { uri: string }
}

/** Only without a session, when the app sent `prompt=none`. */
export interface OAuthAuthorizationRedirect {
  redirect: { uri: string }
}

export interface OAuthUserInfo {
  sub: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
  preferred_username?: string
  phone_number?: string
  phone_number_verified?: boolean
}

/** An app the authenticated user has authorized. */
export interface OAuthUserGrant {
  client: { id: string; name?: string; logo_uri?: string; uri?: string }
  resource_server: { identifier: string; name: string } | null
  scopes: string[]
  granted_at: string
}

export interface OAuthDiscovery {
  issuer: string
  authorization_endpoint: string
  token_endpoint: string
  userinfo_endpoint: string
  jwks_uri: string
  registration_endpoint: string
  revocation_endpoint: string
  introspection_endpoint: string
  response_types_supported: string[]
  subject_types_supported: string[]
  id_token_signing_alg_values_supported: string[]
  scopes_supported: string[]
  token_endpoint_auth_methods_supported: string[]
  grant_types_supported: string[]
  code_challenge_methods_supported: string[]
  request_parameter_supported: boolean
  request_uri_parameter_supported: boolean
  authorization_response_iss_parameter_supported: boolean
  revocation_endpoint_auth_methods_supported: string[]
  introspection_endpoint_auth_methods_supported: string[]
  claims_supported: string[]
  claims_parameter_supported: boolean
  acr_values_supported: AssuranceLevel[]
}

export type OAuthTokenTypeHint = 'access_token' | 'refresh_token'

export interface OAuthTokenLookupParams {
  token: string
  /** Where to look first; the other type is still tried. */
  token_type_hint?: OAuthTokenTypeHint
  client_id?: string
  /** Only for confidential clients. */
  client_secret?: string
}

/** Inactive tokens carry only `active: false`. */
export interface OAuthTokenIntrospection {
  active: boolean
  scope?: string
  client_id?: string
  sub?: string
  aud?: string
  iss?: string
  exp?: number
  iat?: number
  token_type?: 'Bearer'
  target?: string
}

export interface OAuthJWKS {
  keys: Array<Record<string, unknown>>
}
