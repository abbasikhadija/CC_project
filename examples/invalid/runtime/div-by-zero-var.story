# title: Runtime: division by a variable holding 0
# expect: OK
# play: 1
# result: R01@16
story "Divide";
start a;

var zero = 0;
var gold = 10;

scene a {
  choice "Share the gold" -> share;
}

scene share {
  gold = gold / zero;
  choice "Done" -> out;
}

ending out win { }
