# title: Invalid: ! and && instead of not and and
# expect: L01@9 L01@10
story "Logic";
start a;

var ok = true;

scene a {
  choice "Go" -> b when !ok;
  choice "Stay" -> a when ok && true;
}

ending b win { }
