# title: Learn 2: variables and maths
# expect: OK
# result: neutral
story "Variables";
start main;

var a = 10;
var b = 3;
var sum = a + b;
var product = a * b;
var half = a / b;
var name = "Ali";
var isBig = sum > 12;

ending main neutral { say "Look at the Variables panel on the right."; }
