# title: Invalid: variable used before its declaration
# expect: E04@6
story "Order";
start a;

var total = price + 1;
var price = 5;

ending a win { }
