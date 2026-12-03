# title: Learn 5: a loop (like for i in range)
# expect: OK
# result: neutral
story "Loop";
start main;

var i = 1;

scene main {
  if (i <= 5) {
    say "Looping...";
    i = i + 1;
    goto main;
  }
  goto done;
}

ending done neutral { say "Loop finished: i is now 6."; }
