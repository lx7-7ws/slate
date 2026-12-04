#!/usr/bin/env bash
# 冒烟测试：注册 -> 搜索 -> 加好友 -> 通过 -> 备注 -> 删除
# 用法：bash scripts/smoke-test.sh [baseUrl]
set -euo pipefail

BASE=${1:-http://localhost:18082}
SUFFIX=$(date +%s)
A="alice_$SUFFIX"
B="bob_$SUFFIX"

py() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }

post() { curl -s -X POST "$1" -H 'Content-Type: application/json' -H "Authorization: Bearer $2" -d "$3"; }
get()  { curl -s "$1" -H "Authorization: Bearer $2"; }

echo "1) 注册两个用户"
RA=$(post "$BASE/api/auth/register" "" "{\"username\":\"$A\",\"password\":\"123456\",\"nickname\":\"阿黎\"}")
RB=$(post "$BASE/api/auth/register" "" "{\"username\":\"$B\",\"password\":\"123456\",\"nickname\":\"小博\"}")
TA=$(echo "$RA" | py "d['data']['token']")
TB=$(echo "$RB" | py "d['data']['token']")
IDB=$(echo "$RB" | py "d['data']['user']['id']")
echo "   alice=$A  bob=$B  bobId=$IDB"

echo "2) 重复注册同一用户名（应报 409）"
post "$BASE/api/auth/register" "" "{\"username\":\"$A\",\"password\":\"123456\",\"nickname\":\"阿黎\"}" \
  | py "d['code'], d['message']"

echo "3) 未带 token 访问（应报 401）"
curl -s "$BASE/api/user/me" | py "d['code'], d['message']"

echo "4) alice 搜索 bob"
get "$BASE/api/user/search?keyword=$B" "$TA" | py "[(u['username'], u['friend']) for u in d['data']]"

echo "5) alice 向 bob 发起好友申请"
post "$BASE/api/friend/request" "$TA" "{\"toUserId\":$IDB,\"message\":\"你好，我是阿黎\"}" | py "d['message']"

echo "6) 重复申请（应报 409）"
post "$BASE/api/friend/request" "$TA" "{\"toUserId\":$IDB,\"message\":\"再来一次\"}" | py "d['code'], d['message']"

echo "7) bob 查看收到的申请"
REQ=$(get "$BASE/api/friend/requests" "$TB")
REQID=$(echo "$REQ" | py "d['data']['received'][0]['id']")
echo "$REQ" | py "d['data']['received'][0]['fromUser']['nickname'], d['data']['received'][0]['message']"

echo "8) bob 通过申请（申请 id=$REQID）"
post "$BASE/api/friend/request/$REQID/handle" "$TB" '{"accept":true}' | py "d['data']['displayName'], d['data']['friendId']"

echo "9) 双方好友列表"
echo -n "   alice 侧: "; get "$BASE/api/friend/list" "$TA" | py "[f['displayName'] for f in d['data']]"
echo -n "   bob 侧:   "; get "$BASE/api/friend/list" "$TB" | py "[f['displayName'] for f in d['data']]"

echo "10) alice 给 bob 设置备注"
IDA=$(echo "$RA" | py "d['data']['user']['id']")
curl -s -X PUT "$BASE/api/friend/remark" -H 'Content-Type: application/json' -H "Authorization: Bearer $TA" \
  -d "{\"friendId\":$IDB,\"remark\":\"同事小博\"}" | py "d['code']"
get "$BASE/api/friend/list" "$TA" | py "d['data'][0]['displayName']"

echo "11) alice 删除 bob（单边删除）"
curl -s -X DELETE "$BASE/api/friend/$IDB" -H "Authorization: Bearer $TA" | py "d['code']"
echo -n "   alice 侧: "; get "$BASE/api/friend/list" "$TA" | py "[f['displayName'] for f in d['data']]"
echo -n "   bob 侧:   "; get "$BASE/api/friend/list" "$TB" | py "[f['displayName'] for f in d['data']]"

echo "12) 已是好友后重复添加（应报 409 或直接成为好友）"
post "$BASE/api/friend/request" "$TA" "{\"toUserId\":$IDB}" | py "d['code'], d['message']"

echo "全部冒烟用例执行完毕"
