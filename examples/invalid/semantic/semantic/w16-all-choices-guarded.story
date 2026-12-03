# title: Warning: every choice is guarded, player may get stuck
# expect: W16@8
story "Locked";
start a;

var gold = 0;

scene a {
  choice "Pay" -> out when gold > 0;
}

ending out win { }
