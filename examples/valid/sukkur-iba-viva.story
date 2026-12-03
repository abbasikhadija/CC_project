# title: Valid: Ali and the Viva of Doom (Sukkur IBA comedy)
# expect: OK
# play: 1 1 1 2 1
# result: win
story "Ali and the Viva of Doom";
start hostel;

var snoozes = 3;
var chai = 0;
var marks = 0;
character Ali "Ali (CS, 3rd year)";
character Hamza "Hamza (best friend, worst influence)";
character Guard "Main Gate Guard";
character Sir "Sir Compiler";
item card "University ID Card";
item laptop "Laptop (3% battery)";

scene hostel {
  say "8:55 AM, boys hostel, Sukkur IBA. The compiler viva is at 9:00.";
  Ali: "WHO set my alarm for 8:55 PM?!";
  choice "Grab the ID card and RUN" -> grab;
  choice "Five more minutes..." -> snooze;
}

scene snooze {
  snoozes = snoozes - 1;
  if (snoozes == 0) {
    goto overslept;
  }
  say "Ali dreams that the lexer is chasing him with a semicolon.";
  choice "Five more minutes..." -> snooze;
  choice "Okay okay, get up" -> grab;
}

scene grab {
  give card;
  give laptop;
  say "Ali runs out in slippers. Outside it is 47 degrees. Normal Sukkur morning.";
  goto gate;
}

scene gate {
  Guard: "Beta, card dikhao!";
  if (has card) {
    say "The guard checks the card slower than traffic on Airport Road.";
  } else {
    say "The guard just stares.";
  }
  choice "Shortcut through the cafeteria" -> cafe;
  choice "Sprint straight to the CS lab" -> lab;
}

scene cafe {
  chai = chai + 1;
  Hamza: "Yaar, one chai. The viva will not run away.";
  choice "One more chai" -> cafe when chai < 3;
  choice "Rush to the lab!" -> lab;
}

scene lab {
  say "Load shedding. The AC is off. SEPCO has chosen violence today.";
  Sir: "Ali. Tell me the difference between a lexer and a parser.";
  choice "The lexer makes tokens, the parser builds the AST" -> correct;
  choice "Sir, the lexer is a type of chai" -> wrong when chai >= 2;
  choice "Sir, blame the load shedding" -> excuse;
}

scene correct {
  marks = 10 - chai;
  if (chai >= 2) {
    say "His hands shake from all the chai, but the answer is perfect.";
  }
  Sir: "Correct. Now go and drink some water.";
  goto pass;
}

scene wrong {
  Sir: "Too much chai, Ali. Come back next semester.";
  goto fail;
}

scene excuse {
  Sir: "The compiler runs on your brain, not on SEPCO.";
  goto retake;
}

ending pass win { say "Ali passes the viva and celebrates with a sunset walk by the Sukkur Barrage. LEGEND."; }
ending fail lose { say "Ali leaves the lab with a fail and four empty chai cups."; }
ending retake neutral { say "Sir gives Ali one more chance next week. The battle continues."; }
ending overslept lose { say "Ali wakes up at noon. The viva happened without him. Even the lexer feels sad."; }
