/** A line from one distance of the middle to another, turned by a part of the circle. */
export function hand(c, part, from, to, width, color) {
  const a = part * Math.PI * 2 - Math.PI / 2;
  c.beginPath();
  c.moveTo(Math.cos(a) * from, Math.sin(a) * from);
  c.lineTo(Math.cos(a) * to, Math.sin(a) * to);
  c.lineWidth = width;
  c.lineCap = "round";
  c.strokeStyle = color;
  c.stroke();
}
