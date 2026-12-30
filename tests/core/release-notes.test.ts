import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error JS script without .d.ts declaration
import { extractReleaseNotes as rawExtractReleaseNotes } from "../../scripts/extract-release-notes.mjs";

const extractReleaseNotes = rawExtractReleaseNotes as (
  markdown: string,
  tag: string,
  options?: { repo?: string; prevTag?: string },
) => string | null;

const sample = `# Changelog

## [1.5.20] - 2026-12-31

Should not match 1.5.2.

## [1.5.2] - 2026-12-30

Summary line.

### Fixed
- Item A

## [1.5.1] - 2026-12-30

Previous release.

**Full Changelog**: https://github.com/owner/repo/compare/v1.5.0...v1.5.1
`;

describe("extractReleaseNotes", () => {
  it("extracts exact version section without prefix collisions and appends Full Changelog", () => {
    const notes = extractReleaseNotes(sample, "v1.5.2", {
      repo: "owner/repo",
    });
    expect(notes).toContain("Summary line.");
    expect(notes).toContain("- Item A");
    expect(notes).not.toContain("Should not match 1.5.2.");
    expect(notes).toContain(
      "**Full Changelog**: https://github.com/owner/repo/compare/v1.5.1...v1.5.2",
    );
  });

  it("preserves existing Full Changelog without duplicating", () => {
    const notes = extractReleaseNotes(sample, "v1.5.1", {
      repo: "owner/repo",
      prevTag: "v1.5.0",
    });
    expect(notes?.match(/\*\*Full Changelog\*\*/g)?.length).toBe(1);
  });

  it("returns null for missing versions", () => {
    expect(extractReleaseNotes(sample, "v9.9.9")).toBeNull();
  });

  it("has a non-empty CHANGELOG.md entry for the current package.json version", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      version: string;
    };
    const changelog = readFileSync("CHANGELOG.md", "utf8");
    const notes = extractReleaseNotes(changelog, `v${pkg.version}`, {
      repo: "wphhyan/dsh-rich-ui-next",
    });
    expect(notes).not.toBeNull();
    expect(notes!.trim().length).toBeGreaterThan(20);
  });
});
