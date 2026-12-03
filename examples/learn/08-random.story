# title: Learn 8: random dice
# expect: OK
# play: 2
# result: neutral
story "Dice";
start main;

var dice = random(1, 6);

scene main {
  if (dice == 6) {
    say "Six! You win.";
  } else {
    say "Not a six. Try again.";
  }
  choice "Roll again" -> roll;
  choice "Stop" -> stop;
}

scene roll {
  dice = random(1, 6);
  goto main;
}

ending stop neutral { say "Thanks for playing."; }
