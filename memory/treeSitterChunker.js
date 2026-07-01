const Parser = require("tree-sitter");
const path = require("path");
const { chunkText } = require("./chunker");

// ---------------------------------------------------------------------------
// Grammar registry — lazy-loaded so missing grammars don't crash the process
// ---------------------------------------------------------------------------
const _grammars = {};
function loadGrammar(name) {
  if (!(name in _grammars)) {
    try { _grammars[name] = require(`tree-sitter-${name}`); }
    catch { _grammars[name] = null; }
  }
  return _grammars[name];
}

// Map file extension → grammar name
// .ts/.tsx intentionally use the JS grammar — it handles most TS constructs
const EXT_GRAMMAR = {
  ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript",
  ".jsx": "javascript", ".ts": "javascript", ".tsx": "javascript",
  ".py": "python",
};

// Top-level node types that get their own chunk (never split across chunks)
const MAJOR = {
  javascript: new Set([
    "function_declaration", "generator_function_declaration",
    "class_declaration",
    "export_named_declaration", "export_default_declaration",
  ]),
  python: new Set([
    "function_definition", "class_definition", "decorated_definition",
  ]),
};

// Child node types to recurse into when a major node is oversized
const RECURSE_INTO = {
  javascript: new Set(["class_body", "statement_block"]),
  python:     new Set(["block"]),
};

const MAX_CHUNK_CHARS  = 3000; // above this, split the node's children instead
const MIN_CONTEXT_CHARS = 40;  // below this, don't emit a context chunk

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** True if a JS lexical/variable declaration has a function-like RHS. */
function jsDeclHasFunction(node) {
  for (const declarator of node.namedChildren) {
    if (declarator.type !== "variable_declarator") continue;
    for (const val of declarator.namedChildren) {
      if (["arrow_function", "function_expression", "function", "class"].includes(val.type))
        return true;
    }
  }
  return false;
}

/** True if this top-level node should be treated as a major (own-chunk) unit. */
function isMajor(node, grammarName) {
  const majors = MAJOR[grammarName] ?? new Set();
  if (majors.has(node.type)) return true;

  // JS: const/let foo = () => {} spans multiple lines → treat as major
  if (grammarName === "javascript" &&
      (node.type === "lexical_declaration" || node.type === "variable_declaration") &&
      node.endPosition.row - node.startPosition.row >= 2 &&
      jsDeclHasFunction(node)) {
    return true;
  }

  // Any node that's very long (e.g. top-level if (require.main === module) {...})
  if (node.endPosition.row - node.startPosition.row >= 15) return true;

  return false;
}

/** Extract text of a node from the source string (handles CRLF). */
function nodeText(node, source) {
  return source.slice(node.startIndex, node.endIndex);
}

// ---------------------------------------------------------------------------
// Core: turn a list of sibling nodes into chunks
// ---------------------------------------------------------------------------

/**
 * @param {object[]} nodes     - tree-sitter nodes (siblings)
 * @param {string}   source    - full file source
 * @param {string}   filePath  - relative file path (for metadata)
 * @param {string}   grammar   - "javascript" | "python"
 * @param {object[]} out       - output array (mutated)
 * @param {object}   counter   - { i: number } for unique chunk IDs
 */
function extractNodes(nodes, source, filePath, grammar, out, counter) {
  let contextLines = [];

  function flushContext() {
    const text = contextLines.join("\n").trim();
    if (text.length >= MIN_CONTEXT_CHARS) {
      // Derive line numbers from the accumulated text position
      const firstNode = contextLines._startNode;
      const lastNode  = contextLines._endNode;
      out.push({
        id:        `${filePath}::${counter.i++}`,
        content:   text,
        file:      filePath,
        startLine: firstNode ? firstNode.startPosition.row + 1 : 1,
        endLine:   lastNode  ? lastNode.endPosition.row + 1    : 1,
        nodeType:  "context",
      });
    }
    contextLines = [];
  }

  for (const node of nodes) {
    if (node.type === "comment") {
      // Comments stick to the next major node — don't flush yet
      if (!contextLines._startNode) contextLines._startNode = node;
      contextLines._endNode = node;
      contextLines.push(nodeText(node, source));
      continue;
    }

    if (isMajor(node, grammar)) {
      flushContext();
      const text = nodeText(node, source).trim();

      if (text.length <= MAX_CHUNK_CHARS) {
        // Fits in one chunk
        out.push({
          id:        `${filePath}::${counter.i++}`,
          content:   text,
          file:      filePath,
          startLine: node.startPosition.row + 1,
          endLine:   node.endPosition.row + 1,
          nodeType:  node.type,
        });
      } else {
        // Too large — emit a header chunk then recurse into the body
        const headerEnd = node.startPosition.row + 5; // first 5 lines as header
        const headerLines = source.split("\n")
          .slice(node.startPosition.row, headerEnd)
          .join("\n").trim();

        out.push({
          id:        `${filePath}::${counter.i++}`,
          content:   `[Large ${node.type} — header]\n${headerLines}`,
          file:      filePath,
          startLine: node.startPosition.row + 1,
          endLine:   node.endPosition.row + 1,
          nodeType:  `${node.type}:header`,
        });

        // Recurse into body children
        for (const child of node.namedChildren) {
          if (RECURSE_INTO[grammar]?.has(child.type)) {
            extractNodes(child.namedChildren, source, filePath, grammar, out, counter);
          }
        }
      }
    } else {
      // Minor node — accumulate as context
      if (!contextLines._startNode) contextLines._startNode = node;
      contextLines._endNode = node;
      contextLines.push(nodeText(node, source));
    }
  }

  flushContext();
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const _parser = new Parser();

/**
 * Chunk a file using Tree-sitter AST boundaries.
 * Returns [] for unsupported extensions or parse failures — caller should
 * fall back to the line-based chunker.
 *
 * @param {string} source   - File contents
 * @param {string} filePath - Relative path (for IDs and metadata)
 * @returns {{ id, content, file, startLine, endLine, nodeType }[]}
 */
function chunkAST(source, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const grammarName = EXT_GRAMMAR[ext];
  if (!grammarName) return [];

  const grammar = loadGrammar(grammarName);
  if (!grammar) return [];

  let tree;
  try {
    _parser.setLanguage(grammar);
    tree = _parser.parse(source);
  } catch {
    return [];
  }

  // If the file parsed with too many errors, fall back to line-based
  const errorCount = (tree.rootNode.toString().match(/ERROR/g) ?? []).length;
  if (errorCount > 5) return [];

  const out     = [];
  const counter = { i: 0 };
  extractNodes(tree.rootNode.namedChildren, source, filePath, grammarName, out, counter);

  return out;
}

/**
 * Smart chunker: tries Tree-sitter first, falls back to line-based.
 * Drop-in replacement for chunkText().
 *
 * @param {string} source
 * @param {string} filePath
 * @returns {{ id, content, file, startLine, endLine }[]}
 */
function chunkSmart(source, filePath) {
  const astChunks = chunkAST(source, filePath);
  if (astChunks.length > 0) return astChunks;
  return chunkText(source, filePath); // fallback
}

module.exports = { chunkSmart, chunkAST };

// ---------------------------------------------------------------------------
// CLI test: node memory/treeSitterChunker.js <file>
// ---------------------------------------------------------------------------
if (require.main === module) {
  const fs       = require("fs");
  const target   = process.argv[2];
  const filePath = target ?? "memory/embeddings.js";
  const source   = fs.readFileSync(
    require("path").resolve(filePath), "utf8"
  );

  const chunks = chunkSmart(source, filePath);
  console.log(`\n${filePath} → ${chunks.length} chunks\n`);
  for (const c of chunks) {
    const preview = c.content.slice(0, 80).replace(/\n/g, "↵");
    console.log(`  [${c.nodeType ?? "chunk"}] L${c.startLine}-${c.endLine}  "${preview}"`);
  }
}
