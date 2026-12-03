# title: Warning: goto after a choice hides the choice
# expect: W17@8
story "Hasty";
start a;

scene a {
  choice "Stay" -> a;
  goto out;
}

ending out win { }
