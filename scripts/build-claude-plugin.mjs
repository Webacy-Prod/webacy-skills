#!/usr/bin/env node
// Builds the Webacy plugin for Claude (claude.ai, Cowork and Claude Code).
//
// Output: plugins/webacy/ (committed, because Anthropic's directory reads a plugin
// folder from a public GitHub repository) and dist/webacy-claude-plugin.zip (for
// claude.ai > Customize > Plugins > Upload plugin; git-ignored).
//
// Sources (hand-edited): src/claude-plugin/{plugin.json,mcp.json,README.md,connect.md,
// skills/*.md}, the "Reading results" and "Errors and limits" sections of
// src/guide.md, the ChatGPT plugin's logo, and the root LICENSE. Each skill is its
// own file plus those guide sections plus connect.md.
//
// The skills name tools but don't copy the synced tool table: Claude reads tool
// descriptions from the server, and a weekly sync must not change a released
// plugin version. Validation checks the names against skills/webacy/SKILL.md.
//
// Usage: node scripts/build-claude-plugin.mjs [--check]
//   --check  write nothing; fail if plugins/webacy/ differs from the sources
// CLAUDE_PLUGIN_OUT_DIR sends both outputs to another directory (tests use it).
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fail } from "./lib.mjs";
import { parseFrontmatter, pngSize, toolsFromSkill, createZip } from "./plugin-package.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const p = (...parts) => join(ROOT, ...parts);

const PLUGIN_DIR = p("plugins", "webacy");
const ZIP_NAME = "webacy-claude-plugin.zip";
const MCP_CONFIG = {
  mcpServers: { webacy: { type: "http", url: "https://api.webacy.com/mcp" } },
};
const GUIDE_SECTION = "## Reading results";

// Directory limits. Copied by hand: last checked 2026-12-15 against
// https://claude.com/docs/plugins/pre-submission-checklist
const LIMITS = { textBytes: 256 * 1024, readmeWords: 40, name: 64, description: 1024 };

// Operating system litter the directory blocks.
const SYSTEM_FILE = /^(\.DS_Store|Thumbs\.db|desktop\.ini|__MACOSX)$/i;

// ---------------------------------------------------------------------------
// Validation. Returns a list of problems; an empty list means ready to ship.

// Words in a README, not counting code blocks (the directory's rule).
function countWords(markdown) {
  return markdown.replace(/^```[\s\S]*?^```/gm, "").split(/\s+/).filter((w) => /\w/.test(w)).length;
}

// `files` is a Map of path -> Buffer; `knownTools` the tool names the server has.
function validatePackage(files, knownTools) {
  const errors = [];
  const err = (msg) => errors.push(msg);
  const text = (path) => files.get(path)?.toString("utf8") ?? "";
  const json = (path) => {
    try {
      return JSON.parse(text(path));
    } catch {
      err(`${path} is missing or not valid JSON`);
      return {};
    }
  };

  for (const [path, data] of files) {
    const segments = path.split("/");
    if (segments.some((s) => s === "" || s === "." || s === "..") || /[\\:]/.test(path))
      err(`path ${path} is not a safe relative path`);
    if (segments[0] === "bin") err(`${path}: a bin/ folder stops claude.ai from installing the plugin`);
    if (segments.some((s) => SYSTEM_FILE.test(s))) err(`${path} is an operating system file`);
    if (path.endsWith(".png")) {
      if (!pngSize(data)) err(`${path} is not a valid PNG`);
      continue;
    }
    if (data.length > LIMITS.textBytes) err(`${path} is larger than 256 KiB`);
    const body = data.toString("utf8");
    if (/x-api-key|YOUR_API_KEY|user_config|Bearer\s+[\w.~+/-]{8,}|sk-[A-Za-z0-9]{16,}/i.test(body))
      err(`${path} mentions an API key or credential; the plugin uses OAuth only`);
    if (/x402|x-credit-token/i.test(body)) err(`${path} mentions x402 payments; the plugin is read-only`);
    // In a skill, $1 is an argument placeholder, so "$5,000" would be rewritten.
    if (/\$\d/.test(body)) err(`${path} has a "$" amount; write "USD 5,000" instead`);
  }

  // Manifest
  const manifest = json(".claude-plugin/plugin.json");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name ?? "") || manifest.name.length > LIMITS.name)
    err(`plugin.json name must be kebab-case, max ${LIMITS.name} characters`);
  if (/^(claude|anthropics?|cc-plugin)(-|$)/.test(manifest.name ?? "")) err("plugin.json name is reserved");
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version ?? "")) err("plugin.json version must be x.y.z");
  for (const key of ["displayName", "description", "license"])
    if (!manifest[key]) err(`plugin.json ${key} is required`);
  if (!manifest.author?.name) err("plugin.json author.name is required");
  if (!manifest.keywords?.length) err("plugin.json keywords are required");
  for (const key of [
    "homepage",
    "repository",
    "documentationUrl",
    "supportUrl",
    "privacyPolicyUrl",
    "termsOfServiceUrl",
  ])
    if (!/^https:\/\/[^\s@]+$/.test(manifest[key] ?? "")) err(`plugin.json ${key} must be an https URL`);
  if (!manifest.icon?.startsWith("./") || !files.has(manifest.icon.slice(2)))
    err("plugin.json icon must be the ./ path of a file in the plugin");

  if (!isDeepStrictEqual(json(".mcp.json"), MCP_CONFIG))
    err(".mcp.json must hold only the Webacy server URL, with no headers or keys");
  if (countWords(text("README.md")) < LIMITS.readmeWords)
    err(`README.md needs at least ${LIMITS.readmeWords} words outside code blocks`);
  if (!text("LICENSE").trim()) err("LICENSE is missing");

  // Skills
  const dirs = new Set([...files.keys()].filter((f) => f.startsWith("skills/")).map((f) => f.split("/")[1]));
  if (!dirs.size) err("the plugin needs at least one skill");
  const named = new Set();
  for (const dir of dirs) {
    const path = `skills/${dir}/SKILL.md`;
    const skill = parseFrontmatter(text(path));
    if (!skill) {
      err(`${path} is missing or has no frontmatter`);
      continue;
    }
    if (skill.data.name !== dir || dir.length > LIMITS.name)
      err(`${path} name must match its folder, max ${LIMITS.name} characters`);
    const { description = "" } = skill.data;
    if (!description || description.length > LIMITS.description)
      err(`${path} description must be 1 to ${LIMITS.description} characters, has ${description.length}`);
    for (const [, tool] of skill.body.matchAll(/`((?:get|list)_[a-z0-9_]+)`/g)) {
      named.add(tool);
      if (!knownTools.includes(tool)) err(`${path} names unknown tool ${tool}`);
    }
  }
  if (!knownTools.length) err("no tools found in skills/webacy/SKILL.md");
  for (const tool of knownTools) if (!named.has(tool)) err(`no skill covers the tool ${tool}`);

  return errors;
}

// ---------------------------------------------------------------------------
// Assembly

// A skill is its own source, then the shared guide sections, then connect.md.
function buildSkill(source, guide, connect) {
  const start = guide.indexOf(GUIDE_SECTION);
  if (start === -1) throw new Error(`src/guide.md has no "${GUIDE_SECTION}" section`);
  return `${[source, guide.slice(start), connect].map((s) => s.trim()).join("\n\n")}\n`;
}

async function assemble() {
  const src = (...parts) => p("src", "claude-plugin", ...parts);
  const files = new Map([
    [".claude-plugin/plugin.json", await readFile(src("plugin.json"))],
    [".mcp.json", await readFile(src("mcp.json"))],
    ["LICENSE", await readFile(p("LICENSE"))],
    ["README.md", await readFile(src("README.md"))],
    ["assets/logo.png", await readFile(p("src", "chatgpt-plugin", "assets", "logo.png"))],
  ]);
  const guide = await readFile(p("src", "guide.md"), "utf8");
  const connect = await readFile(src("connect.md"), "utf8");
  for (const file of (await readdir(src("skills"))).filter((f) => /^[^.].*\.md$/.test(f)).sort()) {
    const skill = buildSkill(await readFile(src("skills", file), "utf8"), guide, connect);
    files.set(`skills/${file.slice(0, -3)}/SKILL.md`, Buffer.from(skill));
  }
  return files;
}

// Tool names from the generated Webacy skill, which the weekly sync keeps current.
async function syncedTools() {
  return toolsFromSkill(await readFile(p("skills", "webacy", "SKILL.md"), "utf8"));
}

// Read every file under `dir` into a Map of path -> Buffer (empty if it doesn't exist).
async function readTree(dir, prefix = "", files = new Map()) {
  const entries = await readdir(dir, { withFileTypes: true }).catch((e) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  for (const entry of entries) {
    if (entry.isDirectory()) await readTree(join(dir, entry.name), `${prefix}${entry.name}/`, files);
    else files.set(`${prefix}${entry.name}`, await readFile(join(dir, entry.name)));
  }
  return files;
}

// Paths that are missing, extra or different between two file maps.
function diffFiles(expected, actual) {
  return [...new Set([...expected.keys(), ...actual.keys()])]
    .filter((path) => !expected.has(path) || !actual.get(path)?.equals(expected.get(path)))
    .sort();
}

async function main() {
  const files = await assemble();
  const errors = validatePackage(files, await syncedTools());
  if (errors.length) fail(`Claude plugin is not valid:\n  - ${errors.join("\n  - ")}`);

  if (process.argv.includes("--check")) {
    const drift = diffFiles(files, await readTree(PLUGIN_DIR));
    if (drift.length)
      fail(`plugins/webacy is out of date, run npm run build:claude-plugin:\n  - ${drift.join("\n  - ")}`);
    console.log(`up to date: ${PLUGIN_DIR}`);
    return;
  }

  const override = process.env.CLAUDE_PLUGIN_OUT_DIR;
  const pluginDir = override ? join(override, "webacy") : PLUGIN_DIR;
  const outDir = override || p("dist");
  await rm(pluginDir, { recursive: true, force: true });
  for (const [path, data] of files) {
    await mkdir(dirname(join(pluginDir, path)), { recursive: true });
    await writeFile(join(pluginDir, path), data);
  }
  await mkdir(outDir, { recursive: true });
  const zip = createZip(files);
  await writeFile(join(outDir, ZIP_NAME), zip);
  console.log(`wrote: ${pluginDir} and ${join(outDir, ZIP_NAME)} (${files.size} files, ${zip.length} bytes)`);
}

const invokedDirectly =
  process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((e) => fail(e.stack || String(e)));
}

export { PLUGIN_DIR, countWords, validatePackage, buildSkill, assemble, syncedTools, readTree, diffFiles };
