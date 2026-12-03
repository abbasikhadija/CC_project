# title: Runtime: goto loop with no player choice
# expect: OK
# play: 1
# result: R02@13
story "Spin";
start a;

scene a {
  choice "Spin" -> spin;
  choice "Stop" -> out;
}

scene spin { goto spin; }

ending out win { }
