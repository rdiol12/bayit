/**
 * The hidden WebView user scripts run in (see sandboxHtml.js). It loads
 * only the inline sandbox page and refuses to navigate anywhere else.
 */
import React, { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { SANDBOX_HTML } from "./sandboxHtml.js";

const ScriptFrame = forwardRef(function ScriptFrame({ onMessage }, ref) {
  const webview = useRef(null);
  const [run, setRun] = useState(0);
  const again = () => setRun((n) => n + 1);
  useImperativeHandle(ref, () => ({
    post: (text) => webview.current?.postMessage(text),
  }));
  return (
    <View pointerEvents="none" style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}>
      <WebView
        key={run}
        ref={webview}
        source={{ html: SANDBOX_HTML }}
        originWhitelist={["*"]}
        javaScriptEnabled
        onMessage={(e) => onMessage(e.nativeEvent.data)}
        onShouldStartLoadWithRequest={(req) => /^(about:|data:)/.test(req.url)}
        setSupportMultipleWindows={false}
        cacheEnabled={false}
        // The phone ended this page's process (memory, a crash): a new one,
        // and ScriptHost starts what was running in it. (A page made from
        // text has no address, so reload() can bring back an empty page.)
        onContentProcessDidTerminate={again}
        onRenderProcessGone={again}
      />
    </View>
  );
});

export default ScriptFrame;
