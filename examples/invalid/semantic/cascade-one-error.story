# title: Invalid: one undefined variable used twice gives one error
# expect: E04@9
story "Cascade";
start a;

var gold = 0;

scene a {
  if (golt > 5) {
    gold = golt * 2;
  }
  choice "Leave" -> out;
}

ending out win { }
