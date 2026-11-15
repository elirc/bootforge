#!/bin/bash
cd /c/Users/Owner/Downloads/bootforge-master
OUT=/c/Users/Owner/AppData/Local/Temp/claude/0134a5b3e10f663c/d506701e-dba9-41de-b802-67c23b2df4eb/scratchpad/phase1a
: > $OUT/valloop.log
for c in $(cat $OUT/order.txt); do
  node --no-warnings tools/validate.mjs --course $c --concurrency 2 > $OUT/v-$c.log 2>&1
  code=$?
  echo "$c exit=$code $(grep -c '^  - ' $OUT/v-$c.log) $(grep 'cache:' $OUT/v-$c.log)" >> $OUT/valloop.log
done
echo DONE >> $OUT/valloop.log
