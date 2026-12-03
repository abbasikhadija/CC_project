# title: Learn 7: items and inventory
# expect: OK
# result: neutral
story "Bag";
start main;

item pen "Blue Pen";

scene main {
  give pen;
  if (has pen) {
    say "You have a pen.";
  }
  take pen;
  goto done;
}

ending done neutral { }
