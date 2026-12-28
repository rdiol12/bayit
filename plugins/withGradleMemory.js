// Gives the Android build more memory. With code shrinking (R8) off (see
// expo-build-properties in app.json), merging all the libraries' code into
// the APK and the release lint check need more than Expo's default 2 GB, and
// the build failed with "Java heap space". GitHub's runners have 16 GB.
const { withGradleProperties } = require("expo/config-plugins");

const JVM_ARGS = "-Xmx6g -XX:MaxMetaspaceSize=1g -Dfile.encoding=UTF-8";

module.exports = function withGradleMemory(config) {
  return withGradleProperties(config, (c) => {
    const props = c.modResults.filter((p) => !(p.type === "property" && p.key === "org.gradle.jvmargs"));
    props.push({ type: "property", key: "org.gradle.jvmargs", value: JVM_ARGS });
    c.modResults = props;
    return c;
  });
};
