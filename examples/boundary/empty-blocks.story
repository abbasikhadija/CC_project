# title: Boundary: empty ending and empty if/else blocks
# expect: OK
# play: 1
# result: lose
story "Nothing Here";
start hall;

var lamp = false;

scene hall {
  if (lamp) { } else { }
  choice "Walk on" -> void;
}

ending void lose { }
