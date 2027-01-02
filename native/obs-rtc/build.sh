#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Builds the optional sibling executable only. No system installation.
cc -DGST_USE_UNSTABLE_API -O2 -Wall -Wextra -Werror sender.c -o "${1:-next-desk-rtc}" \
  $(pkg-config --cflags --libs gstreamer-webrtc-1.0 gstreamer-sdp-1.0 gstreamer-app-1.0 nice)
