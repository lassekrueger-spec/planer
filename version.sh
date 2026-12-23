#!/bin/sh
# Trägt eine neue Version in sw.js ein, damit Handy und Laptop die geänderten Dateien laden. Vor jedem Commit ausführen.
cd "$(dirname "$0")" || exit 1
v=$(cat index.html app.css supabase.js core.js lesen.js essen.js ziele.js ideen.js store.js gym.js app.js manifest.json icon-*.png fonts/*.woff2 | sha256sum | cut -c1-10)
sed -i "s/^const V = .*/const V = 'planer-$v';/" sw.js && grep '^const V' sw.js
