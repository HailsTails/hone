set -euo pipefail

source delivery/managed-agent/review-event.sh

summary=$(mktemp)
errors=$(mktemp)
trap 'rm -f -- "$summary" "$errors"' EXIT

printf '\nVerdict: approve\nNo blocking findings; checked the diff and pnpm run check.\n' > "$summary"
read_session_errors <<< '{"type":"session.status_idle","stop_reason":{"type":"end_turn"}}' > "$errors"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == APPROVE ]]

printf 'Verdict: request changes\nsrc/a.ts:3 breaks layer direction.\n' > "$summary"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == REQUEST_CHANGES ]]

printf 'Verdict: approve\r\nNo blocking findings.\r\n' > "$summary"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == APPROVE ]]

printf 'Verdict: request changes\r\nsrc/a.ts:3 breaks layer direction.\r\n' > "$summary"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == REQUEST_CHANGES ]]

printf '  Verdict: request changes   \nsrc/a.ts:3 breaks layer direction.\n' > "$summary"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == REQUEST_CHANGES ]]

printf 'src/a.ts:3 breaks layer direction.\nVerdict: approve\n' > "$summary"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == COMMENT ]]

printf 'Verdict: approve\n' > "$summary"
event=$(map_review_to_event "$summary" "$errors" max_tokens)
[[ $event == COMMENT ]]

printf 'Verdict: approve\n' > "$summary"
read_session_errors <<< '{"type":"session.error","error":{"message":"Session budget exceeded."}}' > "$errors"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == COMMENT ]]

read_session_errors <<< '{"type":"session.error","error":{"message":""}}' > "$errors"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == COMMENT ]]

: > "$errors"
event=$(map_review_to_event "$summary" "$errors" end_turn)
[[ $event == COMMENT ]]

: > "$summary"
event=$(map_review_to_event "$summary" "$errors" none)
[[ $event == COMMENT ]]

echo 'Review verdict to event mapping passed.'
