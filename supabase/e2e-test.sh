set -u
SB="https://wvpiirujxdajemkbxkbk.supabase.co"
KEY="sb_publishable_djRO5BYCnkFZVR1iX3bUCQ_KuuOSPRy"
PW="Mudawama-Test-2026!x9"
EMAIL="mudawama$(date +%s)@euploading.com"
echo "email=$EMAIL"
R=$(curl -s --max-time 25 -X POST "$SB/auth/v1/signup" -H "apikey: $KEY" -H 'Content-Type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"$PW\"}")
echo "signup: $(echo "$R" | jq -c 'if .access_token then {session:true, id:.user.id} else {session:false, msg:.msg, code:.code, identities:(.identities|length)} end')"
TOK=$(echo "$R" | jq -r '.access_token // empty'); ACCT=$(echo "$R" | jq -r '.user.id // empty')
[ -z "$TOK" ] && { echo "STOP no session"; exit 0; }
AUTH=(-H "apikey: $KEY" -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json')
HID="e2e-$(date +%s)"
echo "--- write habit"
curl -s --max-time 20 -X POST "$SB/rest/v1/habits" "${AUTH[@]}" -H 'Prefer: return=representation' -d "{\"id\":\"$HID\",\"name\":\"E2E اختبار\",\"kind\":\"custom\",\"icon\":\"star\",\"color\":\"#34d399\",\"target\":1,\"sort\":99}" | jq -c 'if type=="array" then {ok:true, n:length, id:.[0].id} else . end'
echo "--- write entry"
curl -s --max-time 20 -X POST "$SB/rest/v1/entries" "${AUTH[@]}" -H 'Prefer: return=representation' -d "{\"id\":\"$HID-e\",\"habit_id\":\"$HID\",\"date\":\"$(date +%F)\",\"value\":1}" | jq -c 'if type=="array" then {ok:true, n:length} else . end'
echo "--- quran write"
curl -s --max-time 20 -X POST "$SB/rest/v1/quran_progress" "${AUTH[@]}" -H 'Prefer: resolution=merge-duplicates,return=representation' -d "{\"user_id\":\"$ACCT\",\"surah\":2,\"ayah\":255,\"page\":42,\"juz\":3,\"surah_name\":\"البقرة\",\"read_pages\":7}" | jq -c 'if type=="array" then {ok:true, row:.[0]} else . end'
echo "--- quran read"
curl -s --max-time 20 "$SB/rest/v1/quran_progress?select=page,read_pages,surah_name" "${AUTH[@]}" | jq -c '.'
echo "--- SECOND SESSION"
T2=$(curl -s --max-time 20 -X POST "$SB/auth/v1/token?grant_type=password" -H "apikey: $KEY" -H 'Content-Type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"$PW\"}" | jq -r '.access_token // empty')
echo "second_token_len=${#T2}"
curl -s --max-time 20 "$SB/rest/v1/habits?select=id,name" -H "apikey: $KEY" -H "Authorization: Bearer $T2" | jq -c '{habits:.}'
curl -s --max-time 20 "$SB/rest/v1/entries?select=id,habit_id,value" -H "apikey: $KEY" -H "Authorization: Bearer $T2" | jq -c '{entries:.}'
echo "--- anon cannot see it"
curl -s --max-time 20 "$SB/rest/v1/habits?select=id" -H "apikey: $KEY" | jq -c '{anon_habits:.}'
echo "--- cleanup"
curl -s -o /dev/null -w 'del_entries:%{http_code}\n' -X DELETE "$SB/rest/v1/entries?id=eq.$HID-e" "${AUTH[@]}"
curl -s -o /dev/null -w 'del_habits:%{http_code}\n' -X DELETE "$SB/rest/v1/habits?id=eq.$HID" "${AUTH[@]}"
curl -s -o /dev/null -w 'del_quran:%{http_code}\n' -X DELETE "$SB/rest/v1/quran_progress?user_id=eq.$ACCT" "${AUTH[@]}"
echo "--- after cleanup"
curl -s --max-time 20 "$SB/rest/v1/habits?select=id" "${AUTH[@]}" | jq -c '{habits_left:.}'
curl -s --max-time 20 "$SB/rest/v1/quran_progress?select=page" "${AUTH[@]}" | jq -c '{quran_left:.}'
echo "EMAIL_USED=$EMAIL" > /tmp/e2e/last.txt
