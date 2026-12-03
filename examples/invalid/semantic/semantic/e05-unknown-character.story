# title: Invalid: speaker is not a declared character
# expect: E05@9
story "Strangers";
start hall;

character Guard "Old Guard";

scene hall {
  Wizard: "Hi";
  choice "Leave" -> out;
}

ending out win { }
