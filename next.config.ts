import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

function resolveWorkspaceRoot(): string {
  // In a worktree (.worktrees/<name>), node_modules lives in the parent repo.
  const parentRepo = path.resolve(process.cwd(), "../..");
  if (
    fs.existsSync(path.join(parentRepo, "node_modules", "next", "package.json"))
  ) {
    return parentRepo;
  }
  return process.cwd();
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
    instantInsights: {
      // Every screen waits for the signed-in user before it renders, so
      // navigations block on request-time data by design. Validate a route only
      // when it opts in with `export const instant = true`.
      validationLevel: "manual-warning",
    },
  },
  turbopack: {
    root: resolveWorkspaceRoot(),
  },
};

export default nextConfig;
