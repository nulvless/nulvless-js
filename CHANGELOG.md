# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres
to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.7.0] - 2026-12-14

File storage. Requires the gateway with the storage service.

### Added

- `nulvless.storage` on browser and server clients. `storage.bucket(name)` uploads, downloads, lists, moves, copies, restores and deletes files, reads revisions, and builds addresses for public files and transformed images (`url`, `imageUrl`). Browser calls carry the signed-in user's token, so the bucket rules apply; without a session only rules for `anyone` apply.
- `storage.bucket(name).uploadLarge` sends large files in parts through upload sessions, several at a time, retrying parts that fail, with `onProgress`; `sessionId` resumes an upload sending only the parts still missing. `storage.uploads` exposes the sessions directly.
- `storage.bucket(name).createSignedUrl` signs a URL that downloads a file without a key until it expires, and `createSignedUploadUrl` signs one that lets anyone holding it upload to one path; pass it as `token` to `upload` or `uploadLarge`.
- `storage.bucket(name).deleteMany` deletes many files in one call and reports the paths it could not delete.
- `storage.bucket(name).deleted` lists, restores and purges files deleted while versioning kept their revisions.
- `storage.buckets` creates, lists, reads, changes and deletes buckets. Server clients manage every bucket and also empty them. Browser clients, and server clients that forward a user's `Authorization` header, act as that user: they manage the buckets the bucket rules allow, without setting `rules`, `lifecycle`, `quota` or `max_file_size`, and the file rules apply.
- Server clients add `storage.bucketAccess` (who besides service keys may manage buckets, and what buckets created by users start with) and `storage.s3` (connection details and access keys).
- `StorageRules.publicRead()`, `StorageRules.ownFolder()` and `StorageRules.ownBucket()` build common file rules, and `StorageRules.bucketsOfOwner()` a bucket rule.
- `StorageErrorCode` lists the storage error codes, including `storage_limit_reached` when an upload would take the environment past its storage limit.
- File paths are limited to 850 bytes, so the blob store can name each revision after its bucket and path.
- `StoredFile` and `FileRevision` carry `sha256` (null for files sent in parts) and `s3_etag`, the ETag the S3 API gives the file. Send `revision_id` as `if_match` to replace or delete an exact revision.
- Storage params and results name their fields in snake_case (`content_type`, `revision_id`, `expires_at`), like the auth ones; options that stay in the SDK, such as `onProgress` and `sessionId`, keep camelCase.

## [0.6.0] - 2026-12-02

Sessions describe the device they run on and the client seen when they started and when they were last refreshed. Requires the auth service and the gateway with device tracking.

### Added

- `createClient` creates an id for the device once, keeps it in the storage under `nlv-<slug>-device-id`, and sends it as `nlv-device-id` on every request, so the auth service recognizes the device across sessions. `storageKeys.deviceId` changes the key.
- `Session.device` (`SessionDevice`) describes the device: `hash`, `type`, `browser`, `os` and `model`.
- `Session.initial` and `Session.last` (`SessionClient`) hold the IP, user agent and location of the client that signed in and of the one that last refreshed the session.
- `Session.user_id`, `Session.authenticated_at` and `Session.last_active_at`.

### Changed

- `forwardUserHeaders(request)` sends the end user as `nlv-forwarded-for` and `nlv-forwarded-user-agent`, with their bearer token and `nlv-device-id`, instead of copying the browser's headers. The IP comes from `cf-connecting-ip`, `x-real-ip`, the first address of `x-forwarded-for` or the socket, in that order. Only private keys are trusted to report the end user.
- `Session.is_current_session` is now `Session.current`, and `Session.oauth_client_id` is now `Session.client_id`.

### Removed

- The `trackUser` option and the `nlv-user-tracking` header. Every session records its device and client.
- `Session.finger_print` and `SessionFingerPrint`. Use `Session.device`, `Session.initial` and `Session.last`.
- `Session.invalidated`, `Session.created_at` and `Session.updated_at`. Use `Session.authenticated_at` and `Session.last_active_at`.

## [0.5.0] - 2026-12-01

Permissions now belong to the APIs a project protects (resource servers), and resources are `type:id`. Requires the auth service with resource servers.

### Added

- `auth.admin.resourceServers` registers the APIs a project protects — `create`, `list`, `get`, `update`, `delete` — and their permissions under `auth.admin.resourceServers.scopes`. Access tokens issued for an API carry its identifier as `aud`.
- `auth.verify({ audience, scopes })` checks permissions of one API, joining the user's grants, their roles and, for OAuth tokens, what the app may ask for.
- `auth.issueTargetToken({ audience, target })` issues an access token restricted to one resource, with the user's permissions on it in `scope`, so an API can check access from the JWT alone.
- `auth.grants.list({ type, audience })` keeps grants on one resource type and fills `Grant.effective_scopes` with the permissions on that API.
- `auth.admin.grants.invite` and `auth.admin.grants.block` manage invitations and blocks with the private key.
- `auth.oauth.revokeToken` (RFC 7009) and `auth.oauth.introspectToken` (RFC 7662).
- `auth.oauth.refreshToken` accepts `scope` to narrow the new access token, `resource`, and `target` to restrict it to one resource.
- `auth.admin.oauthClients.create` and `update` accept `scopes` to limit the permissions an app may ask for. `OAuthApp.scopes` lists them; empty means any.
- `OAuthAuthorization.resource_server` and `OAuthUserGrant.resource_server` name the API the app asked access to, with the requested permissions and their descriptions.
- `OAuthDiscovery` lists the revocation and introspection endpoints, `claims_supported`, `acr_values_supported` and the other metadata the server announces.
- OAuth errors in the RFC 6749 format (`{ error, error_description }`) come back as `NulvlessError` with `code` and `message`. `OAuthErrorCode` lists their codes.

### Changed

- `Role.scopes`, `Grant.scopes`, `Invite.scopes`, `SetGrantParams.scopes`, `CreateRoleParams.scopes` and `UpdateRoleParams.scopes` are `Scope[]` — `{ resource_server, value }` — instead of strings. `Role.full_access` and `CreateRoleParams.full_access` grant every permission of every API.
- Resources are `type:id`, such as `org:l6tbwq349d20z18xnkc3ukyl`; `Role.context` is the resource type.
- `auth.grants.list(context)` is now `auth.grants.list({ type, audience })`.
- `auth.oauth.getAuthorization` works without a session: when the app sent `prompt=none` it answers only `redirect.uri`, carrying `error=login_required`. Call it before showing the sign-in page and follow `redirect.uri` when present.
- PKCE is optional for confidential apps: `OAuthAuthorizeParams.code_challenge` and `ExchangeOAuthCodeParams.code_verifier` are optional.

### Removed

- `auth.grants.invite`, `auth.grants.revoke`, `auth.grants.block` and `auth.grants.update`: the API no longer lets a user manage grants with their own session. Use `auth.admin.grants.invite`, `auth.admin.grants.block`, `auth.admin.grants.set` and `auth.admin.grants.delete` from your backend.
- `cannot_scopes` on roles, grants and invites, which the API never returned.
- `InviteParams`, `RevokeGrantParams`, `BlockGrantParams` and `UpdateGrantParams`. `InviteGrantsParams` replaces `InviteParams`.
- The `forbidden_special_role_required` and `cannot_leave_owner_access` error codes, which the API no longer returns.

## [0.4.1] - 2026-11-16

### Fixed

- `auth.signOut('others')` in the browser no longer signs out the current device. It ends every other session and keeps this one stored, without emitting `signed-out` or removing the account from the list.

## [0.4.0] - 2026-11-15

### Added

- `es-MX` (Mexico) and `es-CO` (Colombia) are available as languages for API requests and communication templates.

### Removed

- `es-419` is no longer a language. Templates saved in `es-419` are now `es-MX`. Use `es-MX` or `es-CO` instead; other Spanish variants the API does not support fall back to `es-MX`.

## [0.3.0] - 2026-11-11

### Added

- `es-419`, `es-ES`, `es-AR`, `fr-FR`, `fr-CA`, `de-DE` and `ko-KR` are available as languages for API requests and communication templates.

### Changed

- `Language` and `TemplateLanguage` accept the new languages. `TemplateLanguage` is now the same type as `Language`. Code that handles every value of either type, such as an exhaustive `switch`, has to handle the new ones.

## [0.2.2] - 2026-11-07

### Added

- `pt-PT` is available as a language for API requests and communication templates.

## [0.2.1] - 2026-11-05

### Added

- `Session.oauth_client_id` names the OAuth app that opened the session, such as the Nulvless CLI. It is empty for sessions opened by signing in to the project directly.

## [0.2.0] - 2026-11-05

A template is now one record per channel and slug, holding one translation per language.

### Added

- `comms.templates.putTranslation(channel, slug, language, { subject, content })` creates or replaces the translation of one language, and creates the template when it does not exist.
- `comms.templates.deleteTranslation(channel, slug, language)` deletes one language. Deleting the last one deletes the template.
- `Template.translations` lists every language with its `subject`, `content`, `last_submission`, `created_at` and `updated_at`. `TemplateTranslation` and `TranslationParams` are exported.
- `Template.customized` is `false` for a platform default the project never changed.
- `TemplateFilters.authored` leaves customized platform templates out of `comms.templates.list`.

### Changed

- `comms.templates.get(channel, slug)` returns the template with every translation. It no longer takes a language.
- `comms.templates.update(channel, slug, params)` changes only `name`, `description`, `url` and `config`. Change a subject or content with `putTranslation`.
- `comms.templates.delete(channel, slug)` deletes the template in every language. It no longer takes a language; use `deleteTranslation` for one.
- `comms.templates.list` returns one item per template. Its translations come without `content`.
- `comms.templates.create` fails when the channel already has the slug, instead of adding a language.

### Removed

- `Template.id`, `Template.language`, `Template.subject`, `Template.content` and `Template.last_submission`. They live on each translation now.
- `TemplateFilters.language`.

## [0.1.7] - 2026-11-04

### Added

- `auth.oauth.authorize` accepts the OpenID Connect `prompt` and `max_age` parameters. `prompt: 'login'` or a `max_age` ask the user to confirm their identity again before the app gets access.
- `OAuthAuthorization` returns the `prompt` and `max_age` the app sent.
- `OAuthApp`, `RegisterOAuthAppParams` and `UpdateOAuthAppParams` carry `default_max_age`, the OpenID Connect `max_age` a client applies when the request sends none.
- `login_required` in the error codes: approving a consent fails with it until the user confirms their identity.

## [0.1.6] - 2026-10-20

### Added

- `auth.factors.enroll` accepts `phone` for `sms_otp`, so an SMS factor can use a number other than the user's. A user can hold several authenticator apps and SMS factors, up to 10 combined.
- `auth.challenges.change` accepts `factor_id`, to choose which SMS factor receives the code.
- `mfa_factors_limit_reached`, `mfa_phone_already_enrolled` and `mfa_phone_not_supported` in `AuthErrorCode`.

### Changed

- `auth.challenges.create` takes `{ type, factor_id }` instead of the method string: `create({ type: 'totp' })`. `factor_id` chooses which SMS factor receives the code.

## [0.1.5] - 2026-10-20

### Fixed

- `comms` calls from `createServerClient` go to `/comms`, the path the gateway serves. They were sent to `/notifications`, which the gateway does not route.

## [0.1.4] - 2026-10-19

### Added

- `ErrorCode` types every `error.code` the SDK can return, grouped as `SdkErrorCode`, `GatewayErrorCode`, `AuthErrorCode` and `CommsErrorCode`, so editors autocomplete them. Any other string is still accepted, so codes added later keep compiling. `EdgeFunctionErrorCode` lists the codes an edge function invocation answers with.

## [0.1.2] - 2026-10-19

### Added

- `User.password_enabled` tells whether the user has a password set, regardless of the sign-in methods enabled on the platform. Use it to choose between creating and changing a password.

### Fixed

- `Challenge.preferred` includes `'link'` and `Challenge.token` can be `null`, matching what the API returns when a confirmation link was sent.

## [0.1.1] - 2026-10-19

### Added

- `auth.admin.users.create` accepts `email_verified` and `phone_verified` to create a user with those credentials already verified; when every credential sent is verified, no confirmation is sent.

## [0.1.0] - 2026-10-16

Initial release.

### Added

- `createClient` (browser, public key) and `createServerClient` (server, private key).
- Auth: sign-up, password and OTP sign-in, social sign-in and account linking, ID token sign-in, password recovery, session validation and sign-out.
- Challenges, MFA factors, recovery codes and sudo elevation (`auth.challenges`, `auth.factors`, `auth.sessions`).
- Current-user profile, identities and credential updates (`auth.users`, `auth.security`).
- OAuth 2.1 / OpenID Connect provider (`auth.oauth`).
- Resource grants (`auth.grants`) and platform administration (`auth.admin`) on the server client.
- Transactional email and SMS, and template management (`comms`) on the server client.
- Browser session management: pluggable storage, automatic token renewal coordinated across tabs, multi-account and auth events.
- `NulvlessResult` return type with an opt-in `throwErrors` / `NulvlessException` strategy.
- `forwardUserHeaders` and `applyAuthCacheHeaders` helpers for server-side use.
