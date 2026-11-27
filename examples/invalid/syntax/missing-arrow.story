# title: Invalid: missing -> in a choice
# expect: P01@7
story "Lake";
start shore;

scene shore {
  choice "Swim" lake;
}

ending lake win { }
