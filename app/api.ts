export type Role = 'admin' | 'manager' | 'staff' | 'viewer'
export type Session = { id: string; csrf: string; role: Role }
export type Envelope<T> = { data: T; pagination?: { total: number; page: number; pageSize: number } }
export async function api<T>(path: string, method = 'GET', csrf?: string, body?: unknown): Promise<Envelope<T>> {
  const response = await fetch('/api/v1/' + path, {
    method,
    headers: {
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload = await response.json() as Envelope<T> & { error?: { code: string } }
  if (!response.ok) throw new Error(payload.error?.code ?? 'service_unavailable')
  return payload
}
