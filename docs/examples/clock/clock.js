// A web page as an app: its own files, and what it saves stays (localStorage).
import { hand } from "./draw.js";

const colors = ["#ff6b6b", "#ffd166", "#06d6a0", "#4dabf7"];
let at = Number(localStorage.getItem("color") || 0);
const canvas = document.getElementById("face");
const c = canvas.getContext("2d");

document.getElementById("look").onclick = () => {
  at = (at + 1) % colors.length;
  localStorage.setItem("color", at);
};

function draw() {
  const size = canvas.clientWidth * devicePixelRatio;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const now = new Date();
  const r = size / 2;
  c.setTransform(1, 0, 0, 1, r, r);
  c.clearRect(-r, -r, size, size);
  for (let i = 0; i < 60; i++) hand(c, i / 60, r * (i % 5 ? 0.92 : 0.84), r * 0.96, r * 0.012, "#7b88a8");
  const s = now.getSeconds() + now.getMilliseconds() / 1000;
  const m = now.getMinutes() + s / 60;
  hand(c, ((now.getHours() % 12) + m / 60) / 12, 0, r * 0.5, r * 0.05, "#eef");
  hand(c, m / 60, 0, r * 0.74, r * 0.035, "#eef");
  hand(c, s / 60, -r * 0.12, r * 0.82, r * 0.015, colors[at]);
  document.getElementById("date").textContent = now.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" });
  requestAnimationFrame(draw);
}
draw();
