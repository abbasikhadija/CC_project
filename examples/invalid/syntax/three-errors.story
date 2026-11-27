# title: Invalid: three syntax errors in three scenes, one run
# expect: P01@9 P02@14 P05@19
story "Three Mistakes";
start a;

var n = 1;

scene a {
  choice "Swim" lake;
  choice "Walk" -> b;
}

scene b {
  say "Halfway"
  choice "Go on" -> c;
}

scene c {
  choice "Finish" -> lake when 1 < n < 3;
}

ending lake win { }
