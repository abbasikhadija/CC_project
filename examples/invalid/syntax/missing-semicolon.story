# title: Invalid: missing ; after say
# expect: P02@7
story "Hello";
start a;

scene a {
  say "Hello"
  choice "Go" -> b;
}

ending b win { }
