/**
 * The code of an app the user built, as a project of files: app.json,
 * modules/, and the code inside its screens' blocks. The editor itself is
 * CodeWorkspace.js; here is what the files are, how they are checked, and
 * the terminal and the AI helper beside them. Changes go into the app being
 * edited and are kept with "Save" on its page.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../shared/i18n";
import { darkTheme as T } from "../../../shared/theme.js";
import AiPanel from "./AiPanel.js";
import CodeWorkspace from "./CodeWorkspace.js";
import ShellPanel from "./ShellPanel.js";
import { suggestionsAt } from "./codeHelp.js";
import { CODE_COLORS } from "./codeTokens.js";
import { listAppFiles, writeAppFile, addModuleFile, deleteModuleFile } from "../appFiles.js";
import { langFromFileName } from "../miniApps.js";
import { useScriptHost } from "../scripts/ScriptHost.js";

/** The module an import or api.require() means: "./utils", "utils.js" or "utils". */
export function resolveModule(files, name) {
  const last = String(name).replace(/^(\.{1,2}\/)+/, "").replace(/^modules\//, "");
  const bare = last.replace(/\.\w+$/, "");
  return files.find((f) => f.kind === "module" && (f.name === last || f.module === last || f.module === bare))?.path || null;
}

export default function AppWorkspace({ visible, app, onChange, onClose, startPath }) {
  const host = useScriptHost();
  const c = T.isDark ? CODE_COLORS.dark : CODE_COLORS.light;
  const work = useRef(null);
  const [terminal, setTerminal] = useState(false);
  const [ai, setAi] = useState(null); // the path it was opened for
  const [first, setFirst] = useState(app); // the app as it was when the editor opened
  // Several files can be written one after the other before the parent draws again.
  const now = useRef(app);
  now.current = app;
  const change = (next) => {
    now.current = next;
    onChange(next);
  };
  useEffect(() => {
    if (visible) setFirst(app);
  }, [visible]);

  const list = useMemo(() => (visible ? listAppFiles(app) : []), [app, visible]);
  const before = useMemo(() => new Map((visible ? listAppFiles(first) : []).map((f) => [f.path, f.code])), [first, visible]);
  const files = useMemo(
    () => list.map((f) => ({ path: f.path, lang: f.lang, readOnly: f.readOnly, canDelete: f.kind === "module", changed: !f.readOnly && before.get(f.path) !== f.code })),
    [list, before],
  );
  const codeOf = (path) => list.find((f) => f.path === path)?.code ?? null;

  // The sandbox compiles the file together with the app's other modules.
  const check = async (path, text) => {
    const f = list.find((x) => x.path === path);
    if (!host || !f || f.readOnly || f.lang === "html" || f.lang === "json") return [];
    const modules = now.current.modules || [];
    const answer =
      f.kind === "module"
        ? await host.run("", { check: true, modules: [...modules.filter((m) => m.name !== f.module), { name: f.module, lang: f.lang, code: text }] })
        : await host.run(text, { check: true, lang: f.lang, modules });
    if (answer.ok) return [];
    // A mistake in another module: said here, on the first line.
    const elsewhere = answer.module && answer.module !== f.module;
    return [{ line: elsewhere ? 1 : answer.line || 1, severity: elsewhere ? "warning" : "error", message: elsewhere ? t("שגיאה במודול {0}{1}: {2}", answer.module, answer.line ? t(" (שורה {0})", answer.line) : "", answer.error) : answer.error }];
  };

  const addFile = (name) => {
    if (!name) return null;
    const full = /\.[a-z]+$/i.test(name) ? name : `${name}.js`;
    if (!langFromFileName(full)) return { error: t("סוגי קבצים: .js .ts .jsx .py .lua .rb .html .css") };
    const r = addModuleFile(now.current, full, "");
    if (!r) return { error: t("כבר יש קובץ בשם הזה") };
    change(r.app);
    return { path: r.path };
  };

  const format = host
    ? async (text, lang) => {
        const a = await host.run(text, { format: true, lang });
        return a.ok ? { text: a.formatted } : { error: a.error, line: a.line };
      }
    : null;

  const aiFile = ai && list.find((f) => f.path === ai);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { work.current?.flush(); onClose(); }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        {visible ? (
          <CodeWorkspace
            ref={work}
            title={app.name || app.id}
            files={files}
            read={codeOf}
            original={(path) => before.get(path) ?? null}
            all={() => Object.fromEntries(list.map((f) => [f.path, f.code]))}
            onWrite={(texts) => change(Object.entries(texts).reduce((a, [path, text]) => writeAppFile(a, path, text), now.current))}
            check={check}
            resolve={(from, name) => resolveModule(list, name)}
            suggest={(path, text, pos) => suggestionsAt(text, pos, { lang: list.find((f) => f.path === path)?.lang || "js", modules: app.modules || [] })}
            format={format}
            onAdd={addFile}
            onDelete={(path) => change(deleteModuleFile(now.current, path))}
            storeKey={`code_workspace_${app.id}`}
            start={startPath ? { path: startPath } : undefined}
            tools={[
              { id: "code-ai", icon: "sparkles-outline", label: t("עזרה מ-AI"), needsFile: true, onPress: (path) => { work.current?.flush(); setAi(path); } },
              { id: "code-terminal", icon: "terminal-outline", label: t("טרמינל"), on: terminal, onPress: () => { work.current?.flush(); setTerminal(!terminal); } },
            ]}
            below={
              terminal ? (
                <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ height: "48%" }}>
                  <View style={{ flex: 1 }}>
                    <ShellPanel app={app} onChange={change} host={host} onOpen={(path) => work.current?.open(path)} c={c} onClose={() => setTerminal(false)} />
                  </View>
                </KeyboardAvoidingView>
              ) : null
            }
            onClose={onClose}
          />
        ) : null}
        <AiPanel
          visible={!!aiFile}
          onClose={() => setAi(null)}
          lang={aiFile?.lang}
          title={ai}
          code={aiFile?.code || ""}
          otherFiles={list.filter((f) => !f.readOnly && f.path !== ai).map((f) => ({ path: f.path, lang: f.lang, code: f.code }))}
          onApply={(code, others) => {
            const all = [...(typeof code === "string" ? [{ path: ai, content: code }] : []), ...(others || [])];
            setAi(null);
            if (all.length) change(all.reduce((a, ch) => writeAppFile(a, ch.path, ch.content), now.current));
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}
