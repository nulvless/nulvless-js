type NodeHeaders = Record<string, string | string[] | undefined>

interface NodeRequest {
  headers: NodeHeaders
  socket?: { remoteAddress?: string | undefined }
}

function headerOf(req: Request | NodeRequest, name: string): string | undefined {
  if (typeof Request !== 'undefined' && req instanceof Request) {
    return req.headers.get(name) || undefined
  }

  const value = (req as NodeRequest).headers[name]
  return (Array.isArray(value) ? value[0] : value) || undefined
}

function clientIpOf(req: Request | NodeRequest): string | undefined {
  return (
    headerOf(req, 'cf-connecting-ip') ??
    headerOf(req, 'x-real-ip') ??
    headerOf(req, 'x-forwarded-for')?.split(',')[0]?.trim() ??
    ((req as NodeRequest).socket?.remoteAddress || undefined)
  )
}

/**
 * Builds the headers that tell the auth service who the end user is when your
 * backend calls it on their behalf: their bearer token, their IP address, their
 * browser's user agent and, when the browser sent it, their `nlv-device-id`.
 * Sessions opened this way show the user's device and location instead of your
 * server's.
 *
 * The IP is read from `cf-connecting-ip`, then `x-real-ip`, then the first
 * address of `x-forwarded-for`, then the socket. Only the private key is trusted
 * to report it, so it has no effect from `createClient`.
 *
 * Accepts:
 * - **Web `Request`** — Next.js App Router, Cloudflare Workers, Deno
 * - **Node.js `IncomingMessage`** — Express, Next.js Pages Router, Fastify raw
 *
 * @example
 * // Next.js App Router
 * export async function POST(request: Request) {
 *   const { data } = await nulvless.auth.signIn(params, {
 *     headers: forwardUserHeaders(request),
 *   })
 * }
 *
 * @example
 * // Express / Next.js Pages Router
 * app.post('/login', async (req, res) => {
 *   const { data } = await nulvless.auth.signIn(params, {
 *     headers: forwardUserHeaders(req),
 *   })
 * })
 */
export function forwardUserHeaders(req: Request | NodeRequest): Record<string, string> {
  const authorization = headerOf(req, 'authorization')
  const ip = clientIpOf(req)
  const userAgent = headerOf(req, 'user-agent')
  const deviceId = headerOf(req, 'nlv-device-id')

  return {
    ...(authorization ? { authorization } : {}),
    ...(ip ? { 'nlv-forwarded-for': ip } : {}),
    ...(userAgent ? { 'nlv-forwarded-user-agent': userAgent } : {}),
    ...(deviceId ? { 'nlv-device-id': deviceId } : {}),
  }
}
