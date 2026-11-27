# title: Invalid: declaration after a scene
# expect: P06@10
story "Late";
start a;

scene a {
  choice "Go" -> b;
}

var late = 1;

ending b win { }
