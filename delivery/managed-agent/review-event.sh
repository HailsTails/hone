map_review_to_event() {
  local summary=$1 errors=$2 stop_reason=$3 verdict
  if [[ $stop_reason != end_turn || -s $errors ]]; then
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
