# title: Warning: no ending can be reached from start
# expect: W15@4
story "Forever";
start a;

scene a {
  choice "Go to b" -> b;
}

scene b {
  choice "Back to a" -> a;
}
