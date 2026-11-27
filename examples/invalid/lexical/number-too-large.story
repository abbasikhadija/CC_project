# title: Invalid: number literal too large
# expect: L03@6
story "Overflow";
start a;

var big = 2147483648;

ending a win { }
