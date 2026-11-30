anthropic_token=""
anthropic_expires_at=0

anthropic_http() {
  local operation=$1 received status
  shift
  received=$(curl -q --silent --show-error --proto '=https' --max-time 30 \
    --write-out $'\n%{http_code}' "$@") || return 1
  status=${received##*$'\n'}
  if [[ $status != 2[0-9][0-9] ]]; then
    printf '%s returned HTTP %s.\n' "$operation" "$status" >&2
    return 1
  fi
  anthropic_response=${received%$'\n'*}
}

anthropic_exchange() {
  local endpoint=$ACTIONS_ID_TOKEN_REQUEST_URL assertion form requested_at token lifetime
  if [[ ! $endpoint =~ ^https://[A-Za-z0-9.-]+\.actions\.githubusercontent\.com/ ]]; then
    echo 'Invalid GitHub Actions OIDC endpoint.' >&2
    return 1
  fi
  anthropic_http 'GitHub OIDC' --get \
    --header "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" \
    --data-urlencode 'audience=https://api.anthropic.com' "$endpoint" || return 1
  assertion=$(jq -er '.value | strings | select(test("^[A-Za-z0-9._~+/=-]+$"))' \
    <<< "$anthropic_response") || { echo 'Invalid GitHub OIDC assertion.' >&2; return 1; }
  form=$(jq -cn --arg assertion "$assertion" '{
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: $assertion,
    federation_rule_id: env.ANTHROPIC_FEDERATION_RULE_ID,
    organization_id: env.ANTHROPIC_ORGANIZATION_ID,
    service_account_id: env.ANTHROPIC_SERVICE_ACCOUNT_ID,
    workspace_id: env.ANTHROPIC_WORKSPACE_ID
  }') || return 1
  requested_at=$SECONDS
  anthropic_http 'Claude token exchange' --request POST \
    --header 'Content-Type: application/json' --data-binary @- \
    'https://api.anthropic.com/v1/oauth/token' <<< "$form" || return 1
  token=$(jq -er 'select(.token_type == "Bearer") | .access_token | strings |
    select(test("^[A-Za-z0-9._~+/=-]+$"))' <<< "$anthropic_response") \
    || { echo 'Invalid Claude access token.' >&2; return 1; }
  lifetime=$(jq -er '.expires_in | numbers | select(. == floor)' <<< "$anthropic_response") \
    || { echo 'Invalid Claude token lifetime.' >&2; return 1; }
  if [[ ! $lifetime =~ ^[1-9][0-9]{0,8}$ ]] || (( SECONDS >= requested_at + lifetime )); then
    echo 'Invalid or expired Claude token lifetime.' >&2
    return 1
  fi
  anthropic_token=$token
  anthropic_expires_at=$((requested_at + lifetime))
}

anthropic_request() {
  local path=$1
  shift
  if [[ -z $anthropic_token ]] || (( SECONDS + 30 >= anthropic_expires_at )); then
    anthropic_exchange || return 1
  fi
  anthropic_http 'Managed Agent API' \
    --header "Authorization: Bearer $anthropic_token" \
    --header "anthropic-version: $ANTHROPIC_VERSION" \
    --header "anthropic-beta: $ANTHROPIC_BETA" "$@" "https://api.anthropic.com/v1/$path"
}

anthropic_get() {
  local path=$1 page=${2-}
  if [[ $path != agents && $path != environments && ! $path =~ ^sessions/[A-Za-z0-9_-]+(/events)?$ ]]; then
    echo 'Unsupported Managed Agent route.' >&2
    return 1
  fi
  if [[ -n $page ]]; then
    anthropic_request "$path" --get --data-urlencode "page=$page"
  else
    anthropic_request "$path"
  fi
}

anthropic_start() {
  anthropic_request sessions --request POST --header 'Content-Type: application/json' --data-binary @-
}
