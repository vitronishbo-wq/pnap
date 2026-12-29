#!/usr/bin/env bash
set -euo pipefail

if ! command -v java >/dev/null 2>&1; then
  echo "BLOCKED — SEM JRE/JDK (o Firebase Emulator requer Java/JRE 17+)."
  exit 1
fi

java -version

export FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-gen-lang-client-0559607571}"
export FIREBASE_DATABASE_ID="${FIREBASE_DATABASE_ID:-ai-studio-pnapadministraop-4ed3b5c9-d5e9-4068-a657-b2cf6b136980}"

npx -y firebase-tools emulators:exec \
  --config firebase.emulator.json \
  --project "$FIREBASE_PROJECT_ID" \
  --only auth,firestore \
  "bun server/emulator/runEmulatorSuite.ts"
