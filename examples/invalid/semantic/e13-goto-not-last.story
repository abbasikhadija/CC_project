# title: Invalid: statement after goto
# expect: E13@7
story "Too Late";
start a;

scene a {
  goto out;
  say "This never runs.";
}

ending out win { }
