# title: Invalid: assigning a string to an int variable
# expect: E07@9
story "Rich";
start hall;

var gold = 0;

scene hall {
  gold = "rich";
  choice "Leave" -> out;
}

ending out win { }
