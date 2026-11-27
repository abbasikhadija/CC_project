# title: Invalid: missing } at the end of scene 2 of 4
# expect: P03@14
story "Four Rooms";
start one;

scene one {
  choice "Next" -> two;
}

scene two {
  say "The door has no frame.";
  choice "Next" -> three;

scene three {
  choice "Next" -> four;
}

ending four win { }
