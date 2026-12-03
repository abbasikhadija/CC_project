# title: Runtime: every guard is false, player is stuck
# expect: W16@12
# play: 1
# result: R03@12
story "Stuck";
start a;

var keys = 0;

scene a { choice "Enter" -> vault; }

scene vault {
  if (keys > 0) {
    choice "Unlock" -> out;
  }
  choice "Pick the lock" -> out when keys > 1;
}

ending out win { }
