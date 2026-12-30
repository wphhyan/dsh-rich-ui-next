import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const HEADING_RE = /^## \[?v?([^\s\]-]+(?:-[^\s\]]+)?)\]?(?:\s|$)/;

/**
 * Extract the release notes body for a given version tag from CHANGELOG.md.
 * Returns `null` when the version heading is missing or its body is empty.
 */
export function extractReleaseNotes(markdown, tag, options = {}) {
  const normalizedTag = String(tag ?? "").trim();
  const version = normalizedTag.replace(/^v/, "");
  if (!version) return null;

  const lines = String(markdown ?? "").split(/\r?\n/);
  let start = -1;
  let end = lines.length;
  let prevTag = options.prevTag ?? null;

  for (let i = 0; i < lines.length; i += 1) {
    const match = HEADING_RE.exec(lines[i]);
    if (!match) continue;
    const headingVersion = match[1];
    if (start === -1) {
      if (headingVersion === version) {
        start = i + 1;
      }
    } else {
      end = i;
      if (!prevTag && headingVersion) {
        prevTag = headingVersion.startsWith("v")
          ? headingVersion
          : `v${headingVersion}`;
      }
      break;
    }
  }

  if (start === -1) return null;
  let body = lines.slice(start, end).join("\n").trim();
  if (!body) return null;

  const repo = options.repo?.trim();
  const displayTag = normalizedTag.startsWith("v")
    ? normalizedTag
    : `v${normalizedTag}`;
  if (repo && prevTag && !body.includes("**Full Changelog**:")) {
    body += `\n\n**Full Changelog**: https://github.com/${repo}/compare/${prevTag}...${displayTag}`;
  }
  return `${body}\n`;
}

function detectPrevTag(tag) {
  try {
    return execFileSync(
      "git",
      ["describe", "--tags", "--abbrev=0", `${tag}^`],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    ).trim();
  } catch {
    return null;
  }
}

function parseArgs(argv) {
  const args = {
    tag: "",
    changelog: "CHANGELOG.md",
    repo: "",
    out: "",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--tag" && next !== undefined) {
      args.tag = next;
      i += 1;
    } else if (flag === "--changelog" && next !== undefined) {
      args.changelog = next;
      i += 1;
    } else if (flag === "--repo" && next !== undefined) {
      args.repo = next;
      i += 1;
    } else if (flag === "--out" && next !== undefined) {
      args.out = next;
      i += 1;
    }
  }
  return args;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.tag) {
    console.error(
      "Usage: node scripts/extract-release-notes.mjs --tag vX.Y.Z [--changelog CHANGELOG.md] [--repo owner/name] [--out path]",
    );
    process.exit(1);
  }
  const markdown = readFileSync(args.changelog, "utf8");
  const prevTag = args.repo ? detectPrevTag(args.tag) : null;
  const notes = extractReleaseNotes(markdown, args.tag, {
    repo: args.repo || undefined,
    prevTag: prevTag || undefined,
  });
  if (!notes) {
    console.error(
      `No non-empty section found for ${args.tag} in ${args.changelog}`,
    );
    process.exit(2);
  }
  if (args.out) {
    writeFileSync(args.out, notes, "utf8");
  } else {
    process.stdout.write(notes);
  }
}
