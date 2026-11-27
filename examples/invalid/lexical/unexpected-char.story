# title: Invalid: unexpected character @
# expect: L01@7
story "Bad Char";
start a;

scene a {
  gold @ 5;
  choice "Go" -> b;
}

ending b win { }
