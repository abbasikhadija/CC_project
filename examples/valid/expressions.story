# title: Valid: precedence, unary minus and integer division
# expect: OK
# play: 1
# result: win
story "Maths Test";
start desk;

var a = -7 / 2;
var b = 2 + 3 * 4;
var c = (2 + 3) * 4;
var d = - - 5;
var ok = a == -3 and b == 14 and c == 20 and d == 5;
var name = "Ada";

scene desk {
  say "Answer the questions.";
  choice "Hand in the test" -> marking;
}

scene marking {
  if (ok and name == "Ada" and not (b > c) or false) {
    goto pass;
  } else {
    goto fail;
  }
}

ending pass win { say "Full marks!"; }
ending fail lose { say "Try again."; }
