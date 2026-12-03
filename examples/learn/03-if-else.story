# title: Learn 3: if / else
# expect: OK
# result: neutral
story "If Else";
start main;

var age = 20;

scene main {
  if (age >= 18) {
    say "You are an adult.";
  } else {
    say "You are a child.";
  }
  goto done;
}

ending done neutral { }
