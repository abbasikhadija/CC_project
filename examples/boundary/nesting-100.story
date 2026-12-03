# title: Boundary: 100 nested brackets (the limit)
# expect: OK
# result: neutral
story "Deep";
start top;

var deep = ((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((1))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))))));

ending top neutral { say "Deep enough."; }
