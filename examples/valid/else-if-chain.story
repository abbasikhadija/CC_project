# title: Valid: else-if chain with random
# expect: OK
# play: 1
# result: lose
story "Dice Game";
start table;

var roll = 0;
var score = 0;

scene table {
  say "You sit down at the dice table.";
  choice "Roll the dice" -> throw;
}

scene throw {
  roll = random(1, 6);
  if (roll >= 5) {
    score = score + 2;
    say "A great roll!";
  } else if (roll >= 3) {
    score = score + 1;
    say "Not bad.";
  } else {
    say "Snake eyes.";
  }
  if (score >= 2) {
    goto prize;
  } else {
    goto broke;
  }
}

ending prize win { say "You win the pot!"; }
ending broke lose { say "You lose your bet."; }
