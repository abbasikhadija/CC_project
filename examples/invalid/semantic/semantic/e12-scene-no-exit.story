# title: Invalid: scene with no choice or goto
# expect: E12@11
story "Dead End";
start a;

scene a {
  choice "Left" -> b;
  choice "Right" -> out;
}

scene b {
  say "A wall.";
}

ending out win { }
