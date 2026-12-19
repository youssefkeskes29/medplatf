/**
 * keycloak-js needs crypto.randomUUID and crypto.subtle.digest for PKCE. Browsers only
 * expose those on secure origins, so a plain-HTTP deployment such as
 * http://10.0.0.5:3000 could not sign in at all. This fills in exactly those two
 * calls, and does nothing on HTTPS or localhost.
 *
 * PKCE only needs a hash of a random verifier, and getRandomValues is still available
 * on insecure origins, so this adds no weakness beyond plain HTTP itself.
 */
const K = new Uint32Array(64)
{
  const fractionBits = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0
  let found = 0
  for (let n = 2; found < 64; n++) {
    let prime = true
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false
    if (prime) K[found++] = fractionBits(Math.cbrt(n))
  }
}

export function sha256(message: Uint8Array): Uint8Array {
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const padded = new Uint8Array((((message.length + 8) >> 6) + 1) * 64)
  padded.set(message)
  padded[message.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor((message.length * 8) / 2 ** 32))
  view.setUint32(padded.length - 4, (message.length * 8) >>> 0)

  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  const w = new Uint32Array(64)
  for (let block = 0; block < padded.length; block += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(block + t * 4)
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)
      w[t] = w[t - 16] + s0 + w[t - 7] + s1
    }
    let [a, b, c, d, e, f, g, i] = h
    for (let t = 0; t < 64; t++) {
      const t1 = (i + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) | 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      i = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0
    }
    ;[a, b, c, d, e, f, g, i].forEach((value, index) => { h[index] += value })
  }

  const digest = new Uint8Array(32)
  const out = new DataView(digest.buffer)
  h.forEach((value, index) => out.setUint32(index * 4, value))
  return digest
}

export function randomUuid(): `${string}-${string}-${string}-${string}-${string}` {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function installInsecureOriginCrypto() {
  if (typeof crypto.randomUUID === 'undefined') {
    Object.defineProperty(crypto, 'randomUUID', { value: randomUuid })
  }
  if (typeof crypto.subtle === 'undefined') {
    Object.defineProperty(crypto, 'subtle', {
      value: {
        digest: async (_algorithm: string, data: Uint8Array) => sha256(new Uint8Array(data)).buffer,
      },
    })
  }
}
