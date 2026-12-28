#!/bin/sh
# Usage: sh goblin.sh <tool path> <output file> [body] [options]
# Body, all values come from the guide of the tool:
#   --file <file> --type <content-type>   the file is the request body
#   --json <json | @file>                 a JSON object
#   --text <field>=<file>                 adds the text of a file to the JSON object; can repeat
# Options: --query <k=v&k=v>, --max-bytes <n>, --download <field>, --print-header <name>
# Prints "saved <file> (<n> bytes)" (exit 0) or "error <CODE>: <message>" (1, or 2: nothing sent).
# After the option loop, "$@" holds only the --text values: sh has no arrays.
# Temp files are next to the output file, so the last mv cannot leave half a file.
# awk cannot see a missing last new line or a NUL byte, so json_text compares the counts of wc.
# sed does the escapes: gsub of the macOS awk is too slow for 4 MB on one line.
# iconv writes to a file: the macOS iconv fails on a large valid file when it writes to /dev/null.

LC_ALL=C
export LC_ALL

fail() {
  printf 'error %s: %s\n' "$2" "$3"
  exit "$1"
}

size_of() {
  echo "$(($(wc -c < "$1")))"
}

check_input() {
  [ -f "$1" ] && [ -r "$1" ] || fail 2 NO_INPUT "cannot read the file $1"
  [ -z "$max_bytes" ] || [ "$(size_of "$1")" -le "$max_bytes" ] ||
    fail 2 TOO_LARGE "$1 is larger than $max_bytes bytes"
}

check_output() {
  if [ -e "$output" ] || [ -L "$output" ]; then
    fail "$1" OUTPUT_EXISTS "$output already exists$link_note"
  fi
}

clean() {
  sed 's/[[:cntrl:]]//g' | awk '
    {
      if (length($0) > 300) {
        $0 = substr($0, 1, 300)
        sub(/[\300-\377][\200-\277]*$/, "")
      }
      print
      exit
    }'
}

json_string() {
  sed -n '/"'"$1"'"[[:space:]]*:[[:space:]]*"/{
s//\
/
s/^.*\n//
s/^\([^"\\]*\(\\.[^"\\]*\)*\)".*/\1/
s/\\\(["\\/]\)/\1/g
p
q
}' "$tmp/answer"
}

header() {
  awk -v name="$1" '
    /^HTTP\// { value = "" }
    tolower(substr($0, 1, length(name) + 1)) == tolower(name) ":" {
      value = substr($0, length(name) + 2)
      gsub(/^[ \t]+|[ \t\r]+$/, "", value)
    }
    END { print value }' "$tmp/headers"
}

json_text() {
  awk 'BEGIN {
    print "s/\\\\/&&/g"
    print "s/\"/\\\\&/g"
    for (i = 1; i < 32; i++) {
      code = i == 9 ? "t" : i == 13 ? "r" : sprintf("u%04x", i)
      if (i != 10) printf "s/%c/\\\\%s/g\n", i, code
    }
  }' > "$tmp/escape" &&
    sed -f "$tmp/escape" < "$1" > "$tmp/text" &&
    awk -v lines="$(($(wc -l < "$1")))" -v size="$(size_of "$tmp/text")" '
      BEGIN { ORS = "" }
      NR > 1 { print "\\n" }
      { bytes += length($0); print }
      END {
        if (lines && NR == lines) print "\\n"
        if (size > bytes + NR) exit 1
      }' "$tmp/text"
}

for program in curl awk sed wc mktemp sleep cat rm mv; do
  command -v "$program" > /dev/null || fail 2 MISSING_PROGRAM "$program is not installed"
done

origin=https://goblin-toolbox.vercel.app
if [ -n "${GOBLIN_TOOLBOX_URL+set}" ]; then
  origin=$GOBLIN_TOOLBOX_URL
  case ${origin#http://127.0.0.1:} in
    "$origin" | '' | *[!0-9]*) fail 2 BAD_ARGS 'GOBLIN_TOOLBOX_URL must be http://127.0.0.1:<port>' ;;
  esac
fi

[ $# -ge 2 ] && [ -n "$2" ] || fail 2 BAD_ARGS 'give the tool path and the output file'
tool=$1
output=$2
shift 2
case $tool in
  '' | *[!a-z0-9/-]*) fail 2 BAD_ARGS 'the tool path can have only a-z, 0-9, / and -' ;;
esac

file='' type='' json='' query='' max_bytes='' download='' print_header=''
link_note=''
left=$#
while [ "$left" -gt 0 ]; do
  [ "$left" -ge 2 ] && [ -n "$2" ] || fail 2 BAD_ARGS 'every option needs a value'
  case $1 in
    --file) file=$2 ;;
    --type) type=$2 ;;
    --json) json=$2 ;;
    --text) set -- "$@" "$2" ;;
    --query) query=$2 ;;
    --max-bytes) max_bytes=$2 ;;
    --download) download=$2 ;;
    --print-header) print_header=$2 ;;
    *) fail 2 BAD_ARGS 'unknown option, read the first lines of goblin.sh' ;;
  esac
  shift 2
  left=$((left - 2))
done

case $type in
  *[![:print:]]*) fail 2 BAD_ARGS '--type is not a content type' ;;
esac
case $query in
  *[!A-Za-z0-9._~%=\&+,:/@-]*) fail 2 BAD_ARGS 'percent-encode the special characters in --query' ;;
esac
case $max_bytes in
  *[!0-9]*) fail 2 BAD_ARGS '--max-bytes must be a number' ;;
esac
case $download$print_header in
  *[!A-Za-z0-9_-]*) fail 2 BAD_ARGS '--download and --print-header need a plain name' ;;
esac
if [ -n "$file" ]; then
  [ -n "$type" ] || fail 2 BAD_ARGS '--file needs --type'
  [ -z "$json" ] && [ $# -eq 0 ] || fail 2 BAD_ARGS 'use --file alone, or --json and --text'
  check_input "$file"
else
  [ -z "$type" ] || fail 2 BAD_ARGS '--type needs --file'
  type=application/json
fi
case $json in
  @*) check_input "${json#@}" ;;
esac
for entry in "$@"; do
  case $entry in
    *=*) ;;
    *) fail 2 BAD_ARGS '--text needs <field>=<file>' ;;
  esac
  case ${entry%%=*} in
    '' | *[!A-Za-z0-9_-]*) fail 2 BAD_ARGS 'the field of --text must be a plain name' ;;
  esac
  check_input "${entry#*=}"
done
check_output 2

case $output in
  /*) target=$output ;;
  *) target=./$output ;;
esac
tmp=$(mktemp -d "${target%/*}/.goblin.XXXXXX" 2> /dev/null) ||
  fail 2 BAD_ARGS "cannot write in the folder of $output"
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP INT TERM

: > "$tmp/body"
case $json in
  '') [ $# -eq 0 ] || echo '{}' > "$tmp/json" ;;
  @*) cat < "${json#@}" > "$tmp/json" ;;
  *) printf '%s' "$json" > "$tmp/json" ;;
esac || fail 2 NO_INPUT 'cannot copy the JSON body'
if [ -n "$file" ]; then
  cat < "$file" > "$tmp/body" || fail 2 NO_INPUT "cannot copy $file"
elif [ -f "$tmp/json" ]; then
  awk 'NF { found = /^[ \t]*[{]/; exit } END { exit !found }' "$tmp/json" ||
    fail 2 BAD_ARGS '--json must be a JSON object'
  separator='{'
  for entry in "$@"; do
    ! command -v iconv > /dev/null ||
      iconv -f utf-8 -t utf-8 < "${entry#*=}" > "$tmp/text" 2> /dev/null ||
      fail 2 BAD_ARGS "${entry#*=} is not UTF-8"
    printf '%s"%s":"' "$separator" "${entry%%=*}" >> "$tmp/body"
    json_text "${entry#*=}" >> "$tmp/body" || fail 2 BAD_ARGS "${entry#*=} is not a text file"
    printf '"' >> "$tmp/body"
    separator=,
  done
  if [ $# -eq 0 ]; then
    mv "$tmp/json" "$tmp/body"
  else
    awk '
      !opened { opened = sub(/^[ \t]*[{]/, "") }
      opened && !joined && NF { joined = 1; if (!/^[ \t]*[}]/) printf "," }
      { print }' "$tmp/json" >> "$tmp/body"
  fi || fail 2 BAD_ARGS 'cannot build the JSON body'
fi

request() {
  : > "$tmp/answer"
  status=$(curl -sS --globoff --max-time 90 -o "$tmp/answer" -w '%{http_code}' "$@" 2> "$tmp/error")
}

requests=1
while :; do
  request -D "$tmp/headers" -H "content-type: $type" --data-binary "@$tmp/body" \
    "$origin/api/tools/$tool${query:+?$query}" ||
    fail 1 UNREACHABLE "$(clean < "$tmp/error")"
  [ "$status" = 429 ] && [ "$requests" -lt 4 ] || break
  seconds=$(header retry-after)
  case $seconds in
    '' | *[!0-9]*) seconds=60 ;;
    ????*) seconds=120 ;;
  esac
  [ "$seconds" -le 120 ] || seconds=120
  sleep "$seconds"
  requests=$((requests + 1))
done

case $status in
  2??) ;;
  *)
    code=$(json_string code | clean)
    message=$(json_string message | clean)
    [ "$status" != 429 ] || fail 1 RATE_LIMITED "${message:-too many requests, try again later}"
    [ -n "$code" ] || fail 1 "HTTP_$status" 'no error body'
    fail 1 "$code" "${message:-no message}"
    ;;
esac

if [ -n "$download" ]; then
  link=$(json_string "$download")
  shown_link=$(printf '%s\n' "$link" | clean)
  case $link in
    https://* | "$origin"/*) ;;
    *) fail 1 DOWNLOAD_FAILED "${shown_link:-no link in the answer}" ;;
  esac
  request --fail "$link" || fail 1 DOWNLOAD_FAILED "$shown_link"
  case $status in
    2??) ;;
    *) fail 1 DOWNLOAD_FAILED "$shown_link" ;;
  esac
  link_note=", the result is at $shown_link"
fi

check_output 1
size=$(size_of "$tmp/answer")
mv "$tmp/answer" "$target" 2> /dev/null || fail 1 SAVE_FAILED "cannot write $output$link_note"
value=''
[ -z "$print_header" ] || value=$(header "$print_header" | clean)
printf 'saved %s (%s bytes)%s\n' "$output" "$size" "${value:+ $print_header: $value}"
