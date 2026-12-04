import "server-only";
import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { UnauthorizedError } from "@/lib/auth/session";

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

// Wrap route handlers so auth/validation/config errors map to consistent JSON responses.
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      unstable_rethrow(err);
      if (err instanceof UnauthorizedError) return jsonError("Sign in required", 401);
      if (err instanceof ZodError) return jsonError("Invalid request", 400, { issues: err.issues });
      if (err instanceof NotConfiguredError) return jsonError(err.message, 503, { notConfigured: true });
      console.error(err);
      return jsonError("Something went wrong", 500);
    }
  };
}

export class NotConfiguredError extends Error {
  constructor(feature: string, envVars: string[]) {
    super(`${feature} is not configured. Set ${envVars.join(", ")} in your environment.`);
  }
}
