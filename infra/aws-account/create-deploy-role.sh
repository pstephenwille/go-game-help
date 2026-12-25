#!/usr/bin/env bash
set -euo pipefail

role_name="github-go-game-help-bot"
boundary_name="go-game-help-bot-boundary"
bounded_role_prefixes=("go-game-help-bot-")
repository="pstephenwille/go-game-help-bot"
directory="$(dirname "${BASH_SOURCE[0]}")"
account_id="$(aws sts get-caller-identity --query Account --output text)"

with_account_id() {
  sed "s/ACCOUNT_ID/${account_id}/g" "${directory}/$1"
}

trust="$(with_account_id deploy-role-trust.json)"
policy="$(with_account_id deploy-role-policy.json)"
boundary="$(with_account_id permissions-boundary.json)"
boundary_arn="arn:aws:iam::${account_id}:policy/${boundary_name}"

if aws iam get-policy --policy-arn "${boundary_arn}" >/dev/null 2>&1; then
  for version in $(aws iam list-policy-versions --policy-arn "${boundary_arn}" \
    --query 'Versions[?!IsDefaultVersion].VersionId' --output text); do
    aws iam delete-policy-version --policy-arn "${boundary_arn}" --version-id "${version}"
  done
  aws iam create-policy-version --policy-arn "${boundary_arn}" \
    --policy-document "${boundary}" --set-as-default >/dev/null
else
  aws iam create-policy --policy-name "${boundary_name}" --policy-document "${boundary}" >/dev/null
fi

for prefix in "${bounded_role_prefixes[@]}"; do
  for bounded_role in $(aws iam list-roles \
    --query "Roles[?starts_with(RoleName, '${prefix}')].RoleName" --output text); do
    aws iam put-role-permissions-boundary --role-name "${bounded_role}" \
      --permissions-boundary "${boundary_arn}"
  done
done

if aws iam get-role --role-name "${role_name}" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "${role_name}" --policy-document "${trust}"
else
  aws iam create-role --role-name "${role_name}" --assume-role-policy-document "${trust}" >/dev/null
fi
aws iam put-role-policy --role-name "${role_name}" --policy-name deploy --policy-document "${policy}"

gh api --method PUT "repos/${repository}/environments/dev" --input - >/dev/null <<'JSON'
{"deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}
JSON
deploy_branch="$(gh api "repos/${repository}" --jq .default_branch)"
if ! gh api "repos/${repository}/environments/dev/deployment-branch-policies" \
  --jq '.branch_policies[].name' | grep -qx "${deploy_branch}"; then
  gh api --method POST "repos/${repository}/environments/dev/deployment-branch-policies" \
    -f name="${deploy_branch}" -f type=branch >/dev/null
fi
gh variable set AWS_DEPLOY_ROLE_ARN --repo "${repository}" --env dev \
  --body "arn:aws:iam::${account_id}:role/${role_name}"

echo "${role_name} is ready, and GitHub's dev environment points to it."
