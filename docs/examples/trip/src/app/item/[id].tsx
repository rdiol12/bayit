import { Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useTrip } from "@/data/trip";

export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useTrip((s) => s.items.find((i) => i.id === id));
  if (!item) return null;
  return (
    <View className="flex-1 bg-white dark:bg-black p-6 gap-3">
      <Stack.Screen options={{ title: item.name }} />
      <Text className="text-xl dark:text-white">{item.why}</Text>
    </View>
  );
}
