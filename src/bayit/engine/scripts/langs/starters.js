/**
 * The first code of a new app in each language: a small list that is saved,
 * with one thing the phone does. Short enough to read on a phone and change.
 */
export const STARTERS = {
  python: `from ui import *

items = store.get("items", [])
text = ""
place = ""

def typed(value):
    global text
    text = value

def add():
    global text
    if text.strip():
        items.append(text.strip())
        store.set("items", items)
        app.haptic()
    text = ""

def remove(i):
    items.pop(i)
    store.set("items", items)

async def where():
    global place
    here = await app.device.location()
    place = f"{here['lat']:.3f}, {here['lng']:.3f}"

def view():
    return Screen(
        Row(
            Input(value=text, on_change=typed, on_submit=add, placeholder="Something to do", flex=1),
            Button("Add", on_press=add),
        ),
        [Card(Row(Text(item, flex=1), Icon("trash-outline", color="red")), on_press=lambda i=i: remove(i))
         for i, item in enumerate(items)],
        Button("Where am I?", on_press=where, kind="plain"),
        Text(place, color="gray", align="center"),
        title=f"{len(items)} to do",
    )
`,
  lua: `local ui = require("ui")

local items = store.get("items", {})
local text, place = "", ""

local function add()
  if text ~= "" then
    table.insert(items, text)
    store.set("items", items)
    app.haptic()
  end
  text = ""
end

local function where()
  -- Waits for the answer; the app goes on meanwhile.
  local here = app.device.location()
  place = string.format("%.3f, %.3f", here.lat, here.lng)
end

function view()
  local rows = {}
  for i, item in ipairs(items) do
    rows[i] = ui.Card{
      ui.Row{ ui.Text{ item, flex = 1 }, ui.Icon{ "trash-outline", color = "red" } },
      on_press = function() table.remove(items, i) store.set("items", items) end,
    }
  end
  return ui.Screen{
    title = #items .. " to do",
    ui.Row{
      ui.Input{ value = text, on_change = function(v) text = v end, on_submit = add, placeholder = "Something to do", flex = 1 },
      ui.Button{ "Add", on_press = add },
    },
    rows,
    ui.Button{ "Where am I?", on_press = where, kind = "plain" },
    ui.Text{ place, color = "gray", align = "center" },
  }
end
`,
  ruby: `@items = store.get("items") || []
@text = ""
@place = ""

def add
  unless @text.empty?
    @items << @text
    store.set("items", @items)
    app.haptic
  end
  @text = ""
end

def remove(i)
  @items.delete_at(i)
  store.set("items", @items)
end

def view
  rows = @items.each_with_index.map do |item, i|
    Card(Row(Text(item, flex: 1), Icon("trash-outline", color: "red")), on_press: -> { remove(i) })
  end
  Screen(
    Row(
      Input(value: @text, on_submit: -> { add }, placeholder: "Something to do", flex: 1) { |v| @text = v },
      Button("Add") { add }
    ),
    rows,
    Button("Where am I?", kind: "plain") { app.device.location { |here| @place = "#{here["lat"].round(3)}, #{here["lng"].round(3)}" } },
    Text(@place, color: "gray", align: "center"),
    title: "#{@items.size} to do"
  )
end
`,
};
