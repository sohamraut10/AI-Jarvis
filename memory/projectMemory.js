const fs   = require("fs");
const path = require("path");

const AI_DIR = ".ai";

const TEMPLATES = {
  "architecture.md": `# Architecture

## Overview
<!-- High-level system description -->

## Components
<!-- List of major components and their responsibilities -->

## Data Flow
<!-- How data moves through the system -->

## Tech Stack
<!-- Languages, frameworks, databases, infra -->

## Key Decisions
<!-- Link to decisions.md for rationale -->
`,

  "coding_guidelines.md": `# Coding Guidelines

## Style
<!-- Formatting, naming conventions -->

## Patterns
<!-- Design patterns used in this project -->

## What to Avoid
<!-- Anti-patterns, footguns specific to this codebase -->

## Testing
<!-- Testing approach, coverage expectations -->
`,

  "decisions.md": `# Decision Log

<!-- Format each entry as:
## [Date] Title
**Decision:** What was decided.
**Why:** The reason.
**Alternatives considered:** What else was evaluated.
**Consequences:** What this commits us to.
-->
`,

  "feature_map.md": `# Feature Map

<!-- Map features to the files that implement them.
Format:
## Feature Name
- **Entry point:** path/to/file.js:lineNumber
- **Key files:** list of relevant files
- **Status:** complete / in-progress / planned
-->
`,

  "todo.md": `# TODO

## In Progress
<!-- Active work items -->

## Backlog
<!-- Queued work items -->

## Blocked
<!-- Items waiting on something external -->
`,

  "roadmap.md": `# Roadmap

## Current Phase
<!-- What phase/sprint/milestone is active -->

## Upcoming
<!-- Next planned phases -->

## Future Ideas
<!-- Not committed, just captured -->
`,
};

/**
 * Create .ai/ in projectRoot with empty template files.
 * Skips files that already exist so it's safe to re-run.
 * @param {string} projectRoot - Absolute path to the project
 */
function initProject(projectRoot) {
  const aiDir = path.join(projectRoot, AI_DIR);
  if (!fs.existsSync(aiDir)) {
    fs.mkdirSync(aiDir, { recursive: true });
    console.log(`Created ${aiDir}`);
  }

  for (const [filename, content] of Object.entries(TEMPLATES)) {
    const filePath = path.join(aiDir, filename);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, content, "utf8");
      console.log(`  Created ${filename}`);
    } else {
      console.log(`  Skipped ${filename} (already exists)`);
    }
  }
}

/**
 * Read a single .ai/ file.
 * @param {string} projectRoot
 * @param {string} filename - e.g. "architecture.md"
 * @returns {string | null}
 */
function readMemory(projectRoot, filename) {
  const filePath = path.join(projectRoot, AI_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, "utf8");
}

/**
 * Overwrite a .ai/ file with new content.
 * @param {string} projectRoot
 * @param {string} filename
 * @param {string} content
 */
function updateMemory(projectRoot, filename, content) {
  const aiDir = path.join(projectRoot, AI_DIR);
  if (!fs.existsSync(aiDir)) fs.mkdirSync(aiDir, { recursive: true });
  fs.writeFileSync(path.join(aiDir, filename), content, "utf8");
}

/**
 * Read all .ai/ files and return them concatenated as a single context string.
 * Missing files are silently skipped.
 * @param {string} projectRoot
 * @returns {string}
 */
function readAll(projectRoot) {
  const sections = [];
  for (const filename of Object.keys(TEMPLATES)) {
    const content = readMemory(projectRoot, filename);
    if (content && content.trim()) {
      sections.push(`## [${filename}]\n${content.trim()}`);
    }
  }
  return sections.join("\n\n---\n\n");
}

/**
 * List which .ai/ files exist for a project.
 */
function listMemoryFiles(projectRoot) {
  const aiDir = path.join(projectRoot, AI_DIR);
  if (!fs.existsSync(aiDir)) return [];
  return fs.readdirSync(aiDir).filter((f) => f.endsWith(".md"));
}

module.exports = { initProject, readMemory, updateMemory, readAll, listMemoryFiles, TEMPLATES, AI_DIR };

if (require.main === module) {
  const [, , command, projectRoot] = process.argv;
  const root = path.resolve(projectRoot || process.cwd());

  if (command === "init") {
    console.log(`Initializing project memory for: ${root}`);
    initProject(root);
    console.log("\nDone. Edit .ai/ files to capture architecture, decisions, and guidelines.");
  } else if (command === "read") {
    const context = readAll(root);
    if (context) {
      console.log(context);
    } else {
      console.log("No .ai/ memory found. Run: node memory/projectMemory.js init <path>");
    }
  } else if (command === "list") {
    const files = listMemoryFiles(root);
    console.log(files.length ? files.join("\n") : "No .ai/ files found.");
  } else {
    console.log("Usage:");
    console.log("  node memory/projectMemory.js init [path]   — scaffold .ai/ files");
    console.log("  node memory/projectMemory.js read [path]   — print all memory");
    console.log("  node memory/projectMemory.js list [path]   — list .ai/ files");
  }
}
