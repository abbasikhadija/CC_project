# title: Invalid: unterminated string (lexer keeps going)
# expect: L02@7 L01@8
story "Open Quote";
start a;

scene a {
  say "This string never ends;
  gold = 5 $ 3;
  choice "Go" -> b;
}

ending b win { }
