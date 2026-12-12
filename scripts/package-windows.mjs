import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const desktop = new URL("../desktop/", import.meta.url);
const destination = new URL(
  "../delivery/Fast-IFC-2.7.0-Windows-x64.exe",
  import.meta.url,
);
const app = new URL("app/", desktop);
await rm(app, { recursive: true, force: true });
await cp(new URL("../dist/", import.meta.url), app, { recursive: true });
await cp(new URL("../LICENSE", import.meta.url), new URL("LICENSE", app));
const index = new URL("index.html", app);
await writeFile(
  index,
  (await readFile(index, "utf8")).replace(
    /<link[^>]*href="https:\/\/fonts\.[^"]*"[^>]*>/g,
    "",
  ),
);
await mkdir(new URL("../delivery/", import.meta.url), { recursive: true });
await cp(new URL("../LICENSE", import.meta.url), new URL("../delivery/LICENSE", import.meta.url));

const go = process.env.IFC_GO || "go";
const cwd = fileURLToPath(desktop);
execFileSync(
  go,
  [
    "run",
    "github.com/akavel/rsrc@v0.10.2",
    "-arch",
    "amd64",
    "-manifest",
    "windows.manifest",
    "-ico",
    "icon.ico",
    "-o",
    "resources_windows_amd64.syso",
  ],
  { cwd, stdio: "inherit" },
);
execFileSync(
  go,
  [
    "build",
    "-buildvcs=false",
    "-mod=readonly",
    "-trimpath",
    "-ldflags=-s -w -H=windowsgui",
    "-o",
    fileURLToPath(destination),
    ".",
  ],
  {
    cwd,
    env: { ...process.env, GOOS: "windows", GOARCH: "amd64", CGO_ENABLED: "0" },
    stdio: "inherit",
  },
);
console.log("Executável gerado em delivery/Fast-IFC-2.7.0-Windows-x64.exe");
