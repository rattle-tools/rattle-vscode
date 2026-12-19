#!/usr/bin/env bash
# Stands in for Bazel in the extension-host test: prints captured real output and fails.
cat "$(dirname "$0")/fake-bazel-output.txt"
exit 1
