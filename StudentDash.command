#!/bin/zsh
# Double-click this file (Finder) to start StudentDash on this Mac:
# it builds the app, starts it, and opens it in your browser. Close the Terminal window to stop it.
cd "$(dirname "$0")" || exit 1
npm run app
