# title: Boundary: "#" inside a string, scenery and Scene as names, last-line comment
# expect: OK
# play: 1
# result: win
story "Room #3";
start scenery;

var Scene = 1;

scene scenery {
  say "You stand in Room #3. # this is still text";
  Scene = Scene + 1;
  choice "Leave room #3" -> exit when Scene == 2;
  choice "Stay" -> scenery;
}

ending exit win { say "Out!"; }
# the file ends with this comment and no newline