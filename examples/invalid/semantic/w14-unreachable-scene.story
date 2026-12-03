# title: Warning: scene cannot be reached from start
# expect: W14@10
story "Secret Room";
start a;

scene a {
  choice "Leave" -> out;
}

scene secret {
  choice "Leave" -> out;
}

ending out win { }
