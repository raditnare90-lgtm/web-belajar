import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { resolve } from "node:path";
import express, { type Request, type RequestHandler } from "express";
import cors from "cors";
import helmet, { type HelmetOptions } from "helmet";
import { pinoHttp } from "pino-http";
import { toNodeHandler } from "better-auth/node";
import { env, trustProxySetting } from "./config/env";
import { auth, CLIENT_IP_HEADER } from "./lib/auth";
import { logger as defaultLogger, type Logger } from "./lib/logger";
import { requestContext } from "./lib/request-context";
import { limitAuthBody } from "./middleware/body";
import { errorHandler, notFound } from "./middleware/error-handler";
import { apiRouter } from "./routes";

const SENSITIVE_QUERY = /token|code|secret|password|signature|key/i;

// Path plus query, with values of credential-like parameters (Better Auth's
// verification tokens, OAuth codes) blanked out before they reach a log.
function safeUrl(url: string) {
  const [path, query] = url.split("?", 2);
  if (!query) return path;
  const params = new URLSearchParams(query);
  for (const key of params.keys())
    if (SENSITIVE_QUERY.test(key)) params.set(key, "[redacted]");
  return `${path}?${params.toString()}`;
}

function originalUrl(req: IncomingMessage) {
  return (req as Partial<Request>).originalUrl ?? req.url ?? "";
}

// Handles both ESM and CJS/Vercel TypeScript interop for helmet's default export.
type HelmetFn = (options?: Readonly<HelmetOptions>) => RequestHandler;
const createHelmet: HelmetFn =
  typeof helmet === "function"
    ? (helmet as unknown as HelmetFn)
    : (helmet as unknown as { default: HelmetFn }).default;

export function createApp({
  logger = defaultLogger,
}: { logger?: Logger } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxySetting());

  app.use(
    createHelmet({
      // Browser clients (TRUSTED_ORIGINS) are other origins of the same site.
      crossOriginResourcePolicy: { policy: "same-site" },
      contentSecurityPolicy: {
        directives: {
          "img-src": ["'self'", "data:", "https://upload.wikimedia.org"],
        },
      },
    }),
  );

  // Request ID + AsyncLocalStorage first, so every later log line (including
  // the access log below and anything a service writes) carries reqId.
  app.use(requestContext);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      // The logger's mixin already adds reqId/userId; keep the request object small.
      serializers: {
        req: (req) => ({
          method: req.method,
          url: safeUrl(req.originalUrl ?? req.url),
          remoteAddress: req.remoteAddress,
        }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (req, res, err) => {
        if (err || res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        // Liveness probes would flood the log at info. Routers rewrite
        // req.url, so match on the original path.
        if (originalUrl(req).startsWith("/api/health")) return "debug";
        return "info";
      },
      customSuccessMessage: (req, res, responseTime) =>
        `${req.method} ${safeUrl(originalUrl(req))} ${res.statusCode} ${Math.round(responseTime)}ms`,
      customErrorMessage: (req, res) =>
        `${req.method} ${safeUrl(originalUrl(req))} ${res.statusCode}`,
    }),
  );

  // The native app is not subject to CORS. Browser origins listed in
  // TRUSTED_ORIGINS may call the API with cookies; other origins get no CORS
  // headers, so browsers block them.
  app.use(
    cors({
      origin: env.browserOrigins,
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"],
      exposedHeaders: ["X-Request-Id", "Location"],
      maxAge: 600,
    }),
  );

  // Better Auth sees only headers, not the socket. Hand it the client IP
  // Express resolved (honoring TRUST_PROXY) in a header we always overwrite,
  // so its per-IP rate limits work and cannot be spoofed by the client.
  app.use((req, _res, next) => {
    req.headers[CLIENT_IP_HEADER] = req.ip ?? req.socket.remoteAddress ?? "";
    next();
  });

  // Better Auth owns /api/auth/*: sign-up, sign-in, session, sign-out, admin.
  // It reads the raw body itself, so no JSON parser may run before it, and
  // limitAuthBody caps that body's size first.
  app.all("/api/auth/*splat", limitAuthBody, toNodeHandler(auth));

  app.use("/api", apiRouter);

  const publicDir = [
    resolve(import.meta.dirname, "../public"),
    resolve(process.cwd(), "public"),
    resolve(process.cwd(), "apps/api/public"),
  ].find((dir) => existsSync(dir));
  if (publicDir) {
    app.use(express.static(publicDir));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

export default createApp();
