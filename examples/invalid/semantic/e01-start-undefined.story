# title: Invalid: start scene is not defined
# expect: E01@4
story "Nowhere";
start forrest;

scene forest {
  choice "Leave" -> home;
}

ending home win { }
