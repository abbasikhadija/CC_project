# title: Invalid: if condition is not bool
# expect: E08@9
story "Rich?";
start hall;

var gold = 0;

scene hall {
  if (gold) {
    say "Rich!";
  }
  choice "Leave" -> out;
}

ending out win { }
