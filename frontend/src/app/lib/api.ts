export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function apiRequest<T>(path: string, body?: unknown, requestId?: string): Promise<T> {
  const response = await fetch(
    '/api/v1/' + path,
    body === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(requestId ? { 'Request-Id': requestId } : {}),
          },
          body: JSON.stringify(body),
        },
  ).catch(() => {
    throw new Error('서버에 연결하지 못했습니다. 입력을 유지했습니다. 연결이 복구되면 같은 내용으로 다시 시도하세요.')
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof data?.detail === 'string' ? data.detail : '서버 응답을 확인하지 못했습니다. 입력을 유지했습니다.',
    )
  }
  return data
}
