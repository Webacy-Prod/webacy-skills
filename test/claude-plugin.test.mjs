import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  PLUGIN_DIR,
  countWords,
  validatePackage,
  buildSkill,
  assemble,
  syncedTools,
  readTree,
  diffFiles,
} from "../scripts/build-claude-plugin.mjs";
import { parseFrontmatter, readZip } from "../scripts/plugin-package.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const execFileAsync = promisify(execFile);

// Validate the real package after `edit` changes its files.
async function validateWith(edit, tools) {
  const files = await assemble();
  edit(files);
  return validatePackage(files, tools ?? (await syncedTools()));
}

// Edit the parsed plugin.json in place.
const withManifest = (change) => (files) => {
  const manifest = JSON.parse(files.get(".claude-plugin/plugin.json"));
  change(manifest);
  files.set(".claude-plugin/plugin.json", Buffer.from(JSON.stringify(manifest)));
};

const assertError = (errors, expected) =>
  assert.ok(errors.some((e) => e.includes(expected)), `missing: ${expected}\n${errors.join("\n")}`);

test("the Claude plugin sources pass validation", async () => {
  assert.deepEqual(validatePackage(await assemble(), await syncedTools()), []);
});

test("the committed plugins/webacy folder matches the sources", async () => {
  assert.deepEqual(
    diffFiles(await assemble(), await readTree(PLUGIN_DIR)),
    [],
    "run npm run build:claude-plugin and commit the result",
  );
});

test("the package contains exactly the expected files", async () => {
  assert.deepEqual([...(await assemble()).keys()].sort(), [
    ".claude-plugin/plugin.json",
    ".mcp.json",
    "LICENSE",
    "README.md",
    "assets/logo.png",
    "skills/check-address-risk/SKILL.md",
    "skills/check-stablecoin-vault-risk/SKILL.md",
    "skills/check-token-risk/SKILL.md",
  ]);
});

test("every skill carries the shared guide and the read-only limits", async () => {
  for (const [path, data] of await assemble()) {
    if (!path.startsWith("skills/")) continue;
    const { body } = parseFrontmatter(data.toString("utf8"));
    for (const expected of [/## Reading results/, /"unknown" screening result is NOT "clean"/, /OAuth/, /never moves funds/, /not financial advice/])
      assert.match(body, expected, path);
  }
});

test("buildSkill fails loudly when the guide section is missing", () => {
  assert.throws(() => buildSkill("s", "no sections", "c"), /Reading results/);
});

test("validation rejects a bad manifest", async () => {
  const errors = await validateWith(
    withManifest((m) => {
      m.name = "claude-webacy";
      m.version = "1.0";
      m.privacyPolicyUrl = "http://www.webacy.com/privacy-policy";
      delete m.supportUrl;
      m.icon = "./missing.png";
    }),
  );
  for (const expected of ["name is reserved", "version must be", "privacyPolicyUrl must be", "supportUrl must be", "icon must be"])
    assertError(errors, expected);
  assertError(await validateWith(withManifest((m) => (m.name = "Webacy Risk"))), "kebab-case");
});

test("validation rejects keys, headers, payments and dollar amounts", async () => {
  const errors = await validateWith((files) => {
    const mcp = JSON.parse(files.get(".mcp.json"));
    mcp.mcpServers.webacy.headers = { "x-api-key": "${user_config.key}" };
    files.set(".mcp.json", Buffer.from(JSON.stringify(mcp)));
    files.set("notes.md", Buffer.from("Pay $5,000 with x402"));
  });
  for (const expected of [".mcp.json must hold only", ".mcp.json mentions an API key", "notes.md mentions x402", 'notes.md has a "$" amount'])
    assertError(errors, expected);
});

test("validation rejects bin/, system files, unsafe paths and broken images", async () => {
  const errors = await validateWith((files) => {
    for (const path of ["bin/run", "assets/.DS_Store", "skills/../evil.md"]) files.set(path, Buffer.from("x"));
    files.set("assets/logo.png", Buffer.from("not a png"));
  });
  for (const expected of ["bin/run: a bin/ folder", ".DS_Store is an operating system file", "not a safe relative path", "not a valid PNG"])
    assertError(errors, expected);
});

test("validation requires a license and a 40-word README outside code blocks", async () => {
  const errors = await validateWith((files) => {
    files.delete("LICENSE");
    files.set("README.md", Buffer.from(`# Webacy\n\n\`\`\`\n${"word ".repeat(50)}\n\`\`\`\n`));
  });
  assertError(errors, "LICENSE is missing");
  assertError(errors, "README.md needs at least 40 words");
  assert.equal(countWords("# One two\n\n```\nthree\n```\n- four"), 3);
});

test("validation checks skill names, descriptions and tools", async () => {
  const skill = (name, description, body = "body") =>
    Buffer.from(`---\nname: ${name}\ndescription: ${description}\n---\n${body}\n`);
  const errors = await validateWith((files) => {
    files.set("skills/other/SKILL.md", skill("wrong", "d", "Call `get_made_up_tool`."));
    files.set("skills/long/SKILL.md", skill("long", "x".repeat(1025)));
    files.set("skills/bare/SKILL.md", Buffer.from("no frontmatter"));
  });
  for (const expected of [
    "skills/other/SKILL.md name must match",
    "unknown tool get_made_up_tool",
    "skills/long/SKILL.md description must be",
    "skills/bare/SKILL.md is missing or has no frontmatter",
  ])
    assertError(errors, expected);
});

test("validation notices a synced tool no skill covers", async () => {
  const errors = await validateWith(() => {}, [...(await syncedTools()), "get_new_thing"]);
  assert.deepEqual(errors, ["no skill covers the tool get_new_thing"]);
});

test("diffFiles reports changed, missing and extra files", () => {
  const b = (s) => Buffer.from(s);
  const expected = new Map([["same", b("1")], ["changed", b("1")], ["missing", b("")]]);
  const actual = new Map([["same", b("1")], ["changed", b("2")], ["extra", b("")]]);
  assert.deepEqual(diffFiles(expected, actual), ["changed", "extra", "missing"]);
});

test("the build writes a ZIP with the plugin at the archive root", async () => {
  const out = await mkdtemp(join(tmpdir(), "claude-plugin-"));
  try {
    await execFileAsync(process.execPath, [join(ROOT, "scripts/build-claude-plugin.mjs")], {
      env: { ...process.env, CLAUDE_PLUGIN_OUT_DIR: out },
    });
    const files = readZip(await readFile(join(out, "webacy-claude-plugin.zip")));
    assert.ok(files.has(".claude-plugin/plugin.json"));
    assert.deepEqual(diffFiles(await assemble(), files), []);
    assert.deepEqual(diffFiles(files, await readTree(join(out, "webacy"))), []);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
