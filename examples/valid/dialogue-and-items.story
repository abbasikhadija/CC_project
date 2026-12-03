# title: Valid: dialogue, give and take, neutral ending
# expect: OK
# play: 1 1
# result: neutral
story "Market Day";
start square;

character Seller "Fruit Seller";
item apple "Red Apple";
var coins = 3;

scene square {
  Seller: "Fresh apples, one coin each!";
  choice "Buy an apple" -> stall;
}

scene stall {
  give apple;
  give apple;
  coins = coins - 1;
  Seller: "Enjoy it!";
  take apple;
  take apple;
  choice "Go home" -> home when not has apple and coins == 2;
  choice "Wait" -> square;
}

ending home neutral { say "You walk home with an empty basket."; }
