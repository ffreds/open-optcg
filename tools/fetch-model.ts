import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

// The learned model is released on the upstream repository; a fork serving
// its own copy of the app still fetches it from there unless told otherwise.
const REPO = process.env.MODEL_REPO ?? "daavoo/open-optcg";
const TAG_PREFIX = "model-";
const webRoot = join(process.cwd(), "packages/web/src");

interface Release {
  tag_name: string;
  draft: boolean;
  assets: { name: string; browser_download_url: string }[];
}

const headers: Record<string, string> = {
  Accept: "application/vnd.github+json",
  ...(process.env.GITHUB_TOKEN
    ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {}),
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

async function download(url: string, path: string): Promise<number> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${response.statusText}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(path, bytes);
  return bytes.byteLength;
}

const wanted = process.argv[2];
const release = wanted
  ? await getJson<Release>(
      `https://api.github.com/repos/${REPO}/releases/tags/${wanted}`,
    )
  : (
      await getJson<Release[]>(
        `https://api.github.com/repos/${REPO}/releases?per_page=100`,
      )
    ).find((r) => !r.draft && r.tag_name.startsWith(TAG_PREFIX));
if (!release) {
  throw new Error(`No ${TAG_PREFIX}* release on ${REPO}`);
}

const pack = release.assets.find((a) => a.name === "scorer-model.json");
if (!pack) {
  throw new Error(`${release.tag_name} has no scorer-model.json asset`);
}
const packBytes = await download(
  pack.browser_download_url,
  join(webRoot, "scorer-model.json"),
);
console.log(
  `${release.tag_name}: scorer-model.json (${Math.round(packBytes / 1024)} KB)`,
);

const adaptersRoot = join(webRoot, "scorer-adapters");
await rm(adaptersRoot, { recursive: true, force: true });
await mkdir(adaptersRoot, { recursive: true });
for (const asset of release.assets) {
  const deck = /^scorer-adapter-(.+\.json)$/.exec(asset.name)?.[1];
  if (!deck) continue;
  const bytes = await download(
    asset.browser_download_url,
    join(adaptersRoot, deck),
  );
  console.log(
    `${release.tag_name}: ${asset.name} (${Math.round(bytes / 1024)} KB)`,
  );
}

// Clear stale deck-standings.json when a release omits it so standings match the fetched model.
const standings = release.assets.find((a) => a.name === "deck-standings.json");
const standingsPath = join(webRoot, "deck-standings.json");
if (standings) {
  const bytes = await download(standings.browser_download_url, standingsPath);
  console.log(
    `${release.tag_name}: deck-standings.json (${Math.round(bytes / 1024)} KB)`,
  );
} else {
  await rm(standingsPath, { force: true });
  console.log(
    `${release.tag_name}: no deck-standings.json; the Community shelf keeps its authored order`,
  );
}
