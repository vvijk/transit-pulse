#!/bin/sh
set -e
npm run static:download
exec npm run start
