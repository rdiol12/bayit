# Mixed-up words, in Ruby. (Ruby is downloaded once, the first time it opens.)
WORDS = %w[מחשב תפוח ספינה חלון מטריה גלידה מקלדת ירח שוקולד מנגינה]

@score = store.get("score") || 0
@guess = ""
@note = ""

def pick
  @word = WORDS.sample
  @mixed = @word.chars.shuffle.join
  @mixed = @word.reverse if @mixed == @word
  @guess = ""
end

def check
  if @guess.strip == @word
    @score += 1
    @note = "נכון!"
    store.set("score", @score)
    app.haptic("success")
    pick
  else
    @note = "עוד לא"
  end
end

pick

def view
  Screen(
    Text("#{@score} נקודות", align: "center", color: "gray"),
    Card(Text(@mixed.chars.join(" "), size: 40, bold: true, align: "center")),
    Input(value: @guess, on_submit: -> { check }, placeholder: "איזו מילה זו?") { |v| @guess = v },
    Row(
      Button("בדיקה", flex: 1) { check },
      Button("מילה אחרת", kind: "plain", flex: 1) { pick }
    ),
    Text(@note, align: "center"),
    title: "מילה מבולבלת"
  )
end
