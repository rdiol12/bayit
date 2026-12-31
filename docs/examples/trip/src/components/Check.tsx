import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "react-native";

export default function Check({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10}>
      <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={28} color={on ? "#22c55e" : "#94a3b8"} />
    </Pressable>
  );
}
