#!/usr/bin/env bash
# 演示数据：3 个用户 + 2 个好友 + 1 条待处理申请
set -euo pipefail

BASE=${1:-http://localhost:18082}
py() { python3 -c "import sys,json;d=json.load(sys.stdin);print(eval(sys.argv[1]))" "$1"; }

# 注册或登录，输出 token
auth() {
  local u=$1 n=$2
  local r
  r=$(curl -s -X POST "$BASE/api/auth/register" -H 'Content-Type: application/json' \
        -d "{\"username\":\"$u\",\"password\":\"123456\",\"nickname\":\"$n\"}")
  if [ "$(echo "$r" | py "d['code']")" != "0" ]; then
    r=$(curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
          -d "{\"username\":\"$u\",\"password\":\"123456\"}")
  fi
  echo "$r"
}

LILY=$(auth demo_lily 林小满)
TL=$(echo "$LILY" | py "d['data']['token']")
IDL=$(echo "$LILY" | py "d['data']['user']['id']")

for pair in "zhouye 周野" "chenyu 陈屿" "sunian 苏念"; do
  set -- $pair
  U=$1; N=$2
  R=$(auth "$U" "$N")
  T=$(echo "$R" | py "d['data']['token']")
  ID=$(echo "$R" | py "d['data']['user']['id']")
  curl -s -X POST "$BASE/api/friend/request" -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $T" -d "{\"toUserId\":$IDL,\"message\":\"我是$N\"}" >/dev/null
  echo "$U -> id=$ID"
done

# lily 通过 zhouye / chenyu 的申请，保留 sunian 待处理
REQ=$(curl -s "$BASE/api/friend/requests" -H "Authorization: Bearer $TL")
python3 - "$BASE" "$TL" "$REQ" <<'PY'
import json, sys, urllib.request
base, token, raw = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
for r in raw["data"]["received"]:
    nick = (r.get("fromUser") or {}).get("nickname", "")
    if nick in ("周野", "陈屿"):
        req = urllib.request.Request(
            f"{base}/api/friend/request/{r['id']}/handle",
            data=json.dumps({"accept": True}).encode(),
            headers={"Content-Type": "application/json", "Authorization": "Bearer " + token},
            method="POST")
        urllib.request.urlopen(req).read()
        print("accepted:", nick)
PY

# lily 给周野设备注
ZHOU=$(curl -s "$BASE/api/friend/list" -H "Authorization: Bearer $TL" | py "[f['friendId'] for f in d['data'] if f['nickname']=='周野'][0]")
curl -s -X PUT "$BASE/api/friend/remark" -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TL" -d "{\"friendId\":$ZHOU,\"remark\":\"老周\"}" >/dev/null

echo "演示数据准备完成"
curl -s "$BASE/api/friend/list" -H "Authorization: Bearer $TL" | py "[(f['displayName'], f['username']) for f in d['data']]"
curl -s "$BASE/api/friend/requests" -H "Authorization: Bearer $TL" | py "len(d['data']['received'])"
