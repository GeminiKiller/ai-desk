#!/bin/sh
# Starts a built program on a copy of the files, asks two people something, and checks the answers.
set -eu
cd "$(dirname "$0")/.."
program="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
port=4799
at="http://127.0.0.1:$port"
place="$(mktemp -d)"
cp -R web team bench skills companies shared "$place/"
cp "$program" "$place/"
cd "$place"
"./$(basename "$program")" --no-open --port "$port" > log.txt 2>&1 &
office=$!
trap 'kill "$office" 2>/dev/null || true; cat log.txt' EXIT

# The text goes in on standard input, because Windows changes letters such as "ë" on a command line.
post() {
  printf '%s' "$2" | curl -sS --fail-with-body -X POST -H 'X-Office: 1' -H 'Content-Type: application/json' --data-binary @- "$at/api/$1" || { echo " (while asking for: $1)"; exit 1; }
}
wait_for() {
  n=0
  until curl -fsS "$at/api/state" 2>/dev/null | grep -q "$1"; do
    n=$((n + 1)); [ "$n" -lt 60 ] || { echo "Never saw: $1"; exit 1; }
    sleep 0.5
  done
}

wait_for '"name":"Marlo"'
curl -fsS "$at/" | grep -q '<title>'
curl -fsS "$at/office.wasm" -o office.wasm && cmp office.wasm web/office.wasm

# The checks of the set-up: a missing command and one that does not exist fail, one that answers passes.
post try '{"id":1,"brain":"command","command":" "}'
wait_for '"trial":{"id":1,[^}]*"done":true,"saved":true,"disk":"","shared":"","trouble":"There is no command'
post try '{"id":2,"brain":"command","command":"no-such-program-here"}'
wait_for '"trial":{"id":2,[^}]*"trouble":"This computer does not know that command'
post try '{"id":3,"brain":"command","command":"echo ready"}'
wait_for '"trial":{"id":3,[^}]*"trouble":"","said":"ready"'
if (post settings '{"brain":"command","command":" ","boss":"Kim","welcomed":true}') > /dev/null 2>&1; then echo "Took an empty command"; exit 1; fi
[ ! -e shared/.ai-desk-test ] && [ ! -e .office/.ai-desk-test ]
post settings '{"brain":"practice","boss":"Kim","welcomed":true}'
post say '{"to":"dot","text":"Hello","spoken":true}'
wait_for 'practice mode'
post hire '{"person":{"id":"","name":"Zoë","role":"Tester","about":"Tests things.","brain":"","model":"","access":"read","web":false,"skills":["break-it"],"desk":99,"looks":{"hair":1,"hairColor":2826784,"skin":9067068,"top":14375490,"bottom":2375774,"wears":0,"wearColor":2306093,"keepsake":1},"pitch":1,"rate":1,"ask":[],"persona":"You test things."},"replacing":false}'
wait_for '"name":"Zoë"'

# A meeting: two people talk, one writes the notes, and everyone goes back to work.
post meet '{"text":"Do we open on Monday?","who":["dot","otto"],"rounds":2}'
wait_for '"meeting":{"who"'
wait_for '"kind":"notes"'
wait_for '"meeting":null'
grep -q 'Do we open on Monday' .office/log.jsonl

# What the meeting decided is on the to-do list. One job is done and ticked off.
state() { curl -fsS "$at/api/state"; }
wait_for '"who":"you","text":"which AI'
todo="$(state | tr '{' '\n' | sed -n 's/^"id":\([0-9]*\),"who":"\([a-z]*\)","text":"show how.*/\1 \2/p' | head -n 1)"
job="${todo% *}"
who="${todo#* }"
post todo "{\"act\":\"start\",\"ids\":[$job]}"
wait_for '"text":"show how[^}]*"state":"ready"'
post todo "{\"act\":\"done\",\"ids\":[$job]}"
grep -q '"text":"show how[^}]*"state":"done"' .office/chats/plan.json

# A new chat puts the old one on the shelf, where it can be read and taken up again.
post fresh "{\"who\":\"$who\"}"
[ ! -e ".office/chats/$who.jsonl" ]
then="$(state | tr '{' '\n' | sed -n "s/^\"who\":\"$who\",\"at\":\([0-9]*\),.*/\1/p" | head -n 1)"
curl -fsS "$at/api/past/$who/$then" | grep -q 'From the meeting'
post resume "{\"who\":\"$who\",\"at\":$then}"
grep -q 'From the meeting' ".office/chats/$who.jsonl"

# The handbook: what the company does, and an SOP that the office reads back from its file.
post about '{"text":"We bake bread in Zürich."}'
post sop '{"sop":{"id":"","name":"Give a \"refund\"","about":"Money back.","who":["dot","nobody"],"body":"1. Say sorry.\n2. Pay."}}'
wait_for '"id":"give-a-refund"'
grep -q 'We bake bread in Zürich' company/about.md
grep -q 'for: \[dot\]' company/sops/give-a-refund.md
curl -fsS "$at/api/state" | grep -q 'We bake bread in Zürich'

# Another company moves in, with its people, skills and handbook. Undoing it brings everybody back.
curl -fsS "$at/api/companies" | grep -q '"id":"trading"'
hired="$(ls team)"
post move '{"who":"trading"}'
[ -e team/boris.md ] && [ -e bench/dot.md ] && [ ! -e team/dot.md ]
[ -e skills/size-the-risk/SKILL.md ]
grep -q 'percent' company/about.md
state | grep -q '"company":"trading"'
state | grep -q '"desks":"trading"'
state | grep -q '"chats":{}'
if (post move '{"who":"../team"}') > /dev/null 2>&1; then echo "Moved in a company that is not there"; exit 1; fi
post undo '{}'
[ "$(ls team)" = "$hired" ]
grep -q 'We bake bread in Zürich' company/about.md
state | grep -q '"desks":"groups"'
state | grep -q 'From the meeting'
# One person from another company brings their skills along.
post hire "$(curl -fsS "$at/api/companies" | tr -d '\n' | sed 's/.*\({"id":"greta".*\),{"id":"kenji".*/{"person":\1,"replacing":false}/')"
wait_for '"name":"Greta"'
[ -e skills/keep-a-trade-journal/SKILL.md ]
post fire '{"who":"greta"}'

# Files: one is handed over, a second with the same name gets a number, a change makes a new version,
# and the first version comes back.
give() { printf '%s' "$2" | curl -sS --fail-with-body -X POST -H 'X-Office: 1' -H "X-Name: $1" --data-binary @- "$at/api/give"; }
[ "$(give 'price%20list.txt' 'Cake 4')" = '"price list.txt"' ]
[ "$(give 'price%20list.txt' 'Cake 11')" = '"price list 2.txt"' ]
printf 'Cake 12.50' > "shared/price list.txt"
post look '{}'
n=0
until curl -fsS "$at/api/papers" | grep -q '"price list.txt","all":\[[^]]*"changed"'; do n=$((n + 1)); [ "$n" -lt 20 ] || { echo "Never saw the change"; exit 1; }; sleep 0.5; done
first="$(curl -fsS "$at/api/papers" | sed 's/.*"price list.txt","all":\[{"id":\([0-9]*\).*/\1/')"
ticket="$(state | sed 's/.*"ticket":"\([^"]*\)".*/\1/')"
[ "$(curl -fsS "$at/show/$ticket/$first/price%20list.txt")" = 'Cake 4' ]
[ "$(curl -fsS "$at/show/$ticket/now/price%20list.txt")" = 'Cake 12.50' ]
if curl -fsS "$at/show/none/now/price%20list.txt" > /dev/null 2>&1; then echo "Showed a file without the ticket"; exit 1; fi
if curl -fsS --path-as-is "$at/show/$ticket/now/../log.txt" > /dev/null 2>&1; then echo "Showed a file from outside the folder"; exit 1; fi
post back "{\"path\":\"price list.txt\",\"version\":$first}"
[ "$(cat "shared/price list.txt")" = 'Cake 4' ]

# Plan a job, do it at once, and keep it for next time.
post zone '{"zone":[{"from":0,"minutes":480}]}'
if (post calendar '{"act":"put","job":{"who":"dot","text":"Too late","every":"once","days":[20000]}}') > /dev/null 2>&1; then echo "Planned something for a day that is over"; exit 1; fi
post calendar '{"act":"put","job":{"who":"dot","text":"Write the news.","days":[1,5],"at":510}}'
planned="$(curl -fsS "$at/api/state" | sed 's/.*"jobs":\[{"id":\([0-9]*\).*/\1/')"
post calendar "{\"act\":\"now\",\"job\":{\"id\":$planned,\"who\":\"dot\",\"text\":\"\"}}"
wait_for '"text":"Write the news.","state":"ready"'
grep -q 'Write the news' .office/calendar.json

post note '{"who":"dot","act":"add","text":"Likes short answers."}'
post fresh '{"who":"dot"}'
grep -q 'Likes short answers' .office/notebooks/dot.json

# Decorate the office. It takes only what it knows, inside the room.
refused() { if (post decor "$1") > /dev/null 2>&1; then echo "Took a decoration that makes no sense: $1"; exit 1; fi; }
refused '{"look":"swamp","things":[],"pets":[]}'
refused '{"look":"loft","things":[{"id":1,"kind":"lamp","x":99,"z":0}],"pets":[]}'
refused '{"look":"loft","things":[],"pets":[{"id":1,"kind":"dragon","name":"Smaug"}]}'
[ ! -e .office/decor.json ]
post decor '{"look":"loft","things":[{"id":1,"kind":"lamp","x":2,"z":3,"turn":0,"on":true}],"pets":[{"id":1,"kind":"duck","coat":2,"name":"Butter"}]}'
curl -fsS "$at/api/state" | grep -q '"look":"loft"'
grep -q 'Butter' .office/decor.json

# Names change all together or not at all. The old one still works, and the file keeps it.
if (post names '{"names":[{"id":"office","name":"Crumb Bakery"},{"id":"bex","name":"Dot"}]}') > /dev/null 2>&1; then echo "Two people with one name"; exit 1; fi
state | grep -q '"office":""'
post names '{"names":[{"id":"office","name":"Crumb Bakery"},{"id":"bex","name":"Nina"}]}'
wait_for '"name":"Nina"'
state | grep -q '"office":"Crumb Bakery"'
grep -q 'was: \["Bex"\]' team/bex.md
grep -q 'Bex is called Nina now' .office/log.jsonl

# Fire someone, reset the office, and undo it. The log and the shared folder must come through.
echo "mine" > shared/mine.txt
post fire '{"who":"pim","why":"Too many fonts"}'
wait_for 'Too many fonts'
grep -q 'Too many fonts' .office/log.jsonl
[ ! -e team/pim.md ]
[ -e bench/pim.md ]
if printf '%s' '{"parts":["team"],"word":"yes"}' | curl -fsS -X POST -H 'X-Office: 1' -H 'Content-Type: application/json' --data-binary @- "$at/api/reset" 2>/dev/null; then echo "Reset without the word"; exit 1; fi
people() { set -- team/*.md; echo "$#"; }
hired="$(people)"
post reset '{"parts":["chats","team","company","decor","settings"],"word":"reset"}'
[ -e team/pim.md ]
[ "$(people)" -eq 7 ]
[ "$(cat shared/mine.txt)" = "mine" ]
state | grep -q '"chats":{}'
[ ! -e .office/notebooks/dot.json ]
state | grep -q '"plan":\[\]'
state | grep -q '"jobs":\[\]'
[ ! -e company/about.md ]
[ ! -e .office/decor.json ]
post undo '{}'
grep -q 'Butter' .office/decor.json
curl -fsS "$at/api/state" | grep -q '"look":"loft"'
state | grep -q '"text":"show how'
state | grep -q '"text":"Write the news.","every":"week"'
[ ! -e team/pim.md ]
[ "$(people)" -eq "$hired" ]
curl -fsS "$at/api/state" | grep -q '"boss":"Kim"'
grep -q 'Say sorry' company/sops/give-a-refund.md
curl -fsS "$at/api/state" | grep -q '"id":"give-a-refund"'
post drop '{"who":"give-a-refund"}'
[ ! -e company/sops/give-a-refund.md ]
grep -q 'The reset was undone' .office/log.jsonl
state | grep -q 'Likes short answers'
state | grep -q '"office":"Crumb Bakery"'

# It closes when it is asked to, and not when the question is for another office.
if (post close '{"office":"/somewhere/else"}') > /dev/null 2>&1; then echo "Closed the wrong office"; exit 1; fi
post close '{}'
wait "$office"
echo "The office works."
