export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
export const bearer = (request) => request.headers.get('authorization')?.replace(/^Bearer /i, '') || ''

export const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

/** Reads an image upload, checking type and size. */
export async function readImage(request) {
  const type = request.headers.get('content-type')?.split(';')[0]
  if (!IMAGE_TYPES[type]) throw new HttpError(415, 'Use a PNG, JPG or WebP image.')
  const body = await request.arrayBuffer()
  if (body.byteLength > MAX_IMAGE_BYTES) throw new HttpError(413, 'Image must be under 2 MB.')
  return { body, type, ext: IMAGE_TYPES[type] }
}
