#!/bin/bash
set -euo pipefail

rig_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
work_dir="$(mktemp -d "${TMPDIR:-/tmp}/siamese-rig.XXXXXXXX")"
trap 'rm -rf -- "$work_dir"' EXIT

exporter_revision=170d889986ede267ace09ee388bca05c8788f9b7
git init --quiet "$work_dir/ayatsuri"
git -C "$work_dir/ayatsuri" fetch --quiet --depth 1 \
  https://github.com/Ayatsuri2D/ayatsuri_2d.git "$exporter_revision"
git -C "$work_dir/ayatsuri" checkout --quiet --detach FETCH_HEAD
test "$(git -C "$work_dir/ayatsuri" rev-parse HEAD)" = "$exporter_revision"

# Fix the upstream workspace feature declaration for Cargo 2024 resolution.
sed -i.bak 's@ayatsuri-import = { path = "crates/import" }@ayatsuri-import = { path = "crates/import", default-features = false }@' \
  "$work_dir/ayatsuri/Cargo.toml"

cp "$rig_dir/Cargo.toml" "$rig_dir/Cargo.lock" "$work_dir/"
mkdir "$work_dir/src"
cp "$rig_dir/src/main.rs" "$work_dir/src/"
cargo run --quiet --locked --manifest-path "$work_dir/Cargo.toml" -- "$rig_dir/../app/assets/model"
