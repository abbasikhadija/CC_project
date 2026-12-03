# title: Invalid: goto to undefined scene
# expect: E02@8
story "Lost Lake";
start shore;

scene shore {
  if (true) {
    goto lake;
  }
  choice "Go home" -> home;
}

ending home win { }
