# title: Invalid: choice inside an ending
# expect: E11@10
story "Never Over";
start a;

scene a {
  choice "Finish" -> done;
}

ending done win { choice "Again" -> a; }
