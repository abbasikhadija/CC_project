# title: Boundary: largest number, leading zeros, negative random bounds
# expect: OK
# play: 1
# result: win
story "Big Numbers";
start vault;

var big = 2147483647;
var seven = 007;
var luck = random(-5, -1);
var gap = random(-3, 3);

scene vault {
  luck = luck * -1;
  if (big - 2147483647 == 0 and seven == 7 and luck >= 1 and luck <= 5) {
    choice "Open the vault" -> rich;
  }
  choice "Give up" -> poor;
}

ending rich win { say "The vault opens."; }
ending poor lose { say "You leave empty-handed."; }
