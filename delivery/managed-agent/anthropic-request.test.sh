set -euo pipefail

source delivery/managed-agent/anthropic-request.sh

export ACTIONS_ID_TOKEN_REQUEST_URL=https://pipelines.actions.githubusercontent.com/token
export ACTIONS_ID_TOKEN_REQUEST_TOKEN=fake-job-token
export ANTHROPIC_FEDERATION_RULE_ID=fake-rule
export ANTHROPIC_ORGANIZATION_ID=fake-organization
export ANTHROPIC_SERVICE_ACCOUNT_ID=fake-account
export ANTHROPIC_WORKSPACE_ID=fake-workspace
ANTHROPIC_VERSION=2026-10-21
ANTHROPIC_BETA=managed-agents-2026-04-01

requests=$(mktemp)
trap 'rm -f -- "$requests"' EXIT

curl() {
  local endpoint=${!#} joined="$*" request
  [[ $1 == -q && $joined != *--location* ]] || return 1
  printf '%s\n' "$endpoint" >> "$requests"
  case "$endpoint" in
    "$ACTIONS_ID_TOKEN_REQUEST_URL")
      [[ $joined == *'Authorization: Bearer fake-job-token'* ]] || return 1
      [[ $joined == *'audience=https://api.anthropic.com'* ]] || return 1
      printf '{"value":"%s"}\n200' "$offered_assertion" ;;
    https://api.anthropic.com/v1/oauth/token)
      [[ $joined == *'--request POST'* && $joined != *'Authorization:'* ]] || return 1
      request=$(cat)
      [[ $request == "{\"grant_type\":\"urn:ietf:params:oauth:grant-type:jwt-bearer\",\"assertion\":\"$offered_assertion\",\"federation_rule_id\":\"fake-rule\",\"organization_id\":\"fake-organization\",\"service_account_id\":\"fake-account\",\"workspace_id\":\"fake-workspace\"}" ]] || return 1
      printf '{"token_type":"Bearer","access_token":"%s","expires_in":%s}\n200' "$offered_access" "$offered_lifetime" ;;
    https://api.anthropic.com/v1/sessions)
      [[ $joined == *'--request POST'* && $joined == *"Authorization: Bearer $offered_access"* ]] || return 1
      [[ $joined == *"anthropic-version: $ANTHROPIC_VERSION"* && $joined == *"anthropic-beta: $ANTHROPIC_BETA"* ]] || return 1
      [[ $(cat) == '{"agent":"agent_a"}' ]] || return 1
      printf '{"id":"session_a"}\n200' ;;
    https://api.anthropic.com/v1/sessions/session_a/events)
      [[ $joined == *"Authorization: Bearer $offered_access"* && $joined == *'--data-urlencode page=opaque&page=one'* ]] || return 1
      printf '{"data":[],"next_page":null}\n200' ;;
    https://api.anthropic.com/v1/agents|https://api.anthropic.com/v1/environments|https://api.anthropic.com/v1/sessions/session_a)
      [[ $joined == *"Authorization: Bearer $offered_access"* ]] || return 1
      printf '{}\n200' ;;
    *) return 1 ;;
  esac
}

SECONDS=0
offered_assertion=first.jwt
offered_access=first-access
offered_lifetime=60

anthropic_get agents
anthropic_get environments
anthropic_start <<< '{"agent":"agent_a"}'
anthropic_get sessions/session_a
SECONDS=31
offered_assertion=next.jwt
offered_access=next-access
anthropic_get sessions/session_a/events 'opaque&page=one'

expected=$(cat <<'EOF'
https://pipelines.actions.githubusercontent.com/token
https://api.anthropic.com/v1/oauth/token
https://api.anthropic.com/v1/agents
https://api.anthropic.com/v1/environments
https://api.anthropic.com/v1/sessions
https://api.anthropic.com/v1/sessions/session_a
https://pipelines.actions.githubusercontent.com/token
https://api.anthropic.com/v1/oauth/token
https://api.anthropic.com/v1/sessions/session_a/events
EOF
)
[[ $(cat "$requests") == "$expected" ]]
[[ $anthropic_response == '{"data":[],"next_page":null}' ]]

: > "$requests"
SECONDS=93
offered_assertion=failed.jwt
offered_access=invalid-access
offered_lifetime=0

if diagnostic=$(anthropic_get sessions/session_a 2>&1); then
  echo 'Invalid renewal should have failed.' >&2
  exit 1
fi
[[ $diagnostic == 'Invalid or expired Claude token lifetime.' ]]
[[ $(cat "$requests") == $'https://pipelines.actions.githubusercontent.com/token\nhttps://api.anthropic.com/v1/oauth/token' ]]

: > "$requests"
ACTIONS_ID_TOKEN_REQUEST_URL=https://untrusted.example/token

if diagnostic=$(anthropic_get sessions/session_a 2>&1); then
  echo 'Unexpected OIDC endpoint should have failed.' >&2
  exit 1
fi
[[ $diagnostic == 'Invalid GitHub Actions OIDC endpoint.' && ! -s $requests ]]

echo 'Managed Agent offline request order, renewal and refusal passed.'
