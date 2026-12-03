# title: Boundary: start names an ending (one-scene story)
# expect: OK
# result: neutral
story "Shortest Story";
start finish;

ending finish neutral { say "It was over before it began."; }
