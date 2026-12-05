import { buildHealthResponse } from "@ordershield/shared";

export const dynamic = "force-dynamic";

const VERSION = process.env.npm_package_version ?? "0.0.0";

export function GET(): Response {
  return Response.json(buildHealthResponse("web", VERSION));
}
