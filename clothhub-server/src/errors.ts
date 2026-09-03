import { ZodError } from 'zod'

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message)
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return { status: error.status, body: { error: error.message, details: error.details } }
  }
  if (error instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: '请求数据不合法',
        details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    }
  }
  if (error instanceof Error && /SQLITE_CONSTRAINT/.test(error.message)) {
    return { status: 409, body: { error: '请求与已有数据冲突' } }
  }
  return { status: 500, body: { error: '服务器内部错误' } }
}
