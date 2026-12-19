import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { BsDateRangeError } from './bsDate';
import { UnauthorizedError } from './auth';

export interface ApiErrorShape {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, { status });
}

export function jsonError(
  code: string,
  message: string,
  status = 400,
  details?: unknown
): NextResponse<ApiErrorShape> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export function handleApiError(err: unknown): NextResponse<ApiErrorShape> {
  if (err instanceof UnauthorizedError) {
    return jsonError('UNAUTHORIZED', err.message, 401);
  }
  if (err instanceof ZodError) {
    return jsonError(
      'VALIDATION_ERROR',
      err.issues[0]?.message ?? 'Invalid request payload',
      400,
      err.flatten()
    );
  }
  if (err instanceof BsDateRangeError) {
    return jsonError(err.code, err.message, 400);
  }
  if (err && typeof err === 'object' && 'code' in err) {
    const anyErr = err as { code?: unknown; message?: unknown; keyPattern?: unknown };
    if (anyErr.code === 11000) {
      return jsonError('DUPLICATE', 'A record with these values already exists.', 409, anyErr.keyPattern);
    }
    if (anyErr.code === 'NOT_FOUND') {
      return jsonError('NOT_FOUND', String(anyErr.message ?? 'Resource not found'), 404);
    }
    if (anyErr.code === 'CONFLICT') {
      return jsonError('CONFLICT', String(anyErr.message ?? 'Conflict'), 409);
    }
    if (anyErr.code === 'BAD_REQUEST') {
      return jsonError('BAD_REQUEST', String(anyErr.message ?? 'Bad request'), 400);
    }
  }
  if (err instanceof Error) {
    if (err.name === 'CastError') {
      return jsonError('INVALID_ID', 'Invalid identifier provided.', 400);
    }
    console.error('[API ERROR]', err);
    return jsonError(
      'INTERNAL_ERROR',
      process.env.NODE_ENV === 'production' ? 'Something went wrong.' : err.message,
      500
    );
  }
  console.error('[API ERROR]', err);
  return jsonError('INTERNAL_ERROR', 'Something went wrong.', 500);
}

export class AppError extends Error {
  public readonly code: 'NOT_FOUND' | 'CONFLICT' | 'BAD_REQUEST';
  constructor(code: 'NOT_FOUND' | 'CONFLICT' | 'BAD_REQUEST', message: string) {
    super(message);
    this.code = code;
    this.name = 'AppError';
  }
}
