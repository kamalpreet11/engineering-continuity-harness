#!/usr/bin/env bash
# Builds the starter projects the mobile skill evals run in:
#   $OUT/android-with   Android app + harness with the new mobile skills
#   $OUT/android-base   same app, harness with the previous gourd-mobile-android skill only
#   $OUT/kmp-with, $OUT/kmp-base   the same for a KMP app
# Usage: build-fixtures.sh <bittergourd-repo> <out-dir> <old-skill-snapshot-dir>
set -euo pipefail
REPO="$1"; OUT="$2"; SNAP="$3"
HERE="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$OUT"; mkdir -p "$OUT"

make_project() { # name answers.yaml codeDir mobilePath
  local name="$1" answers="$2" code="$3" mpath="$4"
  node "$REPO/bin/create-bittergourd.mjs" "$OUT/$name" --config "$answers" > /dev/null
  cp -R "$code/." "$OUT/$name/$mpath/"
  (cd "$OUT/$name" && git add -A && git -c user.email=f@x -c user.name=fixture commit -q --no-verify -m "chore: starter app" && git switch -q -c feat/eval)
}

strip_to_baseline() { # name kind
  local d="$OUT/$1" kind="$2"
  rm -rf "$d"/.gourd/skills/gourd-mobile-{modules,build-logic,orbit-mvi,testing,coroutines,compose-ui,design-system,navigation,di,data,quality,new-module,new-screen,new-component}
  rm -rf "$d/.gourd/skills/gourd-$kind"; cp -R "$SNAP/gourd-$kind" "$d/.gourd/skills/gourd-$kind"
  cp "$SNAP/guides/$kind.md" "$d/.gourd/guides/$kind.md"
  for a in .claude/skills .agents/skills; do find "$d/$a" -maxdepth 1 -type l ! -exec test -e {} \; -delete 2>/dev/null || true; done
  node "$d/.gourd/bin/gourd.mjs" sync > /dev/null
  (cd "$d" && git add -A && git -c user.email=f@x -c user.name=fixture commit -q --no-verify -m "chore: baseline harness")
}

printf 'project:\n  name: Acme Shop\ncomponents: [mobile]\nmobile:\n  approach: native\n  platforms: [android]\n  app_id: com.acme.shop\nagents: [claude]\ncommit: true\n' > "$OUT/android.yaml"
printf 'project:\n  name: Acme Notes\ncomponents: [mobile]\nmobile:\n  approach: kmp\n  platforms: [android, ios]\n  app_id: com.acme.notes\nagents: [claude]\ncommit: true\n' > "$OUT/kmp.yaml"

for v in with base; do
  make_project "android-$v" "$OUT/android.yaml" "$HERE/android-app" engineering/src/mobile/android
  make_project "kmp-$v" "$OUT/kmp.yaml" "$HERE/kmp-app" engineering/src/mobile
done
strip_to_baseline android-base mobile-android
strip_to_baseline kmp-base mobile-kmp
echo "fixtures in $OUT"
