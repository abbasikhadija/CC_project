# title: Invalid: random(6, 1) and division by literal 0
# expect: E10@6 E10@7
story "Bad Maths";
start a;

var dice = random(6, 1);
var half = 10 / 0;

ending a win { }
