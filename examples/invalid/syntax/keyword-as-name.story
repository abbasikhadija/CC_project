# title: Invalid: keyword used as a scene name
# expect: P04@6
story "Reserved";
start a;

scene win {
  choice "Go" -> a;
}

ending a win { }
