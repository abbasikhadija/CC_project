# title: Invalid: chained comparison x < y < z
# expect: P05@9
story "Compare";
start a;

var x = 1;
var y = 2;
var z = 3;
var ok = x < y < z;

ending a win { }
