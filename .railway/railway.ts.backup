import { defineRailway, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "si-arsip-api";
export default defineRailway(() => {
  const siArsipApi = service("si-arsip-api", {
    build: { buildCommand: "npm ci --include=dev && npm run build", buildEnvironment: "V3", builder: "NIXPACKS" },
    start: "npm run server",
    healthcheck: "/api/health",
    replicas: { "asia-southeast1-eqsg3a": 1 },
  });

  return project("si-arsip", {
    variables: { managed: false },
    resources: [siArsipApi],
  });
});
