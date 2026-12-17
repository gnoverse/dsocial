import fs from "fs";
import path from "path";

// Android push notifications go through Firebase (FCM), which needs google-services.json at build time.
// The file is not in the repository: a build uses it when GOOGLE_SERVICES_JSON names it or when it is
// in this folder, and builds without it otherwise (push notifications then fail on Android).
const googleServicesJson = (projectRoot) => {
  if (process.env.GOOGLE_SERVICES_JSON) return process.env.GOOGLE_SERVICES_JSON;
  if (fs.existsSync(path.join(projectRoot, "google-services.json"))) return "./google-services.json";
  return undefined;
};

export default ({ config, projectRoot }) => {
  // Release builds (preview, local-production, production) offer onyx-1 only: see src/constants/networks.ts.
  config = { ...config, extra: { ...config.extra, releaseNetworks: process.env.MY_ENVIRONMENT === "production" } };
  const android = { ...config.android, googleServicesFile: googleServicesJson(projectRoot) };
  if (process.env.MY_ENVIRONMENT === "production") {
    return {
      ...config,
      ios: {
        ...config.ios,
        googleServicesFile: process.env.GOOGLESERVICES_INFO_PLIST,
      },
      android,
    };
  } else {
    return {
      ...config,
      android,
    };
  }
};
