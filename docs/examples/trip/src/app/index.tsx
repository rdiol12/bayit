import { Image, ScrollView, Text, View } from "react-native";
import { Link } from "expo-router";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import Check from "@/components/Check";
import { useTrip } from "@/data/trip";

const START = addDays(new Date(), 12);

export default function Home() {
  const { items, toggle } = useTrip();
  const left = items.filter((i) => !i.done).length;
  return (
    <ScrollView className="flex-1 bg-white dark:bg-black" contentContainerClassName="p-5 gap-3">
      <View className="items-center gap-2 py-4">
        <Image source={require("../../assets/bag.png")} className="w-24 h-24" />
        <Text className="text-3xl font-bold dark:text-white">{differenceInCalendarDays(START, new Date())} ימים</Text>
        <Text className="text-gray-500">יוצאים ב-{format(START, "d.M")}, נשארו {left} דברים לארוז</Text>
      </View>
      {items.map((item) => (
        <View key={item.id} className="flex-row items-center gap-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-4">
          <Check on={item.done} onPress={() => toggle(item.id)} />
          <Text className={`flex-1 text-lg dark:text-white ${item.done ? "line-through opacity-50" : ""}`}>{item.name}</Text>
          <Link href={`/item/${item.id}`} className="text-blue-600">עוד</Link>
        </View>
      ))}
    </ScrollView>
  );
}
