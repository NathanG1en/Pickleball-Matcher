import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = defineCloudflareConfig({});
config.buildCommand = "node scripts/build-for-cloudflare.mjs";

export default config;
