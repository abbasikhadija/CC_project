# title: Learn 4: input with choices
# expect: OK
# play: 1
# result: win
story "Input";
start main;

scene main {
  say "Do you like tea or coffee?";
  choice "Tea" -> tea;
  choice "Coffee" -> coffee;
}

ending tea win { say "Good choice! Chai is life."; }
ending coffee neutral { say "Coffee is fine too."; }
