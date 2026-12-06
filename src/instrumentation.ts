import type { Instrumentation } from "next";

/**
 * Server-side observability hook. Errors are emitted as structured JSON so any
 * log drain can ingest them. To export traces with OpenTelemetry, install
 * `@vercel/otel` (works on any host) and call `registerOTel({ serviceName })`
 * inside `register()`; see docs/ARCHITECTURE.md#observability.
 */
export async function register() {}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const err = error as Error & { digest?: string };
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "error",
      msg: "request_error",
      digest: err.digest,
      name: err.name,
      message: err.message,
      path: request.path,
      method: request.method,
      routeType: context.routeType,
      routePath: context.routePath,
    }),
  );
};
