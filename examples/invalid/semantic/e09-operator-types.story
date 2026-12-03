# title: Invalid: operators used on the wrong types
# expect: E09@6 E09@7
story "Types";
start a;

var x = 1 + true;
var y = not 5;

ending a win { }
