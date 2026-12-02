import { forwardUserHeaders } from '../helpers/forward-user-headers'

describe('forwardUserHeaders', () => {
  const browserHeaders = {
    authorization: 'Bearer user-token',
    'user-agent': 'Mozilla/5.0',
    'x-forwarded-for': '203.0.113.7, 10.0.0.1',
    'nlv-device-id': 'device-a',
    cookie: 'session=secret',
    'accept-language': 'pt-BR',
  }

  const forwarded = {
    authorization: 'Bearer user-token',
    'nlv-forwarded-for': '203.0.113.7',
    'nlv-forwarded-user-agent': 'Mozilla/5.0',
    'nlv-device-id': 'device-a',
  }

  it('reports the end user from a Web Request', () => {
    expect(forwardUserHeaders(new Request('https://app.co/login', { headers: browserHeaders }))).toEqual(forwarded)
  })

  it('reports the end user from a Node request', () => {
    expect(forwardUserHeaders({ headers: browserHeaders })).toEqual(forwarded)
  })

  it('prefers the address the edge resolved over x-forwarded-for', () => {
    const headers = { 'cf-connecting-ip': '198.51.100.4', 'x-real-ip': '192.0.2.9', 'x-forwarded-for': '203.0.113.7' }

    expect(forwardUserHeaders({ headers })).toEqual({ 'nlv-forwarded-for': '198.51.100.4' })
    expect(forwardUserHeaders({ headers: { ...headers, 'cf-connecting-ip': undefined } })).toEqual({
      'nlv-forwarded-for': '192.0.2.9',
    })
  })

  it('takes the socket address when no proxy reported one', () => {
    expect(forwardUserHeaders({ headers: {}, socket: { remoteAddress: '192.0.2.1' } })).toEqual({
      'nlv-forwarded-for': '192.0.2.1',
    })
  })

  it('takes the first value of a repeated Node header', () => {
    expect(forwardUserHeaders({ headers: { 'user-agent': ['Mozilla/5.0', 'curl/8.0'] } })).toEqual({
      'nlv-forwarded-user-agent': 'Mozilla/5.0',
    })
  })

  it('skips headers that are missing or empty', () => {
    expect(forwardUserHeaders({ headers: { 'user-agent': undefined, authorization: '' } })).toEqual({})
  })
})
