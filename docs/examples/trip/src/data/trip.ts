import { create } from "zustand";
import things from "./things.json";

type Item = { id: string; name: string; why: string; done?: boolean };
type Trip = { items: Item[]; toggle: (id: string) => void };

export const useTrip = create<Trip>((set) => ({
  items: things,
  toggle: (id) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)) })),
}));
