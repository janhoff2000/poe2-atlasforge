const releases = "https://github.com/janhoff2000/poe2-atlasforge/releases";

// The updater feed points at update.exe. New installs need the full NSIS package.
export async function installerUrl(request = fetch): Promise<string> {
  try {
    const response = await request(releases + "/latest/download/latest.json", {
      headers: { "User-Agent": "Atlasforge-website" },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const feed: { version?: unknown } = await response.json();
      const version = feed.version;
      if (typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version)) {
        return releases + "/download/v" + version + "/Atlasforge-" + version + "-setup.exe";
      }
    }
  } catch (error) {
    console.error("Could not read the Atlasforge release feed", error);
  }
  return releases + "/latest";
}

export default {
  async fetch(request: Request, env: { ASSETS: { fetch(request: Request): Promise<Response> } }) {
    if (new URL(request.url).pathname !== "/download") return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    return new Response(null, {
      status: 302,
      headers: { Location: await installerUrl(), "Cache-Control": "no-store" },
    });
  },
};
