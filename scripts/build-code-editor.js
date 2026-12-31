/**
 * Bundles CodeMirror, the editor inside בית's code editor, into
 * src/bayit/engine/editor/codemirror.generated.js: only the parts that
 * surfacePage.js uses, as text (deflate, base64), so typing code needs no
 * network. Run after upgrading any @codemirror package, or when
 * surfacePage.js needs another part:
 *   node scripts/build-code-editor.js
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const esbuild = require("esbuild");

const root = path.join(__dirname, "..");
const PARTS = {
  "@codemirror/state": "EditorState Compartment StateEffect StateField Prec Annotation RangeSet RangeSetBuilder",
  "@codemirror/view": "EditorView ViewPlugin Decoration GutterMarker Direction keymap lineNumbers gutterLineClass highlightActiveLine highlightActiveLineGutter",
  "@codemirror/commands":
    "history historyKeymap defaultKeymap undo redo undoDepth redoDepth indentMore indentLess toggleComment moveLineUp moveLineDown copyLineDown deleteLine selectParentSyntax selectLine selectAll " +
    "cursorCharLeft cursorCharRight cursorLineUp cursorLineDown cursorLineBoundaryForward cursorLineBoundaryBackward selectCharLeft selectCharRight selectLineUp selectLineDown selectLineBoundaryForward selectLineBoundaryBackward",
  "@codemirror/language": "HighlightStyle syntaxHighlighting syntaxTree ensureSyntaxTree bracketMatching indentUnit indentOnInput codeFolding foldGutter foldAll unfoldAll foldKeymap StreamLanguage",
  "@codemirror/search": "search SearchQuery setSearchQuery openSearchPanel closeSearchPanel findNext findPrevious replaceNext replaceAll highlightSelectionMatches",
  "@codemirror/autocomplete": "closeBrackets closeBracketsKeymap insertBracket",
  "@codemirror/lint": "setDiagnostics",
  "@codemirror/lang-javascript": "javascript autoCloseTags",
  "@codemirror/lang-html": "html",
  "@codemirror/lang-css": "css",
  "@codemirror/lang-json": "json",
  "@codemirror/lang-python": "python",
  "@codemirror/legacy-modes/mode/lua": "lua",
  "@codemirror/merge": "unifiedMergeView getChunks goToNextChunk goToPreviousChunk diff",
  "@lezer/highlight": "tags",
};

(async () => {
  const out = await esbuild.build({
    stdin: { contents: Object.entries(PARTS).map(([from, names]) => `export { ${names.split(" ").join(", ")} } from "${from}";`).join("\n"), resolveDir: root, loader: "js" },
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "CM",
    platform: "browser",
    target: ["safari16", "chrome100"],
    legalComments: "none",
    write: false,
    logLevel: "warning",
  });
  const code = out.outputFiles[0].text;
  const version = JSON.parse(fs.readFileSync(path.join(root, "node_modules/@codemirror/view/package.json"), "utf8")).version;
  const license = fs.readFileSync(path.join(root, "node_modules/@codemirror/view/LICENSE"), "utf8").trim();
  const text = `// CodeMirror 6 (https://codemirror.net, view ${version}): the editor inside בית's code
// editor, bundled so it needs no network. As text: deflate, then base64.
// Made by scripts/build-code-editor.js. Do not edit.
/*
${license}
*/
/* eslint-disable */
export const CODEMIRROR = ${JSON.stringify(zlib.deflateRawSync(code, { level: 9 }).toString("base64"))};
`;
  fs.writeFileSync(path.join(root, "src/bayit/engine/editor/codemirror.generated.js"), text);
  console.log(`codemirror: ${Math.round(code.length / 1024)} KB, ${Math.round(text.length / 1024)} KB in the app`);
})();
