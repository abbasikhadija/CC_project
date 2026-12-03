# title: Learn 6: a character speaks
# expect: OK
# result: neutral
story "Talk";
start main;

character Teacher "Sir Ahmed";

ending main neutral { Teacher: "Assalam o Alaikum, class!"; }
