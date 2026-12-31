const encoder = new TextEncoder()

function decode(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

async function key(master: string) {
  const raw = decode(master)
  if (raw.byteLength !== 32) throw new Error('渠道加密密钥配置错误')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

function parameters(version: 'v1' | 'v2', workspace: string, channel: string, iv: Uint8Array<ArrayBuffer>) {
  const additionalData = encoder.encode(JSON.stringify(['sharex.connection.' + version, workspace, channel]))
  return { name: 'AES-GCM', iv, additionalData, tagLength: 128 }
}

export async function seal(
  master: string,
  workspace: string,
  channel: string,
  credentials: Record<string, string>,
): Promise<string> {
  // The old scheduler only understands v1. It must reject time-limited
  // grants after a rollback, even if the underlying provider token still works.
  const version = Object.hasOwn(credentials, '__expiresAt') ? 'v2' : 'v1'
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = encoder.encode(JSON.stringify(credentials))
  const ciphertext = await crypto.subtle.encrypt(parameters(version, workspace, channel, iv), await key(master), bytes)
  // The authentication tag is appended by Web Crypto. Credential fields are size-limited.
  return version + '.' + btoa(String.fromCharCode(...iv, ...new Uint8Array(ciphertext)))
}

export async function unseal(
  master: string,
  workspace: string,
  channel: string,
  ciphertext: string,
): Promise<Record<string, string>> {
  const version = ciphertext.slice(0, 2)
  if ((version !== 'v1' && version !== 'v2') || ciphertext[2] !== '.') throw new Error('不支持的凭据格式')
  const bytes = decode(ciphertext.slice(3))
  const params = parameters(version, workspace, channel, bytes.subarray(0, 12))
  const plaintext = await crypto.subtle.decrypt(params, await key(master), bytes.subarray(12))
  const credentials: unknown = JSON.parse(new TextDecoder().decode(plaintext))
  if (
    !credentials ||
    typeof credentials !== 'object' ||
    Array.isArray(credentials) ||
    (version === 'v2' && !Object.hasOwn(credentials, '__expiresAt')) ||
    Object.values(credentials).some((value) => typeof value !== 'string')
  )
    throw new Error('凭据格式错误')
  return credentials as Record<string, string>
}
