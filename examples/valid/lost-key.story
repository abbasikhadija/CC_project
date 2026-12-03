# title: Valid: The Lost Key (SPEC sample, golden test)
# expect: OK
# play: 2 1
# result: win
story "The Lost Key";
start forest;

var gold = 0;
var brave = false;
character Guard "Old Guard";
item key "Rusty Key";

scene forest {
  say "You wake up in a dark forest.";
  choice "Follow the river" -> river;
  choice "Enter the cave" -> cave;
}

scene cave {
  say "Something shines in the dark...";
  give key;
  gold = gold + 10;
  brave = true;
  goto gate;
}

scene river {
  say "You find a pouch of coins!";
  gold = gold + 25;
  goto gate;
}

scene gate {
  Guard: "Halt! Who goes there?";
  if (has key) {
    choice "Unlock the gate" -> castle;
  } else {
    say "The gate is locked.";
  }
  choice "Bribe the guard" -> castle when gold >= 20;
  choice "Run away" -> lost;
}

ending castle win  { say "You enter the castle. You win!"; }
ending lost   lose { say "You wander forever..."; }
