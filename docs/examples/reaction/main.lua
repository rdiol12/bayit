-- How fast is your finger? In Lua. Wait for green, then tap.
local ui = require("ui")

local best = store.get("best", nil)
local state, since, last = "ready", 0, nil
local waiting

local function go()
  state, since = "green", os.clock()
  app.haptic("light")
end

local function tap()
  if state == "ready" or state == "early" or state == "done" then
    state = "wait"
    waiting = app.after(math.random(1200, 4000), go)
  elseif state == "wait" then
    app.cancel(waiting)
    state = "early"
  else
    last = math.floor((os.clock() - since) * 1000)
    state = "done"
    if not best or last < best then
      best = last
      store.set("best", best)
      app.haptic("success")
    end
  end
end

local look = {
  ready = { "#0A84FF", "נגיעה מתחילה" },
  wait = { "#FF453A", "מחכים לירוק…" },
  green = { "#30D158", "עכשיו!" },
  early = { "#FF9F0A", "מוקדם מדי. עוד פעם?" },
  done = { "#0A84FF", "נגיעה לעוד סיבוב" },
}

function view()
  local color, words = table.unpack(look[state])
  return ui.Screen{
    title = "מדד תגובה",
    ui.Card{ background = color, on_press = tap, id = "pad", height = 320, justify = "center",
      ui.Text{ state == "done" and last .. " ms" or words, size = 34, bold = true, color = "white", align = "center" },
      state == "done" and ui.Text{ words, color = "white", align = "center" } or nil,
    },
    ui.Text{ best and "השיא שלך: " .. best .. " ms" or "עוד אין שיא", align = "center", color = "gray" },
  }
end
