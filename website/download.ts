const releases = "https://github.com/janhoff2000/poe2-atlasforge/releases";

// The updater feed points at update.exe. New installs need the full NSIS package.
export async function installerUrl(request = fetch): Promise<string> {
  try {
    const response = await request(releases + "/latest/download/latest.json", {
      headers: { "User-Agent": "Wraeforge-website" },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const feed: { version?: unknown; installer?: unknown } = await response.json();
      const version = feed.version;
      if (typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version)) {
        // Releases through 0.1.8 only advertised the updater and used the old setup name.
        const installer = feed.installer ?? `Atlasforge-${version}-setup.exe`;
        if (
          installer === `Wraeforge-${version}-setup.exe` ||
          installer === `Atlasforge-${version}-setup.exe`
        ) {
          return releases + "/download/v" + version + "/" + installer;
        }
      }
    }
  } catch (error) {
    console.error("Could not read the Wraeforge release feed", error);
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
