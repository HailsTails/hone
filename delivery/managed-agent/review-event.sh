read_session_errors() {
  jq -cs '[.[] | select(.type == "session.error") | .error.message]'
}

map_review_to_event() {
  local summary=$1 errors=$2 stop_reason=$3 verdict
  if [[ $stop_reason != end_turn ]] || ! jq -es 'length == 1 and .[0] == []' "$errors" >/dev/null; then
    echo COMMENT
    return
  fi
  verdict=$(grep -m1 -v '^[[:space:]]*$' "$summary" | tr -d '\r' | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//' || true)
  case "$verdict" in
    'Verdict: approve') echo APPROVE ;;
    'Verdict: request changes') echo REQUEST_CHANGES ;;
    *) echo COMMENT ;;
  esac
}
