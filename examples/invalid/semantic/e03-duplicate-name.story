# title: Invalid: same name for a character and an item
# expect: E03@7
story "Twins";
start hall;

character Guard "Old Guard";
item Guard "Guard's Badge";

scene hall {
  Guard: "Move along.";
  choice "Leave" -> out;
}

ending out win { }
