# title: Invalid: give an undeclared item
# expect: E06@9
story "Empty Hands";
start hall;

item key "Rusty Key";

scene hall {
  give sword;
  choice "Leave" -> out;
}

ending out win { }
